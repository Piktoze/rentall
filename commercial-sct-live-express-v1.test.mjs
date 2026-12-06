import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import https from 'node:https';
import {createHash} from 'node:crypto';

http.request=https.request=globalThis.fetch=()=>{throw Error('Isolated LIVE Express tests forbid network');};
const root=fs.mkdtempSync(path.join(os.tmpdir(),'rio-express-v1-commercial-'));
const platform='acct_expressPlatform',recipient='acct_expressRecipient',api='v1_express_sct_live';
fs.writeFileSync(path.join(root,'.rentinorbit-commercial.json'),JSON.stringify({
 version:1,purpose:'fresh-commercial-live',platformAccount:platform,policy:'sct-a-15-85-v1'
}));
process.env.NODE_ENV='test';process.env.DB_PATH=path.join(root,'commercial.sqlite');
process.env.PRIVATE_TEST_ENABLED='false';
for(const k of ['DATABASE_URL','RENTINORBIT_DB_PATH','RAILWAY_ENVIRONMENT_ID','RAILWAY_PROJECT_ID','RAILWAY_SERVICE_ID','RAILWAY_VOLUME_MOUNT_PATH'])
 delete process.env[k];
const d=await import('./db.js');
const {createCommercialStripeClient}=await import('./modules/commercial-sct-client.js');
const {createCommercialSctRuntime}=await import('./modules/commercial-sct-runtime.js');
after(()=>{d.closeDatabase();fs.rmSync(root,{recursive:true,force:true});});
const owner='express-v1-owner@example.test', renter='express-v1-renter@example.test';
d.createAppUser({email:owner,password:'SyntheticOwnerPasswordOnly',role:'supplier'});
// Synthetic, properly reviewed trader; Stripe-only readiness is not enough for LIVE checkout.
const gateOwner=d.db.prepare('SELECT user_id FROM app_users WHERE email=?').get(owner).user_id;
d.createAppUser({email:'commercial-reviewer@example.test',password:'OfflineTestPassword123',role:'admin'});
const gateReviewer=d.db.prepare("SELECT user_id FROM app_users WHERE email='commercial-reviewer@example.test'").get().user_id;
d.declareSupplierTraderStatus(gateOwner,'trader');
const gateProfile=d.saveMarketplaceTraderProfile(gateOwner,{legalName:'Synthetic test trader',contactAddress:'Mock address LT',contactPhone:'+37060000000',contactEmail:owner,euComplianceCertified:true});
d.reviewMarketplaceTraderProfile({userId:gateOwner,reviewerUserId:gateReviewer,decision:'approved',submittedAt:gateProfile.submittedAt,evidenceReference:'offline test evidence',reviewNote:'synthetic test review',identityChecked:true,contactChecked:true,registryChecked:true,paymentAccountChecked:true});
d.createAppUser({email:renter,password:'SyntheticRenterPasswordOnly',role:'customer'});
d.upsertRentalListing({listingId:'express-v1-item',ownerEmail:owner,title:'Synthetic Express v1 item',totalQuantity:100});
const uid=d.db.prepare('SELECT user_id FROM app_users WHERE email=?').get(owner).user_id;
const key='sk_live_synthetic_local_test_never_sent';
const payload=JSON.stringify({business_type:'individual'});
const payloadDigest=createHash('sha256').update(payload).digest('hex');
d.db.exec(`CREATE TABLE sct_supplier_onboarding(user_id TEXT PRIMARY KEY,user_email TEXT NOT NULL,mode TEXT NOT NULL,
 platform_account TEXT NOT NULL,entity_type TEXT NOT NULL,payload TEXT NOT NULL,digest TEXT NOT NULL,
 request_key TEXT NOT NULL UNIQUE,created_ms INTEGER NOT NULL,account_id TEXT UNIQUE,status TEXT NOT NULL)`);
const config={NODE_ENV:'test',STRIPE_MODE:'live',PRIVATE_TEST_ENABLED:'false',COMMERCIAL_SCT_RUNTIME_ENABLED:'true',
 COMMERCIAL_SCT_POLICY_VERSION:'sct-a-15-85-v1',COMMERCIAL_STRIPE_PLATFORM_ACCOUNT_ID:platform,COMMERCIAL_SCT_STORAGE_ROOT:root,
 STRIPE_SECRET_KEY:key,RENTINORBIT_SCT_TEST_RUNTIME:'false',SCT_STRIPE_FEE_PAYER:'platform',COMMISSION_ISSUANCE_ENABLED:'true'};
let seq=0;
function bind({digest=payloadDigest,noJournal=false}={}){
 d.saveStripeConnection({userId:uid,userEmail:owner,stripeAccountId:recipient,connectApi:api,transferCapabilityStatus:'active',requirements:[]});
 d.db.prepare('DELETE FROM sct_supplier_onboarding WHERE user_id=?').run(uid);
 if(!noJournal)d.db.prepare("INSERT INTO sct_supplier_onboarding VALUES(?,?,?,?,?,?,?,?,?,?, 'created')")
  .run(uid,owner,'live',platform,'individual',payload,digest,`sct-recipient-accounts-v1:live:${platform}:${uid}:v1`,Date.now(),recipient);
}
async function fixture({allow=true,commercial=true,deposit=false}={}){
 const stripe=createCommercialStripeClient(key),accounts={reads:0,bankReads:0},calls={payment:0,transfer:0,refund:0};
 const account={id:recipient,object:'account',type:'none',country:'LT',default_currency:'eur',business_type:'individual',
  controller:{is_controller:true,stripe_dashboard:{type:'express'},fees:{payer:'application'},losses:{payments:'application'}},
  metadata:{rentinorbitUserId:uid,platformAccount:platform,paymentFlow:'separate_charges_and_transfers',rentinorbitOnboardingApi:'v1'},
  requirements:{currently_due:[],past_due:[],pending_verification:[],errors:[]},
  capabilities:{transfers:'active'},details_submitted:true,payouts_enabled:true};
 let bank={object:'bank_account',currency:'eur',default_for_currency:true,status:'verified',available_payout_methods:['standard']};
 stripe.accounts.retrieve=async id=>{if(id===undefined)return {id:platform,charges_enabled:true,payouts_enabled:true,
  details_submitted:true,capabilities:{card_payments:'active'},requirements:{currently_due:[],past_due:[]}};assert.equal(id,recipient);accounts.reads++;return account;};
 stripe.accounts.listExternalAccounts=async id=>{assert.equal(id,recipient);accounts.bankReads++;return {data:bank?[bank]:[],has_more:false};};
 stripe.v2.core.accounts.retrieve=async()=>assert.fail('A v1 pin may not dispatch a v2 provider read');
 stripe.balance.retrieve=async()=>({livemode:true});
 const pis=[],charges=[],transfers=[],refunds=[];
 stripe.paymentIntents.create=async p=>{calls.payment++;const v={...p,id:'pi_express'+(++seq),livemode:true,client_secret:'offline',status:'requires_payment_method'};pis.push(v);return v;};
 stripe.paymentIntents.retrieve=async id=>pis.find(v=>v.id===id);
 stripe.charges.retrieve=async id=>charges.find(v=>v.id===id);
 stripe.balanceTransactions.retrieve=async()=>({id:'txn_express',currency:'eur',amount:10000,fee:175,net:9825,status:'available'});
 stripe.disputes.list=async()=>({data:[],has_more:false});
 stripe.refunds.list=async({charge}={})=>({data:refunds.filter(r=>!charge||r.charge===charge),has_more:false});
 stripe.transfers.list=async()=>({data:transfers,has_more:false});
 stripe.transfers.create=async p=>{calls.transfer++;const t={...p,id:'tr_express'+(++seq),livemode:true,reversed:false};transfers.push(t);return t;};
 stripe.transfers.retrieve=async id=>transfers.find(v=>v.id===id);
 stripe.refunds.create=async p=>{calls.refund++;const c=charges.find(v=>v.id===p.charge);c.amount_refunded+=p.amount;c.refunded=c.amount_refunded===c.amount;
  const r={...p,currency:'eur',id:'re_express'+(++seq),livemode:true,status:'succeeded',payment_intent:c.payment_intent};refunds.push(r);return r;};
 stripe.refunds.retrieve=async id=>refunds.find(v=>v.id===id);
 const service=await createCommercialSctRuntime({db:d.db,stripe,env:{...config,
  COMMERCIAL_SCT_RUNTIME_ENABLED:commercial?'true':'false',...(allow?{CONNECT_ACCOUNTS_V1_LIVE_ENABLED:'true'}:{}),
  ...(deposit?{COMMERCIAL_SCT_LIVE_DEPOSIT_APPROVED:'true'}:{})}});
 return {service,accounts,account,calls,transfers,removeBank(){bank=null;},paid(id){
  const p=pis.find(v=>v.metadata.bookingId===id);Object.assign(p,{status:'succeeded',amount_received:p.amount,latest_charge:'ch_express'+(++seq)});
  charges.push({id:p.latest_charge,livemode:true,payment_intent:p.id,status:'succeeded',paid:true,captured:true,
   amount:p.amount,amount_captured:p.amount,amount_refunded:0,refunded:false,disputed:false,currency:'eur',balance_transaction:'txn_express'});
 }};
}
function book(f,listingId='express-v1-item',securityDepositAmount=0){
 const id='RB-express-'+(++seq);
 d.db.transaction(()=>{
  d.createRentalBookingAtomic({bookingId:id,listingId,startDate:'2099-01-01',endDate:'2099-01-02',
   quantity:1,status:'pending',customerEmail:renter,customerName:'Synthetic renter',orderValue:100,securityDepositAmount});
  f.service.enrollNewBooking(id,owner);
 }).immediate();
 d.updateRentalBookingStatus(id,'confirmed');return id;
}
function returned(id){
 d.createRentalAgreement({bookingId:id,termsVersion:'sct-test-v1',snapshot:{total:100}});
 d.acceptRentalAgreement(id,'customer',{actorEmail:renter,authMethod:'session'});
 d.acceptRentalAgreement(id,'supplier',{actorEmail:owner,authMethod:'session'});
 const pin=d.issueRentalTransferCode(id,'pickup','customer');
 assert.equal(d.verifyAndConsumeRentalTransferCode(id,'pickup',pin.code).ok,true);
 d.markRentalReturned(id,'good');
 for(const [party,email] of [['customer',renter],['supplier',owner]])d.db.prepare('INSERT OR IGNORE INTO commission_return_acceptance VALUES(?,?,?,?)')
  .run(id,party,d.db.prepare('SELECT user_id FROM app_users WHERE email=?').get(email).user_id,new Date().toISOString());
 d.db.prepare("INSERT OR IGNORE INTO commission_series VALUES(?,0,'synthetic_test_only')").run(new Date().getUTCFullYear());
}

test('Express v1 permission alone never opens commercial execution, and absent v1 flag blocks registered connections',async()=>{
 await assert.rejects(fixture({commercial:false}),{code:'COMMERCIAL_EXECUTION_NOT_APPROVED'});
 bind();const f=await fixture({allow:false});
 await assert.rejects(f.service.registerRecipient(owner,recipient,'individual',api),{code:'COMMERCIAL_LIVE_EXPRESS_V1_DISABLED'});
 assert.equal(f.accounts.reads,0);assert.equal(f.calls.payment,0);
});

test('commercial mapping needs a pinned v1 journal and exact verified Stripe owner before provider eligibility',async()=>{
 const f=await fixture();bind({noJournal:true});
 await assert.rejects(f.service.registerRecipient(owner,recipient,'individual',api),{code:'COMMERCIAL_AUTHENTICATED_RECIPIENT_BINDING_REQUIRED'});
 bind({digest:'tampered'});
 await assert.rejects(f.service.registerRecipient(owner,recipient,'individual',api),{code:'COMMERCIAL_AUTHENTICATED_RECIPIENT_BINDING_REQUIRED'});
 assert.equal(f.accounts.reads,0);
 bind();f.account.metadata.rentinorbitUserId='someone-else';
 await assert.rejects(f.service.registerRecipient(owner,recipient,'individual',api),{code:'SCT_ONBOARDING_PROVIDER_BINDING_MISMATCH'});
 assert.equal(f.accounts.bankReads,0);
 assert.equal(d.db.prepare('SELECT COUNT(*) AS n FROM commercial_sct_recipients').get().n,0);
});

test('ready v1 owner proves bank readiness, pins the API and receives the unchanged 85/15 rental split',async()=>{
 const f=await fixture();bind();
 await assert.rejects(f.service.registerRecipient(owner,recipient,'individual'),{code:'COMMERCIAL_AUTHENTICATED_RECIPIENT_BINDING_REQUIRED'});
 await f.service.registerRecipient(owner,recipient,'individual',api);
 assert.equal(f.service.newBookingRecipient(owner).connect_api,api);
 d.upsertRentalListing({listingId:'unrelated-v1-item',ownerEmail:renter,title:'Unrelated listing',totalQuantity:100});
 assert.throws(()=>book(f,'unrelated-v1-item'),{code:'COMMERCIAL_AUTHENTICATED_RECIPIENT_BINDING_REQUIRED'});
 const id=book(f);const pi=await f.service.createPayment(id);
 assert.equal(pi.platformFee,15);assert.equal(pi.supplierAmount,85);
 f.paid(id);await f.service.settle(id);returned(id);
 assert.equal((await f.service.transfer(id)).status,'transferred');
 assert.equal(f.transfers[0].destination,recipient);assert.equal(f.transfers[0].amount,8500);
 assert.ok(f.accounts.bankReads>=3);
});

test('v1 changes block both new and resumed checkout, while refunds remain possible',async()=>{
 const f=await fixture();bind();await f.service.registerRecipient(owner,recipient,'individual',api);
 const refundable=book(f);await f.service.createPayment(refundable);f.paid(refundable);await f.service.settle(refundable);
 const payable=book(f);await f.service.createPayment(payable);
 const notYetPaid=book(f);f.removeBank();
 await assert.rejects(f.service.createPayment(payable),{code:'COMMERCIAL_LIVE_EXPRESS_V1_RECIPIENT_NOT_READY'});
 await assert.rejects(f.service.createPayment(notYetPaid),{code:'COMMERCIAL_LIVE_EXPRESS_V1_RECIPIENT_NOT_READY'});
 assert.equal(f.calls.payment,2);
 assert.equal((await f.service.refund(refundable,10000)).status,'refunded');assert.equal(f.calls.refund,1);
});

test('v1 bank or local ownership lost after collection blocks a transfer without a Stripe write',async()=>{
 const f=await fixture();bind();await f.service.registerRecipient(owner,recipient,'individual',api);
 const id=book(f);await f.service.createPayment(id);f.paid(id);await f.service.settle(id);returned(id);
 f.account.capabilities.transfers='inactive';
 await assert.rejects(f.service.transfer(id),{code:'COMMERCIAL_LIVE_EXPRESS_V1_RECIPIENT_NOT_READY'});
 f.account.capabilities.transfers='active';
 d.db.prepare("UPDATE sct_supplier_onboarding SET platform_account='acct_wrongPlatform' WHERE user_id=?").run(uid);
 await assert.rejects(f.service.transfer(id),{code:'COMMERCIAL_AUTHENTICATED_RECIPIENT_BINDING_REQUIRED'});
 assert.equal(f.calls.transfer,0);
});

test('direct deposit authorization and checkout both block an unready v1 recipient before a provider write',async()=>{
 const f=await fixture({deposit:true});bind();await f.service.registerRecipient(owner,recipient,'individual',api);
 const id=book(f,'express-v1-item',20);f.removeBank();
 await assert.rejects(f.service.authorizeDeposit(id),{code:'COMMERCIAL_LIVE_EXPRESS_V1_RECIPIENT_NOT_READY'});
 await assert.rejects(f.service.createPayment(id),{code:'COMMERCIAL_LIVE_EXPRESS_V1_RECIPIENT_NOT_READY'});
 assert.equal(f.calls.payment,0);
 assert.equal(d.db.prepare('SELECT COUNT(*) AS n FROM commercial_sct_deposit_attempts WHERE booking_id=?').get(id).n,0);
});
