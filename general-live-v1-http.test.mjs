import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {liveV1GeneralConnectConfig,liveV1GeneralConnectAccess} from './modules/public-connect-pilot.js';
import {listingIntakeGuard} from './modules/listing-intake-guard.js';
import {createHmac} from 'node:crypto';
import Stripe from 'stripe';
import {liveWebhookPreflight} from './modules/live-webhook-preflight.js';

const origin='https://supplier.example.invalid';
const env={
 CONNECT_ACCOUNTS_V1_GENERAL_ENABLED:'true',RENTINORBIT_STAGING:'true',RENTINORBIT_PUBLIC_LISTING_INTAKE:'true',
 RENTINORBIT_LISTING_INTAKE_ONLY:'true',CONNECT_ONBOARDING_ONLY_ENABLED:'false',COMMERCIAL_SCT_RUNTIME_ENABLED:'false',
 RENTINORBIT_DEMO_PAYMENTS:'false',COMMISSION_ISSUANCE_ENABLED:'false',RENTINORBIT_LIVE_WEBHOOK_PREFLIGHT:'true',
 CONNECT_ONBOARDING_SECRET_KEY:'rk_live_synthetic_only',CONNECT_PLATFORM_ACCOUNT_ID:'acct_Fixture',
 STRIPE_LIVE_PREFLIGHT_CONNECT_SECRET:'whsec_connect_synthetic_only',STRIPE_LIVE_PREFLIGHT_PLATFORM_SECRET:'whsec_platform_synthetic_only'
};

test('general LIVE configuration fails closed for mixed modes and verifies the dedicated webhook secret',()=>{
 assert.equal(liveV1GeneralConnectConfig({...env,CONNECT_ACCOUNTS_V1_GENERAL_ENABLED:'false'}),null);
 assert.equal(liveV1GeneralConnectConfig(env).registrationOnly,true);
 for(const conflict of [{COMMISSION_ISSUANCE_ENABLED:'true'},{COMMERCIAL_SCT_RUNTIME_ENABLED:'true'},
  {CONNECT_ACCOUNTS_V1_LIVE_ENABLED:'true'},{CONNECT_ONBOARDING_ONLY_ENABLED:'true'},{RENTINORBIT_DEMO_PAYMENTS:'true'},
  {CONNECT_ONBOARDING_SECRET_KEY:'sk_live_synthetic_unrestricted'}, {STRIPE_LIVE_PREFLIGHT_CONNECT_SECRET:env.STRIPE_LIVE_PREFLIGHT_PLATFORM_SECRET}])
  assert.throws(()=>liveV1GeneralConnectConfig({...env,...conflict}),/LIVE_V1_GENERAL_CONNECT_/);
 assert.throws(()=>liveV1GeneralConnectConfig({...env,RENTINORBIT_LISTING_INTAKE_ONLY:'false'}),/AUTHORIZED_COMMERCIAL_RUNTIME/);
 assert.equal(liveV1GeneralConnectConfig({...env,RENTINORBIT_LIVE_WEBHOOK_PREFLIGHT:'false',
  STRIPE_CONNECT_WEBHOOK_SECRET:'whsec_connect_synthetic_only',RENTINORBIT_LISTING_INTAKE_ONLY:'false',
  COMMERCIAL_SCT_RUNTIME_ENABLED:'true',STRIPE_MODE:'live',COMMERCIAL_STRIPE_PLATFORM_ACCOUNT_ID:'acct_Fixture'}).registrationOnly,false);
});

test('general LIVE HTTP gate has no identity allowlist, requires consent and same-origin writes, and leaves checkout closed',async t=>{
 const config=liveV1GeneralConnectConfig(env), app=express(), intents=[];
 const principals={
  'a':{userId:'arbitrary-supplier-a',email:'a@example.invalid',role:'supplier'},
  'b':{userId:'arbitrary-supplier-b',email:'b@example.invalid',role:'supplier'},
  'renter':{userId:'renter',email:'renter@example.invalid',role:'customer'},
  'admin':{userId:'admin',email:'admin@example.invalid',role:'admin'},
  'noConsent':{userId:'noConsent',email:'noConsent@example.invalid',role:'supplier'}
 };
 app.use('/api',(req,res,next)=>{
  const access=liveV1GeneralConnectAccess({config,req,user:principals[req.get('x-fixture-session')],origin,riskAccepted:u=>u.userId!=='noConsent'});
  if(!access)return listingIntakeGuard(true)(req,res,next);
  if(access.code)return res.status(access.status).json({code:access.code});
  if(access.status!==200)return res.sendStatus(access.status);
  intents.push(req.method+' '+req.path);res.sendStatus(200);
 });
 const server=await new Promise(r=>{const s=app.listen(0,'127.0.0.1',()=>r(s));});
 t.after(()=>server.close());
 const url='http://127.0.0.1:'+server.address().port+'/api';
 const ask=(path,who,method='GET',dest=origin)=>fetch(url+path,{method,headers:{
  ...(who?{'x-fixture-session':who}:{}),...(method==='POST'?{'origin':dest,'content-type':'application/json'}:{})},
  ...(method==='POST'?{body:'{}'}:{})});
 assert.equal((await ask('/stripe/connect/status')).status,401);
 assert.equal((await ask('/stripe/connect/status','renter')).status,403);
 assert.equal((await ask('/stripe/connect/status','admin')).status,403);
 assert.equal((await ask('/stripe/connect/create-account','a','POST','https://foreign.example.invalid')).status,403);
 assert.equal((await ask('/stripe/connect/create-account','noConsent','POST')).status,409);
 for(const method of ['create-account','hosted-onboarding-link','login-link'])for(const who of ['a','b'])
  assert.equal((await ask('/stripe/connect/'+method,who,'POST')).status,200);
 assert.equal((await ask('/stripe/connect/onboarding-link','a','POST')).status,403);
 assert.equal((await ask('/payments/checkout','a','POST')).status,403);
 assert.equal((await ask('/rentals/book','a','POST')).status,403);
 assert.equal(intents.length,6);
});

test('both synthetic webhook secrets remain distinct; platform preflight is observational',()=>{
 const cfg=liveV1GeneralConnectConfig(env);
 const dispatch=liveWebhookPreflight(env);
 const event={id:'evt_FixturePayment',type:'payment_intent.succeeded',livemode:true,data:{object:{id:'pi_fixture'}}};
 const body=JSON.stringify(event),ts=Math.floor(Date.now()/1000),sign=secret=>'t='+ts+',v1='+createHmac('sha256',secret).update(ts+'.'+body).digest('hex');
 assert.throws(()=>Stripe.webhooks.constructEvent(body,sign(env.STRIPE_LIVE_PREFLIGHT_PLATFORM_SECRET),cfg.connectSecret));
 const res={set(){return this;},sendStatus(status){this.status=status;return this;},json(data){this.data=data;return this;}};
 dispatch({body,get:()=>sign(env.STRIPE_LIVE_PREFLIGHT_PLATFORM_SECRET)},res);
 assert.deepEqual(res.data,{received:true,preflight:true});
});
