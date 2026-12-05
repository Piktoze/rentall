import {createHash} from 'node:crypto';
import {LIVE_EXPRESS_V1_CONNECT_API,readLiveExpressRecipientAccount,readLiveExpressRecipientReadiness} from './connect-readiness.js';

const connectApi=LIVE_EXPRESS_V1_CONNECT_API;
const attemptPrefix='sct-recipient-accounts-v1:live:';
const accountPattern=/^acct_[A-Za-z0-9]+$/;
const payoutPattern=/^po_[A-Za-z0-9]+$/;
const bankPattern=/^ba_[A-Za-z0-9]+$/;
const cardPattern=/^card_[A-Za-z0-9]+$/;
const payoutEvents=new Set(['payout.created','payout.updated','payout.paid','payout.failed','payout.canceled']);
const bankEvents=new Set(['account.external_account.created','account.external_account.updated','account.external_account.deleted']);
const fail=code=>{throw Object.assign(Error(code),{code});};
const id=x=>typeof x==='string'?x:x?.id;
const hash=x=>createHash('sha256').update(x).digest('hex');

// Called only after the raw HTTP body passes the dedicated Connect signature
// and LIVE event-mode checks. A snapshot is an alert, not provider truth.
export function createLiveV1ConnectWebhookHandler({db,stripe,platformAccount,now=Date.now}){
 if(!stripe||!accountPattern.test(platformAccount||''))fail('CONNECT_V1_WEBHOOK_CONFIGURATION_INVALID');
 db.exec('CREATE TABLE IF NOT EXISTS connect_v1_verified_events ('+
  'event_id TEXT PRIMARY KEY,account_id TEXT NOT NULL,user_id TEXT NOT NULL,object_id TEXT NOT NULL,'+
  'event_type TEXT NOT NULL,checked_at TEXT NOT NULL);'+
  'CREATE TABLE IF NOT EXISTS connect_v1_readiness ('+
  'account_id TEXT PRIMARY KEY,user_id TEXT NOT NULL,event_id TEXT NOT NULL,'+
  'recipient_transfers_ready INTEGER NOT NULL,bank_payouts_ready INTEGER NOT NULL,checked_at TEXT NOT NULL);'+
  'CREATE TABLE IF NOT EXISTS connect_bank_payouts ('+
  'account_id TEXT NOT NULL,payout_id TEXT NOT NULL,amount INTEGER NOT NULL,currency TEXT NOT NULL,'+
  'status TEXT NOT NULL,checked_at TEXT NOT NULL,PRIMARY KEY(account_id,payout_id));');
 const inFlight=new Set();
 const pickOwner=accountId=>{
  const connections=db.prepare('SELECT user_id,user_email,connect_api FROM stripe_connections WHERE stripe_account_id=? LIMIT 2').all(accountId);
  const knownV1=connections.some(x=>x.connect_api===connectApi);
  const attemptTable=db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='sct_supplier_onboarding'").get();
  const candidates=attemptTable?db.prepare('SELECT * FROM sct_supplier_onboarding WHERE account_id=? LIMIT 2').all(accountId):[];
  if(!knownV1&&!candidates.some(x=>x.request_key?.startsWith(attemptPrefix)))return null; // Legacy owner or unrelated account.
  const row=candidates[0],link=connections[0];
  const user=row&&db.prepare('SELECT user_id,email,role FROM app_users WHERE user_id=?').get(row.user_id);
  if(connections.length!==1||candidates.length!==1||!row?.request_key?.startsWith(attemptPrefix+platformAccount+':')||
     row.mode!=='live'||row.platform_account!==platformAccount||!['individual','company'].includes(row.entity_type)||
     typeof row.payload!=='string'||row.digest!==hash(row.payload)||!user||!['supplier','admin'].includes(user.role)||
     typeof user.email!=='string'||typeof link?.user_email!=='string'||typeof row.user_email!=='string'||
     link.connect_api!==connectApi||link.user_id!==row.user_id||
     link.user_email.toLowerCase()!==user.email.toLowerCase()||row.user_email.toLowerCase()!==user.email.toLowerCase())
   fail('CONNECT_V1_WEBHOOK_OWNER_NOT_VERIFIED');
  return row;
 };
 const sameOwner=(a,b)=>a&&b&&a.user_id===b.user_id&&a.user_email===b.user_email&&a.request_key===b.request_key&&
  a.entity_type===b.entity_type&&a.digest===b.digest&&a.platform_account===b.platform_account;
 return async function handleVerifiedV1Event(event){
  const eventType=event?.type;
  const payout=payoutEvents.has(eventType),bank=bankEvents.has(eventType),account=eventType==='account.updated';
  if(!payout&&!bank&&!account)return {handled:false};
  if(event.livemode!==true||!accountPattern.test(event.account||'')||!/^evt_[A-Za-z0-9]+$/.test(event.id||''))
   fail('CONNECT_V1_WEBHOOK_SOURCE_MISMATCH');
  const owner=pickOwner(event.account);
  if(!owner)return {handled:false};
  const object=event.data?.object,objectId=object?.id;
  if((account&&(object?.object!=='account'||objectId!==event.account))||
     (payout&&(object?.object!=='payout'||!payoutPattern.test(objectId||'')))||
     (bank&&!(
       (object?.object==='bank_account'&&bankPattern.test(objectId||''))||
       (object?.object==='card'&&cardPattern.test(objectId||''))))||
     (object?.account!=null&&id(object.account)!==event.account)||(object?.livemode!=null&&object.livemode!==true))
   fail('CONNECT_V1_WEBHOOK_OBJECT_MISMATCH');
  const prior=db.prepare('SELECT * FROM connect_v1_verified_events WHERE event_id=?').get(event.id);
  if(prior){
   if(prior.account_id!==event.account||prior.user_id!==owner.user_id||prior.object_id!==objectId||prior.event_type!==eventType)
    fail('CONNECT_V1_WEBHOOK_EVENT_ID_CONFLICT');
   return {handled:true,duplicate:true};
  }
  if(inFlight.has(event.account))fail('CONNECT_V1_WEBHOOK_RECONCILIATION_BUSY');
  inFlight.add(event.account);
  try{
   let platform;
   try{platform=await stripe.accounts.retrieve();}catch{fail('CONNECT_V1_WEBHOOK_PROVIDER_READBACK_FAILED');}
   if(platform?.id!==platformAccount||platform.livemode===false)fail('CONNECT_V1_WEBHOOK_PLATFORM_MISMATCH');
   let current=null,p=null;
   if(payout){
    try{
     await readLiveExpressRecipientAccount(stripe,owner);
     p=await stripe.payouts.retrieve(objectId,{}, {stripeAccount:event.account});
    }catch(error){
     if(error.code==='SCT_ONBOARDING_PROVIDER_BINDING_MISMATCH')throw error;
     fail('CONNECT_V1_WEBHOOK_PROVIDER_READBACK_FAILED');
    }
    if(p?.id!==objectId||p.object!=='payout'||p.livemode!==true||p.currency!=='eur'||
       !Number.isSafeInteger(p.amount)||p.amount<=0||!['pending','in_transit','paid','failed','canceled'].includes(p.status))
     fail('CONNECT_V1_WEBHOOK_PAYOUT_READBACK_INVALID');
   }else{
    try{current=await readLiveExpressRecipientReadiness(stripe,owner);}
    catch(error){
     if(error.code==='SCT_ONBOARDING_PROVIDER_BINDING_MISMATCH')throw error;
     fail('CONNECT_V1_WEBHOOK_PROVIDER_READBACK_FAILED');
    }
   }
   const at=new Date(now()).toISOString();
   db.transaction(()=>{
    if(!sameOwner(pickOwner(event.account),owner))fail('CONNECT_V1_WEBHOOK_OWNER_CHANGED');
    if(current)db.prepare('INSERT INTO connect_v1_readiness VALUES(?,?,?,?,?,?) '+
     'ON CONFLICT(account_id) DO UPDATE SET user_id=excluded.user_id,event_id=excluded.event_id,'+
       'recipient_transfers_ready=excluded.recipient_transfers_ready,bank_payouts_ready=excluded.bank_payouts_ready,checked_at=excluded.checked_at')
     .run(event.account,owner.user_id,event.id,Number(current.recipientTransfersReady===true),Number(current.bankPayoutsReady===true),at);
    if(p){
     const existing=db.prepare('SELECT amount,currency FROM connect_bank_payouts WHERE account_id=? AND payout_id=?').get(event.account,p.id);
     if(existing&&(existing.amount!==p.amount||existing.currency!==p.currency))fail('CONNECT_V1_WEBHOOK_PAYOUT_CHANGED');
     db.prepare('INSERT INTO connect_bank_payouts VALUES(?,?,?,?,?,?) ON CONFLICT(account_id,payout_id) '+
      'DO UPDATE SET status=excluded.status,checked_at=excluded.checked_at').run(event.account,p.id,p.amount,p.currency,p.status,at);
    }
    db.prepare('INSERT INTO connect_v1_verified_events VALUES(?,?,?,?,?,?)').run(event.id,event.account,owner.user_id,objectId,eventType,at);
   }).immediate();
   return {handled:true,duplicate:false};
  }finally{inFlight.delete(event.account);}
 };
}
