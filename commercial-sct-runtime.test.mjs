import test,{after} from 'node:test';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import http from 'node:http';import https from 'node:https';
http.request=https.request=()=>{throw Error('Commercial rehearsal forbids network');};
const root=fs.mkdtempSync(path.join(os.tmpdir(),'rio-commercial-'));
fs.writeFileSync(path.join(root,'.rentinorbit-commercial.json'),JSON.stringify({version:1,purpose:'fresh-commercial-live',platformAccount:'acct_commercialPlatform',policy:'sct-a-15-85-v1'}));
import assert from 'node:assert/strict';
process.env.NODE_ENV='test';process.env.DB_PATH=path.join(root,'commercial.sqlite');process.env.PRIVATE_TEST_ENABLED='false';
for(const k of ['DATABASE_URL','RENTINORBIT_DB_PATH','RAILWAY_ENVIRONMENT_ID','RAILWAY_PROJECT_ID','RAILWAY_SERVICE_ID','RAILWAY_VOLUME_MOUNT_PATH'])delete process.env[k];
const d=await import('./db.js');
const {commercialSctNotifications}=await import('./modules/commercial-sct-notifications.js');
const {createCommercialSctRuntime}=await import('./modules/commercial-sct-runtime.js');
after(()=>{d.closeDatabase();fs.rmSync(root,{recursive:true,force:true});});
const {createCommercialStripeClient}=await import('./modules/commercial-sct-client.js');
const key='sk_live_synthetic_never_sent_to_stripe';
const env={NODE_ENV:'test',STRIPE_MODE:'live',PRIVATE_TEST_ENABLED:'false',COMMERCIAL_SCT_RUNTIME_ENABLED:'true',COMMERCIAL_SCT_POLICY_VERSION:'sct-a-15-85-v1',COMMERCIAL_STRIPE_PLATFORM_ACCOUNT_ID:'acct_commercialPlatform',COMMERCIAL_SCT_STORAGE_ROOT:root,STRIPE_SECRET_KEY:key,RENTINORBIT_SCT_TEST_RUNTIME:'false',SCT_STRIPE_FEE_PAYER:'platform',COMMISSION_ISSUANCE_ENABLED:'true'};
let seq=0;
const supplier='sct-supplier@example.test',customer='sct-renter@example.test';
d.createAppUser({email:supplier,password:'SyntheticPassword123',role:'supplier'});
// Synthetic, properly reviewed trader; Stripe-only readiness is not enough for LIVE checkout.
const gateOwner=d.db.prepare('SELECT user_id FROM app_users WHERE email=?').get(supplier).user_id;
d.createAppUser({email:'commercial-reviewer@example.test',password:'OfflineTestPassword123',role:'admin'});
const gateReviewer=d.db.prepare("SELECT user_id FROM app_users WHERE email='commercial-reviewer@example.test'").get().user_id;
d.declareSupplierTraderStatus(gateOwner,'trader');
const gateProfile=d.saveMarketplaceTraderProfile(gateOwner,{legalName:'Synthetic test trader',contactAddress:'Mock address LT',contactPhone:'+37060000000',contactEmail:supplier,euComplianceCertified:true});
d.reviewMarketplaceTraderProfile({userId:gateOwner,reviewerUserId:gateReviewer,decision:'approved',submittedAt:gateProfile.submittedAt,evidenceReference:'offline test evidence',reviewNote:'synthetic test review',identityChecked:true,contactChecked:true,registryChecked:true,paymentAccountChecked:true});
d.createAppUser({email:customer,password:'SyntheticPassword123',role:'customer'});
d.upsertRentalListing({listingId:'sct-runtime-item',ownerEmail:supplier,title:'SCT synthetic item',totalQuantity:100});
const account={id:'acct_runtimeTest',livemode:true,identity:{country:'LT',entity_type:'individual'},dashboard:'express',
 defaults:{responsibilities:{fees_collector:'application',losses_collector:'application'}},requirements:{entries:[]},
 configuration:{recipient:{capabilities:{stripe_balance:{stripe_transfers:{status:'active'}}}}}};
async function fixture(payer='platform',options={}){
 const stripe=createCommercialStripeClient(key),pis=[],charges=[],refunds=[],transfers=[];
 const calls={payment:0,refund:0,transfer:0},fault={};
 const list=data=>async()=>({data,has_more:false});
 stripe.balance.retrieve=async()=>({livemode:true});
 stripe.accounts.retrieve=async()=>({id:'acct_commercialPlatform',charges_enabled:true,payouts_enabled:true,details_submitted:true,capabilities:{card_payments:'active'},requirements:{currently_due:[],past_due:[]}});
 stripe.v2.core.accounts.retrieve=async()=>account;
 stripe.paymentIntents.create=async payload=>{calls.payment++;const p={...payload,id:'pi_runtime'+(++seq),livemode:true,
  client_secret:'synthetic_secret',status:'requires_payment_method'};pis.push(p);if(fault.payment)throw Error('connection lost after provider commit');return p;};
 stripe.paymentIntents.retrieve=async id=>pis.find(p=>p.id===id);
 stripe.paymentIntents.cancel=async id=>{const p=pis.find(p=>p.id===id);if(p.status==='succeeded')throw Error('already paid');p.status='canceled';return p;};
 stripe.paymentIntents.list=list(pis);
 stripe.charges.retrieve=async id=>charges.find(c=>c.id===id);
 stripe.balanceTransactions.retrieve=async()=>({id:'txn_runtime',currency:'eur',amount:10000,fee:175,net:9825,status:'available'});
 stripe.refunds.list=async({charge}={})=>({data:refunds.filter(r=>!charge||r.charge===charge),has_more:false});
 stripe.refunds.create=async payload=>{calls.refund++;if(fault.beforeRefund)throw Error('connection lost before refund');const r={...payload,currency:'eur',id:'re_runtime'+(++seq),livemode:true,status:'succeeded',
  payment_intent:charges.find(c=>c.id===payload.charge).payment_intent};refunds.push(r);
  const charge=charges.find(c=>c.id===r.charge);charge.amount_refunded+=r.amount;charge.refunded=charge.amount_refunded===charge.amount;
  if(fault.refund)throw Error('connection lost after refund');return r;};
 stripe.refunds.retrieve=async id=>refunds.find(r=>r.id===id);
 stripe.disputes.list=list([]);
 stripe.transfers.list=async({transfer_group}={})=>({data:transfers.filter(t=>!transfer_group||t.transfer_group===transfer_group),has_more:false});
 stripe.transfers.create=async payload=>{calls.transfer++;if(fault.beforeTransfer)throw Error('connection lost before transfer');const t={...payload,id:'tr_runtime'+(++seq),livemode:true,reversed:false};transfers.push(t);
  if(fault.transfer)throw Error('connection lost after transfer');return t;};
 stripe.transfers.retrieve=async id=>transfers.find(t=>t.id===id);
 const userId=d.db.prepare('SELECT user_id FROM app_users WHERE email=?').get(supplier).user_id;
 d.saveStripeConnection({userId,userEmail:supplier,stripeAccountId:account.id,connectApi:'v2_recipient_sct_live',transferCapabilityStatus:'active',requirements:[]});
 const service=await createCommercialSctRuntime({db:d.db,stripe,env:{...env,SCT_STRIPE_FEE_PAYER:payer,...options},...commercialSctNotifications({db:d.db,enqueue:d.enqueueTransactionalEmail})});
 function paid(id){const p=pis.find(x=>x.metadata.bookingId===id);Object.assign(p,{status:'succeeded',amount_received:p.amount,latest_charge:'ch_runtime'+(++seq)});
  charges.push({id:p.latest_charge,livemode:true,payment_intent:p.id,status:'succeeded',paid:true,captured:true,
   amount:p.amount,amount_captured:p.amount,amount_refunded:0,refunded:false,disputed:false,currency:'eur',balance_transaction:'txn_runtime'});}
 return {service,stripe,paid,calls,fault,transfers,refunds,pis,charges};
}
async function booking(f,commissionBps,securityDepositAmount=0){await f.service.registerRecipient(supplier,account.id,'individual');
 const id='RB-synthetic-'+(++seq);d.db.transaction(()=>{
  d.createRentalBookingAtomic({bookingId:id,listingId:'sct-runtime-item',startDate:'2099-01-01',endDate:'2099-01-02',
   quantity:1,status:'pending',customerEmail:customer,customerName:'Synthetic renter',orderValue:100,securityDepositAmount});
  if(commissionBps!==undefined)d.db.prepare("UPDATE rental_bookings SET pricing_commission_bps=? WHERE booking_id=?").run(commissionBps,id);
  f.service.enrollNewBooking(id,supplier);
 }).immediate();d.updateRentalBookingStatus(id,'confirmed');return id;
}
function returned(id){d.createRentalAgreement({bookingId:id,termsVersion:'sct-test-v1',snapshot:{total:100}});
 d.acceptRentalAgreement(id,'customer',{actorEmail:customer,authMethod:'session'});
 assert.throws(()=>d.verifyAndConsumeRentalTransferCode(id,'pickup','123456'));
 d.acceptRentalAgreement(id,'supplier',{actorEmail:supplier,authMethod:'session'});
 const pin=d.issueRentalTransferCode(id,'pickup','customer');
 assert.equal(d.verifyAndConsumeRentalTransferCode(id,'pickup',pin.code).ok,true);
 d.markRentalReturned(id,'good');
 for(const [party,email] of [['customer',customer],['supplier',supplier]])d.db.prepare('INSERT OR IGNORE INTO commission_return_acceptance VALUES(?,?,?,?)').run(id,party,d.db.prepare('SELECT user_id FROM app_users WHERE email=?').get(email).user_id,new Date().toISOString());
 d.db.prepare("INSERT OR IGNORE INTO commission_series VALUES(?,0,'synthetic_test_only')").run(new Date().getUTCFullYear());}

test('commercial policy A (offline): new booking, platform payment, two agreements, handover, return, one 85 EUR transfer',async()=>{
 const f=await fixture(),id=await booking(f);
 await f.service.createPayment(id);await assert.rejects(f.service.transfer(id));assert.equal(f.calls.transfer,0);
 f.paid(id);await f.service.settle(id);assert.equal((await f.service.settle(id)).duplicate,true);
 returned(id);const attempts=await Promise.allSettled([f.service.transfer(id),f.service.transfer(id)]);
 assert.equal(attempts.filter(x=>x.status==='fulfilled').length,1);assert.equal(f.calls.transfer,1);
 assert.equal(f.transfers[0].amount,8500);assert.equal(d.getRentalBookingById(id).payoutStatus,'transferred');
 await assert.rejects(f.service.refund(id,10000));assert.equal(f.calls.refund,0);
});
test('commercial policy B (offline): independent new booking, full refund, duplicate refund and transfer blocked',async()=>{
 const f=await fixture(),id=await booking(f);await f.service.createPayment(id);f.paid(id);await f.service.settle(id);
 assert.equal((await f.service.refund(id,10000)).status,'refunded');
 await assert.rejects(f.service.refund(id,10000));await assert.rejects(f.service.settle(id));
 await assert.rejects(f.service.transfer(id));assert.equal(f.calls.refund,1);assert.equal(f.calls.transfer,0);
 const b=d.getRentalBookingById(id);assert.equal(b.status,'cancelled');assert.equal(b.paymentStatus,'refunded');assert.equal(b.refundAmount,100);
 assert.equal(b.platformFeeAmount,0);assert.equal(b.supplierAmount,0);
});
test('approved A model refuses supplier-paid configuration and absorbs higher fees',async()=>{
 await assert.rejects(fixture('supplier'),{code:'SCT_PLATFORM_COST_POLICY_REQUIRED'});
 const f=await fixture(),id=await booking(f);await f.service.createPayment(id);f.paid(id);await f.service.settle(id);returned(id);
 f.stripe.balanceTransactions.retrieve=async()=>({currency:'eur',amount:10000,fee:900,net:9100,status:'available'});
 assert.equal((await f.service.transfer(id)).amountCents,8500);
});
test('unknown payment result recovers provider object after restart without another create',async()=>{
 const f=await fixture(),id=await booking(f);f.fault.payment=true;await assert.rejects(f.service.createPayment(id));
 const restarted=await createCommercialSctRuntime({db:d.db,stripe:f.stripe,env});
 assert.equal((await restarted.recover(id,'payment')).paymentIntentId.startsWith('pi_'),true);assert.equal(f.calls.payment,1);
});
test('unknown transfer and refund results reconcile once; a crash never authorizes a second request',async()=>{
 for(const kind of ['transfer','refund']){
  const f=await fixture(),id=await booking(f);await f.service.createPayment(id);f.paid(id);await f.service.settle(id);
  if(kind==='transfer')returned(id);f.fault[kind]=true;
  await assert.rejects(kind==='transfer'?f.service.transfer(id):f.service.refund(id,10000));
  const restarted=await createCommercialSctRuntime({db:d.db,stripe:f.stripe,env});
  assert.equal((await restarted.recover(id,kind)).status,kind==='transfer'?'transferred':'refunded');
  assert.equal((await restarted.recover(id,kind)).status,'already_reconciled');assert.equal(f.calls[kind],1);
 }
});
test('hold arriving during provider verification prevents transfer, wrong proof cannot settle',async()=>{
 const f=await fixture(),id=await booking(f);await f.service.createPayment(id);f.paid(id);await f.service.settle(id);returned(id);
 f.stripe.balanceTransactions.retrieve=async()=>{f.service.setHold(id,'Synthetic dispute hold');return {currency:'eur',amount:10000,fee:175,net:9825,status:'available'};};
 await assert.rejects(f.service.transfer(id));assert.equal(f.calls.transfer,0);
 const g=await fixture(),other=await booking(g);await g.service.createPayment(other);g.paid(other);
 g.stripe.charges.retrieve=async()=>({livemode:false});await assert.rejects(g.service.settle(other));
 assert.notEqual(d.getRentalBookingById(other).paymentStatus,'paid');
});
test('commercial factory rejects disabled execution, TEST mode and wrong platform before financial work',async()=>{
 const f=await fixture();
 await assert.rejects(createCommercialSctRuntime({db:d.db,stripe:f.stripe,env:{...env,COMMERCIAL_SCT_RUNTIME_ENABLED:'false'}}),{code:'COMMERCIAL_EXECUTION_NOT_APPROVED'});
 await assert.rejects(createCommercialSctRuntime({db:d.db,stripe:f.stripe,env:{...env,STRIPE_MODE:'test'}}),{code:'COMMERCIAL_EXECUTION_NOT_APPROVED'});
 await assert.rejects(f.service.createPayment('RB-historical-never-enrolled'));
 assert.deepEqual(f.calls,{payment:0,refund:0,transfer:0});
});
test('checkout repeats reuse the one intent; unpaid cancellation prevents future payment',async()=>{
 const f=await fixture(),id=await booking(f);
 const first=await f.service.createPayment(id),again=await f.service.createPayment(id);
 assert.equal(first.paymentIntentId,again.paymentIntentId);assert.equal(f.calls.payment,1);
 assert.equal((await f.service.cancelUnpaid(id)).status,'cancelled');
 await assert.rejects(f.service.createPayment(id));await assert.rejects(f.service.settle(id));
 assert.equal(d.getRentalBookingById(id).status,'cancelled');assert.equal(f.calls.refund,0);
 const other=await booking(f);await f.service.cancelUnpaid(other);
 assert.equal(d.getRentalBookingById(other).status,'cancelled');assert.equal(f.calls.payment,1);
});
test('worker transfers only returned rentals and reconciles a pending refund without a new request',async()=>{
 const f=await fixture(),id=await booking(f);await f.service.createPayment(id);f.paid(id);await f.service.settle(id);
 await f.service.sweep();assert.equal(f.calls.transfer,0);returned(id);
 await f.service.sweep();await f.service.sweep();assert.equal(f.calls.transfer,1);
 const g=await fixture(),other=await booking(g);await g.service.createPayment(other);g.paid(other);await g.service.settle(other);
 const retrieve=g.stripe.refunds.retrieve;g.stripe.refunds.retrieve=async id=>({...await retrieve(id),status:'pending'});
 await assert.rejects(g.service.refund(other,10000));assert.equal(d.getRentalBookingById(other).paymentStatus,'refund_pending');
 g.stripe.refunds.retrieve=retrieve;await g.service.sweep();await g.service.sweep();
 assert.equal(d.getRentalBookingById(other).paymentStatus,'refunded');assert.equal(g.calls.refund,1);
});
test('missing or ambiguous provider evidence never permits another financial request',async()=>{
 const f=await fixture(),id=await booking(f);f.fault.payment=true;await assert.rejects(f.service.createPayment(id));
 f.stripe.paymentIntents.list=async()=>({data:[],has_more:false});
 await assert.rejects(f.service.recover(id,'payment'),{code:'SCT_MANUAL_RECONCILIATION_REQUIRED'});
 await assert.rejects(f.service.createPayment(id));assert.equal(f.calls.payment,1);
 const g=await fixture(),other=await booking(g);await g.service.createPayment(other);g.paid(other);await g.service.settle(other);
 returned(other);g.fault.transfer=true;await assert.rejects(g.service.transfer(other));
 const original=g.transfers[0];g.stripe.transfers.list=async()=>({data:[original,{...original,id:'tr_duplicateEvidence'}],has_more:false});
 await assert.rejects(g.service.recover(other,'transfer'),{code:'SCT_MANUAL_RECONCILIATION_REQUIRED'});
 await assert.rejects(g.service.transfer(other));assert.equal(g.calls.transfer,1);
});

test('blocked old commands do not starve later uncertain payments across worker sweeps',async()=>{
 const f=await fixture(),ids=[];
 for(let n=0;n<11;n++){const id=await booking(f);ids.push(id);f.fault.payment=true;await assert.rejects(f.service.createPayment(id));}
 const list=f.stripe.paymentIntents.list;
 f.stripe.paymentIntents.list=async args=>{const page=await list(args);return {...page,data:page.data.filter(p=>p.metadata.bookingId===ids[10])};};
 await f.service.sweep();await f.service.sweep();
 assert.equal(d.db.prepare("SELECT status FROM commercial_sct_commands WHERE booking_id=? AND kind='payment'").get(ids[10]).status,'done');
 assert.equal(f.calls.payment,11);
});

test('worker recovery results cannot leak a PaymentIntent client secret to operational logs',async()=>{
 const f=await fixture(),id=await booking(f);f.fault.payment=true;await assert.rejects(f.service.createPayment(id));
 const result=await f.service.sweep();assert.equal(JSON.stringify(result).includes('synthetic_secret'),false);
 assert.equal(JSON.stringify(result).includes('clientSecret'),false);assert.equal(f.calls.payment,1);
});

test('signed platform LIVE-shaped event settles once; TEST, connected-account and conflicting events fail closed',async()=>{
 const f=await fixture(),id=await booking(f);await f.service.createPayment(id);f.paid(id);
 const event={id:'evt_commercialProof',type:'payment_intent.succeeded',livemode:true,data:{object:f.pis[0]}};
 const payload=JSON.stringify(event),secret='whsec_synthetic_commercial_only';
 const header=f.stripe.webhooks.generateTestHeaderString({payload,secret});
 assert.throws(()=>f.stripe.webhooks.constructEvent(payload,header,'whsec_wrong'));
 const verified=f.stripe.webhooks.constructEvent(payload,header,secret);
 await assert.rejects(f.service.handleVerifiedEvent({...verified,id:'evt_wrongMode',livemode:false}));
 await assert.rejects(f.service.handleVerifiedEvent({...verified,id:'evt_wrongAccount',account:'acct_other'}));
 assert.equal((await f.service.handleVerifiedEvent(verified)).handled,true);
 assert.equal((await f.service.handleVerifiedEvent(verified)).duplicate,true);
 assert.equal(d.getRentalBookingById(id).paymentStatus,'paid');assert.equal(f.calls.payment,1);
 await assert.rejects(f.service.handleVerifiedEvent({...verified,type:'payment_intent.payment_failed'}),{code:'COMMERCIAL_EVENT_IDENTITY_CONFLICT'});
});
test('provider-confirmed platform dispute blocks 85 percent transfer, including after dispute closes',async()=>{
 const f=await fixture(),id=await booking(f);await f.service.createPayment(id);f.paid(id);await f.service.settle(id);returned(id);
 const dispute={id:'dp_syntheticCommercial',payment_intent:f.pis[0].id,charge:f.charges[0].id,currency:'eur',amount:10000,status:'won',livemode:true};
 f.stripe.disputes.retrieve=async()=>dispute;
 await f.service.handleVerifiedEvent({id:'evt_commercialDispute',type:'charge.dispute.closed',livemode:true,data:{object:dispute}});
 await assert.rejects(f.service.transfer(id),{code:'SCT_FINANCIAL_HOLD'});assert.equal(f.calls.transfer,0);
});
test('lost webhook is recovered by bounded payment polling, without a second payment request',async()=>{
 const f=await fixture(),id=await booking(f);await f.service.createPayment(id);f.paid(id);
 await f.service.sweep();assert.equal(d.getRentalBookingById(id).paymentStatus,'paid');assert.equal(f.calls.payment,1);
});
test('LIVE binding rejects TEST provider truth and a changed platform identity',async()=>{
 const f=await fixture(),id=await booking(f);await f.service.createPayment(id);f.paid(id);f.pis[0].livemode=false;
 await assert.rejects(f.service.settle(id));assert.notEqual(d.getRentalBookingById(id).paymentStatus,'paid');
 f.stripe.accounts.retrieve=async()=>({id:'acct_wrong',charges_enabled:true,payouts_enabled:true,details_submitted:true,capabilities:{card_payments:'active'},requirements:{currently_due:[],past_due:[]}});
 await assert.rejects(createCommercialSctRuntime({db:d.db,stripe:f.stripe,env}),{code:'COMMERCIAL_PLATFORM_NOT_READY'});
 assert.equal(f.calls.payment,1);
});
test('commercial recipient reassignment and enrollment outside a fresh transaction are refused',async()=>{
 const f=await fixture();await f.service.registerRecipient(supplier,account.id,'individual');
 f.stripe.v2.core.accounts.retrieve=async id=>({...account,id});
 await assert.rejects(f.service.registerRecipient(supplier,'acct_reassigned','individual'),{code:'COMMERCIAL_RECIPIENT_REBIND_REQUIRES_REVIEW'});
 assert.throws(()=>f.service.enrollNewBooking('RB-old',supplier),{code:'COMMERCIAL_NEW_BOOKING_TRANSACTION_REQUIRED'});
});

test('settlement and recovered full refund atomically enqueue one message per party without sending',async()=>{
 const f=await fixture(),id=await booking(f);await f.service.createPayment(id);f.paid(id);
 await f.service.settle(id);await f.service.settle(id);
 f.fault.refund=true;await assert.rejects(f.service.refund(id,10000));await f.service.recover(id,'refund');await f.service.recover(id,'refund');
 const rows=d.db.prepare("SELECT recipient,template_key,payload_json FROM email_outbox WHERE dedupe_key LIKE ?").all('booking:'+id+':%');
 assert.equal(rows.length,4);assert.equal(rows.filter(x=>x.template_key.startsWith('booking_paid')).length,2);
 assert.equal(rows.filter(x=>x.template_key.startsWith('booking_cancelled')).length,2);
 assert.ok(rows.every(x=>!x.payload_json.includes('before Stripe processing fees')));
});

test('bounded retry reuses original key and payload; expired window and changed payload cannot write',async()=>{
 const f=await fixture(),id=await booking(f);let firstKey,requests=0;const create=f.stripe.paymentIntents.create;
 f.stripe.paymentIntents.create=async(payload,options)=>{requests++;if(requests===1){firstKey=options.idempotencyKey;throw Error('synthetic connection failure before acceptance');}assert.equal(options.idempotencyKey,firstKey);return create(payload,options);};
 await assert.rejects(f.service.createPayment(id));await f.service.retryUncertain(id,'payment');
 assert.equal(f.calls.payment,1);assert.equal(requests,2);
 const g=await fixture(),other=await booking(g);g.fault.payment=true;await assert.rejects(g.service.createPayment(other));
 g.stripe.paymentIntents.list=async()=>({data:[],has_more:false});
 d.db.prepare("UPDATE commercial_sct_commands SET created_ms=? WHERE booking_id=? AND kind='payment'").run(Date.now()-24*3600000,other);
 await assert.rejects(g.service.retryUncertain(other,'payment'),{code:'COMMERCIAL_RETRY_WINDOW_EXPIRED'});assert.equal(g.calls.payment,1);
 d.db.prepare("UPDATE commercial_sct_commands SET payload_json='{}' WHERE booking_id=? AND kind='payment'").run(other);
 await assert.rejects(g.service.retryUncertain(other,'payment'),{code:'COMMERCIAL_COMMAND_PAYLOAD_CHANGED'});assert.equal(g.calls.payment,1);
});

test('commercial startup rejects even unpaid TEST enrollments without changing them',async()=>{
 const f=await fixture();d.db.exec('CREATE TABLE sct_test_enrollments(booking_id TEXT PRIMARY KEY)');
 try{d.db.prepare('INSERT INTO sct_test_enrollments VALUES(?)').run('RB-unpaidSyntheticTest');
 await assert.rejects(createCommercialSctRuntime({db:d.db,stripe:f.stripe,env}),{code:'COMMERCIAL_TEST_DATA_PRESENT'});
 assert.equal(d.db.prepare('SELECT count(*) n FROM sct_test_enrollments').get().n,1);
 }finally{d.db.exec('DROP TABLE sct_test_enrollments');}
});

test('account ID supplied by an administrator cannot replace authenticated recipient ownership binding',async()=>{
 const f=await fixture();d.db.prepare("UPDATE stripe_connections SET connect_api='v2_merchant_direct' WHERE user_email=?").run(supplier);
 await assert.rejects(f.service.registerRecipient(supplier,account.id,'individual'),{code:'COMMERCIAL_AUTHENTICATED_RECIPIENT_BINDING_REQUIRED'});
 assert.equal(f.calls.transfer,0);
});

test('new commercial transfer requires both return confirmations and one invoice; repeated confirmation cannot duplicate either',async()=>{
 const f=await fixture(),id=await booking(f);await f.service.createPayment(id);f.paid(id);await f.service.settle(id);returned(id);
 d.db.prepare("DELETE FROM commission_return_acceptance WHERE booking_id=? AND party='customer'").run(id);
 await assert.rejects(f.service.transfer(id),{code:'COMMISSION_BOTH_RETURN_ACCEPTANCES_REQUIRED'});assert.equal(f.calls.transfer,0);assert.equal(d.db.prepare('SELECT count(*) n FROM commission_documents WHERE booking_id=?').get(id).n,0);
 const u=d.db.prepare('SELECT user_id FROM app_users WHERE email=?').get(customer);f.service.commission.accept(id,{userId:u.user_id,email:customer});
 await f.service.transfer(id);f.service.commission.accept(id,{userId:u.user_id,email:customer});await assert.rejects(f.service.transfer(id));
 assert.equal(f.calls.transfer,1);assert.equal(d.db.prepare("SELECT count(*) n FROM commission_documents WHERE booking_id=? AND kind='invoice'").get(id).n,1);
});

test('commercial booking route checks listing declaration before inventory or payment enrollment',()=>{
 const server=fs.readFileSync(new URL('./server.js',import.meta.url),'utf8');
 const route=server.split("app.post('/api/rentals/bookings',")[1].split("const agreement=createRentalAgreement(")[0];
 const transaction=route.indexOf('const result = db.transaction(');
 const gate=route.indexOf("if((commercialRuntime||(process.env.NODE_ENV==='test'&&process.env.RENTINORBIT_TEST_REQUIRE_LISTING_RISK==='true'))&&(!revision||!currentDeclarations.length))");
 const inventory=route.indexOf('const created=createRentalBookingAtomic(');
 const enrollment=route.indexOf('sctRuntime.enrollNewBooking(');
 const archive=route.indexOf("INSERT INTO booking_listing_revision_evidence_v1");
 const commit=route.indexOf('}).immediate()');
 assert.ok(transaction>=0&&transaction<gate&&gate<inventory&&inventory<enrollment&&enrollment<archive&&archive<commit);
 assert.match(route.slice(gate,inventory),/LISTING_RISK_RECONFIRMATION_REQUIRED/);
});

const rehearsal={COMMERCIAL_CANCELLATION_REHEARSAL:'true'};
async function paidCancellation(){
 const f=await fixture('platform',rehearsal),id=await booking(f);
 d.db.prepare("INSERT OR IGNORE INTO commission_series VALUES(?,0,'synthetic_test_only')").run(new Date().getUTCFullYear());
 await f.service.createPayment(id);f.paid(id);await f.service.settle(id);
 return {f,id};
}
for(const [refund,share,fee] of [[10000,0,0],[7500,2125,375],[5000,4250,750],[0,8500,1500]]){
 test('cancellation rehearsal allocates '+refund+' refundable cents once',async()=>{
  const {f,id}=await paidCancellation();
  await f.service.refund(id,refund);
  await assert.rejects(f.service.refund(id,refund===0?5000:0));
  assert.equal(f.calls.refund,refund?1:0);
  if(share){
   assert.equal((await f.service.transfer(id)).amountCents,share);
   await assert.rejects(f.service.transfer(id));
  }else await assert.rejects(f.service.transfer(id));
  assert.equal(f.calls.transfer,share?1:0);
  assert.equal(d.db.prepare("SELECT amount_cents FROM commission_documents WHERE booking_id=? AND kind='invoice'").get(id)?.amount_cents??0,fee);
 });
}
test('cancellation rehearsal recovers persisted commands before and after provider commits',async()=>{
 for(const before of [true,false]){
  const {f,id}=await paidCancellation();
  const restart=()=>createCommercialSctRuntime({db:d.db,stripe:f.stripe,env:{...env,...rehearsal}});
  f.fault[before?'beforeRefund':'refund']=true;
  await assert.rejects(f.service.refund(id,5000));
  f.fault[before?'beforeRefund':'refund']=false;
  const service=await restart();
  if(before)await service.retryUncertain(id,'refund');else await service.recover(id,'refund');
  f.fault[before?'beforeTransfer':'transfer']=true;
  await assert.rejects(service.transfer(id));
  f.fault[before?'beforeTransfer':'transfer']=false;
  const recovered=await restart();
  if(before)await recovered.retryUncertain(id,'transfer');else await recovered.recover(id,'transfer');
  assert.equal(f.refunds.length,1);
  assert.equal(f.transfers.length,1);
  assert.equal(d.db.prepare("SELECT count(*) n FROM commission_documents WHERE booking_id=?").get(id).n,1);
 }
});
test('cancellation rehearsal refuses a held settlement or insufficient retained balance',async()=>{
 const {f,id}=await paidCancellation();
 await f.service.refund(id,7500);
 f.stripe.balanceTransactions.retrieve=async()=>({currency:'eur',amount:10000,fee:1000,net:9000,status:'available'});
 await assert.rejects(f.service.transfer(id),{code:'SCT_INSUFFICIENT_RETAINED_BALANCE'});
 f.service.setHold(id,'Synthetic dispute');
 await assert.rejects(f.service.transfer(id),{code:'SCT_FINANCIAL_HOLD'});
 assert.equal(f.calls.transfer,0);
});
test('cancellation rehearsal settles a partial refund webhook once and holds an external refund',async()=>{
 const {f,id}=await paidCancellation();
 f.fault.refund=true;
 await assert.rejects(f.service.refund(id,7500));
 const event={id:'evt_partialRehearsal',type:'refund.updated',livemode:true,data:{object:f.refunds[0]}};
 assert.equal((await f.service.handleVerifiedEvent(event)).handled,true);
 assert.equal((await f.service.handleVerifiedEvent(event)).duplicate,true);
 await assert.rejects(f.service.handleVerifiedEvent({...event,id:'evt_externalRehearsal',data:{object:{...f.refunds[0],id:'re_externalRehearsal'}}}),{code:'COMMERCIAL_EXTERNAL_REFUND_REQUIRES_REVIEW'});
 await assert.rejects(f.service.transfer(id),{code:'SCT_FINANCIAL_HOLD'});
 assert.equal(f.calls.refund,1);
 assert.equal(f.calls.transfer,0);
});

for(const bps of [0,500,1000,1500,2000])test(`saved ${bps} bps controls settlement, invoice, credit and full refund`,async()=>{
 const f=await fixture(),id=await booking(f,bps);
 const payment=await f.service.createPayment(id);assert.equal(payment.platformFee,bps/100);
 f.paid(id);await f.service.settle(id);returned(id);
 await f.service.transfer(id);assert.equal(f.transfers[0].amount,10000-bps);
 const doc=d.db.prepare("SELECT * FROM commission_documents WHERE booking_id=? AND kind='invoice'").get(id);
 if(bps===0)assert.equal(doc,undefined);
 else {
  assert.equal(doc.amount_cents,bps);
  const credit=f.service.commission.creditForRemainingGross(doc.document_id,5050,'credit-rate-'+id);
  assert.equal(credit.amount_cents,bps-Math.round(5050*bps/10000));
  assert.equal(f.service.commission.creditForRemainingGross(doc.document_id,5050,'credit-rate-'+id).number,credit.number);
 }
 const refunded=await booking(f,bps);await f.service.createPayment(refunded);f.paid(refunded);await f.service.settle(refunded);
 await f.service.refund(refunded,10000);
 assert.equal(f.refunds.at(-1).amount,10000);assert.equal(f.transfers.length,1);
 assert.equal(d.db.prepare("SELECT count(*) n FROM commission_documents WHERE booking_id=?").get(refunded).n,0);
});

test('LIVE deposit gate rejects deposits by default and binds provider mode before rent',async()=>{
 const off=await fixture('platform',{COMMERCIAL_SCT_DEPOSIT_TEST:'true'});
 await assert.rejects(booking(off,undefined,5),{code:'SCT_NEW_UNPAID_NO_DEPOSIT_BOOKING_REQUIRED'});
 const on=await fixture('platform',{COMMERCIAL_SCT_LIVE_DEPOSIT_APPROVED:'true'});
 const id=await booking(on,undefined,5);
 const staged=await on.service.createPayment(id);
 assert.equal(staged.paymentStage,'deposit');
 assert.equal(staged.depositStatus,'authorization_pending');
 assert.equal(on.calls.payment,1);
 assert.equal(on.pis[0].capture_method,'manual');
 assert.equal(on.pis[0].amount,500);
 on.pis[0].livemode=false;
 await assert.rejects(on.service.authorizeDeposit(id),{code:'SCT_DEPOSIT_PROVIDER_BINDING_MISMATCH'});
 assert.equal(on.calls.payment,1);
 on.stripe.balance.retrieve=async()=>({livemode:false});
 await assert.rejects(createCommercialSctRuntime({db:d.db,stripe:on.stripe,
  env:{...env,COMMERCIAL_SCT_LIVE_DEPOSIT_APPROVED:'true'}}),{code:'COMMERCIAL_LIVE_DEPOSIT_MODE_MISMATCH'});
});

test('LIVE commission for returned deposit booking requires provider-confirmed release',async()=>{
 const f=await fixture('platform',{COMMERCIAL_SCT_LIVE_DEPOSIT_APPROVED:'true'});
 const id=await booking(f,undefined,5);
 d.setBookingPaymentDetails({bookingId:id,paymentIntentId:'pi_syntheticRent',paymentStatus:'paid',paymentProvider:'stripe'});
 returned(id);
 const saveDeposit=d.db.prepare("UPDATE rental_bookings SET security_deposit_payment_intent_id='pi_syntheticDeposit',security_deposit_status=?,security_deposit_provider_status=? WHERE booking_id=?");
 saveDeposit.run('released','requires_capture',id);
 assert.throws(()=>f.service.commission.invoice(id),{code:'COMMISSION_COMPLETION_NOT_READY'});
 saveDeposit.run('released','canceled',id);
 const acceptedAt='2026-01-03T22:30:00.000Z';
 const saveAcceptance=d.db.prepare('UPDATE commission_return_acceptance SET accepted_at=? WHERE booking_id=? AND party=?');
 saveAcceptance.run('2026-01-03T21:59:00.000Z',id,'customer');
 saveAcceptance.run(acceptedAt,id,'supplier');
 const document=f.service.commission.invoice(id);
 assert.equal(JSON.parse(document.snapshot).serviceCompletedAt,acceptedAt);
 assert.ok(Date.parse(document.issued_at)>Date.parse(acceptedAt));
 assert.equal(document.amount_cents,1500);
 assert.equal(f.service.commission.invoice(id).number,document.number);
});

test('verified damage compensation permits the separate rental transfer and commission only once',async()=>{
 const f=await fixture('platform',{COMMERCIAL_SCT_LIVE_DEPOSIT_APPROVED:'true'});
 const id=await booking(f,undefined,100);
 f.pis.push({id:'pi_damageProof',livemode:true,currency:'eur',status:'succeeded',capture_method:'manual',
  amount:10000,amount_received:3000,amount_capturable:0,latest_charge:'ch_damageProof',
  metadata:{purpose:'sct_security_deposit',bookingId:id,platformAccount:'acct_commercialPlatform'}});
 f.charges.push({id:'ch_damageProof',livemode:true,payment_intent:'pi_damageProof',currency:'eur',amount_captured:3000,
  amount_refunded:0,captured:true,paid:true,disputed:false,
  balance_transaction:{currency:'eur',amount:3000,fee:90,net:2910,status:'available'}});
 const damageTransfer={id:'tr_damageProof',livemode:true,currency:'eur',amount:3000,amount_reversed:0,reversed:false,
  source_transaction:'ch_damageProof',destination:account.id,transfer_group:'damage:'+id,
  metadata:{purpose:'sct_damage_compensation',bookingId:id,platformAccount:'acct_commercialPlatform',depositPaymentIntentId:'pi_damageProof'}};
 await f.service.createPayment(id).catch(e=>{assert.equal(e.code,'SCT_DEPOSIT_PROVIDER_BINDING_MISMATCH');});
 // Bind the synthetic rental intent through the normal checkout after supplying valid authorization.
 const auth=f.pis.find(p=>p.metadata?.purpose==='sct_security_deposit'&&p.id!=='pi_damageProof');
 Object.assign(auth,{status:'requires_capture',amount_capturable:10000,amount_received:0,
  latest_charge:{payment_method_details:{card:{capture_before:Date.parse('2100-01-01')/1000}}}});
 await f.service.createPayment(id);
 const rental=f.pis.find(p=>p.metadata?.bookingId===id&&p.metadata?.purpose!=='sct_security_deposit');
 assert.ok(rental);
 Object.assign(rental,{status:'succeeded',amount_received:rental.amount,latest_charge:'ch_damageRental'});
 f.charges.push({id:'ch_damageRental',livemode:true,payment_intent:rental.id,status:'succeeded',paid:true,captured:true,
  amount:10000,amount_captured:10000,amount_refunded:0,refunded:false,disputed:false,currency:'eur',balance_transaction:'txn_runtime'});
 await f.service.settle(id);
 returned(id);
 const timestamp=new Date().toISOString();
 d.db.prepare("UPDATE rental_bookings SET return_condition='damaged',security_deposit_payment_intent_id='pi_damageProof',security_deposit_status='captured',security_deposit_provider_status='succeeded',security_deposit_resolved_at=? WHERE booking_id=?").run(timestamp,id);
 d.db.prepare("INSERT INTO commercial_sct_deposit_claims VALUES(?,?,?,?,?,'done')").run(id,'pi_damageProof',3000,'Documented synthetic damage',Date.now());
 await assert.rejects(f.service.transfer(id),{code:'SCT_RETURN_NOT_RELEASABLE'});
 f.transfers.push(damageTransfer);
 d.db.prepare('INSERT INTO commercial_sct_damage_transfers VALUES(?,?,?,?,?,?,?)').run(id,'ch_damageProof',account.id,3000,90,damageTransfer.id,Date.now());
 const dispute=d.createRentalDispute({bookingId:id,reason:'Synthetic damage review'});
 await assert.rejects(f.service.transfer(id),{code:'SCT_FINANCIAL_HOLD'});
 const resolved=d.resolveRentalDispute(dispute.disputeId,'Synthetic damage decision upheld');
 assert.equal(resolved.status,'resolved');
 damageTransfer.amount_reversed=100;
 await assert.rejects(f.service.transfer(id),{code:'SCT_DAMAGE_TRANSFER_MISMATCH'});
 damageTransfer.amount_reversed=0;
 await f.service.transfer(id);
 assert.equal(f.calls.transfer,1);
 assert.equal(f.transfers.at(-1).amount,8500);
 const invoice=d.db.prepare("SELECT amount_cents,snapshot FROM commission_documents WHERE booking_id=? AND kind='invoice'").get(id);
 assert.equal(invoice.amount_cents,1500);
 assert.equal(JSON.parse(invoice.snapshot).serviceCompletedAt,resolved.resolvedAt);
 await assert.rejects(f.service.transfer(id));
 assert.equal(f.calls.transfer,1);
});

test('expired, canceled and unknown deposit authorizations cannot create a capture command',async()=>{
 const f=await fixture('platform',{COMMERCIAL_SCT_LIVE_DEPOSIT_APPROVED:'true'});
 const id=await booking(f,undefined,100);
 const intent={id:'pi_expiredClaim',livemode:true,currency:'eur',amount:10000,
  capture_method:'manual',amount_received:0,amount_capturable:10000,status:'requires_capture',
  latest_charge:{payment_method_details:{card:{capture_before:Math.floor(Date.now()/1000)-1}}},
  metadata:{purpose:'sct_security_deposit',bookingId:id,platformAccount:'acct_commercialPlatform'}};
 f.pis.push(intent);
 d.db.prepare("UPDATE rental_bookings SET status='returned',return_condition='damaged',payment_status='paid',security_deposit_payment_intent_id=?,security_deposit_status='claim_pending' WHERE booking_id=?").run(intent.id,id);
 let captures=0;
 f.stripe.paymentIntents.capture=async()=>{captures++;};
 const capture=()=>f.service.captureDeposit(id,3000,'Documented synthetic late return');
 await assert.rejects(capture(),{code:'SCT_DEPOSIT_AUTHORIZATION_ENDED'});
 delete intent.latest_charge;
 await assert.rejects(capture(),{code:'SCT_DEPOSIT_AUTHORIZATION_WINDOW_UNVERIFIED'});
 Object.assign(intent,{status:'canceled',amount_capturable:0});
 await assert.rejects(capture(),{code:'SCT_DEPOSIT_AUTHORIZATION_ENDED'});
 assert.equal(captures,0);
 assert.equal(d.db.prepare('SELECT COUNT(*) AS count FROM commercial_sct_deposit_claims WHERE booking_id=?').get(id).count,0);
});

test('provider dispute evidence keeps the original financial hold across duplicate and terminal events',async()=>{
 const f=await fixture(),id=await booking(f);
 await f.service.createPayment(id);f.paid(id);await f.service.settle(id);
 f.service.setHold(id,'Existing reconciliation required');
 const dispute={id:'dp_distinctSynthetic',payment_intent:f.pis[0].id,charge:f.charges[0].id,currency:'eur',amount:10000,status:'under_review',livemode:true};
 f.stripe.disputes.retrieve=async()=>dispute;
 const opened={id:'evt_openDistinct',type:'charge.dispute.created',livemode:true,data:{object:dispute}};
 await f.service.handleVerifiedEvent(opened);
 dispute.status='won';
 dispute.balance_transactions=[
  {id:'txn_Withdrawn',currency:'eur',amount:-10000,fee:1500,net:-11500,status:'available'},
  {id:'txn_Reinstated',currency:'eur',amount:10000,fee:0,net:10000,status:'available'}
 ];
 const closed={...opened,id:'evt_closeDistinct',type:'charge.dispute.closed'};
 await f.service.handleVerifiedEvent(closed);
 await f.service.handleVerifiedEvent(closed);
 assert.equal(d.db.prepare('SELECT hold_reason FROM commercial_sct_enrollments WHERE booking_id=?').get(id).hold_reason,'Existing reconciliation required');
 assert.deepEqual(d.db.prepare('SELECT provider_status AS status FROM commercial_sct_dispute_evidence WHERE booking_id=? ORDER BY rowid').all(id),[{status:'under_review'},{status:'won'}]);
 const balance=d.db.prepare('SELECT outcome,entries_json FROM commercial_sct_dispute_balance_evidence WHERE event_id=?').get(closed.id);
 assert.equal(balance.outcome,'won');
 assert.deepEqual(JSON.parse(balance.entries_json).map(entry=>entry.net),[-11500,10000]);
 dispute.status='lost';
 dispute.balance_transactions.pop();
 await f.service.handleVerifiedEvent({...closed,id:'evt_lossDistinct'});
 const loss=d.db.prepare('SELECT outcome,entries_json FROM commercial_sct_dispute_balance_evidence WHERE event_id=?').get('evt_lossDistinct');
 assert.equal(loss.outcome,'lost');
 assert.equal(JSON.parse(loss.entries_json)[0].net,-11500);
 assert.equal(f.calls.transfer,0);
});

test('explicitly approved LIVE-shaped partial cancellation reconciles refund and allocates remaining commission once offline',async()=>{
 const f=await fixture('platform',{COMMERCIAL_SCT_LIVE_PARTIAL_CANCELLATION_APPROVED:'true',COMMISSION_ACCOUNTING_REVIEWED:'true'});
 const id=await booking(f);
 d.db.prepare("INSERT OR IGNORE INTO commission_series VALUES(?,0,'synthetic_test_only')").run(new Date().getUTCFullYear());
 await f.service.createPayment(id);f.paid(id);await f.service.settle(id);
 await f.service.refund(id,5000);
 assert.equal(d.db.prepare('SELECT payment_status FROM rental_bookings WHERE booking_id=?').get(id).payment_status,'partially_refunded');
 await f.service.sweep();
 await f.service.sweep();
 assert.equal(f.calls.refund,1);
 assert.equal(f.calls.transfer,1);
 assert.equal(f.transfers[0].amount,4250);
 assert.deepEqual(d.db.prepare("SELECT amount_cents FROM commission_documents WHERE booking_id=? AND kind='invoice'").all(id),[{amount_cents:750}]);
});

test('LIVE-shaped partial cancellation requires approval and an accounting series before a provider refund',async()=>{
 for(const approved of [false,true]){
  const f=await fixture('platform',approved?{COMMERCIAL_SCT_LIVE_PARTIAL_CANCELLATION_APPROVED:'true',COMMISSION_ACCOUNTING_REVIEWED:'true'}:{});
  const id=await booking(f);
  await f.service.createPayment(id);f.paid(id);await f.service.settle(id);
  d.db.prepare('DELETE FROM commission_series WHERE year=?').run(new Date().getUTCFullYear());
  await assert.rejects(f.service.refund(id,5000),{code:approved?'SCT_CANCELLATION_ACCOUNTING_NOT_READY':'SCT_FULL_REFUND_ONLY'});
  assert.equal(f.calls.refund,0);
 }
});

test('partial cancellation with deposit waits for provider-confirmed deposit release',async()=>{
 const options={COMMERCIAL_SCT_LIVE_PARTIAL_CANCELLATION_APPROVED:'true',COMMISSION_ACCOUNTING_REVIEWED:'true',COMMERCIAL_SCT_LIVE_DEPOSIT_APPROVED:'true'};
 const f=await fixture('platform',options),id=await booking(f,undefined,100);
 d.db.prepare("INSERT OR IGNORE INTO commission_series VALUES(?,0,'synthetic_test_only')").run(new Date().getUTCFullYear());
 await f.service.createPayment(id);
 const deposit=f.pis[0];
 Object.assign(deposit,{status:'requires_capture',amount_capturable:10000,amount_received:0,
  latest_charge:{payment_method_details:{card:{capture_before:Date.parse('2100-01-01')/1000}}}});
 await f.service.createPayment(id);
 const rental=f.pis.at(-1),chargeId='ch_partialDeposit';
 Object.assign(rental,{status:'succeeded',amount_received:rental.amount,latest_charge:chargeId});
 f.charges.push({id:chargeId,livemode:true,payment_intent:rental.id,status:'succeeded',paid:true,captured:true,
  amount:10000,amount_captured:10000,amount_refunded:0,refunded:false,disputed:false,currency:'eur',balance_transaction:'txn_runtime'});
 await f.service.settle(id);
 deposit.amount_received=100;
 await assert.rejects(f.service.refund(id,5000),{code:'SCT_CANCELLATION_DEPOSIT_NOT_READY'});
 assert.equal(f.calls.refund,0);
 deposit.amount_received=0;
 await f.service.refund(id,5000);
 await assert.rejects(f.service.transfer(id),{code:'SCT_CANCELLATION_NOT_READY'});
 let releaseCalls=0;
 f.stripe.paymentIntents.cancel=async intentId=>{
  assert.equal(intentId,deposit.id);
  releaseCalls++;
  Object.assign(deposit,{status:'canceled',amount_capturable:0});
  return deposit;
 };
 await f.service.sweep();
 await f.service.sweep();
 assert.equal(releaseCalls,1);
 assert.equal(f.calls.refund,1);
 assert.equal(f.calls.transfer,1);
 assert.equal(f.transfers[0].amount,4250);
 assert.equal(d.db.prepare("SELECT amount_cents FROM commission_documents WHERE booking_id=? AND kind='invoice'").get(id).amount_cents,750);
});

test('accounting reconciliation credits only provider-proven post-invoice refunds and is idempotent',async()=>{
 const f=await fixture(),id=await booking(f);
 await f.service.createPayment(id);f.paid(id);await f.service.settle(id);returned(id);
 await f.service.transfer(id);
 const charge=f.charges[0], intent=f.pis[0];
 const refund={id:'re_creditVerified',livemode:true,currency:'eur',charge:charge.id,payment_intent:intent.id,amount:2500,status:'pending'};
 f.refunds.push(refund);
 await assert.rejects(f.service.reconcileRefundCredit(id),{code:'SCT_CREDIT_REFUND_PROOF_REQUIRED'});
 refund.status='succeeded';
 await assert.rejects(f.service.reconcileRefundCredit(id),{code:'SCT_CREDIT_REFUND_PROOF_REQUIRED'});
 charge.amount_refunded=2500;
 const first=await f.service.reconcileRefundCredit(id);
 assert.equal(first.amountCents,375);
 assert.deepEqual(await f.service.reconcileRefundCredit(id),first);
 assert.equal(d.db.prepare("SELECT COUNT(*) n FROM commission_documents WHERE kind='credit' AND booking_id=?").get(id).n,1);
 assert.equal(f.calls.refund,0);
 assert.equal(f.calls.transfer,1);
});

for(const outcome of ['won','lost']){
 test('admin settles a '+outcome+' full dispute with verified balance and payout',async()=>{
  const f=await fixture(),id=await booking(f);
  await f.service.createPayment(id);f.paid(id);await f.service.settle(id);returned(id);
  await f.service.transfer(id);
  const charge=f.charges[0],intent=f.pis[0], transfer=f.transfers[0];
  const dispute={id:'du_terminalFixture',payment_intent:intent.id,charge:charge.id,currency:'eur',
   amount:10000,status:outcome,livemode:true,
   balance_transactions:[{id:'txn_Withdrawal',currency:'eur',amount:-10000,fee:1500,net:-11500,status:'available'}]};
  if(outcome==='won')dispute.balance_transactions.push({id:'txn_Restored',currency:'eur',amount:10000,fee:0,net:10000,status:'available'});
  f.stripe.disputes.retrieve=async()=>dispute;
  f.stripe.disputes.list=async()=>({data:[dispute],has_more:false});
  await f.service.handleVerifiedEvent({id:'evt_adjustment'+outcome,type:'charge.dispute.closed',livemode:true,data:{object:dispute}});
  transfer.amount_reversed=0;
  const review={actorId:'synthetic-admin',note:'Verified provider ledger entries'};
  if(outcome==='lost'){
   await assert.rejects(f.service.settleDispute(id,review),{code:'SCT_DISPUTE_TRANSFER_PROOF_REQUIRED'});
   assert.ok(d.db.prepare('SELECT hold_reason FROM commercial_sct_enrollments WHERE booking_id=?').get(id).hold_reason);
   Object.assign(transfer,{reversed:true,amount_reversed:8500});
  }
  const settlement=await f.service.settleDispute(id,review);
  assert.equal(settlement.outcome,outcome);
  assert.equal(settlement.actor_id,review.actorId);
  assert.deepEqual(await f.service.settleDispute(id,review),settlement);
  assert.equal(d.db.prepare('SELECT hold_reason FROM commercial_sct_enrollments WHERE booking_id=?').get(id).hold_reason,null);
  assert.equal(d.db.prepare("SELECT COALESCE(SUM(amount_cents),0) n FROM commission_documents WHERE booking_id=? AND kind='credit'").get(id).n,outcome==='lost'?1500:0);
  assert.equal(f.calls.transfer,1);
  assert.equal(f.calls.refund,0);
 });
}

test('verified won dispute permits the first payout through the normal transfer path',async()=>{
 const f=await fixture(),id=await booking(f);
 await f.service.createPayment(id);f.paid(id);await f.service.settle(id);returned(id);
 const charge=f.charges[0],intent=f.pis[0];
 const dispute={id:'du_beforePayout',payment_intent:intent.id,charge:charge.id,currency:'eur',
  amount:10000,status:'won',livemode:true,balance_transactions:[
   {id:'txn_Withdraw',currency:'eur',amount:-10000,fee:0,net:-10000,status:'available'},
   {id:'txn_Return',currency:'eur',amount:10000,fee:0,net:10000,status:'available'}]};
 f.stripe.disputes.retrieve=async()=>dispute;
 f.stripe.disputes.list=async()=>({data:[dispute],has_more:false});
 charge.disputed=true;
 await f.service.handleVerifiedEvent({id:'evt_beforePayout',type:'charge.dispute.closed',livemode:true,data:{object:dispute}});
 await f.service.settleDispute(id,{actorId:'synthetic-admin',note:'Verified reinstated principal'});
 await f.service.transfer(id);
 assert.equal(f.calls.transfer,1);
});

test('loss before payout stays closed to payment commands and cannot settle a later dispute using the first record',async()=>{
 const f=await fixture(),id=await booking(f);
 await f.service.createPayment(id);f.paid(id);await f.service.settle(id);returned(id);
 const charge=f.charges[0],intent=f.pis[0];
 const loss={id:'du_firstLoss',payment_intent:intent.id,charge:charge.id,currency:'eur',amount:10000,
  status:'lost',livemode:true,balance_transactions:[
   {id:'txn_OriginalDebit',currency:'eur',amount:-10000,fee:1500,net:-11500,status:'available'}]};
 const next={...loss,id:'du_secondCase',status:'under_review'};
 const cases=[loss];
 f.stripe.disputes.list=async()=>({data:cases,has_more:false});
 f.stripe.disputes.retrieve=async id=>cases.find(dispute=>dispute.id===id);
 const notice=(id,object)=>({id,type:'charge.dispute.closed',livemode:true,data:{object}});
 const review={actorId:'synthetic-admin',note:'Verified loss before supplier payout'};
 await f.service.handleVerifiedEvent(notice('evt_firstLoss',loss));
 const settled=await f.service.settleDispute(id,review);
 assert.equal(settled.outcome,'lost');
 assert.equal(settled.transfer_id,null);
 assert.equal(settled.credit_number,null);
 await assert.rejects(f.service.transfer(id),{code:'SCT_FINANCIAL_HOLD'});
 cases.push(next);
 await assert.rejects(f.service.settleDispute(id,review),{code:'SCT_DISPUTE_COMPLEX_REVIEW_REQUIRED'});
 await f.service.handleVerifiedEvent(notice('evt_secondCase',next));
 await assert.rejects(f.service.settleDispute(id,review),{code:'SCT_DISPUTE_COMPLEX_REVIEW_REQUIRED'});
 assert.match(d.db.prepare('SELECT hold_reason FROM commercial_sct_enrollments WHERE booking_id=?').get(id).hold_reason,/du_secondCase/);
 assert.equal(f.calls.transfer,0);
 assert.equal(f.calls.refund,0);
});

test('admin reconciles a canceled late-return authorization without Stripe writes and restores the ordinary payout path',async()=>{
 const f=await fixture('platform',{COMMERCIAL_SCT_LIVE_DEPOSIT_APPROVED:'true'}),id=await booking(f,undefined,100);
 await f.service.createPayment(id);
 const deposit=f.pis[0];
 Object.assign(deposit,{status:'requires_capture',amount_capturable:10000,amount_received:0,
  latest_charge:{payment_method_details:{card:{capture_before:Date.parse('2100-01-01')/1000}}}});
 await f.service.createPayment(id);
 const rental=f.pis.at(-1),chargeId='ch_lateRelease';
 Object.assign(rental,{status:'succeeded',amount_received:rental.amount,latest_charge:chargeId});
 f.charges.push({id:chargeId,livemode:true,payment_intent:rental.id,status:'succeeded',paid:true,captured:true,
  amount:10000,amount_captured:10000,amount_refunded:0,refunded:false,disputed:false,currency:'eur',balance_transaction:'txn_runtime'});
 await f.service.settle(id);
 f.stripe.paymentIntents.cancel=async()=>assert.fail('provider cancel must not be called');
 const review={reconcileOnly:true,reconcileCanceledDeposit:true,actorId:'synthetic-admin',note:'Verified Stripe authorization expired'};
 await assert.rejects(f.service.releaseDeposit(id,{...review,note:''}),{code:'SCT_DEPOSIT_REVIEW_REQUIRED'});
 await assert.rejects(f.service.releaseDeposit(id,review),{code:'SCT_DEPOSIT_RELEASE_NOT_READY'});
 Object.assign(deposit,{status:'canceled',amount_capturable:0});
 await f.service.handleVerifiedEvent({id:'evt_lateCanceled',type:'payment_intent.canceled',livemode:true,data:{object:deposit}});
 assert.match(d.db.prepare('SELECT hold_reason FROM commercial_sct_enrollments WHERE booking_id=?').get(id).hold_reason,/Deposit canceled/);
 returned(id);
 await f.service.releaseDeposit(id,review);
 await f.service.releaseDeposit(id,{...review,actorId:'another-reviewer',note:'Repeated verification'});
 assert.deepEqual(d.db.prepare(`SELECT actor_id,review_note,intent_id FROM commercial_sct_deposit_release_reviews
   WHERE booking_id=?`).all(id),[{actor_id:review.actorId,review_note:review.note,intent_id:deposit.id}]);
 assert.equal(d.getRentalBookingById(id).securityDepositStatus,'released');
 await f.service.transfer(id);
 assert.equal(f.calls.transfer,1);
});

test('two post-invoice refunds credit only the incremental difference and a later dispute blocks further reconciliation',async()=>{
 const f=await fixture(),id=await booking(f);
 await f.service.createPayment(id);f.paid(id);await f.service.settle(id);returned(id);
 await f.service.transfer(id);
 const charge=f.charges[0],intent=f.pis[0];
 function providerRefund(suffix,amount){
  f.refunds.push({id:'re_cumulative'+suffix,livemode:true,currency:'eur',charge:charge.id,payment_intent:intent.id,amount,status:'succeeded'});
  charge.amount_refunded+=amount;
 }
 providerRefund('First',2500);
 assert.equal((await f.service.reconcileRefundCredit(id)).amountCents,375);
 providerRefund('Second',1000);
 assert.equal((await f.service.reconcileRefundCredit(id)).amountCents,150);
 assert.equal((await f.service.reconcileRefundCredit(id)).amountCents,150);
 f.stripe.disputes.list=async()=>({data:[{id:'du_afterCredit'}],has_more:false});
 await assert.rejects(f.service.reconcileRefundCredit(id),{code:'SCT_CREDIT_REFUND_PROOF_REQUIRED'});
 assert.deepEqual(d.db.prepare("SELECT COUNT(*) AS count,SUM(amount_cents) AS total FROM commission_documents WHERE booking_id=? AND kind='credit'").get(id),{count:2,total:525});
 assert.equal(f.calls.refund,0);
 assert.equal(f.calls.transfer,1);
});

test('unreturned rental and a deposit tied to a destination cannot enter automatic release',async()=>{
 const f=await fixture('platform',{COMMERCIAL_SCT_LIVE_DEPOSIT_APPROVED:'true'}),id=await booking(f,undefined,100);
 const deposit={id:'pi_releaseWrongBinding',livemode:true,amount:10000,amount_received:0,amount_capturable:10000,
  currency:'eur',capture_method:'manual',status:'requires_capture',transfer_data:{destination:account.id},
  metadata:{purpose:'sct_security_deposit',bookingId:id,platformAccount:'acct_commercialPlatform'}};
 f.pis.push(deposit);
 d.db.prepare("UPDATE rental_bookings SET status='active',security_deposit_payment_intent_id=?,security_deposit_status='authorized' WHERE booking_id=?").run(deposit.id,id);
 f.stripe.paymentIntents.cancel=async()=>assert.fail('provider cancel must not be called');
 await assert.rejects(f.service.releaseDeposit(id),{code:'SCT_DEPOSIT_RELEASE_NOT_READY'});
 d.db.prepare("UPDATE rental_bookings SET status='cancelled' WHERE booking_id=?").run(id);
 await assert.rejects(f.service.releaseDeposit(id),{code:'SCT_DEPOSIT_PROVIDER_BINDING_MISMATCH'});
 assert.equal(d.getRentalBookingById(id).securityDepositStatus,'authorized');
});
