import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {createHash} from 'node:crypto';
import {listingIntakeAccess} from './modules/listing-intake-access.js';
const password='Synthetic-Only-Access-2026!x';
const env={RENTINORBIT_LISTING_INTAKE_ONLY:'true',LISTING_INTAKE_ACCESS_SHA256:createHash('sha256').update(password).digest('hex')};
test('private listing intake fails closed without a valid access hash',()=>{
 for(const hash of [undefined,'invalid','0'.repeat(64)])assert.throws(()=>listingIntakeAccess({...env,LISTING_INTAKE_ACCESS_SHA256:hash}),/LISTING_INTAKE_PRIVATE_ACCESS_REQUIRED/);
});
test('private intake exchanges a mailbox invitation once without opening a Basic challenge',async()=>{
 const app=express(),mail=[];
 const supplier='supplier@example.test';
 const config={...env,LISTING_INTAKE_SUPPLIER_ACCESS_HASHES_JSON:JSON.stringify({[supplier]:createHash('sha256').update('synthetic-invited-supplier').digest('hex')})};
 app.use(listingIntakeAccess(config,{send:async item=>mail.push(item)}));
 app.use((req,res)=>res.json({supplier:req.listingIntakeSupplierEmail??null}));
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 const base='http://127.0.0.1:'+server.address().port;
 const post=(path,data,origin='https://rentinorbit.com')=>fetch(base+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(data)});
 try{
  const anonymous=await fetch(base+'/',{redirect:'manual',headers:{Accept:'text/html'}});
  assert.equal(anonymous.status,303);
  assert.equal(anonymous.headers.get('location'),'/__invite');
  for(const path of ['/api/listings','/uploads/example.jpg','/api/auth/forgot-password']){
   const response=await fetch(base+path);
   assert.equal(response.status,403);
   assert.equal(response.headers.has('www-authenticate'),false);
  }
  assert.equal((await fetch(base+'/password-reset/complete')).status,200);
  assert.equal((await post('/__invite/request',{email:supplier},'https://example.test')).status,403);
  assert.equal((await post('/__invite/request',{email:'unknown@example.test'})).status,202);
  assert.equal(mail.length,0);
  assert.equal((await post('/__invite/request',{email:supplier})).status,202);
  assert.equal(mail.length,1);
  const token=new URLSearchParams(new URL(mail[0].payload.url).hash.slice(1)).get('token');
  const accepted=await post('/__invite/accept',{token});
  assert.equal(accepted.status,204);
  const cookie=accepted.headers.get('set-cookie');
  assert.match(cookie,/HttpOnly; Secure; SameSite=Lax/);
  assert.equal((await post('/__invite/accept',{token})).status,403);
  const allowed=await fetch(base+'/api/listings',{headers:{Cookie:cookie.split(';')[0]}});
  assert.deepEqual(await allowed.json(),{supplier});
 }finally{await new Promise(r=>server.close(r));}
});
test('disabled private listing access preserves existing flow',()=>{
 let hits=0;listingIntakeAccess({})({},null,()=>hits++);assert.equal(hits,1);
});

test('public intake admits registration and search but retains the financial API guard',async()=>{
 const {listingIntakeGuard}=await import('./modules/listing-intake-guard.js');
 const publicConfig={RENTINORBIT_PUBLIC_LISTING_INTAKE:'true',RENTINORBIT_LISTING_INTAKE_ONLY:'true',RENTINORBIT_CATALOG_ONLY:'false'};
 for(const override of [{RENTINORBIT_LISTING_INTAKE_ONLY:'false'},{RENTINORBIT_CATALOG_ONLY:'true'}])
  assert.throws(()=>listingIntakeAccess({...publicConfig,...override}),/PUBLIC_LISTING_INTAKE_MODE_CONFLICT/);
 const app=express();
 app.use(listingIntakeAccess(publicConfig));
 app.use('/api',listingIntakeGuard(true));
 app.use((_req,res)=>res.sendStatus(204));
 const server=app.listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 try{
  for(const [method,path] of [['GET','/'],['GET','/api/listings'],['POST','/api/auth/register'],['POST','/api/supplier/listings'],['POST','/api/admin/listings/synthetic/review']])
   assert.equal((await fetch(base+path,{method})).status,204,path);
  for(const path of ['/api/bookings','/api/stripe/webhook','/api/customer/bookings','/api/payments/create','/api/supplier/connect'])
   assert.equal((await fetch(base+path,{method:'POST'})).status,403,path);
 }finally{await new Promise(resolve=>server.close(resolve));}
});

test('accepted private invitation leaves legacy money routes blocked and recovery routes available',async t=>{
 const {listingIntakeGuard}=await import('./modules/listing-intake-guard.js');
 const app=express(), mail=[];
 app.use(listingIntakeAccess(env,{send:async item=>mail.push(item)}));
 app.use('/api',listingIntakeGuard(true));
 app.use((_req,res)=>res.sendStatus(204));
 const server=await new Promise(resolve=>{const running=app.listen(0,'127.0.0.1',()=>resolve(running));});
 t.after(()=>server.close());
 const base='http://127.0.0.1:'+server.address().port;
 const post=(route,body,cookie)=>fetch(base+route,{method:'POST',
  headers:{origin:'https://rentinorbit.com','content-type':'application/json',...(cookie?{cookie}:{})},body:JSON.stringify(body)});
 assert.equal((await post('/__invite/request',{email:'info@rentinorbit.com'})).status,202);
 assert.equal(mail.length,1);
 const token=new URLSearchParams(new URL(mail[0].payload.url).hash.slice(1)).get('token');
 const accepted=await post('/__invite/accept',{token});
 assert.equal(accepted.status,204);
 const cookie=accepted.headers.get('set-cookie').split(';')[0];
 for(const route of ['/api/payments/create-intent','/api/payments/deposit-intent','/api/payments/demo/confirm','/api/admin/bookings/RB-fixture/deposit/capture']){
  const result=await post(route,{},cookie);
  assert.equal(result.status,403,route);
  assert.equal((await result.json()).code,'LISTING_INTAKE_ONLY',route);
 }
 assert.equal((await post('/api/auth/forgot-password',{},cookie)).status,204);
 assert.equal((await post('/api/auth/reset-password',{},cookie)).status,204);
});

test('pinned production invitation stays on its Railway origin and rejects the staging origin',async t=>{
 const disabled=['PRIVATE_TEST_ENABLED','PRIVATE_TEST_REQUIRED','RENTINORBIT_SCT_TEST_RUNTIME',
  'COMMERCIAL_SCT_RUNTIME_ENABLED','CONNECT_ONBOARDING_ONLY_ENABLED','RENTINORBIT_DEMO_PAYMENTS',
  'COMMISSION_ISSUANCE_ENABLED','COMMISSION_NUMBERING_ACTIVATION_APPROVED','BACKUP_SCHEDULER_ENABLED',
  'COMMERCIAL_SCT_LIVE_DEPOSIT_APPROVED','CONNECT_ACCOUNTS_V1_GENERAL_ENABLED',
  'RENTINORBIT_LIVE_WEBHOOK_PREFLIGHT','LISTING_INTAKE_INITIALIZE_APPROVED','LISTING_INTAKE_ADMIN_BOOTSTRAP_APPROVED'];
 const configuration={...env,...Object.fromEntries(disabled.map(k=>[k,'false'])),
  RAILWAY_PROJECT_ID:'a9cc79be-565a-4b5b-a237-09d91977f68b',
  RAILWAY_SERVICE_ID:'dc5bb7ad-5e0c-4c52-81b1-4fe9700f7b77',
  RAILWAY_ENVIRONMENT_ID:'5ce2b6d5-82c4-44bd-a59b-7b479b1a91c6',RENTINORBIT_STAGING:'false'};
 const app=express(),mail=[];
 app.use(listingIntakeAccess(configuration,{send:async item=>mail.push(item)}));
 app.get('/',(_req,res)=>res.sendStatus(204));
 app.get('/password-reset',(_req,res)=>res.sendStatus(200));
 app.post('/api/auth/forgot-password',(_req,res)=>res.sendStatus(202));
 const server=await new Promise(resolve=>{const running=app.listen(0,'127.0.0.1',()=>resolve(running));});
 t.after(()=>server.close());
 const root='http://127.0.0.1:'+server.address().port;
 const origin='https://rentall-production.up.railway.app';
 const post=(path,body,source=origin)=>fetch(root+path,{method:'POST',
  headers:{origin:source,'content-type':'application/json'},body:JSON.stringify(body)});
 assert.equal((await fetch(root+'/password-reset',{redirect:'manual'})).status,200);
 assert.equal((await post('/api/auth/forgot-password',{})).status,202);
 assert.equal((await post('/api/auth/forgot-password',{},'https://rentinorbit.com')).status,403);
 assert.equal((await post('/api/auth/forgot-password',{},'')).status,403);
 assert.equal((await fetch(root+'/api/listings')).status,403);
 assert.equal((await post('/__invite/request',{email:'info@rentinorbit.com'},'https://rentinorbit.com')).status,403);
 assert.equal((await post('/__invite/request',{email:'info@rentinorbit.com'})).status,202);
 assert.equal(mail.length,1);
 const link=new URL(mail[0].payload.url);
 assert.equal(link.origin,origin);
 const token=new URLSearchParams(link.hash.slice(1)).get('token');
 const accepted=await post('/__invite/accept',{token});
 assert.equal(accepted.status,204);
 assert.equal((await fetch(root+'/',{headers:{cookie:accepted.headers.get('set-cookie').split(';')[0]}})).status,204);
});
