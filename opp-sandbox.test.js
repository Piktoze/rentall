import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,createHmac} from 'node:crypto';
import {createOppFixtureTransport,createOppSyntheticPayments,makeOppRehearsalStore,previewOppSplit} from './modules/opp-sandbox.js';

const dayMs=86_400_000;
const now0=Date.parse('2026-01-02T10:00:00Z');
const ownerId='synthetic_alice';
const bookingId='synthetic_booking';
const n={host:'rentinorbit.invalid',path:'/opp-notify',keyId:'nsc_fixture',secret:'synthetic-fixture-only'};
const owner={ownerId,activityStatus:'private',email:'alice@example.test',verifiedEmail:true,acceptedTerms:true};
const rental={bookingId,ownerId,amount:10_000,expectedReturnAt:now0+dayMs,escrowDeadline:now0+3*dayMs};
const deposit={bookingId,amount:500,buyerId:'buy_fake'};
const confirm={bookingId,borrowerConfirmed:true,lenderConfirmed:true};
const merchant='mer_fake',tra='tra_fake',auth='cca_fake',cap='ccc_fake',ref='ref_fake',withdraw='wdr_fake';

function fixture(){
 let time=now0;
 const calls=[];
 const state={merchant:'live',rent:'created',escrowEnd:(now0+3*dayMs)/1000,deposit:'created',
  expiry:now0+3*dayMs,damageAmount:120,damageSettled:false,withdrawal:'pending',refund:'created',refundAmount:2500};
 const fixtureTransport=createOppFixtureTransport(r=>{
  calls.push(r);
  const x={livemode:!state.badScope?false:true};
  if(r.path==='/v1/merchants'&&r.method==='POST')return {...x,uid:merchant,object:'merchant',country:'ltu',type:'consumer',status:'pending',emailaddress:r.body.emailaddress};
  if(r.path==='/v1/merchants/'+merchant&&r.method==='GET')return {...x,uid:merchant,object:'merchant',country:'ltu',type:'consumer',status:state.merchant,
   compliance:{status:'verified'},fixtureBank:{verified:true,personal:true,currency:'EUR'}};
  const t={...x,uid:tra,object:'transaction',amount:10_000,currency:'EUR',merchant_uid:merchant,
   partner_fee:1500,escrow:{end:state.escrowEnd},status:state.rent,fixtureDisputeOpen:state.dispute};
  if(r.path==='/v1/transactions'){
   if(state.disconnect)throw Error('response lost');
   return t;
  }
  if(r.path==='/v1/transactions/'+tra)return t;
  if(r.method==='FIXTURE'&&r.action==='release_escrow')return t;
  if(r.path==='/v1/creditcard-authorizations'||r.path==='/v1/creditcard-authorizations/'+auth){
   if(r.method==='DELETE')return {...x,uid:auth,deleted:true};
   return {...x,uid:auth,object:'creditcard-authorization',status:state.deposit,amount:500,currency:'EUR',
    merchant_uid:merchant,fixtureExpiresAt:state.expiry};
  }
  if(r.path.startsWith('/v1/creditcard-authorizations/'+auth+'/captures'))return {...x,uid:cap,object:'creditcard-capture',
    amount:state.damageAmount,currency:'EUR',fixtureAuthorizationUid:auth,is_final:true,fixtureSettled:state.damageSettled};
  if(r.path.includes('/withdrawals'))return {...x,uid:withdraw,object:'withdrawal',amount:8500,currency:'EUR',
    merchant_uid:merchant,reference:bookingId,status:state.withdrawal};
  if(r.path.includes('/refunds'))return {...x,uid:ref,object:'refund',amount:state.refundAmount,currency:'EUR',status:state.refund};
  throw Error('unexpected fixture descriptor: '+JSON.stringify(r));
 });
 const store=makeOppRehearsalStore();
 const newClient=()=>createOppSyntheticPayments({mode:'synthetic',transport:fixtureTransport,store,notification:n,now:()=>time});
 return {client:newClient(),newClient,state,calls,advance:ms=>time+=ms};
}
async function booked(f){
 await f.client.registerConsumer(owner);
 await f.client.createRental(rental);
 f.state.rent='reserved';
}
async function returned(f){await booked(f);await f.client.confirmReturn(confirm);}
function notification(event){
 const raw=Buffer.from(JSON.stringify(event));
 const digest='SHA-256='+createHash('sha256').update(raw).digest('base64');
 const date=new Date(now0).toUTCString();
 const payload=['(request-target): post '+n.path,'host: '+n.host,'date: '+date,'digest: '+digest].join('\n');
 const sig=createHmac('sha256',n.secret).update(payload).digest('base64');
 return {raw,date,digest,host:n.host,signature:'keyId="'+n.keyId+'",algorithm="hmac-sha256",headers="(request-target) host date digest",signature="'+sig+'"'};
}
test('live mode and unbranded transports never run; 15/85 uses exact minor units',()=>{
 assert.throws(()=>createOppSyntheticPayments({mode:'live'}),/OPP_SYNTHETIC_ONLY/);
 assert.throws(()=>createOppSyntheticPayments({mode:'synthetic',transport:{request(){throw Error('called');}}}),/OPP_SYNTHETIC_ONLY/);
 assert.deepEqual(previewOppSplit(10_000),{gross:10000,fee:1500,lender:8500,currency:'EUR'});
 assert.deepEqual(previewOppSplit(101),{gross:101,fee:15,lender:86,currency:'EUR'});
 assert.throws(()=>previewOppSplit(10.2),/OPP_INVALID_AMOUNT/);
});
test('synthetic consumer, escrow and separate deposit, 85% bank payout, unique commission reference',async()=>{
 const f=fixture();
 await assert.rejects(f.client.registerConsumer({...owner,email:'real@gmail.com'}),/OPP_INVALID_CONSUMER/);
 await assert.rejects(f.client.registerConsumer({...owner,activityStatus:'trader'}),/OPP_INVALID_CONSUMER/);
 await booked(f);
 await assert.rejects(f.client.releaseRental(bookingId),/OPP_RELEASE_BLOCKED/);
 await assert.rejects(f.client.requestWithdrawal(bookingId),/OPP_PAYOUT_BLOCKED/);
 await f.client.createDeposit(deposit);
 assert.equal(f.calls.find(x=>x.path==='/v1/creditcard-authorizations').body.payment_method_data.creditcard.tokenize,false);
 f.state.deposit='authorised';
 await assert.rejects(f.client.confirmReturn({...confirm,borrowerConfirmed:false}),/OPP_RETURN_NOT_CONFIRMED/);
 await f.client.confirmReturn(confirm);
 const release=await f.client.resolveDeposit({bookingId});
 assert.equal(release.amount,0);
 assert.equal((await f.client.releaseRental(bookingId)).nextAction,'await_settlement');
 assert.equal((await f.client.reconcile(bookingId)).commissionDocument,null);
 f.state.rent='completed';
 const first=await f.client.reconcile(bookingId);
 assert.deepEqual(first.commissionDocument,{reference:bookingId,amount:1500,currency:'EUR'});
 await f.client.requestWithdrawal(bookingId);
 assert.equal((await f.client.reconcile(bookingId)).bankPayout,0);
 f.state.withdrawal='completed';
 assert.equal((await f.client.reconcile(bookingId)).bankPayout,8500);
 assert.deepEqual((await f.client.reconcile(bookingId)).commissionDocument,first.commissionDocument);
 await f.client.requestWithdrawal(bookingId);
 assert.equal(f.calls.filter(x=>x.method==='POST'&&x.path.endsWith('/withdrawals')).length,1);
});
test('partial damage needs approval, finalizes remaining hold, earns no commission; alternate amount rejected',async()=>{
 const f=fixture();await returned(f);await f.client.createDeposit(deposit);f.state.deposit='authorised';
 await assert.rejects(f.client.resolveDeposit({bookingId,damage:120}),/OPP_DEPOSIT_RESOLUTION_BLOCKED/);
 const result=await f.client.resolveDeposit({bookingId,damage:120,damageApproved:true});
 assert.equal(result.commission,0);
 assert.equal(f.calls.find(x=>x.method==='POST'&&x.path.endsWith('/captures')).body.is_final,true);
 assert.equal((await f.client.reconcile(bookingId)).damageSettled,false);
 f.state.damageSettled=true;
 assert.equal((await f.client.reconcile(bookingId)).damageSettled,true);
 await assert.rejects(f.client.resolveDeposit({bookingId,damage:100,damageApproved:true}),/OPP_DEPOSIT_CONFLICT/);
});
test('early expiry, premature escrow completion and disputed release fail closed',async()=>{
 const f=fixture();
 await f.client.registerConsumer(owner);
 await assert.rejects(f.client.createRental({...rental,escrowDeadline:rental.expectedReturnAt}),/OPP_ESCROW_DEADLINE_UNSAFE/);
 await f.client.createRental(rental);
 f.state.expiry=now0+45_000;
 await assert.rejects(f.client.createDeposit(deposit),/OPP_DEPOSIT_EXPIRY_UNSAFE/);
 f.state.rent='reserved';
 f.state.dispute=true;
 await assert.rejects(f.client.confirmReturn(confirm),/OPP_ESCROW_NOT_HELD/);
 f.state.dispute=false;
 f.state.rent='completed';
 await assert.rejects(f.client.reconcile(bookingId),/OPP_UNEXPECTED_ESCROW_RELEASE/);
});
test('refund is reconciled from provider readback and blocks unproven net release',async()=>{
 const f=fixture();await returned(f);
 await f.client.requestRefund({bookingId,refundId:'synthetic_refund',amount:2500});
 await assert.rejects(f.client.releaseRental(bookingId),/OPP_RELEASE_BLOCKED/);
 assert.equal((await f.client.reconcile(bookingId)).rentalRefunded,0);
 f.state.refund='completed';
 assert.equal((await f.client.reconcile(bookingId)).rentalRefunded,2500);
 assert.equal((await f.client.reconcile(bookingId)).rentalRefunded,2500);
});
test('signed notifications dedup by ID and raw content; ignore external URLs, trust scoped readback',async()=>{
 const f=fixture();await booked(f);
 const event={uid:'not_fake',type:'transaction.status.changed',object_type:'transaction',object_uid:tra,status:'completed',object_url:'https://test.example.invalid'};
 const signed=notification(event);
 const first=await f.client.acceptNotification(signed);
 assert.equal(first.outcome.rentalSettled,false);
 assert.deepEqual(await f.client.acceptNotification(signed),{duplicate:true});
 await assert.rejects(f.client.acceptNotification(notification({...event,status:'different'})),/OPP_NOTIFICATION_CONFLICT/);
 await assert.rejects(f.client.acceptNotification({...signed,raw:Buffer.from('tampered')}),/OPP_BAD_NOTIFICATION/);
 await assert.rejects(f.client.acceptNotification(notification({...event,uid:'not_other',object_uid:'tra_wrong'})),/OPP_UNBOUND_NOTIFICATION/);
 assert.equal(f.calls.some(x=>x.path==='https://test.example.invalid'),false);
});
test('serialized requests and replay conflict checks survive recreation with the same store',async()=>{
 const f=fixture();
 await Promise.all([f.client.registerConsumer(owner),f.newClient().registerConsumer(owner)]);
 assert.equal(f.calls.filter(x=>x.path==='/v1/merchants').length,1);
 f.state.disconnect=true;
 await assert.rejects(f.client.createRental(rental),/response lost/);
 await assert.rejects(f.newClient().createRental(rental),/OPP_RECONCILE_REQUIRED/);
 f.advance(3_600_001);
 // Expiry must not trigger a retry even if the remaining escrow period rounds to the same dayMs.
 await assert.rejects(f.newClient().createRental(rental),/OPP_RECONCILE_EXPIRED/);
 assert.equal(f.calls.filter(x=>x.path==='/v1/transactions').length,1);
});
test('rejects mismatched provider mode and unready merchant state',async()=>{
 const f=fixture();
 await f.client.registerConsumer(owner);
 f.state.merchant='pending';
 await assert.rejects(f.client.createRental(rental),/OPP_RECIPIENT_NOT_READY/);
 f.state.merchant='live';f.state.badScope=true;
 await assert.rejects(f.client.createRental(rental),/OPP_RESPONSE_SCOPE_MISMATCH/);
});
