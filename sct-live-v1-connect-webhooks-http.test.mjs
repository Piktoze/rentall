import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,createHmac} from 'node:crypto';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawn} from 'node:child_process';
import net from 'node:net';
import Database from 'better-sqlite3';

test('real raw HTTP entry uses signed LIVE Connect readback and cannot admit financial events in the onboarding-only pilot',async t=>{
 const folder=mkdtempSync(join(tmpdir(),'rio-v1-hook-fixture-'));t.after(()=>rmSync(folder,{recursive:true,force:true}));
 const dbPath=join(folder,'fixture.sqlite');
 const supplier='USR-1796300000000-11aa22bb',email='fixture-supplier@example.invalid';
 const platform='acct_V1HttpFixturePlatform',recipient='acct_V1HttpFixtureRecipient';
 const connectSecret='whsec_connect_fixture_local_only',platformSecret='whsec_platform_fixture_local_only';
 const mockClientUrl=pathToFileURL(resolve('modules/commercial-sct-client.js')).href;
 const loader=join(folder,'mock-client.mjs');
 const providerAccount={id:recipient,country:'LT',business_type:'individual',details_submitted:true,payouts_enabled:true,
  requirements:{currently_due:[],past_due:[],pending_verification:[],disabled_reason:null},
  capabilities:{transfers:'active'},controller:{is_controller:true,stripe_dashboard:{type:'express'},
   fees:{payer:'application'},losses:{payments:'application'}},metadata:{rentinorbitUserId:supplier,
   platformAccount:platform,paymentFlow:'separate_charges_and_transfers',rentinorbitOnboardingApi:'v1'}};
 // The real Stripe SDK verifies raw bytes. The client cannot perform transport:
 // only the two explicit fixture readbacks exist; any other API call fails locally.
 const fakeClient=[
  "import Stripe from 'stripe';",
  "export const isCommercialStripeClient=()=>true;",
  "export function createCommercialStripeClient(key){",
  " const s=new Stripe(key,{httpClient:{getClientName:()=> 'synthetic-only',makeRequest:()=>{throw Error('Unexpected provider transport');}}});",
  " s.accounts.retrieve=async id=>{if(id===undefined)return {id:"+JSON.stringify(platform)+"};if(id!=="+JSON.stringify(recipient)+")throw Error('unknown account');return "+JSON.stringify(providerAccount)+";};",
  " s.accounts.listExternalAccounts=async()=>({has_more:false,data:[{id:'ba_Valid',object:'bank_account',default_for_currency:true,currency:'eur',status:'verified',available_payout_methods:['standard']}]});",
  " return s;}",
 ].join('\n');
 writeFileSync(loader,"import {registerHooks} from 'node:module';\nregisterHooks({load(url,context,next){"+
   " if(url==="+JSON.stringify(mockClientUrl)+")return {format:'module',source:"+JSON.stringify(fakeClient)+",shortCircuit:true};"+
   " return next(url,context);}});\n");
 const reserve=net.createServer();await new Promise(r=>reserve.listen(0,'127.0.0.1',r));
 const port=reserve.address().port;await new Promise(r=>reserve.close(r));
 const base='http://127.0.0.1:'+port;
 const access='localhost-only-fixture-password';
 const auth='Basic '+Buffer.from('rentinorbit:'+access).toString('base64');
 const env={PATH:process.env.PATH,HOME:process.env.HOME,NODE_ENV:'test',DB_PATH:dbPath,UPLOADS_DIR:join(folder,'uploads'),
  PORT:String(port),HOST:'127.0.0.1',APP_URL:base,PUBLIC_BASE_URL:base,RENTINORBIT_STAGING:'true',
  RENTINORBIT_LISTING_INTAKE_ONLY:'false',RENTINORBIT_PUBLIC_LISTING_INTAKE:'false',RENTINORBIT_CATALOG_ONLY:'false',
  RENTINORBIT_PUBLIC_CONNECT_ENABLED:'false',CONNECT_ONBOARDING_ONLY_ENABLED:'true',COMMERCIAL_SCT_RUNTIME_ENABLED:'false',
  RENTINORBIT_DEMO_PAYMENTS:'false',COMMISSION_ISSUANCE_ENABLED:'false',MAIL_PROBE_ENABLED:'false',
  EMAIL_WORKER_ENABLED:'false',BACKUP_SCHEDULER_ENABLED:'false',RENTINORBIT_LIVE_WEBHOOK_PREFLIGHT:'false',
  CONNECT_ACCOUNTS_V1_LIVE_ENABLED:'true',CONNECT_ACCOUNTS_V1_LIVE_SUPPLIER_ID:supplier,
  CONNECT_ONBOARDING_SECRET_KEY:'rk_live_synthetic_webhook_fixture_only',CONNECT_PLATFORM_ACCOUNT_ID:platform,
  CONNECT_ONBOARDING_ACCESS_SHA256:createHash('sha256').update(access).digest('hex'),
  STRIPE_WEBHOOK_SECRET:platformSecret,STRIPE_CONNECT_WEBHOOK_SECRET:connectSecret};
 const child=spawn(process.execPath,['--import',loader,'server.js'],{env,stdio:['ignore','pipe','pipe']});
 let logs='';child.stdout.on('data',v=>logs=(logs+v).slice(-6000));child.stderr.on('data',v=>logs=(logs+v).slice(-6000));
 t.after(async()=>{if(child.exitCode!==null)return;await new Promise(r=>{child.once('exit',r);child.kill();});});
 let started=false;
 for(let i=0;i<60;i++){
  if(child.exitCode!==null)break;
  try{if((await fetch(base+'/healthz')).ok){started=true;break;}}catch{}
  await new Promise(r=>setTimeout(r,75));
 }
 assert.equal(started,true,logs);
 const db=new Database(dbPath);t.after(()=>db.close());
 const past=new Date().toISOString();
 db.prepare("INSERT INTO app_users (user_id,email,password_salt,password_hash,role,created_at,updated_at) VALUES(?,?,?,?,'supplier',?,?)")
  .run(supplier,email,'fixture','fixture',past,past);
 db.prepare("INSERT INTO stripe_connections(user_id,user_email,stripe_account_id,created_at,updated_at,connect_api) VALUES(?,?,?,?,?,'v1_express_sct_live')")
  .run(supplier,email,recipient,past,past);
 db.exec('CREATE TABLE IF NOT EXISTS sct_supplier_onboarding(user_id TEXT PRIMARY KEY,user_email TEXT NOT NULL,'+
  'mode TEXT NOT NULL,platform_account TEXT NOT NULL,entity_type TEXT NOT NULL,payload TEXT NOT NULL,digest TEXT NOT NULL,'+
  'request_key TEXT NOT NULL UNIQUE,created_ms INTEGER NOT NULL,account_id TEXT UNIQUE,status TEXT NOT NULL)');
 const payload='{"fixture":true}';
 db.prepare("INSERT INTO sct_supplier_onboarding VALUES(?,?,'live',?,'individual',?,?,?,?,?,'created')")
  .run(supplier,email,platform,payload,createHash('sha256').update(payload).digest('hex'),
   'sct-recipient-accounts-v1:live:'+platform+':'+supplier+':v1',Date.now(),recipient);
 const good={id:'evt_V1ValidHttp',type:'account.updated',livemode:true,account:recipient,data:{object:{id:recipient,object:'account',payouts_enabled:false}}};
 async function post(e,secret=connectSecret){
  const body=JSON.stringify(e),ts=Math.floor(Date.now()/1000),sig=secret===null?null:createHmac('sha256',secret).update(ts+'.'+body).digest('hex');
  const res=await fetch(base+'/api/stripe/webhook',{method:'POST',headers:{'content-type':'application/json',
    ...(sig?{'stripe-signature':'t='+ts+',v1='+sig}:{})},body});
  return {status:res.status,text:await res.text()};
 }
 assert.equal((await post(good,null)).status,400);
 assert.equal((await post(good,platformSecret)).status,400);
 assert.equal((await post({...good,livemode:false})).status,400);
 assert.equal((await post({...good,id:'evt_WrongAccount',account:'acct_Unknown'})).status,403);
 assert.equal((await post({id:'evt_FinancialPlatform',type:'payment_intent.succeeded',livemode:true,
  data:{object:{id:'pi_fixture',object:'payment_intent'}}},platformSecret)).status,403);
 assert.equal((await post({id:'evt_FinancialConnect',type:'payment_intent.succeeded',livemode:true,account:recipient,
  data:{object:{id:'pi_fixture',object:'payment_intent'}}})).status,403);
 assert.equal(db.prepare('SELECT count(*) n FROM connect_v1_verified_events').get().n,0);
 const accepted=await post(good);assert.equal(accepted.status,200,accepted.text+' '+logs);
 assert.deepEqual(db.prepare('SELECT user_id,bank_payouts_ready FROM connect_v1_readiness').get(),{user_id:supplier,bank_payouts_ready:1});
 assert.equal(JSON.parse((await post(good)).text).duplicate,true);
 const maliciousReplay={...good,data:{object:{id:'acct_Other',object:'account'}}};
 assert.equal((await post(maliciousReplay)).status,400);
 assert.equal(db.prepare('SELECT count(*) n FROM connect_v1_verified_events').get().n,1);
 const financial=await fetch(base+'/api/payments/checkout',{method:'POST',headers:{authorization:auth}});
 assert.equal(financial.status,403);
 const cfg=await (await fetch(base+'/api/config',{headers:{authorization:auth}})).json();
 assert.equal(cfg.paymentProvider,'none');
});
