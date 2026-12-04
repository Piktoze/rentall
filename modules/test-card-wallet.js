import {createHash} from 'node:crypto';
import {isIsolatedStripeTestClient} from './isolated-stripe-test-client.js';

const customerId=id=>/^cus_[A-Za-z0-9]+$/.test(id||'');
const paymentMethodId=id=>/^pm_[A-Za-z0-9_]+$/.test(id||'');
const setupId=id=>/^seti_[A-Za-z0-9]+$/.test(id||'');
const digest=text=>createHash('sha256').update(text).digest('hex');
const fail=code=>{throw Object.assign(new Error(code),{code});};
const idOf=x=>typeof x==='string'?x:x?.id;
const rowNull=x=>x||null;
const allowedUser=user=>['customer','supplier'].includes(user?.role)&&/^USR-[A-Za-z0-9-]+$/.test(user?.userId||'');
const permittedReturn=['confirmed','pending'];

// Never construct a wallet from a LIVE/connected-account client, a mounted
// Railway volume, or a request-provided Customer identifier.
export function testCardWalletEnabled({env,stripe,commercialSandbox,runtimeMode}){
 return commercialSandbox===true&&runtimeMode==='test'&&env.NODE_ENV==='test'&&
  env.RENTINORBIT_CARD_WALLET_TEST_ENABLED==='true'&&env.STRIPE_MODE==='test'&&
  env.RENTINORBIT_STAGING==='true'&&env.RENTINORBIT_DEMO_PAYMENTS==='false'&&env.HOST==='127.0.0.1'&&!env.RAILWAY_VOLUME_MOUNT_PATH&&
  !env.DATABASE_URL&&env.COMMERCIAL_SCT_RUNTIME_ENABLED!=='true'&&
  /^pk_test_[A-Za-z0-9_]+$/.test(env.STRIPE_PUBLISHABLE_KEY||'')&&
  isIsolatedStripeTestClient(stripe,env.STRIPE_SECRET_KEY);
}

export function createTestCardWallet({db,stripe,env,commercialSandbox,runtimeMode,now=Date.now}){
 if(!testCardWalletEnabled({env,stripe,commercialSandbox,runtimeMode}))return null;
 const platform=env.COMMERCIAL_STRIPE_PLATFORM_ACCOUNT_ID;
 const marker=env.RENTINORBIT_COMMERCIAL_SANDBOX_RUN_ID||env.COMMERCIAL_SCT_STORAGE_ROOT;
 if(!/^acct_[A-Za-z0-9]+$/.test(platform||'')||!marker)fail('TEST_CARD_WALLET_CONFIGURATION');
 const namespace=digest(platform+':'+marker);
 db.exec(`CREATE TABLE IF NOT EXISTS test_card_wallet_owners (
  owner TEXT PRIMARY KEY, created_ms INTEGER NOT NULL, stripe_customer TEXT UNIQUE);`);
 const select=db.prepare('SELECT * FROM test_card_wallet_owners WHERE owner=?');
 const insert=db.prepare('INSERT OR IGNORE INTO test_card_wallet_owners(owner,created_ms) VALUES(?,?)');
 const attach=db.prepare('UPDATE test_card_wallet_owners SET stripe_customer=? WHERE owner=? AND stripe_customer IS NULL');
 const duration=23*60*60*1000;
 const owner=user=>{if(!allowedUser(user))fail('TEST_CARD_AUTH_REQUIRED');return digest(namespace+':'+user.userId);};
 const knownCustomer=user=>rowNull(select.get(owner(user))?.stripe_customer);
 async function ensuredCustomer(user){
  const key=owner(user);
  insert.run(key,now());
  const record=select.get(key);
  if(customerId(record.stripe_customer))return record.stripe_customer;
  if(now()-record.created_ms>=duration)fail('TEST_CARD_WALLET_REVIEW');
  const customer=await stripe.customers.create({metadata:{rentInOrbitTestWallet:key}},{idempotencyKey:'rio:test-wallet:customer:'+key});
  if(customer?.livemode!==false||!customerId(customer.id)||customer.metadata?.rentInOrbitTestWallet!==key)fail('TEST_CARD_PROVIDER_MISMATCH');
  attach.run(customer.id,key);
  if(select.get(key)?.stripe_customer!==customer.id)fail('TEST_CARD_PROVIDER_MISMATCH');
  return customer.id;
 }
 async function setup(user,key){
  if(!/^[a-f0-9-]{36}$/.test(key||''))fail('TEST_CARD_INVALID_REQUEST');
  const customer=await ensuredCustomer(user);
  const x=await stripe.setupIntents.create({customer,usage:'on_session',payment_method_types:['card'],
   metadata:{rentInOrbitTestWallet:owner(user)}},{idempotencyKey:'rio:test-wallet:setup:'+owner(user)+':'+key});
  if(x?.livemode!==false||!setupId(x.id)||idOf(x.customer)!==customer||!x.client_secret)fail('TEST_CARD_PROVIDER_MISMATCH');
  return {setupIntentId:x.id,clientSecret:x.client_secret};
 }
 async function ownedCard(user,id){
  const customer=knownCustomer(user);
  if(!customer||!paymentMethodId(id))fail('TEST_CARD_NOT_FOUND');
  const obj=await stripe.paymentMethods.retrieve(id);
  if(obj?.livemode!==false||obj.id!==id||idOf(obj.customer)!==customer||obj.type!=='card')fail('TEST_CARD_NOT_FOUND');
  return obj;
 }
 async function finalize(user,id){
  const customer=knownCustomer(user);
  if(!customer||!setupId(id))fail('TEST_CARD_NOT_FOUND');
  const x=await stripe.setupIntents.retrieve(id);
  if(x?.livemode!==false||x.id!==id||idOf(x.customer)!==customer||x.metadata?.rentInOrbitTestWallet!==owner(user))fail('TEST_CARD_NOT_FOUND');
  if(x.status!=='succeeded'||x.usage!=='on_session')fail('TEST_CARD_SETUP_INCOMPLETE');
  const card=await ownedCard(user,idOf(x.payment_method));
  if(card.allow_redisplay!=='always')await stripe.paymentMethods.update(card.id,{allow_redisplay:'always'});
  return {saved:true};
 }
 async function list(user){
  const customer=knownCustomer(user);
  if(!customer)return {cards:[]};
  const page=await stripe.paymentMethods.list({customer,type:'card',limit:100});
  if(!Array.isArray(page.data)||page.has_more!==false)fail('TEST_CARD_LIST_INCOMPLETE');
  if(page.data.some(x=>x.livemode!==false||!paymentMethodId(x.id)||idOf(x.customer)!==customer||x.type!=='card'))fail('TEST_CARD_PROVIDER_MISMATCH');
  return {cards:page.data.filter(x=>x.allow_redisplay==='always'&&/^\d{4}$/.test(x.card?.last4||'')).map(x=>({
   id:x.id,brand:String(x.card.brand||'card').replace(/[^a-z]/g,'').slice(0,20),last4:x.card.last4,
   expiryMonth:Number(x.card.exp_month)||null,expiryYear:Number(x.card.exp_year)||null
  }))};
 }
 async function remove(user,id){
  const card=await ownedCard(user,id);
  if(card.allow_redisplay!=='always')fail('TEST_CARD_NOT_FOUND');
  // Do not detach while this customer's booking has a possibly in-flight PaymentIntent.
  const booking=db.prepare(`SELECT 1 FROM rental_bookings WHERE customer_email = ? COLLATE NOCASE
   AND status IN (?,?) AND stripe_payment_intent_id IS NOT NULL AND stripe_payment_intent_id!=''
   AND payment_status NOT IN ('paid','succeeded','refunded','partially_refunded','cancelled','canceled','failed') LIMIT 1`).get(user.email,...permittedReturn);
  if(booking)fail('TEST_CARD_PAYMENT_IN_PROGRESS');
  const removed=await stripe.paymentMethods.detach(card.id);
  if(removed?.id!==card.id||removed.livemode!==false||removed.customer!=null)fail('TEST_CARD_PROVIDER_MISMATCH');
  return {removed:true};
 }
 async function paymentSession(user,customer){
  if(!customerId(customer)||knownCustomer(user)!==customer)fail('TEST_CARD_NOT_FOUND');
  const session=await stripe.customerSessions.create({customer,components:{payment_element:{enabled:true,features:{
   payment_method_redisplay:'enabled',payment_method_allow_redisplay_filters:['always'],
   payment_method_save:'enabled',payment_method_save_usage:'on_session',payment_method_remove:'disabled'
  }}}});
  if(session?.livemode!==false||idOf(session.customer)!==customer||!session.client_secret)fail('TEST_CARD_PROVIDER_MISMATCH');
  return session.client_secret;
 }
 return {knownCustomer,setup,finalize,list,remove,paymentSession};
}

export function installTestCardWalletRoutes(app,{wallet,requireRole,limit}){
 if(!wallet)return;
 const role=requireRole('customer','supplier');
 const add=(method,path,fn)=>app[method]('/api/customer/test-cards'+path,role,limit,async(req,res)=>{
  res.set('Cache-Control','private, no-store');
  try{res.json(await fn(req));}catch(e){
   const code=/^TEST_CARD_[A-Z_]+$/.test(e?.code||'')?e.code:'TEST_CARD_PROVIDER_UNAVAILABLE';
   res.status(code==='TEST_CARD_NOT_FOUND'?404:409).json({code});
  }
 });
 add('get','',req=>wallet.list(req.appUser));
 add('post','/setup',req=>wallet.setup(req.appUser,req.body?.attemptId));
 add('post','/finalize',req=>wallet.finalize(req.appUser,req.body?.setupIntentId));
 add('delete','/:id',req=>wallet.remove(req.appUser,req.params.id));
}
