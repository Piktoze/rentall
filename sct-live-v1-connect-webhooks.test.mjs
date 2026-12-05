import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import Database from 'better-sqlite3';
import {createLiveV1ConnectWebhookHandler} from './modules/connect-v1-webhooks.js';

const platform='acct_V1WebhookFixturePlatform',recipient='acct_V1WebhookFixtureRecipient';
const supplier='fixture-supplier',email='supplier@example.invalid';
const event=(suffix,type='account.updated',object={id:recipient,object:'account'})=>({
 id:'evt_'+suffix,type,livemode:true,account:recipient,data:{object}
});
function fixture(t){
 const db=new Database(':memory:');t.after(()=>db.close());
 db.exec('CREATE TABLE app_users(user_id TEXT PRIMARY KEY,email TEXT,role TEXT);'+
  'CREATE TABLE stripe_connections(user_id TEXT,user_email TEXT,stripe_account_id TEXT,connect_api TEXT);'+
  'CREATE TABLE sct_supplier_onboarding(user_id TEXT,user_email TEXT,mode TEXT,platform_account TEXT,'+
    'entity_type TEXT,payload TEXT,digest TEXT,request_key TEXT,account_id TEXT);');
 db.prepare("INSERT INTO app_users VALUES(?,?,'supplier')").run(supplier,email);
 db.prepare("INSERT INTO stripe_connections VALUES(?,?,?,'v1_express_sct_live')").run(supplier,email,recipient);
 const payload='{"fixture":true}';
 db.prepare("INSERT INTO sct_supplier_onboarding VALUES(?,?,'live',?,'individual',?,?,?,?)")
  .run(supplier,email,platform,payload,createHash('sha256').update(payload).digest('hex'),
   'sct-recipient-accounts-v1:live:'+platform+':'+supplier+':v1',recipient);
 const requirements={currently_due:[],past_due:[],pending_verification:[],disabled_reason:null};
 const provider={
  platform:{id:platform,livemode:true},account:{id:recipient,country:'LT',business_type:'individual',
   details_submitted:true,payouts_enabled:true,requirements,capabilities:{transfers:'active'},controller:{
    is_controller:true,stripe_dashboard:{type:'express'},fees:{payer:'application'},losses:{payments:'application'}
   },metadata:{rentinorbitUserId:supplier,platformAccount:platform,paymentFlow:'separate_charges_and_transfers',rentinorbitOnboardingApi:'v1'}},
  banks:{has_more:false,data:[{id:'ba_Valid',object:'bank_account',default_for_currency:true,currency:'eur',status:'verified',available_payout_methods:['standard']}]},
  payout:{id:'po_Verified',object:'payout',livemode:true,currency:'eur',amount:8500,status:'failed'},calls:[]
 };
 const stripe={accounts:{
  retrieve:async id=>{provider.calls.push(['retrieve',id]);return id?provider.account:provider.platform;},
  listExternalAccounts:async (...args)=>{provider.calls.push(['bank',...args]);return provider.banks;}
 },payouts:{retrieve:async (...args)=>{provider.calls.push(['payout',...args]);return provider.payout;}}};
 return {db,provider,handle:createLiveV1ConnectWebhookHandler({db,stripe,platformAccount:platform})};
}

test('verified account/bank events write current provider state, never the signed body state',async t=>{
 const {db,provider,handle}=fixture(t);
 assert.deepEqual(await handle(event('Initial','account.updated',{id:recipient,object:'account',payouts_enabled:false,
  metadata:{secret:'private snapshot field'}})),{handled:true,duplicate:false});
 assert.deepEqual(db.prepare('SELECT user_id,recipient_transfers_ready,bank_payouts_ready FROM connect_v1_readiness').get(),{
  user_id:supplier,recipient_transfers_ready:1,bank_payouts_ready:1
 });
 assert.equal(Object.values(db.prepare('SELECT * FROM connect_v1_verified_events').get()).includes('private snapshot field'),false);
 const previousReads=provider.calls.length;
 assert.deepEqual(await handle(event('Initial')),{handled:true,duplicate:true});
 assert.equal(provider.calls.length,previousReads);
 await assert.rejects(()=>handle(event('Initial','account.external_account.updated',{id:'ba_Valid',object:'bank_account'})),{code:'CONNECT_V1_WEBHOOK_EVENT_ID_CONFLICT'});
 provider.banks.data=[];
 await handle(event('Removed','account.external_account.deleted',{id:'ba_Valid',object:'bank_account',account:recipient}));
 assert.deepEqual(db.prepare('SELECT user_id,recipient_transfers_ready,bank_payouts_ready FROM connect_v1_readiness').get(),{
  user_id:supplier,recipient_transfers_ready:1,bank_payouts_ready:0
 });
});

test('rejects wrong mode, object, local owner, platform, or provider owner without state mutations',async t=>{
 const {db,provider,handle}=fixture(t);
 await assert.rejects(()=>handle({...event('WrongMode'),livemode:false}),{code:'CONNECT_V1_WEBHOOK_SOURCE_MISMATCH'});
 await assert.rejects(()=>handle(event('WrongAccount','account.updated',{id:'acct_NotCurrent',object:'account'})),{code:'CONNECT_V1_WEBHOOK_OBJECT_MISMATCH'});
 assert.deepEqual(await handle({...event('Unknown'),account:'acct_Unknown'}),{handled:false});
 db.prepare('UPDATE stripe_connections SET user_id=?').run('another-supplier');
 await assert.rejects(()=>handle(event('WrongOwner')),{code:'CONNECT_V1_WEBHOOK_OWNER_NOT_VERIFIED'});
 assert.equal(provider.calls.length,0);
 db.prepare('UPDATE stripe_connections SET user_id=?').run(supplier);
 provider.platform.id='acct_NotPlatform';
 await assert.rejects(()=>handle(event('WrongPlatform')),{code:'CONNECT_V1_WEBHOOK_PLATFORM_MISMATCH'});
 provider.platform.id=platform;provider.account.metadata.rentinorbitUserId='another-supplier';
 await assert.rejects(()=>handle(event('WrongProviderOwner')),{code:'SCT_ONBOARDING_PROVIDER_BINDING_MISMATCH'});
 assert.equal(db.prepare('SELECT count(*) n FROM connect_v1_verified_events').get().n,0);
 assert.equal(db.prepare('SELECT count(*) n FROM connect_v1_readiness').get().n,0);
});

test('payout evidence is scoped to the connected account and not proof of receipt',async t=>{
 const {db,provider,handle}=fixture(t);
 const p={id:'po_Verified',object:'payout',status:'paid',amount:999999,currency:'usd'};
 await handle(event('Payout','payout.paid',p));
 assert.deepEqual(provider.calls.at(-1),['payout','po_Verified',{}, {stripeAccount:recipient}]);
 assert.deepEqual(db.prepare('SELECT account_id,payout_id,status,amount,currency FROM connect_bank_payouts').get(),{
  account_id:recipient,payout_id:'po_Verified',status:'failed',amount:8500,currency:'eur'
 });
 provider.payout.livemode=false;
 await assert.rejects(()=>handle(event('WrongPayoutMode','payout.updated',p)),{code:'CONNECT_V1_WEBHOOK_PAYOUT_READBACK_INVALID'});
 provider.payout.livemode=true;provider.payout.amount=1;
 await assert.rejects(()=>handle(event('WrongPayoutAmount','payout.updated',p)),{code:'CONNECT_V1_WEBHOOK_PAYOUT_CHANGED'});
 assert.equal(db.prepare('SELECT count(*) n FROM connect_v1_verified_events').get().n,1);
 assert.deepEqual(await handle(event('NoFinancialDispatch','payment_intent.succeeded',p)),{handled:false});
});
