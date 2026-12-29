import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import http from 'node:http';import https from 'node:https';import {syncBuiltinESMExports} from 'node:module';
// Run from the repository root, against a synthetic in-memory SQLite fixture.
// Never run against a deployment or external database; all Stripe calls are mocked.
if(process.env.RAILWAY_ENVIRONMENT_ID||process.env.NODE_ENV==='production'||process.env.DATABASE_URL)
 throw Error('SYNTHETIC_ISOLATION_REQUIRED');
process.env.NODE_ENV='test';process.env.DB_PATH=':memory:';process.env.RENTINORBIT_DB_PATH=':memory:';
process.env.RENTINORBIT_LISTING_INTAKE_ONLY='false';

let networkCalls=0;for(const lib of [http,https]){lib.request=()=>{networkCalls++;throw Error('NETWORK_PROHIBITED');};lib.get=lib.request;}syncBuiltinESMExports();
const {db,closeDatabase}=await import('./db.js');
if(db.name!==':memory:')throw Error('SYNTHETIC_SQLITE_REQUIRED');
import {inspectClosedPrivatePilot} from './modules/closed-private-pilot-preflight.js';
import {closedLaunchInventory} from './modules/closed-launch-inventory.js';
import {LIVE_EXPRESS_V1_CONNECT_API} from './modules/connect-readiness.js';
const env={RENTINORBIT_LISTING_INTAKE_ONLY:'true',RENTINORBIT_PUBLIC_LISTING_INTAKE:'true',COMMERCIAL_SCT_RUNTIME_ENABLED:'false',COMMISSION_ISSUANCE_ENABLED:'false',CONNECT_PLATFORM_ACCOUNT_ID:'acct_SyntheticPlatform'};
const hash=s=>createHash('sha256').update(s).digest('hex');
const owner='synthetic_private_user',email='private@example.invalid',account='acct_SyntheticRecipient',listing='synthetic_listing',platform=env.CONNECT_PLATFORM_ACCOUNT_ID,key='sct-recipient-accounts-v1:live:'+platform+':'+owner+':v1',created=Date.now()-4000,at=new Date(created+3000).toISOString();
for(const t of ['sct_supplier_onboarding','sct_onboarding_provider_history','commercial_sct_recipients']){
 const file=t.startsWith('sct_')?'./modules/sct-supplier-onboarding.js':'./modules/commercial-sct-runtime.js';
 const source=readFileSync(file,'utf8');
 const start=source.indexOf('CREATE TABLE IF NOT EXISTS '+t+'(');
 const end=source.indexOf(');',start);
 assert.ok(start>=0&&end>start);
 let ddl=source.slice(start,end+2).replaceAll('\${currentV2Api}','v2_recipient_sct_live');
 db.exec(ddl);
}
db.prepare("INSERT INTO app_users (user_id,email,password_salt,password_hash,role,created_at,updated_at,marketplace_trader_status,marketplace_trader_declared_at) VALUES (?,?,?,?,?,?,?,?,?)").run(owner,email,'synthetic','synthetic','supplier',at,at,'private',at);
db.prepare("INSERT INTO rental_listings (listing_id,owner_email,title,total_quantity,moderation_status,lifecycle_status) VALUES (?,?,?,?,?,?)").run(listing,email,'synthetic',1,'active','active');
let checkCount=0;function check(condition,label){assert.ok(condition,label);checkCount++;}
let snapshot=closedLaunchInventory(db,env);check(snapshot.privateV1?.privateDeclaredSuppliers===1&&snapshot.privateV1.activeListings===1,'actual SQLite private listing');check(snapshot.privateV1.tupleSha256===null,'no connection no digest');
db.prepare("INSERT INTO stripe_connections (user_id,user_email,stripe_account_id,created_at,updated_at,connect_api,transfer_capability_status,requirements_json) VALUES (?,?,?,?,?,?,?,?)").run(owner,email,account,at,at,LIVE_EXPRESS_V1_CONNECT_API,'active','[]');
const body=JSON.stringify({email,country:'LT',business_type:'individual',metadata:{rentinorbitUserId:owner,platformAccount:platform,rentinorbitOnboardingApi:'v1',paymentFlow:'separate_charges_and_transfers'}});
db.prepare("INSERT INTO sct_supplier_onboarding (user_id,user_email,mode,platform_account,entity_type,payload,digest,request_key,created_ms,account_id,status) VALUES (?,?,?,?,?,?,?,?,?,?,?)").run(owner,email,'live',platform,'individual',body,hash(body),key,created,account,'created');
db.prepare("INSERT INTO sct_onboarding_provider_history (operation_id,user_id,request_key,api_family,event_type,stripe_request_id,created_ms) VALUES (?,?,?,?,?,?,?)").run('syntheticOp',owner,key,'v1','started',null,created+1000);
db.prepare("INSERT INTO sct_onboarding_provider_history (operation_id,user_id,request_key,api_family,event_type,stripe_request_id,created_ms) VALUES (?,?,?,?,?,?,?)").run('syntheticOp',owner,key,'v1','returned','req_Synthetic',created+2000);
db.prepare("INSERT INTO commercial_sct_recipients (email,account_id,entity_type,connect_api) VALUES (?,?,?,?)").run(email,account,'individual',LIVE_EXPRESS_V1_CONNECT_API);

const buyer='synthetic_distinct_customer',buyerEmail='renter@example.invalid';
db.prepare("INSERT INTO app_users (user_id,email,password_salt,password_hash,role,created_at,updated_at,marketplace_trader_status) VALUES (?,?,?,?,?,?,?,?)").run(buyer,buyerEmail,'synthetic','synthetic','customer',at,at,'undeclared');
const pin=hash(JSON.stringify([account,owner,listing])),rd=hash(buyerEmail);
const testEnv={...env,RENTINORBIT_CATALOG_ONLY:'false',STRIPE_LIVE_CONNECT_CANDIDATE_KEY:'rk_live_SYNTHETICCONNECT000000',STRIPE_LIVE_PAYMENTS_CANDIDATE_KEY:'rk_live_SYNTHETICPAYMENTS00000',CLOSED_PRIVATE_PILOT_PREFLIGHT_DIGEST:pin,CLOSED_PRIVATE_PILOT_RENTER_DIGEST:rd,STRIPE_WEBHOOK_SECRET:'whsec_SYNTHETICPLATFORM00000',STRIPE_CONNECT_WEBHOOK_SECRET:'whsec_SYNTHETICCONNECT00000',SCT_STRIPE_FEE_PAYER:'platform'};
const provider={id:account,object:'account',country:'LT',type:'none',business_type:'individual',default_currency:'eur',
  controller:{is_controller:true,stripe_dashboard:{type:'express'},fees:{payer:'application'},losses:{payments:'application'}},capabilities:{transfers:'active'},
  metadata:{rentinorbitUserId:owner,platformAccount:platform,paymentFlow:'separate_charges_and_transfers',rentinorbitOnboardingApi:'v1'},
  details_submitted:true,payouts_enabled:true,requirements:{currently_due:[],past_due:[],pending_verification:[],errors:[],disabled_reason:null}};
const platformAcct={id:platform,charges_enabled:true,payouts_enabled:true,details_submitted:true,capabilities:{card_payments:'active'},requirements:{currently_due:[],past_due:[]}};
const bank={object:'bank_account',currency:'eur',status:'new',default_for_currency:true,available_payout_methods:['standard'],requirements:{currently_due:[],past_due:[],pending_verification:[],errors:[]}};
let calls=0;
function makeClient(overrides={},bankOverride={}){
 return ()=>({accounts:{retrieve:async(id)=>{calls++;return id?{...provider,...overrides}:platformAcct;},
 listExternalAccounts:async()=>{calls++;return {has_more:false,data:[{...bank,...bankOverride}]}}},balance:{retrieve:async()=>{calls++;return {livemode:true}}}});
}
async function deny(e=testEnv,client=makeClient()){
 let denied=false;try{await inspectClosedPrivatePilot({db,env:e,makeClient:client})}catch(x){denied=true}
 assert.ok(denied);checkCount++;
}
let before=db.prepare('SELECT total_changes() n').get().n;
assert.equal((await inspectClosedPrivatePilot({db,env:{...testEnv,CLOSED_PRIVATE_PILOT_PREFLIGHT_DIGEST:''},makeClient:makeClient()})).state,'disabled');checkCount++;
assert.equal(calls,0);checkCount++;
await deny({...testEnv,COMMERCIAL_SCT_RUNTIME_ENABLED:'true'});
let p=await inspectClosedPrivatePilot({db,env:testEnv,makeClient:makeClient()});
for(let k of ['exactRecipient','paymentsPlatformReady','paymentBalanceLive','connectPlatformReady','recipientReady','renterMatch','liveWebhookSecretsConfigured','commercialConfigCostReady'])check(p[k]===true,k);
check(!p.approvalRowExists&&!p.approvalInserted,'no approval by default');
let known=await inspectClosedPrivatePilot({db,env:{...testEnv,CLOSED_PRIVATE_PILOT_KNOWN_ACCOUNTS_JSON:JSON.stringify([{label:'supplier',digest:hash(email)},{label:'customer',digest:hash(buyerEmail)},{label:'admin',digest:hash('absent@example.invalid')}])},makeClient:makeClient()});
check(known.registeredRoles.customer===1&&known.registeredRoles.supplier===1&&known.registeredRoles.admin===0,'real role counts');
check(known.knownAccounts[0].exists&&known.knownAccounts[0].role==='supplier'&&known.knownAccounts[1].role==='customer'&&!known.knownAccounts[2].exists,'known account hash match');
check(db.prepare('SELECT total_changes() n').get().n===before,'read-only preflight');
check(!JSON.stringify(p).includes(account)&&!JSON.stringify(p).includes(email)&&!JSON.stringify(p).includes(buyerEmail),'sanitized');
const hostSource=readFileSync('./modules/listing-intake-storage.js','utf8');
const readHostId=k=>{const found=hostSource.match(new RegExp("const "+k+"='([^']+)'"));if(!found)throw Error('SYNTHETIC_HOST_FIXTURE_MISSING');return found[1];};
const fixtureProject=readHostId('projectId'),fixtureService=readHostId('serviceId'),fixtureProduction=readHostId('productionId');


// RFC 8032 public test vector, never a production reviewer key.
const {createPrivateKey,createPublicKey,sign}=await import('node:crypto');
const syntheticPrivate=createPrivateKey({key:Buffer.from('302e020100300506032b657004220420'+'9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60','hex'),format:'der',type:'pkcs8'});
const der=createPublicKey(syntheticPrivate).export({format:'der',type:'spki'});
const proofTs=Date.now();
const summary=['stripe-oauth-own-account-read-v1',platform,'account',true,true,true,true,'active',[],[],[],[],null];
const payload=['rentinorbit-private-pilot-reviewer-2026-v1',platform,pin,rd,proofTs,proofTs+300000,'a'.repeat(64),summary,hash(JSON.stringify(summary))];
const tokenFor=p=>{
 const b=Buffer.from(JSON.stringify(p));
 return ['v1',b.toString('base64url'),sign(null,b,syntheticPrivate).toString('base64url')].join('.');
};
const proofEnv={...testEnv,PRIVATE_PILOT_REVIEWER_PLATFORM_PROOF_ENABLED:'true',NODE_ENV:'production',RENTINORBIT_STAGING:'false',RENTINORBIT_LIVE_WEBHOOK_PREFLIGHT:'false',
 RAILWAY_PROJECT_ID:fixtureProject,RAILWAY_SERVICE_ID:fixtureService,
 RAILWAY_ENVIRONMENT_ID:fixtureProduction,
 PRIVATE_PILOT_REVIEWER_PUBLIC_KEY:der.toString('base64url'),
 PRIVATE_PILOT_REVIEWER_KEY_PIN:createHash('sha256').update(der).digest('hex'),
 PRIVATE_PILOT_REVIEWER_PROOF:tokenFor(payload)};
for(const k of ['PRIVATE_TEST_ENABLED','PRIVATE_TEST_REQUIRED','RENTINORBIT_SCT_TEST_RUNTIME',
   'COMMERCIAL_SCT_RUNTIME_ENABLED','CONNECT_ONBOARDING_ONLY_ENABLED','RENTINORBIT_DEMO_PAYMENTS',
   'COMMISSION_ISSUANCE_ENABLED','COMMISSION_NUMBERING_ACTIVATION_APPROVED','BACKUP_SCHEDULER_ENABLED',
   'COMMERCIAL_SCT_LIVE_DEPOSIT_APPROVED','CONNECT_ACCOUNTS_V1_GENERAL_ENABLED',
   'LISTING_INTAKE_INITIALIZE_APPROVED','LISTING_INTAKE_ADMIN_BOOTSTRAP_APPROVED'])proofEnv[k]='false';
const omitted={...platformAcct,object:'account',requirements:undefined};
const proofClients=(overrides={})=>()=>({accounts:{
 retrieve:async(id)=>id===account?provider:{...omitted,...overrides},
 listExternalAccounts:async()=>({has_more:false,data:[bank]})},
 balance:{retrieve:async()=>({livemode:true})}});
const checkProof=async (ov={},client=proofClients(),t=proofTs)=>{
 return inspectClosedPrivatePilot({db,env:{...proofEnv,...ov},makeClient:client,now:()=>t});
};
const initialChanges=db.prepare('SELECT total_changes() n').get().n;
const good=await checkProof();
check(good.reviewerPlatformProof.reviewerReadEvidenceReady===true&&good.privatePilotPaymentsReady===true,'fresh independently signed reviewer proof accepted as diagnostic');
check(good.paymentsPlatformReady===false&&!good.approvalRowExists&&!good.approvalInserted,'old direct provider guard remains false, no approval by default');
check(!JSON.stringify(good).includes(payload[6])&&!JSON.stringify(good).includes(proofEnv.PRIVATE_PILOT_REVIEWER_PROOF),'no proof/receipt values logged');
const expired=await checkProof({},proofClients(),proofTs+300000);
check(expired.reviewerPlatformProof.signatureValid&&!expired.reviewerPlatformProof.fresh&&!expired.reviewerPlatformProof.reviewerAttestationValid,'expired');
const notYet=await checkProof({},proofClients(),proofTs-1);
check(!notYet.reviewerPlatformProof.fresh,'future proof');
const overlong=await checkProof({PRIVATE_PILOT_REVIEWER_PROOF:tokenFor(payload.map((v,i)=>i===5?proofTs+600001:v))});
check(!overlong.reviewerPlatformProof.fresh,'strict TTL limit');
const wrongScope=await checkProof({PRIVATE_PILOT_REVIEWER_PROOF:tokenFor(payload.map((v,i)=>i===2?'b'.repeat(64):v))});
check(!wrongScope.reviewerPlatformProof.scopeMatches,'wrong tuple');
const wrongRenter=await checkProof({PRIVATE_PILOT_REVIEWER_PROOF:tokenFor(payload.map((v,i)=>i===3?'b'.repeat(64):v))});
check(!wrongRenter.reviewerPlatformProof.scopeMatches,'wrong renter');
const wrongPlatform=await checkProof({PRIVATE_PILOT_REVIEWER_PROOF:tokenFor(payload.map((v,i)=>i===1?'acct_WrongPlatform':v))});
check(!wrongPlatform.reviewerPlatformProof.scopeMatches,'wrong platform');
const wrongPin=await checkProof({PRIVATE_PILOT_REVIEWER_KEY_PIN:'f'.repeat(64)});
check(!wrongPin.reviewerPlatformProof.trustPinMatches&&!wrongPin.reviewerPlatformProof.signatureValid,'wrong trust anchor');
const tamperedToken=proofEnv.PRIVATE_PILOT_REVIEWER_PROOF.split('.');
tamperedToken[2]=(tamperedToken[2][0]==='A'?'B':'A')+tamperedToken[2].slice(1);
const tampered=await checkProof({PRIVATE_PILOT_REVIEWER_PROOF:tamperedToken.join('.')});
check(!tampered.reviewerPlatformProof.signatureValid,'tampered signature');
const untrusted=await checkProof({PRIVATE_PILOT_REVIEWER_PROOF:JSON.stringify(payload)});
check(!untrusted.reviewerPlatformProof.signatureValid,'plain JSON never authentic');
const missing=await checkProof({PRIVATE_PILOT_REVIEWER_PROOF:undefined});
check(!missing.reviewerPlatformProof.reviewerAttestationValid,'missing proof');
const nonprod=await checkProof({NODE_ENV:'test'});
check(!nonprod.reviewerPlatformProof.productionScope&&!nonprod.reviewerPlatformProof.reviewerAttestationValid,'test scope isolated');
const badSummary=[...summary];badSummary[8]=['required'];
const nonempty=await checkProof({PRIVATE_PILOT_REVIEWER_PROOF:tokenFor(payload.map((v,i)=>i===7?badSummary:i===8?hash(JSON.stringify(badSummary)):v))});
check(!nonempty.reviewerPlatformProof.sourceSummaryClear,'reject nonempty requirement');
const contradiction=await checkProof({},proofClients({requirements:{currently_due:['secret_field']}}));
check(contradiction.reviewerPlatformProof.reviewerAttestationValid&&!contradiction.reviewerPlatformProof.restrictedReadsCorroborate,'reject conflicting restricted provider data');
const malformed=await checkProof({},proofClients({requirements:{past_due:'none'}}));
check(!malformed.reviewerPlatformProof.restrictedReadsCorroborate,'malformed explicit array never treated as omitted');
check(db.prepare('SELECT total_changes() n').get().n===initialChanges,'all reviewer diagnostics SQLite read-only');

const approval={approved:true,providerAllowsPrivateNoIV:true,distinctPersonVerified:true,tupleDigest:pin,renterDigest:rd,operatorRef:'a'.repeat(64),providerRef:'b'.repeat(64),distinctPersonRef:'c'.repeat(64),expiresMs:proofTs+3600000};
async function blockedReviewerApproval(proofEnvOverrides,client=proofClients()){
 let failed=false;
 try{await checkProof({...proofEnvOverrides,CLOSED_PRIVATE_PILOT_APPROVAL_JSON:JSON.stringify(approval)},client)}catch(e){failed=e.code==='PRIVATE_PILOT_PREPARATION_BLOCKED'}
 check(failed&&!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='private_sct_pilot_v1'").get(),'invalid reviewer proof cannot insert approval');
}
await blockedReviewerApproval({PRIVATE_PILOT_REVIEWER_PROOF:undefined});
await blockedReviewerApproval({PRIVATE_PILOT_REVIEWER_PLATFORM_PROOF_ENABLED:'false'});
await blockedReviewerApproval({},proofClients({requirements:{currently_due:['secret_field']}}));
db.exec('SAVEPOINT proof_candidate');
const reviewApproved=await checkProof({CLOSED_PRIVATE_PILOT_APPROVAL_JSON:JSON.stringify(approval)});
check(reviewApproved.approvalInserted&&reviewApproved.approvalRowExists,'fresh proof and existing explicit manual approvals allow exact closed insertion');
db.exec('ROLLBACK TO proof_candidate; RELEASE proof_candidate');
check(!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='private_sct_pilot_v1'").get(),'synthetic approval rolled back');

const now=Date.now(),a={approved:true,providerAllowsPrivateNoIV:true,distinctPersonVerified:true,tupleDigest:pin,renterDigest:rd,operatorRef:'a'.repeat(64),providerRef:'b'.repeat(64),distinctPersonRef:'c'.repeat(64),expiresMs:now+3600000};
await deny({...testEnv,CLOSED_PRIVATE_PILOT_APPROVAL_JSON:JSON.stringify({...a,providerAllowsPrivateNoIV:false})});
await deny({...testEnv,CLOSED_PRIVATE_PILOT_APPROVAL_JSON:JSON.stringify(a),CLOSED_PRIVATE_PILOT_RENTER_DIGEST:hash(email)});
await deny({...testEnv,CLOSED_PRIVATE_PILOT_APPROVAL_JSON:JSON.stringify(a)},makeClient({payouts_enabled:false}));
let activated=await inspectClosedPrivatePilot({db,env:{...testEnv,CLOSED_PRIVATE_PILOT_APPROVAL_JSON:JSON.stringify(a)},makeClient:makeClient()});
check(activated.approvalInserted&&activated.approvalRowExists,'approval inserted with synthetic manual evidence');
const row=db.prepare('SELECT * FROM private_sct_pilot_v1').get();
check(row.owner_id===owner&&row.renter_id===buyer&&row.booking_id===null,'specific pair');
let again=await inspectClosedPrivatePilot({db,env:{...testEnv,CLOSED_PRIVATE_PILOT_APPROVAL_JSON:JSON.stringify(a)},makeClient:makeClient()});
check(!again.approvalInserted&&again.approvalRowExists,'idempotent');
await deny({...testEnv,CLOSED_PRIVATE_PILOT_APPROVAL_JSON:JSON.stringify({...a,operatorRef:'d'.repeat(64)})});
check(db.prepare('SELECT COUNT(*) n FROM private_sct_pilot_v1').get().n===1,'one row only');
check(networkCalls===0,'no provider network calls');
closeDatabase(); console.log(JSON.stringify({checks:checkCount,sqliteReal:true,providerCallsMocked:calls,providerWrites:0,providerNetworkCalls:networkCalls,realFunds:0,syntheticOnly:true}));
