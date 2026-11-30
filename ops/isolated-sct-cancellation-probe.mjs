import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import {createIsolatedStripeTestClient} from '../modules/isolated-stripe-test-client.js';
import {inspectIsolatedSctRecipientAccount} from '../modules/isolated-sct-recipient-account-gate.js';
import {previewCancellationSplit} from '../modules/commercial-cancellation-preview.js';
import {commissionSeriesYear,createCommissionCompletion} from '../modules/commission-completion.js';

const run=process.env.RENTINORBIT_SCT_CANCELLATION_PROBE_RUN_ID;
const platformId='acct_1UT4JCLM72MR015z';
const recipientId='acct_1UdAsYLM72k4RDTw';
const amount=10000;
let step='preflight';

async function main(){
 assert.match(run||'',/^[a-f0-9]{32}$/);
 assert.equal(process.env.RAILWAY_ENVIRONMENT_ID,'ca5aa000-83a9-40b9-b9b6-74b3602f3dde');
 assert.equal(process.env.RENTINORBIT_STAGING,'true');
 assert.equal(process.env.STRIPE_MODE,'test');
 assert.equal(process.env.SCT_TEST_RECIPIENT_ID||process.env.PRIVATE_TEST_RECIPIENT_ID,recipientId);
 const stripe=createIsolatedStripeTestClient(process.env.STRIPE_SECRET_KEY);
 const [platform,balance,recipient]=await Promise.all([
  stripe.accounts.retrieve(),stripe.balance.retrieve(),
  stripe.v2.core.accounts.retrieve(recipientId,{include:['identity','configuration.recipient','configuration.merchant','requirements','defaults']})
 ]);
 assert.equal(platform.id,platformId);
 assert.equal(balance.livemode,false);
 assert.equal(recipient.livemode,false);
 assert.match(recipient.contact_email||'',/^synthetic-sct-[a-f0-9]{32}@example\.test$/);
 assert.match(recipient.display_name||'',/^RentInOrbit synthetic TEST /);
 assert.equal(inspectIsolatedSctRecipientAccount(recipient,{expectedAccountId:recipientId,expectedEntityType:'individual'}).blocked,undefined);
 console.log(JSON.stringify({type:'sct_cancellation_preflight',platformId,recipientId,livemode:false}));
 process.env.NODE_ENV='test';
 const db=new Database(':memory:');
 try {
  db.exec(`
   CREATE TABLE app_users(user_id TEXT,email TEXT);
   CREATE TABLE rental_listings(listing_id TEXT,owner_email TEXT);
   CREATE TABLE rental_bookings(booking_id TEXT,listing_id TEXT,status TEXT);
   CREATE TABLE commercial_sct_enrollments(booking_id TEXT,hold_reason TEXT);
   CREATE TABLE commercial_sct_bindings(booking_id TEXT,amount_cents INTEGER,fee_cents INTEGER);
   CREATE TABLE commercial_cancellation_rehearsals(booking_id TEXT,refund_cents INTEGER);
   INSERT INTO app_users VALUES('sandbox-supplier','supplier@example.test');
   INSERT INTO rental_listings VALUES('sandbox-listing','supplier@example.test');
  `);
  const commission=createCommissionCompletion({db,env:{NODE_ENV:'test',COMMERCIAL_CANCELLATION_REHEARSAL:'true',COMMISSION_ISSUANCE_ENABLED:'true'}});
  commission.approveSeries(commissionSeriesYear(new Date()),{unused:true});

  for(const [refundCents,shareCents,feeCents] of [[7500,2125,375],[5000,4250,750],[0,8500,1500]]){
   const split=previewCancellationSplit(amount,refundCents);
   assert.equal(split.platformCommissionCents,feeCents);
   assert.equal(split.supplierCents,shareCents);
   const id=`RB-test-${run}-${refundCents}`;
   const opts=operation=>({idempotencyKey:`${id}-${operation}`});
   step='payment-'+refundCents;
   const payment=await stripe.paymentIntents.create({
    amount,currency:'eur',payment_method_types:['card'],payment_method:'pm_card_bypassPending',
    confirm:true,transfer_group:id
   },opts('payment'));
   assert.equal(payment.livemode,false);
   assert.equal(payment.status,'succeeded');
   assert.equal(payment.amount_received,amount);
   step='refund-'+refundCents;
   const chargeId=payment.latest_charge;
   const refund=refundCents?await stripe.refunds.create({charge:chargeId,amount:refundCents},opts('refund')):null;
   let charge;
   for(let attempt=0;attempt<15;attempt++){
    charge=await stripe.charges.retrieve(chargeId,{expand:['balance_transaction']});
    if(typeof charge.balance_transaction==='object'&&charge.balance_transaction)break;
    await new Promise(resolve=>setTimeout(resolve,1000));
   }
   const refunds=await stripe.refunds.list({charge:chargeId});
   assert.equal(charge.livemode,false);
   assert.equal(charge.amount_refunded,refundCents);
   assert.equal(refunds.has_more,false);
   assert.equal(refunds.data.length,refund?1:0);
   if(refund){
    assert.equal(refunds.data[0].id,refund.id);
    assert.equal(refunds.data[0].amount,refundCents);
    assert.equal(refunds.data[0].status,'succeeded');
   }
   step='processor-fee-'+refundCents;
   const processorFee=charge.balance_transaction?.fee;
   assert.ok(Number.isSafeInteger(processorFee));
   step='transfer-'+refundCents;
   const created=await stripe.transfers.create({
    amount:shareCents,currency:'eur',destination:recipientId,source_transaction:chargeId,transfer_group:id
   },opts('transfer'));
   const transfers=await stripe.transfers.list({transfer_group:id});
   assert.equal(transfers.has_more,false);
   assert.equal(transfers.data.length,1);
   const [transfer]=transfers.data;
   assert.equal(transfer.id,created.id);
   assert.equal(transfer.livemode,false);
   assert.equal(transfer.amount,shareCents);
   assert.equal(transfer.destination,recipientId);
   assert.equal(transfer.source_transaction,chargeId);
   assert.equal(transfer.reversed,false);
   step='commission-'+refundCents;
   db.prepare("INSERT INTO rental_bookings VALUES (?,'sandbox-listing','cancelled')").run(id);
   db.prepare('INSERT INTO commercial_sct_enrollments VALUES (?,NULL)').run(id);
   db.prepare('INSERT INTO commercial_sct_bindings VALUES (?,?,1500)').run(id,amount);
   db.prepare('INSERT INTO commercial_cancellation_rehearsals VALUES (?,?)').run(id,refundCents);
   const invoice=commission.invoice(id,{cancellation:true});
   const snapshot=JSON.parse(invoice.snapshot);
   assert.equal(invoice.amount_cents,feeCents);
   assert.match(invoice.number,/^TEST-RIO-/);
   assert.equal(snapshot.refundCents,refundCents);
   assert.equal(snapshot.commissionBaseCents,amount-refundCents);
   assert.equal(commission.invoice(id,{cancellation:true}).number,invoice.number);
   console.log(JSON.stringify({type:'sct_cancellation_test',payment:payment.id,refund:refund?.id??null,
    transfer:transfer.id,amount,refundCents,shareCents,feeCents,processorFee,invoice:invoice.number}));
  }
 } finally {db.close();}
}

try {await main();} catch(error){
 console.error(JSON.stringify({type:'sct_cancellation_failed',step,code:error.code||error.name,requestId:error.requestId}));
 process.exitCode=1;
}
