import {checkPrivatePilot} from './private-sct-pilot.js';
import {openPrivatePilotReviewerGuard,installPrivatePilotReviewerAdmission} from './private-pilot-platform-proof.js';
import {zonedLocalToUtc} from './supplier-response-clock-v187.js';
import {createDamageSettlement} from './commercial-sct-damage-settlement.js';
import {previewCancellationSplit} from './commercial-cancellation-preview.js';
import {commissionSeriesYear,createCommissionCompletion} from './commission-completion.js';
// Prepared commercial SCT execution. Disabled until a separately approved cutover.
// Based on the verified TEST state machine; independent LIVE tables, bindings and proof policy.
import {createCommercialWebhookHandler} from './commercial-sct-webhooks.js';
import {createHash} from 'node:crypto';
import fs from 'node:fs';import path from 'node:path';import os from 'node:os';
import {assertPlatformCostConfiguration,calculatePlatformCostSplit,PLATFORM_COST_POLICY} from './platform-cost-policy.js';
import {isIsolatedStripeTestClient} from './isolated-stripe-test-client.js';
import {createCommercialStripeClient,isCommercialStripeClient} from './commercial-sct-client.js';
import {installCommercialBindings,reserveCommercialBinding,bindCommercialPaymentIntent,getCommercialBinding} from './commercial-sct-bindings.js';
import {planCommercialPaymentIntent,verifyCommercialPaymentIntent,reconcileCommercialPayment,inspectCommercialRecipient} from './commercial-sct-policy.js';
import {assertLiveCommercialTrader} from './commercial-live-trader-gate.js';
import {LIVE_EXPRESS_V1_CONNECT_API as LIVE_EXPRESS_V1,readLiveExpressRecipientReadiness} from './connect-readiness.js';
const fail=code=>{throw Object.assign(new Error(code),{code});};
const unexpectedDepositHold='Deposit canceled outside a verified release; review required';
const idOf=v=>typeof v==='string'?v:v?.id;
const digest=value=>createHash('sha256').update(value).digest('hex');
export const COMMERCIAL_SANDBOX_PLATFORM='acct_1UT4JCLM72MR015z';
export const COMMERCIAL_SANDBOX_RECIPIENT='acct_1UdAsYLM72k4RDTw';

export function commercialRentalEnd(date){
 if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date))return NaN;
 const midnight=new Date(date+'T00:00:00Z');
 if(!Number.isFinite(+midnight)||midnight.toISOString().slice(0,10)!==date)return NaN;
 const [year,month,day]=date.split('-').map(Number);
 return +zonedLocalToUtc({year,month,day,hour:23,minute:59,second:59},'Europe/Vilnius');
}

export function createCommercialSctRuntime(options){
 return openRuntime(options,true);
}

export async function createCommercialSandboxRuntime(options){
 const {env,stripe}=options;
 if(process.env.NODE_ENV!=='test'||env.NODE_ENV!=='test'||env.STRIPE_MODE!=='test'||
    env.RENTINORBIT_COMMERCIAL_SANDBOX!=='true'||env.RENTINORBIT_STAGING!=='true'||
    env.HOST!=='127.0.0.1'||env.RAILWAY_VOLUME_MOUNT_PATH||env.DATABASE_URL||
    env.COMMERCIAL_SCT_RUNTIME_ENABLED==='true'||env.CONNECT_ONBOARDING_ONLY_ENABLED==='true'||
    env.COMMERCIAL_STRIPE_PLATFORM_ACCOUNT_ID!==COMMERCIAL_SANDBOX_PLATFORM||
    !isIsolatedStripeTestClient(stripe,env.STRIPE_SECRET_KEY))fail('COMMERCIAL_SANDBOX_ISOLATION_REQUIRED');
 return openRuntime(options,false);
}

async function openRuntime(options,live){
 const {db,stripe,env}=options;
 if((live&&(env.COMMERCIAL_SCT_RUNTIME_ENABLED!=='true'||env.STRIPE_MODE!=='live'))||env.PRIVATE_TEST_ENABLED==='true'||env.RENTINORBIT_SCT_TEST_RUNTIME==='true'||env.COMMERCIAL_SCT_POLICY_VERSION!=='sct-a-15-85-v1')fail('COMMERCIAL_EXECUTION_NOT_APPROVED');
 if(live&&!isCommercialStripeClient(stripe,env.STRIPE_SECRET_KEY))fail('COMMERCIAL_TRUSTED_CLIENT_REQUIRED');
 const expected=env.COMMERCIAL_STRIPE_PLATFORM_ACCOUNT_ID;
 if(!/^acct_[A-Za-z0-9]+$/.test(expected||''))fail('COMMERCIAL_PLATFORM_ACCOUNT_REQUIRED');
 const root=env.COMMERCIAL_SCT_STORAGE_ROOT;
 if(typeof root!=='string'||!path.isAbsolute(root)||path.resolve(root)!==root||
  (env.NODE_ENV!=='test'&&root!=='/data/commercial-v1')||
  (env.NODE_ENV==='test'&&!root.startsWith(fs.realpathSync(os.tmpdir())+path.sep)))fail('COMMERCIAL_NEW_STORAGE_REQUIRED');
 let current=path.parse(root).root;for(const part of root.slice(current.length).split(path.sep)){current=path.join(current,part);if(fs.lstatSync(current).isSymbolicLink())fail('COMMERCIAL_STORAGE_SYMLINK');}
 const file=path.join(root,'commercial.sqlite'),markerFile=path.join(root,'.rentinorbit-commercial.json');
 for(const p of [file,markerFile])if(fs.lstatSync(p).isSymbolicLink()||fs.realpathSync(p)!==p)fail('COMMERCIAL_STORAGE_SYMLINK');
 const marker=JSON.parse(fs.readFileSync(markerFile,'utf8'));
 if(marker.version!==1||marker.purpose!==(live?'fresh-commercial-live':'temporary-commercial-sandbox')||marker.platformAccount!==expected||marker.policy!=='sct-a-15-85-v1'||fs.realpathSync(db.name)!==file)fail('COMMERCIAL_STORAGE_BINDING_MISMATCH');
 for(const table of ['sct_booking_bindings','sct_test_enrollments','sct_test_commands']){
  if(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table)&&db.prepare(`SELECT 1 FROM ${table} LIMIT 1`).get())fail('COMMERCIAL_TEST_DATA_PRESENT');
 }
 const enrolled=!!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='commercial_sct_enrollments'").get();
 if(db.prepare(`SELECT 1 FROM rental_bookings b WHERE COALESCE(b.stripe_payment_intent_id,'')!='' ${enrolled?'AND NOT EXISTS (SELECT 1 FROM commercial_sct_enrollments e WHERE e.booking_id=b.booking_id)':''} LIMIT 1`).get())fail('COMMERCIAL_HISTORICAL_FINANCIAL_DATA');
 // Read-only account identity check before installing tables or authorizing financial work.
 const account=await stripe.accounts.retrieve();
 const reviewerEnabled=live&&env.PRIVATE_PILOT_REVIEWER_PLATFORM_PROOF_ENABLED==='true';
 let connectAccount;
 if(live&&env.NODE_ENV==='production'){
  const connectKey=env.CONNECT_ONBOARDING_SECRET_KEY;
  if(!/^rk_live_[A-Za-z0-9_-]{12,}$/.test(connectKey||'')||connectKey===env.STRIPE_SECRET_KEY||
     env.CONNECT_PLATFORM_ACCOUNT_ID!==expected)fail('COMMERCIAL_SEPARATE_ONBOARDING_KEY_REQUIRED');
  connectAccount=await createCommercialStripeClient(connectKey).accounts.retrieve();
  if(connectAccount?.id!==expected)fail('COMMERCIAL_LIVE_CONNECT_PLATFORM_MISMATCH');
 }
 const liveDeposit=live&&env.COMMERCIAL_SCT_LIVE_DEPOSIT_APPROVED==='true';
 const balanceLive=(!live||liveDeposit||reviewerEnabled)?(await stripe.balance.retrieve()).livemode:undefined;
 if((!live||liveDeposit)&&balanceLive!==live)
  fail(live?'COMMERCIAL_LIVE_DEPOSIT_MODE_MISMATCH':'COMMERCIAL_SANDBOX_MODE_MISMATCH');
 const reviewerGuard=reviewerEnabled?openPrivatePilotReviewerGuard({db,env,platform:expected,paymentAccount:account,connectAccount,balanceLive,now:options.now??Date.now}):null;
 if(!reviewerGuard&&(account.id!==expected||(live&&(account.charges_enabled!==true||account.payouts_enabled!==true||account.details_submitted!==true||account.capabilities?.card_payments!=='active'||account.requirements?.disabled_reason||!Array.isArray(account.requirements?.currently_due)||account.requirements.currently_due.length||!Array.isArray(account.requirements?.past_due)||account.requirements.past_due.length))||(!live&&account.charges_enabled!==true)))fail('COMMERCIAL_PLATFORM_NOT_READY');
 assertPlatformCostConfiguration(env,{checkDefaultCommission:false});db.pragma('synchronous = FULL');
 if(db.pragma('synchronous',{simple:true})!==2)fail('COMMERCIAL_DURABLE_JOURNAL_REQUIRED');
 return createRuntime(options,live,reviewerGuard);
}
function createRuntime({db,stripe,env,now=Date.now,onPaymentSettled=()=>{},onRefundSettled=()=>{},onCommissionReady=()=>{}},live,reviewerGuard=null){
 assertPlatformCostConfiguration(env,{checkDefaultCommission:false});
 const feePayer='platform';
 const depositEnabled=live?env.COMMERCIAL_SCT_LIVE_DEPOSIT_APPROVED==='true':env.COMMERCIAL_SCT_DEPOSIT_TEST==='true';
 if(depositEnabled)db.exec('CREATE TABLE IF NOT EXISTS commercial_sct_deposit_attempts(booking_id TEXT PRIMARY KEY, created_ms INTEGER NOT NULL, payload_digest TEXT NOT NULL)');
 if(depositEnabled)db.exec('CREATE TABLE IF NOT EXISTS commercial_sct_deposit_claims(booking_id TEXT PRIMARY KEY, intent_id TEXT NOT NULL UNIQUE, amount INTEGER NOT NULL, reason TEXT NOT NULL, created_ms INTEGER NOT NULL, status TEXT NOT NULL)');
 const damage=depositEnabled&&(live||env.COMMERCIAL_SCT_DAMAGE_SETTLEMENT_TEST==='true')
  ?createDamageSettlement({db,stripe,platformAccount:env.COMMERCIAL_STRIPE_PLATFORM_ACCOUNT_ID,live,now}):null;
 const mode=live?'live':'test';
 const currentV2Api='v2_recipient_sct_'+mode;
 installCommercialBindings(db,mode);
 if(reviewerGuard)installPrivatePilotReviewerAdmission(db);
 const commission=createCommissionCompletion({db,env,depositSettlementEnabled:depositEnabled,damageCompletion,cancellationDecision:id=>cancellation(id),now:()=>new Date(now())});
 db.exec(`CREATE TABLE IF NOT EXISTS commercial_sct_recipients(
  email TEXT PRIMARY KEY COLLATE NOCASE,account_id TEXT NOT NULL UNIQUE,entity_type TEXT NOT NULL,
  connect_api TEXT NOT NULL DEFAULT '${currentV2Api}');
 CREATE TABLE IF NOT EXISTS commercial_sct_enrollments(
  booking_id TEXT PRIMARY KEY,fee_payer TEXT NOT NULL,deadline_ms INTEGER NOT NULL,
  hold_reason TEXT,processor_fee_cents INTEGER,supplier_transfer_cents INTEGER);
 CREATE TABLE IF NOT EXISTS commercial_sct_commands(
  booking_id TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('payment','refund','transfer','cancel')),
  command_key TEXT NOT NULL UNIQUE,payload_json TEXT NOT NULL,status TEXT NOT NULL,
  provider_id TEXT UNIQUE,created_ms INTEGER NOT NULL,payload_digest TEXT NOT NULL,PRIMARY KEY(booking_id,kind));`);
 // Legacy mappings were exclusively v2. Pin their API family without changing
 // any recipient, payment binding, or existing cost policy.
 if(!db.prepare('PRAGMA table_info(commercial_sct_recipients)').all().some(column=>column.name==='connect_api'))
  db.exec(`ALTER TABLE commercial_sct_recipients ADD COLUMN connect_api TEXT NOT NULL DEFAULT '${currentV2Api}'`);
 const rehearsal=process.env.NODE_ENV==='test'&&env.NODE_ENV==='test'&&env.COMMERCIAL_CANCELLATION_REHEARSAL==='true';
 const cancellationTable=rehearsal?'commercial_cancellation_rehearsals':'commercial_sct_cancellations';
 const partialCancellationApproved=rehearsal||live&&env.COMMERCIAL_SCT_LIVE_PARTIAL_CANCELLATION_APPROVED==='true'&&
  env.COMMISSION_ACCOUNTING_REVIEWED==='true'&&env.COMMISSION_ISSUANCE_ENABLED==='true';
 db.exec(`CREATE TABLE IF NOT EXISTS ${cancellationTable}(
  booking_id TEXT PRIMARY KEY, refund_cents INTEGER NOT NULL, requested_ms INTEGER NOT NULL)`);
 const cancellation=id=>db.prepare(`SELECT * FROM ${cancellationTable} WHERE booking_id=?`).get(id);
 const owned=id=>!!db.prepare('SELECT 1 FROM commercial_sct_enrollments WHERE booking_id=?').get(id);
 const row=id=>db.prepare('SELECT * FROM rental_bookings WHERE booking_id=?').get(id);
 const enrollment=id=>db.prepare('SELECT * FROM commercial_sct_enrollments WHERE booking_id=?').get(id);
 const command=(id,kind)=>db.prepare('SELECT * FROM commercial_sct_commands WHERE booking_id=? AND kind=?').get(id,kind);
 const binding=id=>{const b=getCommercialBinding(db,id);
  if(b&&b.platformAccount!==env.COMMERCIAL_STRIPE_PLATFORM_ACCOUNT_ID)fail('COMMERCIAL_PLATFORM_BINDING_CONFLICT');if(!owned(id)||!b)fail('SCT_NEW_BOOKING_REQUIRED');return b;};
 function held(id,{allowResolvedRentalDisputes=false,reconcileCanceledDeposit=false}={}){
  const reason=enrollment(id)?.hold_reason;
  if(reason&&(!reconcileCanceledDeposit||reason!==unexpectedDepositHold||
    db.prepare('SELECT 1 FROM commercial_sct_hold_evidence WHERE booking_id=? AND reason<>?').get(id,reason)))return true;
  if(db.prepare("SELECT 1 FROM commercial_sct_dispute_settlements WHERE booking_id=? AND outcome='lost'").get(id))return true;
  const supplier=db.prepare(`SELECT s.status FROM rental_bookings b JOIN rental_listings l USING(listing_id)
   JOIN supplier_onboarding s ON s.email=l.owner_email COLLATE NOCASE WHERE b.booking_id=?`).get(id);
  if(supplier?.status==='suspended')return true;
  for(const table of ['rental_disputes','stripe_rental_disputes'])
   if(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table)&&
    db.prepare(`SELECT 1 FROM ${table} WHERE booking_id=? ${table==='rental_disputes'&&allowResolvedRentalDisputes?"AND (status!='resolved' OR resolved_at IS NULL OR trim(COALESCE(resolution,''))='')":''} LIMIT 1`).get(id))return true;
  return false;
 }
 const readMapping=email=>db.prepare('SELECT * FROM commercial_sct_recipients WHERE email=? COLLATE NOCASE').get(email);
 const readDestination=accountId=>db.prepare('SELECT * FROM commercial_sct_recipients WHERE account_id=?').get(accountId);
 const userFor=email=>db.prepare("SELECT user_id,email FROM app_users WHERE email=? COLLATE NOCASE AND role IN ('supplier','admin')").get(email);
 const connectionFor=user=>db.prepare('SELECT * FROM stripe_connections WHERE user_id=? AND user_email=? COLLATE NOCASE').get(user.user_id,user.email);
 function pinLiveV1({email,account_id,entity_type,connect_api}){
  // Onboarding flags extend the accepted API family, not commercial execution.
  // The runtime has already required independent commercial authorization.
  if(!live||!(env.CONNECT_ACCOUNTS_V1_GENERAL_ENABLED==='true'||env.CONNECT_ACCOUNTS_V1_LIVE_ENABLED==='true'))
   fail('COMMERCIAL_LIVE_EXPRESS_V1_DISABLED');
  if(connect_api!==LIVE_EXPRESS_V1||!['individual','company'].includes(entity_type)||!/^acct_[A-Za-z0-9]+$/.test(account_id||'')||
     account_id===env.COMMERCIAL_STRIPE_PLATFORM_ACCOUNT_ID)fail('COMMERCIAL_AUTHENTICATED_RECIPIENT_BINDING_REQUIRED');
  const user=userFor(email);
  if(!user||!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='sct_supplier_onboarding'").get())
   fail('COMMERCIAL_AUTHENTICATED_RECIPIENT_BINDING_REQUIRED');
  const connection=connectionFor(user);
  const row=db.prepare('SELECT * FROM sct_supplier_onboarding WHERE user_id=? AND user_email=? COLLATE NOCASE').get(user.user_id,user.email);
  const accountOwners=db.prepare('SELECT user_id FROM stripe_connections WHERE stripe_account_id=?').all(account_id);
  if(!connection||connection.stripe_account_id!==account_id||connection.connect_api!==LIVE_EXPRESS_V1||
     accountOwners.length!==1||accountOwners[0].user_id!==user.user_id||
     !row||row.status!=='created'||row.account_id!==account_id||row.entity_type!==entity_type||row.mode!=='live'||
     row.platform_account!==env.COMMERCIAL_STRIPE_PLATFORM_ACCOUNT_ID||
     row.request_key!==`sct-recipient-accounts-v1:live:${row.platform_account}:${user.user_id}:v1`||
     typeof row.payload!=='string'||row.digest!==digest(row.payload))
   fail('COMMERCIAL_AUTHENTICATED_RECIPIENT_BINDING_REQUIRED');
  return row;
 }
 async function recipient(mapping){
  if(mapping.connect_api===LIVE_EXPRESS_V1){
   const pinned=pinLiveV1(mapping),readiness=await readLiveExpressRecipientReadiness(stripe,pinned);
   if(!readiness.detailsSubmitted||!readiness.recipientTransfersReady||!readiness.payoutsEnabled||!readiness.bankPayoutsReady)
    fail('COMMERCIAL_LIVE_EXPRESS_V1_RECIPIENT_NOT_READY');
   const current=pinLiveV1(mapping);
   if(current.request_key!==pinned.request_key||current.digest!==pinned.digest)
    fail('COMMERCIAL_AUTHENTICATED_RECIPIENT_BINDING_REQUIRED');
   return readiness;
  }
  if(mapping.connect_api!==currentV2Api)fail('COMMERCIAL_AUTHENTICATED_RECIPIENT_BINDING_REQUIRED');
  const {account_id:accountId,entity_type:entityType}=mapping;
  if(!live&&accountId!==COMMERCIAL_SANDBOX_RECIPIENT)fail('COMMERCIAL_SANDBOX_RECIPIENT_MISMATCH');
  const account=await stripe.v2.core.accounts.retrieve(accountId,{
   include:['identity','configuration.recipient','configuration.merchant','requirements','defaults']});
  if(account.livemode!==live)fail('COMMERCIAL_RECIPIENT_NOT_LIVE');
  const result=inspectCommercialRecipient(account,{expectedAccountId:accountId,expectedEntityType:entityType},live);
  if(result.blocked)fail(result.blocked);
  return account;
 }
 async function registerRecipient(email,accountId,entityType,connectApi=currentV2Api){
  if(!/^[^\s@]+@[^\s@]+$/.test(email||''))fail('SCT_RECIPIENT_EMAIL_INVALID');
  function localBinding(){
   const user=userFor(email);
   if(!user)fail('SCT_SUPPLIER_NOT_FOUND');
   const existing=readMapping(email);
   if(existing&&(existing.account_id!==accountId||existing.connect_api!==connectApi||
      connectApi===LIVE_EXPRESS_V1&&existing.entity_type!==entityType))fail('COMMERCIAL_RECIPIENT_REBIND_REQUIRES_REVIEW');
   const connection=connectionFor(user);
   if(!connection||connection.stripe_account_id!==accountId||connection.connect_api!==connectApi)
    fail('COMMERCIAL_AUTHENTICATED_RECIPIENT_BINDING_REQUIRED');
  }
  const proposed={email,account_id:accountId,entity_type:entityType,connect_api:connectApi};
  localBinding();
  await recipient(proposed);
  db.transaction(()=>{
   localBinding();
   if(connectApi===LIVE_EXPRESS_V1)pinLiveV1(proposed);
   db.prepare(`INSERT INTO commercial_sct_recipients(email,account_id,entity_type,connect_api) VALUES(?,?,?,?) ON CONFLICT(email)
    DO UPDATE SET entity_type=excluded.entity_type`).run(email,accountId,entityType,connectApi);
  }).immediate();
  return {status:mode+'_recipient_verified',accountId,bankPayoutVerified:false};
 }
 function newBookingRecipient(email){
  const r=readMapping(email);
  if(!r)fail('SCT_VERIFIED_RECIPIENT_REQUIRED');
  if(r.connect_api===LIVE_EXPRESS_V1)pinLiveV1(r);
  else if(r.connect_api!==currentV2Api)fail('COMMERCIAL_AUTHENTICATED_RECIPIENT_BINDING_REQUIRED');
  return r;
 }
 function assertListingOwner(listingId,email){
  if(!db.prepare('SELECT 1 FROM rental_listings WHERE listing_id=? AND owner_email=? COLLATE NOCASE').get(listingId,email))
   fail('COMMERCIAL_AUTHENTICATED_RECIPIENT_BINDING_REQUIRED');
 }
 function bookingRecipient(bound,{expected}={}){
  const mapping=readDestination(bound.destination);
  if(!mapping)fail('SCT_RECIPIENT_MAPPING_MISSING');
  if(expected&&(mapping.connect_api!==expected.connect_api||mapping.entity_type!==expected.entity_type||
    mapping.email.toLowerCase()!==expected.email.toLowerCase()))fail('COMMERCIAL_AUTHENTICATED_RECIPIENT_BINDING_REQUIRED');
  if(mapping.connect_api===LIVE_EXPRESS_V1){
   pinLiveV1(mapping);
   assertListingOwner(bound.listingId,mapping.email);
  }else if(mapping.connect_api!==currentV2Api)fail('COMMERCIAL_AUTHENTICATED_RECIPIENT_BINDING_REQUIRED');
  return mapping;
 }
 async function bookingRecipientReady(bound,{liveV1Only=false}={}){
  const mapping=bookingRecipient(bound);
  if(!liveV1Only||mapping.connect_api===LIVE_EXPRESS_V1)await recipient(mapping);
  bookingRecipient(bound,{expected:mapping});
  return mapping;
 }
 // Local checks only. Never infer the permitted pair from the first booking.
 function assertPilotListing(listingId,ctx={}){
  if(!live)return;
  const supplier=env.COMMERCIAL_SCT_LIVE_SUPPLIER_USER_ID;
  const exact=value=>typeof value==='string'&&/^[A-Za-z0-9_-]+$/.test(value);
  if(!exact(supplier)||!exact(listingId)||listingId!==env.COMMERCIAL_SCT_LIVE_LISTING_ID)
   fail('COMMERCIAL_LIVE_PAIR_REQUIRED');
  const listing=db.prepare(`SELECT owner_email FROM rental_listings WHERE listing_id=?
   AND moderation_status='active' AND lifecycle_status='active'
   AND NOT EXISTS (SELECT 1 FROM supplier_onboarding WHERE email=owner_email COLLATE NOCASE AND status='suspended')`).get(listingId);
  if(!listing||userFor(listing.owner_email)?.user_id!==supplier)fail('COMMERCIAL_LIVE_PAIR_REQUIRED');
  const owner=db.prepare('SELECT user_id,email,role,marketplace_trader_status,marketplace_trader_declared_at FROM app_users WHERE user_id=?').get(supplier);
  if(reviewerGuard){reviewerGuard.assertPrivateScope(owner,listingId);if(ctx.start)reviewerGuard.assertFresh();}
  if(owner?.marketplace_trader_status==='private'){
   if(!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='private_sct_pilot_v1'").get())
    fail('COMMERCIAL_LIVE_PAIR_REQUIRED');
   const p=db.prepare('SELECT * FROM private_sct_pilot_v1 WHERE slot=1').get();
   if(!p)fail('COMMERCIAL_LIVE_PAIR_REQUIRED');
   const renter=db.prepare('SELECT user_id,email,role FROM app_users WHERE user_id=?').get(p.renter_id);
   const mapped=newBookingRecipient(listing.owner_email);
   if(mapped.connect_api!==LIVE_EXPRESS_V1)fail('COMMERCIAL_LIVE_PAIR_REQUIRED');
   checkPrivatePilot(p,owner,renter,{...ctx,listingId,now:now(),platform:env.COMMERCIAL_STRIPE_PLATFORM_ACCOUNT_ID,
    destination:mapped.account_id,entity:mapped.entity_type});
   if(ctx.start&&ctx.id){
    if(!db.inTransaction||db.prepare(`UPDATE private_sct_pilot_v1 SET booking_id=?,rent_cents=?,deposit_cents=?
     WHERE slot=1 AND booking_id IS NULL AND expires_ms>?`).run(ctx.id,Math.round(ctx.price.rent*100),
      Math.round(ctx.price.deposit*100),now()).changes!==1)fail('COMMERCIAL_LIVE_PAIR_REQUIRED');
    if(reviewerGuard)reviewerGuard.admit(ctx.id);
   }
   return mapped.account_id;
  }
  assertLiveCommercialTrader(db,listing.owner_email);
  const mapped=newBookingRecipient(listing.owner_email);
  if(mapped.connect_api!==LIVE_EXPRESS_V1)fail('COMMERCIAL_LIVE_PAIR_REQUIRED');
  return mapped.account_id;
 }
 function assertPilotBooking(id,session){
  if(!live)return;
  if(reviewerGuard&&session!==undefined)reviewerGuard.assertFresh();
  if(typeof id!=='string'||!id)fail('COMMERCIAL_LIVE_PAIR_REQUIRED');
  const bound=binding(id);
  const b=row(id);
  if(!b||b.listing_id!==bound.listingId||assertPilotListing(bound.listingId,{
   id,session,bound,customer:b.customer_email,bps:b.pricing_commission_bps,
   price:{rent:b.order_value,deposit:b.security_deposit_amount}
  })!==bound.destination)
   fail('COMMERCIAL_LIVE_PAIR_REQUIRED');
 }
 function assertPaidBookingTrader(bound,id){
  if(!live)return;
  assertPilotBooking(id);
  const current=binding(id);
  if(current.destination!==bound.destination||current.listingId!==bound.listingId)fail('COMMERCIAL_LIVE_PAIR_REQUIRED');
  const mapped=bookingRecipient(bound);
  assertListingOwner(bound.listingId,mapped.email);
  // assertPilotBooking rechecks the current owner and trader or private evidence.
 }
 // Called ONLY inside the transaction that inserts a brand-new booking.
 function enrollNewBooking(id,email,session){
  if(!db.inTransaction)fail('COMMERCIAL_NEW_BOOKING_TRANSACTION_REQUIRED');
  const b=row(id),r=newBookingRecipient(email);
  if(!b||!Number.isFinite(Date.parse(b.created_at))||Math.abs(now()-Date.parse(b.created_at))>30000)fail('COMMERCIAL_FRESH_BOOKING_REQUIRED');
  if(live||r.connect_api===LIVE_EXPRESS_V1)assertListingOwner(b.listing_id,r.email);
  if(live&&assertPilotListing(b.listing_id,{start:true,id,session,customer:b.customer_email,
   bps:b.pricing_commission_bps,price:{rent:b.order_value,deposit:b.security_deposit_amount}})!==r.account_id)fail('COMMERCIAL_LIVE_PAIR_REQUIRED');
  if(!b||b.status!=='pending'||b.payment_status!=='unpaid'||b.stripe_payment_intent_id||
   (!depositEnabled&&Number(b.security_deposit_amount||0)!==0)||owned(id))fail('SCT_NEW_UNPAID_NO_DEPOSIT_BOOKING_REQUIRED');
  const cents=Math.round(b.order_value*100);
  if(!Number.isSafeInteger(cents)||cents<50)fail('SCT_INVALID_AMOUNT');
  const commissionBps=b.pricing_commission_bps??PLATFORM_COST_POLICY.commissionBps;
  const {platformCommissionCents:fee,supplierCents}=calculatePlatformCostSplit(cents,commissionBps);
  if(b.pricing_snapshot_json){
   const price=JSON.parse(b.pricing_snapshot_json);
   if(price.commissionBps!==commissionBps||price.bookingAmountCents!==cents||price.commissionAmountCents!==fee||
      price.supplierAmountCents!==supplierCents||price.currency!=='EUR'||price.providerCostBearer!=='platform')
    fail('COMMERCIAL_BOOKING_PRICING_MISMATCH');
  }
  const reserved=reserveCommercialBinding(db,{id,listingId:b.listing_id,amountCents:cents,
   feeCents:fee,commissionBps,destination:r.account_id,livemode:live,platformAccount:env.COMMERCIAL_STRIPE_PLATFORM_ACCOUNT_ID},mode);
  if(reserved.blocked||reserved.alreadyExists)fail('SCT_BINDING_CONFLICT');
  db.prepare('INSERT INTO commercial_sct_enrollments(booking_id,fee_payer,deadline_ms) VALUES(?,?,?)')
   .run(id,feePayer,now()+90*86400000);
 }
 // The TEST path has its own intent and idempotency key. The rent binding
 // continues to hold only the rent amount and its original fee snapshot.
 async function authorizeDeposit(id,{verifyExistingOnly=false}={}){
  if(!verifyExistingOnly){if(reviewerGuard)reviewerGuard.assertFresh();assertPilotBooking(id);}
  if(!depositEnabled)fail('SCT_DEPOSIT_NOT_ENABLED');
  const b=binding(id), booking=row(id);
  const amount=Math.round(Number(booking.security_deposit_amount)*100);
  const canAuthorize=current=>current?.status==='confirmed'&&['unpaid','requires_payment_method','paid'].includes(current.payment_status)&&
   Math.round(Number(current.security_deposit_amount)*100)===amount&&!held(id);
  if(!Number.isSafeInteger(amount)||amount<50||!canAuthorize(booking))fail('SCT_DEPOSIT_NOT_READY');
  if(!verifyExistingOnly)assertPaidBookingTrader(b,id);
  if(live)await bookingRecipientReady(b,{liveV1Only:true});
  if(!verifyExistingOnly)assertPaidBookingTrader(b,id);
  const currentBeforeAuthorize=row(id);
  if(!canAuthorize(currentBeforeAuthorize))fail('SCT_DEPOSIT_NOT_READY');
  const metadata={purpose:'sct_security_deposit',bookingId:id,platformAccount:b.platformAccount};
  const known=currentBeforeAuthorize.security_deposit_payment_intent_id;
  if(verifyExistingOnly&&!known)fail('SCT_DEPOSIT_HANDOVER_BLOCKED');
  const payload={amount,currency:'eur',capture_method:'manual',payment_method_types:['card'],metadata};
  if(!known){
   const fingerprint=digest(JSON.stringify(payload));
   db.prepare('INSERT OR IGNORE INTO commercial_sct_deposit_attempts VALUES(?,?,?)').run(id,now(),fingerprint);
   const attempt=db.prepare('SELECT * FROM commercial_sct_deposit_attempts WHERE booking_id=?').get(id);
   if(attempt.payload_digest!==fingerprint||now()<attempt.created_ms||now()-attempt.created_ms>=23*3600000)
    fail('SCT_DEPOSIT_RECONCILIATION_REQUIRED');
  }
  if(reviewerGuard&&!verifyExistingOnly)reviewerGuard.assertFresh();
  const intent=known?await stripe.paymentIntents.retrieve(known,{expand:['latest_charge']}):
   await stripe.paymentIntents.create(payload,{idempotencyKey:`booking:${id}:sct-security-deposit:v1`});
  if(!/^pi_[A-Za-z0-9_]+$/.test(intent.id||'')||intent.livemode!==live||intent.amount!==amount||
     intent.currency!=='eur'||intent.capture_method!=='manual'||intent.transfer_data||intent.application_fee_amount||
     intent.metadata?.purpose!==metadata.purpose||intent.metadata?.bookingId!==id||
     intent.metadata?.platformAccount!==b.platformAccount||
     !['requires_payment_method','requires_confirmation','requires_action','processing','requires_capture'].includes(intent.status))
   fail('SCT_DEPOSIT_PROVIDER_BINDING_MISMATCH');
  const deadline=intent.latest_charge?.payment_method_details?.card?.capture_before;
  const plannedEnd=commercialRentalEnd(booking.end_date);
  const authorized=intent.status==='requires_capture'&&intent.amount_capturable===amount&&
    intent.amount_received===0&&Number.isSafeInteger(deadline)&&Number.isFinite(plannedEnd)&&
    deadline*1000>Math.max(now(),plannedEnd);
  const current=row(id);
  if(current.status!=='confirmed'||!['unpaid','requires_payment_method','paid'].includes(current.payment_status)||held(id))fail('SCT_DEPOSIT_NOT_READY');
  const saved=db.prepare(`UPDATE rental_bookings SET security_deposit_payment_intent_id=?,security_deposit_provider_status=?,security_deposit_status=?
   WHERE booking_id=? AND (security_deposit_payment_intent_id IS NULL OR security_deposit_payment_intent_id=?)`)
   .run(intent.id,intent.status,authorized?'authorized':'authorization_pending',id,intent.id);
  if(saved.changes!==1)fail('SCT_DEPOSIT_PROVIDER_BINDING_MISMATCH');
  if(!verifyExistingOnly){assertPaidBookingTrader(b,id);if(reviewerGuard)reviewerGuard.assertFresh();}
  return {paymentIntentId:intent.id,...(verifyExistingOnly?{}:{clientSecret:intent.client_secret}),amount:amount/100,currency:'eur',status:intent.status,depositStatus:authorized?'authorized':'authorization_pending'};
 }
 function cancellationDepositReady(booking){
  return Number(booking.security_deposit_amount||0)===0||
   depositEnabled&&booking.security_deposit_status==='released'&&
   booking.security_deposit_provider_status==='canceled'&&Boolean(booking.security_deposit_payment_intent_id);
 }
 async function verifyCancellableDeposit(id){
  const booking=row(id), amount=Math.round(Number(booking.security_deposit_amount||0)*100);
  if(amount===0)return null;
  if(!depositEnabled||!Number.isSafeInteger(amount)||amount<50||
     !booking.security_deposit_payment_intent_id||!['authorized','released'].includes(booking.security_deposit_status))
   fail('SCT_CANCELLATION_DEPOSIT_NOT_READY');
  const bound=binding(id),intent=await stripe.paymentIntents.retrieve(booking.security_deposit_payment_intent_id);
  if(intent?.id!==booking.security_deposit_payment_intent_id||intent.livemode!==live||intent.currency!=='eur'||
     intent.amount!==amount||intent.amount_received!==0||intent.capture_method!=='manual'||
     intent.metadata?.purpose!=='sct_security_deposit'||intent.metadata?.bookingId!==id||
     intent.metadata?.platformAccount!==bound.platformAccount||intent.transfer_data||intent.application_fee_amount||
     !(intent.status==='requires_capture'&&intent.amount_capturable===amount&&booking.security_deposit_status==='authorized'||
       intent.status==='canceled'&&intent.amount_capturable===0))fail('SCT_CANCELLATION_DEPOSIT_NOT_READY');
  const current=row(id);
  if(current.security_deposit_payment_intent_id!==intent.id||current.security_deposit_status!==booking.security_deposit_status)
   fail('SCT_CANCELLATION_DEPOSIT_NOT_READY');
  return intent.id;
 }
 db.exec(`CREATE TABLE IF NOT EXISTS commercial_sct_deposit_release_reviews(
  booking_id TEXT NOT NULL, intent_id TEXT NOT NULL, actor_id TEXT NOT NULL,
  review_note TEXT NOT NULL, reviewed_at TEXT NOT NULL,
  PRIMARY KEY(booking_id,intent_id))`);
 async function releaseDeposit(id,{reconcileOnly=false,reconcileCanceledDeposit=false,actorId,note}={}){
  if(reconcileCanceledDeposit&&(typeof actorId!=='string'||!actorId.trim()||
     typeof note!=='string'||note.trim().length<8||note.trim().length>1000))fail('SCT_DEPOSIT_REVIEW_REQUIRED');
  if(!depositEnabled)fail('SCT_DEPOSIT_NOT_ENABLED');
  const bound=binding(id), booking=row(id), intentId=booking.security_deposit_payment_intent_id;
  const amount=Math.round(Number(booking.security_deposit_amount)*100);
  const eligible=()=>{const current=row(id);return !held(id,{reconcileCanceledDeposit})&&
   (reconcileCanceledDeposit?reconcileOnly&&current.status==='returned'&&current.return_condition==='good'&&
    commission.readiness(id).bothAccepted:current.status==='cancelled'||
   (current.status==='returned'&&current.return_condition==='good'&&commission.readiness(id).bothAccepted));};
  if(!intentId||!Number.isSafeInteger(amount)||amount<50||!eligible())fail('SCT_DEPOSIT_RELEASE_NOT_READY');
  const verify=intent=>{
   if(intent.id!==intentId||intent.livemode!==live||intent.amount!==amount||intent.amount_received!==0||
      intent.currency!=='eur'||intent.capture_method!=='manual'||intent.metadata?.purpose!=='sct_security_deposit'||
      intent.metadata?.bookingId!==id||intent.metadata?.platformAccount!==bound.platformAccount||
      intent.transfer_data||intent.application_fee_amount)
    fail('SCT_DEPOSIT_PROVIDER_BINDING_MISMATCH');
   return intent;
  };
  let intent=verify(await stripe.paymentIntents.retrieve(intentId));
  if(intent.status!=='canceled'){
   if(reconcileOnly)fail('SCT_DEPOSIT_RELEASE_UNVERIFIED');
   if(!eligible()||!['requires_capture','requires_payment_method','requires_confirmation','requires_action'].includes(intent.status))
    fail('SCT_DEPOSIT_RELEASE_NOT_READY');
   await stripe.paymentIntents.cancel(intentId,{}, {idempotencyKey:`booking:${id}:sct-security-deposit-release:v1`});
   intent=verify(await stripe.paymentIntents.retrieve(intentId));
  }
  if(intent.status!=='canceled'||intent.amount_capturable!==0)fail('SCT_DEPOSIT_RELEASE_UNVERIFIED');
  const verifiedAt=new Date(now()).toISOString();
  return db.transaction(()=>{
  if(!eligible())fail('SCT_DEPOSIT_RELEASE_NOT_READY');
  const saved=db.prepare(`UPDATE rental_bookings SET security_deposit_status='released',
   security_deposit_provider_status='canceled',
   security_deposit_resolved_at=CASE WHEN security_deposit_status='released' THEN COALESCE(security_deposit_resolved_at,?) ELSE ? END
   WHERE booking_id=? AND security_deposit_payment_intent_id=? AND security_deposit_status!='captured'`)
    .run(verifiedAt,verifiedAt,id,intentId);
  if(saved.changes!==1)fail('SCT_DEPOSIT_PROVIDER_BINDING_MISMATCH');
  if(reconcileCanceledDeposit){
   db.prepare(`INSERT INTO commercial_sct_deposit_release_reviews
    (booking_id,intent_id,actor_id,review_note,reviewed_at) VALUES (?,?,?,?,?)
    ON CONFLICT(booking_id,intent_id) DO NOTHING`).run(id,intentId,actorId,note.trim(),verifiedAt);
   db.prepare('UPDATE commercial_sct_enrollments SET hold_reason=NULL WHERE booking_id=? AND hold_reason=?')
    .run(id,unexpectedDepositHold);
  }
  return {status:'released'};
  }).immediate();
 }
 async function captureDeposit(id,amount,reason,{reconcileOnly=false}={}){
  if(!depositEnabled)fail('SCT_DEPOSIT_NOT_ENABLED');
  const bound=binding(id), booking=row(id), intentId=booking.security_deposit_payment_intent_id;
  const total=Math.round(Number(booking.security_deposit_amount)*100);
  if(!intentId||!Number.isSafeInteger(amount)||amount<1||amount>total||
     typeof reason!=='string'||reason.length<10||reason.length>3000)fail('SCT_DEPOSIT_CLAIM_INVALID');
  const eligible=()=>{const current=row(id);return !held(id,{allowResolvedRentalDisputes:true})&&current.status==='returned'&&
   ['damaged','missing'].includes(current.return_condition)&&current.payment_status==='paid'&&
   current.security_deposit_status==='claim_pending';};
  const command=db.prepare('SELECT * FROM commercial_sct_deposit_claims WHERE booking_id=?');
  const verify=intent=>{
   if(intent.id!==intentId||intent.livemode!==live||intent.amount!==total||intent.currency!=='eur'||
      intent.capture_method!=='manual'||intent.metadata?.purpose!=='sct_security_deposit'||
      intent.metadata?.bookingId!==id||intent.metadata?.platformAccount!==bound.platformAccount||
      intent.transfer_data||intent.application_fee_amount)fail('SCT_DEPOSIT_PROVIDER_BINDING_MISMATCH');
   return intent;
  };
  let saved=command.get(id);
  if(saved&&(saved.intent_id!==intentId||saved.amount!==amount||saved.reason!==reason))fail('SCT_DEPOSIT_CLAIM_CONFLICT');
  if(saved?.status==='done')return {status:'captured',capturedAmount:amount/100};
  if(!eligible())fail('SCT_DEPOSIT_CLAIM_NOT_READY');
  const read=async()=>verify(await stripe.paymentIntents.retrieve(intentId,{expand:['latest_charge']}));
  let intent=await read();
  if(!saved||intent.status!=='succeeded'){
   if(reconcileOnly)fail('SCT_DEPOSIT_CAPTURE_UNVERIFIED');
   const deadline=intent.latest_charge?.payment_method_details?.card?.capture_before;
   if(intent.status==='canceled'&&intent.amount_received===0&&intent.amount_capturable===0)
    fail('SCT_DEPOSIT_AUTHORIZATION_ENDED');
   if(!eligible()||intent.status!=='requires_capture'||intent.amount_received!==0||intent.amount_capturable<amount)
    fail('SCT_DEPOSIT_CAPTURE_NOT_READY');
   const checkDeadline=()=>{
    if(!Number.isSafeInteger(deadline)||deadline<=0)fail('SCT_DEPOSIT_AUTHORIZATION_WINDOW_UNVERIFIED');
    if(deadline*1000<=now())fail('SCT_DEPOSIT_AUTHORIZATION_ENDED');
   };
   checkDeadline();
   // A refund, release, or recovery of an already posted capture does not
   // depend on the supplier's current bank readiness; new captures do.
   if(live)await bookingRecipientReady(bound,{liveV1Only:true});
   checkDeadline();
   if(!eligible())fail('SCT_DEPOSIT_CLAIM_NOT_READY');
   db.prepare("INSERT OR IGNORE INTO commercial_sct_deposit_claims VALUES(?,?,?,?,?,'uncertain')")
    .run(id,intentId,amount,reason,now());
   saved=command.get(id);
   if(saved.intent_id!==intentId||saved.amount!==amount||saved.reason!==reason||
      now()<saved.created_ms||now()-saved.created_ms>=23*3600000)fail('SCT_DEPOSIT_CLAIM_CONFLICT');
   checkDeadline();
   await stripe.paymentIntents.capture(intentId,{amount_to_capture:amount},
    {idempotencyKey:`booking:${id}:sct-security-deposit-capture:v1`});
   intent=await read();
  }
  if(intent.status!=='succeeded'||intent.amount_received!==amount||intent.amount_capturable!==0)
   fail('SCT_DEPOSIT_CAPTURE_UNVERIFIED');
  db.transaction(()=>{
   const updated=db.prepare(`UPDATE rental_bookings SET security_deposit_status='captured',
    security_deposit_provider_status='succeeded',security_deposit_resolved_at=?,security_deposit_resolution=?
    WHERE booking_id=? AND security_deposit_payment_intent_id=? AND security_deposit_status IN ('claim_pending','captured')`)
    .run(new Date(now()).toISOString(),reason,id,intentId);
   if(updated.changes!==1)fail('SCT_DEPOSIT_PROVIDER_BINDING_MISMATCH');
   db.prepare("UPDATE commercial_sct_deposit_claims SET status='done' WHERE booking_id=?").run(id);
  }).immediate();
  return {status:'captured',capturedAmount:amount/100};
 }
 function snapshot(id){const b=binding(id);return {...b,paymentIntentId:null,status:'confirmed',paymentStatus:'unpaid',
  paymentFlow:'separate_charges_and_transfers',financialHold:false,listingApproved:true,supplierEligible:true};}
 function damageCompletion(id){
  if(!damage||held(id,{allowResolvedRentalDisputes:true}))return null;
  const booking=row(id), posted=damage.get(id);
  if(!booking||!['damaged','missing'].includes(booking.return_condition)||
     booking.status!=='returned'||booking.security_deposit_status!=='captured'||
     booking.security_deposit_provider_status!=='succeeded'||posted?.destination!==binding(id).destination||
     !posted.transfer_id||db.prepare('SELECT 1 FROM commercial_sct_damage_adjustments WHERE booking_id=? LIMIT 1').get(id))return null;
  const claim=db.prepare("SELECT * FROM commercial_sct_deposit_claims WHERE booking_id=? AND status='done'").get(id);
  if(!claim||claim.intent_id!==booking.security_deposit_payment_intent_id||claim.amount!==posted.amount_cents)return null;
  const disputes=db.prepare("SELECT 1 FROM sqlite_master WHERE name='rental_disputes'").get()
   ?db.prepare('SELECT resolved_at FROM rental_disputes WHERE booking_id=?').all(id):[];
  const times=[booking.returned_at,booking.security_deposit_resolved_at,...disputes.map(d=>d.resolved_at)].map(Date.parse);
  if(times.some(time=>!Number.isFinite(time)||time<=0||time>now()))return null;
  return {claim,posted,completedAt:Math.max(...times)};
 }
 async function verifyDamageCompletion(id,completion){
  const booking=row(id), bound=binding(id), {claim}=completion;
  await damage.settle({bookingId:id,intentId:claim.intent_id,destination:bound.destination,amount:claim.amount,
   authorizedAmount:Math.round(Number(booking.security_deposit_amount)*100),verifyOnly:true,
   eligible:()=>Boolean(damageCompletion(id))});
 }
 function validateLocal(id,kind){
  // Reconciliation of an existing provider intent must survive pilot changes.
  binding(id);const b=row(id),e=enrollment(id);
  const damaged=kind==='transfer'&&damageCompletion(id);
  if(!b||held(id,{allowResolvedRentalDisputes:Boolean(damaged)})||e.deadline_ms<=now())fail('SCT_FINANCIAL_HOLD');
  if(kind==='payment'){
   const listing=db.prepare('SELECT * FROM rental_listings WHERE listing_id=?').get(b.listing_id);
   const mapped=newBookingRecipient(listing?.owner_email);
   if(!listing||listing.moderation_status!=='active'||listing.lifecycle_status!=='active'||mapped.account_id!==binding(id).destination)fail('SCT_LISTING_NOT_ELIGIBLE');
  }
  if(kind==='payment'&&(b.status!=='confirmed'||!['unpaid','requires_payment_method'].includes(b.payment_status)))fail('SCT_PAYMENT_NOT_READY');
  if(kind==='payment'&&db.prepare("SELECT 1 FROM commercial_sct_commands WHERE booking_id=? AND kind!='payment'").get(id))fail('SCT_CONFLICTING_FINANCIAL_COMMAND');
  const cancelled=kind==='transfer'&&cancellation(id)&&b.status==='cancelled';
  if(cancelled&&(!partialCancellationApproved||!['paid','refunded','partially_refunded'].includes(b.payment_status)||!cancellationDepositReady(b)))fail('SCT_CANCELLATION_NOT_READY');
  if(kind==='transfer'&&!cancelled&&!damaged&&!commission.readiness(id).bothAccepted)fail('COMMISSION_BOTH_RETURN_ACCEPTANCES_REQUIRED');
  if(kind==='transfer'&&!cancelled&&(b.status!=='returned'||!Number.isFinite(Date.parse(b.returned_at))||Date.parse(b.returned_at)>now()||
   b.payment_status!=='paid'||b.stripe_refund_id||(!damaged&&(b.return_condition!=='good'||
   (Number(b.security_deposit_amount||0)!==0&&(!depositEnabled||b.security_deposit_status!=='released'))))))fail('SCT_RETURN_NOT_RELEASABLE');
  if(['refund','cancel'].includes(kind)&&(!['pending','confirmed'].includes(b.status)||b.returned_at||b.stripe_refund_id))fail('SCT_CANCELLATION_NOT_READY');
  if(kind!=='payment'){
   const other=db.prepare("SELECT kind FROM commercial_sct_commands WHERE booking_id=? AND kind NOT IN ('payment',?)").get(id,kind);
   if(other&&!(cancelled&&other.kind==='refund'&&command(id,'refund')?.status==='done'))fail('SCT_CONFLICTING_FINANCIAL_COMMAND');
   // Never overlap with any legacy/prototype financial command.
   for(const table of ['sct_test_commands','sct_test_refund_commands','supplier_transfer_commands'])
    if(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table)&&
     db.prepare(`SELECT 1 FROM ${table} WHERE booking_id=?`).get(id))fail('SCT_OTHER_COMMAND_REQUIRES_REVIEW');
  }
  return b;
 }
 function claim(id,kind,payload){return db.transaction(()=>{
  validateLocal(id,kind);
  if(command(id,kind))fail('SCT_COMMAND_RECONCILIATION_REQUIRED');
  const key=`booking:${id}:sct-commercial-${kind}:v1`;
  db.prepare('INSERT INTO commercial_sct_commands VALUES(?,?,?,?,?,?,?,?)')
   .run(id,kind,key,JSON.stringify(payload),'uncertain',null,now(),digest(JSON.stringify(payload)));
  if(kind==='refund')db.prepare("UPDATE rental_bookings SET payment_status='refund_pending' WHERE booking_id=?").run(id);
  if(kind==='transfer')db.prepare("UPDATE rental_bookings SET payout_status='processing' WHERE booking_id=?").run(id);
  return key;
 }).immediate();}
 async function completeList(read){const all=[];let cursor;const seen=new Set();
  for(let p=0;p<20;p++){
   const page=await read({limit:100,...(cursor?{starting_after:cursor}:{})});
   if(!Array.isArray(page.data)||typeof page.has_more!=='boolean')fail('SCT_PROVIDER_LIST_INCOMPLETE');
   for(const item of page.data){if(!item.id||seen.has(item.id))fail('SCT_PROVIDER_LIST_INVALID');seen.add(item.id);all.push(item);}
   if(!page.has_more)return all;if(!page.data.length)fail('SCT_PROVIDER_LIST_INCOMPLETE');cursor=page.data.at(-1).id;
  }fail('SCT_PROVIDER_LIST_LIMIT');
 }
 function savePayment(id,pi){
  const walletTest=!live&&env.RENTINORBIT_CARD_WALLET_TEST_ENABLED==='true';
  const recordedCustomer=walletTest?(JSON.parse(command(id,'payment')?.payload_json||'{}').customer||null):null;
  if(walletTest&&(typeof pi.customer==='string'?pi.customer:pi.customer?.id||null)!==recordedCustomer)
   fail('SCT_TEST_CARD_CUSTOMER_MISMATCH');
  const wanted=snapshot(id),proof=verifyCommercialPaymentIntent(wanted,pi,live);
  if(proof.blocked)fail(proof.blocked);
  if(!['requires_payment_method','requires_confirmation','requires_action','processing','succeeded'].includes(pi.status))fail('SCT_PAYMENT_STATE_INVALID');
  db.transaction(()=>{
   validateLocal(id,'payment');
   const existing=binding(id).paymentIntentId;
   if(existing&&existing!==pi.id)fail('SCT_PAYMENT_ID_CONFLICT');
   const bound=bindCommercialPaymentIntent(db,id,pi.id);if(bound.blocked)fail(bound.blocked);
   db.prepare(`UPDATE rental_bookings SET stripe_payment_intent_id=?,payment_status='requires_payment_method',
    payment_provider='stripe',platform_fee_amount=?,supplier_amount=?,payout_status='not_ready' WHERE booking_id=?`)
    .run(pi.id,wanted.feeCents/100,(wanted.amountCents-wanted.feeCents)/100,id);
   db.prepare("UPDATE commercial_sct_commands SET status='done',provider_id=? WHERE booking_id=? AND kind='payment'").run(pi.id,id);
  }).immediate();
  return {provider:'stripe',paymentFlow:'separate_charges_and_transfers',paymentIntentId:pi.id,
   ...(!reviewerGuard||reviewerGuard.fresh()?{clientSecret:pi.client_secret}:{}),amount:wanted.amountCents/100,platformFee:wanted.feeCents/100,
   supplierShareBeforeStripeFees:(wanted.amountCents-wanted.feeCents)/100,
   supplierAmount:(wanted.amountCents-wanted.feeCents)/100,
   ...(recordedCustomer?{sandboxPaymentCustomer:recordedCustomer}:{}),
   stripeFeePayer:enrollment(id).fee_payer,status:pi.status};
 }
 async function createPayment(id,{sandboxPaymentCustomer}={}){
  if(reviewerGuard)reviewerGuard.assertFresh();
  validateLocal(id,'payment');const b=binding(id);
  assertPaidBookingTrader(b,id);
  if(depositEnabled&&Number(row(id).security_deposit_amount)>0){
   const deposit=await authorizeDeposit(id);
   if(deposit.depositStatus!=='authorized'){
    if(deposit.status==='requires_capture')fail('SCT_DEPOSIT_WINDOW_TOO_SHORT');
    return {...deposit,provider:'stripe',paymentFlow:'separate_charges_and_transfers',paymentStage:'deposit'};
   }
   validateLocal(id,'payment');
  }
  if(b.paymentIntentId){
   if(live)await bookingRecipientReady(b,{liveV1Only:true});
   const intent=await stripe.paymentIntents.retrieve(b.paymentIntentId);
   assertPaidBookingTrader(b,id);
   const saved=savePayment(id,intent);
   if(reviewerGuard)reviewerGuard.assertFresh();
   return saved;
  }
  await bookingRecipientReady(b);
  assertPaidBookingTrader(b,id);
  const plan=planCommercialPaymentIntent(snapshot(id),live);if(plan.blocked)fail(plan.blocked);
  const includeCustomer=!live&&env.RENTINORBIT_CARD_WALLET_TEST_ENABLED==='true'&&
   /^cus_[A-Za-z0-9]+$/.test(sandboxPaymentCustomer||'');
  const payload=includeCustomer?{...plan.paymentIntent,customer:sandboxPaymentCustomer}:plan.paymentIntent;
  if(reviewerGuard)reviewerGuard.assertFresh();
  const key=claim(id,'payment',payload);
  if(reviewerGuard)reviewerGuard.assertFresh();
  const pi=await stripe.paymentIntents.create(payload,{idempotencyKey:key});
  const saved=savePayment(id,await stripe.paymentIntents.retrieve(pi.id));
  assertPaidBookingTrader(b,id);
  if(reviewerGuard)reviewerGuard.assertFresh();
  return saved;
 }
 async function proof(id,expectedRefund,verifiedDamageTransfer){
  const approvedWonDispute=db.prepare("SELECT dispute_id FROM commercial_sct_dispute_settlements WHERE booking_id=? AND outcome='won'").get(id)?.dispute_id;
  const p=await reconcileCommercialPayment({stripe,stripeMode:mode,binding:binding(id),expectedRefund,verifiedDamageTransfer,approvedWonDispute,allowSandbox:!live});
  if(p.blocked)fail(p.blocked);return p;}
 async function settle(id){
  const b=row(id);binding(id);
  // A delayed/duplicate webhook cannot reopen a refunded or handed-over booking.
  if(b.payment_status==='paid')return {status:'paid',duplicate:true};
  validateLocal(id,'payment');const p=await proof(id);
  db.transaction(()=>{
   validateLocal(id,'payment');
   db.prepare(`UPDATE rental_bookings SET payment_status='paid',platform_fee_amount=?,supplier_amount=?
    WHERE booking_id=? AND stripe_payment_intent_id=?`).run(p.feeCents/100,p.supplierCents/100,id,p.paymentIntentId);
   onPaymentSettled({bookingId:id,paymentIntentId:p.paymentIntentId});
  }).immediate();return {status:'paid',bookingId:id};
 }
 async function transfer(id){
  validateLocal(id,'transfer');const c=cancellation(id),b=binding(id);
  const split=c?previewCancellationSplit(b.amountCents,c.refund_cents,b.commissionBps):null;
  if(split&&!split.retainedCents)fail('SCT_CANCELLATION_NO_RETAINED_AMOUNT');
  const refundCommand=c?.refund_cents?command(id,'refund'):null;
  if(c?.refund_cents&&refundCommand?.status!=='done')fail('SCT_REFUND_NOT_SETTLED');
  const mapped=await bookingRecipientReady(b);
  const damaged=damageCompletion(id);
  if(damaged)await verifyDamageCompletion(id,damaged);
  const p=await proof(id,refundCommand?{id:refundCommand.provider_id,amount:c.refund_cents}:undefined,damaged?.posted);
  const charge=await stripe.charges.retrieve(p.chargeId,{expand:['balance_transaction']});
  if(charge.id!==p.chargeId||charge.livemode!==live||idOf(charge.payment_intent)!==p.paymentIntentId)fail('SCT_CHARGE_READBACK_MISMATCH');
  const txn=typeof charge.balance_transaction==='object'?charge.balance_transaction:
   await stripe.balanceTransactions.retrieve(charge.balance_transaction);
  if(!txn||txn.currency!=='eur'||txn.amount!==p.amountCents||!Number.isSafeInteger(txn.fee)||txn.fee<0||
   txn.net!==txn.amount-txn.fee||txn.status!=='available')fail('SCT_AVAILABLE_BALANCE_PROOF_REQUIRED');
  // Never reinterpret an older enrollment with a different commercial model.
  if(enrollment(id).fee_payer!=='platform')fail('SCT_EXISTING_COST_POLICY_REQUIRES_REVIEW');
  const amount=split?.supplierCents??p.supplierCents;
  if(split&&txn.net-split.refundCents<amount)fail('SCT_INSUFFICIENT_RETAINED_BALANCE');
  if(amount<=0)fail('SCT_FEES_EXCEED_SUPPLIER_SHARE');
  const payload={amount,currency:'eur',destination:b.destination,source_transaction:p.chargeId,transfer_group:id,
   metadata:{platformAccount:env.COMMERCIAL_STRIPE_PLATFORM_ACCOUNT_ID,costPolicy:'sct-a-15-85-v1',bookingId:id,paymentIntentId:p.paymentIntentId,purpose:'sct_rental_supplier_transfer'}};
  // Invoice and transfer intent are committed atomically before provider I/O.
  const key=db.transaction(()=>{
   bookingRecipient(b,{expected:mapped});
   if(damageCompletion(id)?.completedAt!==damaged?.completedAt)fail('SCT_DAMAGE_TRANSFER_ON_HOLD');
   commission.invoice(id,{cancellation:!!split});
   const transferKey=claim(id,'transfer',payload);
   db.prepare('UPDATE commercial_sct_enrollments SET processor_fee_cents=?,supplier_transfer_cents=? WHERE booking_id=?').run(txn.fee,amount,id);
   return transferKey;
  }).immediate();
  const created=await stripe.transfers.create(payload,{idempotencyKey:key});
  return finish(id,'transfer',await stripe.transfers.retrieve(created.id));
 }
 function finish(id,kind,object){
  const c=command(id,kind);if(!c)fail('SCT_COMMAND_MISSING');if(c.payload_digest!==digest(c.payload_json))fail('COMMERCIAL_COMMAND_PAYLOAD_CHANGED');const wanted=JSON.parse(c.payload_json);
  if(c.status==='done')return {status:kind==='transfer'?'transferred':'refunded',duplicate:true};
  if((kind==='transfer'||!live?object?.livemode!==live:object?.livemode===false)||!object.id||object.amount!==wanted.amount||object.currency!=='eur'||
   object.metadata?.platformAccount!==env.COMMERCIAL_STRIPE_PLATFORM_ACCOUNT_ID||object.metadata?.costPolicy!=='sct-a-15-85-v1'||object.metadata?.bookingId!==id||object.metadata?.paymentIntentId!==wanted.metadata.paymentIntentId||
   object.metadata?.purpose!==wanted.metadata.purpose)fail('SCT_PROVIDER_READBACK_MISMATCH');
  if(kind==='transfer'&&(!/^tr_[A-Za-z0-9]+$/.test(object.id)||idOf(object.destination)!==wanted.destination||
   idOf(object.source_transaction)!==wanted.source_transaction||object.transfer_group!==id||object.reversed))fail('SCT_TRANSFER_READBACK_MISMATCH');
  if(kind==='refund'&&(!/^re_[A-Za-z0-9]+$/.test(object.id)||object.status!=='succeeded'||
   idOf(object.charge)!==wanted.charge||idOf(object.payment_intent)!==wanted.metadata.paymentIntentId))fail('SCT_REFUND_NOT_SETTLED');
  return db.transaction(()=>{
   const current=command(id,kind);if(current.status==='done')return {status:'already_reconciled'};
   if(current.status!=='uncertain'||current.payload_json!==c.payload_json)fail('SCT_COMMAND_CHANGED');
   // Record financial truth even if a dispute arrived after the provider accepted the transfer.
   // Such a dispute remains a hold; it must never cause another financial attempt.
   db.prepare("UPDATE commercial_sct_commands SET status='done',provider_id=? WHERE booking_id=? AND kind=?").run(object.id,id,kind);
   if(kind==='transfer')db.prepare("UPDATE rental_bookings SET payout_status='transferred',payout_amount=?,supplier_amount=?,payout_reference=? WHERE booking_id=?")
    .run(object.amount/100,object.amount/100,object.id,id);
   else db.prepare(`UPDATE rental_bookings SET status='cancelled',payment_status='refunded',refund_status='succeeded',
    stripe_refund_id=?,refund_amount=?,platform_fee_amount=0,supplier_amount=0,payout_status='cancelled',payout_amount=0 WHERE booking_id=?`)
    .run(object.id,object.amount/100,id);
   if(kind==='refund'&&cancellation(id)){
    const split=previewCancellationSplit(binding(id).amountCents,object.amount,binding(id).commissionBps);
    db.prepare("UPDATE rental_bookings SET platform_fee_amount=?,supplier_amount=?,payout_status=?,payment_status=? WHERE booking_id=?")
     .run(split.platformCommissionCents/100,split.supplierCents/100,split.retainedCents?'not_ready':'cancelled',!rehearsal&&split.retainedCents?'partially_refunded':'refunded',id);
   }
   if(kind==='transfer'&&live&&env.COMMISSION_DOCUMENT_DELIVERY_ENABLED==='true')onCommissionReady({bookingId:id});
   if(kind==='refund')onRefundSettled({bookingId:id,paymentIntentId:wanted.metadata.paymentIntentId,amountCents:object.amount});
   return {status:kind==='transfer'?'transferred':'refunded',providerId:object.id,amountCents:object.amount,bankPayoutVerified:false};
  }).immediate();
 }
 // The settlement records provider truth without making a Stripe write.
 db.exec(`CREATE TABLE IF NOT EXISTS commercial_sct_dispute_settlements(
  booking_id TEXT PRIMARY KEY, dispute_id TEXT NOT NULL, outcome TEXT NOT NULL,
  actor_id TEXT NOT NULL, review_note TEXT NOT NULL, settled_ms INTEGER NOT NULL,
  transfer_id TEXT, reversed_cents INTEGER NOT NULL, credit_number TEXT)`);
 async function settleDispute(id,{actorId,note}={}){
  if(typeof actorId!=='string'||!actorId||typeof note!=='string'||note.trim().length<8||note.length>500)
   fail('SCT_DISPUTE_REVIEW_REQUIRED');
  const bound=binding(id), booking=row(id), hold=enrollment(id)?.hold_reason;
  const evidenceVersion=()=>db.prepare('SELECT COUNT(*) n FROM commercial_sct_dispute_evidence WHERE booking_id=?').get(id).n;
  const initialEvidenceVersion=evidenceVersion();
  const prior=db.prepare('SELECT * FROM commercial_sct_dispute_settlements WHERE booking_id=?').get(id);
  if((!hold&&!prior)||Number(booking.security_deposit_amount||0)!==0||cancellation(id)||command(id,'refund'))
   fail('SCT_DISPUTE_COMPLEX_REVIEW_REQUIRED');
  const intent=await stripe.paymentIntents.retrieve(bound.paymentIntentId);
  const chargeId=idOf(intent?.latest_charge);
  if(!intent||intent.id!==bound.paymentIntentId||intent.status!=='succeeded'||intent.amount_received!==bound.amountCents||
     verifyCommercialPaymentIntent(snapshot(id),intent,live).blocked||!/^ch_[A-Za-z0-9]+$/.test(chargeId||''))
   fail('SCT_DISPUTE_PAYMENT_PROOF_REQUIRED');
  const [charge,refunds,disputes]=await Promise.all([
   stripe.charges.retrieve(chargeId),
   completeList(args=>stripe.refunds.list({...args,charge:chargeId})),
   completeList(args=>stripe.disputes.list({...args,charge:chargeId}))
  ]);
  if(!charge||charge.id!==chargeId||charge.livemode!==live||charge.currency!=='eur'||
     idOf(charge.payment_intent)!==intent.id||charge.paid!==true||charge.captured!==true||
     charge.amount_captured!==bound.amountCents||charge.amount_refunded!==0||refunds.length||disputes.length!==1)
   fail('SCT_DISPUTE_COMPLEX_REVIEW_REQUIRED');
  const dispute=await stripe.disputes.retrieve(disputes[0].id);
  if(prior){
   if(hold||evidenceVersion()!==initialEvidenceVersion||enrollment(id)?.hold_reason||
      dispute?.id!==prior.dispute_id||disputes[0].id!==prior.dispute_id||dispute.status!==prior.outcome||
      dispute.livemode!==live||dispute.currency!=='eur'||dispute.amount!==bound.amountCents||
      idOf(dispute.charge)!==chargeId||idOf(dispute.payment_intent)!==intent.id||
      db.prepare('SELECT 1 FROM commercial_sct_dispute_evidence WHERE booking_id=? AND dispute_id<>?').get(id,prior.dispute_id))
    fail('SCT_DISPUTE_REVIEW_CHANGED');
   return prior;
  }
  if(!/^du_[A-Za-z0-9_]+$/.test(dispute?.id??'')||dispute.id!==disputes[0].id||dispute.livemode!==live||
     idOf(dispute.charge)!==chargeId||idOf(dispute.payment_intent)!==intent.id||dispute.currency!=='eur'||
     dispute.amount!==bound.amountCents||!['won','lost'].includes(dispute.status)||
     hold!=='Stripe dispute '+dispute.id+' requires ledger reconciliation')
   fail('SCT_DISPUTE_TERMINAL_PROOF_REQUIRED');
  const lost=dispute.status==='lost', entries=dispute.balance_transactions;
  if(!Array.isArray(entries)||!entries.length||new Set(entries.map(entry=>entry?.id)).size!==entries.length||
     entries.some(entry=>!/^txn_[A-Za-z0-9]+$/.test(entry?.id??'')||entry.currency!=='eur'||
      entry.status!=='available'||![entry.amount,entry.fee,entry.net].every(Number.isSafeInteger)||entry.amount-entry.fee!==entry.net)||
     entries.reduce((sum,entry)=>sum+Math.min(0,entry.amount),0)!==-dispute.amount||
     entries.reduce((sum,entry)=>sum+Math.max(0,entry.amount),0)!==(lost?0:dispute.amount))
   fail('SCT_DISPUTE_BALANCE_PROOF_REQUIRED');
  const transfer=command(id,'transfer');
  const matchingTransfers=(await completeList(args=>stripe.transfers.list(args)))
   .filter(item=>idOf(item.source_transaction)===chargeId||item.transfer_group===id);
  if(matchingTransfers.length!==(transfer?1:0)||matchingTransfers.some(item=>item.id!==transfer?.provider_id))
   fail('SCT_DISPUTE_TRANSFER_PROOF_REQUIRED');
  let reversed=0;
  if(transfer){
   if(transfer.status!=='done'||!/^tr_[A-Za-z0-9]+$/.test(transfer.provider_id||'')||
      transfer.payload_digest!==digest(transfer.payload_json))fail('SCT_DISPUTE_TRANSFER_PROOF_REQUIRED');
   const expected=JSON.parse(transfer.payload_json), actual=await stripe.transfers.retrieve(transfer.provider_id);
   if(actual?.id!==transfer.provider_id||actual.livemode!==live||actual.currency!=='eur'||actual.amount!==expected.amount||
      actual.transfer_group!==id||idOf(actual.destination)!==bound.destination||idOf(actual.source_transaction)!==chargeId||
      actual.amount_reversed!==(lost?actual.amount:0)||actual.reversed!==lost)
    fail('SCT_DISPUTE_TRANSFER_PROOF_REQUIRED');
   reversed=actual.amount_reversed;
  }
  return db.transaction(()=>{
   const existing=db.prepare('SELECT * FROM commercial_sct_dispute_settlements WHERE booking_id=?').get(id);
   if(existing){
    if(existing.dispute_id!==dispute.id||existing.outcome!==dispute.status||
       evidenceVersion()!==initialEvidenceVersion||enrollment(id)?.hold_reason)fail('SCT_DISPUTE_REVIEW_CHANGED');
    return existing;
   }
   if(evidenceVersion()!==initialEvidenceVersion||enrollment(id)?.hold_reason!==hold||binding(id).paymentIntentId!==intent.id||command(id,'refund')||
      JSON.stringify(command(id,'transfer'))!==JSON.stringify(transfer)||
      db.prepare('SELECT 1 FROM commercial_sct_hold_evidence WHERE booking_id=? AND reason<>?').get(id,hold)||
      db.prepare('SELECT 1 FROM commercial_sct_dispute_evidence WHERE booking_id=? AND dispute_id<>?').get(id,dispute.id))
    fail('SCT_DISPUTE_REVIEW_CHANGED');
   const invoice=db.prepare("SELECT document_id FROM commission_documents WHERE booking_id=? AND kind='invoice'").get(id);
   if(transfer&&!invoice)fail('COMMISSION_INVOICE_REQUIRED');
   const credit=lost&&invoice?commission.creditForRemainingGross(invoice.document_id,0,'dispute:'+dispute.id):null;
   if(lost)db.prepare("UPDATE rental_bookings SET payout_status='cancelled',payout_amount=0,supplier_amount=0,platform_fee_amount=0 WHERE booking_id=?").run(id);
   db.prepare('INSERT INTO commercial_sct_dispute_settlements VALUES(?,?,?,?,?,?,?,?,?)')
    .run(id,dispute.id,dispute.status,actorId,note.trim(),now(),transfer?.provider_id??null,reversed,credit?.number??null);
   db.prepare('UPDATE commercial_sct_enrollments SET hold_reason=NULL WHERE booking_id=? AND hold_reason=?').run(id,hold);
   return db.prepare('SELECT * FROM commercial_sct_dispute_settlements WHERE booking_id=?').get(id);
  }).immediate();
 }
 async function reconcileRefundCredit(id){
  const bound=binding(id);
  const original=db.prepare("SELECT document_id FROM commission_documents WHERE booking_id=? AND kind='invoice'").get(id);
  if(!original)fail('COMMISSION_INVOICE_REQUIRED');
  const intent=await stripe.paymentIntents.retrieve(bound.paymentIntentId);
  const chargeId=idOf(intent?.latest_charge);
  if(!intent||intent.id!==bound.paymentIntentId||intent.status!=='succeeded'||intent.amount_received!==bound.amountCents||
     verifyCommercialPaymentIntent(snapshot(id),intent,live).blocked||!/^ch_[A-Za-z0-9]+$/.test(chargeId||''))
   fail('SCT_CREDIT_PAYMENT_PROOF_REQUIRED');
  const [refunds,disputes]=await Promise.all([
   completeList(args=>stripe.refunds.list({...args,charge:chargeId})),
   completeList(args=>stripe.disputes.list({...args,charge:chargeId}))
  ]);
  if(disputes.length||!refunds.length||refunds.some(refund=>!/^re_[A-Za-z0-9]+$/.test(refund.id)||
     refund.livemode!==live||refund.currency!=='eur'||idOf(refund.charge)!==chargeId||
     idOf(refund.payment_intent)!==intent.id||refund.status!=='succeeded'||
     !Number.isSafeInteger(refund.amount)||refund.amount<=0))fail('SCT_CREDIT_REFUND_PROOF_REQUIRED');
  const refunded=refunds.reduce((sum,refund)=>sum+refund.amount,0);
  const charge=await stripe.charges.retrieve(chargeId);
  if(!charge||charge.id!==chargeId||charge.livemode!==live||charge.currency!=='eur'||
     idOf(charge.payment_intent)!==intent.id||charge.paid!==true||charge.captured!==true||charge.disputed!==false||
     charge.amount_captured!==bound.amountCents||!Number.isSafeInteger(refunded)||
     refunded>bound.amountCents||charge.amount_refunded!==refunded)
   fail('SCT_CREDIT_REFUND_PROOF_REQUIRED');
  const credit=commission.creditForRemainingGross(original.document_id,bound.amountCents-refunded,'stripe:'+chargeId+':'+refunded);
  return {status:credit?'credit_recorded':'no_adjustment',number:credit?.number??null,amountCents:credit?.amount_cents??0};
 }
 async function refund(id,amountCents){
  validateLocal(id,'refund');const b=binding(id);
  const partial=amountCents!==b.amountCents;
  if(rehearsal&&Number(row(id).security_deposit_amount||0)!==0)fail('SCT_CANCELLATION_NOT_READY');
  if(row(id).payment_status!=='paid'||(partial&&!partialCancellationApproved))fail('SCT_FULL_REFUND_ONLY');
  const checkPartialAccounting=()=>{
   if(!partial||rehearsal)return;
   if(!Number.isSafeInteger(amountCents)||amountCents<0||amountCents>b.amountCents||
      !db.prepare('SELECT 1 FROM commission_series WHERE year=?').get(commissionSeriesYear(new Date(now())))||
      db.prepare('SELECT 1 FROM commission_documents WHERE booking_id=? LIMIT 1').get(id))fail('SCT_CANCELLATION_ACCOUNTING_NOT_READY');
   if(env.NODE_ENV!=='test'){
    const owner=db.prepare('SELECT l.owner_email FROM rental_bookings b JOIN rental_listings l USING(listing_id) WHERE b.booking_id=?').get(id);
    const billing=db.prepare("SELECT 1 FROM sqlite_master WHERE name='supplier_business_profiles'").get()&&
     db.prepare('SELECT legal_name,business_address,reviewed FROM supplier_business_profiles WHERE supplier_email=? COLLATE NOCASE').get(owner?.owner_email);
    if(!billing?.legal_name||!billing?.business_address||billing.reviewed!==1)fail('SCT_CANCELLATION_ACCOUNTING_NOT_READY');
   }
  };
  checkPartialAccounting();
  const split=rehearsal||partial?previewCancellationSplit(b.amountCents,amountCents,b.commissionBps):null;
  const p=await proof(id);
  const verifiedDeposit=partial?await verifyCancellableDeposit(id):null;
  const payload={charge:p.chargeId,amount:amountCents,reason:'requested_by_customer',
   metadata:{platformAccount:env.COMMERCIAL_STRIPE_PLATFORM_ACCOUNT_ID,costPolicy:'sct-a-15-85-v1',bookingId:id,paymentIntentId:b.paymentIntentId,purpose:amountCents===b.amountCents?'sct_rental_full_refund':'sct_rental_partial_refund'}};
  const key=db.transaction(()=>{
   if(!split)return claim(id,'refund',payload);
   validateLocal(id,'refund');
   if(cancellation(id))fail('SCT_COMMAND_RECONCILIATION_REQUIRED');
   const current=row(id);
   if(Number(current.security_deposit_amount||0)!==0&&(!depositEnabled||!verifiedDeposit||current.security_deposit_payment_intent_id!==verifiedDeposit||
      !['authorized','released'].includes(current.security_deposit_status)))fail('SCT_CANCELLATION_DEPOSIT_NOT_READY');
   checkPartialAccounting();
   db.prepare(`INSERT INTO ${cancellationTable} VALUES(?,?,?)`).run(id,amountCents,now());
   if(amountCents)return claim(id,'refund',payload);
   db.prepare("UPDATE rental_bookings SET status='cancelled',refund_amount=0,payout_status='not_ready' WHERE booking_id=?").run(id);
   return null;
  }).immediate();
  if(!key)return {status:'cancelled',amountCents:0};
  const created=await stripe.refunds.create(payload,{idempotencyKey:key});
  return finish(id,'refund',await stripe.refunds.retrieve(created.id));
 }
 // Close an unpaid booking only after the bound provider intent is proven canceled.
 // An uncertain payment creation must be reconciled before cancellation is possible.
 async function cancelUnpaid(id){
  const b=validateLocal(id,'cancel'),bound=binding(id);
  if(!['unpaid','requires_payment_method'].includes(b.payment_status))fail('SCT_UNPAID_CANCELLATION_ONLY');
  const payment=command(id,'payment');
  if(payment&&payment.status!=='done')fail('SCT_COMMAND_RECONCILIATION_REQUIRED');
  let alreadyCancelled=false;
  if(bound.paymentIntentId){
   const pi=await stripe.paymentIntents.retrieve(bound.paymentIntentId);
   alreadyCancelled=pi.status==='canceled';
   if(verifyCommercialPaymentIntent(snapshot(id),pi,live).blocked||
    !['requires_payment_method','requires_confirmation','requires_action','canceled'].includes(pi.status))fail('SCT_PAYMENT_MAY_HAVE_SUCCEEDED');
  }
  const payload={paymentIntentId:bound.paymentIntentId};
  const key=claim(id,'cancel',payload);
  if(bound.paymentIntentId&&!alreadyCancelled){
   await stripe.paymentIntents.cancel(bound.paymentIntentId,{}, {idempotencyKey:key});
  }
  return finishCancel(id);
 }
 async function finishCancel(id){
  const c=command(id,'cancel');if(!c)fail('SCT_COMMAND_MISSING');
  if(c.payload_digest!==digest(c.payload_json))fail('COMMERCIAL_COMMAND_PAYLOAD_CHANGED');
  const {paymentIntentId}=JSON.parse(c.payload_json);
  if(paymentIntentId){
   let pi=await stripe.paymentIntents.retrieve(paymentIntentId);
   const verified=()=>binding(id).paymentIntentId===paymentIntentId&&
    !verifyCommercialPaymentIntent(snapshot(id),pi,live).blocked&&Number(pi.amount_received||0)===0;
   if(!verified())fail('SCT_CANCEL_NOT_CONFIRMED');
   if(depositEnabled&&pi.status!=='canceled'&&
      ['requires_payment_method','requires_confirmation','requires_action','requires_capture'].includes(pi.status)&&
      now()>=c.created_ms&&now()-c.created_ms<23*3600000){
    const booking=validateLocal(id,'cancel');
    if(!['unpaid','requires_payment_method'].includes(booking.payment_status))fail('SCT_UNPAID_CANCELLATION_ONLY');
    await stripe.paymentIntents.cancel(paymentIntentId,{}, {idempotencyKey:c.command_key});
    pi=await stripe.paymentIntents.retrieve(paymentIntentId);
   }
   if(!verified()||pi.status!=='canceled')fail('SCT_CANCEL_NOT_CONFIRMED');
  }
  return db.transaction(()=>{
   db.prepare("UPDATE commercial_sct_commands SET status='done' WHERE booking_id=? AND kind='cancel'").run(id);
   db.prepare("UPDATE rental_bookings SET status='cancelled',payment_status='cancelled',payout_status='cancelled',payout_amount=0 WHERE booking_id=?").run(id);
   return {status:'cancelled',refundAmount:0};
  }).immediate();
 }
 async function recover(id,kind){
  binding(id);const c=command(id,kind);if(!c)fail('SCT_COMMAND_MISSING');
  if(c.status==='done')return {status:'already_reconciled',providerId:c.provider_id};
  if(kind==='cancel')return finishCancel(id);
  if(!['payment','refund','transfer'].includes(kind))fail('SCT_INVALID_COMMAND');
  if(c.payload_digest!==digest(c.payload_json))fail('COMMERCIAL_COMMAND_PAYLOAD_CHANGED');const wanted=JSON.parse(c.payload_json);
  const found=await completeList(args=>stripe[kind==='payment'?'paymentIntents':kind==='refund'?'refunds':'transfers'].list(args));
  const matches=found.filter(x=>x.metadata?.bookingId===id&&x.metadata?.purpose===wanted.metadata.purpose);
  // No write/retry is authorized by absence from a provider list.
  if(matches.length!==1)fail('SCT_MANUAL_RECONCILIATION_REQUIRED');
  const obj=await stripe[kind==='payment'?'paymentIntents':kind==='refund'?'refunds':'transfers'].retrieve(matches[0].id);
  return kind==='payment'?savePayment(id,obj):finish(id,kind,obj);
 }
 // Explicit administrator retry only, within Stripe's idempotency retention window.
 // Missing provider evidence never authorizes a NEW key. After this window, stop for reconciliation.
 async function retryUncertain(id,kind){
  const c=command(id,kind),b=binding(id);
  if(!c||c.status!=='uncertain'||!['payment','refund','transfer'].includes(kind))fail('COMMERCIAL_RETRY_NOT_ELIGIBLE');
  if(c.payload_digest!==digest(c.payload_json))fail('COMMERCIAL_COMMAND_PAYLOAD_CHANGED');
  const elapsed=now()-c.created_ms;
  if(!Number.isSafeInteger(elapsed)||elapsed<0||elapsed>=23*3600000)fail('COMMERCIAL_RETRY_WINDOW_EXPIRED');
  if(kind==='refund'&&cancellation(id)){
   if(!partialCancellationApproved)fail('SCT_CANCELLATION_NOT_APPROVED');
   await verifyCancellableDeposit(id);
  }
  validateLocal(id,kind);
  const payload=JSON.parse(c.payload_json),collection=kind==='payment'?'paymentIntents':kind==='refund'?'refunds':'transfers';
  const found=(await completeList(args=>stripe[collection].list(args))).filter(x=>x.metadata?.bookingId===id&&x.metadata?.purpose===payload.metadata.purpose);
  if(found.length>1)fail('SCT_MANUAL_RECONCILIATION_REQUIRED');
  if(found.length===1)return recover(id,kind);
  let mapped;
  if(kind==='payment'){
   mapped=await bookingRecipientReady(b);
   const plan=planCommercialPaymentIntent(snapshot(id),live);
   if(plan.blocked||JSON.stringify(plan.paymentIntent)!==c.payload_json)fail('COMMERCIAL_RETRY_SNAPSHOT_CHANGED');
  }else{
   const cancel=cancellation(id);
   const split=cancel?previewCancellationSplit(b.amountCents,cancel.refund_cents,b.commissionBps):null;
   const settledRefund=kind==='transfer'&&split?.refundCents?command(id,'refund'):null;
   if(kind==='transfer'&&split?.refundCents&&settledRefund?.status!=='done')fail('SCT_REFUND_NOT_SETTLED');
   const damaged=kind==='transfer'?damageCompletion(id):null;
   if(damaged)await verifyDamageCompletion(id,damaged);
   const p=await proof(id,settledRefund?{id:settledRefund.provider_id,amount:split.refundCents}:undefined,damaged?.posted);
   const expectedAmount=kind==='transfer'?(split?.supplierCents??p.supplierCents):(split?.refundCents??p.amountCents);
   if(payload.currency&&payload.currency!=='eur'||payload.amount!==expectedAmount||
    payload.metadata.platformAccount!==env.COMMERCIAL_STRIPE_PLATFORM_ACCOUNT_ID||payload.metadata.paymentIntentId!==p.paymentIntentId||
    (kind==='refund'?payload.charge!==p.chargeId:payload.destination!==b.destination||payload.source_transaction!==p.chargeId||payload.transfer_group!==id))fail('COMMERCIAL_RETRY_SNAPSHOT_CHANGED');
   if(kind==='transfer'){
    mapped=await bookingRecipientReady(b);
    const charge=await stripe.charges.retrieve(p.chargeId),txn=typeof charge.balance_transaction==='object'?charge.balance_transaction:await stripe.balanceTransactions.retrieve(charge.balance_transaction);
    if(!txn||txn.currency!=='eur'||txn.amount!==p.amountCents||!Number.isSafeInteger(txn.fee)||txn.fee<0||txn.net!==txn.amount-txn.fee||txn.status!=='available')fail('SCT_AVAILABLE_BALANCE_PROOF_REQUIRED');
    if(split&&txn.net-split.refundCents<expectedAmount)fail('SCT_INSUFFICIENT_RETAINED_BALANCE');
   }
  }
  // Recheck holds after asynchronous reads and immediately before the same-key request.
  validateLocal(id,kind);
  if(mapped)bookingRecipient(b,{expected:mapped});
  if(kind==='payment'){assertPaidBookingTrader(b,id);if(reviewerGuard)reviewerGuard.assertFresh();}
  const object=await stripe[collection].create(payload,{idempotencyKey:c.command_key});
  const verified=await stripe[collection].retrieve(object.id);
  if(kind!=='payment')return finish(id,kind,verified);
  const saved=savePayment(id,verified);
  assertPaidBookingTrader(b,id);
  return saved;
 }
 db.exec(`CREATE TABLE IF NOT EXISTS commercial_sct_hold_evidence(
  booking_id TEXT NOT NULL, reason TEXT NOT NULL, recorded_ms INTEGER NOT NULL,
  PRIMARY KEY(booking_id,reason));
 CREATE TABLE IF NOT EXISTS commercial_sct_dispute_evidence(
  event_id TEXT PRIMARY KEY, booking_id TEXT NOT NULL, dispute_id TEXT NOT NULL, provider_status TEXT NOT NULL,
  recorded_ms INTEGER NOT NULL)`);
 function setHold(id,reason,{eventId,disputeId,providerStatus}={}){
  binding(id);if(typeof reason!=='string'||reason.trim().length<3)fail('SCT_HOLD_REASON_REQUIRED');
  const message=reason.trim().slice(0,500);
  return db.transaction(()=>{
   db.prepare('INSERT OR IGNORE INTO commercial_sct_hold_evidence VALUES(?,?,?)').run(id,message,now());
   if(eventId&&disputeId&&typeof providerStatus==='string'){
    db.prepare('INSERT OR IGNORE INTO commercial_sct_dispute_evidence VALUES(?,?,?,?,?)').run(eventId,id,disputeId,providerStatus,now());
   }
   db.prepare('UPDATE commercial_sct_enrollments SET hold_reason=COALESCE(hold_reason,?) WHERE booking_id=?').run(message,id);
   return {held:true};
  }).immediate();
 }
 db.exec('CREATE TABLE IF NOT EXISTS commercial_sct_worker_checks(booking_id TEXT NOT NULL,kind TEXT NOT NULL,checked_ms INTEGER NOT NULL,PRIMARY KEY(booking_id,kind))');
 const workerResult=r=>Object.fromEntries(['status','providerId','amountCents','bankPayoutVerified'].filter(k=>r[k]!==undefined).map(k=>[k,r[k]]));
 let sweeping=false;
 async function sweep(){
  if(sweeping)return {busy:true};sweeping=true;const results=[];
  try{
   // Recover existing provider truth first. Absence never authorizes a new create.
   for(const c of db.prepare("SELECT c.booking_id,c.kind FROM commercial_sct_commands c LEFT JOIN commercial_sct_worker_checks w ON w.booking_id=c.booking_id AND w.kind=c.kind WHERE c.status='uncertain' ORDER BY COALESCE(w.checked_ms,0),c.created_ms,c.booking_id LIMIT 10").all()){
    try{results.push({bookingId:c.booking_id,...workerResult(await recover(c.booking_id,c.kind))});}
    catch(e){results.push({bookingId:c.booking_id,blocked:e.code||'SCT_PROVIDER_UNAVAILABLE'});}
    finally{db.prepare('INSERT INTO commercial_sct_worker_checks VALUES(?,?,?) ON CONFLICT(booking_id,kind) DO UPDATE SET checked_ms=excluded.checked_ms').run(c.booking_id,c.kind,now());}
   }
   // Recover paid provider truth even when the original webhook arrived during a crash.
   if(live)for(const b of db.prepare(`SELECT b.booking_id FROM rental_bookings b JOIN commercial_sct_bindings p USING(booking_id)
    LEFT JOIN commercial_sct_worker_checks w ON w.booking_id=b.booking_id AND w.kind='payment_poll'
    WHERE b.status='confirmed' AND b.payment_status IN ('unpaid','requires_payment_method') AND p.payment_intent_id IS NOT NULL
    ORDER BY COALESCE(w.checked_ms,0),b.created_at,b.booking_id LIMIT 10`).all()){
    try{results.push({bookingId:b.booking_id,...workerResult(await settle(b.booking_id))});}
    catch(e){results.push({bookingId:b.booking_id,blocked:e.code||'SCT_PROVIDER_UNAVAILABLE'});}
    finally{db.prepare("INSERT INTO commercial_sct_worker_checks VALUES(?,'payment_poll',?) ON CONFLICT(booking_id,kind) DO UPDATE SET checked_ms=excluded.checked_ms").run(b.booking_id,now());}
   }
   if(depositEnabled)for(const c of db.prepare(`SELECT c.* FROM commercial_sct_deposit_claims c
    LEFT JOIN commercial_sct_worker_checks w ON w.booking_id=c.booking_id AND w.kind='deposit_capture'
    WHERE c.status='uncertain' ORDER BY COALESCE(w.checked_ms,0),c.created_ms,c.booking_id LIMIT 10`).all()){
    try{results.push({bookingId:c.booking_id,...await captureDeposit(c.booking_id,c.amount,c.reason,{reconcileOnly:true})});}
    catch(e){results.push({bookingId:c.booking_id,blocked:e.code||'SCT_PROVIDER_UNAVAILABLE'});}
    finally{db.prepare("INSERT INTO commercial_sct_worker_checks VALUES(?,'deposit_capture',?) ON CONFLICT(booking_id,kind) DO UPDATE SET checked_ms=excluded.checked_ms").run(c.booking_id,now());}
   }
   if(depositEnabled)for(const b of db.prepare(`SELECT b.booking_id FROM rental_bookings b
    JOIN commercial_sct_enrollments e USING(booking_id)
    LEFT JOIN commercial_sct_worker_checks w ON w.booking_id=b.booking_id AND w.kind='deposit_timeout'
    WHERE b.status='confirmed' AND b.payment_status IN ('unpaid','requires_payment_method')
      AND b.security_deposit_payment_intent_id IS NOT NULL
      AND julianday(COALESCE(b.rental_start_at,b.start_date))<=julianday(?)
      AND NOT EXISTS (SELECT 1 FROM commercial_sct_commands c WHERE c.booking_id=b.booking_id AND c.kind='cancel')
    ORDER BY COALESCE(w.checked_ms,0),b.booking_id LIMIT 10`).all(new Date(now()).toISOString())){
    try{results.push({bookingId:b.booking_id,...await cancelUnpaid(b.booking_id)});}
    catch(e){results.push({bookingId:b.booking_id,blocked:e.code||'SCT_PROVIDER_UNAVAILABLE'});}
    finally{db.prepare("INSERT INTO commercial_sct_worker_checks VALUES(?,'deposit_timeout',?) ON CONFLICT(booking_id,kind) DO UPDATE SET checked_ms=excluded.checked_ms").run(b.booking_id,now());}
   }
   if(depositEnabled)for(const b of db.prepare(`SELECT b.booking_id FROM rental_bookings b
    JOIN commercial_sct_enrollments e USING(booking_id)
    LEFT JOIN commercial_sct_worker_checks w ON w.booking_id=b.booking_id AND w.kind='deposit_release'
    WHERE b.status IN ('returned','cancelled') AND b.security_deposit_payment_intent_id IS NOT NULL
      AND b.security_deposit_status NOT IN ('released','captured')
    ORDER BY COALESCE(w.checked_ms,0),b.booking_id LIMIT 10`).all()){
    try{results.push({bookingId:b.booking_id,...await releaseDeposit(b.booking_id)});}
    catch(e){results.push({bookingId:b.booking_id,blocked:e.code||'SCT_PROVIDER_UNAVAILABLE'});}
    finally{db.prepare("INSERT INTO commercial_sct_worker_checks VALUES(?,'deposit_release',?) ON CONFLICT(booking_id,kind) DO UPDATE SET checked_ms=excluded.checked_ms").run(b.booking_id,now());}
   }
   if(damage)for(const claim of db.prepare(`SELECT c.* FROM commercial_sct_deposit_claims c
    LEFT JOIN commercial_sct_damage_transfers t USING(booking_id)
    LEFT JOIN commercial_sct_worker_checks w ON w.booking_id=c.booking_id AND w.kind='damage_transfer'
    WHERE c.status='done' AND t.transfer_id IS NULL ORDER BY COALESCE(w.checked_ms,0),c.created_ms LIMIT 10`).all()){
    const id=claim.booking_id;
    try{
     const booking=row(id),bound=binding(id),destination=bound.destination;
     const mapped=await bookingRecipientReady(bound);
     const eligible=()=>{
      bookingRecipient(bound,{expected:mapped});
      const current=row(id);
      return current?.security_deposit_status==='captured'&&current.security_deposit_payment_intent_id===claim.intent_id&&
       current.status==='returned'&&['damaged','missing'].includes(current.return_condition)&&
       current.payment_status==='paid'&&enrollment(id)?.fee_payer==='platform'&&
       !held(id,{allowResolvedRentalDisputes:true});
     };
     results.push({bookingId:id,...await damage.settle({bookingId:id,intentId:claim.intent_id,destination,amount:claim.amount,
      authorizedAmount:Math.round(Number(booking.security_deposit_amount)*100),eligible})});
    }catch(error){results.push({bookingId:id,blocked:error.code||'SCT_PROVIDER_UNAVAILABLE'});}
    finally{db.prepare("INSERT INTO commercial_sct_worker_checks VALUES(?,'damage_transfer',?) ON CONFLICT(booking_id,kind) DO UPDATE SET checked_ms=excluded.checked_ms").run(id,now());}
   }
   for(const b of db.prepare(`SELECT b.booking_id FROM rental_bookings b JOIN commercial_sct_enrollments e USING(booking_id) LEFT JOIN commercial_sct_worker_checks w ON w.booking_id=b.booking_id AND w.kind='eligible_transfer'
    WHERE ((b.status='returned' AND b.payment_status='paid') OR
      (? AND b.status='cancelled' AND EXISTS (SELECT 1 FROM ${cancellationTable} c
       JOIN commercial_sct_bindings p USING(booking_id) WHERE c.booking_id=b.booking_id AND c.refund_cents<p.amount_cents)))
     AND NOT EXISTS (SELECT 1 FROM commercial_sct_commands c WHERE c.booking_id=b.booking_id
      AND c.kind!='payment' AND NOT (b.status='cancelled' AND c.kind='refund' AND c.status='done'))
    ORDER BY COALESCE(w.checked_ms,0),b.returned_at,b.booking_id LIMIT 10`).all(partialCancellationApproved?1:0)){
    try{results.push({bookingId:b.booking_id,...workerResult(await transfer(b.booking_id))});}
    catch(e){results.push({bookingId:b.booking_id,blocked:e.code||'SCT_PROVIDER_UNAVAILABLE'});}
    finally{db.prepare("INSERT INTO commercial_sct_worker_checks VALUES(?,'eligible_transfer',?) ON CONFLICT(booking_id,kind) DO UPDATE SET checked_ms=excluded.checked_ms").run(b.booking_id,now());}
   }
   return {results};
  }finally{sweeping=false;}
 }
 const runtime={commission,mode,assertPilotListing,assertPilotBooking,owned,depositEnabled,damage,registerRecipient,newBookingRecipient,enrollNewBooking,createPayment,authorizeDeposit,releaseDeposit,captureDeposit,settle,transfer,refund,reconcileRefundCredit,settleDispute,cancelUnpaid,recover,retryUncertain,setHold,sweep};
 runtime.handleVerifiedEvent=createCommercialWebhookHandler({db,stripe,runtime,platformAccount:env.COMMERCIAL_STRIPE_PLATFORM_ACCOUNT_ID,live});
 return runtime;
}
