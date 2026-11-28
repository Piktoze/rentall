import assert from 'node:assert/strict';
import {listingIntakeAllows,listingIntakeGuard} from './modules/listing-intake-guard.js';
const allowed=[
 ['GET','/config'],['GET','/runtime-config'],['HEAD','/runtime-config'],
 ['GET','/health'],['GET','/listings'],['GET','/auth/me'],
 ['POST','/auth/register'],['POST','/auth/login'],['POST','/auth/logout'],
 ['POST','/auth/forgot-password'],['POST','/auth/reset-password'],
 ['POST','/auth/enable-supplier'],['GET','/supplier/account-risk-terms'],
 ['GET','/supplier/account-risk-status'],['POST','/supplier/account-risk-consent'],
 ['GET','/supplier/listing-risk-terms'],['GET','/supplier/listings'],
 ['POST','/supplier/listings'],['POST','/supplier/listings/example/archive'],
 ['DELETE','/supplier/listings/example'],['POST','/uploads/image'],
 ['GET','/admin/listing-reviews'],['POST','/admin/listings/example/review'],
 ['POST','/admin/listings/example/moderation'],['GET','/supplier/trader-status'],
 ['POST','/supplier/trader-profile'],['GET','/admin/trader-reviews']
];
const denied=[
 ['POST','/bookings'],['GET','/supplier/bookings'],['POST','/stripe/connect/onboarding-link'],
 ['POST','/stripe/webhook'],['POST','/admin/sct-test/recipients'],
 ['GET','/supplier/accounting/documents'],['GET','/admin/email-outbox'],
 ['POST','/runtime-config'],['PUT','/supplier/listings'],
 ['GET','/supplier//listings'],['GET','/supplier%2flistings'],
 ['GET','/supplier\\listings'],['GET','/unknown']
];
function simulate(enabled,method,path){
 let next=0,status=200,body,cache;
 const res={set(k,v){if(k==='Cache-Control')cache=v;return this;},status(v){status=v;return this;},json(v){body=v;return this;}};
 listingIntakeGuard(enabled)({method,path},res,()=>next++);
 return {next,status,body,cache};
}
for(const [method,path] of allowed){
 assert.equal(listingIntakeAllows(method,path),true,method+' '+path);
 assert.equal(simulate(true,method,path).next,1);
}
for(const [method,path] of denied){
 assert.equal(listingIntakeAllows(method,path),false,method+' '+path);
 const result=simulate(true,method,path);
 assert.equal(result.next,0);assert.equal(result.status,403);
 assert.equal(result.body.code,'LISTING_INTAKE_ONLY');assert.equal(result.cache,'no-store');
 assert.equal(simulate(false,method,path).next,1);
}
console.log('Listing intake guard: '+(allowed.length+denied.length)+' route cases passed');
