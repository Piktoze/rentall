import {completeConnectV1Proof,connectV1ReceiptApproved,connectV1PilotHasReceipt} from './connect-v1-review-routes.js';
import {createExpressV1Adapter} from './sct-express-v1-test.js';
import {inspectBankPayoutReadiness} from './connect-readiness.js';
// Authenticated SCT recipient onboarding; caller identity comes only from requireRole/session.
import {createHash,randomUUID} from 'node:crypto';
import {isIsolatedStripeTestClient} from './isolated-stripe-test-client.js';
import {isCommercialStripeClient} from './commercial-sct-client.js';
import {inspectIsolatedSctRecipientAccount} from './isolated-sct-recipient-account-gate.js';
const fail=code=>{throw Object.assign(new Error(code),{code});};
const hash=s=>createHash('sha256').update(s).digest('hex');
const include=['identity','configuration.recipient','configuration.merchant','requirements','defaults'];
const liveV1Api='v1_express_sct_live';
const attemptLeaseMs=5*60*1000;
const accountPattern=/^acct_[A-Za-z0-9]+$/;
const requestPattern=/^req_[A-Za-z0-9]{1,60}$/;
const normalizedEmail=value=>String(value||'').trim().toLowerCase();
const providerAccessDenied=error=>error?.statusCode===403&&['forbidden','more_permissions_required'].includes(error?.code);
// Stripe API v2 recognizes replays for 30 days in the same API and platform.
// Use 29 days to retain a safety margin. This applies only to Accounts v2.
export function isSctOnboardingRetrySafe(createdMs,now){
 const age=now-createdMs;
 return Number.isSafeInteger(createdMs)&&age>=0&&age<29*24*3600000;
}
export async function createSctSupplierOnboarding({db,stripe,env,runtime,reviewSupplierId=null,readPublicRentalPath,now=Date.now}){
 const live=env.STRIPE_MODE==='live',mode=live?'live':'test';
 if(!runtime||!(live?isCommercialStripeClient(stripe,env.STRIPE_SECRET_KEY):env.STRIPE_MODE==='test'&&isIsolatedStripeTestClient(stripe,env.STRIPE_SECRET_KEY)))fail('SCT_ONBOARDING_TRUSTED_CLIENT_REQUIRED');
 if(live&&env.COMMERCIAL_SCT_RUNTIME_ENABLED!=='true'&&env.CONNECT_ONBOARDING_ONLY_ENABLED!=='true')fail('SCT_ONBOARDING_LIVE_DISABLED');
 const liveV1=live&&env.CONNECT_ACCOUNTS_V1_LIVE_ENABLED==='true';
 const liveV1General=env.CONNECT_ACCOUNTS_V1_GENERAL_ENABLED==='true';
 if(liveV1General&&(!live||liveV1))fail('SCT_ONBOARDING_LIVE_V1_CONFIGURATION_CONFLICT');
 if((liveV1||liveV1General||reviewSupplierId)&&!/^rk_live_[A-Za-z0-9_-]+$/.test(env.STRIPE_SECRET_KEY||''))fail('SCT_ONBOARDING_LIVE_V1_RESTRICTED_CLIENT_REQUIRED');
 const liveV1SupplierId=liveV1?env.CONNECT_ACCOUNTS_V1_LIVE_SUPPLIER_ID:null;
 if(liveV1&&(typeof liveV1SupplierId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(liveV1SupplierId)))
  fail('SCT_ONBOARDING_LIVE_V1_SUPPLIER_PIN_REQUIRED');
 const wantsPilotV1=userId=>liveV1&&userId===liveV1SupplierId;
 const wantsLiveV1=u=>(liveV1General&&u.role==='supplier')||wantsPilotV1(u.user_id);
 const noMoney=(state,connectApi)=>({state,connectApi,detailsSubmitted:false,payoutsEnabled:false,recipientTransfersReady:false,bankPayoutsReady:false});
 const selectedApi=live?'v2':env.RENTINORBIT_TEST_CONNECT_ACCOUNTS_API||'v2';
 const v1Isolated=!live&&process.env.NODE_ENV==='test'&&env.NODE_ENV==='test'&&env.HOST==='127.0.0.1'&&db.name===':memory:'&&
   !env.RAILWAY_VOLUME_MOUNT_PATH&&!env.DATABASE_URL&&env.COMMERCIAL_SCT_RUNTIME_ENABLED!=='true';
 if(!['v1','v2'].includes(selectedApi)||(selectedApi==='v1'&&!v1Isolated))fail('SCT_ONBOARDING_TEST_V1_ISOLATION_REQUIRED');
 const platform=await stripe.accounts.retrieve();
 if(!/^acct_[A-Za-z0-9]+$/.test(platform?.id||'')||(live&&platform.id!==env.COMMERCIAL_STRIPE_PLATFORM_ACCOUNT_ID))fail('SCT_ONBOARDING_PLATFORM_MISMATCH');
 const connectApi='v2_recipient_sct_'+mode;
 const tableExists=name=>!!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name);
 function liveV1BusinessContext(u,entityType){
  // Use only canonical public offer evidence. An absent listing is not an error.
  const offer=readPublicRentalPath?.(u),path=offer?.path;
  const url=origin==='https://rentinorbit.com'&&normalizedEmail(offer?.ownerEmail)===normalizedEmail(u.email)&&
   typeof path==='string'&&/^\/listing\/[a-zA-Z0-9_-]+\/[a-z0-9][a-z0-9-]{0,79}$/.test(path)?origin+path:null;
  let companyName;
  // A verified trader alone might trade as an individual. Require the separate reviewed legal entity record and an exact name match.
  if(entityType==='company'&&tableExists('marketplace_trader_profiles')&&tableExists('accounting_supplier_profiles')){
   const trader=db.prepare('SELECT legal_name,verified_at FROM marketplace_trader_profiles WHERE user_id=?').get(u.user_id);
   const company=db.prepare("SELECT legal_name FROM accounting_supplier_profiles WHERE supplier_email=? COLLATE NOCASE AND legal_kind='company' AND reviewed=1").get(u.email);
   if(trader?.verified_at&&company?.legal_name===trader.legal_name&&typeof trader.legal_name==='string'&&trader.legal_name.trim()&&trader.legal_name.length<=180)
    companyName=trader.legal_name;
  }
  return {businessProfile:{product_description:'Rental of goods through the RentInOrbit marketplace.',...(url?{url}:{})},companyName};
 }
 const testDashboardEnabled=!live&&env.RENTINORBIT_TEST_EXPRESS_DASHBOARD_LINK_ENABLED==='true';
 const origin=new URL(env.PUBLIC_BASE_URL||env.APP_URL).origin;
 const v1=createExpressV1Adapter(stripe,origin,{live});
 const v1ConnectApi=live?liveV1Api:'v1_express_sct_test';
 // Legacy commands already use the original v2 route. The versioned v1 key
 // is written in the same INSERT as its immutable payload, before calling Stripe.
 const isV1=row=>row?.request_key?.startsWith('sct-recipient-accounts-v1:')===true;
 db.exec(`CREATE TABLE IF NOT EXISTS sct_supplier_onboarding(user_id TEXT PRIMARY KEY,user_email TEXT NOT NULL,
  mode TEXT NOT NULL,platform_account TEXT NOT NULL,entity_type TEXT NOT NULL,payload TEXT NOT NULL,digest TEXT NOT NULL,
  request_key TEXT NOT NULL UNIQUE,created_ms INTEGER NOT NULL,account_id TEXT UNIQUE,status TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS sct_onboarding_operation_locks(
  user_id TEXT PRIMARY KEY,lease_token TEXT NOT NULL,leased_ms INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS sct_onboarding_provider_history(
  event_id INTEGER PRIMARY KEY,operation_id TEXT NOT NULL,user_id TEXT NOT NULL,request_key TEXT NOT NULL,
  api_family TEXT NOT NULL,event_type TEXT NOT NULL,stripe_request_id TEXT,created_ms INTEGER NOT NULL,
  UNIQUE(operation_id,event_type));
 CREATE TABLE IF NOT EXISTS sct_onboarding_v2_reconciliations(
  user_id TEXT PRIMARY KEY,original_request_key TEXT NOT NULL UNIQUE,original_command_json TEXT NOT NULL,
  reviewer_user_id TEXT NOT NULL,evidence_json TEXT NOT NULL,reconciled_ms INTEGER NOT NULL);
 CREATE TRIGGER IF NOT EXISTS sct_onboarding_provider_history_no_update BEFORE UPDATE ON sct_onboarding_provider_history BEGIN SELECT RAISE(ABORT,'onboarding history is immutable'); END;
 CREATE TRIGGER IF NOT EXISTS sct_onboarding_provider_history_no_delete BEFORE DELETE ON sct_onboarding_provider_history BEGIN SELECT RAISE(ABORT,'onboarding history is immutable'); END;
 CREATE TRIGGER IF NOT EXISTS sct_onboarding_v2_reconciliations_no_update BEFORE UPDATE ON sct_onboarding_v2_reconciliations BEGIN SELECT RAISE(ABORT,'onboarding reconciliation is immutable'); END;
 CREATE TRIGGER IF NOT EXISTS sct_onboarding_v2_reconciliations_no_delete BEFORE DELETE ON sct_onboarding_v2_reconciliations BEGIN SELECT RAISE(ABORT,'onboarding reconciliation is immutable'); END;`);
 function owner(user){const row=db.prepare('SELECT user_id,email,role,display_name,business_name FROM app_users WHERE user_id=?').get(user?.userId);
  if(!row||row.email.toLowerCase()!==user.email?.toLowerCase()||!['supplier','admin'].includes(row.role))fail('SCT_ONBOARDING_AUTHENTICATED_OWNER_REQUIRED');return row;}
 function verifyGeneralEligibility(u){
  if(!liveV1General)return;
  if(u.role!=='supplier')fail('SCT_ONBOARDING_AUTHENTICATED_SUPPLIER_REQUIRED');
  if(!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='supplier_account_risk_evidence_v1'").get()||
     !db.prepare("SELECT 1 FROM supplier_account_risk_evidence_v1 WHERE actor_user_id=? AND version='rio-supplier-account-risk-lt-v1'").get(u.user_id))
   fail('SCT_ONBOARDING_SUPPLIER_CONSENT_REQUIRED');
 }
 function command(user){const u=owner(user),r=db.prepare('SELECT * FROM sct_supplier_onboarding WHERE user_id=?').get(u.user_id);
  if(r&&(r.mode!==mode||r.platform_account!==platform.id||r.user_email.toLowerCase()!==u.email.toLowerCase()||r.digest!==hash(r.payload)))fail('SCT_ONBOARDING_IMMUTABLE_BINDING_CONFLICT');
  if(isV1(r)){
   if(!(live?wantsLiveV1(u):v1Isolated))fail(live?'SCT_ONBOARDING_LIVE_V1_DISABLED':'SCT_ONBOARDING_TEST_V1_ISOLATION_REQUIRED');
   if(liveV1General&&ownerReceipt(u)&&!connectV1PilotHasReceipt(db,u.user_id))
    fail('SCT_ONBOARDING_RECONCILIATION_REQUIRED');
  }
  return r;
 }
 // Lock each owner across both API families and across process instances; a
 // recovered worker must re-check its fencing token before changing a binding.
 const active=new Set();
 async function locked(userId,work){
  if(active.has(userId))fail('SCT_ONBOARDING_OPERATION_IN_PROGRESS');
  const token=randomUUID(),leaseAt=now();
  const got=db.prepare(`INSERT INTO sct_onboarding_operation_locks VALUES(?,?,?)
    ON CONFLICT(user_id) DO UPDATE SET lease_token=excluded.lease_token,leased_ms=excluded.leased_ms
    WHERE sct_onboarding_operation_locks.leased_ms<?`).run(userId,token,leaseAt,leaseAt-attemptLeaseMs);
  if(got.changes!==1)fail('SCT_ONBOARDING_OPERATION_IN_PROGRESS');
  active.add(userId);
  function renew(){
   if(db.prepare('UPDATE sct_onboarding_operation_locks SET leased_ms=? WHERE user_id=? AND lease_token=?').run(now(),userId,token).changes!==1)
    fail('SCT_ONBOARDING_OPERATION_IN_PROGRESS');
  }
  try{return await work(renew);}
  finally{
   active.delete(userId);
   db.prepare('DELETE FROM sct_onboarding_operation_locks WHERE user_id=? AND lease_token=?').run(userId,token);
  }
 }
 function existingBinding(u,strict=false){
  if(db.prepare('SELECT 1 FROM stripe_connections WHERE user_id=?').get(u.user_id)||
     strict&&db.prepare('SELECT 1 FROM stripe_connections WHERE user_email=? COLLATE NOCASE').get(u.email))
   fail('SCT_ONBOARDING_EXISTING_CONNECTION_REQUIRES_REVIEW');
  let mapped;try{mapped=runtime.newBookingRecipient(u.email);}catch(error){
   if(strict&&!['SCT_VERIFIED_RECIPIENT_REQUIRED','CONNECT_NO_FINANCIAL_BINDING'].includes(error?.code||error?.message))throw error;
  }
  if(mapped)fail('SCT_ONBOARDING_EXISTING_RECIPIENT_REQUIRES_REVIEW');
 }
 const ownerReceipt=u=>db.prepare('SELECT * FROM sct_onboarding_v2_reconciliations WHERE user_id=?').get(u.user_id);
 const priorReceipt=r=>db.prepare('SELECT * FROM sct_onboarding_v2_reconciliations WHERE user_id=? AND original_request_key=?').get(r.user_id,r.request_key);
 const remoteMatch=(account,u)=>account.metadata?.rentinorbitUserId===u.user_id||
   [account.email,account.contact_email].some(email=>normalizedEmail(email)===normalizedEmail(u.email));
 async function inspectRemoteAbsence(u,renew){
  // The trusted restricted key was bound to this platform before this method.
  // Read every page of both API families; never infer absence from a first page.
  let checkedV1=0,checkedV2=0,after;
  const seen=new Set();
  for(let page=0;;page++){
   if(page>=100)fail('SCT_ONBOARDING_PROVIDER_RECONCILIATION_INCOMPLETE');
   renew();
   const batch=await stripe.accounts.list({limit:100,...(after?{starting_after:after}:{})});renew();
   if(!Array.isArray(batch?.data)||typeof batch.has_more!=='boolean'||(batch.has_more&&!batch.data.length))
    fail('SCT_ONBOARDING_PROVIDER_RECONCILIATION_INCOMPLETE');
   for(const a of batch.data){
    if(!accountPattern.test(a?.id||'')||a.livemode!==undefined&&a.livemode!==true||seen.has(a.id))fail('SCT_ONBOARDING_PROVIDER_RECONCILIATION_INCOMPLETE');
    checkedV1++;seen.add(a.id);after=a.id;
    if(remoteMatch(a,u))fail('SCT_ONBOARDING_REMOTE_ACCOUNT_REQUIRES_REVIEW');
   }
   if(!batch.has_more)break;
  }
  // Check closed v2 accounts separately. The API's default list only includes
  // open accounts. Validate the response shape and its same-origin cursor
  // explicitly even on a later empty page.
  const seenV2=new Set(),apiVersion='2026-08-26.dahlia',base='https://api.stripe.com';
  // Accounts v2 limits each page to 20 (v1 separately supports 100).
  // Keep the 10,000-account safety budget and fail closed on incomplete scans.
  const v2PageSize=20,v2MaxPages=Math.ceil(10000/v2PageSize);
  for(const closed of [false,true]){
   let next=null;
   const cursors=new Set();
   for(let page=0;;page++){
    if(page>=v2MaxPages)fail('SCT_ONBOARDING_PROVIDER_RECONCILIATION_INCOMPLETE');
    renew();
    const batch=next?await stripe.rawRequest('GET',next.pathname+next.search,null,{apiVersion}):
      await stripe.v2.core.accounts.list({limit:v2PageSize,closed},{apiVersion});
    renew();
    if(!Array.isArray(batch?.data)||!Object.hasOwn(batch,'next_page_url')||
       batch.next_page_url!==null&&typeof batch.next_page_url!=='string')
     fail('SCT_ONBOARDING_PROVIDER_RECONCILIATION_INCOMPLETE');
    for(const a of batch.data){
     if(++checkedV2>=10000||!accountPattern.test(a?.id||'')||a.livemode!==true||seenV2.has(a.id))
      fail('SCT_ONBOARDING_PROVIDER_RECONCILIATION_INCOMPLETE');
     seenV2.add(a.id);
     if(remoteMatch(a,u))fail('SCT_ONBOARDING_REMOTE_ACCOUNT_REQUIRES_REVIEW');
    }
    if(batch.next_page_url===null)break;
    try{next=new URL(batch.next_page_url,base);}catch{fail('SCT_ONBOARDING_PROVIDER_RECONCILIATION_INCOMPLETE');}
    if(next.origin!==base||next.pathname!=='/v2/core/accounts'||!next.search||next.username||next.password||next.hash||cursors.has(next.href))
     fail('SCT_ONBOARDING_PROVIDER_RECONCILIATION_INCOMPLETE');
    cursors.add(next.href);
   }
  }
  renew();
  return {checkedV1,checkedV2};
 }
 function audit(operationId,r,event,requestId){
  db.prepare(`INSERT INTO sct_onboarding_provider_history(operation_id,user_id,request_key,api_family,event_type,stripe_request_id,created_ms)
   VALUES(?,?,?,?,?,?,?)`).run(operationId,r.user_id,r.request_key,isV1(r)?'v1':'v2',event,requestPattern.test(requestId||'')?requestId:null,now());
 }
 function reviewScope(admin,supplierUserId){
  if(!live||!reviewSupplierId)fail('SCT_ONBOARDING_LIVE_V1_DISABLED');
  const reviewer=owner(admin);
  if(reviewer.role!=='admin')fail('SCT_ONBOARDING_RECONCILIATION_ADMIN_REQUIRED');
  if(supplierUserId!==reviewSupplierId)fail('SCT_ONBOARDING_RECONCILIATION_TARGET_REQUIRED');
  const u=db.prepare("SELECT user_id,email FROM app_users WHERE user_id=? AND role IN ('supplier','admin')").get(supplierUserId);
  if(!u)fail('SCT_ONBOARDING_RECONCILIATION_TARGET_REQUIRED');
  return {reviewer,u,principal:{userId:u.user_id,email:u.email}};
 }
 function v2ReconciliationStatus(admin,{supplierUserId}={}){
  const {principal}=reviewScope(admin,supplierUserId);
  const r=command(principal);
  if(!r)return {state:'no_prior_attempt'};
  if(isV1(r))return {state:r.account_id?'v1_linked':'v1_already_started'};
  if(r.account_id)return {state:'v2_already_linked'};
  const expectedRequestFingerprint=hash(r.request_key);
  if(r.status!=='provider_access_denied')return {state:'previous_attempt_uncertain',expectedRequestFingerprint};
  return {state:connectV1ReceiptApproved(priorReceipt(r),r)?'reconciled':'requires_workbench_review',expectedRequestFingerprint};
 }
 async function reconcileV2ForLiveV1(admin,{supplierUserId,expectedRequestFingerprint,stripeRequestIds,workbenchEvidenceReference,historyComplete,noAccountCreated}={}){
  const {reviewer,u,principal}=reviewScope(admin,supplierUserId);
  if(typeof expectedRequestFingerprint!=='string'||!/^[a-f0-9]{64}$/.test(expectedRequestFingerprint)||
     !completeConnectV1Proof({stripeRequestIds,workbenchEvidenceReference,historyComplete,noAccountCreated}))
   fail('SCT_ONBOARDING_RECONCILIATION_EVIDENCE_REQUIRED');
  return locked(u.user_id,async renew=>{
   const r=command(principal);
   if(!r||isV1(r)||r.account_id||r.status!=='provider_access_denied'||hash(r.request_key)!==expectedRequestFingerprint)
    fail('SCT_ONBOARDING_RECONCILIATION_BINDING_MISMATCH');
   existingBinding(u,true);
   const saved=priorReceipt(r);
   if(saved){
    if(!connectV1ReceiptApproved(saved,r))fail('SCT_ONBOARDING_IMMUTABLE_BINDING_CONFLICT');
    const originalEvidence=JSON.parse(saved.evidence_json);
    if(stripeRequestIds.length!==originalEvidence.stripeRequestIds.length||
       stripeRequestIds.some(id=>!originalEvidence.stripeRequestIds.includes(id))||
       workbenchEvidenceReference!==originalEvidence.workbenchEvidenceReference)
     fail('SCT_ONBOARDING_RECONCILIATION_EVIDENCE_MISMATCH');
    return {state:'reconciled',nextApi:liveV1Api,expectedRequestFingerprint};
   }
   // Every new attempt has a BEFORE-send record; transport uncertainty,
   // an unproven rejection or any success permanently blocks auto-cutover.
   const rows=db.prepare('SELECT operation_id,event_type,stripe_request_id FROM sct_onboarding_provider_history WHERE user_id=? AND request_key=? ORDER BY event_id').all(u.user_id,r.request_key);
   const reviewed=new Set(stripeRequestIds),operations=new Map();
   for(const entry of rows){
    if(entry.event_type==='started')operations.set(entry.operation_id,false);
    else if(entry.event_type==='denied'&&operations.get(entry.operation_id)===false&&reviewed.has(entry.stripe_request_id))
     operations.set(entry.operation_id,true);
    else fail('SCT_ONBOARDING_RECONCILIATION_ATTEMPT_UNCERTAIN');
   }
   if([...operations.values()].some(value=>!value))fail('SCT_ONBOARDING_RECONCILIATION_ATTEMPT_UNCERTAIN');
   const inspected=await inspectRemoteAbsence(u,renew);
   const evidence={workbenchEvidenceReference,stripeRequestIds:[...stripeRequestIds],historyComplete:true,noAccountCreated:true,...inspected};
   db.transaction(()=>{
    renew();
    const current=command(principal);existingBinding(u,true);
    if(JSON.stringify(current)!==JSON.stringify(r))fail('SCT_ONBOARDING_RECONCILIATION_BINDING_MISMATCH');
    db.prepare('INSERT INTO sct_onboarding_v2_reconciliations VALUES(?,?,?,?,?,?)')
     .run(u.user_id,r.request_key,JSON.stringify(r),reviewer.user_id,JSON.stringify(evidence),now());
   }).immediate();
   return {state:'reconciled',nextApi:liveV1Api,expectedRequestFingerprint};
  });
 }
 // Retry only while the original Stripe idempotency key can safely be reused.
 const canRetry=r=>{
  const at=now();
  return isV1(r)?Number.isSafeInteger(r.created_ms)&&at>=r.created_ms&&at-r.created_ms<23*3600000:isSctOnboardingRetrySafe(r.created_ms,at);
 };
 // A replacement-key readback does not clear a denial by itself. A verified
 // rekey boundary permits replay only of an earlier, conclusively denied LIVE
 // v1 command; a later denial requires new verification. No secret is logged.
 const rekeyValue=env.CONNECT_ACCOUNTS_V1_VERIFIED_REKEY_AT_MS||'';
 const verifiedRekeyMs=/^\d{13}$/.test(rekeyValue)?Number(rekeyValue):null;
 function canRetryDeniedLiveV1(r){
  if(!liveV1General||!isV1(r)||r.account_id||r.status!=='provider_access_denied'||
     !Number.isSafeInteger(verifiedRekeyMs)||verifiedRekeyMs>now()||!canRetry(r))return false;
  const last=db.prepare(`SELECT event_type,stripe_request_id,created_ms FROM sct_onboarding_provider_history
    WHERE user_id=? AND request_key=? AND api_family='v1' ORDER BY event_id DESC LIMIT 1`).get(r.user_id,r.request_key);
  return last?.event_type==='denied'&&requestPattern.test(last.stripe_request_id||'')&&
   Number.isSafeInteger(last.created_ms)&&last.created_ms>=r.created_ms&&last.created_ms<verifiedRekeyMs;
 }
 function verify(account,r){
  if(account?.id!==r.account_id||account.livemode!==live||account.dashboard!=='express'||account.identity?.country!=='LT'||account.identity?.entity_type!==r.entity_type||
   !account.configuration?.recipient||account.configuration?.merchant||account.defaults?.responsibilities?.fees_collector!=='application'||account.defaults?.responsibilities?.losses_collector!=='application'||
   !(account.configuration.recipient.capabilities?.stripe_balance?.stripe_transfers?.requested===true||
     ['active','restricted','pending'].includes(account.configuration.recipient.capabilities?.stripe_balance?.stripe_transfers?.status)&&account.configuration.recipient.capabilities.stripe_balance.stripe_transfers.requested!==false))fail('SCT_ONBOARDING_PROVIDER_BINDING_MISMATCH');
  return account;
 }
 function connect(user,r){
  const bindingApi=isV1(r)?v1ConnectApi:connectApi;
  const existing=db.prepare('SELECT * FROM stripe_connections WHERE user_id=?').get(user.userId);
  if(existing&&(existing.stripe_account_id!==r.account_id||existing.connect_api!==bindingApi))fail('SCT_ONBOARDING_EXISTING_CONNECTION_REQUIRES_REVIEW');
  const at=new Date(now()).toISOString();
  db.prepare(`INSERT INTO stripe_connections(user_id,user_email,stripe_account_id,created_at,updated_at,connect_api,transfer_capability_status,requirements_json)
   VALUES(?,?,?,?,?,?,'unknown','[]') ON CONFLICT(user_id) DO UPDATE SET updated_at=excluded.updated_at`).run(user.userId,user.email,r.account_id,at,at,bindingApi);
 }
 function verifyLiveV1Connection(user,r){
  const existing=db.prepare('SELECT * FROM stripe_connections WHERE user_id=?').get(user.userId);
  if(!existing||existing.stripe_account_id!==r.account_id||existing.connect_api!==liveV1Api||
     normalizedEmail(existing.user_email)!==normalizedEmail(user.email))
   fail('SCT_ONBOARDING_EXISTING_CONNECTION_REQUIRES_REVIEW');
 }
 async function trustedPrivateTestPin(user){
  const u=owner(user);if(live||env.PRIVATE_TEST_ENABLED!=='true'||u.role!=='admin'||u.email.toLowerCase()!==String(env.PRIVATE_TEST_OWNER_EMAIL||'').toLowerCase())return null;
  let mapped;try{mapped=runtime.newBookingRecipient(u.email);}catch{return null;}
  if(mapped.account_id!==env.PRIVATE_TEST_RECIPIENT_ID)return null;
  const a=await stripe.v2.core.accounts.retrieve(mapped.account_id,{include}),r={account_id:mapped.account_id,entity_type:a.identity?.entity_type};
  if(!['individual','company'].includes(r.entity_type))fail('SCT_ONBOARDING_PROVIDER_BINDING_MISMATCH');verify(a,r);return r;
 }
 async function status(user){
  const u=owner(user),r=command(user)||await trustedPrivateTestPin(user);
  if(liveV1General&&(!r?.account_id||isV1(r)))verifyGeneralEligibility(u);
  if(!r)return noMoney(liveV1General&&ownerReceipt(u)?'reconciliation_required':'not_created',wantsLiveV1(u)?v1ConnectApi:connectApi);
  if(isV1(r)&&r.account_id){
   if(live)verifyLiveV1Connection(user,r);
   const state=await v1.status(r);
   if(live&&state.recipientTransfersReady&&state.bankPayoutsReady&&state.payoutsEnabled)
    await runtime.registerRecipient(user.email,r.account_id,r.entity_type,v1ConnectApi);
   if(!live||db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('connect_v1_verified_events','connect_bank_payouts')").get().n!==2)return state;
   // Report only a payout re-read after a signed LIVE v1 Connect event for this owner.
   const paid=db.prepare(`SELECT p.payout_id,p.amount,p.currency,p.status FROM connect_bank_payouts p
    WHERE p.account_id=? AND EXISTS (SELECT 1 FROM connect_v1_verified_events e
     WHERE e.account_id=p.account_id AND e.user_id=? AND e.object_id=p.payout_id AND e.event_type LIKE 'payout.%')
    ORDER BY p.checked_at DESC,p.payout_id DESC LIMIT 1`).get(r.account_id,r.user_id);
   return {...state,bankPayoutExecuted:paid?.status==='paid',bankReceiptConfirmed:false,lastBankPayout:paid||null};
  }
  if(!r.account_id){
   const receipt=live&&!isV1(r)?priorReceipt(r):null,migration=wantsLiveV1(u)&&!isV1(r);
   const state=migration?(r.status==='provider_access_denied'&&connectV1ReceiptApproved(receipt,r)?'retry_available':'reconciliation_required'):
    receipt?'reconciliation_required':canRetry(r)?(r.status==='provider_access_denied'&&!canRetryDeniedLiveV1(r)?'retry_after_permission':'retry_available'):'reconciliation_required';
   return noMoney(state,isV1(r)||migration?v1ConnectApi:connectApi);
  }
  const a=verify(await stripe.v2.core.accounts.retrieve(r.account_id,{include}),r);
  const checked=inspectIsolatedSctRecipientAccount(a,{expectedAccountId:r.account_id,expectedCountry:'LT',expectedEntityType:r.entity_type});
  const requirements=Array.isArray(a.requirements?.entries)?a.requirements.entries:Array.isArray(a.requirements?.currently_due)?a.requirements.currently_due:[];
  if(!checked.blocked){connect(user,r);await runtime.registerRecipient(user.email,r.account_id,r.entity_type);}
  const hasPayoutRecords=!!db.prepare("SELECT 1 FROM sqlite_master WHERE name='connect_bank_payouts'").get();
  const paid=hasPayoutRecords?db.prepare("SELECT payout_id,amount,currency,status FROM connect_bank_payouts WHERE account_id=? ORDER BY checked_at DESC LIMIT 1").get(r.account_id):null;
  // Read only previously reconciled TEST events, not unverified webhook payloads.
  const testHistory=!live&&hasPayoutRecords?db.prepare("SELECT amount,currency,status,checked_at AS checkedAt FROM connect_bank_payouts WHERE account_id=? ORDER BY checked_at DESC,payout_id DESC LIMIT 12").all(r.account_id):[];
  return {state:checked.blocked?'needs_information':'active',accountId:r.account_id,connectApi,
   ...(!live?{testExpressDashboardEligible:testDashboardEnabled&&!checked.blocked,testPayoutHistory:testHistory}:{}),
   recipientTransfersReady:!checked.blocked,detailsSubmitted:!checked.blocked,payoutsEnabled:false,bankPayoutsReady:false,
   ...(env.CONNECT_BANK_READBACK_ENABLED==='true'?await inspectBankPayoutReadiness(stripe,r.account_id,live):{bankPayoutReadiness:'not_checked',bankPayoutExecuted:false}),
   bankPayoutExecuted:paid?.status==='paid',bankReceiptConfirmed:false,lastBankPayout:paid||null,
   currentlyDue:requirements.map(x=>typeof x==='string'?x:x.description||x.reference||x.type||'Stripe review required')};
 }
 async function create(user,{country,legalEntityType,onboardingRequested}={}){
  const u=owner(user);if(country!=='LT'||!['individual','company'].includes(legalEntityType)||onboardingRequested!==true)fail('SCT_ONBOARDING_EXPLICIT_LT_REQUEST_REQUIRED');
  return locked(u.user_id,async renew=>{
   let r=command(user);
   if(liveV1General&&(!r?.account_id||isV1(r)))verifyGeneralEligibility(u);
   if(live&&reviewSupplierId===u.user_id&&!wantsLiveV1(u))fail('SCT_ONBOARDING_LIVE_V1_DISABLED');
   if(wantsPilotV1(u.user_id)&&!connectV1PilotHasReceipt(db,u.user_id))fail('SCT_ONBOARDING_RECONCILIATION_REQUIRED');
   if(liveV1General&&!r&&ownerReceipt(u))fail('SCT_ONBOARDING_RECONCILIATION_REQUIRED');
   if(!r){const pinned=await trustedPrivateTestPin(user);if(pinned){if(pinned.entity_type!==legalEntityType)fail('SCT_ONBOARDING_ENTITY_IMMUTABLE');return status(user);}}
   if(r&&r.entity_type!==legalEntityType)fail('SCT_ONBOARDING_ENTITY_IMMUTABLE');
   if(r?.account_id)return status(user);
   const useLiveV1=wantsLiveV1(u),transition=r&&useLiveV1&&!isV1(r);
   // Once the original v2 operation is conclusively sealed, disabling the
   // alternate route is a halt, not permission to reissue that v2 operation.
   if(live&&r&&!isV1(r)&&!useLiveV1&&priorReceipt(r))fail('SCT_ONBOARDING_LIVE_V1_DISABLED');
   if(!r||transition){
    existingBinding(u,useLiveV1);
    const previous=r, receipt=transition?priorReceipt(r):null;
    if(transition&&(!connectV1ReceiptApproved(receipt,r)||r.status!=='provider_access_denied'))
     fail('SCT_ONBOARDING_RECONCILIATION_REQUIRED');
    // Recheck provider absence at conversion; a previous Workbench receipt
    // can never authorize adoption of a subsequently discovered account.
    if(useLiveV1)await inspectRemoteAbsence(u,renew);
    const useV1=useLiveV1||selectedApi==='v1';
    const initialPayload=useV1?null:{contact_email:u.email,display_name:String(u.business_name||u.display_name||'RentInOrbit supplier').slice(0,120),dashboard:'express',
     identity:{country:'LT',entity_type:legalEntityType},configuration:{recipient:{capabilities:{stripe_balance:{stripe_transfers:{requested:true}}}}},
     defaults:{currency:'eur',responsibilities:{fees_collector:'application',losses_collector:'application'}},
     metadata:{rentinorbitUserId:u.user_id,platformAccount:platform.id,paymentFlow:'separate_charges_and_transfers'},include};
    const key=(useV1?'sct-recipient-accounts-v1:':'sct-recipient:')+mode+':'+platform.id+':'+u.user_id+':v1';
    db.transaction(()=>{
     renew();
     const current=command(user);
     const currentOwner=owner(user);
     if(liveV1General){
      verifyGeneralEligibility(currentOwner);
      existingBinding(currentOwner,true);
      if(!current&&ownerReceipt(currentOwner))fail('SCT_ONBOARDING_RECONCILIATION_REQUIRED');
     }
     if(JSON.stringify(current)!==JSON.stringify(previous))fail('SCT_ONBOARDING_IMMUTABLE_BINDING_CONFLICT');
     if(transition){
      if(!connectV1ReceiptApproved(priorReceipt(current),current))fail('SCT_ONBOARDING_RECONCILIATION_REQUIRED');
      if(db.prepare('DELETE FROM sct_supplier_onboarding WHERE user_id=? AND request_key=? AND account_id IS NULL').run(u.user_id,previous.request_key).changes!==1)
       fail('SCT_ONBOARDING_IMMUTABLE_BINDING_CONFLICT');
     }
     // Never rebuild an existing command; this branch persists a fresh v1 command after ownership/transition checks.
     const context=useV1&&useLiveV1&&liveV1General?liveV1BusinessContext(currentOwner,legalEntityType):undefined;
     const serialized=JSON.stringify(useV1?v1.payload(currentOwner,platform.id,legalEntityType,context):initialPayload);
     db.prepare("INSERT INTO sct_supplier_onboarding VALUES(?,?,?,?,?,?,?,?,?,NULL,'uncertain')").run(u.user_id,u.email,mode,platform.id,legalEntityType,serialized,hash(serialized),key,now());
    }).immediate();
    r=command(user);
   }
   if(liveV1General){
    const currentOwner=owner(user);
    verifyGeneralEligibility(currentOwner);
    // A restart is a replay of the immutable v1 request, not another account.
    // Re-check local ownership even for a replay and never retry a legacy v2 here.
    if(!isV1(r))fail('SCT_ONBOARDING_RECONCILIATION_REQUIRED');
    existingBinding(currentOwner,true);
   }
   if(!canRetry(r))fail('SCT_ONBOARDING_RECONCILIATION_REQUIRED');
   if(liveV1General&&r.status==='provider_access_denied'){
    if(!canRetryDeniedLiveV1(r))fail('SCT_ONBOARDING_PROVIDER_ACCESS_DENIED');
    // A rekey does not waive duplicate checks. Keep the original payload and
    // idempotency key and exhaust the v1, open v2, and closed v2 read lists.
    await inspectRemoteAbsence(u,renew);
    if(!canRetry(r))fail('SCT_ONBOARDING_RECONCILIATION_REQUIRED');
    if(!canRetryDeniedLiveV1(r))fail('SCT_ONBOARDING_PROVIDER_ACCESS_DENIED');
   }
   renew();
   const operationId=randomUUID();let a;
   audit(operationId,r,'started');
   try{
    a=isV1(r)?await v1.create(JSON.parse(r.payload),r.request_key):await stripe.v2.core.accounts.create(JSON.parse(r.payload),{idempotencyKey:r.request_key});
   }catch(error){
    const denied=providerAccessDenied(error)&&requestPattern.test(error?.requestId||'');
    audit(operationId,r,denied?'denied':'uncertain',error?.requestId);
    renew();
    if(error?.statusCode===403)db.prepare("UPDATE sct_supplier_onboarding SET status='provider_access_denied' WHERE user_id=? AND request_key=? AND account_id IS NULL").run(u.user_id,r.request_key);
    throw error;
   }
   audit(operationId,r,'returned',a?.lastResponse?.requestId);renew();
   if(!accountPattern.test(a?.id||''))fail('SCT_ONBOARDING_RECONCILIATION_REQUIRED');
   const binding={...r,account_id:a.id};
   const verified=isV1(r)?await v1.retrieve(binding):verify(await stripe.v2.core.accounts.retrieve(a.id,{include}),binding);
   const account=verified?.account??verified;
   if(account.metadata?.rentinorbitUserId!==u.user_id||account.metadata?.platformAccount!==platform.id)fail('SCT_ONBOARDING_PROVIDER_OWNERSHIP_MISMATCH');
   db.transaction(()=>{
    renew();
    const current=command(user);
    if(current?.request_key!==r.request_key||current.account_id&&current.account_id!==a.id)fail('SCT_ONBOARDING_ACCOUNT_CONFLICT');
    db.prepare("UPDATE sct_supplier_onboarding SET account_id=?,status='created' WHERE user_id=? AND request_key=? AND account_id IS NULL").run(a.id,u.user_id,r.request_key);
    if(!isV1(r)||live)connect(user,binding);
   }).immediate();
   return status(user);
  });
 }
 async function account(user){const r=command(user)||await trustedPrivateTestPin(user);if(!r?.account_id)fail('SCT_ONBOARDING_CREATE_ACCOUNT_FIRST');
  if(isV1(r)){
   if(live){verifyGeneralEligibility(owner(user));verifyLiveV1Connection(user,r);}
   else await v1.retrieve(r);
   // The live link/dashboard adapter performs its own provider readback.
  }else verify(await stripe.v2.core.accounts.retrieve(r.account_id,{include}),r);
  return r;
 }
 async function hostedLink(user){const r=await account(user);
  if(isV1(r))return v1.link(r);
  const link=await stripe.v2.core.accountLinks.create({account:r.account_id,use_case:{type:'account_onboarding',account_onboarding:{configurations:['recipient'],collection_options:{fields:'currently_due'},
   refresh_url:origin+'/?view=supplier-payouts&stripe_onboarding=refresh',return_url:origin+'/?view=supplier-payouts&stripe_onboarding=return'}}});
  const url=new URL(link.url);if(link.livemode!==live||link.account!==r.account_id||url.protocol!=='https:'||url.hostname!=='connect.stripe.com'||url.username||url.password)fail('SCT_ONBOARDING_UNTRUSTED_LINK');
  return {url:url.toString(),expiresAt:link.expires_at,mode:'hosted',connectApi};
 }
 async function session(user){const r=await account(user);
  if(isV1(r))fail(live?'SCT_ONBOARDING_LIVE_V1_HOSTED_ONLY':'SCT_ONBOARDING_TEST_V1_HOSTED_ONLY');
  const s=await stripe.accountSessions.create({account:r.account_id,components:{account_onboarding:{enabled:true},notification_banner:{enabled:true}}});
  if(s.account!==r.account_id||typeof s.client_secret!=='string'||!s.client_secret.startsWith('acs_'))fail('SCT_ONBOARDING_SESSION_INVALID');
  return {accountId:r.account_id,clientSecret:s.client_secret,mode:'embedded',connectApi};}
 async function dashboard(user){
  const r=await account(user);
  if(!live){
   if(!testDashboardEnabled)fail('SCT_ONBOARDING_TEST_DASHBOARD_NOT_ENABLED');
   if(isV1(r))return v1.dashboard(r);
   // Accounts v2 accounts use a v2 Dashboard Account Link, not a v1 Login Link.
   const a=verify(await stripe.v2.core.accounts.retrieve(r.account_id,{include}),r);
   if(inspectIsolatedSctRecipientAccount(a,{expectedAccountId:r.account_id,expectedCountry:'LT',expectedEntityType:r.entity_type}).blocked)fail('SCT_ONBOARDING_TEST_DASHBOARD_NOT_READY');
   const link=await stripe.v2.core.accountLinks.create({account:r.account_id,use_case:{type:'account_dashboard',
    account_dashboard:{refresh_url:origin+'/?view=supplier-payouts&stripe_dashboard=refresh'}}},{apiVersion:'2026-11-18.endive'});
   const url=new URL(link.url);
   if(link.livemode!==false||link.account!==r.account_id||link.use_case?.type!=='account_dashboard'||url.protocol!=='https:'||
    !['accounts.stripe.com','connect.stripe.com','dashboard.stripe.com'].includes(url.hostname)||url.port||url.username||url.password)fail('SCT_ONBOARDING_UNTRUSTED_LINK');
   return {url:url.toString(),mode:'test',accountId:r.account_id};
  }
  if(isV1(r))return v1.dashboard(r);
  const link=await stripe.accounts.createLoginLink(r.account_id),url=new URL(link.url);
  if(url.protocol!=='https:'||!['connect.stripe.com','dashboard.stripe.com'].includes(url.hostname)||url.username||url.password)fail('SCT_ONBOARDING_UNTRUSTED_LINK');return {url:url.toString()};}
 return {create,status,hostedLink,session,dashboard,reconcileV2ForLiveV1,v2ReconciliationStatus};
}
