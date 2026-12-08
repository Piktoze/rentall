import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {installIsolatedRecoveryProbe} from './modules/isolated-recovery-probe.js';
import {productionConfigReport} from './config.js';
import {decodeResetMail} from './modules/password-recovery.js';

test('closed production uses two isolated password resets without accessing the application queue',async t=>{
 const disabled=['PRIVATE_TEST_ENABLED','PRIVATE_TEST_REQUIRED','RENTINORBIT_SCT_TEST_RUNTIME',
  'COMMERCIAL_SCT_RUNTIME_ENABLED','CONNECT_ONBOARDING_ONLY_ENABLED','RENTINORBIT_DEMO_PAYMENTS',
  'COMMISSION_ISSUANCE_ENABLED','COMMISSION_NUMBERING_ACTIVATION_APPROVED','BACKUP_SCHEDULER_ENABLED',
  'COMMERCIAL_SCT_LIVE_DEPOSIT_APPROVED','CONNECT_ACCOUNTS_V1_GENERAL_ENABLED',
  'RENTINORBIT_LIVE_WEBHOOK_PREFLIGHT','LISTING_INTAKE_INITIALIZE_APPROVED','LISTING_INTAKE_ADMIN_BOOTSTRAP_APPROVED'];
 const env={...Object.fromEntries(disabled.map(k=>[k,'false'])),
  RAILWAY_PROJECT_ID:'a9cc79be-565a-4b5b-a237-09d91977f68b',
  RAILWAY_SERVICE_ID:'dc5bb7ad-5e0c-4c52-81b1-4fe9700f7b77',
  RAILWAY_ENVIRONMENT_ID:'5ce2b6d5-82c4-44bd-a59b-7b479b1a91c6',
  RENTINORBIT_STAGING:'false',RENTINORBIT_LISTING_INTAKE_ONLY:'true',
  RENTINORBIT_PRODUCTION_RECOVERY_PROBE:'true',EMAIL_WORKER_ENABLED:'false',EMAIL_PROVIDER:'resend',
  RECOVERY_PROBE_RUN_ID:'a'.repeat(32),RECOVERY_PROBE_RECIPIENT:'fixture@example.test',
  RESEND_API_KEY:'synthetic',SESSION_SECRET:'synthetic-recovery-key-for-test-only-00000'};
 const workerCheck=values=>productionConfigReport({...values,NODE_ENV:'production'}).checks.find(c=>c.id==='email_worker');
 assert.equal(workerCheck(env).required,false);
 assert.equal(workerCheck({...env,RENTINORBIT_LISTING_INTAKE_ONLY:'false'}).required,true);
 const app=express(),mail=[];
 app.use(express.json({limit:'2kb'}));
 const options={app,env,deliver:async item=>{mail.push(item);return {provider:'resend',id:'fixture'};},limit:(_req,_res,next)=>next()};
 assert.throws(()=>installIsolatedRecoveryProbe({...options,env:{...env,EMAIL_WORKER_ENABLED:'true'},productionRole:'customer'}),/NOT_ISOLATED/);
 assert.equal(installIsolatedRecoveryProbe({...options,env:{...env,RENTINORBIT_PRODUCTION_RECOVERY_PROBE:'false'},productionRole:'customer'}),null);
 const probes=['customer','supplier'].map(productionRole=>installIsolatedRecoveryProbe({...options,productionRole}));
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
 t.after(()=>{server.close();for(const probe of probes)probe.close();});
 for(const probe of probes){await probe.send();await probe.send();}
 assert.equal(mail.length,2);
 assert.notEqual(mail[0].deliveryIdempotencyKey,mail[1].deliveryIdempotencyKey);
 const links=mail.map(item=>new URL(decodeResetMail(item.payload,env.SESSION_SECRET).url));
 const post=(path,token,origin)=>fetch('http://127.0.0.1:'+server.address().port+path+'/consume',{
  method:'POST',headers:{origin,'content-type':'application/json'},
  body:JSON.stringify({token,password:'SyntheticTestPassword123'})});
 for(let i=0;i<links.length;i++){
  const link=links[i],token=new URLSearchParams(link.hash.slice(1)).get('token');
  assert.equal(link.hostname,'rentall-production.up.railway.app');
  assert.equal((await post(link.pathname,token,'https://foreign.example.test')).status,403);
  assert.equal((await post(links[1-i].pathname,token,link.origin)).status,400);
  assert.equal((await post(link.pathname,token,link.origin)).status,200);
  assert.equal((await post(link.pathname,token,link.origin)).status,400);
 }
});
