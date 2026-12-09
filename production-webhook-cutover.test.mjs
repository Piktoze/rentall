import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import Database from 'better-sqlite3';
import Stripe from 'stripe';
import {createCutoverReceiptStore,liveWebhookPreflight,productionWebhookCutover} from './modules/live-webhook-preflight.js';

const disabled=['PRIVATE_TEST_ENABLED','PRIVATE_TEST_REQUIRED','RENTINORBIT_SCT_TEST_RUNTIME',
 'COMMERCIAL_SCT_RUNTIME_ENABLED','CONNECT_ONBOARDING_ONLY_ENABLED','RENTINORBIT_DEMO_PAYMENTS',
 'COMMISSION_ISSUANCE_ENABLED','COMMISSION_NUMBERING_ACTIVATION_APPROVED','BACKUP_SCHEDULER_ENABLED',
 'COMMERCIAL_SCT_LIVE_DEPOSIT_APPROVED','CONNECT_ACCOUNTS_V1_GENERAL_ENABLED',
 'LISTING_INTAKE_INITIALIZE_APPROVED','LISTING_INTAKE_ADMIN_BOOTSTRAP_APPROVED','EMAIL_WORKER_ENABLED'];
const env={...Object.fromEntries(disabled.map(k=>[k,'false'])),
 RAILWAY_PROJECT_ID:'a9cc79be-565a-4b5b-a237-09d91977f68b',
 RAILWAY_SERVICE_ID:'dc5bb7ad-5e0c-4c52-81b1-4fe9700f7b77',
 RAILWAY_ENVIRONMENT_ID:'5ce2b6d5-82c4-44bd-a59b-7b479b1a91c6',RENTINORBIT_STAGING:'false',
 RENTINORBIT_LISTING_INTAKE_ONLY:'true',RENTINORBIT_PUBLIC_LISTING_INTAKE:'true',
 RENTINORBIT_CATALOG_ONLY:'false',RENTINORBIT_LIVE_WEBHOOK_PREFLIGHT:'true',
 APP_URL:'https://rentinorbit.com',PUBLIC_BASE_URL:'https://rentinorbit.com',
 STRIPE_WEBHOOK_SECRET:'whsec_platformSynthetic',STRIPE_CONNECT_WEBHOOK_SECRET:'whsec_connectSynthetic'};

test('public cutover receipts are scoped, signed, durable across restart and deduplicated',async()=>{
 assert.equal(productionWebhookCutover(env),true);
 for(const key of ['COMMERCIAL_SCT_RUNTIME_ENABLED','COMMISSION_ISSUANCE_ENABLED','EMAIL_WORKER_ENABLED'])
  assert.throws(()=>liveWebhookPreflight({...env,[key]:'true'}),/NONFINANCIAL_INTAKE/);
 const root=mkdtempSync(join(tmpdir(),'rio-webhook-cutover-'));
 let db=new Database(join(root,'fixture.sqlite'));
 const deliver=async(event,secret)=>{
  const body=JSON.stringify(event);
  const header=Stripe.webhooks.generateTestHeaderString({payload:body,secret});
  const response={set(){},sendStatus(status){this.status=status;},status(status){this.statusCode=status;return this;},json(data){this.data=data;}};
  await liveWebhookPreflight(env,{record:createCutoverReceiptStore(db,"synthetic-cutover-recovery-secret-1234567")})({body,get:()=>header},response);
  return response;
 };
 const platform={id:'evt_fixturePlatform',type:'refund.created',livemode:true,data:{object:{}}};
 const connect={id:'evt_fixtureConnect',type:'account.updated',account:'acct_fixture',livemode:true,data:{object:{}}};
 try{
  assert.equal((await deliver(platform,env.STRIPE_CONNECT_WEBHOOK_SECRET)).status,400);
  const accepted=await deliver(platform,env.STRIPE_WEBHOOK_SECRET);
  assert.equal(accepted.statusCode,503);
  assert.deepEqual(accepted.data,{received:true,preflight:true,duplicate:false,processingDeferred:true});
  assert.equal((await deliver(connect,env.STRIPE_CONNECT_WEBHOOK_SECRET)).data.duplicate,false);
  db.close();
  db=new Database(join(root,'fixture.sqlite'));
  assert.equal((await deliver(platform,env.STRIPE_WEBHOOK_SECRET)).data.duplicate,true);
  assert.equal((await deliver(connect,env.STRIPE_CONNECT_WEBHOOK_SECRET)).data.duplicate,true);
  assert.ok(db.prepare('SELECT sealed_payload FROM commercial_cutover_webhook_receipts').all()
    .every(row=>row.sealed_payload.split('.').length===3&&!row.sealed_payload.includes('evt_fixture')));
  assert.equal(db.prepare('SELECT count(*) AS count FROM commercial_cutover_webhook_receipts').get().count,2);
 }finally{db.close();rmSync(root,{recursive:true,force:true});}
});
