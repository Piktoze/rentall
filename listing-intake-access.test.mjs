import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {get} from 'node:http';
import {createHash} from 'node:crypto';
import {listingIntakeAccess} from './modules/listing-intake-access.js';
const password='Synthetic-Only-Access-2026!x';
const env={RENTINORBIT_LISTING_INTAKE_ONLY:'true',LISTING_INTAKE_ACCESS_SHA256:createHash('sha256').update(password).digest('hex')};
test('private listing intake fails closed without a valid access hash',()=>{
 for(const hash of [undefined,'invalid','0'.repeat(64)])assert.throws(()=>listingIntakeAccess({...env,LISTING_INTAKE_ACCESS_SHA256:hash}),/LISTING_INTAKE_PRIVATE_ACCESS_REQUIRED/);
});
test('private listing intake protects pages, images and API before downstream handlers',async()=>{
 const app=express();let hits=0;
 app.use(listingIntakeAccess(env));
 app.use((req,res)=>{hits++;res.send('synthetic resource');});
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 const base='http://127.0.0.1:'+server.address().port;
 const authorization='Basic '+Buffer.from('rentinorbit:'+password).toString('base64');
 try{
  for(const path of ['/','/uploads/example.jpg','/api/listings','/api/auth/register','/robots.txt','/password-reset','/api/auth/forgot-password']){
   const blocked=await fetch(base+path);assert.equal(blocked.status,403,path);
   assert.equal(blocked.headers.has('www-authenticate'),false);
   assert.equal(blocked.headers.get('cache-control'),'private, no-store');
   assert.match(blocked.headers.get('x-robots-tag'),/noindex/);
   assert.equal((await fetch(base+path,{headers:{authorization:'Basic '+Buffer.from('rentinorbit:wrong').toString('base64')}})).status,403);
  }
  for(const path of ['/','/password-reset']){
   const document=await new Promise((resolve,reject)=>{
    get(base+path,{headers:{accept:'text/html','sec-fetch-mode':'navigate','sec-fetch-dest':'document'}},response=>{
     response.resume();resolve(response);
    }).on('error',reject);
   });
   assert.equal(document.statusCode,401,path);
   assert.match(document.headers['www-authenticate'],/^Basic /);
  }
  const background=await fetch(base+'/api/listings',{headers:{accept:'text/html'}});
  assert.equal(background.status,403);
  assert.equal(background.headers.has('www-authenticate'),false);
  assert.equal(hits,0);
  for(const path of ['/','/uploads/example.jpg','/api/listings'])assert.equal((await fetch(base+path,{headers:{authorization}})).status,200);
  assert.equal(hits,3);
  assert.equal((await fetch(base+'/healthz')).status,200);
  assert.equal((await fetch(base+'/healthz',{method:'POST'})).status,403);
  assert.equal(hits,4);
  for(const [method,path] of [['GET','/password-reset/complete'],['GET','/password-reset.js'],['POST','/api/auth/reset-password']]){
   const response=await fetch(base+path,{method});
   assert.equal(response.status,200);
   assert.equal(response.headers.has('www-authenticate'),false);
  }
  assert.equal((await fetch(base+'/password-reset/complete',{method:'POST'})).status,403);
  assert.equal((await fetch(base+'/api/auth/forgot-password',{method:'POST'})).status,403);
 }finally{await new Promise(r=>server.close(r));}
});
test('disabled private listing access preserves existing flow',()=>{
 let hits=0;listingIntakeAccess({})({},null,()=>hits++);assert.equal(hits,1);
});
