import {checkPrivatePilot} from '../modules/private-sct-pilot.js';
const p={slot:1,operator_approved:1,lt_no_iv_sct_allowed:1,distinct_person_verified:1,
 operator_ref:'a'.repeat(64),provider_ref:'b'.repeat(64),review_ref:'c'.repeat(64),expires_ms:10,
 owner_id:'owner',renter_id:'buyer',listing_id:'item',recipient_id:'recipient',platform_id:'platform',
 booking_id:null,rent_cents:null,deposit_cents:null};
const owner={role:'supplier',user_id:'owner',email:'a@example.invalid',marketplace_trader_status:'private',marketplace_trader_declared_at:'date'};
const renter={role:'customer',user_id:'buyer',email:'b@example.invalid'};
const ctx={start:true,now:1,listingId:'item',platform:'platform',destination:'recipient',entity:'individual',
 session:{userId:'buyer',role:'customer',email:renter.email},price:{rent:2,deposit:5},customer:renter.email,bps:1500,id:'one'};
const used={...p,booking_id:'one',rent_cents:200,deposit_cents:500};
const payment={...ctx,start:false,bound:{id:'one',amountCents:200,commissionBps:1500,livemode:true}};
let count=0;
function test(allow,approval=p,o=owner,r=renter,c=ctx){
 let passed=true;
 try{checkPrivatePilot(approval,o,r,c);}catch(e){if(e.code!=='COMMERCIAL_LIVE_PAIR_REQUIRED')throw e;passed=false;}
 if(allow!==passed)throw Error('case '+(count+1));count++;
}
test(true);test(true,used,owner,renter,payment);
test(true,p,owner,renter,{...ctx,price:{rent:1,deposit:0}});
test(false,null);test(false,used);
for(const k of Object.keys(p))test(false,{...p,[k]:undefined});
for(const patch of [{operator_approved:0},{lt_no_iv_sct_allowed:0},{distinct_person_verified:0},{provider_ref:p.operator_ref},{expires_ms:1}])test(false,{...p,...patch});
for(const patch of [{marketplace_trader_status:'undeclared'},{marketplace_trader_status:'trader'},{user_id:'buyer'},{email:renter.email}])test(false,p,{...owner,...patch});
for(const patch of [{user_id:'owner'},{role:'supplier'},{user_id:'other'}])test(false,p,owner,{...renter,...patch});
for(const patch of [{listingId:'other'},{entity:'company'},{platform:'other'},{destination:'other'},{bps:1499},{customer:owner.email},{session:null},{session:{...ctx.session,userId:'other'}}]){
 test(false,p,owner,renter,{...ctx,...patch});test(false,used,owner,renter,{...payment,...patch});
}
for(const [rent,deposit] of [[0.99,0],[2.01,0],[1,5.01],[1,-1],[NaN,0],[1,Infinity],[1.005,0],['1',0]])test(false,p,owner,renter,{...ctx,price:{rent,deposit}});
for(const patch of [{id:'two'},{price:{rent:1,deposit:5}},{price:{rent:2,deposit:4}},{bound:{...payment.bound,livemode:false}},{bound:{...payment.bound,commissionBps:1499}}])test(false,used,owner,renter,{...payment,...patch});
console.log(count+' private pilot cases passed');
