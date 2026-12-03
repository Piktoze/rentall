import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {createIsolatedStripeTestClient} from '../modules/isolated-stripe-test-client.js';
import {COMMERCIAL_SANDBOX_PLATFORM as platform,COMMERCIAL_SANDBOX_RECIPIENT as recipient} from '../modules/commercial-sct-runtime.js';
import {createCommissionCompletion,commissionSeriesYear} from '../modules/commission-completion.js';

const run=process.env.RENTINORBIT_COMMERCIAL_SANDBOX_RUN_ID;
const damageCase=process.env.RENTINORBIT_SANDBOX_DAMAGE_CASE==='true';
const base='http://127.0.0.1:32897';
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const report={type:'commercial_sandbox_acceptance',steps:[]};
let step='gate',root,listener,server,db,tail='';
const mark=value=>{step=value;report.steps.push(value);};
async function waitFor(lookup,attempts=180){
 for(let i=0;i<attempts;i++){const found=await lookup();if(found)return found;await sleep(250);}
 throw Error('PROBE_TIMEOUT');
}
try{
 assert.match(run||'',/^[a-f0-9]{32}$/);
 assert.equal(process.env.RAILWAY_ENVIRONMENT_ID,'ca5aa000-83a9-40b9-b9b6-74b3602f3dde');
 assert.equal(process.env.RENTINORBIT_STAGING,'true');
 assert.equal(process.env.STRIPE_MODE,'test');
 const stripe=createIsolatedStripeTestClient(process.env.STRIPE_SECRET_KEY);
 assert.equal((await stripe.balance.retrieve()).livemode,false);
 assert.equal((await stripe.accounts.retrieve()).id,platform);
 assert.equal((await stripe.v2.core.accounts.retrieve(recipient)).livemode,false);
 report.platform=platform;report.recipient=recipient;
 mark('connected-sandbox-balance');
 try{
  assert.equal((await stripe.balance.retrieve({},{stripeAccount:recipient})).livemode,false);
 }catch(error){
  if(error.statusCode!==403)throw error;
  report.missingConnectedPermission='balance_read';
 }
 mark('webhook-forwarder');
 listener=spawn('npm',['exec','--yes','--package=@stripe/cli@1.55.12','--','stripe','listen','--forward-to',base+'/api/stripe/webhook','--events','payment_intent.succeeded'],{
  detached:true,stdio:['ignore','pipe','pipe'],env:{...process.env,STRIPE_API_KEY:process.env.STRIPE_SECRET_KEY}
 });
 let secret;
 const capture=bytes=>{tail=(tail+bytes.toString()).slice(-4096);secret||=tail.match(/whsec_[A-Za-z0-9]+/)?.[0];};
 listener.stdout.on('data',capture);listener.stderr.on('data',capture);
 await waitFor(()=>{if(listener.exitCode!==null){
   const code = /more_permissions_required|permission denied|not authorized|HTTP\s*403|status(?: code)?\D{0,6}403/i.test(tail)
    ? 'TEST_FORWARDER_PERMISSION_DENIED'
    : /E404|ETARGET|could not determine executable|not found/i.test(tail)
     ? 'TEST_FORWARDER_INSTALL_FAILED'
     : /api key|authentication/i.test(tail)
      ? 'TEST_FORWARDER_AUTH_FAILED'
      : 'TEST_FORWARDER_EXITED';
   const permissionNames=[...tail.matchAll(/\b(?:rak_)?(?:webhook|event|stripe_cli|cli|stripecli|websocket|balance)(?:_[a-z]{2,20}){1,4}\b/g)].map(match=>match[0]);
   if(permissionNames.length)report.forwarderPermissions=[...new Set(permissionNames)].slice(0,12);
   throw Error(code);
  }return secret;},300);
 if(report.missingConnectedPermission)throw Error('TEST_CONNECTED_BALANCE_FORBIDDEN');
 mark('temporary-app');
 root=fs.mkdtempSync(path.join(os.tmpdir(),'rio-commercial-sandbox-'));
 const uploads=path.join(root,'uploads');fs.mkdirSync(uploads);
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2y0AAAAASUVORK5CYII=','base64');
 const photos=['/uploads/synthetic-a.png','/uploads/synthetic-b.png'];
 for(const photo of photos)fs.writeFileSync(path.join(uploads,path.basename(photo)),png);
 for(const k of ['RAILWAY_ENVIRONMENT_ID','RAILWAY_PROJECT_ID','RAILWAY_SERVICE_ID','RAILWAY_VOLUME_MOUNT_PATH','PERSISTENT_DATA_DIR','RENTINORBIT_DB_PATH','DATABASE_URL'])delete process.env[k];
 Object.assign(process.env,{
  NODE_ENV:'test',DB_PATH:path.join(root,'commercial.sqlite'),UPLOADS_DIR:uploads,HOST:'127.0.0.1',PORT:'32897',
  APP_URL:base,PUBLIC_BASE_URL:base,SESSION_SECRET:randomBytes(32).toString('hex'),
  PRIVATE_TEST_ENABLED:'false',PRIVATE_TEST_REQUIRED:'false',PRIVATE_TEST_STORAGE_MODE:'',
  RENTINORBIT_LISTING_INTAKE_ONLY:'false',RENTINORBIT_CATALOG_ONLY:'false',RENTINORBIT_DEMO_PAYMENTS:'false',
  RENTINORBIT_COMMERCIAL_SANDBOX:'true',COMMERCIAL_SCT_RUNTIME_ENABLED:'false',COMMERCIAL_SCT_DEPOSIT_TEST:'true',COMMERCIAL_SCT_DAMAGE_SETTLEMENT_TEST:damageCase?'true':'false',CONNECT_ONBOARDING_ONLY_ENABLED:'false',
  RENTINORBIT_SCT_TEST_RUNTIME:'false',COMMERCIAL_CANCELLATION_REHEARSAL:'false',
  COMMERCIAL_SCT_POLICY_VERSION:'sct-a-15-85-v1',COMMERCIAL_STRIPE_PLATFORM_ACCOUNT_ID:platform,COMMERCIAL_SCT_STORAGE_ROOT:root,
  COMMISSION_ISSUANCE_ENABLED:'true',COMMISSION_NUMBERING_ACTIVATION_APPROVED:'false',
  RENTINORBIT_ISOLATED_RECOVERY_PROBE:'false',SCT_STRIPE_FEE_PAYER:'platform',PLATFORM_FEE_PERCENT:'15',
  DB_BACKUP_ENABLED:'false',BACKUP_SCHEDULER_ENABLED:'false',ENCRYPTED_BACKUP_SCHEDULER_ENABLED:'false',
  EMAIL_WORKER_ENABLED:'false',EMAIL_PROVIDER:'disabled',STRIPE_WEBHOOK_SECRET:secret,STRIPE_CONNECT_WEBHOOK_SECRET:''
 });
 fs.writeFileSync(path.join(root,'.rentinorbit-commercial.json'),JSON.stringify({
  version:1,purpose:'temporary-commercial-sandbox',platformAccount:platform,policy:'sct-a-15-85-v1'
 }));
 const d=await import('../db.js');db=d.db;assert.equal(db.name,process.env.DB_PATH);
 const password=randomBytes(24).toString('hex');
 const admin='admin@example.test',supplier='supplier@example.test',renter='renter@example.test';
 d.createAppUser({email:admin,password,role:'admin'});
 const commission=createCommissionCompletion({db,env:process.env});
 commission.approveSeries(commissionSeriesYear(new Date()),{unused:true});
 server=spawn(process.execPath,['server.js'],{stdio:'ignore'});
 await waitFor(async()=>{if(server.exitCode!==null)throw Error('TEST_SERVER_EXITED');return (await fetch(base+'/healthz').catch(()=>null))?.ok;},80);
 const session={};
 async function request(route,{email,data,expectStatus=200}={}){
  const response=await fetch(base+route,{method:data===undefined?'GET':'POST',headers:{
   ...(session[email]?{Cookie:session[email]}:{}),...(data===undefined?{}:{Origin:base,'Content-Type':'application/json'})
  },body:data===undefined?undefined:JSON.stringify(data)});
  const body=await response.json().catch(()=>null);
  if(response.status!==expectStatus){
   const detail=String(body?.code||body?.error||'');
   report.http={route,status:response.status,code:/^[A-Z][A-Z0-9_]{2,100}$/.test(detail)?detail:undefined,
    reason:/^(Invalid|Rental start|Start date|End date|Only |SQLITE|FOREIGN KEY|CHECK constraint|UNIQUE constraint|NOT NULL)/i.test(detail)
     ?detail.replace(/[^\p{L}\p{N} ._:-]/gu,'').slice(0,100):undefined};
   throw Error('TEST_HTTP_UNEXPECTED_STATUS');
  }
  const cookie=response.headers.get('set-cookie');if(email&&cookie)session[email]=cookie.split(';')[0];
  return body;
 }
 const accepted=terms=>({version:terms.version,answers:terms.statements.map(()=>true)});
 mark('accounts-and-listing');
 await request('/api/auth/login',{email:admin,data:{email:admin,password}});
 const accountRisk=accepted(await request('/api/supplier/account-risk-terms'));
 const registered=await request('/api/auth/register',{email:supplier,data:{email:supplier,password,role:'supplier',termsAccepted:true,supplierAccountRisk:accountRisk}});
 await request('/api/auth/register',{email:renter,data:{email:renter,password,role:'customer',termsAccepted:true,displayName:'Synthetic renter'}});
 // Fixture attaches the already verified Sandbox account to this disposable supplier.
 d.saveStripeConnection({userId:registered.user.userId,userEmail:supplier,stripeAccountId:recipient,connectApi:'v2_recipient_sct_test',transferCapabilityStatus:'active',requirements:[]});
 await request('/api/admin/sct-commercial/recipients',{email:admin,data:{email:supplier,accountId:recipient,entityType:'individual'}});
 await request('/api/supplier/trader-status',{email:supplier,data:{status:'private',confirmed:true}});
 const listingRiskConsent=accepted(await request('/api/supplier/listing-risk-terms',{email:supplier}));
 const {listing}=await request('/api/supplier/listings',{email:supplier,data:{listingRiskConsent,listing:{
  id:'sandbox-'+run,title:'Synthetic Sandbox rental',city:'Klaipėda',country:'LT',category:'tools',quantity:1,priceDay:100,deposit:5,photos
 }}});
 const queue=await request('/api/admin/listing-reviews',{email:admin});
 const review=queue.listings.find(item=>item.listingId===listing.id);assert.ok(review);
 await request('/api/admin/listings/'+listing.id+'/review',{email:admin,data:{status:'approved',revision:review.revision,photosReviewed:true}});
 mark('booking');
 const day=offset=>new Date(Date.now()+offset*86400000).toISOString().slice(0,10);
 const {booking}=await request('/api/rentals/bookings',{email:renter,data:{
  listingId:listing.id,startDate:day(1),endDate:day(2),rentalStartTime:'10:00',termsAccepted:true,quantity:1
 }});
 const id=booking.bookingId,route='/api/rentals/bookings/'+id;
 assert.equal(booking.orderValue,100);
 assert.equal(booking.securityDepositAmount,5);
 report.bookingId=id;
 const risk=await request(route+'/supplier-risk-consent',{email:supplier});
 await request(route+'/status',{email:supplier,data:{status:'confirmed',supplierRiskConsent:{...accepted(risk),digest:risk.digest}}});
 mark('deposit-authorization');
 const deposit=await request('/api/payments/deposit-intent',{email:renter,data:{bookingId:id}});
 const depositIntent=await stripe.paymentIntents.confirm(deposit.paymentIntentId,{payment_method:damageCase?'pm_card_bypassPending':'pm_card_visa',return_url:base+'/'});
 assert.equal(depositIntent.livemode,false);assert.equal(depositIntent.status,'requires_capture');
 assert.equal(depositIntent.amount_capturable,500);assert.equal(depositIntent.amount_received,0);
 const proof=await request('/api/payments/deposit-intent',{email:renter,data:{bookingId:id}});
 assert.equal(proof.paymentIntentId,depositIntent.id);assert.equal(proof.depositStatus,'authorized');
 mark('payment-webhook');
 const balance=()=>stripe.balance.retrieve({},{stripeAccount:recipient});
 const eur=b=>[...b.available,...b.pending].filter(x=>x.currency==='eur').reduce((sum,x)=>sum+x.amount,0);
 const before=eur(await balance());
 const intent=await request('/api/payments/create-intent',{email:renter,data:{bookingId:id}});
 const pi=await stripe.paymentIntents.confirm(intent.paymentIntentId,{payment_method:'pm_card_bypassPending',return_url:'https://rentinorbit.com/'});
 assert.equal(pi.livemode,false);assert.equal(pi.status,'succeeded');assert.equal(pi.amount,10000);
 report.paymentIntent=pi.id;
 const event=await waitFor(()=>{
  const processed=db.prepare("SELECT event_id FROM commercial_sct_events WHERE object_id=? AND status='processed'").get(pi.id);
  if(!processed&&db.prepare("SELECT 1 FROM webhook_events WHERE status='failed' AND json_extract(payload_json,'$.objectId')=?").get(pi.id))
   throw Error('VERIFIED_WEBHOOK_FAILED');
  return processed;
 },200);
 assert.equal(d.getRentalBookingById(id).paymentStatus,'paid');
 report.webhook=event.event_id;
 mark('agreements-pickup-return');
 for(const email of [renter,supplier])await request(route+'/agreement/accept',{email,data:{accepted:true}});
 const {code}=await request(route+'/transfer-code',{email:renter,data:{purpose:'pickup'}});
 const handover=await request(route+'/transfer-confirm',{email:supplier,data:{purpose:'pickup',code}});
 assert.equal(handover.booking.status,'active');
 if(damageCase){
  mark('damage-capture-transfer');
  const resolution='Synthetic reviewed damage amount for the isolated Stripe test.';
  await request(route+'/return-confirm',{email:supplier,data:{returnCondition:'damaged',returnNotes:resolution}});
  const captureRoute='/api/admin/bookings/'+id+'/deposit/capture';
  const decision={amount:2.5,resolution};
  await request(captureRoute,{email:admin,data:decision});
  await request(captureRoute,{email:admin,data:decision});
  const entry=await waitFor(()=>db.prepare('SELECT * FROM commercial_sct_damage_transfers WHERE booking_id=? AND transfer_id IS NOT NULL').get(id),320);
  const transfers=await stripe.transfers.list({transfer_group:'damage:'+id});
  assert.equal(transfers.has_more,false);assert.equal(transfers.data.length,1);
  assert.equal(transfers.data[0].id,entry.transfer_id);assert.equal(transfers.data[0].amount,250);
  assert.equal(transfers.data[0].livemode,false);assert.equal(transfers.data[0].destination,recipient);
  assert.equal(eur(await balance())-before,250);
  assert.equal((await stripe.transfers.list({transfer_group:id})).data.length,0);
  assert.equal(db.prepare('SELECT count(*) n FROM commission_documents WHERE booking_id=?').get(id).n,0);
  Object.assign(report,{result:'PASS',damageCents:entry.amount_cents,platformFeeCents:entry.fee_cents,damageTransfer:entry.transfer_id});
 }else{
 await request(route+'/return-confirm',{email:supplier,data:{returnCondition:'good'}});
 const first=await request(route+'/return-acceptance',{email:supplier,data:{condition:'good'}});
 assert.equal(first.bothAccepted,false);
 assert.equal((await stripe.transfers.list({transfer_group:id})).data.length,0);
 const second=await request(route+'/return-acceptance',{email:renter,data:{condition:'good'}});
 assert.equal(second.bothAccepted,true);
 mark('deposit-release');
 await waitFor(()=>d.getRentalBookingById(id).securityDepositStatus==='released',250);
 const released=await stripe.paymentIntents.retrieve(depositIntent.id);
 assert.equal(released.livemode,false);assert.equal(released.status,'canceled');assert.equal(released.amount_received,0);
 report.deposit={id:released.id,status:released.status,capturedCents:released.amount_received};
 mark('invoice-transfer');
 const transferCommand=await waitFor(()=>db.prepare("SELECT provider_id FROM commercial_sct_commands WHERE booking_id=? AND kind='transfer' AND status='done'").get(id),250);
 const [transfer]= (await stripe.transfers.list({transfer_group:id})).data;
 assert.equal(transfer.id,transferCommand.provider_id);
 assert.equal(transfer.livemode,false);assert.equal(transfer.amount,8500);assert.equal(transfer.destination,recipient);
 assert.equal(eur(await balance())-before,8500);
 const invoices=db.prepare("SELECT number,amount_cents FROM commission_documents WHERE booking_id=? AND kind='invoice'").all(id);
 assert.equal(invoices.length,1);assert.match(invoices[0].number,/^TEST-RIO-/);assert.equal(invoices[0].amount_cents,1500);
 const ledger=db.prepare('SELECT fee_payer,processor_fee_cents,supplier_transfer_cents FROM commercial_sct_enrollments WHERE booking_id=?').get(id);
 assert.equal(ledger.fee_payer,'platform');assert.equal(ledger.supplier_transfer_cents,8500);
 const final=d.getRentalBookingById(id);assert.equal(final.status,'returned');assert.equal(final.paymentStatus,'paid');
 assert.equal(final.payoutStatus,'transferred');
 await request(route+'/return-acceptance',{email:renter,data:{condition:'good'}});
 const transfers=await stripe.transfers.list({transfer_group:id});assert.equal(transfers.data.length,1);assert.equal(transfers.has_more,false);
 assert.equal(db.prepare("SELECT count(*) n FROM commission_documents WHERE booking_id=? AND kind='invoice'").get(id).n,1);
 Object.assign(report,{result:'PASS',transfer:transfer.id,invoice:invoices[0],ledger,bookingStatus:final.status,paymentStatus:final.paymentStatus,payoutStatus:final.payoutStatus});
 }
}catch(error){
 if(step==='payment-webhook'&&db?.open){
  report.webhookDiagnostics=db.prepare("SELECT event_type,status,error_message FROM webhook_events ORDER BY id DESC LIMIT 8").all()
   .map(e=>({type:e.event_type,status:e.status,
    code:String(e.error_message||'').match(/\b(?:SCT|COMMERCIAL)_[A-Z0-9_]{3,100}\b/)?.[0]
     ||String(e.error_message||'').match(/(?:no such (?:column|table): [a-z_]+|[a-z_]+ is not (?:defined|a function)|cannot read properties of (?:undefined|null) \(reading '[a-z_]+'\)|more_permissions_required|rak_[a-z_]+_(?:read|write)|stripe[a-z_]+_(?:read|write)|constraint failed)/i)?.[0]
     ||(/signature/i.test(e.error_message||'')?'SIGNATURE_ERROR':undefined)}));
  report.forwarderHttpStatuses=[...tail.matchAll(/\[(\d{3})\]\s+POST/g)].map(match=>Number(match[1]));
 }
 Object.assign(report,{result:'FAIL',step,code:error.code||(/^[A-Z0-9_]+$/.test(error.message)?error.message:error.name)});
 process.exitCode=1;
}finally{
 server?.kill();
 if(listener?.pid)try{process.kill(-listener.pid,'SIGTERM');}catch{}
 if(db?.open)db.close();
 if(root)fs.rmSync(root,{recursive:true,force:true});
 console.log(JSON.stringify(report));
}
