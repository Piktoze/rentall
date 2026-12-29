// One-time, explicitly pinned local mirror repair while all financial paths are closed.
// No Stripe write, account creation, status change, financial approval or new credentials.
import {closedLaunchInventory} from './closed-launch-inventory.js';
import {LIVE_EXPRESS_V1_CONNECT_API,readLiveExpressRecipientReadiness} from './connect-readiness.js';
import {createCommercialStripeClient} from './commercial-sct-client.js';

const blocked=()=>Object.assign(Error('PRIVATE_RECIPIENT_MIRROR_BLOCKED'),{code:'PRIVATE_RECIPIENT_MIRROR_BLOCKED'});
export async function reconcileClosedPrivateRecipient({db,env=process.env,makeClient=createCommercialStripeClient}){
 const pin=env.CLOSED_PRIVATE_RECIPIENT_MIRROR_DIGEST;
 if(!pin)return {state:'disabled'};
 if(!/^[a-f0-9]{64}$/.test(pin)||env.RENTINORBIT_LISTING_INTAKE_ONLY!=='true'||
    env.RENTINORBIT_PUBLIC_LISTING_INTAKE!=='true'||env.RENTINORBIT_CATALOG_ONLY!=='false'||
    env.COMMERCIAL_SCT_RUNTIME_ENABLED!=='false'||env.COMMISSION_ISSUANCE_ENABLED!=='false'||
    env.CONNECT_ACCOUNTS_V1_GENERAL_ENABLED==='true'||env.CONNECT_ACCOUNTS_V1_LIVE_ENABLED==='true'||
    env.CONNECT_ONBOARDING_ONLY_ENABLED==='true'||env.PRIVATE_TEST_ENABLED==='true'||
    env.RENTINORBIT_COMMERCIAL_SANDBOX==='true'||env.RENTINORBIT_SCT_TEST_RUNTIME==='true')throw blocked();
 const platform=env.CONNECT_PLATFORM_ACCOUNT_ID;
 const key=env.STRIPE_LIVE_CONNECT_CANDIDATE_KEY;
 if(!/^acct_[A-Za-z0-9]+$/.test(platform||'')||!/^rk_live_[A-Za-z0-9_-]{12,}$/.test(key||'')||
    key===env.STRIPE_LIVE_PAYMENTS_CANDIDATE_KEY)throw blocked();
 function local(){
  const p=closedLaunchInventory(db,env).privateV1;
  if(!p||p.tupleSha256!==pin||p.privateDeclaredSuppliers!==1||p.activeListings!==1||
     !p.connectionMatches||!p.onboardingMatches||!p.createdChronologyMatches||!p.journalMatches||
     (p.recipientRows!==0&&!(p.recipientRows===1&&p.recipientMatches)))throw blocked();
  const row=db.prepare(`SELECT o.* FROM sct_supplier_onboarding o JOIN app_users u ON u.user_id=o.user_id
   WHERE u.role='supplier' AND u.marketplace_trader_status='private' AND u.marketplace_trader_declared_at IS NOT NULL
   AND o.status='created' AND o.mode='live' AND o.platform_account=? AND o.entity_type='individual'
   AND o.user_email=u.email COLLATE NOCASE`).all(platform);
  if(row.length!==1)return (()=>{throw blocked()})();
  return {p,row:row[0]};
 }
 const initial=local();
 const stripe=makeClient(key);
 const account=await stripe.accounts.retrieve();
 if(account?.id!==platform||account?.livemode===false)throw blocked();
 const proof=await readLiveExpressRecipientReadiness(stripe,initial.row);
 if(!proof.detailsSubmitted||!proof.recipientTransfersReady||!proof.payoutsEnabled||!proof.bankPayoutsReady)throw blocked();
 return db.transaction(()=>{
  const {p,row}=local();
  if(row.account_id!==initial.row.account_id||row.user_id!==initial.row.user_id||row.request_key!==initial.row.request_key||row.digest!==initial.row.digest)throw blocked();
  db.exec(`CREATE TABLE IF NOT EXISTS commercial_sct_recipients(
    email TEXT PRIMARY KEY COLLATE NOCASE,account_id TEXT NOT NULL UNIQUE,entity_type TEXT NOT NULL,
    connect_api TEXT NOT NULL DEFAULT 'v2_recipient_sct_live')`);
  if(p.recipientMatches)return {state:'already_matched',inserted:false,providerReadiness:true};
  const existing=db.prepare('SELECT email,account_id,entity_type,connect_api FROM commercial_sct_recipients WHERE email=? COLLATE NOCASE OR account_id=?').all(row.user_email,row.account_id);
  if(existing.length!==0)throw blocked();
  const result=db.prepare('INSERT INTO commercial_sct_recipients(email,account_id,entity_type,connect_api) VALUES(?,?,?,?)')
    .run(row.user_email,row.account_id,'individual',LIVE_EXPRESS_V1_CONNECT_API);
  if(result.changes!==1||!local().p.recipientMatches)throw blocked();
  return {state:'mirrored',inserted:true,providerReadiness:true};
 })();
}
