// Called ONLY after server-side Stripe signature verification. Provider objects
// are re-read in the pinned platform account; webhook bodies cannot authorize money.
const oid=v=>typeof v==='string'?v:v?.id;
const fail=code=>{throw Object.assign(new Error(code),{code});};
export function createCommercialWebhookHandler({db,stripe,runtime,platformAccount,live=true}){
 db.exec(`CREATE TABLE IF NOT EXISTS commercial_sct_events(event_id TEXT PRIMARY KEY,event_type TEXT NOT NULL,object_id TEXT NOT NULL,status TEXT NOT NULL)`);
 db.exec(`CREATE TABLE IF NOT EXISTS commercial_sct_dispute_balance_evidence(
  event_id TEXT PRIMARY KEY, booking_id TEXT NOT NULL, dispute_id TEXT NOT NULL,
  outcome TEXT NOT NULL, disputed_cents INTEGER NOT NULL, entries_json TEXT NOT NULL)`);
 function saveDisputeBalance(eventId,bookingId,dispute){
  if(!['won','lost'].includes(dispute.status)||!Array.isArray(dispute.balance_transactions))return;
  const entries=dispute.balance_transactions.map(item=>{
   if(!/^txn_[A-Za-z0-9]+$/.test(item?.id??'')||item.currency!=='eur'||
      ![item.amount,item.fee,item.net].every(Number.isSafeInteger)||item.amount-item.fee!==item.net)
    fail('COMMERCIAL_DISPUTE_BALANCE_READBACK_MISMATCH');
   return {id:item.id,amount:item.amount,fee:item.fee,net:item.net,status:item.status};
  });
  if(new Set(entries.map(item=>item.id)).size!==entries.length)fail('COMMERCIAL_DISPUTE_BALANCE_READBACK_MISMATCH');
  db.prepare('INSERT OR IGNORE INTO commercial_sct_dispute_balance_evidence VALUES(?,?,?,?,?,?)')
   .run(eventId,bookingId,dispute.id,dispute.status,dispute.amount,JSON.stringify(entries));
 }
 const inFlight=new Set();
 return async function handleVerifiedEvent(event){
  const object=event?.data?.object;
  if(!event?.id?.startsWith('evt_')||typeof event.type!=='string'||!object?.id)fail('COMMERCIAL_EVENT_INVALID');
  if((runtime.depositEnabled||(!live&&runtime.depositTestEnabled))&&event.type==='payment_intent.canceled'&&object.metadata?.purpose==='sct_security_deposit'){
   const bookingId=object.metadata.bookingId;
   const deposit=db.prepare('SELECT security_deposit_payment_intent_id,security_deposit_status FROM rental_bookings WHERE booking_id=?').get(bookingId);
   if(event.account!=null||event.livemode!==live||object.livemode!==live||
      object.metadata.platformAccount!==platformAccount||!runtime.owned(bookingId)||
      deposit?.security_deposit_payment_intent_id!==object.id)fail('COMMERCIAL_EVENT_BINDING_MISMATCH');
   if(deposit.security_deposit_status==='released')return {handled:true,duplicate:true};
   try{await runtime.releaseDeposit(bookingId,{reconcileOnly:true});}
   catch(error){
    if(error.code!=='SCT_DEPOSIT_RELEASE_NOT_READY')throw error;
    runtime.setHold(bookingId,'Deposit canceled outside a verified release; review required');
   }
   return {handled:true};
  }
  if(runtime.damage&&event.type==='transfer.reversed'&&object.metadata?.purpose==='sct_damage_compensation'){
   const bookingId=object.metadata.bookingId, posted=runtime.damage.get(bookingId);
   if(!posted||posted.transfer_id!==object.id||!runtime.owned(bookingId)||event.account!=null||
      event.livemode!==live||object.livemode!==live)fail('COMMERCIAL_EVENT_BINDING_MISMATCH');
   const transfer=await stripe.transfers.retrieve(object.id);
   if(transfer.id!==posted.transfer_id||transfer.livemode!==live||transfer.currency!=='eur'||
      oid(transfer.destination)!==posted.destination||oid(transfer.source_transaction)!==posted.charge_id||
      transfer.amount!==posted.amount_cents||!Number.isSafeInteger(transfer.amount_reversed)||
      transfer.amount_reversed<=0||transfer.amount_reversed>posted.amount_cents||
      transfer.metadata?.bookingId!==bookingId||transfer.metadata?.platformAccount!==platformAccount)
    fail('COMMERCIAL_DAMAGE_REVERSAL_MISMATCH');
   runtime.damage.adjustment(event.id,bookingId,'transfer_reversal',transfer.id,transfer.amount_reversed,
    transfer.reversed?'reversed':'partially_reversed');
   runtime.setHold(bookingId,'Stripe deposit transfer reversal requires ledger reconciliation');
   return {handled:true};
  }
  if(!['payment_intent.succeeded','payment_intent.payment_failed','refund.created','refund.updated','refund.failed','charge.dispute.created','charge.dispute.updated','charge.dispute.closed'].includes(event.type))return {handled:false};
  if((runtime.depositEnabled||(!live&&runtime.depositTestEnabled))&&event.type==='payment_intent.succeeded'&&object.metadata?.purpose==='sct_security_deposit'){
   const claim=db.prepare('SELECT * FROM commercial_sct_deposit_claims WHERE intent_id=?').get(object.id);
   if(event.account!=null||event.livemode!==live||object.livemode!==live||!claim||
      claim.booking_id!==object.metadata.bookingId||object.metadata.platformAccount!==platformAccount)
    fail('COMMERCIAL_EVENT_BINDING_MISMATCH');
   await runtime.captureDeposit(claim.booking_id,claim.amount,claim.reason,{reconcileOnly:true});
   return {handled:true};
  }
  const intentId=event.type.startsWith('payment_intent.')?object.id:oid(object.payment_intent);
  if(runtime.damage&&['refund.created','refund.updated','refund.failed'].includes(event.type)&&intentId){
   const bookingId=db.prepare('SELECT booking_id FROM rental_bookings WHERE security_deposit_payment_intent_id=?').get(intentId)?.booking_id;
   if(bookingId&&runtime.owned(bookingId)){
    if(event.account!=null||event.livemode!==live||object.livemode!==live)fail('COMMERCIAL_EVENT_BINDING_MISMATCH');
    const refund=await stripe.refunds.retrieve(object.id);
    const intent=await stripe.paymentIntents.retrieve(intentId);
    if(refund.id!==object.id||refund.livemode!==live||refund.currency!=='eur'||oid(refund.payment_intent)!==intentId||
       oid(refund.charge)!==oid(intent.latest_charge)||intent.id!==intentId||intent.livemode!==live||
       intent.metadata?.purpose!=='sct_security_deposit'||intent.metadata?.bookingId!==bookingId||
       intent.metadata?.platformAccount!==platformAccount||!Number.isSafeInteger(refund.amount)||
       refund.amount<=0||refund.amount>intent.amount_received)fail('COMMERCIAL_DAMAGE_REFUND_MISMATCH');
    runtime.damage.adjustment(event.id,bookingId,'refund',refund.id,refund.amount,refund.status);
    runtime.setHold(bookingId,'Stripe deposit refund requires ledger reconciliation');
    return {handled:true};
   }
  }
  if((runtime.depositEnabled||(!live&&runtime.depositTestEnabled))&&event.type.startsWith('charge.dispute.')&&intentId){
   const bookingId=db.prepare('SELECT booking_id FROM rental_bookings WHERE security_deposit_payment_intent_id=?').get(intentId)?.booking_id;
   if(bookingId&&runtime.owned(bookingId)){
    if(event.account!=null||event.livemode!==live||object.livemode!==live)fail('COMMERCIAL_EVENT_BINDING_MISMATCH');
    const dispute=await stripe.disputes.retrieve(object.id);
    const charge=await stripe.charges.retrieve(oid(dispute.charge));
    const intent=await stripe.paymentIntents.retrieve(intentId);
    if(dispute.id!==object.id||dispute.livemode!==live||dispute.currency!=='eur'||
       oid(dispute.payment_intent)!==intentId||charge.id!==oid(dispute.charge)||charge.livemode!==live||
       oid(charge.payment_intent)!==intentId||intent.id!==intentId||intent.livemode!==live||
       intent.metadata?.purpose!=='sct_security_deposit'||intent.metadata?.bookingId!==bookingId||
       intent.metadata?.platformAccount!==platformAccount||!Number.isSafeInteger(dispute.amount)||
       dispute.amount<=0||dispute.amount>intent.amount_received)fail('COMMERCIAL_DISPUTE_READBACK_MISMATCH');
    runtime.damage?.adjustment(event.id,bookingId,'dispute',dispute.id,dispute.amount,dispute.status);
    runtime.setHold(bookingId,'Stripe deposit dispute '+dispute.id+' requires ledger reconciliation',
     {eventId:event.id,disputeId:dispute.id,providerStatus:dispute.status});
    saveDisputeBalance(event.id,bookingId,dispute);
    return {handled:true};
   }
  }
  const matches=intentId?db.prepare('SELECT booking_id FROM commercial_sct_bindings WHERE payment_intent_id=? LIMIT 2').all(intentId):[];
  const byMetadata=object.metadata?.bookingId;
  const bookingId=matches.length===1?matches[0].booking_id:byMetadata;
  if(!bookingId||!runtime.owned(bookingId))return {handled:false};
  if(event.account!=null||event.livemode!==live||(live?object.livemode===false:object.livemode!==false))fail('COMMERCIAL_PLATFORM_LIVE_EVENT_REQUIRED');
  if(matches.length!==1||matches[0].booking_id!==bookingId||
   (byMetadata&&byMetadata!==bookingId))fail('COMMERCIAL_EVENT_BINDING_MISMATCH');
  const prior=db.prepare('SELECT * FROM commercial_sct_events WHERE event_id=?').get(event.id);
  if(prior&&(prior.event_type!==event.type||prior.object_id!==object.id))fail('COMMERCIAL_EVENT_IDENTITY_CONFLICT');
  if(prior?.status==='processed')return {handled:true,duplicate:true};
  if(inFlight.has(event.id))fail('COMMERCIAL_EVENT_BUSY');inFlight.add(event.id);
  try{
   db.prepare("INSERT INTO commercial_sct_events VALUES(?,?,?,'processing') ON CONFLICT(event_id) DO UPDATE SET status='processing'").run(event.id,event.type,object.id);
   if(event.type==='payment_intent.succeeded')await runtime.settle(bookingId);
   else if(['refund.created','refund.updated','refund.failed'].includes(event.type)){
    const command=db.prepare("SELECT * FROM commercial_sct_commands WHERE booking_id=? AND kind='refund'").get(bookingId);
    if(!command||(command.provider_id&&command.provider_id!==object.id)){runtime.setHold(bookingId,'External refund requires ledger reconciliation');fail('COMMERCIAL_EXTERNAL_REFUND_REQUIRES_REVIEW');}
    // Recovery retrieves the actual refund; a pending/failed readback cannot be marked succeeded.
    await runtime.recover(bookingId,'refund');
   }else if(event.type.startsWith('charge.dispute.')){
    const dispute=await stripe.disputes.retrieve(object.id);
    const charge=await stripe.charges.retrieve(oid(dispute.charge));
    const binding=db.prepare('SELECT * FROM commercial_sct_bindings WHERE booking_id=?').get(bookingId);
    if(dispute.id!==object.id||(live?dispute.livemode===false:dispute.livemode!==false)||dispute.currency!=='eur'||
     !Number.isSafeInteger(dispute.amount)||dispute.amount<=0||dispute.amount>binding.amount_cents||
     oid(dispute.payment_intent)!==intentId||charge.livemode!==live||
     oid(charge.payment_intent)!==intentId||charge.id!==oid(dispute.charge)||
     binding.platform_account!==platformAccount)fail('COMMERCIAL_DISPUTE_READBACK_MISMATCH');
    // Even closed/won disputes retain the hold until an independently reviewed ledger reconciliation.
    runtime.setHold(bookingId,'Stripe dispute '+dispute.id+' requires ledger reconciliation',
     {eventId:event.id,disputeId:dispute.id,providerStatus:dispute.status});
    saveDisputeBalance(event.id,bookingId,dispute);
   }else if(event.type==='payment_intent.payment_failed'){
    // Neither a failed webhook nor a failed attempt proves the absence of a later payment.
    // Keep the unpaid intent reusable; no cancellation or refund is inferred here.
    const intent=await stripe.paymentIntents.retrieve(intentId);
    if(intent.id!==intentId||intent.livemode!==live)fail('COMMERCIAL_INTENT_READBACK_MISMATCH');
   }else return {handled:false};
   db.prepare("UPDATE commercial_sct_events SET status='processed' WHERE event_id=?").run(event.id);
   return {handled:true};
  }catch(error){db.prepare("UPDATE commercial_sct_events SET status='failed' WHERE event_id=?").run(event.id);throw error;}
  finally{inFlight.delete(event.id);}
 };
}
