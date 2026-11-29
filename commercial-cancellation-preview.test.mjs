import assert from 'node:assert/strict';
import {previewCancellationSplit as split} from './modules/commercial-cancellation-preview.js';
for(const [refund,commission,supplier] of [[10000,0,0],[7500,375,2125],[5000,750,4250],[0,1500,8500]]){
 const result=split(10000,refund);
 assert.equal(result.platformCommissionCents,commission);
 assert.equal(result.supplierCents,supplier);
}
for(let gross=1;gross<=200;gross++)for(let refund=0;refund<=gross;refund++){
 const r=split(gross,refund);
 assert.equal(r.refundCents+r.platformCommissionCents+r.supplierCents,gross);
 assert.ok(r.platformCommissionCents>=0&&r.supplierCents>=0);
}
for(const args of [[100,-1],[100,101],[100,0.5],[0,0],[NaN,0]])assert.throws(()=>split(...args),RangeError);
console.log('Cancellation allocation preview PASS');
