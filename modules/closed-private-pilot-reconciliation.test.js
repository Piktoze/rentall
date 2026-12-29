import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import {privatePilotReconciliationEnabled,privatePilotReconciliationRoute,PRIVATE_PILOT_RECONCILIATION_PATH,
 previewClosedPrivatePilotReconciliation,installClosedPrivatePilotReconciliation} from './closed-private-pilot-reconciliation.js';
import {listingIntakeGuard} from './listing-intake-guard.js';
import {listingIntakeSessionAllowed} from './listing-intake-access.js';
import {assertLiveCommercialTrader} from './commercial-live-trader-gate.js';
import {assessCompanyRentalCheckout} from './b2b-private-rental-gate-v287.js';
import {LIVE_EXPRESS_V1_CONNECT_API} from './connect-readiness.js';
import {createCommissionCompletion} from './commission-completion.js';
import {installCommercialBindings,reserveCommercialBinding} from './commercial-sct-bindings.js';
const root=fs.mkdtempSync(path.join(os.tmpdir(),'rio-pilot-preview-'));
process.env.NODE_ENV='test';process.env.DB_PATH=path.join(root,'preview.sqlite');process.env.UPLOADS_DIR=path.join(root,'uploads');
const {db,closeDatabase,getPublicRentalListing,createAppSession,getAppUserBySessionToken}=await import('../db.js');
const env={RENTINORBIT_LISTING_INTAKE_ONLY:'true',RENTINORBIT_PUBLIC_LISTING_INTAKE:'true',RENTINORBIT_CATALOG_ONLY:'false',
 RENTINORBIT_STAGING:'false',RENTINORBIT_LIVE_WEBHOOK_PREFLIGHT:'false',
 RAILWAY_PROJECT_ID:'a9cc79be-565a-4b5b-a237-09d91977f68b',RAILWAY_SERVICE_ID:'dc5bb7ad-5e0c-4c52-81b1-4fe9700f7b77',RAILWAY_ENVIRONMENT_ID:'5ce2b6d5-82c4-44bd-a59b-7b479b1a91c6',
 CONNECT_PLATFORM_ACCOUNT_ID:'acct_SyntheticPlatform',SCT_STRIPE_FEE_PAYER:'platform',CLOSED_PRIVATE_PILOT_RECONCILIATION_PREVIEW_ENABLED:'true'};
for(const key of ['PRIVATE_TEST_ENABLED','PRIVATE_TEST_REQUIRED','RENTINORBIT_SCT_TEST_RUNTIME','COMMERCIAL_SCT_RUNTIME_ENABLED',
 'CONNECT_ONBOARDING_ONLY_ENABLED','RENTINORBIT_DEMO_PAYMENTS','COMMISSION_ISSUANCE_ENABLED','COMMISSION_NUMBERING_ACTIVATION_APPROVED',
 'BACKUP_SCHEDULER_ENABLED','COMMERCIAL_SCT_LIVE_DEPOSIT_APPROVED','CONNECT_ACCOUNTS_V1_GENERAL_ENABLED',
 'LISTING_INTAKE_INITIALIZE_APPROVED','LISTING_INTAKE_ADMIN_BOOTSTRAP_APPROVED'])env[key]='false';
const hash=s=>createHash('sha256').update(s).digest('hex');
const owner='synthetic_private_supplier',email='private@example.invalid',account='acct_SyntheticRecipient',listing='reconciliation-only-listing',
 renter='synthetic_renter',renterEmail='renter@example.invalid',admin='synthetic_admin',adminEmail='admin@example.invalid',platform=env.CONNECT_PLATFORM_ACCOUNT_ID,
 key='sct-recipient-accounts-v1:live:'+platform+':'+owner+':v1',created=Date.now()-4000,at=new Date(created+3000).toISOString();
env.CLOSED_PRIVATE_PILOT_RECONCILIATION_TUPLE_DIGEST=hash(JSON.stringify([account,owner,listing]));
env.CLOSED_PRIVATE_PILOT_RECONCILIATION_RENTER_DIGEST=hash(renterEmail);
for(const t of ['sct_supplier_onboarding','sct_onboarding_provider_history','commercial_sct_recipients']){
 const file=new URL(t.startsWith('sct_')?'./sct-supplier-onboarding.js':'./commercial-sct-runtime.js',import.meta.url);
 const source=fs.readFileSync(file,'utf8'),start=source.indexOf('CREATE TABLE IF NOT EXISTS '+t+'('),end=source.indexOf(');',start);
 assert.ok(start>=0&&end>start);db.exec(source.slice(start,end+2).replaceAll('${currentV2Api}','v2_recipient_sct_live'));
}
for(const [uid,mail,role,status] of [[owner,email,'supplier','private'],[renter,renterEmail,'customer','undeclared'],[admin,adminEmail,'admin','undeclared']])
 db.prepare('INSERT INTO app_users (user_id,email,password_salt,password_hash,role,created_at,updated_at,marketplace_trader_status,marketplace_trader_declared_at) VALUES (?,?,?,?,?,?,?,?,?)').run(uid,mail,'synthetic','synthetic',role,at,at,status,at);
const item={id:listing,ownerEmail:email,priceDay:2,deposit:5,minimumRentalDays:1,title:'synthetic only',quantity:1,bookingMode:'request'};
db.prepare('INSERT INTO rental_listings (listing_id,owner_email,title,total_quantity,moderation_status,lifecycle_status,data_json) VALUES (?,?,?,?,?,?,?)').run(listing,email,'synthetic only',1,'active','active',JSON.stringify(item));
db.prepare("INSERT INTO listing_reviews(listing_id,revision,status,draft_json,approved_revision) VALUES (?,?,'approved',?,?)").run(listing,'synthetic_revision',JSON.stringify(item),'synthetic_revision');
db.prepare('INSERT INTO stripe_connections (user_id,user_email,stripe_account_id,created_at,updated_at,connect_api,transfer_capability_status,requirements_json) VALUES (?,?,?,?,?,?,?,?)').run(owner,email,account,at,at,LIVE_EXPRESS_V1_CONNECT_API,'active','[]');
const body=JSON.stringify({email,country:'LT',business_type:'individual',metadata:{rentinorbitUserId:owner,platformAccount:platform,rentinorbitOnboardingApi:'v1',paymentFlow:'separate_charges_and_transfers'}});
db.prepare('INSERT INTO sct_supplier_onboarding(user_id,user_email,mode,platform_account,entity_type,payload,digest,request_key,created_ms,account_id,status) VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(owner,email,'live',platform,'individual',body,hash(body),key,created,account,'created');
db.prepare('INSERT INTO sct_onboarding_provider_history(operation_id,user_id,request_key,api_family,event_type,stripe_request_id,created_ms) VALUES (?,?,?,?,?,?,?)').run('syntheticOp',owner,key,'v1','started',null,created+1000);
db.prepare('INSERT INTO sct_onboarding_provider_history(operation_id,user_id,request_key,api_family,event_type,stripe_request_id,created_ms) VALUES (?,?,?,?,?,?,?)').run('syntheticOp',owner,key,'v1','returned','req_Synthetic',created+2000);
db.prepare('INSERT INTO commercial_sct_recipients(email,account_id,entity_type,connect_api) VALUES (?,?,?,?)').run(email,account,'individual',LIVE_EXPRESS_V1_CONNECT_API);
const args={db,env,getPublicListing:getPublicRentalListing};
let checks=0;const check=fn=>{fn();checks++};const deny=overrides=>assert.throws(()=>previewClosedPrivatePilotReconciliation({...args,env:{...env,...overrides}}),{code:'PRIVATE_PILOT_RECONCILIATION_BLOCKED'});
const count=()=>db.prepare('SELECT total_changes() n').get().n;
check(()=>assert.equal(privatePilotReconciliationEnabled({...env,CLOSED_PRIVATE_PILOT_RECONCILIATION_PREVIEW_ENABLED:''}),false));
check(()=>assert.equal(privatePilotReconciliationRoute(env,'POST',PRIVATE_PILOT_RECONCILIATION_PATH),false));
check(()=>assert.equal(privatePilotReconciliationRoute(env,'GET',PRIVATE_PILOT_RECONCILIATION_PATH+'/'),false));
check(()=>deny({CLOSED_PRIVATE_PILOT_RECONCILIATION_PREVIEW_ENABLED:'false'}));
for(const flag of ['RENTINORBIT_STAGING','PRIVATE_TEST_ENABLED','RENTINORBIT_SCT_TEST_RUNTIME','RENTINORBIT_COMMERCIAL_SANDBOX','COMMISSION_ISSUANCE_ENABLED','COMMERCIAL_SCT_RUNTIME_ENABLED','COMMERCIAL_SCT_LIVE_DEPOSIT_APPROVED','CONNECT_ACCOUNTS_V1_GENERAL_ENABLED'])check(()=>deny({[flag]:'true'}));
check(()=>deny({STRIPE_MODE:'live'}));
check(()=>deny({CLOSED_PRIVATE_PILOT_RECONCILIATION_TUPLE_DIGEST:'a'.repeat(64)}));
check(()=>deny({CLOSED_PRIVATE_PILOT_RECONCILIATION_RENTER_DIGEST:hash(email)}));
check(()=>deny({PLATFORM_FEE_PERCENT:'12'}));
const before=count(),preview=previewClosedPrivatePilotReconciliation(args);
check(()=>assert.ok(Object.isFrozen(preview)));
check(()=>assert.equal(preview.rentCents,200));check(()=>assert.equal(preview.separateRefundableDepositCents,500));
check(()=>assert.equal(preview.platformGrossAllocationCents,30));check(()=>assert.equal(preview.recipientGrossAllocationCents,170));
check(()=>assert.equal(preview.processorCostCents,null));check(()=>assert.equal(preview.processorCostBearer,'platform'));
check(()=>assert.equal(preview.processorCostDeductedFromRecipientCents,0));
check(()=>assert.equal(preview.fiscalDocument,false));check(()=>assert.equal(preview.documentNumber,null));
check(()=>assert.equal(preview.payoutAuthorization,false));check(()=>assert.equal(preview.paymentAuthorization,false));
check(()=>assert.equal(preview.legalApproval,false));check(()=>assert.equal(preview.providerApproval,false));
check(()=>assert.equal(preview.actualPaymentCents,null));check(()=>assert.equal(preview.actualRecipientTransferCents,null));
check(()=>assert.equal(preview.recordPersisted,false));check(()=>assert.equal(preview.distinctPersonVerified,false));
check(()=>assert.equal(preview.accountingTreatment,'pending_confirmation'));
check(()=>assert.equal(preview.previewSha256,previewClosedPrivatePilotReconciliation(args).previewSha256));
check(()=>assert.equal(count(),before));check(()=>assert.equal(preview.pricingSubscriptionPresent,false));
for(const secret of [email,account,renterEmail,owner,listing,renter,platform,env.CLOSED_PRIVATE_PILOT_RECONCILIATION_RENTER_DIGEST,env.CLOSED_PRIVATE_PILOT_RECONCILIATION_TUPLE_DIGEST])check(()=>assert.ok(!JSON.stringify(preview).includes(secret)));
// A changed price, review or plan must block instead of producing an inaccurate preview.
db.prepare('UPDATE rental_listings SET data_json=? WHERE listing_id=?').run(JSON.stringify({...item,priceDay:2.01}),listing);
check(()=>deny({}));db.prepare('UPDATE rental_listings SET data_json=? WHERE listing_id=?').run(JSON.stringify(item),listing);
db.prepare("UPDATE listing_reviews SET status='rejected' WHERE listing_id=?").run(listing);check(()=>deny({}));db.prepare("UPDATE listing_reviews SET status='approved' WHERE listing_id=?").run(listing);
db.prepare("INSERT INTO supplier_subscriptions(subscription_id,supplier_user_id,plan_id,status) VALUES (?,?,?,'active')").run('synthetic_sub',owner,'plan_starter');
db.prepare("UPDATE supplier_plans SET commission_bps=1200 WHERE plan_id='plan_starter'").run();check(()=>deny({}));db.prepare("UPDATE supplier_plans SET commission_bps=1500 WHERE plan_id='plan_starter'").run();
check(()=>assert.equal(previewClosedPrivatePilotReconciliation(args).pricingSubscriptionPresent,true));
check(()=>assert.equal(assessCompanyRentalCheckout({customerLegalKind:'company',supplierProfile:{legal_kind:'private',reviewed:1}}).allowed,false));
check(()=>assert.equal(assessCompanyRentalCheckout({customerLegalKind:'company',supplierProfile:{legal_kind:'individual',reviewed:1}}).allowed,true));
check(()=>assert.throws(()=>assertLiveCommercialTrader(db,email),{code:'COMMERCIAL_VERIFIED_TRADER_REQUIRED'}));
// Production's exact route installer, guarded API path, and actual SQLite-session-based role checks.
const app=express();const guard=listingIntakeGuard(true);
app.use('/api',(req,res,next)=>privatePilotReconciliationRoute(env,req.method,req.path)?next():guard(req,res,next));
const adminToken=createAppSession(admin).token,renterToken=createAppSession(renter).token,ownerToken=createAppSession(owner).token;
const requireRole=(...roles)=>(req,res,next)=>{const token=(req.get('Cookie')||'').match(/(?:^|; *)rentinorbit_session=([^;]+)/)?.[1];const u=getAppUserBySessionToken(token);if(!u||!listingIntakeSessionAllowed(req,u))return res.sendStatus(401);if(!roles.includes(u.role))return res.sendStatus(403);req.appUser=u;next()};
installClosedPrivatePilotReconciliation(app,{...args,requireRole});
const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s))});
const base='http://127.0.0.1:'+server.address().port;
const request=(token,{method='GET',suffix=''}={})=>fetch(base+'/api'+PRIVATE_PILOT_RECONCILIATION_PATH+suffix,{method,headers:token?{Cookie:'rentinorbit_session='+token}:{}});
try{
 const initial=count();
 for(const [token,wanted] of [[null,401],[renterToken,403],[ownerToken,403],[adminToken,200]]){const r=await request(token);check(()=>assert.equal(r.status,wanted));if(wanted===200){check(()=>assert.match(r.headers.get('cache-control'),/no-store/));check(()=>assert.match(r.headers.get('x-robots-tag'),/noindex/));const json=await r.json();check(()=>assert.equal(json.platformGrossAllocationCents,30));check(()=>assert.equal(json.fiscalDocument,false));}}
 for(const method of ['POST','PUT','PATCH','DELETE','HEAD']){const r=await request(adminToken,{method});check(()=>assert.equal(r.status,403));}
 check(()=>assert.equal(count(),initial));
 const query=await request(adminToken,{suffix:'?rent=1'});check(()=>assert.equal(query.status,404));
 env.CLOSED_PRIVATE_PILOT_RECONCILIATION_PREVIEW_ENABLED='false';const disabled=await request(adminToken);check(()=>assert.equal(disabled.status,403));env.CLOSED_PRIVATE_PILOT_RECONCILIATION_PREVIEW_ENABLED='true';
 const unrelated=await fetch(base+'/api/rentals/bookings',{method:'POST',headers:{Cookie:'rentinorbit_session='+adminToken}});check(()=>assert.equal(unrelated.status,403));
 check(()=>assert.equal(count(),initial));
 // A claimed pilot/booking can no longer return the pre-transaction preview.
 db.exec('CREATE TABLE private_sct_pilot_v1(slot INTEGER PRIMARY KEY CHECK(slot=1),owner_id TEXT,listing_id TEXT,platform_id TEXT,recipient_id TEXT,renter_id TEXT,operator_approved INTEGER,lt_no_iv_sct_allowed INTEGER,distinct_person_verified INTEGER,operator_ref TEXT,provider_ref TEXT,review_ref TEXT,expires_ms INTEGER,booking_id TEXT UNIQUE,rent_cents INTEGER,deposit_cents INTEGER)');
 db.prepare('INSERT INTO private_sct_pilot_v1 VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(1,owner,listing,platform,account,renter,1,1,1,'a'.repeat(64),'b'.repeat(64),'c'.repeat(64),Date.now()+3600000,null,null,null);
 check(()=>assert.equal(previewClosedPrivatePilotReconciliation(args).paymentAuthorization,false));
 db.prepare("UPDATE private_sct_pilot_v1 SET booking_id='RB-SYNTHETIC',rent_cents=200,deposit_cents=500 WHERE slot=1").run();
 const claimed=await request(adminToken);check(()=>assert.equal(claimed.status,409));
 // Existing invoice gates remain the actual guard preceding transfer. Simulate a
 // financially complete local booking with no legal review; issuance blocked.
 db.exec('CREATE TABLE commercial_sct_enrollments(booking_id TEXT PRIMARY KEY,hold_reason TEXT)');
 db.prepare("INSERT INTO commercial_sct_enrollments VALUES ('RB-SYNTHETIC',NULL)").run();
 installCommercialBindings(db,'live');
 db.prepare(`INSERT INTO rental_bookings(booking_id,listing_id,start_date,end_date,quantity,status,created_at,payment_status,customer_email,order_value,
  security_deposit_amount,security_deposit_status,security_deposit_provider_status,security_deposit_payment_intent_id,return_condition)
  VALUES(?,?,?,?,?,'returned',?,'paid',?,2,5,'released','canceled','pi_SyntheticDeposit','good')`).run('RB-SYNTHETIC',listing,'2027-01-01','2027-01-02',1,at,renterEmail);
 reserveCommercialBinding(db,{id:'RB-SYNTHETIC',listingId:listing,amountCents:200,feeCents:30,destination:account,platformAccount:platform,livemode:true,commissionBps:1500});
 const commissionEnv={NODE_ENV:'production',STRIPE_MODE:'live',COMMISSION_ISSUANCE_ENABLED:'false',COMMISSION_ACCOUNTING_REVIEWED:'false'};
 const commission=createCommissionCompletion({db,env:commissionEnv,depositSettlementEnabled:true});
 db.prepare('INSERT INTO commission_return_acceptance VALUES (?,?,?,?)').run('RB-SYNTHETIC','customer',renter,at);
 db.prepare('INSERT INTO commission_return_acceptance VALUES (?,?,?,?)').run('RB-SYNTHETIC','supplier',owner,at);
 check(()=>assert.throws(()=>commission.invoice('RB-SYNTHETIC'),{code:'COMMISSION_ISSUANCE_NOT_APPROVED'}));
 commissionEnv.COMMISSION_ISSUANCE_ENABLED='true';check(()=>assert.throws(()=>commission.invoice('RB-SYNTHETIC'),{code:'COMMISSION_ACCOUNTING_REVIEW_REQUIRED'}));
 commissionEnv.COMMISSION_ACCOUNTING_REVIEWED='true';check(()=>assert.throws(()=>commission.invoice('RB-SYNTHETIC'),{code:'COMMISSION_RECIPIENT_BILLING_REVIEW_REQUIRED'}));
 check(()=>assert.equal(db.prepare('SELECT COUNT(*) n FROM commission_documents').get().n,0));
 check(()=>assert.equal(db.prepare('SELECT COUNT(*) n FROM commission_series').get().n,0));
 check(()=>assert.equal(db.prepare("SELECT payout_status FROM rental_bookings WHERE booking_id='RB-SYNTHETIC'").get().payout_status,'not_ready'));
}finally{await new Promise(resolve=>server.close(resolve));closeDatabase();fs.rmSync(root,{recursive:true,force:true});}
console.log(JSON.stringify({checks,sqliteReal:true,httpLoopback:true,providerCalls:0,realFunds:0,financialDocumentCount:0,syntheticOnly:true}));
