import http from 'node:http';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import crypto from 'node:crypto';
import {spawn} from 'node:child_process';import {once} from 'node:events';import assert from 'node:assert/strict';
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'rio-private-http-')),run=crypto.randomBytes(16).toString('hex');
const mailPath=path.join(temp,'mail.json'),hook=path.join(temp,'fetch.mjs');
// Provider double exists only in this disposable test process; deployed code has no mail bypass.
// Publish the synthetic mail atomically: existence must never expose partial JSON to the parent.
fs.writeFileSync(hook,`import http from 'node:http';import fs from 'node:fs';const real=globalThis.fetch;globalThis.fetch=(u,o)=>String(u)==='https://api.resend.com/emails'?(fs.writeFileSync(${JSON.stringify(mailPath+'.tmp')},o.body),fs.renameSync(${JSON.stringify(mailPath+'.tmp')},${JSON.stringify(mailPath)}),Promise.resolve(new Response(JSON.stringify({id:'11111111-1111-1111-1111-111111111111'}),{status:200}))):real(u,o);`);
const env={...process.env,NODE_ENV:'production',NODE_OPTIONS:'',HOST:'127.0.0.1',PORT:'32895',
 PRIVATE_TEST_ENABLED:'true',PRIVATE_TEST_REQUIRED:'true',PRIVATE_TEST_RUN_ID:run,PRIVATE_TEST_ALLOWED_EMAILS:'owner@example.test',PRIVATE_TEST_OWNER_EMAIL:'owner@example.test',PRIVATE_TEST_RECIPIENT_ID:'',
 RENTINORBIT_STAGING:'true',RENTINORBIT_CATALOG_ONLY:'false',RENTINORBIT_SCT_TEST_RUNTIME:'true',RENTINORBIT_DEMO_PAYMENTS:'false',
 DB_PATH:'/data/untouched.sqlite',DATABASE_URL:'',RENTINORBIT_DB_PATH:'',UPLOADS_DIR:'/data/untouched-uploads',RAILWAY_VOLUME_MOUNT_PATH:'/data',
 APP_URL:'https://rentinorbit.com',PUBLIC_BASE_URL:'https://rentinorbit.com',TRUST_PROXY_HOPS:'1',SESSION_SECRET:crypto.randomBytes(32).toString('hex'),
 SCT_STRIPE_FEE_PAYER:'platform',PLATFORM_FEE_PERCENT:'15',STRIPE_MODE:'test',STRIPE_SECRET_KEY:'sk_test_synthetic_placeholder_123456',STRIPE_PUBLISHABLE_KEY:'pk_test_synthetic_placeholder_123456',STRIPE_WEBHOOK_SECRET:'whsec_synthetic_placeholder_123456',STRIPE_CONNECT_WEBHOOK_SECRET:'whsec_synthetic_placeholder_123456',STRIPE_CONNECT_V2_PROVISIONING:'true',
 EMAIL_PROVIDER:'resend',EMAIL_FROM:'RentInOrbit <info@example.test>',RESEND_API_KEY:'re_synthetic_placeholder_123456',EMAIL_WORKER_ENABLED:'true',EMAIL_WORKER_TOKEN:crypto.randomBytes(32).toString('hex'),SUPPORT_EMAIL:'info@example.test',SMS_PROVIDER:'disabled',PUSH_PROVIDER:'disabled',MAPS_PROVIDER:'stub',
 ENCRYPTED_BACKUP_SCHEDULER_ENABLED:'false',DB_BACKUP_ENABLED:'false',BACKUP_SCHEDULER_ENABLED:'false',BACKUP_S3_ENABLED:'false',RENTINORBIT_ISOLATED_RECOVERY_PROBE:'false'};
const child=spawn(process.execPath,['--import',hook,'ops/start.js'],{env,stdio:['ignore','pipe','pipe']});let output='';child.stdout.on('data',x=>output+=x);child.stderr.on('data',x=>output+=x);
const base='http://127.0.0.1:32895';let cookie='';
const req=(p,{method='GET',body,headers={}}={})=>fetch(base+p,{method,headers:{Origin:env.APP_URL,'Content-Type':'application/json',cookie,...headers},...(body?{body:JSON.stringify(body)}:{}),redirect:'manual'});
try{
 let ready=false;for(let i=0;i<120;i++){if(child.exitCode!==null)throw Error(output);try{if((await req('/healthz')).status===200){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,50));}assert.ok(ready,output);
 assert.equal((await req('/api/listings')).status,401);assert.equal((await req('/app.js',{headers:{Accept:'application/json'}})).status,401);
 const challenge=await (await req('/__test-access/request',{method:'POST',body:{email:'owner@example.test'}})).json();
 for(let i=0;i<50&&!fs.existsSync(mailPath);i++)await new Promise(r=>setTimeout(r,20));
 const code=JSON.parse(fs.readFileSync(mailPath)).html.match(/<strong>(\d{8})<\/strong>/)[1];
 const access=await req('/__test-access/verify',{method:'POST',body:{challenge:challenge.challenge,code}});assert.equal(access.status,200);cookie=access.headers.get('set-cookie').split(';')[0];
 const root=await req('/');assert.equal(root.status,200);assert.ok(root.headers.get('content-security-policy').includes('https://connect.stripe.com'));
 const rootHtml=await root.text();assert.ok(rootHtml.includes('Privatus TEST'));assert.ok(rootHtml.includes('Užbaigti Stripe TEST sąlygas'));
 assert.equal((await req('/api/supplier/accounting/test-examples')).status,401);
 assert.equal((await req('/__test-access/stripe-recipient',{method:'POST',body:{}})).status,503);
 const registration=await req('/api/auth/register',{method:'POST',body:{email:'owner@example.test',password:'Synthetic-password-123456',displayName:'Synthetic owner',termsAccepted:true,role:'admin',supplierAccountRisk:{version:'rio-supplier-account-risk-lt-v1',answers:[true,true,true,true]}}});assert.equal(registration.status,200,await registration.clone().text());assert.equal((await registration.json()).user.role,'admin');
 const session=registration.headers.get('set-cookie');assert.ok(session.includes('Secure'));assert.ok(!session.includes('Domain='));cookie+='; '+session.split(';')[0];
 const examples=await req('/api/supplier/accounting/test-examples');assert.equal(examples.status,200);assert.equal((await examples.json()).documents.length,2);
 for(const kind of ['invoice','credit']){const pdf=await req('/api/supplier/accounting/test-examples/'+kind+'.pdf');assert.equal(pdf.status,200);assert.ok(pdf.headers.get('content-type').includes('application/pdf'));assert.ok(pdf.headers.get('content-disposition').includes('TEST-RIO-2026-00000'));assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0,5).toString(),'%PDF-');}

 const ownedBase='/api/supplier/commission-documents';
 assert.deepEqual((await (await req(ownedBase)).json()).documents,[]);
 const ownedOrder=await (await req(ownedBase+'/test-order',{method:'POST',body:{}})).json();
 assert.equal(ownedOrder.documents.length,2);assert.equal(ownedOrder.booking.stripeOperationsPerformed,false);
 for(const document of ownedOrder.documents){assert.equal((await req(document.url)).status,200);}
 assert.equal((await (await req('/api/auth/me')).json()).user.role,'admin');
 const normal=await req('/api/auth/register',{method:'POST',body:{email:'renter@example.test',password:'Synthetic-password-123456',termsAccepted:true,role:'admin',supplierAccountRisk:{version:'rio-supplier-account-risk-lt-v1',answers:[true,true,true,true]}}});assert.equal(normal.status,200);assert.equal((await normal.json()).user.role,'supplier');
 const otherCookie=cookie.split(';')[0]+'; '+normal.headers.get('set-cookie').split(';')[0];
 for(const document of ownedOrder.documents)assert.equal((await req(document.url,{headers:{cookie:otherCookie}})).status,404);
 assert.deepEqual((await (await req(ownedBase,{headers:{cookie:otherCookie}})).json()).documents,[]);
 assert.equal((await req('/api/listings')).status,200);assert.equal((await req('/app.js')).status,200);
 const readiness=await (await req('/api/readiness')).json();assert.equal(readiness.database.persistent,false);
 assert.equal((await req('/api/auth/forgot-password',{method:'POST',body:{email:'owner@example.test'}})).status,202);
 const {default:Database}=await import('better-sqlite3');const db=new Database(path.join(os.tmpdir(),'rentinorbit-private-test',run,'test.sqlite'),{readonly:true});
 assert.equal(db.prepare("SELECT count(*) n FROM app_users WHERE email IN ('demo@rentinorbit.test','admin@rentinorbit.test')").get().n,0);
 const payload=JSON.parse(db.prepare("SELECT payload_json FROM email_outbox WHERE template_key='password_reset'").get().payload_json);
 const {decodeResetMail}=await import('./modules/password-recovery.js');const recoveryUrl=new URL(decodeResetMail(payload,env.SESSION_SECRET).url);
 assert.equal(recoveryUrl.origin,'https://rentinorbit.com');
 assert.equal(recoveryUrl.pathname,'/password-reset/complete');db.close();
 assert.equal((await req(recoveryUrl.pathname,{headers:{cookie:''}})).status,200);
 assert.equal((await req('/password-reset.js',{headers:{cookie:''}})).status,200);
 assert.equal((await req('/api/auth/forgot-password',{method:'POST',headers:{cookie:''},body:{email:'owner@example.test'}})).status,401);
 const resetBody={token:new URLSearchParams(recoveryUrl.hash.slice(1)).get('token'),password:'New-synthetic-owner-password'};
 const reset=()=>req('/api/auth/reset-password',{method:'POST',headers:{cookie:''},body:resetBody});
 assert.equal((await reset()).status,200);
 const replay=await reset(); assert.equal(replay.status,400);assert.equal((await replay.json()).code,'RESET_LINK_INVALID');
 const redirect=host=>new Promise((resolve,reject)=>{http.get(base+'/?probe=1',{headers:{host}},r=>{r.resume();resolve(r.headers.location);}).on('error',reject);});
 for(const host of ['www.rentinorbit.com','rentall-staging.up.railway.app'])assert.equal(await redirect(host),'https://rentinorbit.com/?probe=1');
 assert.ok(!output.includes(code));assert.ok(!output.includes('sqlite busy'));
 console.log('PASS private production HTTP: isolated DB/uploads, no demo seeds, OTP gate, full app, owner bootstrap, role escalation blocked, Secure session, canonical hosts, own-domain reset URL');
}finally{child.kill('SIGTERM');if(child.exitCode===null)await once(child,'exit');fs.rmSync(path.join(os.tmpdir(),'rentinorbit-private-test',run),{recursive:true,force:true});fs.rmSync(temp,{recursive:true,force:true});}
