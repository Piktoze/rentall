import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createIsolatedStripeTestClient} from './modules/isolated-stripe-test-client.js';
import {createSctSupplierOnboarding} from './modules/sct-supplier-onboarding.js';

const key='rk_test_mock_p2_dashboard_provider_never_sent';
const binding={user_id:'U1',email:'sandbox-u1@example.test',role:'supplier'};
const user={userId:binding.user_id,email:binding.email};
function scenario(dashboardEnabled=true){
 const recipient={id:'acct_verified1',livemode:false,dashboard:'express',identity:{country:'LT',entity_type:'individual'},defaults:{responsibilities:{fees_collector:'application',losses_collector:'application'}},configuration:{recipient:{capabilities:{stripe_balance:{stripe_transfers:{status:'active'}}}}},requirements:{entries:[]}};
 const payload='{}',linked=[],readHistory=[];
 const db={exec(){},prepare(sql){return {
  get(...args){
   if(sql.includes('FROM app_users'))return args[0]===binding.user_id?binding:null;
   if(sql.includes('FROM sct_supplier_onboarding'))return {account_id:recipient.id,payload,digest:createHash('sha256').update(payload).digest('hex'),mode:'test',platform_account:'acct_platform1',user_email:binding.email,entity_type:'individual'};
   if(sql.includes('FROM stripe_connections'))return {stripe_account_id:recipient.id,connect_api:'v2_recipient_sct_test'};
   if(sql.includes('sqlite_master'))return {found:1};
   if(sql.includes('FROM connect_bank_payouts'))return {payout_id:'po_private',amount:1200,currency:'eur',status:'paid'};
   throw Error('Unexpected SQL: '+sql);
  },
  all(...args){readHistory.push(args);return [{amount:1200,currency:'eur',status:'paid',checkedAt:'2026-12-04T10:00:00Z'}];},
  run(){}
 };}};
 const stripe=createIsolatedStripeTestClient(key);
 stripe.accounts.retrieve=async id=>id!==undefined?{id:recipient.id,livemode:false,payouts_enabled:false,requirements:{currently_due:[],past_due:[],pending_verification:[]},settings:{payouts:{schedule:{interval:'weekly',weekly_anchor:'wednesday'}}}}:{id:'acct_platform1'};
 stripe.accounts.listExternalAccounts=async()=>({data:[],has_more:false});
 stripe.accounts.createLoginLink=()=>assert.fail('TEST Accounts v2 never use v1 Login Links');
 stripe.v2.core.accounts.retrieve=async()=>recipient;
 let response={};stripe.v2.core.accountLinks.create=async(request,options)=>{
  linked.push({request,options});
  return {account:recipient.id,livemode:false,use_case:{type:'account_dashboard'},url:'https://accounts.stripe.com/r/acct_verified1#mock',...response};
 };
 const env={STRIPE_MODE:'test',STRIPE_SECRET_KEY:key,APP_URL:'https://rentinorbit.test',CONNECT_BANK_READBACK_ENABLED:'true',RENTINORBIT_TEST_EXPRESS_DASHBOARD_LINK_ENABLED:String(dashboardEnabled)};
 const runtime={registerRecipient:async()=>{}};
 return {recipient,linked,readHistory,setResponse:value=>{response=value;},service:()=>createSctSupplierOnboarding({db,stripe,env,runtime})};
}
test('opens only the authenticated, bound, active TEST Express account using Account Links v2',async()=>{
 const x=scenario(),service=await x.service();
 await assert.rejects(service.dashboard({...user,userId:'U2'}),/AUTHENTICATED_OWNER_REQUIRED/);
 assert.equal(x.linked.length,0);
 x.recipient.configuration.recipient.capabilities.stripe_balance.stripe_transfers.status='pending';
 await assert.rejects(service.dashboard(user),/TEST_DASHBOARD_NOT_READY/);
 assert.equal(x.linked.length,0);
 x.recipient.configuration.recipient.capabilities.stripe_balance.stripe_transfers.status='active';
 assert.deepEqual(await service.dashboard(user),{url:'https://accounts.stripe.com/r/acct_verified1#mock',mode:'test',accountId:x.recipient.id});
 assert.deepEqual(x.linked[0],{request:{account:x.recipient.id,use_case:{type:'account_dashboard',account_dashboard:{refresh_url:'https://rentinorbit.test/?view=supplier-payouts&stripe_dashboard=refresh'}}},options:{apiVersion:'2026-11-18.endive'}});
});
test('rejects LIVE, another account, the wrong use case, and non-Stripe redirects',async()=>{
 const x=scenario(),service=await x.service();
 for(const bad of [{livemode:true},{account:'acct_other'},{use_case:{type:'account_onboarding'}},{url:'https://accounts.stripe.com.evil.example/'},{url:'https://accounts.stripe.com:1234/'},{url:'https://x@accounts.stripe.com/'}]){
  x.setResponse(bad);await assert.rejects(service.dashboard(user),/UNTRUSTED_LINK/);
 }
 x.recipient.livemode=true;
 const previous=x.linked.length;
 await assert.rejects(service.dashboard(user),/PROVIDER_BINDING_MISMATCH/);
 assert.equal(x.linked.length,previous);
});
test('TEST payout records and cadence come from reconciled owner data, not a fictional bank receipt',async()=>{
 const x=scenario(),service=await x.service(),status=await service.status(user);
 assert.equal(status.testExpressDashboardEligible,true);
 assert.equal(status.recipientTransfersReady,true);
 assert.equal(status.bankPayoutsReady,false);
 assert.equal(status.bankReceiptConfirmed,false);
 assert.deepEqual(status.payoutSchedule,{interval:'weekly',weekly_anchor:'wednesday'});
 assert.deepEqual(x.readHistory,[[x.recipient.id]]);
 assert.deepEqual(status.testPayoutHistory,[{amount:1200,currency:'eur',status:'paid',checkedAt:'2026-12-04T10:00:00Z'}]);
});

test('TEST bank management stays unavailable until that environment has explicitly verified Dashboard link access',async()=>{
 const x=scenario(false),service=await x.service();
 assert.equal((await service.status(user)).testExpressDashboardEligible,false);
 await assert.rejects(service.dashboard(user),/TEST_DASHBOARD_NOT_ENABLED/);
 assert.equal(x.linked.length,0);
});
