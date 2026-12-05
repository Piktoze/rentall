import assert from 'node:assert/strict';
import test from 'node:test';
import Database from 'better-sqlite3';
import express from 'express';
import {createSctSupplierOnboarding} from './modules/sct-supplier-onboarding.js';
import {createCommercialStripeClient} from './modules/commercial-sct-client.js';
import {connectV1ReviewConfig,resolveConnectV1ReviewSupplier,connectV1PilotHasReceipt} from './modules/connect-v1-review-routes.js';
import {installSctOnboardingRoutes} from './modules/sct-onboarding-routes.js';

const key='rk_live_local_mock_only';
const platform='acct_PinnedPlatform';
const pilot={userId:'USR-1796367809806-1234abcf',email:'supplier@example.test'};
const other={userId:'supplier-other',email:'other@example.test'};
const admin={userId:'local-admin',email:'admin@example.test'};
const input={country:'LT',legalEntityType:'individual',onboardingRequested:true};
const dbKey=u=>u.userId;
const denied=(requestId='req_reviewed403')=>Object.assign(Error('mock real-style Stripe rejection'),{statusCode:403,code:'forbidden',requestId});
function fixture(t){
 const db=new Database(':memory:');t.after(()=>db.close());
 db.exec(`CREATE TABLE app_users(user_id TEXT PRIMARY KEY,email TEXT,role TEXT,display_name TEXT,business_name TEXT);
 CREATE TABLE stripe_connections(user_id TEXT PRIMARY KEY,user_email TEXT,stripe_account_id TEXT UNIQUE,
 created_at TEXT,updated_at TEXT,connect_api TEXT,transfer_capability_status TEXT,requirements_json TEXT);`);
 for(const [u,role] of [[pilot,'supplier'],[other,'supplier'],[admin,'admin']])db.prepare("INSERT INTO app_users VALUES(?,?,?,'Mock','')").run(u.userId,u.email,role);
 const stripe=createCommercialStripeClient(key);
 const calls={v1:[],v2:[],lists:[],external:0,payments:0,links:0,logins:0,transactions:[]};
 const data=new Map();
 stripe.accounts.retrieve=async id=>id?data.get(id):{id:platform};
 stripe.accounts.list=async params=>{calls.lists.push(['v1',params]);return {data:[],has_more:false};};
 stripe.v2.core.accounts.list=async params=>{calls.lists.push(['v2',params]);return {data:[],next_page_url:null};};
 stripe.rawRequest=async()=>assert.fail('unexpected Stripe pagination request');
 stripe.v2.core.accounts.create=async(payload,options)=>{calls.v2.push({payload,options});throw denied();};
 stripe.accounts.create=async(payload,options)=>{
  calls.v1.push({payload,options});
  const account={...payload,object:'account',id:'acct_LiveMockV1',livemode:true,default_currency:'eur',
   controller:{...payload.controller,is_controller:true},capabilities:{transfers:'active'},
   details_submitted:true,payouts_enabled:true,requirements:{currently_due:[],past_due:[],pending_verification:[]}};
  data.set(account.id,account);return account;
 };
 stripe.accounts.listExternalAccounts=async id=>{calls.external++;assert.equal(id,'acct_LiveMockV1');return {has_more:false,data:[{
  object:'bank_account',currency:'eur',default_for_currency:true,status:'new',available_payout_methods:['standard']}]};};
 stripe.accountLinks.create=async p=>{calls.links++;assert.equal(p.account,'acct_LiveMockV1');return {account:p.account,livemode:true,url:'https://connect.stripe.com/setup/live-mock',expires_at:1800000010};};
 stripe.accounts.createLoginLink=async id=>{calls.logins++;return {account:id,livemode:true,url:'https://connect.stripe.com/express/live-mock'};};
 stripe.paymentIntents.create=async()=>{calls.payments++;assert.fail('payment attempted');};
 const runtime={newBookingRecipient(){throw Error('CONNECT_NO_FINANCIAL_BINDING');},
  async registerRecipient(...args){calls.transactions.push(args);return {onboardingOnly:true};}};
 const env={STRIPE_MODE:'live',STRIPE_SECRET_KEY:key,CONNECT_ONBOARDING_ONLY_ENABLED:'true',
  COMMERCIAL_SCT_RUNTIME_ENABLED:'false',COMMERCIAL_STRIPE_PLATFORM_ACCOUNT_ID:platform,APP_URL:'https://example.test'};
 const service=(enabled,overrides={},review=enabled)=>createSctSupplierOnboarding({db,stripe,runtime,reviewSupplierId:review?pilot.userId:null,
  now:()=>1_800_000_000_000,env:{...env,...(enabled?{CONNECT_ACCOUNTS_V1_LIVE_ENABLED:'true',CONNECT_ACCOUNTS_V1_LIVE_SUPPLIER_ID:pilot.userId}:{}),...overrides}});
 const row=u=>db.prepare('SELECT * FROM sct_supplier_onboarding WHERE user_id=?').get(dbKey(u));
 const setupPrior=async()=>{const v2=await service(false);await assert.rejects(v2.create(pilot,input),/rejection/);return row(pilot);};
 function evidence(service,overrides={}){return {supplierUserId:pilot.userId,
  expectedRequestFingerprint:service.v2ReconciliationStatus(admin,{supplierUserId:pilot.userId}).expectedRequestFingerprint,
  stripeRequestIds:['req_reviewed403','req_second403'],workbenchEvidenceReference:'case-decision-1',historyComplete:true,noAccountCreated:true,...overrides};}
 return {stripe,db,calls,data,service,row,setupPrior,evidence};
}

test('disabled by default, v2 evidence immutable, only exact reviewed owner switches once',async t=>{
 const f=fixture(t);
 await assert.rejects(f.service(true,{CONNECT_ACCOUNTS_V1_LIVE_SUPPLIER_ID:''}),/SUPPLIER_PIN_REQUIRED/);
 const original=await f.setupPrior();
 const v2=await f.service(false);
 await assert.rejects(v2.reconcileV2ForLiveV1(admin,{supplierUserId:pilot.userId}),/LIVE_V1_DISABLED/);
 assert.equal(f.calls.v1.length,0);
 const v1=await f.service(true);
 assert.equal((await v1.status(pilot)).state,'reconciliation_required');
 assert.equal((await v1.status(other)).connectApi,'v2_recipient_sct_live');
 await assert.rejects(v1.create(pilot,input),/RECONCILIATION_REQUIRED/);
 await assert.rejects(v1.reconcileV2ForLiveV1(other,f.evidence(v1)),/ADMIN_REQUIRED/);
 await assert.rejects(v1.reconcileV2ForLiveV1(admin,f.evidence(v1,{supplierUserId:other.userId})),/TARGET_REQUIRED/);
 await assert.rejects(v1.reconcileV2ForLiveV1(admin,f.evidence(v1,{expectedRequestFingerprint:'a'.repeat(64)})),/BINDING_MISMATCH/);
 await assert.rejects(v1.reconcileV2ForLiveV1(admin,f.evidence(v1,{stripeRequestIds:['req_wrong','req_alsoWrong']})),/ATTEMPT_UNCERTAIN/);
 await assert.rejects(v1.reconcileV2ForLiveV1(admin,f.evidence(v1,{historyComplete:false})),/EVIDENCE_REQUIRED/);
 assert.equal((await v1.reconcileV2ForLiveV1(admin,f.evidence(v1))).state,'reconciled');
 assert.deepEqual(f.row(pilot),original);
 const record=f.db.prepare('SELECT * FROM sct_onboarding_v2_reconciliations').get();
 assert.equal(record.original_request_key,original.request_key);
 assert.deepEqual(JSON.parse(record.original_command_json),original);
 assert.throws(()=>f.db.prepare("UPDATE sct_onboarding_v2_reconciliations SET evidence_json='invalid'").run(),/immutable/);
 await assert.rejects(v2.create(pilot,input),/LIVE_V1_DISABLED/);
 assert.equal(f.calls.v2.length,1);
 assert.equal(f.calls.v1.length,0);
 const result=await v1.create(pilot,input);
 assert.equal(result.connectApi,'v1_express_sct_live');
 assert.equal(result.bankPayoutsReady,true);
 assert.equal(result.bankPayoutExecuted,false);
 assert.equal(f.row(pilot).account_id,'acct_LiveMockV1');
 assert.notEqual(f.row(pilot).request_key,original.request_key);
 assert.equal(f.calls.v1[0].options.idempotencyKey,f.row(pilot).request_key);
 assert.equal(f.calls.v1[0].payload.controller.fees.payer,'application');
 assert.equal(f.calls.v1[0].payload.controller.losses.payments,'application');
 assert.deepEqual(f.db.prepare("SELECT stripe_account_id,connect_api FROM stripe_connections").get(),{
  stripe_account_id:'acct_LiveMockV1',connect_api:'v1_express_sct_live'});
 assert.deepEqual(f.calls.transactions[0],[pilot.email,'acct_LiveMockV1','individual','v1_express_sct_live']);
 assert.match((await v1.hostedLink(pilot)).url,/connect\.stripe\.com/);
 assert.equal((await v1.dashboard(pilot)).mode,'live');
 await assert.rejects(v1.hostedLink({...pilot,email:other.email}),/AUTHENTICATED_OWNER_REQUIRED/);
 await assert.rejects(v1.session(pilot),/LIVE_V1_HOSTED_ONLY/);
 await assert.rejects(v2.hostedLink(pilot),/LIVE_V1_DISABLED/);
 assert.equal(f.calls.payments,0);
 f.db.exec(`CREATE TABLE connect_bank_payouts(account_id,payout_id,amount,currency,status,checked_at);
 CREATE TABLE connect_v1_verified_events(account_id,user_id,object_id,event_type);
 INSERT INTO connect_bank_payouts VALUES('acct_LiveMockV1','po_RealMock',8500,'eur','paid','2027-01-15T00:00:00Z');`);
 assert.equal((await v1.status(pilot)).bankPayoutExecuted,false);
 const addProof=f.db.prepare('INSERT INTO connect_v1_verified_events VALUES(?,?,?,?)');
 addProof.run('acct_LiveMockV1',other.userId,'po_RealMock','payout.paid');
 assert.equal((await v1.status(pilot)).bankPayoutExecuted,false);
 addProof.run('acct_LiveMockV1',pilot.userId,'po_RealMock','payout.paid');
 const receipt=await v1.status(pilot);
 assert.equal(receipt.bankPayoutExecuted,true);
 assert.equal(receipt.bankReceiptConfirmed,false);
 assert.equal(receipt.lastBankPayout.amount,8500);
 f.db.prepare("UPDATE stripe_connections SET user_email=? WHERE user_id=?").run(other.email,pilot.userId);
 await assert.rejects(v1.status(pilot),/EXISTING_CONNECTION_REQUIRES_REVIEW/);
 await assert.rejects(v1.hostedLink(pilot),/EXISTING_CONNECTION_REQUIRES_REVIEW/);
 assert.equal(f.calls.links,1);
});

test('exhaustive readback rejects a late remote match, unsafe cursor, and incomplete listing without creation',async t=>{
 const f=fixture(t);await f.setupPrior();const v1=await f.service(true);
 const good='https://api.stripe.com/v2/core/accounts?page=opaque';
 f.stripe.v2.core.accounts.list=async ({closed})=>({data:[],next_page_url:closed?null:good});
 f.stripe.rawRequest=async(method,path)=>{
  assert.equal(method,'GET');assert.equal(path,'/v2/core/accounts?page=opaque');
  return {data:[{id:'acct_RemoteExisting',livemode:true,metadata:{rentinorbitUserId:pilot.userId}}],next_page_url:null};};
 await assert.rejects(v1.reconcileV2ForLiveV1(admin,f.evidence(v1)),/REMOTE_ACCOUNT_REQUIRES_REVIEW/);
 f.stripe.v2.core.accounts.list=async ()=>({data:[],next_page_url:'https://foreign.example/v2/core/accounts?page=bad'});
 await assert.rejects(v1.reconcileV2ForLiveV1(admin,f.evidence(v1)),/RECONCILIATION_INCOMPLETE/);
 f.stripe.v2.core.accounts.list=async ()=>({data:[]});
 await assert.rejects(v1.reconcileV2ForLiveV1(admin,f.evidence(v1)),/RECONCILIATION_INCOMPLETE/);
 f.stripe.v2.core.accounts.list=async ({closed})=>({data:closed?[{id:'acct_ClosedPrior',livemode:true,contact_email:pilot.email}]:[],next_page_url:null});
 await assert.rejects(v1.reconcileV2ForLiveV1(admin,f.evidence(v1)),/REMOTE_ACCOUNT_REQUIRES_REVIEW/);
 assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM sct_onboarding_v2_reconciliations').get().n,0);
 assert.equal(f.calls.v1.length,0);
});

test('a stale receipt cannot bypass a remote candidate or re-enable the old key',async t=>{
 const f=fixture(t);const original=await f.setupPrior();const v1=await f.service(true);
 await v1.reconcileV2ForLiveV1(admin,f.evidence(v1));
 f.stripe.accounts.list=async ()=>({data:[{id:'acct_LaterRemote',email:pilot.email}],has_more:false});
 await assert.rejects(v1.create(pilot,input),/REMOTE_ACCOUNT_REQUIRES_REVIEW/);
 assert.deepEqual(f.row(pilot),original);
 assert.equal(f.calls.v1.length,0);
 const disabled=await f.service(false);
 await assert.rejects(disabled.create(pilot,input),/LIVE_V1_DISABLED/);
 assert.equal(f.calls.v2.length,1);
});

test('a later 403 does not erase the earlier uncertain provider request',async t=>{
 const f=fixture(t),v2=await f.service(false);
 const realDenied=f.stripe.v2.core.accounts.create;
 f.stripe.v2.core.accounts.create=async()=>{throw Error('simulated transport uncertainty');};
 await assert.rejects(v2.create(pilot,input),/transport uncertainty/);
 f.stripe.v2.core.accounts.create=realDenied;
 await assert.rejects(v2.create(pilot,input),/rejection/);
 const v1=await f.service(true);
 await assert.rejects(v1.reconcileV2ForLiveV1(admin,f.evidence(v1)),/ATTEMPT_UNCERTAIN/);
 assert.equal(f.calls.v1.length,0);
});

test('historical pre-journal denied row requires reviewed Workbench evidence and remains intact',async t=>{
 const f=fixture(t),v1=await f.service(true);
 const {createHash}=await import('node:crypto'),payload='{"historical":"immutable"}';
 const originalKey='sct-recipient:live:'+platform+':'+pilot.userId+':v1';
 f.db.prepare("INSERT INTO sct_supplier_onboarding VALUES(?,?,?,?,?,?,?,?,?,NULL,'provider_access_denied')").run(
  pilot.userId,pilot.email,'live',platform,'individual',payload,createHash('sha256').update(payload).digest('hex'),originalKey,1_799_999_999_000);
 const prior=f.row(pilot);
 await assert.rejects(v1.reconcileV2ForLiveV1(admin,f.evidence(v1,{stripeRequestIds:[]})),/EVIDENCE_REQUIRED/);
 assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM sct_onboarding_provider_history').get().n,0);
 await v1.reconcileV2ForLiveV1(admin,f.evidence(v1));
 assert.deepEqual(f.row(pilot),prior);
 assert.equal(f.calls.v1.length,0);
 assert.equal(f.calls.v2.length,0);
});

test('real supplier HTTP route uses session identity and rejects parallel v1 provider creation across service instances',async t=>{
 const f=fixture(t);await f.setupPrior();
 const review=await f.service(false,{},true);await review.reconcileV2ForLiveV1(admin,f.evidence(review));
 const main=await f.service(true),second=await f.service(true);
 let release,entered;
 const released=new Promise(r=>{release=r;}),started=new Promise(r=>{entered=r;});
 const providerCreate=f.stripe.accounts.create;
 f.stripe.accounts.create=async(...args)=>{entered();await released;return providerCreate(...args);};
 const app=express();app.use(express.json());app.set('env','production');
 installSctOnboardingRoutes(app,{enabled:()=>true,getService:()=>main,requireRole:()=> (req,res,next)=>{
  if(req.get('Authorization')!=='Bearer synthetic-session')return res.sendStatus(401);
  req.appUser=pilot;next();
 }});
 const server=await new Promise(r=>{const s=app.listen(0,'127.0.0.1',()=>r(s));});
 t.after(()=>server.close());
 const path='http://127.0.0.1:'+server.address().port+'/api/stripe/connect/create-account';
 const req=(auth)=>fetch(path,{method:'POST',headers:{'Content-Type':'application/json',...(auth?{Authorization:'Bearer synthetic-session'}:{})},
  body:JSON.stringify({...input,userId:other.userId,email:other.email})});
 assert.equal((await req(false)).status,401);
 const first=req(true);
 try{
  await started;
  await assert.rejects(second.create(pilot,input),/OPERATION_IN_PROGRESS/);
 }finally{release();}
 const response=await first;assert.equal(response.status,200);
 assert.equal((await response.json()).connectApi,'v1_express_sct_live');
 assert.equal(f.calls.v1.length,1);assert.equal(f.calls.v2.length,1);
 assert.equal(f.calls.v1[0].payload.metadata.rentinorbitUserId,pilot.userId);
 assert.equal(f.row(other),undefined);
});

test('isolated split sequence: review-only records both 403s before the distinct LIVE registration can be enabled',async t=>{
 const f=fixture(t);
 const before=await f.service(false);
 await assert.rejects(before.create(pilot,input),/rejection/);
 f.stripe.v2.core.accounts.create=async()=>{f.calls.v2.push('mock-second');throw denied('req_second403');};
 await assert.rejects(before.create(pilot,input),/rejection/);
 const original=f.row(pilot);
 const staging={RENTINORBIT_STAGING:'true',RENTINORBIT_PUBLIC_LISTING_INTAKE:'true',
  RENTINORBIT_LISTING_INTAKE_ONLY:'true',CONNECT_ONBOARDING_ONLY_ENABLED:'false',COMMERCIAL_SCT_RUNTIME_ENABLED:'false',
  RENTINORBIT_DEMO_PAYMENTS:'false',COMMISSION_ISSUANCE_ENABLED:'false',CONNECT_ONBOARDING_SECRET_KEY:key,
  CONNECT_PLATFORM_ACCOUNT_ID:platform,CONNECT_ACCOUNTS_V1_REVIEW_CREATED_MS:String(original.created_ms)};
 assert.equal(connectV1ReviewConfig(staging),null);
 const reviewEnv={...staging,CONNECT_ACCOUNTS_V1_REVIEW_ENABLED:'true',CONNECT_ACCOUNTS_V1_LIVE_ENABLED:'false'};
 for(const patch of [{RENTINORBIT_STAGING:'false'},{COMMERCIAL_SCT_RUNTIME_ENABLED:'true'},
  {RENTINORBIT_LISTING_INTAKE_ONLY:'false'},{RENTINORBIT_DEMO_PAYMENTS:'true'}])assert.throws(()=>connectV1ReviewConfig({...reviewEnv,...patch}));
 const reviewConfig=connectV1ReviewConfig(reviewEnv);
 assert.equal(resolveConnectV1ReviewSupplier(f.db,reviewConfig),pilot.userId);
 assert.equal(resolveConnectV1ReviewSupplier(f.db,{...reviewConfig,createdMs:original.created_ms+1}),null);
 assert.equal(resolveConnectV1ReviewSupplier(f.db,reviewConfig,other.userId),null);
 assert.equal(connectV1PilotHasReceipt(f.db,pilot.userId),false);
 const premature=await f.service(true,{},false);
 await assert.rejects(premature.create(pilot,input),/RECONCILIATION_REQUIRED/);
 const review=await f.service(false,{},true);
 assert.equal(review.v2ReconciliationStatus(admin,{supplierUserId:pilot.userId}).state,'requires_workbench_review');
 await assert.rejects(review.create(pilot,input),/LIVE_V1_DISABLED/);
 await assert.rejects(review.reconcileV2ForLiveV1(admin,f.evidence(review,{stripeRequestIds:['req_reviewed403']})),/EVIDENCE_REQUIRED/);
 await assert.rejects(review.reconcileV2ForLiveV1(admin,f.evidence(review,{stripeRequestIds:['req_reviewed403','req_wrong']})),/ATTEMPT_UNCERTAIN/);
 assert.equal((await review.reconcileV2ForLiveV1(admin,f.evidence(review))).state,'reconciled');
 assert.deepEqual(f.row(pilot),original);
 const receipt=f.db.prepare('SELECT * FROM sct_onboarding_v2_reconciliations').get();
 assert.deepEqual(JSON.parse(receipt.evidence_json).stripeRequestIds,['req_reviewed403','req_second403']);
 assert.deepEqual(JSON.parse(receipt.original_command_json),original);
 assert.equal(connectV1PilotHasReceipt(f.db,pilot.userId),true);
 await assert.rejects(review.create(pilot,input),/LIVE_V1_DISABLED/);
 assert.deepEqual(f.calls.lists.map(([family,p])=>[family,p.closed]),[['v1',undefined],['v2',false],['v2',true]]);
 assert.equal(f.calls.v1.length,0);
 assert.equal(f.calls.v2.length,2);
 const separatelyEnabled=await f.service(true,{},false);
 assert.equal((await separatelyEnabled.create(pilot,input)).connectApi,'v1_express_sct_live');
 assert.equal(connectV1PilotHasReceipt(f.db,pilot.userId),true);
 assert.equal(f.calls.v1.length,1);
 assert.equal(f.calls.payments,0);
});

test('LIVE v2 review honors the Stripe 20-account page limit and scans both open and closed cursors',async t=>{
 const f=fixture(t);
 const original=await f.setupPrior();
 const review=await f.service(false,{},true);
 const scans=[];
 f.stripe.accounts.list=async params=>{assert.equal(params.limit,100);return {data:[],has_more:false};};
 f.stripe.v2.core.accounts.list=async ({limit,closed})=>{
  assert.equal(limit,20,'Stripe Accounts v2 rejects a page limit above 20');
  scans.push(['initial',closed]);
  return {data:[],next_page_url:'/v2/core/accounts?page='+String(closed)+'&limit=20&closed='+String(closed)};
 };
 f.stripe.rawRequest=async(method,path)=>{
  assert.equal(method,'GET');
  const next=new URL(path,'https://api.stripe.com');
  assert.equal(next.searchParams.get('limit'),'20');
  scans.push(['cursor',next.searchParams.get('closed')==='true']);
  return {data:[],next_page_url:null};
 };
 assert.equal((await review.reconcileV2ForLiveV1(admin,f.evidence(review))).state,'reconciled');
 assert.deepEqual(scans,[['initial',false],['cursor',false],['initial',true],['cursor',true]]);
 assert.deepEqual(f.row(pilot),original);
 assert.equal(f.calls.v1.length,0);
 assert.equal(f.calls.payments,0);
});
