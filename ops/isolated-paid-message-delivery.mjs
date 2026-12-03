import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {randomBytes} from 'node:crypto';

if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!=='Piktoze/rentall'||
   process.env.GITHUB_REF!=='refs/heads/staging/v203'||!/^re_[a-zA-Z0-9_]+$/.test(process.env.RESEND_API_KEY||''))
 throw Error('ISOLATED_RESEND_TEST_CREDENTIAL_REQUIRED');
const directory=fs.mkdtempSync(path.join(os.tmpdir(),'rio-paid-message-'));
const run=randomBytes(8).toString('hex');
const recipient='ieva.zalpyte+rio-message-'+run+'@gmail.com';
const sender='supplier@example.test';
const base='http://127.0.0.1:32898';
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let app,db,step='fixture';
try{
 const env={
  ...process.env,NODE_ENV:'test',DB_PATH:path.join(directory,'probe.sqlite'),UPLOADS_DIR:path.join(directory,'uploads'),
  HOST:'127.0.0.1',PORT:'32898',APP_URL:base,PUBLIC_BASE_URL:base,SESSION_SECRET:randomBytes(32).toString('hex'),
  PRIVATE_TEST_ENABLED:'false',PRIVATE_TEST_REQUIRED:'false',RENTINORBIT_LISTING_INTAKE_ONLY:'false',
  RENTINORBIT_CATALOG_ONLY:'false',RENTINORBIT_DEMO_PAYMENTS:'false',RENTALL_SEED_DEMO_USERS:'false',
  COMMERCIAL_SCT_RUNTIME_ENABLED:'false',RENTINORBIT_SCT_TEST_RUNTIME:'false',RENTINORBIT_COMMERCIAL_SANDBOX:'false',
  STRIPE_SECRET_KEY:'',STRIPE_WEBHOOK_SECRET:'',STRIPE_CONNECT_WEBHOOK_SECRET:'',DATABASE_URL:'',
  DB_BACKUP_ENABLED:'false',BACKUP_SCHEDULER_ENABLED:'false',ENCRYPTED_BACKUP_SCHEDULER_ENABLED:'false',
  EMAIL_PROVIDER:'resend',EMAIL_FROM:'RentInOrbit <info@rentinorbit.com>',EMAIL_WORKER_ENABLED:'true',EMAIL_MAX_ATTEMPTS:'1'
 };
 Object.assign(process.env,env);
 const d=await import('../db.js');db=d.db;assert.equal(db.name,env.DB_PATH);
 const password=randomBytes(24).toString('hex');
 d.createAppUser({email:sender,password,role:'supplier'});
 d.createAppUser({email:recipient,password,role:'customer'});
 const listingId='mail-'+run,bookingId='mail-booking-'+run;
 d.upsertRentalListing({listingId,ownerEmail:sender,title:'Synthetic paid message fixture',totalQuantity:1});
 const day=offset=>new Date(Date.now()+offset*86400000).toISOString().slice(0,10);
 d.createRentalBookingAtomic({bookingId,listingId,startDate:day(1),endDate:day(2),quantity:1,customerEmail:recipient,orderValue:10});
 d.updateRentalBookingStatus(bookingId,'confirmed');
 d.setBookingPaymentDetails({bookingId,paymentIntentId:'synthetic-'+run,paymentStatus:'paid',paymentProvider:'demo'});
 step='local-app';
 app=spawn(process.execPath,['server.js'],{env,stdio:'ignore'});
 let ready=false;
 for(let i=0;i<80;i++){
  const health=await fetch(base+'/healthz').catch(()=>null);
  if(health?.ok){ready=true;break;}
  if(app.exitCode!==null)break;
  await sleep(250);
 }
 assert.equal(ready,true);
 async function post(url,data,cookie){
  const res=await fetch(base+url,{method:'POST',headers:{Origin:base,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:JSON.stringify(data)});
  if(!res.ok)throw Error('HTTP_'+res.status);
  return {body:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
 }
 step='message';
 const {cookie}=await post('/api/auth/login',{email:sender,password});
 assert.ok(cookie);
 const {body:{conversation}}=await post('/api/conversations',{listingId,bookingId},cookie);
 assert.equal(conversation.canSend,true);
 const {body:{message}}=await post('/api/conversations/'+encodeURIComponent(conversation.conversationId)+'/messages',{body:'Sintetinė TEST žinutė. Tikro užsakymo nėra.',clientMessageId:run},cookie);
 step='resend';
 const lookup=db.prepare(`SELECT o.template_key,o.recipient,o.status,r.provider_id
  FROM email_outbox o LEFT JOIN email_delivery_receipts r ON r.outbox_id=o.id WHERE o.dedupe_key=?`);
 for(let i=0;i<80;i++){
  const row=lookup.get('rental-message:'+message.messageId);
  if(row?.provider_id){
   assert.equal(row.template_key,'rental_message_received');
   assert.equal(row.recipient,recipient);
   console.log(JSON.stringify({result:'RESEND_ACCEPTED',providerId:row.provider_id,run}));
   break;
  }
  if(i===79||row?.status==='failed')throw Error('RESEND_ACCEPTANCE_NOT_CONFIRMED');
  await sleep(500);
 }
}catch(error){
 console.error(JSON.stringify({result:'FAIL',step,code:/^(?:HTTP_\d+|RESEND_ACCEPTANCE_NOT_CONFIRMED)$/.test(error.message)?error.message:error.name}));
 process.exitCode=1;
}finally{
 if(app?.pid&&app.exitCode===null){app.kill();await new Promise(resolve=>{app.once('exit',resolve);setTimeout(resolve,2000).unref();});}
 if(db?.open)db.close();
 fs.rmSync(directory,{recursive:true,force:true});
}
