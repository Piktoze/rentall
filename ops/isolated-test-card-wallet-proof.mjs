import {randomUUID} from 'node:crypto';
import {createIsolatedStripeTestClient} from '../modules/isolated-stripe-test-client.js';
import {COMMERCIAL_SANDBOX_PLATFORM,COMMERCIAL_SANDBOX_RECIPIENT} from '../modules/commercial-sct-runtime.js';

if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REF!=='refs/heads/staging/v203'||process.env.STRIPE_MODE!=='test')
 throw Error('This probe only runs in the isolated staging TEST workflow');
const stripe=createIsolatedStripeTestClient(process.env.STRIPE_SECRET_KEY);
let phase='platform';
function checked(value){if(!value)throw Error('PROVIDER_BINDING_MISMATCH');}
function report(err){
 const token=value=>typeof value==='string'&&/^[a-zA-Z0-9_]{1,60}$/.test(value)?value:undefined;
 console.log(JSON.stringify({phase,state:'blocked',status:Number.isInteger(err?.statusCode)?err.statusCode:undefined,code:token(err?.code),type:token(err?.type)}));
 process.exitCode=1;
}
try{
 checked((await stripe.accounts.retrieve()).id===COMMERCIAL_SANDBOX_PLATFORM);
 checked((await stripe.balance.retrieve()).livemode===false);
 if(process.argv[2]==='payout'){
  phase='recipient-read';
  const account=await stripe.v2.core.accounts.retrieve(COMMERCIAL_SANDBOX_RECIPIENT);
  checked(account.id===COMMERCIAL_SANDBOX_RECIPIENT&&account.livemode===false&&account.dashboard==='express');
  phase='express-dashboard-link';
  const link=await stripe.v2.core.accountLinks.create({account:account.id,use_case:{type:'account_dashboard',
   account_dashboard:{refresh_url:'https://rentall-staging.up.railway.app/?view=supplier-payouts&stripe_dashboard=refresh'}}},{apiVersion:'2026-11-18.endive'});
  const url=new URL(link.url);
  checked(link.livemode===false&&link.account===account.id&&link.use_case?.type==='account_dashboard'&&
   url.protocol==='https:'&&['accounts.stripe.com','connect.stripe.com','dashboard.stripe.com'].includes(url.hostname)&&!url.username&&!url.password&&!url.port);
  console.log('PASS TEST Express Dashboard link; not opened and bank details were not touched');
 }else if(process.argv[2]==='cards'){
  const nonce=randomUUID();
  let customer=null;
  try{
   phase='customer-create';
   const created=await stripe.customers.create({metadata:{rentInOrbitP2Disposable:nonce}},{idempotencyKey:'rio:p2-test:'+nonce});
   checked(created.livemode===false&&created.metadata?.rentInOrbitP2Disposable===nonce&&/^cus_/.test(created.id));customer=created.id;
   phase='setup-intent';
   const setup=await stripe.setupIntents.create({customer,usage:'on_session',payment_method_types:['card'],metadata:{rentInOrbitP2Disposable:nonce}});
   checked(setup.livemode===false&&setup.customer===customer);
   phase='setup-confirm';
   const confirmed=await stripe.setupIntents.confirm(setup.id,{payment_method:'pm_card_visa'});
   checked(confirmed.livemode===false&&confirmed.customer===customer&&confirmed.status==='succeeded'&&/^pm_/.test(confirmed.payment_method));
   phase='card-read-and-redisplay';
   const card=await stripe.paymentMethods.retrieve(confirmed.payment_method);
   checked(card.livemode===false&&card.customer===customer&&card.type==='card');
   const saved=await stripe.paymentMethods.update(card.id,{allow_redisplay:'always'});
   checked(saved.livemode===false&&saved.customer===customer&&saved.allow_redisplay==='always');
   const cards=await stripe.paymentMethods.list({customer,type:'card'});
   checked(cards.data.some(item=>item.id===saved.id&&item.allow_redisplay==='always'));
   phase='customer-session';
   const session=await stripe.customerSessions.create({customer,components:{payment_element:{enabled:true,features:{
    payment_method_redisplay:'enabled',payment_method_allow_redisplay_filters:['always'],payment_method_save:'enabled',
    payment_method_save_usage:'on_session',payment_method_remove:'disabled'
   }}}});
   checked(session.livemode===false&&session.customer===customer&&typeof session.client_secret==='string');
   phase='card-detach';
   const detached=await stripe.paymentMethods.detach(saved.id);
   checked(detached.livemode===false&&detached.id===saved.id&&detached.customer==null);
   console.log('PASS TEST card setup, redisplay, Customer Session and detach; no payment created');
  }finally{
   if(customer){try{await stripe.customers.del(customer);}catch{console.log('WARN Disposable TEST customer cleanup not confirmed');}}
  }
 }else throw Error('Choose a single scoped TEST check');
}catch(error){report(error);}
