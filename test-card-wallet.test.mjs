import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import express from 'express';
import {createTestCardWallet,installTestCardWalletRoutes,testCardWalletEnabled} from './modules/test-card-wallet.js';
import {createIsolatedStripeTestClient} from './modules/isolated-stripe-test-client.js';
const env={NODE_ENV:'test',RENTINORBIT_CARD_WALLET_TEST_ENABLED:'true',STRIPE_MODE:'test',RENTINORBIT_STAGING:'true',
 RENTINORBIT_DEMO_PAYMENTS:'false',HOST:'127.0.0.1',STRIPE_SECRET_KEY:'sk_test_mockwallet',STRIPE_PUBLISHABLE_KEY:'pk_test_mockwallet',
 COMMERCIAL_STRIPE_PLATFORM_ACCOUNT_ID:'acct_testwallet',RENTINORBIT_COMMERCIAL_SANDBOX_RUN_ID:'mock-wallet'};
const renter={role:'customer',userId:'USR-01',email:'wallet-a@example.test'};
const other={role:'customer',userId:'USR-02',email:'wallet-b@example.test'};
function fixture(t){
 const db=new Database(':memory:');t.after(()=>db.close());
 db.exec(`CREATE TABLE rental_bookings(customer_email TEXT,status TEXT,stripe_payment_intent_id TEXT,payment_status TEXT)`);
 const stripe=createIsolatedStripeTestClient(env.STRIPE_SECRET_KEY);
 const calls=[],methods=new Map(),setups=new Map();
 stripe.customers.create=async payload=>{
  calls.push(['customer',payload]);return {id:'cus_mock'+calls.length,livemode:false,metadata:payload.metadata};
 };
 stripe.setupIntents.create=async (payload,options)=>{
  calls.push(['setup',payload,options]);
  const obj={...payload,livemode:false,id:'seti_mock'+calls.length,client_secret:'seti_synthetic_client_secret',status:'requires_payment_method'};
  setups.set(obj.id,obj);return obj;
 };
 stripe.setupIntents.retrieve=async id=>setups.get(id);
 stripe.paymentMethods.retrieve=async id=>methods.get(id);
 stripe.paymentMethods.list=async ({customer})=>({has_more:false,data:[...methods.values()].filter(x=>x.customer===customer)});
 stripe.paymentMethods.update=async (id,values)=>Object.assign(methods.get(id),values);
 stripe.paymentMethods.detach=async id=>Object.assign(methods.get(id),{customer:null});
 stripe.customerSessions.create=async (payload)=>{
  calls.push(['session',payload]);return {livemode:false,customer:payload.customer,client_secret:'customer_session_test_secret'};
 };
 const wallet=createTestCardWallet({db,stripe,env,commercialSandbox:true,runtimeMode:'test'});
 return {db,stripe,wallet,calls,methods,setups};
}

test('wallet cannot start with LIVE mode, public catalogue or a shared database',t=>{
 const {stripe,db}=fixture(t), base={db,stripe,env,commercialSandbox:true,runtimeMode:'test'};
 for(const value of [
  {...base,runtimeMode:'live'}, {...base,commercialSandbox:false},{...base,stripe:{}},
  ...[{STRIPE_MODE:'live'},{NODE_ENV:'production'},{STRIPE_PUBLISHABLE_KEY:'pk_live_not_allowed'},
    {RAILWAY_VOLUME_MOUNT_PATH:'/data'},{DATABASE_URL:'sqlite://real'},{RENTINORBIT_DEMO_PAYMENTS:'true'},{RENTINORBIT_CARD_WALLET_TEST_ENABLED:'false'}]
    .map(over=>({...base,env:{...env,...over}}))
 ]){
  assert.equal(testCardWalletEnabled(value),false);assert.equal(createTestCardWallet(value),null);
 }
});

test('explicit on-session setup, same-owner selection and removal; no card data stored locally',async t=>{
 const {wallet,db,calls,methods,setups}=fixture(t);
 assert.deepEqual(await wallet.list(renter),{cards:[]});
 assert.equal(calls.length,0);
 const attempt=await wallet.setup(renter,'123e4567-e89b-12d3-a456-426614174000');
 const customer=wallet.knownCustomer(renter);
 assert.equal(wallet.knownCustomer(other),null);
 assert.equal(calls[1][1].usage,'on_session');assert.deepEqual(calls[1][1].payment_method_types,['card']);
 await assert.rejects(wallet.finalize(renter,attempt.setupIntentId),/INCOMPLETE/);
 const id='pm_synthetic123';
 methods.set(id,{id,customer,livemode:false,type:'card',card:{brand:'visa',last4:'4242',exp_month:7,exp_year:2035},allow_redisplay:'unspecified'});
 Object.assign(setups.get(attempt.setupIntentId),{status:'succeeded',payment_method:id});
 await assert.rejects(wallet.finalize(other,attempt.setupIntentId),/NOT_FOUND/);
 assert.deepEqual(await wallet.list(renter),{cards:[]});
 assert.deepEqual(await wallet.finalize(renter,attempt.setupIntentId),{saved:true});
 assert.deepEqual((await wallet.list(renter)).cards,[{id,brand:'visa',last4:'4242',expiryMonth:7,expiryYear:2035}]);
 await assert.rejects(wallet.paymentSession(other,customer),/NOT_FOUND/);
 assert.equal(await wallet.paymentSession(renter,customer),'customer_session_test_secret');
 const features=calls.at(-1)[1].components.payment_element.features;
 assert.equal(features.payment_method_save_usage,'on_session');assert.deepEqual(features.payment_method_allow_redisplay_filters,['always']);
 assert.equal(features.payment_method_remove,'disabled');
 await assert.rejects(wallet.remove(other,id),/NOT_FOUND/);
 db.prepare('INSERT INTO rental_bookings VALUES(?,?,?,?)').run(renter.email,'confirmed','pi_TEST','processing');
 await assert.rejects(wallet.remove(renter,id),/PAYMENT_IN_PROGRESS/);
 db.prepare("UPDATE rental_bookings SET payment_status='paid'").run();
 assert.deepEqual(await wallet.remove(renter,id),{removed:true});
 assert.deepEqual(await wallet.list(renter),{cards:[]});
 assert.deepEqual(db.prepare('PRAGMA table_info(test_card_wallet_owners)').all().map(row=>row.name),['owner','created_ms','stripe_customer']);
});

test('HTTP wallet endpoints stay absent when disabled and reject an unauthenticated owner',async t=>{
 const {wallet}=fixture(t);
 const app=express();app.use(express.json());
 const requireRole=()=> (req,res,next)=>{
  if(req.headers['x-disposable-fixture']!=='owner')return res.sendStatus(401);
  req.appUser=renter;next();
 };
 installTestCardWalletRoutes(app,{wallet:null,requireRole,limit:(_req,_res,next)=>next()});
 const testApp=express();testApp.use(express.json());
 installTestCardWalletRoutes(testApp,{wallet,requireRole,limit:(_req,_res,next)=>next()});
 for(const [fixtureApp,expected] of [[app,404],[testApp,401]]){
  const server=fixtureApp.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
  try{
   const url=`http://127.0.0.1:${server.address().port}/api/customer/test-cards`;
   const res=await fetch(url);assert.equal(res.status,expected);
   if(expected===401){
    const body=await fetch(url,{headers:{'x-disposable-fixture':'owner'}});
    assert.match(body.headers.get('cache-control'),/no-store/);assert.deepEqual(await body.json(),{cards:[]});
   }
  }finally{await new Promise(r=>server.close(r));}
 }
});
