import {createHash} from 'node:crypto';
import {assertLiveCommercialTrader,LIVE_TRADER_REQUIRED} from './commercial-live-trader-gate.js';
import {LIVE_EXPRESS_V1_CONNECT_API} from './connect-readiness.js';

const tupleDigest=values=>createHash('sha256').update(JSON.stringify(values),'utf8').digest('hex');
const stripeAccount=id=>typeof id==='string'&&/^acct_[A-Za-z0-9]+$/.test(id);
const sameEmail=(a,b)=>typeof a==='string'&&typeof b==='string'&&Boolean(a.trim())&&a.trim().toLowerCase()===b.trim().toLowerCase();

function privateV1Inventory(db,env){
 const suppliers=db.prepare("SELECT user_id,email FROM app_users WHERE role='supplier' AND marketplace_trader_status='private'").all();
 const tables=new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('stripe_connections','sct_supplier_onboarding','sct_onboarding_provider_history','commercial_sct_recipients')").all().map(row=>row.name));
 const result={privateDeclaredSuppliers:suppliers.length,checkedSingleSupplier:false,activeListings:0,
  connections:0,onboardingRows:0,recipientRows:0,connectionMatches:false,onboardingMatches:false,
  createdChronologyMatches:false,journalMatches:false,recipientMatches:false,tupleSha256:null};
 if(suppliers.length!==1)return result;
 result.checkedSingleSupplier=true;
 const {user_id:user,email}=suppliers[0];
 const listings=db.prepare("SELECT listing_id FROM rental_listings WHERE owner_email=? COLLATE NOCASE AND moderation_status='active' AND lifecycle_status='active'").all(email);
 const connections=tables.has('stripe_connections')?db.prepare("SELECT user_email,stripe_account_id,connect_api,created_at FROM stripe_connections WHERE user_id=?").all(user):[];
 const commands=tables.has('sct_supplier_onboarding')?db.prepare("SELECT user_email,mode,platform_account,entity_type,payload,digest,request_key,created_ms,account_id,status FROM sct_supplier_onboarding WHERE user_id=?").all(user):[];
 const recipients=tables.has('commercial_sct_recipients')?db.prepare("SELECT email,account_id,entity_type,connect_api FROM commercial_sct_recipients WHERE email=? COLLATE NOCASE").all(email):[];
 Object.assign(result,{activeListings:listings.length,connections:connections.length,onboardingRows:commands.length,recipientRows:recipients.length});
 const [connection]=connections,[command]=commands,[recipient]=recipients;
 const platform=env.CONNECT_PLATFORM_ACCOUNT_ID;
 result.connectionMatches=connections.length===1&&sameEmail(connection.user_email,email)&&stripeAccount(connection.stripe_account_id)&&connection.connect_api===LIVE_EXPRESS_V1_CONNECT_API;
 const account=result.connectionMatches?connection.stripe_account_id:null;
 const targetKey='sct-recipient-accounts-v1:live:'+platform+':'+user+':v1';
 if(commands.length===1){
  let payload;try{payload=JSON.parse(command.payload);}catch{}
  result.onboardingMatches=Boolean(stripeAccount(platform)&&stripeAccount(command.account_id)&&
   (!account||command.account_id===account)&&sameEmail(command.user_email,email)&&
   command.mode==='live'&&command.platform_account===platform&&command.entity_type==='individual'&&
   command.status==='created'&&command.request_key===targetKey&&
   createHash('sha256').update(command.payload,'utf8').digest('hex')===command.digest&&
   sameEmail(payload?.email,email)&&payload?.country==='LT'&&payload?.business_type==='individual'&&
   payload.metadata?.rentinorbitUserId===user&&payload.metadata?.platformAccount===platform&&
   payload.metadata?.rentinorbitOnboardingApi==='v1'&&payload.metadata?.paymentFlow==='separate_charges_and_transfers');
  const connectedAt=Date.parse(connection?.created_at);
  if(result.onboardingMatches&&Number.isSafeInteger(command.created_ms)&&command.created_ms>0&&tables.has('sct_onboarding_provider_history')){
   const proofs=db.prepare(`SELECT a.created_ms started,b.created_ms returned
    FROM sct_onboarding_provider_history a JOIN sct_onboarding_provider_history b
    ON a.operation_id=b.operation_id AND a.user_id=b.user_id AND a.request_key=b.request_key
    WHERE a.user_id=? AND a.request_key=? AND a.api_family='v1' AND b.api_family='v1'
     AND a.event_type='started' AND b.event_type='returned' AND b.stripe_request_id IS NOT NULL`).all(user,targetKey);
   result.journalMatches=proofs.length===1;
   result.createdChronologyMatches=result.journalMatches&&result.connectionMatches&&
    command.created_ms<=proofs[0].started&&proofs[0].started<=proofs[0].returned&&proofs[0].returned<=connectedAt;
  }
 }
 result.recipientMatches=recipients.length===1&&Boolean(account)&&sameEmail(recipient.email,email)&&
  recipient.account_id===account&&recipient.entity_type==='individual'&&recipient.connect_api===LIVE_EXPRESS_V1_CONNECT_API;
 // Emit one tuple only when the listing is unambiguous and local references do not conflict.
 if(account&&listings.length===1&&(!command||command.account_id===account)&&
    (!recipient||recipient.account_id===account))result.tupleSha256=tupleDigest([account,user,listings[0].listing_id]);
 return result;
}

// Aggregate, read-only evidence. Never expose account IDs, emails or key values.
export function closedLaunchInventory(db,env){
 const suppliers=db.prepare("SELECT email FROM app_users WHERE role='supplier'").all();
 let verifiedTraders=0,localV1Candidates=0;
 const findConnection=db.prepare(`SELECT 1 FROM app_users u JOIN stripe_connections c ON c.user_id=u.user_id
  WHERE u.email=? COLLATE NOCASE AND c.user_email=u.email COLLATE NOCASE AND c.connect_api=?
  AND c.transfer_capability_status='active' AND c.requirements_json='[]'
  AND c.stripe_account_id LIKE 'acct_%'`);
 for(const supplier of suppliers){
  try{assertLiveCommercialTrader(db,supplier.email);}
  catch(error){if(error.code===LIVE_TRADER_REQUIRED)continue;throw error;}
  verifiedTraders++;
  if(findConnection.get(supplier.email,LIVE_EXPRESS_V1_CONNECT_API))localV1Candidates++;
 }
 const payments=env.STRIPE_LIVE_PAYMENTS_CANDIDATE_KEY??'',connect=env.STRIPE_LIVE_CONNECT_CANDIDATE_KEY??'';
 const closed=env.RENTINORBIT_LISTING_INTAKE_ONLY==='true'&&env.RENTINORBIT_PUBLIC_LISTING_INTAKE==='true'&&
  env.COMMERCIAL_SCT_RUNTIME_ENABLED==='false'&&env.COMMISSION_ISSUANCE_ENABLED==='false';
 return {suppliers:suppliers.length,verifiedTraders,localV1Candidates,
  ...(closed?{privateV1:privateV1Inventory(db,env)}:{}),
  keyCandidates:{distinctRestrictedLive:/^rk_live_[A-Za-z0-9_-]+$/.test(payments)&&/^rk_live_[A-Za-z0-9_-]+$/.test(connect)&&payments!==connect,
   publishableLive:/^pk_live_[A-Za-z0-9_-]+$/.test(env.STRIPE_LIVE_PUBLISHABLE_CANDIDATE_KEY??'')}};
}
