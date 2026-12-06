// Offline OPP contract rehearsal only. No fetch, credentials, production URLs or app wiring.
import {createHash,createHmac,timingSafeEqual} from 'node:crypto';

const fixtureTransports=new WeakSet();
const hour=3_600_000;
const day=24*hour;
const err=code=>{throw Object.assign(new Error(code),{code});};
const token=(s,p)=>typeof s==='string'&&new RegExp('^'+p+'_[a-z0-9]{2,64}$').test(s);
const own=(s)=>token(s,'synthetic');
const money=(n)=>Number.isInteger(n)&&n>0&&n<=99_999_999;
const time=n=>Number.isSafeInteger(n)&&n>0;
const hash=(v,encoding='hex')=>createHash('sha256').update(v).digest(encoding);
const snapshot=o=>structuredClone(o);
const notify='https://rentinorbit.invalid/opp-notify';
const back='https://rentinorbit.invalid/payments/return';
const equal=(a,b)=>typeof a==='string'&&a.length===b.length&&
 Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const responseId={merchant:'mer',transaction:'tra',authorization:'cca',capture:'ccc',refund:'ref',withdrawal:'wdr'};
export const oppSyntheticSources=Object.freeze({
 reference:'https://docs.onlinepaymentplatform.com/',
 escrow:'https://onlinepaymentplatform.com/features/escrow'
});

// Registers a local fixture as the only transport accepted by the rehearsal. Fixture handlers
// receive request descriptors, not actual HTTP. No endpoint paths are loaded from notifications.
export function createOppFixtureTransport(handler){
 if(typeof handler!=='function')err('OPP_FIXTURE_REQUIRED');
 const transport=Object.freeze({async request(request){return snapshot(await handler(snapshot(request)));}});
 fixtureTransports.add(transport);
 return transport;
}

export function previewOppSplit(gross){
 if(!money(gross))err('OPP_INVALID_AMOUNT');
 const fee=Math.floor((gross*15+50)/100);
 return {gross,fee,lender:gross-fee,currency:'EUR'};
}

// Store lasts for the synthetic process, supports same-store restart tests, not live persistence.
export function makeOppRehearsalStore(){
 return {commands:new Map(),owners:new Map(),bookings:new Map(),seen:new Map(),queue:Promise.resolve()};
}

function verifyNotification({raw,signature,digest,date,host},config,now){
 if(!Buffer.isBuffer(raw)||raw.length>65536||host!==config.host||!date||
    !Number.isFinite(Date.parse(date))||Math.abs(now-Date.parse(date))>5*60_000)
   err('OPP_BAD_NOTIFICATION');
 const match=/^keyId="([^"]+)",\s*algorithm="hmac-sha256",\s*headers="\(request-target\) host date digest",\s*signature="([A-Za-z0-9+/=]+)"$/.exec(signature||'');
 if(!match||match[1]!==config.keyId||!equal(digest,'SHA-256='+hash(raw,'base64')))err('OPP_BAD_NOTIFICATION');
 const message=['(request-target): post '+config.path,'host: '+host,'date: '+date,'digest: '+digest].join('\n');
 if(!equal(match[2],createHmac('sha256',config.secret).update(message).digest('base64')))err('OPP_BAD_NOTIFICATION');
 let event;
 try{event=JSON.parse(raw.toString('utf8'));}catch{err('OPP_BAD_NOTIFICATION');}
 if(!token(event?.uid,'not'))err('OPP_BAD_NOTIFICATION');
 return event;
}

export function createOppSyntheticPayments({mode,transport,store=makeOppRehearsalStore(),now=Date.now,notification}={}){
 if(mode!=='synthetic'||!fixtureTransports.has(transport))err('OPP_SYNTHETIC_ONLY');
 if(notification&&(notification.host!=='rentinorbit.invalid'||notification.path!=='/opp-notify'||
  !token(notification.keyId,'nsc')||typeof notification.secret!=='string'||notification.secret.length<16))
  err('OPP_BAD_NOTIFICATION_CONFIG');
 const fixtureConfig=notification&&snapshot(notification);
 // One shared queue ensures request serialization across instances using the same store.
 function run(fn){
  const next=store.queue.then(fn);store.queue=next.catch(()=>{});return next;
 }
 function safeResource(object,kind){
  const types={merchant:'merchant',transaction:'transaction',authorization:'creditcard-authorization',
   capture:'creditcard-capture',refund:'refund',withdrawal:'withdrawal'};
  if(!object||object.livemode!==false||object.object!==types[kind]||!token(object.uid,responseId[kind]))
   err('OPP_RESPONSE_SCOPE_MISMATCH');
  return object;
 }
 const ownerFor=id=>{
  const owner=store.owners.get(id);
  if(!owner)err('OPP_UNKNOWN_OWNER');
  return owner;
 };
 const bookingFor=id=>{
  const booking=store.bookings.get(id);
  if(!booking)err('OPP_UNKNOWN_BOOKING');
  return booking;
 };
 async function get(kind,path,uid){
  const o=safeResource(await transport.request({method:'GET',path}),kind);
  if(o.uid!==uid)err('OPP_RESPONSE_SCOPE_MISMATCH');
  return o;
 }
 async function write(key,request,prove){
  const fingerprint=hash(JSON.stringify(request));
  let operation=store.commands.get(key);
  if(operation){
   if(operation.fingerprint!==fingerprint)err('OPP_COMMAND_CONFLICT');
   if(operation.status==='proven')return snapshot(operation.result);
   // No replay of a failed or uncertain provider result, even inside its one-hour window.
   // A matching readback is required; sandbox use needs a separately backed durable ledger.
   err(now()-operation.startedAt>=hour?'OPP_RECONCILE_EXPIRED':'OPP_RECONCILE_REQUIRED');
  }
  operation={fingerprint,status:'uncertain',startedAt:now(),request:snapshot(request)};
  store.commands.set(key,operation);
  const object=await transport.request({...request,idempotencyKey:hash('rio-opp-synthetic:'+key)});
  const result=await prove(object);
  Object.assign(operation,{status:'proven',result:snapshot(result)});
  return result;
 }
 const post=(path,body)=>({method:'POST',path,body});
 const checked=(o,kind,amount)=>{
  safeResource(o,kind);
  if(o.amount!==amount||o.currency!=='EUR')err('OPP_AMOUNT_MISMATCH');
  return o;
 };
 const merchantPath=o=>'/v1/merchants/'+o.merchant;
 const rentPath=b=>'/v1/transactions/'+b.rent;
 const depositPath=b=>'/v1/creditcard-authorizations/'+b.deposit;
 function readDeposit(b,x){
  checked(x,'authorization',b.depositAmount);
  if(x.uid!==b.deposit||x.merchant_uid!==b.merchant)err('OPP_RESPONSE_SCOPE_MISMATCH');
  return x;
 }
 async function authenticateOwner(o){
  const x=await get('merchant',merchantPath(o),o.merchant);
  if(x.type!=='consumer'||x.country!=='ltu')err('OPP_RESPONSE_SCOPE_MISMATCH');
  // Normalized fixture proof for merchant + KYC + verified personal bank details.
  // OPP feature/response mapping must be proven in real Sandbox before any connection.
  if(x.status!=='live'||x.compliance?.status!=='verified'||
     x.fixtureBank?.verified!==true||x.fixtureBank?.personal!==true||x.fixtureBank?.currency!=='EUR')
   err('OPP_RECIPIENT_NOT_READY');
 }
 async function readRent(b){
  const x=await get('transaction',rentPath(b),b.rent);
  checked(x,'transaction',b.split.gross);
  if(x.merchant_uid!==b.merchant||x.partner_fee!==b.split.fee||!x.escrow||
     !time(x.escrow.end)||x.escrow.end*1000<b.escrowDeadline||x.escrow.end*1000<=now()&&x.status==='reserved')
   err('OPP_ESCROW_MISMATCH');
  if(x.status==='completed'&&!b.releaseRequested){
   b.exception='OPP_UNEXPECTED_ESCROW_RELEASE';err(b.exception);
  }
  return x;
 }
 return Object.freeze({
  registerConsumer({ownerId,activityStatus,email,verifiedEmail,acceptedTerms}){
   return run(async()=>{
    if(!own(ownerId)||activityStatus!=='private'||verifiedEmail!==true||acceptedTerms!==true||
       !/^[a-z0-9.]+@example\.test$/.test(email||''))err('OPP_INVALID_CONSUMER');
    const x=await write('owner:'+ownerId,post('/v1/merchants',{
     type:'consumer',country:'ltu',emailaddress:email,notify_url:notify,return_url:back
    }),o=>{
     safeResource(o,'merchant');
     if(o.type!=='consumer'||o.country!=='ltu'||o.emailaddress!==email||o.status!=='pending')
      err('OPP_RESPONSE_SCOPE_MISMATCH');
     return {merchant:o.uid,nextAction:'verify_identity_and_bank'};
    });
    if(!store.owners.has(ownerId))store.owners.set(ownerId,{merchant:x.merchant});
    return snapshot(x);
   });
  },
  readPayoutReadiness(ownerId){
   return run(async()=>{
    try{await authenticateOwner(ownerFor(ownerId));return {payoutReady:true,nextAction:'manage_payout'};}
    catch(error){if(error.code!=='OPP_RECIPIENT_NOT_READY')throw error;
     return {payoutReady:false,nextAction:'verify_identity_and_bank'};}
   });
  },
  createRental({bookingId,ownerId,amount,expectedReturnAt,escrowDeadline,disputeWindowMs=day}){
   return run(async()=>{
    const owner=ownerFor(ownerId),split=previewOppSplit(amount);
    if(!own(bookingId)||!time(expectedReturnAt)||!time(escrowDeadline)||
       !Number.isSafeInteger(disputeWindowMs)||disputeWindowMs<day||
       expectedReturnAt<=now()||escrowDeadline<expectedReturnAt+disputeWindowMs)
     err('OPP_ESCROW_DEADLINE_UNSAFE');
    const binding={bookingId,ownerId,merchant:owner.merchant,split,expectedReturnAt,escrowDeadline,disputeWindowMs};
    const known=store.bookings.get(bookingId);
    if(known&&JSON.stringify(known.binding)!==JSON.stringify(binding))err('OPP_BOOKING_BINDING_CONFLICT');
    await authenticateOwner(owner);
    const x=await write('rent:'+bookingId,post('/v1/transactions',{
     merchant_uid:owner.merchant,products:[{name:'Synthetic rental',quantity:1,price:amount}],
     currency:'EUR',total_price:amount,partner_fee:split.fee,escrow:true,
     // Use an integer day contract. Readback must still prove the actual deadline.
     escrow_period:Math.ceil((escrowDeadline-now())/day),
     notify_url:notify,return_url:back,metadata:{external_id:bookingId}
    }),o=>{
     checked(o,'transaction',amount);
     if(o.merchant_uid!==owner.merchant||o.partner_fee!==split.fee||
       !time(o.escrow?.end)||o.escrow.end*1000<escrowDeadline||o.status!=='created')err('OPP_ESCROW_MISMATCH');
     return {transaction:o.uid,nextAction:'pay_rental'};
    });
    if(!known)store.bookings.set(bookingId,{...binding,binding,rent:x.transaction,returned:false,
     releaseRequested:false,paid:false,refunded:0,payout:0,disputed:false,refunds:Object.create(null)});
    return x;
   });
  },
  confirmReturn({bookingId,borrowerConfirmed,lenderConfirmed}){
   return run(async()=>{
    const b=bookingFor(bookingId);
    if(borrowerConfirmed!==true||lenderConfirmed!==true)err('OPP_RETURN_NOT_CONFIRMED');
    if(!b.returned){
     const x=await readRent(b);
     if(x.fixtureDisputeOpen||b.disputed||x.status!=='reserved')err('OPP_ESCROW_NOT_HELD');
     b.returned=true;
    }
    return {nextAction:'settle_rental'};
   });
  },
  releaseRental(bookingId){
   return run(async()=>{
    const b=bookingFor(bookingId);
    if(!b.returned||b.disputed||Object.keys(b.refunds).length||b.exception)err('OPP_RELEASE_BLOCKED');
    if(b.releaseRequested)return {nextAction:b.paid?'manage_payout':'await_settlement'};
    const x=await readRent(b);
    if(x.status!=='reserved'||x.fixtureDisputeOpen)err('OPP_ESCROW_NOT_HELD');
    // Fixture signal only. Never assume that OPP provides this operation for this partner or
    // use an automatic expiry as a substitute for confirmed physical return.
    await write('release:'+bookingId,{method:'FIXTURE',action:'release_escrow',transaction_uid:b.rent},o=>{
     checked(o,'transaction',b.split.gross);
     if(o.uid!==b.rent||o.merchant_uid!==b.merchant||!['reserved','completed'].includes(o.status))
      err('OPP_RESPONSE_SCOPE_MISMATCH');
     return {requested:true};
    });
    b.releaseRequested=true;
    return {nextAction:'await_settlement'};
   });
  },
  createDeposit({bookingId,amount,buyerId}){
   return run(async()=>{
    const b=bookingFor(bookingId);
    if(!money(amount)||!token(buyerId,'buy'))err('OPP_INVALID_DEPOSIT');
    if(b.deposit&&(b.depositAmount!==amount||b.depositBuyer!==buyerId))err('OPP_DEPOSIT_CONFLICT');
    const deposit=await write('deposit:'+bookingId,post('/v1/creditcard-authorizations',{
     merchant_uid:b.merchant,amount,currency:'EUR',buyer:{uid:buyerId},authorization_mode:'pre_authorization',
     payment_method:'creditcard',payment_method_data:{creditcard:{embedded:false,tokenize:false,initiator:'cardholder'}},
     notify_url:notify,return_url:back,
     metadata:{external_id:bookingId}
    }),o=>{
     checked(o,'authorization',amount);
     if(o.merchant_uid!==b.merchant||!['created','pending','authorised'].includes(o.status)||
        !time(o.fixtureExpiresAt)||o.fixtureExpiresAt<b.expectedReturnAt+b.disputeWindowMs||o.fixtureExpiresAt<=now())
      err('OPP_DEPOSIT_EXPIRY_UNSAFE');
     return {authorization:o.uid,nextAction:'authorize_deposit'};
    });
    b.deposit=deposit.authorization;b.depositAmount=amount;b.depositBuyer=buyerId;
    return deposit;
   });
  },
  resolveDeposit({bookingId,damage=0,damageApproved=false}){
   return run(async()=>{
    const b=bookingFor(bookingId);
    if(!b.deposit||!b.returned||b.disputed||b.exception||!(damage===0||money(damage))||
       damage>b.depositAmount||damage>0&&damageApproved!==true)err('OPP_DEPOSIT_RESOLUTION_BLOCKED');
    if(b.depositResolution){
     if(b.depositResolution.amount!==damage)err('OPP_DEPOSIT_CONFLICT');
     return snapshot(b.depositResolution);
    }
    const current=await readRent(b);
    if(current.fixtureDisputeOpen||!['reserved','completed'].includes(current.status))err('OPP_DEPOSIT_RESOLUTION_BLOCKED');
    const p=depositPath(b),x=readDeposit(b,await get('authorization',p,b.deposit));
    if(x.status!=='authorised'||!time(x.fixtureExpiresAt)||x.fixtureExpiresAt<=now())err('OPP_DEPOSIT_NOT_AUTHORIZED');
    const result=await write('deposit-resolution:'+bookingId,
       damage===0?{method:'DELETE',path:p}:post(p+'/captures',{merchant_uid:b.merchant,amount:damage,currency:'EUR',is_final:true,notify_url:notify}),o=>{
     if(damage===0){
      if(o?.livemode!==false||o.uid!==b.deposit||o.deleted!==true)err('OPP_RESPONSE_SCOPE_MISMATCH');
      return {amount:0,nextAction:'deposit_released'};
     }
     checked(o,'capture',damage);
     if(o.fixtureAuthorizationUid!==b.deposit||o.is_final!==true)err('OPP_RESPONSE_SCOPE_MISMATCH');
     return {amount:damage,commission:0,capture:o.uid,nextAction:'await_damage_settlement'};
    });
    b.depositResolution=result;return snapshot(result);
   });
  },
  requestWithdrawal(bookingId){
   return run(async()=>{
    const b=bookingFor(bookingId),owner=ownerFor(b.ownerId);
    if(!b.paid||!b.returned||b.disputed||b.exception||b.refunded||!money(b.split.lender))
      err('OPP_PAYOUT_BLOCKED');
    const latest=await readRent(b);
    if(latest.status!=='completed'||latest.fixtureDisputeOpen)err('OPP_PAYOUT_BLOCKED');
    await authenticateOwner(owner);
    const x=await write('withdrawal:'+bookingId,post(merchantPath(owner)+'/withdrawals',{
     amount:b.split.lender,currency:'EUR',reference:bookingId,notify_url:notify
    }),o=>{
     checked(o,'withdrawal',b.split.lender);
     if(o.merchant_uid!==b.merchant||o.reference!==bookingId||!['created','pending'].includes(o.status))
      err('OPP_RESPONSE_SCOPE_MISMATCH');
     return {withdrawal:o.uid,nextAction:'await_bank_payout'};
    });
    b.withdrawal=x.withdrawal;return x;
   });
  },
  requestRefund({bookingId,refundId,amount}){
   return run(async()=>{
    const b=bookingFor(bookingId);
    if(!own(refundId)||!money(amount)||b.disputed||b.exception)err('OPP_REFUND_BLOCKED');
    if(b.releaseRequested||b.withdrawal)err('OPP_POST_RELEASE_REFUND_REVIEW_REQUIRED');
    const prior=b.refunds[refundId];
    if(prior){
     if(prior.amount!==amount)err('OPP_REFUND_CONFLICT');
     return {refund:prior.uid,nextAction:'await_refund'};
    }
    if(Object.values(b.refunds).some(o=>!o.terminal)||amount+b.refunded>b.split.gross)err('OPP_REFUND_BLOCKED');
    const rental=await readRent(b);
    if(rental.status!=='reserved'||rental.fixtureDisputeOpen)err('OPP_ESCROW_NOT_HELD');
    const refund=await write('refund:'+bookingId+':'+refundId,post(rentPath(b)+'/refunds',{
     amount,currency:'EUR'
    }),o=>{
     checked(o,'refund',amount);
     if(!['created','pending'].includes(o.status))err('OPP_RESPONSE_SCOPE_MISMATCH');
     return {uid:o.uid,amount,terminal:false};
    });
    b.refunds[refundId]=refund;
    return {refund:refund.uid,nextAction:'await_refund'};
   });
  },
  reconcile(bookingId){
   return run(()=>reconcile(bookingFor(bookingId)));
  },
  acceptNotification(request){
   return run(async()=>{
    if(!fixtureConfig)err('OPP_BAD_NOTIFICATION_CONFIG');
    const event=verifyNotification(request,fixtureConfig,now()), digest=hash(request.raw);
    if(store.seen.has(event.uid)){
     if(store.seen.get(event.uid)!==digest)err('OPP_NOTIFICATION_CONFLICT');
     return {duplicate:true};
    }
    if(event.type==='merchant.status.changed'&&event.object_type==='merchant'){
     const owner=[...store.owners.values()].find(x=>x.merchant===event.object_uid);
     if(!owner)err('OPP_UNBOUND_NOTIFICATION');
     const x=await get('merchant',merchantPath(owner),owner.merchant);
     if(x.type!=='consumer'||x.country!=='ltu')err('OPP_RESPONSE_SCOPE_MISMATCH');
     store.seen.set(event.uid,digest);return {duplicate:false,outcome:{nextAction:'refresh_payout_readiness'}};
    }
    let b;
    if(event.type==='transaction.status.changed'&&event.object_type==='transaction')
     b=[...store.bookings.values()].find(x=>x.rent===event.object_uid);
    if(event.type==='merchant.withdrawal.status.changed'&&event.object_type==='withdrawal')
     b=[...store.bookings.values()].find(x=>x.withdrawal===event.object_uid&&x.merchant===event.parent_uid);
    if(event.type==='refund.status.changed'&&event.object_type==='refund')
     b=[...store.bookings.values()].find(x=>Object.values(x.refunds).some(r=>r.uid===event.object_uid)&&x.rent===event.parent_uid);
    if(event.type==='creditcard-authorization.status.changed'&&event.object_type==='creditcard_authorization'){
     b=[...store.bookings.values()].find(x=>x.deposit===event.object_uid);
     if(!b)err('OPP_UNBOUND_NOTIFICATION');
     const a=readDeposit(b,await get('authorization',depositPath(b),b.deposit));
     const ready=a.status==='authorised'&&time(a.fixtureExpiresAt)&&
      a.fixtureExpiresAt>=b.expectedReturnAt+b.disputeWindowMs&&a.fixtureExpiresAt>now();
     store.seen.set(event.uid,digest);return {duplicate:false,outcome:{depositReady:ready}};
    }
    if(event.type==='creditcard-capture.status.changed'&&event.object_type==='creditcard_capture')
     b=[...store.bookings.values()].find(x=>x.depositResolution?.capture===event.object_uid&&x.deposit===event.parent_uid);
    if(!b)err('OPP_UNBOUND_NOTIFICATION');
    const outcome=await reconcile(b);
    store.seen.set(event.uid,digest);return {duplicate:false,outcome};
   });
  },
 });
 async function reconcile(b){
  const t=await readRent(b);
  b.disputed=Boolean(t.fixtureDisputeOpen)||t.status==='chargeback';
  b.paid=t.status==='completed'&&b.returned&&b.releaseRequested&&!b.disputed;
  if(b.depositResolution?.capture){
   const id=b.depositResolution.capture;
   const c=await get('capture',depositPath(b)+'/captures/'+id,id);
   checked(c,'capture',b.depositResolution.amount);
   if(c.fixtureAuthorizationUid!==b.deposit||c.is_final!==true)err('OPP_RESPONSE_SCOPE_MISMATCH');
   b.depositSettled=c.fixtureSettled===true;
  }
  if(b.withdrawal){
   const w=await get('withdrawal',merchantPath(ownerFor(b.ownerId))+'/withdrawals/'+b.withdrawal,b.withdrawal);
   checked(w,'withdrawal',b.split.lender);
   if(w.merchant_uid!==b.merchant||w.reference!==b.bookingId)err('OPP_RESPONSE_SCOPE_MISMATCH');
   b.payout=w.status==='completed'?w.amount:0;
  }
  for(const refund of Object.values(b.refunds)){
   const r=await get('refund',rentPath(b)+'/refunds/'+refund.uid,refund.uid);
   checked(r,'refund',refund.amount);
   if(!refund.terminal&&['completed','failed','cancelled'].includes(r.status)){
    if(r.status==='completed')b.refunded+=r.amount;
    refund.terminal=true;
   }
  }
  return {rentalSettled:b.paid&&!b.disputed,commissionDocument:b.paid&&!b.disputed?{reference:b.bookingId,amount:b.split.fee,currency:'EUR'}:null,
   bankPayout:b.payout,rentalRefunded:b.refunded,damageSettled:b.depositSettled===true,disputed:b.disputed};
 }
}
