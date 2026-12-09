// Separate deposit compensation ledger. No rental commission is issued here.
const oid=value=>typeof value==='string'?value:value?.id;
const fail=code=>{throw Object.assign(Error(code),{code});};
export function createDamageSettlement({db,stripe,platformAccount,live=false,now=Date.now}){
 db.exec(`CREATE TABLE IF NOT EXISTS commercial_sct_damage_transfers(
 booking_id TEXT PRIMARY KEY,charge_id TEXT NOT NULL UNIQUE,destination TEXT NOT NULL,
 amount_cents INTEGER NOT NULL,fee_cents INTEGER NOT NULL,transfer_id TEXT UNIQUE,created_ms INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS commercial_sct_damage_adjustments(
 event_id TEXT PRIMARY KEY,booking_id TEXT NOT NULL,kind TEXT NOT NULL,provider_id TEXT NOT NULL,
 amount_cents INTEGER NOT NULL,status TEXT NOT NULL,recorded_ms INTEGER NOT NULL);`);
 const get=bookingId=>db.prepare('SELECT * FROM commercial_sct_damage_transfers WHERE booking_id=?').get(bookingId);
 function adjustment(eventId,bookingId,kind,providerId,amount,status){
  db.prepare('INSERT OR IGNORE INTO commercial_sct_damage_adjustments VALUES(?,?,?,?,?,?,?)')
   .run(eventId,bookingId,kind,providerId,amount,status,now());
 }
 async function settle({bookingId,intentId,destination,amount,authorizedAmount,eligible,verifyOnly=false,reconcileOnly=false}){
  if(!Number.isSafeInteger(amount)||!Number.isSafeInteger(authorizedAmount)||amount<1||amount>authorizedAmount)
   fail('SCT_DAMAGE_AMOUNT_INVALID');
  const check=()=>{
   if(!eligible()||db.prepare('SELECT 1 FROM commercial_sct_damage_adjustments WHERE booking_id=? LIMIT 1').get(bookingId))
    fail('SCT_DAMAGE_TRANSFER_ON_HOLD');
  };
  check();
  const intent=await stripe.paymentIntents.retrieve(intentId);
  if(intent.id!==intentId||intent.livemode!==live||intent.currency!=='eur'||intent.status!=='succeeded'||
     intent.capture_method!=='manual'||intent.amount!==authorizedAmount||intent.amount_received!==amount||
     intent.amount_capturable!==0||intent.metadata?.purpose!=='sct_security_deposit'||
     intent.metadata?.bookingId!==bookingId||intent.metadata?.platformAccount!==platformAccount||
     intent.transfer_data||intent.application_fee_amount)fail('SCT_DAMAGE_INTENT_MISMATCH');
  const chargeId=oid(intent.latest_charge);
  if(!/^ch_[a-zA-Z0-9_]+$/.test(chargeId||''))fail('SCT_DAMAGE_CHARGE_UNVERIFIED');
  const [charge,refunds,disputes]=await Promise.all([
   stripe.charges.retrieve(chargeId,{expand:['balance_transaction']}),
   stripe.refunds.list({charge:chargeId,limit:1}),stripe.disputes.list({charge:chargeId,limit:1})
  ]);
  if(![refunds,disputes].every(p=>Array.isArray(p.data)&&!p.data.length&&p.has_more===false))
   fail('SCT_DAMAGE_ADJUSTMENT_REVIEW_REQUIRED');
  const txn=charge.balance_transaction;
  if(charge.id!==chargeId||charge.livemode!==live||oid(charge.payment_intent)!==intentId||
     charge.currency!=='eur'||charge.amount_captured!==amount||charge.amount_refunded!==0||
     charge.captured!==true||charge.paid!==true||charge.disputed!==false||
     txn?.currency!=='eur'||txn.amount!==amount||!Number.isSafeInteger(txn.fee)||txn.fee<0||
     txn.net!==amount-txn.fee||txn.status!=='available')fail('SCT_DAMAGE_CHARGE_UNVERIFIED');
  const transferGroup='damage:'+bookingId;
  const metadata={purpose:'sct_damage_compensation',bookingId,platformAccount,depositPaymentIntentId:intentId};
  const found=await stripe.transfers.list({transfer_group:transferGroup,limit:2});
  if(!Array.isArray(found.data)||found.has_more!==false||found.data.length>1)fail('SCT_DAMAGE_TRANSFER_CONFLICT');
  const verify=transfer=>{
   if(!/^tr_[a-zA-Z0-9_]+$/.test(transfer?.id||'')||transfer.livemode!==live||
      transfer.amount!==amount||transfer.currency!=='eur'||oid(transfer.destination)!==destination||
      oid(transfer.source_transaction)!==chargeId||transfer.transfer_group!==transferGroup||
      transfer.amount_reversed!==0||transfer.reversed!==false||
      Object.entries(metadata).some(([k,v])=>transfer.metadata?.[k]!==v))fail('SCT_DAMAGE_TRANSFER_MISMATCH');
   return transfer;
  };
  const existing=get(bookingId);
  if(existing&&(existing.charge_id!==chargeId||existing.destination!==destination||
     existing.amount_cents!==amount||existing.fee_cents!==txn.fee))fail('SCT_DAMAGE_TRANSFER_CONFLICT');
  check();
  if(existing?.transfer_id){
   if(found.data.length!==1||verify(found.data[0]).id!==existing.transfer_id)fail('SCT_DAMAGE_TRANSFER_CONFLICT');
   return {status:'damage_transferred',duplicate:true};
  }
  if(verifyOnly||(reconcileOnly&&(!existing||found.data.length!==1)))fail('SCT_DAMAGE_TRANSFER_RECONCILIATION_REQUIRED');
  if(!existing&&found.data.length)fail('SCT_DAMAGE_UNTRACKED_TRANSFER');
  let posted=found.data[0];
  if(!existing){
   const won=db.prepare('INSERT OR IGNORE INTO commercial_sct_damage_transfers VALUES(?,?,?,?,?,NULL,?)')
    .run(bookingId,chargeId,destination,amount,txn.fee,now());
   if(won.changes!==1)fail('SCT_DAMAGE_TRANSFER_RECONCILIATION_REQUIRED');
   posted=await stripe.transfers.create({amount,currency:'eur',destination,source_transaction:chargeId,
    transfer_group:transferGroup,metadata},{idempotencyKey:'booking:'+bookingId+':damage-transfer:v1'});
  }
  if(!posted)fail('SCT_DAMAGE_TRANSFER_RECONCILIATION_REQUIRED');
  const confirmed=verify(await stripe.transfers.retrieve(verify(posted).id));
  if(db.prepare('UPDATE commercial_sct_damage_transfers SET transfer_id=? WHERE booking_id=? AND (transfer_id IS NULL OR transfer_id=?)')
    .run(confirmed.id,bookingId,confirmed.id).changes!==1)fail('SCT_DAMAGE_TRANSFER_CONFLICT');
  return {status:'damage_transferred',amountCents:amount,feeCents:txn.fee};
 }
 return {settle,adjustment,get};
}
