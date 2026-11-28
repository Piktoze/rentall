import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {listingIntakeGuard,listingIntakeAllows} from './modules/listing-intake-guard.js';
test('listing intake allows only explicitly listed operations and blocks financial routes before handlers',async()=>{
 const app=express();let hits=0;
 app.use('/api',listingIntakeGuard(true));
 app.use('/api',(req,res)=>{hits++;res.status(200).json({reached:true});});
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 const base='http://127.0.0.1:'+server.address().port+'/api';
 const allowed=[['POST','/auth/register'],['POST','/auth/login'],['POST','/auth/reset-password'],['GET','/supplier/listings'],['POST','/supplier/listings'],['POST','/uploads/image'],['POST','/admin/listings/abc/review'],['DELETE','/supplier/listings/abc'],['GET','/listings'],['HEAD','/listings']];
 const blocked=[['POST','/rentals/bookings'],['POST','/stripe/webhook'],['POST','/payments/checkout'],['POST','/admin/sct-commercial/bookings/abc/transfer'],['POST','/admin/bookings/abc/deposit/capture'],['POST','/admin/accounting/test-drafts'],['GET','/supplier/accounting/documents'],['POST','/agreements/abc'],['POST','/messages'],['PUT','/supplier/listings'],['GET','/supplier/listings/abc'],['POST','/supplier/listings/abc/archive/extra'],['POST','/auth/register/'],['POST','/AUTH/register'],['POST','/supplier/listings/%61/archive'],['POST','/unknown']];
 try{
  for(const [method,path] of allowed)assert.equal((await fetch(base+path,{method})).status,200,path);
  assert.equal(hits,allowed.length);
  for(const [method,path] of blocked){const res=await fetch(base+path,{method});assert.equal(res.status,403,path);assert.equal((await res.json()).code,'LISTING_INTAKE_ONLY');assert.equal(res.headers.get('cache-control'),'no-store');}
  assert.equal(hits,allowed.length);
  for(const p of ['/supplier/listings//archive','/supplier/listings/abc\\archive','/supplier/listings/%2f/archive'])assert.equal(listingIntakeAllows('POST',p),false);
 }finally{await new Promise(r=>server.close(r));}
});
test('disabled listing intake guard preserves existing middleware flow',()=>{
 let next=0;listingIntakeGuard(false)({method:'POST',path:'/stripe/webhook'},null,()=>next++);assert.equal(next,1);
});
