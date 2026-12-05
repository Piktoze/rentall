import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import https from 'node:https';
import {createHash} from 'node:crypto';

http.request=https.request=globalThis.fetch=()=>assert.fail('Network forbidden in isolated general v1 test');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'rio-general-commercial-v1-'));
const platform='acct_generalPlatform',recipient='acct_generalRecipient',key='sk_live_synthetic_test_general_never_sent';
const api='v1_express_sct_live',email='general-owner@example.test';
fs.writeFileSync(path.join(root,'.rentinorbit-commercial.json'),JSON.stringify({
 version:1,purpose:'fresh-commercial-live',platformAccount:platform,policy:'sct-a-15-85-v1'
}));
for(const k of ['DATABASE_URL','RENTINORBIT_DB_PATH','RAILWAY_ENVIRONMENT_ID','RAILWAY_PROJECT_ID','RAILWAY_SERVICE_ID','RAILWAY_VOLUME_MOUNT_PATH'])
 delete process.env[k];
Object.assign(process.env,{NODE_ENV:'test',DB_PATH:path.join(root,'commercial.sqlite'),PRIVATE_TEST_ENABLED:'false'});
const d=await import('./db.js');
const {createCommercialStripeClient}=await import('./modules/commercial-sct-client.js');
const {createCommercialSctRuntime}=await import('./modules/commercial-sct-runtime.js');
const env={NODE_ENV:'test',STRIPE_MODE:'live',PRIVATE_TEST_ENABLED:'false',COMMERCIAL_SCT_RUNTIME_ENABLED:'true',
 COMMERCIAL_SCT_POLICY_VERSION:'sct-a-15-85-v1',COMMERCIAL_STRIPE_PLATFORM_ACCOUNT_ID:platform,COMMERCIAL_SCT_STORAGE_ROOT:root,
 STRIPE_SECRET_KEY:key,RENTINORBIT_SCT_TEST_RUNTIME:'false',SCT_STRIPE_FEE_PAYER:'platform',COMMISSION_ISSUANCE_ENABLED:'true',
 CONNECT_ACCOUNTS_V1_GENERAL_ENABLED:'true',CONNECT_ACCOUNTS_V1_LIVE_ENABLED:'false'};

test('general v1 can only feed independent commercial execution with an owner-bound, fully ready recipient',async t=>{
 t.after(()=>{d.closeDatabase();fs.rmSync(root,{recursive:true,force:true});});
 d.createAppUser({email,password:'SyntheticOwnerPasswordOnly',role:'supplier'});
 const uid=d.db.prepare('SELECT user_id FROM app_users WHERE email=?').get(email).user_id;
 d.saveStripeConnection({userId:uid,userEmail:email,stripeAccountId:recipient,connectApi:api,transferCapabilityStatus:'active',requirements:[]});
 d.db.exec(`CREATE TABLE sct_supplier_onboarding(user_id TEXT PRIMARY KEY,user_email TEXT NOT NULL,mode TEXT NOT NULL,
  platform_account TEXT NOT NULL,entity_type TEXT NOT NULL,payload TEXT NOT NULL,digest TEXT NOT NULL,
  request_key TEXT NOT NULL UNIQUE,created_ms INTEGER NOT NULL,account_id TEXT UNIQUE,status TEXT NOT NULL)`);
 const payload=JSON.stringify({business_type:'individual'});
 d.db.prepare("INSERT INTO sct_supplier_onboarding VALUES(?,?,?,?,?,?,?,?,?,?, 'created')").run(
  uid,email,'live',platform,'individual',payload,createHash('sha256').update(payload).digest('hex'),
  `sct-recipient-accounts-v1:live:${platform}:${uid}:v1`,Date.now(),recipient);
 const stripe=createCommercialStripeClient(key);
 let reads=0, bank=null;
 const account={id:recipient,object:'account',type:'none',country:'LT',default_currency:'eur',business_type:'individual',
  controller:{is_controller:true,stripe_dashboard:{type:'express'},fees:{payer:'application'},losses:{payments:'application'}},
  metadata:{rentinorbitUserId:'different-owner',platformAccount:platform,paymentFlow:'separate_charges_and_transfers',rentinorbitOnboardingApi:'v1'},
  requirements:{currently_due:[],past_due:[],pending_verification:[],errors:[]},
  capabilities:{transfers:'active'},details_submitted:true,payouts_enabled:true};
 stripe.accounts.retrieve=async id=>{reads++;if(id===undefined)return {id:platform,charges_enabled:true,payouts_enabled:true,
  details_submitted:true,capabilities:{card_payments:'active'},requirements:{currently_due:[],past_due:[]}};assert.equal(id,recipient);return account;};
 stripe.accounts.listExternalAccounts=async id=>{assert.equal(id,recipient);return {data:bank?[bank]:[],has_more:false};};
 const options={db:d.db,stripe,env};
 await assert.rejects(createCommercialSctRuntime({...options,env:{...env,COMMERCIAL_SCT_RUNTIME_ENABLED:'false'}}),
  {code:'COMMERCIAL_EXECUTION_NOT_APPROVED'});
 assert.equal(reads,0);
 const runtime=await createCommercialSctRuntime(options);
 const register=()=>runtime.registerRecipient(email,recipient,'individual',api);
 await assert.rejects(register(),{code:'SCT_ONBOARDING_PROVIDER_BINDING_MISMATCH'});
 account.metadata.rentinorbitUserId=uid;
 await assert.rejects(register(),{code:'COMMERCIAL_LIVE_EXPRESS_V1_RECIPIENT_NOT_READY'});
 assert.throws(()=>runtime.newBookingRecipient(email),{code:'SCT_VERIFIED_RECIPIENT_REQUIRED'});
 bank={object:'bank_account',currency:'eur',default_for_currency:true,status:'verified',available_payout_methods:['standard']};
 assert.equal((await register()).status,'live_recipient_verified');
 assert.equal(runtime.newBookingRecipient(email).connect_api,api);
});
