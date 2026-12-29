import fs from 'node:fs'; import http from 'node:http'; import https from 'node:https'; import {syncBuiltinESMExports} from 'node:module'; import {createHash,createPrivateKey,createPublicKey,sign} from 'node:crypto'; import assert from 'node:assert/strict';
let networkCalls=0;for(const lib of [http,https]){lib.request=()=>{networkCalls++;throw Error('NETWORK_PROHIBITED');};lib.get=lib.request;}syncBuiltinESMExports();
// Run from the repository root, against a synthetic in-memory SQLite fixture.
// Never run against a deployment or external database; all Stripe calls are mocked.
if(process.env.RAILWAY_ENVIRONMENT_ID||process.env.NODE_ENV==='production'||process.env.DATABASE_URL)
 throw Error('SYNTHETIC_ISOLATION_REQUIRED');
process.env.NODE_ENV='test';process.env.DB_PATH=':memory:';process.env.RENTINORBIT_DB_PATH=':memory:';
process.env.RENTINORBIT_LISTING_INTAKE_ONLY='false';

const {db,closeDatabase}=await import('./db.js');if(db.name!==':memory:')throw Error('SYNTHETIC_SQLITE_REQUIRED');const {createCommercialStripeClient}=await import('./modules/commercial-sct-client.js');
const {LIVE_EXPRESS_V1_CONNECT_API}=await import('./modules/connect-readiness.js');
const hash=x=>createHash('sha256').update(x).digest('hex');
const owner='USR-1234567890123-aaaaaaaa',renter='USR-1234567890123-bbbbbbbb',listing='synthetic-listing',platform='acct_SYNTHETICPLATFORM',destination='acct_SYNTHETICDEST',sellerEmail='seller@example.invalid',buyerEmail='buyer@example.invalid',id='RB-SYNTHETIC-PRIVATE';
let t=Date.now();const initial=t;const now=()=>t;const date=new Date(t).toISOString();
const stripeKey='rk_live_SYNTHETICPAYMENTS00000',connectKey='rk_live_SYNTHETICCONNECT000000';
const stripe=createCommercialStripeClient(stripeKey),connect=createCommercialStripeClient(connectKey);
const accountCore={id:platform,object:'account',charges_enabled:true,payouts_enabled:true,details_submitted:true,capabilities:{card_payments:'active'}};
const recipient={id:destination,object:'account',country:'LT',type:'none',business_type:'individual',default_currency:'eur',
  controller:{is_controller:true,stripe_dashboard:{type:'express'},fees:{payer:'application'},losses:{payments:'application'}},capabilities:{transfers:'active'},
  metadata:{rentinorbitUserId:owner,platformAccount:platform,paymentFlow:'separate_charges_and_transfers',rentinorbitOnboardingApi:'v1'},
  details_submitted:true,payouts_enabled:true,requirements:{currently_due:[],past_due:[],pending_verification:[],errors:[],disabled_reason:null}};
const bank={object:'bank_account',currency:'eur',status:'new',default_for_currency:true,available_payout_methods:['standard'],requirements:{currently_due:[],past_due:[],pending_verification:[],errors:[]}};
stripe.accounts.retrieve=async id=>id===destination?recipient:accountCore; connect.accounts.retrieve=async()=>accountCore;
stripe.accounts.listExternalAccounts=async()=>({data:[bank],has_more:false});
stripe.balance.retrieve=async()=>({livemode:true});
let mockedWrites=0,depositIntent,rentIntent,refundIntent;
stripe.paymentIntents.create=async payload=>{
 mockedWrites++;
 if(payload.metadata?.purpose==='rental_payment'){rentIntent={...payload,id:'pi_SYNTHETICRENT',livemode:true,status:'requires_payment_method',client_secret:'SYNTHETIC_RENT_SECRET'};return rentIntent;}
 if(payload.metadata?.purpose!=='sct_security_deposit')throw Error('MOCKED_OTHER_CREATE_BLOCKED');
 depositIntent={...payload,id:'pi_SYNTHETICDEP',livemode:true,status:'requires_capture',amount_capturable:payload.amount,amount_received:0,
 latest_charge:{payment_method_details:{card:{capture_before:Math.floor(initial/1000)+86400*10}}},client_secret:'SYNTHETIC_CLIENT_SECRET'};
 return depositIntent;
};
stripe.paymentIntents.retrieve=async id=>id===rentIntent?.id?rentIntent:depositIntent;
stripe.paymentIntents.list=async()=>({data:[],has_more:false});
stripe.charges.retrieve=async()=>({id:'ch_SYNTHETIC',livemode:true,payment_intent:rentIntent.id,status:'succeeded',paid:true,captured:true,currency:'eur',amount:200,amount_captured:200,refunded:false,disputed:false,amount_refunded:0});
for(const c of ['refunds','disputes','transfers'])stripe[c].list=async()=>({data:[],has_more:false});
for(const c of ['transfers','refunds','payouts'])if(stripe[c])stripe[c].create=async()=>{mockedWrites++;throw Error('PROVIDER_WRITE_PROHIBITED')};
stripe.refunds.create=async p=>{mockedWrites++;refundIntent={...p,id:'re_SYNTHETIC',livemode:true,currency:'eur',status:'succeeded',payment_intent:rentIntent.id};return refundIntent;};
stripe.refunds.retrieve=async()=>refundIntent;
globalThis.__proofConnectClient=connect;
globalThis.__proofMarker={version:1,purpose:'fresh-commercial-live',platformAccount:platform,policy:'sct-a-15-85-v1'};
const fsMock=`import fs from 'node:fs';
const root='/data/commercial-v1',file=root+'/commercial.sqlite',marker=root+'/.rentinorbit-commercial.json';
export default {...fs,realpathSync(p){return p===':memory:'?file:p===file||p===marker?p:fs.realpathSync(p)},lstatSync(p){return ['/data',root,file,marker].includes(p)?{isSymbolicLink:()=>false}:fs.lstatSync(p)},readFileSync(p,...args){return p===marker?JSON.stringify(globalThis.__proofMarker):fs.readFileSync(p,...args)}};`;
const moduleBase=new URL('./modules/',import.meta.url).href;
const clientShim=`import {createCommercialStripeClient as realCreate,isCommercialStripeClient} from '${moduleBase}commercial-sct-client.js';export {isCommercialStripeClient};export function createCommercialStripeClient(key){return globalThis.__proofConnectClient;}`;
const data=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const hostUrl=data(fs.readFileSync(new URL('./modules/listing-intake-storage.js',import.meta.url),'utf8'));
const helperUrl=data(fs.readFileSync(new URL('./modules/private-pilot-platform-proof.js',import.meta.url),'utf8').replace("from './listing-intake-storage.js'","from '"+hostUrl+"'"));
const runtimeUrl=data(fs.readFileSync(new URL('./modules/commercial-sct-runtime.js',import.meta.url),'utf8').replace("from './private-pilot-platform-proof.js'","from '"+helperUrl+"'").replace("from './commercial-sct-client.js'","from '"+data(clientShim)+"'").replace("import fs from 'node:fs';","import fs from '"+data(fsMock)+"';").replaceAll("from './","from '"+moduleBase));
const {createCommercialSctRuntime}=await import(runtimeUrl);
for(const [uid,email,role,status] of [[owner,sellerEmail,'supplier','private'],[renter,buyerEmail,'customer','undeclared']])db.prepare("INSERT INTO app_users (user_id,email,password_salt,password_hash,role,created_at,updated_at,marketplace_trader_status,marketplace_trader_declared_at) VALUES (?,?,?,?,?,?,?,?,?)").run(uid,email,'synthetic','synthetic',role,date,date,status,date);
db.prepare("INSERT INTO rental_listings (listing_id,owner_email,title,total_quantity,moderation_status,lifecycle_status) VALUES (?,?,?,?,?,?)").run(listing,sellerEmail,'synthetic',1,'active','active');
db.exec("CREATE TABLE private_sct_pilot_v1(slot INTEGER PRIMARY KEY CHECK(slot=1),owner_id TEXT,listing_id TEXT,platform_id TEXT,recipient_id TEXT,renter_id TEXT,operator_approved INTEGER,lt_no_iv_sct_allowed INTEGER,distinct_person_verified INTEGER,operator_ref TEXT,provider_ref TEXT,review_ref TEXT,expires_ms INTEGER,booking_id TEXT UNIQUE,rent_cents INTEGER,deposit_cents INTEGER)");
db.prepare("INSERT INTO private_sct_pilot_v1 VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run(1,owner,listing,platform,destination,renter,1,1,1,'a'.repeat(64),'b'.repeat(64),'c'.repeat(64),initial+3600000,null,null,null);
const src=fs.readFileSync('./modules/sct-supplier-onboarding.js','utf8'),table='sct_supplier_onboarding',startSql=src.indexOf('CREATE TABLE IF NOT EXISTS '+table+'('),endSql=src.indexOf(');',startSql);db.exec(src.slice(startSql,endSql+2));
const payload=JSON.stringify({email:sellerEmail,country:'LT',business_type:'individual',metadata:{rentinorbitUserId:owner,platformAccount:platform,paymentFlow:'separate_charges_and_transfers',rentinorbitOnboardingApi:'v1'}});
db.prepare("INSERT INTO sct_supplier_onboarding VALUES(?,?,?,?,?,?,?,?,?,?,?)").run(owner,sellerEmail,'live',platform,'individual',payload,hash(payload),'sct-recipient-accounts-v1:live:'+platform+':'+owner+':v1',initial-4000,destination,'created');
db.prepare("INSERT INTO stripe_connections (user_id,user_email,stripe_account_id,created_at,updated_at,connect_api,transfer_capability_status,requirements_json) VALUES (?,?,?,?,?,?,?,?)").run(owner,sellerEmail,destination,date,date,LIVE_EXPRESS_V1_CONNECT_API,'active','[]');
db.exec("CREATE TABLE commercial_sct_recipients(email TEXT PRIMARY KEY COLLATE NOCASE,account_id TEXT NOT NULL UNIQUE,entity_type TEXT NOT NULL,connect_api TEXT NOT NULL)");
db.prepare("INSERT INTO commercial_sct_recipients (email,account_id,entity_type,connect_api) VALUES (?,?,?,?)").run(sellerEmail,destination,'individual',LIVE_EXPRESS_V1_CONNECT_API);
// Public RFC 8032 synthetic source, never a production reviewer key.
const syntheticPrivate=createPrivateKey({key:Buffer.from('302e020100300506032b657004220420'+'9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60','hex'),format:'der',type:'pkcs8'});
const der=createPublicKey(syntheticPrivate).export({format:'der',type:'spki'});
const summary=['stripe-oauth-own-account-read-v1',platform,'account',true,true,true,true,'active',[],[],[],[],null];
const proofPayload=['rentinorbit-private-pilot-reviewer-2026-v1',platform,hash(JSON.stringify([destination,owner,listing])),hash(buyerEmail),initial,initial+300000,'a'.repeat(64),summary,hash(JSON.stringify(summary))];
const bytes=Buffer.from(JSON.stringify(proofPayload)),token=['v1',bytes.toString('base64url'),sign(null,bytes,syntheticPrivate).toString('base64url')].join('.');
const hostSource=fs.readFileSync('./modules/listing-intake-storage.js','utf8');
const readHostId=k=>{const found=hostSource.match(new RegExp("const "+k+"='([^']+)'"));if(!found)throw Error('SYNTHETIC_HOST_FIXTURE_MISSING');return found[1];};
const fixtureProject=readHostId('projectId'),fixtureService=readHostId('serviceId'),fixtureProduction=readHostId('productionId');

const env={NODE_ENV:'production',COMMERCIAL_SCT_RUNTIME_ENABLED:'true',STRIPE_MODE:'live',STRIPE_SECRET_KEY:stripeKey,CONNECT_ONBOARDING_SECRET_KEY:connectKey,CONNECT_PLATFORM_ACCOUNT_ID:platform,
 COMMERCIAL_SCT_POLICY_VERSION:'sct-a-15-85-v1',COMMERCIAL_STRIPE_PLATFORM_ACCOUNT_ID:platform,COMMERCIAL_SCT_STORAGE_ROOT:'/data/commercial-v1',SCT_STRIPE_FEE_PAYER:'platform',
 COMMERCIAL_SCT_LIVE_SUPPLIER_USER_ID:owner,COMMERCIAL_SCT_LIVE_LISTING_ID:listing,COMMISSION_ISSUANCE_ENABLED:'false',CONNECT_ACCOUNTS_V1_GENERAL_ENABLED:'false',
 CONNECT_ACCOUNTS_V1_LIVE_ENABLED:'true',COMMERCIAL_SCT_LIVE_DEPOSIT_APPROVED:'true',RENTINORBIT_STAGING:'false',RENTINORBIT_LISTING_INTAKE_ONLY:'false',
 APP_URL:'https://rentinorbit.com',PUBLIC_BASE_URL:'https://rentinorbit.com',RAILWAY_PROJECT_ID:fixtureProject,RAILWAY_SERVICE_ID:fixtureService,RAILWAY_ENVIRONMENT_ID:fixtureProduction,
 PRIVATE_PILOT_REVIEWER_PLATFORM_PROOF_ENABLED:'true',PRIVATE_PILOT_REVIEWER_PROOF:token,PRIVATE_PILOT_REVIEWER_PUBLIC_KEY:der.toString('base64url'),PRIVATE_PILOT_REVIEWER_KEY_PIN:hash(der)};
const open=ov=>createCommercialSctRuntime({db,stripe,env:{...env,...ov},now});
let count=0;function check(fn){fn();count++}async function rejected(f,code){await assert.rejects(f,code?{code}:undefined);count++;}
await rejected(()=>open({PRIVATE_PILOT_REVIEWER_PLATFORM_PROOF_ENABLED:'false'}),'COMMERCIAL_PLATFORM_NOT_READY');
await rejected(()=>open({PRIVATE_PILOT_REVIEWER_PROOF:undefined}),'COMMERCIAL_PRIVATE_REVIEW_REQUIRED');
await rejected(()=>open({PRIVATE_PILOT_REVIEWER_KEY_PIN:'f'.repeat(64)}),'COMMERCIAL_PRIVATE_REVIEW_REQUIRED');
await rejected(()=>open({COMMERCIAL_SCT_LIVE_LISTING_ID:'wrong-listing'}),'COMMERCIAL_PRIVATE_REVIEW_REQUIRED');
accountCore.requirements={currently_due:['synthetic']};
await rejected(()=>open({}),'COMMERCIAL_PRIVATE_REVIEW_REQUIRED');delete accountCore.requirements;
t=initial-1;await rejected(()=>open({}),'COMMERCIAL_PRIVATE_REVIEW_REQUIRED');
t=initial+300000;await rejected(()=>open({}),'COMMERCIAL_PRIVATE_REVIEW_REQUIRED');
t=initial+3600000;
const later=[...proofPayload];later[4]=t;later[5]=t+300000;
const laterBytes=Buffer.from(JSON.stringify(later));
const laterToken=['v1',laterBytes.toString('base64url'),sign(null,laterBytes,syntheticPrivate).toString('base64url')].join('.');
await rejected(()=>open({PRIVATE_PILOT_REVIEWER_PROOF:laterToken}),'COMMERCIAL_PRIVATE_REVIEW_REQUIRED');
t=initial;
const runtime=await open({});
const start={start:true,session:{userId:renter,email:buyerEmail,role:'customer'},price:{rent:2,deposit:5}};
check(()=>assert.equal(runtime.assertPilotListing(listing,start),destination));
function addBooking(bid,rent=2){db.prepare("INSERT INTO rental_bookings (booking_id,listing_id,start_date,end_date,quantity,status,created_at,payment_status,customer_email,order_value,security_deposit_amount,pricing_commission_bps) VALUES(?,?,?,?,?,'pending',?,'unpaid',?,?,?,?)").run(bid,listing,new Date(initial+86400000).toISOString().slice(0,10),new Date(initial+2*86400000).toISOString().slice(0,10),1,new Date(t).toISOString(),buyerEmail,rent,5,1500)}
check(()=>assert.throws(()=>db.transaction(()=>{addBooking('RB-BAD',2.01);runtime.enrollNewBooking('RB-BAD',sellerEmail,start.session);})(),{code:'COMMERCIAL_LIVE_PAIR_REQUIRED'}));
check(()=>assert.equal(db.prepare("SELECT count(*) n FROM private_pilot_platform_admission_v1").get().n,0));
check(()=>assert.throws(()=>db.transaction(()=>{addBooking('RB-ROLLBACK');runtime.enrollNewBooking('RB-ROLLBACK',sellerEmail,start.session);throw Error('rollback');})(),/rollback/));
check(()=>assert.equal(db.prepare("SELECT count(*) n FROM private_pilot_platform_admission_v1").get().n,0));
db.transaction(()=>{addBooking(id);runtime.enrollNewBooking(id,sellerEmail,start.session);})();
check(()=>assert.equal(db.prepare("SELECT booking_id FROM private_pilot_platform_admission_v1").get().booking_id,id));
check(()=>assert.equal(db.prepare("SELECT count(*) n FROM private_pilot_platform_admission_v1").get().n,1));
check(()=>assert.throws(()=>db.transaction(()=>{addBooking('RB-SECOND');runtime.enrollNewBooking('RB-SECOND',sellerEmail,start.session);})(),{code:'COMMERCIAL_LIVE_PAIR_REQUIRED'}));
check(()=>assert.doesNotThrow(()=>runtime.assertPilotBooking(id,start.session)));
db.prepare("UPDATE rental_bookings SET status='confirmed' WHERE booking_id=?").run(id);
const dep=await runtime.authorizeDeposit(id);
check(()=>assert.equal(dep.depositStatus,'authorized'));
check(()=>assert.equal(dep.clientSecret,'SYNTHETIC_CLIENT_SECRET'));
check(()=>assert.equal(mockedWrites,1));
const rent=await runtime.createPayment(id);
check(()=>assert.equal(rent.clientSecret,'SYNTHETIC_RENT_SECRET'));
check(()=>assert.equal(mockedWrites,2));
t=initial+300000;
check(()=>assert.throws(()=>runtime.assertPilotBooking(id,start.session),{code:'COMMERCIAL_PRIVATE_REVIEW_REQUIRED'}));
await rejected(()=>runtime.authorizeDeposit(id),'COMMERCIAL_PRIVATE_REVIEW_REQUIRED');
await rejected(()=>runtime.createPayment(id),'COMMERCIAL_PRIVATE_REVIEW_REQUIRED');
check(()=>assert.equal(mockedWrites,2));
const depRead=await runtime.authorizeDeposit(id,{verifyExistingOnly:true});
check(()=>assert.equal(depRead.depositStatus,'authorized'));
check(()=>assert.equal(depRead.clientSecret,undefined));
const rebooted=await open({PRIVATE_PILOT_REVIEWER_PROOF:undefined});
check(()=>assert.equal(rebooted.mode,'live'));
await rejected(()=>rebooted.createPayment(id),'COMMERCIAL_PRIVATE_REVIEW_REQUIRED');
const afterReboot=await rebooted.authorizeDeposit(id,{verifyExistingOnly:true});
check(()=>assert.equal(afterReboot.depositStatus,'authorized'));
check(()=>assert.equal(afterReboot.clientSecret,undefined));
check(()=>assert.equal(mockedWrites,2));
// An uncertain rent command after expiry cannot create another intent.
db.prepare("UPDATE commercial_sct_commands SET status='uncertain' WHERE booking_id=? AND kind='payment'").run(id);
await rejected(()=>rebooted.retryUncertain(id,'payment'),'COMMERCIAL_PRIVATE_REVIEW_REQUIRED');
check(()=>assert.equal(mockedWrites,2));
db.prepare("UPDATE commercial_sct_commands SET status='done' WHERE booking_id=? AND kind='payment'").run(id);
// The original operator authorization also expires. A newer reviewer
// attestation cannot revive an expired operator approval or expose new secret.
t=initial+3600000;
const renewed=[...proofPayload];renewed[4]=t;renewed[5]=t+300000;
const renewedBytes=Buffer.from(JSON.stringify(renewed));
const renewedToken=['v1',renewedBytes.toString('base64url'),sign(null,renewedBytes,syntheticPrivate).toString('base64url')].join('.');
const operatorExpiredRuntime=await open({PRIVATE_PILOT_REVIEWER_PROOF:renewedToken});
check(()=>assert.equal(operatorExpiredRuntime.mode,'live'));
await rejected(()=>operatorExpiredRuntime.createPayment(id),'COMMERCIAL_PRIVATE_REVIEW_REQUIRED');
const expiredAdminRead=await operatorExpiredRuntime.authorizeDeposit(id,{verifyExistingOnly:true});
check(()=>assert.equal(expiredAdminRead.depositStatus,'authorized'));
check(()=>assert.equal(expiredAdminRead.clientSecret,undefined));
// Admin recovery of an already-created provider intent must bind/record it,
// but not issue a client secret after original operator approval has expired.
db.prepare("UPDATE commercial_sct_commands SET status='uncertain' WHERE booking_id=? AND kind='payment'").run(id);
stripe.paymentIntents.list=async()=>({data:[rentIntent],has_more:false});
const adminRecovery=await operatorExpiredRuntime.recover(id,'payment');
check(()=>assert.equal(adminRecovery.clientSecret,undefined));
check(()=>assert.equal(db.prepare("SELECT status FROM commercial_sct_commands WHERE booking_id=? AND kind='payment'").get(id).status,'done'));
check(()=>assert.equal(mockedWrites,2));

// Existing client intent is legitimately completed and read/reconciled after expiry.
rentIntent={...rentIntent,status:'succeeded',amount_received:200,latest_charge:'ch_SYNTHETIC'};
const settled=await rebooted.settle(id);
check(()=>assert.equal(settled.status,'paid'));
check(()=>assert.equal(db.prepare("SELECT payment_status FROM rental_bookings WHERE booking_id=?").get(id).payment_status,'paid'));
check(()=>assert.equal(mockedWrites,2));
// Refund is an existing-booking recovery operation and retains all old guards.
const refunded=await rebooted.refund(id,200);
check(()=>assert.equal(refunded.status,'refunded'));
check(()=>assert.equal(db.prepare("SELECT payment_status FROM rental_bookings WHERE booking_id=?").get(id).payment_status,'refunded'));
check(()=>assert.equal(mockedWrites,3));
const receipt=db.prepare("SELECT proof_fingerprint FROM private_pilot_platform_admission_v1").get();
db.prepare("UPDATE private_pilot_platform_admission_v1 SET proof_fingerprint=?").run('f'.repeat(64));
await rejected(()=>open({PRIVATE_PILOT_REVIEWER_PROOF:undefined}),'COMMERCIAL_PRIVATE_REVIEW_REQUIRED');
db.prepare("UPDATE private_pilot_platform_admission_v1 SET proof_fingerprint=?").run(receipt.proof_fingerprint);
db.prepare("DELETE FROM private_pilot_platform_admission_v1").run();
await rejected(()=>open({PRIVATE_PILOT_REVIEWER_PROOF:undefined}),'COMMERCIAL_PRIVATE_REVIEW_REQUIRED');
check(()=>assert.equal(networkCalls,0));
closeDatabase(); console.log(JSON.stringify({checks:count,sqliteReal:true,storageAndProviderMocked:true,providerNetworkCalls:networkCalls,mockedProviderWrites:mockedWrites,realFunds:0,syntheticOnly:true}));
