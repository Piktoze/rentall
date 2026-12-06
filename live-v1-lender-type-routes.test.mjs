import assert from 'node:assert/strict';
import test from 'node:test';
import {installSctOnboardingRoutes} from './modules/sct-onboarding-routes.js';
function fixture(explicit){
 const routes=new Map(), actions=[];
 let stripeInit=0;
 const app=Object.fromEntries(['get','post'].map(m=>[m,(path,...handlers)=>routes.set(path,handlers.at(-1))]));
 const service=Object.fromEntries(['create','status','hostedLink','dashboard'].map(action=>[action,async (owner,body)=>{actions.push({action,owner,body});return {ok:true};}]));
 installSctOnboardingRoutes(app,{requireRole:()=>null,enabled:()=>true,requireExplicitLenderType:()=>explicit,getService:()=>{stripeInit++;return service;}});
 return {actions,initializations:()=>stripeInit,async ask(endpoint,body){
  const res={statusCode:200,set(){},status(code){this.statusCode=code;return this;},json(data){this.body=data;}};
  await routes.get('/api/stripe/connect/'+endpoint)({appUser:{userId:'owner'},body},res,()=>assert.fail('unexpected fallback'));
  return res;
 }};
}
test('general LIVE requests from private, cached, or mismatched clients cannot initialize a payment-provider operation',async()=>{
 const f=fixture(true);
 for(const [request,status,code] of [
  [{lenderType:'private',legalEntityType:'individual'},409,'SCT_ONBOARDING_PRIVATE_LENDER_NOT_CONFIRMED'],
  [{legalEntityType:'individual'},400,'SCT_ONBOARDING_LENDER_TYPE_REQUIRED'],
  [{legalEntityType:'company',lenderType:'registered_individual'},400,'SCT_ONBOARDING_LENDER_TYPE_REQUIRED']
 ]){
  const res=await f.ask('create-account',request);assert.equal(res.statusCode,status); assert.equal(res.body.code,code);
 }
 assert.equal(f.initializations(),0);
 assert.deepEqual(f.actions,[]);
 for(const request of [{lenderType:'registered_individual',legalEntityType:'individual'},{lenderType:'legal_entity',legalEntityType:'company'}]){
  assert.equal((await f.ask('create-account',request)).statusCode,200);
 }
 assert.deepEqual(f.actions.map(a=>a.body.legalEntityType),['individual','company']);
});
test('existing owner continuation and isolated TEST shapes remain unchanged',async()=>{
 const live=fixture(true), sandbox=fixture(false);
 for(const endpoint of ['status','hosted-onboarding-link','login-link'])assert.equal((await live.ask(endpoint)).statusCode,200);
 assert.deepEqual(live.actions.map(a=>a.action),['status','hostedLink','dashboard']);
 assert.ok(live.actions.every(a=>a.owner.userId==='owner'&&a.body===undefined));
 assert.equal((await sandbox.ask('create-account',{legalEntityType:'individual'})).statusCode,200);
});
