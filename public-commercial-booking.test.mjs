import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {listingBookingActionAvailable} from './modules/public-commercial-booking.js';
import {LIVE_EXPRESS_V1_CONNECT_API as v1} from './modules/connect-readiness.js';

function setup(t){
 const db=new DatabaseSync(':memory:');
 t.after(()=>db.close());
 db.exec(`CREATE TABLE app_users(user_id TEXT,email TEXT,role TEXT,marketplace_trader_status TEXT,
  marketplace_trader_declared_at TEXT,marketplace_trader_verified_at TEXT);
  CREATE TABLE marketplace_trader_profiles(user_id TEXT,eu_compliance_certified INTEGER,submitted_at TEXT,verified_at TEXT);
  CREATE TABLE marketplace_trader_review_audit(user_id TEXT,decision TEXT,source_submitted_at TEXT,reviewed_at TEXT);
  CREATE TABLE stripe_connections(stripe_account_id TEXT,user_id TEXT,user_email TEXT,connect_api TEXT);
  CREATE TABLE connect_v1_verified_events(event_id TEXT,account_id TEXT,user_id TEXT);
  CREATE TABLE connect_v1_readiness(account_id TEXT,user_id TEXT,event_id TEXT,recipient_transfers_ready INTEGER,bank_payouts_ready INTEGER);
  INSERT INTO app_users VALUES('owner','owner@example.test','supplier','trader','2026-01-01','2026-01-03');
  INSERT INTO marketplace_trader_profiles VALUES('owner',1,'2026-01-02','2026-01-03');
  INSERT INTO marketplace_trader_review_audit VALUES('owner','approved','2026-01-02','2026-01-03');
  INSERT INTO connect_v1_verified_events VALUES('test-evt','acct_mock','owner');
  INSERT INTO connect_v1_readiness VALUES('acct_mock','owner','test-evt',1,1);`);
 db.prepare('INSERT INTO stripe_connections VALUES(?,?,?,?)').run('acct_mock','owner','owner@example.test',v1);
 const listing={id:'listing',ownerEmail:'owner@example.test',bookingMode:'request',deposit:5};
 const runtime={mode:'live',depositEnabled:true,newBookingRecipient:()=>({account_id:'acct_mock',connect_api:v1})};
 const input={db,listing,providerMode:'live',commercialRuntime:runtime,
  readListingRisk:()=>({revision:'current',currentDeclarations:[{}]})};
 return {db,listing,runtime,input,available:(changes={})=>listingBookingActionAvailable({...input,...changes})};
}
test('shows live CTA only with per-listing legal, mapped recipient, bank, deposit, and revision evidence',t=>{
 const {db,listing,runtime,available}=setup(t);
 assert.equal(available(),true);
 assert.equal(available({listing:{...listing,bookingMode:'instant'}}),false);
 assert.equal(available({readListingRisk:()=>({revision:'current',currentDeclarations:[]})}),false);
 assert.equal(available({commercialRuntime:{...runtime,depositEnabled:false}}),false);
 assert.equal(available({commercialRuntime:{...runtime,newBookingRecipient:()=>{throw Error('missing');}}}),false);
 db.exec("UPDATE connect_v1_readiness SET bank_payouts_ready=0");
 assert.equal(available(),false);
 db.exec("UPDATE connect_v1_readiness SET bank_payouts_ready=1,user_id='another'");
 assert.equal(available(),false);
 db.exec("UPDATE connect_v1_readiness SET user_id='owner'; DELETE FROM connect_v1_verified_events");
 assert.equal(available(),false);
 db.exec("INSERT INTO connect_v1_verified_events VALUES('test-evt','acct_mock','owner'); UPDATE app_users SET marketplace_trader_status='private'");
 assert.equal(available(),false);
 db.exec("UPDATE app_users SET marketplace_trader_status='trader'; UPDATE marketplace_trader_profiles SET submitted_at='2026-01-04'");
 assert.equal(available(),false);
});
test('catalogue and unsupported live mode are browse-only; Sandbox requests are preserved',t=>{
 const {available}=setup(t);
 for(const name of ['catalogOnly','listingIntakeOnly','onboardingOnly'])assert.equal(available({[name]:true}),false);
 assert.equal(available({commercialRuntime:null}),false);
 assert.equal(available({commercialRuntime:{mode:'test'},providerMode:'test'}),true);
 assert.equal(available({commercialRuntime:null,providerMode:'none'}),true);
});
const app=readFileSync(new URL('./app.js',import.meta.url),'utf8');
const clip=(start,end)=>{
  const a=app.indexOf(start),b=app.indexOf(end,a);
  assert.ok(a>=0&&b>a);return app.slice(a,b);
};
function browser(apiJson){
 const enabled=[], buttons=new Map(['detailRentBtn','detailAvailabilityBtn'].map(id=>[id,{disabled:false,addEventListener(){},focus(){}}]));
 const content={dataset:{},innerHTML:''},modal={classList:{add(){},remove(){}},setAttribute(){}};
 const close={addEventListener(){}};
 const entries=new Map([...buttons,['listingDetailContent',content],['listingDetailModal',modal],['closeListingDetailModal',close]]);
 const ui={document:{body:{classList:{contains:()=>false}},documentElement:{lang:'en'},getElementById:id=>entries.get(id)},
  window:{rentinorbitOpenAvailabilityV145:id=>enabled.push(id)},apiJson,
  loadUniversalListings:()=>[{id:'ready',title:'Ready'},{id:'blocked',title:'Blocked'}], getCurrentSearchContext:()=>({}),calculateListingPreview:()=>({}),
  safeImageUrl:()=>null,escapeHtml:x=>String(x),uiText:x=>x,rioTraderNoticeMarkup:()=>'',setTimeout(){}};
 runInNewContext(clip('let availabilityRequestSequence=0;','async function renderAvailabilityCalendar')+
   clip('let listingDetailRequestSequence=0;','const v27RenderListings='),ui);
 return {ui,enabled,buttons,content};
}
test('missing, false, or other-listing response cannot open the checkout or show its CTA',async()=>{
 for(const evidence of [undefined,false,'true']){
  const {ui,content,enabled}=browser(async p=>p.endsWith('/trader-disclosure')?{listingId:'blocked',bookingActionAvailable:evidence}:{});
  await ui.openAvailabilityCalendar('blocked');
  assert.equal(enabled.length,0);
  assert.doesNotMatch(content.innerHTML,/id="detailRentBtn"/);
  assert.match(content.innerHTML,/Bookings are not available yet/);
 }
 const {ui,enabled}=browser(async()=>({listingId:'ready',bookingActionAvailable:true}));
 await ui.openAvailabilityCalendar('blocked');
 assert.equal(enabled.length,0);
 await ui.openAvailabilityCalendar('ready');
 assert.deepEqual(enabled,['ready']);
});
test('slower positive response cannot replace a newer blocked listing',async()=>{
 let resolveReady;
 const old=new Promise(resolve=>{resolveReady=resolve;});
 const {ui,content,buttons}=browser(async p=>p.includes('/ready/trader-disclosure')?old:
  p.includes('/blocked/trader-disclosure')?{listingId:'blocked',bookingActionAvailable:false}:{});
 const first=ui.openListingDetail('ready');
 assert.equal(buttons.get('detailRentBtn').disabled,true);
 await ui.openListingDetail('blocked');
 resolveReady({listingId:'ready',bookingActionAvailable:true});
 await first;
 assert.match(content.innerHTML,/<h2>Blocked<\/h2>/);
 assert.doesNotMatch(content.innerHTML,/id="detailRentBtn"/);
});
