import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('./modules/p2-booking-guidance.js',import.meta.url),'utf8');

function getAdapter(lang='en'){
 const window={};
 runInNewContext(source,{window,document:{readyState:'loading',documentElement:{lang},addEventListener(){}}});
 return window.rioP2PaymentText;
}
test('distinct verified booking stages never prompt for duplicate payment',()=>{
 const t=getAdapter();
 assert.match(t.next({status:'pending',paymentStatus:'unpaid'}),/Wait for the owner/);
 assert.match(t.next({status:'confirmed',paymentStatus:'unpaid'}),/Open payment/);
 assert.match(t.next({status:'confirmed',paymentStatus:'processing'}),/Do not pay again/);
 assert.match(t.next({status:'confirmed',paymentStatus:'paid',securityDepositAmount:100,securityDepositStatus:'authorization_pending'}),/authorize the deposit/);
 assert.match(t.next({status:'confirmed',paymentStatus:'paid'}, {querySelector:s=>s.includes('accept')?{}:null}),/accept the rental agreement/);
 assert.match(t.next({status:'active',paymentStatus:'paid'}),/Return the item/);
 assert.match(t.next({status:'returned'}),/completion and deposit status/);
 assert.match(t.next({status:'completed'}),/complete/);
 assert.match(t.next({status:'cancelled',paymentStatus:'processing'}),/cancelled/);
 assert.match(t.next({status:'confirmed',paymentStatus:'refunded'}),/refunded/);
});
test('known card errors and uncertain payment outcomes are localized, raw messages never displayed',()=>{
 const labels=[];
 for(const lang of ['lt','en','es','de','ru']){
   const t=getAdapter(lang);
   const privateMessage='private Stripe request req_123 and card 4444';
   const generic=t.error({message:privateMessage},null,'confirm');
   const expired=t.error({code:'expired_card',message:privateMessage},null,'confirm');
   assert.notEqual(generic,expired);
   assert.notEqual(generic,t.error({message:privateMessage},'deposit','confirm'));
   assert(![generic,expired].some(s=>s.includes('req_123')||s.includes('4444')));
   labels.push(expired);
 }
 assert.equal(new Set(labels).size,5);
 assert.match(getAdapter().error({code:'BOOKING_PAYMENT_FINAL'},null),/Do not repeat/);
 assert.match(getAdapter().error({code:'RENTAL_PAYMENT_REQUIRED'},'deposit'),/only after rent is paid/);
});
