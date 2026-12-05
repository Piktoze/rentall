import assert from 'node:assert/strict';
import test from 'node:test';
import {createExpressV1Adapter} from './modules/sct-express-v1-test.js';
import {LIVE_EXPRESS_V1_CONNECT_API,readLiveExpressRecipientReadiness} from './modules/connect-readiness.js';

const row={account_id:'acct_supplier',user_id:'lt_supplier',entity_type:'individual',platform_account:'acct_platform',mode:'live'};
const readyBank=()=>({object:'bank_account',default_for_currency:true,currency:'eur',status:'verified',available_payout_methods:['standard']});
const bindingError={code:'SCT_ONBOARDING_PROVIDER_BINDING_MISMATCH'};
function fixture(){
 const account={
  id:row.account_id,object:'account',country:'LT',type:'none',business_type:'individual',default_currency:'eur',
  controller:{is_controller:true,fees:{payer:'application'},losses:{payments:'application'},stripe_dashboard:{type:'express'}},
  metadata:{rentinorbitUserId:row.user_id,platformAccount:row.platform_account,paymentFlow:'separate_charges_and_transfers',rentinorbitOnboardingApi:'v1'},
  details_submitted:true,payouts_enabled:true,capabilities:{transfers:'active'},
  requirements:{currently_due:[],past_due:[],pending_verification:[],errors:[],disabled_reason:null},
  settings:{payouts:{schedule:{interval:'weekly'}}},
 };
 let accounts=0,banks=0,links=0,dashboards=0;
 const f={account,banks:{data:[readyBank()],has_more:false},calls:()=>({accounts,banks,links,dashboards})};
 f.stripe={
  accounts:{
   retrieve:async id=>{accounts++;assert.equal(id,row.account_id);return account;},
   listExternalAccounts:async (id,params)=>{banks++;assert.equal(id,row.account_id);assert.deepEqual(params,{object:'bank_account',limit:100});if(f.banks instanceof Error)throw f.banks;return f.banks;},
   createLoginLink:async id=>{dashboards++;assert.equal(id,row.account_id);return f.loginLink??{url:'https://connect.stripe.com/express/login'};},
  },
  accountLinks:{create:async request=>{links++;assert.equal(request.account,row.account_id);assert.equal(request.type,'account_onboarding');
   return f.accountLink??{url:'https://connect.stripe.com/setup/live',expires_at:1800000010};}},
 };
 f.adapter=createExpressV1Adapter(f.stripe,'https://rentinorbit.example.test',{live:true});
 return f;
}

test('LIVE v1 gives a separate readiness proof without claiming payout execution or bank ownership',async()=>{
 const f=fixture();
 const r=await f.adapter.status(row);
 assert.equal(r.connectApi,LIVE_EXPRESS_V1_CONNECT_API);assert.equal(r.accountId,row.account_id);
 assert.equal(r.state,'active');assert.equal(r.detailsSubmitted,true);assert.equal(r.recipientTransfersReady,true);
 assert.equal(r.payoutsEnabled,true);assert.equal(r.bankPayoutsReady,true);assert.deepEqual(r.payoutSchedule,{interval:'weekly'});
 assert.equal(r.bankPayoutExecuted,false);assert.equal(r.bankReceiptConfirmed,false);assert.equal(r.bankOwnershipVerified,false);
 assert.equal(r.bankAccount,undefined);assert.equal(r.metadata,undefined);
 assert.deepEqual(f.calls(),{accounts:1,banks:1,links:0,dashboards:0});
});

test('LIVE v1 ownership and product safety failures never reach bank reads or link creation',async()=>{
 const invalid=[
  a=>{a.id='acct_someoneelse';},a=>{a.livemode=false;},a=>{a.country='LV';},a=>{a.business_type='company';},
  a=>{a.controller.is_controller=false;},a=>{a.controller.stripe_dashboard.type='full';},
  a=>{a.controller.fees.payer='account';},a=>{a.controller.losses.payments='stripe';},
  a=>{a.metadata.rentinorbitUserId='other';},a=>{a.metadata.platformAccount='acct_other';},a=>{a.metadata.rentinorbitOnboardingApi='v2';},
  a=>{a.metadata.paymentFlow='direct_charges';},a=>{a.capabilities.card_payments='active';},a=>{a.capabilities.transfers=undefined;},
 ];
 for(const mutate of invalid){
  const f=fixture();mutate(f.account);
  await assert.rejects(f.adapter.status(row),bindingError);
  await assert.rejects(f.adapter.link(row),bindingError);
  await assert.rejects(f.adapter.dashboard(row),bindingError);
  assert.deepEqual(f.calls(),{accounts:3,banks:0,links:0,dashboards:0});
 }
 const f=fixture();
 for(const invalidRow of [undefined,{...row,mode:'test'},{...row,account_id:row.platform_account},{...row,user_id:''}]){
  await assert.rejects(readLiveExpressRecipientReadiness(f.stripe,invalidRow),bindingError);
 }
 assert.equal(f.calls().accounts,0);
});

test('LIVE v1 approval requires KYC and active transfer; paused payout and KYC cannot provide bank readiness',async()=>{
 const pendingCases=[
  a=>{a.requirements=undefined;},a=>{a.details_submitted=false;},
  a=>{a.requirements.disabled_reason='requirements.past_due';},a=>{a.requirements.past_due=['individual.verification.document'];},
  a=>{a.requirements.currently_due=['individual.verification.document'];},a=>{a.requirements.pending_verification=['individual.verification.document'];},
  a=>{a.requirements.errors=[{code:'verification_failed'}];},
 ];
 for(const mutate of pendingCases){
  const f=fixture();mutate(f.account);
  const result=await f.adapter.status(row);
  assert.equal(result.state,'needs_information');assert.equal(result.recipientTransfersReady,false);assert.equal(result.bankPayoutsReady,false);
  assert.equal(f.calls().banks,0);
 }
 const f=fixture();f.account.capabilities.transfers='pending';
 const pending=await f.adapter.status(row);assert.equal(pending.state,'needs_information');assert.equal(pending.recipientTransfersReady,false);
 f.account.capabilities.transfers='active';f.account.payouts_enabled=false;
 const payoutPaused=await f.adapter.status(row);
 assert.equal(payoutPaused.state,'needs_information');assert.equal(payoutPaused.recipientTransfersReady,true);
 assert.equal(payoutPaused.bankPayoutsReady,false);
});

test('LIVE v1 refuses missing, incomplete, unselected, ambiguous, or unusable EUR bank proof',async()=>{
 const lists=[
  {data:[readyBank()],has_more:true}, {data:[readyBank()]}, new Error('restricted client cannot read banks'),
  {data:[{...readyBank(),livemode:false}],has_more:false},{data:[{...readyBank(),currency:'usd'}],has_more:false},
  {data:[{...readyBank(),default_for_currency:false}],has_more:false},{data:[readyBank(),readyBank()],has_more:false},
  {data:[{...readyBank(),status:'errored'}],has_more:false},{data:[{...readyBank(),available_payout_methods:['instant']}],has_more:false},
  {data:[{...readyBank(),requirements:{pending_verification:['bank_account']}}],has_more:false},
 ];
 for(const list of lists){
  const f=fixture();f.banks=list;
  const r=await f.adapter.status(row);
  assert.equal(r.recipientTransfersReady,true);assert.equal(r.bankPayoutsReady,false);assert.equal(r.state,'needs_information');
  assert.equal(f.calls().banks,1);
 }
});

test('LIVE v1 hosted onboarding and Express URLs are scoped to the verified owner; missing bank can be fixed in Express',async()=>{
 const f=fixture();f.account.requirements.currently_due=['external_account'];
 assert.equal((await f.adapter.link(row)).connectApi,LIVE_EXPRESS_V1_CONNECT_API);
 assert.deepEqual(await f.adapter.dashboard(row),{mode:'live',accountId:row.account_id,url:'https://connect.stripe.com/express/login'});
 assert.equal(f.calls().banks,0);
 f.accountLink={url:'https://connect.stripe.com.evil.example/setup',expires_at:1800000010};
 await assert.rejects(f.adapter.link(row),{code:'SCT_ONBOARDING_UNTRUSTED_LINK'});
 f.loginLink={url:'https://connect.stripe.com/express',livemode:false};
 await assert.rejects(f.adapter.dashboard(row),{code:'SCT_ONBOARDING_UNTRUSTED_LINK'});
});
