import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
const file=p=>fs.readFileSync(new URL(p,import.meta.url),'utf8');
const app=file('./app.js'), html=file('./index.html'), moduleSource=file('./modules/p2-payout-guidance.js');
const slice=(a,b)=>{const start=app.indexOf(a),end=app.indexOf(b,start);assert.ok(start>=0&&end>start);return app.slice(start,end);};
const fragment=slice('const payoutStatusCopy=','function syncInstantBookEligibility')+
 slice('async function refreshLiveStripeStatus','let stripeConnectInstance')+
 slice('const stripeOnboardingText=',"document.getElementById('simulateWebhookBtn')");
const deep=slice("  if(view==='supplier-payouts'","  if(view==='my-bookings'");
function fixture(language='lt'){
 const el=()=>{const o={hidden:false,textContent:'',handlers:{},children:[],dataset:{},classList:{toggle(){},contains(){return true;}},setAttribute(){},removeAttribute(){},before(){},after(){},addEventListener(key,handler){this.handlers[key]=handler;},append(...nodes){for(const node of nodes){node.parentElement=this;this.children.push(node);}},replaceChildren(){this.children.length=0;},getAttribute(){return 'true';},querySelector(){return this;}};return o;};
 const elements=new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(([,id])=>[id,el()]));
 const byId=id=>elements.get(id)||null;
 const box=el();el().append(box);const bankCopy=el(),support=el();box.append(bankCopy,support);box.querySelector=()=>support;
 const panel=byId('supplierPaymentsPanel');const setupSteps=el();
 panel.querySelector=s=>s.includes('bankHelp')?bankCopy:s.includes('setup-steps')?setupSteps:byId(s.slice(1));
 const owner={userId:'owner',role:'supplier'};
 const calls=[],events=[],config={paidBookingEnabled:false};
 let st={state:'not_created',connectApi:'v1_express_sct_live'};
 const document={documentElement:{lang:language},title:'mock',getElementById:byId,addEventListener(){},dispatchEvent(e){events.push(e.type);},createElement:el};
 const history={replaceState(...args){history.latest=args[2];}};
 const location={href:'https://mock.invalid/?view=supplier-payouts&stripe_onboarding=return',assign(v){location.latest=v;}};
 const window={location,rioSelfServiceText:()=>language==='lt'?'Aktyvuoti išmokas':'Activate payouts'};
 const ctx=vm.createContext({document,window,location,history,URL,URLSearchParams,Intl,currentServerUser:owner,
 supplierPayoutVerified:false,syncInstantBookEligibility(){},CustomEvent:class{constructor(type){this.type=type;}},
 rioSupplierUiReady:Promise.resolve(),refreshServerUser:async()=>{},
 apiJson:async(path)=>{calls.push(path);return path.endsWith('/status')?{...st}:path==='/api/config'?config:
 {url:'https://connect.stripe.com/mock',connectApi:'v1_express_sct_live',mode:'hosted'};},
 ensureStripeAccount:async()=>{calls.push('create');return {...st,accountId:'acct_mock'};}});
 vm.runInContext(fragment+'\n'+moduleSource,ctx);
 const refresh=async(next)=>{st={connectApi:'v1_express_sct_live',...next};await byId('refreshStripeStatusBtn').handlers.click();};
 const choose=type=>{const select=byId('stripeLegalEntityType');select.value=type;select.handlers.change();};
 return {byId,ctx,refresh,calls,events,box,location,history,choose};
}
test('one customer activation action, disclosure and Lithuanian/English/Spanish/German/Russian payout titles',async()=>{
 for(const [lang,label] of Object.entries({lt:'Nuomotojo tipas',en:'Lender type',es:'Tipo de arrendador',de:'Vermietertyp',ru:'Тип арендодателя'})){
  const {byId,box,refresh,choose,calls}=fixture(lang);
  await refresh({state:'not_created'});
  assert.equal(byId('rioPayoutLenderType').textContent,label);
  assert.equal(byId('rioPayoutTypeField').hidden,false);
  assert.equal(byId('connectStripeBtn').disabled,true);
  assert.notEqual(byId('rioPayoutTypePrivate').textContent,byId('rioPayoutTypeIndividual').textContent);
  assert.notEqual(byId('rioPayoutTypeCompany').textContent,byId('rioPayoutTypeIndividual').textContent);
  choose('private');
  assert.equal(byId('connectStripeBtn').hidden,true);
  assert.equal(byId('rioPayoutPrivateInfo').hidden,false);
  const button=byId('connectStripeBtn');
  await button.handlers.click({currentTarget:button,preventDefault(){},stopImmediatePropagation(){}});
  assert.equal(calls.includes('create'),false);
  assert.equal(calls.includes('/api/stripe/connect/hosted-onboarding-link'),false);
  choose('individual');
  assert.equal(byId('connectStripeBtn').hidden,false);
  assert.equal(byId('connectStripeBtn').disabled,false);
  assert.equal(byId('openStripeDashboardBtn').hidden,true);
  assert.equal(box.hidden,true);
  assert.ok(byId('rioLiveV1BankIntro').parentElement.className.includes('payout-disclosure'));
 }
});
test('existing owner continues without create and raw requirement keys never appear',async()=>{
 const {byId,refresh,calls,location,choose}=fixture();
 await refresh({state:'needs_information',detailsSubmitted:true,accountId:'acct_mock',currentlyDue:['individual.secret_field']});
 await refresh({state:'not_created'});choose('private');
 await refresh({state:'needs_information',detailsSubmitted:true,accountId:'acct_mock',currentlyDue:['individual.secret_field']});
 assert.equal(byId('rioPayoutTypeField').hidden,true);
 assert.equal(byId('rioPayoutLenderTruthNotice').hidden,false);
 assert.equal(byId('openStripeDashboardBtn').hidden,false);
 assert.equal(byId('stripeLiveMessage').textContent.includes('individual.secret_field'),false);
 const button=byId('connectStripeBtn');
 await button.handlers.click({currentTarget:button,preventDefault(){},stopImmediatePropagation(){}});
 assert.equal(calls.includes('create'),false);
 assert.equal(location.latest,'https://connect.stripe.com/mock');
});
test('verified payouts show history and hide activation while paid-order gate is still closed',async()=>{
 const {byId,refresh,box}=fixture();
 await refresh({state:'active',detailsSubmitted:true,recipientTransfersReady:true,bankPayoutsReady:true,payoutsEnabled:true,
 accountId:'acct_mock',lastBankPayout:{currency:'eur',amount:1234,status:'paid'}});
 assert.equal(byId('connectStripeBtn').hidden,true);
 assert.equal(byId('rioLiveV1BookingGate').hidden,false);
 assert.equal(box.hidden,false);
 assert.match(byId('stripeStatusBadge').textContent,/parengtos/);
 await refresh({state:'retry_after_permission'});
 assert.equal(byId('connectStripeBtn').disabled,true);
 assert.equal(box.hidden,true);
});
test('authenticated hosted return opens the section and refreshes the real status path',async()=>{
 const {ctx,calls,events,history}=fixture();
 await vm.runInContext("(async()=>{const view='supplier-payouts',qs=new URLSearchParams(location.href.split('?')[1]);"+deep+'})()',ctx);
 assert.deepEqual(events,['rentinorbit:open-supplier-payouts']);
 assert.deepEqual(calls,['/api/stripe/connect/status','/api/config']);
 assert.equal(history.latest,'/');
});

test('verified readiness keeps the bank action large and uses the responsive payout grid',async()=>{
 const {byId,refresh}=fixture();
 await refresh({state:'active',detailsSubmitted:true,recipientTransfersReady:true,bankPayoutsReady:true,payoutsEnabled:true,accountId:'acct_mock'});
 assert.equal(byId('stripeStatusBadge').className,'status confirmed');
 assert.equal(byId('openStripeDashboardBtn').hidden,false);
 assert.match(html,/#supplierPaymentsPanel #openStripeDashboardBtn\s*\{[^}]*width: 100%[^}]*min-height: 44px/);
 assert.match(html,/@media \(max-width: 740px\)\s*\{\s*#rioPayoutSettingsGrid, #supplierPaymentsPanel \.stripe-action-stack \{ grid-template-columns: minmax\(0, 1fr\)/);
 assert.match(html,/#supplierPaymentsPanel #stripeStatusBadge\.confirmed[\s\S]*?color: #15583b/);
});
