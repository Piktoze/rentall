import assert from 'node:assert/strict';
import test from 'node:test';
import Database from 'better-sqlite3';
import {createCommercialStripeClient} from './modules/commercial-sct-client.js';
import {createSctSupplierOnboarding} from './modules/sct-supplier-onboarding.js';

const key='rk_live_local_mock_only';
const platform='acct_PinnedPlatform';
const supplier={userId:'legacy-or-fresh',email:'supplier@example.test'};
const another={userId:'entirely-new',email:'second@example.test'};
const admin={userId:'admin',email:'admin@example.test'};
const renter={userId:'renter',email:'renter@example.test'};
const noConsent={userId:'terms-missing',email:'terms-missing@example.test'};
const input={country:'LT',legalEntityType:'individual',onboardingRequested:true};
function fixture(t){
 const db=new Database(':memory:');t.after(()=>db.close());
 db.exec(`CREATE TABLE app_users(user_id TEXT PRIMARY KEY,email TEXT,role TEXT,display_name TEXT,business_name TEXT);
 CREATE TABLE stripe_connections(user_id TEXT PRIMARY KEY,user_email TEXT,stripe_account_id TEXT UNIQUE,
 created_at TEXT,updated_at TEXT,connect_api TEXT,transfer_capability_status TEXT,requirements_json TEXT);
 CREATE TABLE supplier_account_risk_evidence_v1(actor_user_id TEXT,version TEXT);
 `);
 for(const [u,role] of [[supplier,'supplier'],[another,'supplier'],[noConsent,'supplier'],[admin,'admin'],[renter,'customer']])
  db.prepare("INSERT INTO app_users VALUES(?,?,?,'Mock','')").run(u.userId,u.email,role);
 for(const u of [supplier,another,admin,renter])
  db.prepare("INSERT INTO supplier_account_risk_evidence_v1 VALUES(?,'rio-supplier-account-risk-lt-v1')").run(u.userId);
 let time=1_800_000_000_000;
 let req=0;
 const provider=new Map(),calls={v1:[],v2:[],lists:[],links:0,linkArgs:[],dashboard:0,runtime:0};
 const stripe=createCommercialStripeClient(key);
 stripe.accounts.retrieve=async id=>id?provider.get(id):{id:platform};
 stripe.accounts.list=async params=>{calls.lists.push(['v1',params]);return {data:[],has_more:false};};
 stripe.v2.core.accounts.list=async params=>{calls.lists.push(['v2',params]);return {data:[],next_page_url:null};};
 stripe.rawRequest=async()=>assert.fail('unexpected Stripe pagination');
 stripe.v2.core.accounts.create=async (payload,options)=>{
  calls.v2.push({payload,options});
  throw Object.assign(Error('mock rejected'),{statusCode:403,code:'more_permissions_required',requestId:'req_MockDenial'+(++req)});
 };
 stripe.v2.core.accounts.retrieve=async id=>provider.get(id);
 stripe.accounts.create=async (payload,options)=>{
  calls.v1.push({payload,options});
  const already=[...provider.values()].find(a=>a.metadata?.rentinorbitUserId===payload.metadata.rentinorbitUserId);
  if(already)return already;
  const account={...payload,object:'account',id:'acct_LiveMockV1'+provider.size,livemode:true,default_currency:'eur',
   controller:{...payload.controller,is_controller:true},capabilities:{transfers:'active'},
   details_submitted:false,payouts_enabled:false,requirements:{currently_due:['individual.id_number'],past_due:[],pending_verification:[]}};
  provider.set(account.id,account);return account;
 };
 stripe.accounts.listExternalAccounts=async ()=>({has_more:false,data:[{
  object:'bank_account',currency:'eur',default_for_currency:true,status:'new',available_payout_methods:['standard']}]});
 stripe.accountLinks.create=async p=>{calls.links++;calls.linkArgs.push(p);return {account:p.account,livemode:true,url:'https://connect.stripe.com/setup/live-mock',expires_at:1800000010};};
 stripe.accounts.createLoginLink=async id=>{calls.dashboard++;return {account:id,livemode:true,url:'https://connect.stripe.com/express/live-mock'};};
 stripe.paymentIntents.create=async()=>assert.fail('money operation attempted');
 const runtime={newBookingRecipient(){throw Error('CONNECT_NO_FINANCIAL_BINDING');},
  async registerRecipient(){calls.runtime++;return {onboardingOnly:true};}};
 const env={STRIPE_MODE:'live',STRIPE_SECRET_KEY:key,CONNECT_ONBOARDING_ONLY_ENABLED:'true',
  COMMERCIAL_SCT_RUNTIME_ENABLED:'false',COMMERCIAL_STRIPE_PLATFORM_ACCOUNT_ID:platform,APP_URL:'https://example.test'};
 const service=(general=true,reviewSupplierId=null,extraEnv={},readPublicRentalPath)=>createSctSupplierOnboarding({db,stripe,runtime,reviewSupplierId,readPublicRentalPath,
  now:()=>time,env:{...env,CONNECT_ACCOUNTS_V1_GENERAL_ENABLED:String(general),...extraEnv}});
 return {service,db,stripe,provider,calls,age:ms=>{time+=ms;},
  row:u=>db.prepare('SELECT * FROM sct_supplier_onboarding WHERE user_id=?').get(u.userId)};
}

test('two unrelated eligible suppliers get stable v1 bindings and owner-only hosted resume and bank self-service',async t=>{
 const f=fixture(t),s=await f.service();
 assert.equal((await s.status(supplier)).connectApi,'v1_express_sct_live');
 await assert.rejects(s.create(admin,input),/AUTHENTICATED_SUPPLIER_REQUIRED/);
 await assert.rejects(s.create(renter,input),/AUTHENTICATED_OWNER_REQUIRED/);
 await assert.rejects(s.create(noConsent,input),/SUPPLIER_CONSENT_REQUIRED/);
 await assert.rejects(s.create(supplier,{...input,onboardingRequested:false}),/EXPLICIT_LT_REQUEST_REQUIRED/);
 assert.equal(f.calls.lists.length,0);
 const first=await s.create(supplier,input);
 assert.equal(first.state,'needs_information');
 assert.equal(first.bankPayoutsReady,false);
 assert.equal(f.calls.runtime,0);
 await assert.rejects(s.dashboard(supplier),/DASHBOARD_NOT_READY/);
 await assert.rejects(s.hostedLink({...supplier,email:another.email}),/AUTHENTICATED_OWNER_REQUIRED/);
 assert.equal((await s.hostedLink(supplier)).connectApi,'v1_express_sct_live');
 assert.equal((await s.hostedLink(supplier)).connectApi,'v1_express_sct_live');
 const second=await s.create(another,input);
 assert.notEqual(first.accountId,second.accountId);
 f.provider.get(first.accountId).details_submitted=true;
 f.provider.get(first.accountId).payouts_enabled=true;
 f.provider.get(first.accountId).requirements.currently_due=[];
 assert.equal((await s.create(supplier,input)).bankPayoutsReady,true);
 assert.equal(f.calls.runtime,1);
 assert.equal((await s.dashboard(supplier)).accountId,first.accountId);
 assert.equal(f.calls.links,2);
 assert.equal(f.calls.dashboard,1);
 assert.equal(f.calls.v2.length,0);
 assert.equal(f.calls.v1.length,2);
 assert.equal(f.calls.lists.length,6);
 assert.equal(f.calls.v1[0].options.idempotencyKey,f.row(supplier).request_key);
 assert.equal(f.calls.v1[0].payload.controller.fees.payer,'application');
 assert.equal(f.calls.v1[0].payload.controller.losses.payments,'application');
});

test('exhaustive duplicate checks block late v1 and closed v2 matches before persisting a command',async t=>{
 const f=fixture(t),s=await f.service();
 const listV1=f.stripe.accounts.list;
 f.stripe.accounts.list=async params=>params.starting_after?
  {data:[{id:'acct_Match',email:supplier.email.toUpperCase()}],has_more:false}:
  {data:[{id:'acct_Unrelated',email:another.email}],has_more:true};
 await assert.rejects(s.create(supplier,input),/REMOTE_ACCOUNT_REQUIRES_REVIEW/);
 f.stripe.accounts.list=listV1;
 f.stripe.v2.core.accounts.list=async ({closed})=>({data:closed?[{
  id:'acct_ClosedPrior',livemode:true,metadata:{rentinorbitUserId:supplier.userId}}]:[],next_page_url:null});
 await assert.rejects(s.create(supplier,input),/REMOTE_ACCOUNT_REQUIRES_REVIEW/);
 f.stripe.v2.core.accounts.list=async ()=>({data:[]});
 await assert.rejects(s.create(supplier,input),/RECONCILIATION_INCOMPLETE/);
 assert.equal(f.row(supplier),undefined);
 assert.equal(f.calls.v1.length,0);
 assert.equal(f.calls.v2.length,0);
});

test('legacy v2 can convert only with its own immutable receipt; preserves both denials and never retries v2',async t=>{
 const f=fixture(t);
 const old=await f.service(false);
 await assert.rejects(old.create(supplier,input),/mock rejected/);
 await assert.rejects(old.create(supplier,input),/mock rejected/);
 await assert.rejects(old.create(another,input),/mock rejected/);
 const original=f.row(supplier);
 const general=await f.service();
 assert.equal((await general.status(supplier)).state,'reconciliation_required');
 await assert.rejects(general.create(supplier,input),/RECONCILIATION_REQUIRED/);
 const reviewer=await f.service(false,supplier.userId);
 const expectedRequestFingerprint=reviewer.v2ReconciliationStatus(admin,{supplierUserId:supplier.userId}).expectedRequestFingerprint;
 await reviewer.reconcileV2ForLiveV1(admin,{supplierUserId:supplier.userId,expectedRequestFingerprint,
  stripeRequestIds:['req_MockDenial1','req_MockDenial2'],workbenchEvidenceReference:'case-decision-1',
  historyComplete:true,noAccountCreated:true});
 await assert.rejects(general.create(another,input),/RECONCILIATION_REQUIRED/);
 assert.equal((await general.status(supplier)).state,'retry_available');
 assert.equal((await general.create(supplier,input)).connectApi,'v1_express_sct_live');
 assert.deepEqual(JSON.parse(f.db.prepare('SELECT original_command_json FROM sct_onboarding_v2_reconciliations').get().original_command_json),original);
 assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM sct_onboarding_provider_history WHERE request_key=? AND event_type='denied'").get(original.request_key).n,2);
 assert.equal(f.calls.v2.length,3);
 assert.equal(f.calls.v1.length,1);
});

test('already linked v2 keeps its original path; no v1 write or migration',async t=>{
 const f=fixture(t);
 f.stripe.v2.core.accounts.create=async payload=>{
  const account={...payload,id:'acct_OriginalV2',livemode:true};
  f.provider.set(account.id,account);
  return account;
 };
 const old=await f.service(false),general=await f.service();
 await old.create(supplier,input);
 const original=f.row(supplier);
 assert.equal((await general.status(supplier)).connectApi,'v2_recipient_sct_live');
 assert.equal((await general.create(supplier,input)).accountId,'acct_OriginalV2');
 assert.deepEqual(f.row(supplier),original);
 assert.equal(f.calls.v1.length,0);
 assert.equal(f.calls.lists.length,0);
});

test('separate service instances do not create in parallel; bounded replay reuses the saved key, expiry fails closed',async t=>{
 const f=fixture(t),s=await f.service(),s2=await f.service();
 const provision=f.stripe.accounts.create;
 let reached,release;
 const inProvider=new Promise(resolve=>{reached=resolve;});
 const waitProvider=new Promise(resolve=>{release=resolve;});
 f.stripe.accounts.create=async(...args)=>{await provision(...args);reached();await waitProvider;throw Error('mock lost response');};
 const first=s.create(supplier,input);
 await inProvider;
 await assert.rejects(s2.create(supplier,input),/IN_PROGRESS/);
 release();
 await assert.rejects(first,/lost response/);
 const initial=f.row(supplier);
 assert.equal(initial.account_id,null);
 f.stripe.accounts.create=provision;
 const restarted=await f.service();
 const result=await restarted.create(supplier,input);
 assert.equal(result.accountId,'acct_LiveMockV10');
 assert.deepEqual(f.calls.v1[0],f.calls.v1[1]);
 assert.equal(f.calls.lists.length,3);
 f.stripe.accounts.create=async(...args)=>{await provision(...args);throw Error('mock lost response');};
 await assert.rejects(restarted.create(another,input),/lost response/);
 const stale=f.row(another);
 f.age(23*3600000);
 assert.equal((await restarted.status(another)).state,'reconciliation_required');
 await assert.rejects(restarted.create(another,input),/RECONCILIATION_REQUIRED/);
 assert.deepEqual(f.row(another),stale);
 assert.equal(f.calls.v1.length,3);
});

test('a same-email local connection blocks enrollment without probing or creating at Stripe',async t=>{
 const f=fixture(t),s=await f.service();
 f.db.prepare('INSERT INTO stripe_connections VALUES(?,?,?,?,?,?,?,?)').run(
  another.userId,supplier.email.toUpperCase(),'acct_Conflicting','now','now','v2_recipient_sct_live','active','[]');
 await assert.rejects(s.create(supplier,input),/EXISTING_CONNECTION_REQUIRES_REVIEW/);
 assert.equal(f.row(supplier),undefined);
 assert.equal(f.calls.lists.length,0);
 assert.equal(f.calls.v1.length,0);
});

test('verified rekey: an earlier conclusive LIVE v1 denial can replay only its saved command',async t=>{
 const f=fixture(t),s=await f.service(),provision=f.stripe.accounts.create;
 let deniedCalls=0, firstAttempt;
 f.stripe.accounts.create=async(payload,options)=>{
  deniedCalls++;firstAttempt={payload,options};
  throw Object.assign(Error('mock old key denied'),{statusCode:403,code:'more_permissions_required',requestId:'req_V1OldKeyDenied'});
 };
 await assert.rejects(s.create(supplier,input),/mock old key denied/);
 const saved=f.row(supplier);
 assert.equal(saved.status,'provider_access_denied');
 assert.equal(saved.account_id,null);
 assert.equal((await s.status(supplier)).state,'retry_after_permission');
 await assert.rejects(s.create(supplier,input),/PROVIDER_ACCESS_DENIED/);
 assert.equal(deniedCalls,1);
 f.age(1000);
 const proof={CONNECT_ACCOUNTS_V1_VERIFIED_REKEY_AT_MS:'1800000001000'};
 const verified=await f.service(true,null,proof);
 assert.equal((await verified.status(supplier)).state,'retry_available');
 assert.deepEqual(f.row(supplier),saved);
 // A newly discovered account still blocks the write, including a closed v2 account.
 const readV2=f.stripe.v2.core.accounts.list;
 f.stripe.v2.core.accounts.list=async params=>params.closed?
  {data:[{id:'acct_ClosedDiscovered',livemode:true,metadata:{rentinorbitUserId:supplier.userId}}],next_page_url:null}:
  readV2(params);
 await assert.rejects(verified.create(supplier,input),/REMOTE_ACCOUNT_REQUIRES_REVIEW/);
 assert.equal(deniedCalls,1);
 f.stripe.v2.core.accounts.list=readV2;
 f.stripe.accounts.create=provision;
 const created=await verified.create(supplier,input);
 assert.equal(created.connectApi,'v1_express_sct_live');
 assert.equal(f.calls.v1.length,1);
 assert.deepEqual(f.calls.v1[0],firstAttempt);
 assert.equal(f.row(supplier).request_key,saved.request_key);
 assert.equal(f.row(supplier).payload,saved.payload);
 assert.equal(f.calls.v2.length,0);
});

test('verified rekey: future proof, fresh denial, and expired v1 command stay blocked',async t=>{
 const f=fixture(t),s=await f.service();
 let attempts=0;
 f.stripe.accounts.create=async()=>{
  throw Object.assign(Error('mock scope denial'),{statusCode:403,code:'more_permissions_required',requestId:'req_V1ScopeDenied'+(++attempts)});
 };
 await assert.rejects(s.create(supplier,input),/mock scope denial/);
 const proof={CONNECT_ACCOUNTS_V1_VERIFIED_REKEY_AT_MS:'1800000001000'};
 const verified=await f.service(true,null,proof);
 assert.equal((await verified.status(supplier)).state,'retry_after_permission');
 await assert.rejects(verified.create(supplier,input),/PROVIDER_ACCESS_DENIED/);
 f.age(1000);
 await assert.rejects(verified.create(supplier,input),/mock scope denial/);
 assert.equal((await verified.status(supplier)).state,'retry_after_permission');
 await assert.rejects(verified.create(supplier,input),/PROVIDER_ACCESS_DENIED/);
 assert.equal(attempts,2);
 f.age(23*3600000);
 assert.equal((await verified.status(supplier)).state,'reconciliation_required');
 await assert.rejects(verified.create(supplier,input),/RECONCILIATION_REQUIRED/);
 assert.equal(attempts,2);
});

test('LIVE v1 prefill uses authenticated email and only a canonical, owned, public listing',async t=>{
 const f=fixture(t),goodPath='/listing/only-owned-lt/rental-offer';
 const s=await f.service(true,null,{APP_URL:'https://rentinorbit.com'},u=>({
  ownerEmail:supplier.email,path:goodPath
 }));
 const one=await s.create(supplier,input);
 assert.equal(f.calls.v1[0].payload.email,supplier.email);
 assert.deepEqual(f.calls.v1[0].payload.business_profile,{product_description:'Rental of goods through the RentInOrbit marketplace.',url:'https://rentinorbit.com'+goodPath});
 assert.equal(f.calls.v1[0].payload.individual,undefined);
 await s.create(another,input);
 assert.deepEqual(f.calls.v1[1].payload.business_profile,{product_description:'Rental of goods through the RentInOrbit marketplace.'});
 await s.hostedLink(supplier);
 assert.equal(f.calls.linkArgs[0].account,one.accountId);
 assert.deepEqual(f.calls.linkArgs[0].collection_options,{fields:'currently_due'});
});
test('LIVE v1 prefill company name requires reviewed company and independently verified matching trader',async t=>{
 const f=fixture(t);
 f.db.exec(`CREATE TABLE marketplace_trader_profiles(user_id TEXT PRIMARY KEY,legal_name TEXT,verified_at TEXT);
 CREATE TABLE accounting_supplier_profiles(supplier_email TEXT PRIMARY KEY,legal_kind TEXT,legal_name TEXT,reviewed INTEGER);`);
 const trader=f.db.prepare('INSERT INTO marketplace_trader_profiles VALUES(?,?,?)');
 const accounting=f.db.prepare('INSERT INTO accounting_supplier_profiles VALUES(?,?,?,?)');
 trader.run(supplier.userId,'Verified Mock Company','2026-01-01');
 trader.run(another.userId,'Verified Other Trader','2026-01-01');
 accounting.run(supplier.email,'company','Verified Mock Company',1);
 accounting.run(another.email,'individual','Verified Other Trader',1);
 const s=await f.service(true,null,{APP_URL:'https://rentinorbit.com'},()=>null);
 for(const who of [supplier,another])await s.create(who,{...input,legalEntityType:'company'});
 assert.deepEqual(f.calls.v1[0].payload.company,{name:'Verified Mock Company'});
 assert.equal(f.calls.v1[1].payload.company,undefined);
 assert.ok(f.calls.v1.every(c=>!c.payload.business_profile.url&&!c.payload.business_profile.support_phone));
});
test('LIVE v1 prefill changes neither old uncertain command nor linked recipient; safe replay stays frozen',async t=>{
 const f=fixture(t),provision=f.stripe.accounts.create;
 let currentPath='/listing/declared-owner/old-listing';
 const s=await f.service(true,null,{APP_URL:'https://rentinorbit.com'},u=>({ownerEmail:u.email,path:currentPath}));
 f.stripe.accounts.create=async(payload,options)=>{
  f.calls.v1.push({payload,options});
  throw Object.assign(Error('mock timeout'),{statusCode:500});
 };
 await assert.rejects(s.create(supplier,input),/mock timeout/);
 const frozen=f.row(supplier);
 assert.equal(JSON.parse(frozen.payload).business_profile.url,'https://rentinorbit.com'+currentPath);
 currentPath='/listing/declared-owner/new-listing';
 f.stripe.accounts.create=provision;
 await s.create(supplier,input);
 const saved=f.row(supplier);
 assert.equal(saved.payload,frozen.payload);
 assert.equal(saved.digest,frozen.digest);
 assert.deepEqual(f.calls.v1[0],f.calls.v1[1]);
 await s.hostedLink(supplier);
 await s.create(supplier,input);
 assert.equal(f.calls.v1.length,2);
});
