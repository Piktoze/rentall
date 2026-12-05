import assert from 'node:assert/strict';
import test from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {createSctSupplierOnboarding} from './modules/sct-supplier-onboarding.js';
import {createIsolatedStripeTestClient} from './modules/isolated-stripe-test-client.js';

test('Express v1 is test-only and account version stays pinned before provider calls',async()=>{
 const originalEnv=process.env.NODE_ENV;
 process.env.NODE_ENV='test';
 const db=new DatabaseSync(':memory:');
 // Minimal SQLite bridge for the existing better-sqlite3 service interface.
 const wrapped={name:':memory:',exec:s=>db.exec(s),prepare:s=>db.prepare(s),transaction:fn=>({immediate(){db.exec('BEGIN IMMEDIATE');try{fn();db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}}})};
 try{
  db.exec("CREATE TABLE app_users(user_id TEXT,email TEXT,role TEXT,display_name TEXT,business_name TEXT); CREATE TABLE stripe_connections(user_id TEXT);");
  const owner={userId:'owner',email:'owner@example.test'},other={userId:'other',email:'other@example.test'};
  for(const u of [owner,other])db.prepare("INSERT INTO app_users VALUES(?,?,'supplier','Synthetic','')").run(u.userId,u.email);
  const key='sk_test_synthetic_placeholder',stripe=createIsolatedStripeTestClient(key);
  const env={STRIPE_MODE:'test',STRIPE_SECRET_KEY:key,NODE_ENV:'test',HOST:'127.0.0.1',APP_URL:'https://example.test',RENTINORBIT_TEST_EXPRESS_DASHBOARD_LINK_ENABLED:'true'};
  const runtime={newBookingRecipient(){throw Error('unmapped')},registerRecipient(){assert.fail('isolated v1 must never enroll an SCT recipient');}};
  let platformReads=0,v1Writes=0,v2Writes=0,clock=1_800_000_000_000,created;
  stripe.accounts.retrieve=async id=>{if(id)return created;platformReads++;return {id:'acct_platform'};};
  stripe.v2.core.accounts.create=async(_payload,options)=>{v2Writes++;assert.match(options.idempotencyKey,/^sct-recipient:test:/);throw Error('synthetic interruption');};
  stripe.accounts.create=async(payload,options)=>{
   v1Writes++;
   const row=db.prepare('SELECT request_key FROM sct_supplier_onboarding WHERE user_id=?').get(other.userId);
   assert.equal(row.request_key,options.idempotencyKey);assert.match(row.request_key,/^sct-recipient-accounts-v1:/);
   created={...payload,id:'acct_owned',controller:{...payload.controller,is_controller:true},capabilities:{transfers:'active'},
    details_submitted:true,payouts_enabled:true,requirements:{currently_due:[],past_due:[],pending_verification:[]}};
   return created;
  };
  stripe.accounts.listExternalAccounts=async()=>({data:[{object:'bank_account',currency:'eur',default_for_currency:true,status:'verified'}]});
  stripe.accountLinks.create=async({account})=>{assert.equal(account,'acct_owned');return {url:'https://connect.stripe.com/setup/test',expires_at:1800000010};};
  stripe.accounts.createLoginLink=async account=>{assert.equal(account,'acct_owned');return {url:'https://connect.stripe.com/express/test'};};
  const service=(api,overrides={})=>createSctSupplierOnboarding({db:wrapped,stripe,runtime,now:()=>clock,env:{...env,RENTINORBIT_TEST_CONNECT_ACCOUNTS_API:api,...overrides}});
  await assert.rejects(service('v1',{HOST:'0.0.0.0'}),/ISOLATION_REQUIRED/);assert.equal(platformReads,0);
  const input={country:'LT',legalEntityType:'individual',onboardingRequested:true};
  const v2=await service('v2');await assert.rejects(v2.create(owner,input),/interruption/);
  const v1=await service('v1');
  clock+=23*3600000;
  await assert.rejects(v1.create(owner,input),/interruption/);assert.equal(v2Writes,2);assert.equal(v1Writes,0);
  const result=await v1.create(other,input);
  assert.equal(result.testBankPayoutsReady,true);assert.equal(result.recipientTransfersReady,false);assert.equal(result.payoutsEnabled,false);
  assert.equal((await v2.status(other)).connectApi,'v1_express_sct_test');
  assert.match((await v1.hostedLink(other)).url,/connect\.stripe\.com/);
  assert.match((await v1.dashboard(other)).url,/connect\.stripe\.com/);
  await assert.rejects(v1.hostedLink(owner),/CREATE_ACCOUNT_FIRST/);
  await assert.rejects(v1.status({...other,email:'wrong@example.test'}),/AUTHENTICATED_OWNER_REQUIRED/);
  created.controller.losses.payments='stripe';
  await assert.rejects(v1.status(other),/PROVIDER_BINDING_MISMATCH/);
  assert.equal(v1Writes,1);
 }finally{
  db.close();
  if(originalEnv===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=originalEnv;
 }
});
