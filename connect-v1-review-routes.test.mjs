import assert from 'node:assert/strict';
import {once} from 'node:events';
import test from 'node:test';
import express from 'express';
import {connectV1PilotSupplierId,connectV1ReviewRoute,installConnectV1ReviewRoutes} from './modules/connect-v1-review-routes.js';

const supplierId='USR-1796367809806-1234abcf';
const origin='https://rentinorbit.example';
const path='/api/admin/stripe/connect-v1/reconcile';
const fingerprint='a'.repeat(64);
const proof={expectedRequestFingerprint:fingerprint,stripeRequestIds:['req_ProofOne','req_ProofTwo'],
 workbenchEvidenceReference:'workbench:case-1',historyComplete:true,noAccountCreated:true};

test('LIVE v1 is default off and requires a single exact local supplier ID',()=>{
 assert.equal(connectV1PilotSupplierId({}),null);
 assert.equal(connectV1PilotSupplierId({CONNECT_ACCOUNTS_V1_LIVE_ENABLED:'false',CONNECT_ACCOUNTS_V1_LIVE_SUPPLIER_ID:supplierId}),null);
 assert.throws(()=>connectV1PilotSupplierId({CONNECT_ACCOUNTS_V1_LIVE_ENABLED:'true'}),{code:'SCT_CONNECT_V1_PILOT_SUPPLIER_REQUIRED'});
 assert.throws(()=>connectV1PilotSupplierId({CONNECT_ACCOUNTS_V1_LIVE_ENABLED:'true',CONNECT_ACCOUNTS_V1_LIVE_SUPPLIER_ID:supplierId+','+supplierId}));
 assert.equal(connectV1PilotSupplierId({CONNECT_ACCOUNTS_V1_LIVE_ENABLED:'true',CONNECT_ACCOUNTS_V1_LIVE_SUPPLIER_ID:supplierId}),supplierId);
 assert.equal(connectV1ReviewRoute('POST','/admin/stripe/connect-v1/reconcile'),true);
 assert.equal(connectV1ReviewRoute('POST','/admin/stripe/connect-v1/reconcile/'),false);
 assert.equal(connectV1ReviewRoute('DELETE','/admin/stripe/connect-v1/reconcile'),false);
 assert.equal(connectV1ReviewRoute('POST','/stripe/connect/create-account'),false);
});

test('only same-origin admin with complete evidence can reconcile the scoped supplier',async t=>{
 let enabled=false;
 const calls=[];
 const service={
  v2ReconciliationStatus:(principal,args)=>{calls.push(['get',principal,args]);return {state:'provider_access_denied',expectedRequestFingerprint:fingerprint};},
  reconcileV2ForLiveV1:async(principal,args)=>{calls.push(['post',principal,args]);return {state:'reconciled'};}
 };
 let initializations=0;
 const app=express();
 app.use(express.json());
 installConnectV1ReviewRoutes(app,{enabled:()=>enabled,supplierId,origin,
  requireRole:role=>(req,res,next)=>{
   if(req.get('x-test-role')!==role)return res.sendStatus(req.get('x-test-role')?403:401);
   req.appUser={userId:'admin-session',role};
   next();
  },getService:async()=>{initializations++;return service;},limit:(_req,_res,next)=>next()});
 const server=app.listen(0,'127.0.0.1');
 t.after(()=>server.close());
 await once(server,'listening');
 const url='http://127.0.0.1:'+server.address().port+path;
 const request=({method='GET',role='admin',body,refererOrigin}={})=>fetch(url,{method,headers:{
  ...(role?{'x-test-role':role}:{}),...(refererOrigin?{origin:refererOrigin}:{}),
  ...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 assert.equal((await request()).status,404);
 enabled=true;
 assert.equal((await request({role:null})).status,401);
 assert.equal((await request({role:'supplier'})).status,403);
 assert.equal((await request({method:'POST',body:proof})).status,403);
 assert.equal((await request({method:'POST',refererOrigin:'https://other.example',body:proof})).status,403);
 assert.equal((await request({method:'POST',refererOrigin:origin,body:{...proof,stripeRequestIds:['req_ProofOne']}})).status,400);
 assert.equal((await request({method:'POST',refererOrigin:origin,body:{...proof,historyComplete:false}})).status,400);
 assert.equal((await request({method:'POST',refererOrigin:origin,body:{...proof,stripeRequestIds:['req_ProofOne','req_ProofOne']}})).status,400);
 assert.equal(initializations,0);
 const read=await request();
 assert.equal(read.status,200);
 assert.equal(read.headers.get('cache-control'),'private, no-store');
 assert.deepEqual(await read.json(),{state:'provider_access_denied',expectedRequestFingerprint:fingerprint});
 const write=await request({method:'POST',refererOrigin:origin,body:{...proof,supplierUserId:'other-supplier'}});
 assert.equal(write.status,200);
 assert.deepEqual(await write.json(),{state:'reconciled'});
 assert.deepEqual(calls,[
  ['get',{userId:'admin-session',role:'admin'},{supplierUserId:supplierId}],
  ['post',{userId:'admin-session',role:'admin'},{supplierUserId:supplierId,...proof}]
 ]);
});
