import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';

const app=readFileSync(new URL('./app.js',import.meta.url),'utf8');
const core=app.slice(app.indexOf('const payoutStatusCopy='),app.indexOf("document.getElementById('simulateWebhookBtn')"));
const guidance=readFileSync(new URL('./modules/p2-payout-guidance.js',import.meta.url),'utf8');
class Element {
 constructor(){this.listeners={};this.options=[];this.classList={toggle(){}};this.dataset={};}
 addEventListener(name,fn){this.listeners[name]=fn;}
 setAttribute(){}
 removeAttribute(){}
 append(){}
 replaceChildren(){}
 after(){}
}
function fixture(){
 const nodes=new Map();
 const find=id=>{if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id);};
 const fallback=new Element();fallback.parentElement=new Element();fallback.parentElement.parentElement=new Element();fallback.parentElement.querySelector=()=>new Element();
 find('supplierPaymentsPanel').querySelector=q=>q.includes('bankHelp')?fallback:null;
 find('supplierFinanceOverview').querySelector=()=>null;
 const redirects=[],requests=[];
 let owner='supplier-a',language='lt',response={};
 const window={location:{assign:url=>redirects.push(url)},RentInOrbitI18n:{getLanguage:()=>language},rioSelfServiceText:key=>key};
 const document={documentElement:{lang:'lt'},getElementById:find,createElement:()=>new Element(),addEventListener(){}};
 const scope=vm.createContext({supplierPayoutVerified:false,window,document,URL,URLSearchParams,location:{search:'',assign:window.location.assign},currentServerUser:{get userId(){return owner}},currentSupplier:()=>({country:'LT'}),supplierStableId:()=>owner,
  ensureSupplierAccountRisk:async()=>requests.push('accepted'),
  apiJson:async(url,options)=>{requests.push([url,options]);const item=response[url];return typeof item==='function'?item():item;},
  fetch:async(url,options)=>{requests.push([url,options]);return {ok:true,json:async()=>response[url]};},
 });
 vm.runInContext(core,scope);vm.runInContext(guidance,scope);
 const apply=(st)=>{scope.snapshot=st;vm.runInContext('applyStripeLiveStatus(snapshot)',scope);};
 const choose=type=>{const select=find('stripeLegalEntityType');select.value=type;select.listeners.change();};
 const press=id=>find(id).listeners.click({preventDefault(){},stopImmediatePropagation(){},currentTarget:find(id)});
 return {find,apply,choose,press,redirects,requests,setOwner:v=>{owner=v;},setLanguage:v=>{language=v;},respond:value=>{response=value;}};
}
const v1='v1_express_sct_live',accountId='acct_Example',hosted='/api/stripe/connect/hosted-onboarding-link',create='/api/stripe/connect/create-account',login='/api/stripe/connect/login-link';
test('first activation creates then opens hosted v1; continuation renews link without creating again',async()=>{
 const x=fixture();x.apply({state:'not_created',connectApi:v1});
 const button=x.find('connectStripeBtn');
 assert.equal(button.textContent,'activate');
 x.choose('individual');
 x.respond({[create]:{state:'needs_information',connectApi:v1,accountId},[hosted]:{url:'https://connect.stripe.com/setup/link',connectApi:v1,mode:'hosted'}});
 const going=x.press('connectStripeBtn');await x.press('connectStripeBtn');await going;
 assert.deepEqual(x.requests.map(r=>r[0]),[create,hosted]);
 assert.equal(JSON.parse(x.requests[0][1].body).lenderType,'registered_individual');
 assert.equal(x.redirects.length,1);
 x.requests.length=0;
 assert.equal(button.textContent,'activate');
 await x.press('connectStripeBtn');assert.deepEqual(x.requests.map(r=>r[0]),[hosted]);
});
test('legacy reconciliation blocks continuation, missing assent uses existing workflow, wrong hosted mode cannot redirect',async()=>{
 const x=fixture();x.apply({state:'reconciliation_required',connectApi:v1});
 await x.press('connectStripeBtn');assert.equal(x.requests.length,0);
 x.apply({state:'consent_required',connectApi:v1});
 x.choose('company');
 let tries=0;
 x.respond({[create]:()=>{if(!tries++)throw Object.assign(Error(),{code:'SCT_ONBOARDING_SUPPLIER_CONSENT_REQUIRED'});return {state:'needs_information',connectApi:v1,accountId};},[hosted]:{url:'https://connect.stripe.com/setup/link',connectApi:'v2_recipient_sct_live',mode:'hosted'}});
 await x.press('connectStripeBtn');
 assert.deepEqual(x.requests.map(r=>Array.isArray(r)?r[0]:r),[create,'accepted',create,hosted]);
 assert.equal(JSON.parse(x.requests[0][1].body).lenderType,'legal_entity');
 assert.deepEqual(x.redirects,[]);
});
test('Express management supports fixing a missing bank, checks mode and account, and keeps localized booking gate separate',async()=>{
 const x=fixture();
 const state={state:'needs_information',connectApi:v1,accountId,detailsSubmitted:true,bankPayoutsReady:false,paidBookingEnabled:false};
 const labels=new Set();
 for(const lang of ['lt','en','es','de','ru']){
  x.setLanguage(lang);x.apply(state);
  assert.equal(x.find('openStripeDashboardBtn').hidden,false);
  labels.add(x.find('openStripeDashboardBtn').textContent);
  assert.equal(x.find('rioLiveV1BookingGate').hidden,false);
  assert.notEqual(x.find('rioLiveV1BookingGate').textContent,'');
 }
 assert.equal(labels.size,5);
 for(const other of [{mode:'test',accountId},{mode:'live',accountId:'acct_other'}]){
  x.respond({[login]:{...other,url:'https://connect.stripe.com/express/link'}});
  await x.press('openStripeDashboardBtn');assert.equal(x.redirects.length,0);
 }
 x.respond({[login]:{mode:'live',accountId,url:'https://connect.stripe.com/express/link'}});
 await x.press('openStripeDashboardBtn');assert.equal(x.redirects.length,1);
 x.setOwner('supplier-b');await x.press('openStripeDashboardBtn');assert.equal(x.redirects.length,1);
});
