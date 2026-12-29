import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {closedLaunchInventory} from './closed-launch-inventory.js';
import {createCommercialStripeClient} from './commercial-sct-client.js';
import {readLiveExpressRecipientReadiness} from './connect-readiness.js';
import {assertPlatformCostConfiguration} from './platform-cost-policy.js';
import {inspectPrivatePilotReviewerProof,restrictedOwnPlatformCoreReady} from './private-pilot-platform-proof.js';

const sha=s=>createHash('sha256').update(s).digest('hex');
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const text=x=>typeof x==='string'&&x.trim().length>0;
const table=(db,name)=>Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name));
const deny=()=>Object.assign(Error('PRIVATE_PILOT_PREPARATION_BLOCKED'),{code:'PRIVATE_PILOT_PREPARATION_BLOCKED'});

// Read-only diagnostic evidence only. Never substitute an explicit-ID response
// or a second credential for the existing paymentsPlatformReady guard.
function platformReadEvidence(account,platform){
 const r=account?.requirements;
 return {
  responseReceived:account!==null&&account!==undefined,
  accountMatches:account?.id===platform,
  accountObjectValid:account!=null&&(account.object===undefined||account.object==='account'),
  liveModeCompatible:account!=null&&(account.livemode===undefined||account.livemode===true),
  chargesEnabled:account?.charges_enabled===true,
  payoutsEnabled:account?.payouts_enabled===true,
  detailsSubmitted:account?.details_submitted===true,
  cardPaymentsActive:account?.capabilities?.card_payments==='active',
  disabledReasonPresent:r!==null&&typeof r==='object'&&Object.hasOwn(r,'disabled_reason'),
  disabledReasonClear:r?.disabled_reason===null,
  currentlyDuePresent:Array.isArray(r?.currently_due),
  currentlyDueEmpty:Array.isArray(r?.currently_due)&&r.currently_due.length===0,
  pastDuePresent:Array.isArray(r?.past_due),
  pastDueEmpty:Array.isArray(r?.past_due)&&r.past_due.length===0,
  pendingVerificationPresent:Array.isArray(r?.pending_verification),
  pendingVerificationEmpty:Array.isArray(r?.pending_verification)&&r.pending_verification.length===0,
  errorsPresent:Array.isArray(r?.errors),
  errorsEmpty:Array.isArray(r?.errors)&&r.errors.length===0,
  coreAndNoExplicitRequirementsConflict:restrictedOwnPlatformCoreReady(account,platform)
 };
}
async function explicitPlatformReadEvidence(client,platform,own){
 // The key must first identify the expected own account. Do not query another
 // platform's account using a mismatched credential or Stripe-Account header.
 if(!own.responseReceived||!own.accountMatches||!own.accountObjectValid||!own.liveModeCompatible)return null;
 try{return platformReadEvidence(await client.accounts.retrieve(platform),platform);}
 catch{return platformReadEvidence(null,platform);}
}

export async function inspectClosedPrivatePilot({db,env=process.env,makeClient=createCommercialStripeClient,now=Date.now}){
 const pin=env.CLOSED_PRIVATE_PILOT_PREFLIGHT_DIGEST;
 if(!pin)return {state:'disabled'};
 if(!digest(pin)||env.RENTINORBIT_LISTING_INTAKE_ONLY!=='true'||env.RENTINORBIT_PUBLIC_LISTING_INTAKE!=='true'||
    env.RENTINORBIT_CATALOG_ONLY!=='false'||env.COMMERCIAL_SCT_RUNTIME_ENABLED!=='false'||
    env.COMMISSION_ISSUANCE_ENABLED!=='false'||env.CONNECT_ONBOARDING_ONLY_ENABLED==='true'||
    env.CONNECT_ACCOUNTS_V1_GENERAL_ENABLED==='true'||env.CONNECT_ACCOUNTS_V1_LIVE_ENABLED==='true'||
    env.PRIVATE_TEST_ENABLED==='true'||env.RENTINORBIT_COMMERCIAL_SANDBOX==='true'||env.RENTINORBIT_SCT_TEST_RUNTIME==='true')throw deny();
 const readLocal=()=>{
  const inventory=closedLaunchInventory(db,env).privateV1;
  if(inventory?.tupleSha256!==pin||inventory.privateDeclaredSuppliers!==1||inventory.activeListings!==1||
    !inventory.connectionMatches||!inventory.onboardingMatches||!inventory.createdChronologyMatches||
    !inventory.journalMatches||!inventory.recipientMatches)throw deny();
  const owners=db.prepare(`SELECT u.user_id,u.email,o.* FROM app_users u JOIN sct_supplier_onboarding o ON o.user_id=u.user_id
   WHERE u.role='supplier' AND u.marketplace_trader_status='private' AND u.marketplace_trader_declared_at IS NOT NULL
   AND o.status='created' AND o.mode='live' AND o.entity_type='individual' AND o.user_email=u.email COLLATE NOCASE`).all();
  if(owners.length!==1)throw deny();
  const owner=owners[0],items=db.prepare("SELECT listing_id FROM rental_listings WHERE owner_email=? COLLATE NOCASE AND moderation_status='active' AND lifecycle_status='active'").all(owner.email);
  if(items.length!==1||sha(JSON.stringify([owner.account_id,owner.user_id,items[0].listing_id]))!==pin)throw deny();
  return {owner,listing:items[0].listing_id};
 };
 const {owner,listing}=readLocal(),platform=env.CONNECT_PLATFORM_ACCOUNT_ID;
 const paymentKey=env.STRIPE_LIVE_PAYMENTS_CANDIDATE_KEY,connectKey=env.STRIPE_LIVE_CONNECT_CANDIDATE_KEY;
 if(owner.platform_account!==platform||!/^acct_[A-Za-z0-9]+$/.test(platform||'')||
    ![paymentKey,connectKey].every(x=>/^rk_live_[A-Za-z0-9_-]{12,}$/.test(x||''))||paymentKey===connectKey)throw deny();
 const result={state:'checked',exactRecipient:true,paymentsPlatformReady:false,paymentBalanceLive:false,connectPlatformReady:false,recipientReady:false,
  commercialStoreMarkerReady:false,commercialConfigCostReady:false,liveWebhookSecretsConfigured:false,sourceWebhookReceipts:{platform:0,connect:0},
  issuerFieldsPresent:['COMMISSION_ISSUER_LEGAL_NAME','COMMISSION_ISSUER_ACTIVITY_CERTIFICATE','COMMISSION_ISSUER_ADDRESS'].every(k=>text(env[k])),
  operatorAccountingReviewed:env.COMMISSION_ACCOUNTING_REVIEWED==='true',legalPublicationApproved:env.LEGAL_COMMERCIAL_TERMS_PUBLICATION_APPROVED==='true',
  supplierLegacyBillingReady:false,supplierAccountingProfileReady:false,supplierPrivateProfilePresent:false,renterMatch:false,approvalRowExists:false,approvalInserted:false};
 const payments=makeClient(paymentKey),connect=makeClient(connectKey);
 result.candidatePlatformReads={paymentsOwn:platformReadEvidence(null,platform),paymentsExplicit:null,connectOwn:platformReadEvidence(null,platform),connectExplicit:null};
 try{
  const a=await payments.accounts.retrieve();
  result.candidatePlatformReads.paymentsOwn=platformReadEvidence(a,platform);
  result.paymentPlatformChecks={accountMatches:a?.id===platform,chargesEnabled:a?.charges_enabled===true,payoutsEnabled:a?.payouts_enabled===true,
   detailsSubmitted:a?.details_submitted===true,cardPaymentsActive:a?.capabilities?.card_payments==='active',disabledReasonClear:!a?.requirements?.disabled_reason,
   currentlyDuePresent:Array.isArray(a?.requirements?.currently_due),currentlyDueEmpty:Array.isArray(a?.requirements?.currently_due)&&a.requirements.currently_due.length===0,
   pastDuePresent:Array.isArray(a?.requirements?.past_due),pastDueEmpty:Array.isArray(a?.requirements?.past_due)&&a.requirements.past_due.length===0};
  result.paymentsPlatformReady=Object.values(result.paymentPlatformChecks).every(Boolean);
  result.paymentBalanceLive=(await payments.balance.retrieve()).livemode===true;
 }catch{}
 result.candidatePlatformReads.paymentsExplicit=await explicitPlatformReadEvidence(payments,platform,result.candidatePlatformReads.paymentsOwn);
 try{
  const a=await connect.accounts.retrieve();
  result.candidatePlatformReads.connectOwn=platformReadEvidence(a,platform);
  result.connectPlatformReady=a?.id===platform;
  if(result.connectPlatformReady){const p=await readLiveExpressRecipientReadiness(connect,owner);
   result.recipientReady=p.detailsSubmitted&&p.recipientTransfersReady&&p.payoutsEnabled&&p.bankPayoutsReady;}
 }catch{}
 result.candidatePlatformReads.connectExplicit=await explicitPlatformReadEvidence(connect,platform,result.candidatePlatformReads.connectOwn);
 try{
  const root=env.COMMERCIAL_SCT_STORAGE_ROOT,file=path.join(root,'commercial.sqlite'),markerFile=path.join(root,'.rentinorbit-commercial.json'),marker=JSON.parse(fs.readFileSync(markerFile,'utf8'));
  result.commercialStoreMarkerReady=root==='/data/commercial-v1'&&fs.realpathSync(file)===fs.realpathSync(db.name)&&
   ![root,file,markerFile].some(p=>fs.lstatSync(p).isSymbolicLink())&&marker.version===1&&marker.purpose==='fresh-commercial-live'&&marker.platformAccount===platform&&marker.policy==='sct-a-15-85-v1';
 }catch{}
 try{assertPlatformCostConfiguration(env);result.commercialConfigCostReady=true;}catch{}
 result.liveWebhookSecretsConfigured=[env.STRIPE_WEBHOOK_SECRET,env.STRIPE_CONNECT_WEBHOOK_SECRET].every(x=>/^whsec_[A-Za-z0-9_-]{12,}$/.test(x||''))&&env.STRIPE_WEBHOOK_SECRET!==env.STRIPE_CONNECT_WEBHOOK_SECRET;
 if(table(db,'commercial_cutover_webhook_receipts'))for(const row of db.prepare("SELECT source,COUNT(*) AS n FROM commercial_cutover_webhook_receipts WHERE sealed_payload IS NOT NULL GROUP BY source").all())if(['platform','connect'].includes(row.source))result.sourceWebhookReceipts[row.source]=row.n;
 const billed=table(db,'supplier_business_profiles')?db.prepare("SELECT legal_name,business_address,reviewed FROM supplier_business_profiles WHERE supplier_email=? COLLATE NOCASE").get(owner.email):null;
 result.supplierLegacyBillingReady=Boolean(text(billed?.legal_name)&&text(billed?.business_address)&&billed?.reviewed===1);
 const acct=table(db,'accounting_supplier_profiles')?db.prepare("SELECT legal_kind,legal_name,business_address,reviewed FROM accounting_supplier_profiles WHERE supplier_email=? COLLATE NOCASE").get(owner.email):null;
 result.supplierPrivateProfilePresent=acct?.legal_kind==='private';
 result.supplierAccountingProfileReady=Boolean(acct?.legal_kind==='private'&&text(acct.legal_name)&&text(acct.business_address)&&acct.reviewed===1);
 const users=db.prepare("SELECT role,email FROM app_users").all();
 result.registeredRoles={customer:0,supplier:0,admin:0};
 for(const u of users)if(Object.hasOwn(result.registeredRoles,u.role))result.registeredRoles[u.role]++;
 if(env.CLOSED_PRIVATE_PILOT_KNOWN_ACCOUNTS_JSON){
  try{
   const accounts=JSON.parse(env.CLOSED_PRIVATE_PILOT_KNOWN_ACCOUNTS_JSON);
   if(!Array.isArray(accounts)||accounts.length>4||accounts.some(x=>!['supplier','customer','admin','pilot_renter'].includes(x.label)||!digest(x.digest)))throw deny();
   result.knownAccounts=accounts.map(({label,digest:emailDigest})=>{
    const matched=users.filter(u=>sha(String(u.email).trim().toLowerCase())===emailDigest);
    return {label,exists:matched.length===1,role:matched.length===1?matched[0].role:null};
   });
  }catch{throw deny();}
 }
 const renterDigest=env.CLOSED_PRIVATE_PILOT_RENTER_DIGEST;
 const renter=()=>{
  if(!digest(renterDigest))return null;
  const list=db.prepare("SELECT user_id,email FROM app_users WHERE role='customer'").all().filter(r=>sha(String(r.email).trim().toLowerCase())===renterDigest);
  if(list.length!==1||list[0].user_id===owner.user_id||list[0].email.toLowerCase()===owner.email.toLowerCase())return null;
  return list[0];
 };
 result.renterMatch=Boolean(renter());
 const review=inspectPrivatePilotReviewerProof({env,platform,tupleDigest:pin,renterDigest,now,closed:true});
 result.reviewerPlatformProof=review.checks;
 result.reviewerPlatformProof.restrictedReadsCorroborate=result.paymentBalanceLive&&result.renterMatch&&
  Object.values(result.candidatePlatformReads).every(r=>r?.coreAndNoExplicitRequirementsConflict===true);
 result.reviewerPlatformProof.reviewerReadEvidenceReady=Boolean(review.proof&&result.reviewerPlatformProof.restrictedReadsCorroborate);
 // The ordinary direct provider guard remains the default. This alternative
 // exists only for this single closed approved private pilot, with separately
 // authenticated reviewer proof and both restricted provider reads.
 result.privatePilotPaymentsReady=review.checks.enabled?result.reviewerPlatformProof.reviewerReadEvidenceReady:result.paymentsPlatformReady;
 if(table(db,'private_sct_pilot_v1'))result.approvalRowExists=Boolean(db.prepare("SELECT 1 FROM private_sct_pilot_v1 WHERE slot=1").get());
 // All actual approval inputs must be explicitly provided by the authorized operator/reviewer.
 // Readiness alone never produces a provider approval or verifies two persons.
 const approval=env.CLOSED_PRIVATE_PILOT_APPROVAL_JSON;
 if(!approval)return result;
 let a;try{a=JSON.parse(approval)}catch{throw deny()}
 const refs=[a.operatorRef,a.providerRef,a.distinctPersonRef];
 if(a.approved!==true||a.providerAllowsPrivateNoIV!==true||a.distinctPersonVerified!==true||
    a.tupleDigest!==pin||a.renterDigest!==renterDigest||refs.some(x=>!digest(x))||new Set(refs).size!==3||
    !Number.isSafeInteger(a.expiresMs)||a.expiresMs<=now()||a.expiresMs>now()+7*86400000||
    !result.renterMatch||!result.recipientReady||!result.privatePilotPaymentsReady||!result.paymentBalanceLive)throw deny();
 // One row only. Never replace/extend an existing approval, including a used one.
 db.transaction(()=>{
  const again=readLocal(),customer=renter();
  if(again.owner.user_id!==owner.user_id||again.owner.account_id!==owner.account_id||again.listing!==listing||!customer)throw deny();
  db.exec(`CREATE TABLE IF NOT EXISTS private_sct_pilot_v1(slot INTEGER PRIMARY KEY CHECK(slot=1),
   owner_id TEXT,listing_id TEXT,platform_id TEXT,recipient_id TEXT,renter_id TEXT,
   operator_approved INTEGER,lt_no_iv_sct_allowed INTEGER,distinct_person_verified INTEGER,
   operator_ref TEXT,provider_ref TEXT,review_ref TEXT,expires_ms INTEGER,
   booking_id TEXT UNIQUE,rent_cents INTEGER,deposit_cents INTEGER)`);
  const existing=db.prepare("SELECT * FROM private_sct_pilot_v1 WHERE slot=1").get();
  if(existing){
   if(existing.owner_id!==owner.user_id||existing.listing_id!==listing||existing.platform_id!==platform||
     existing.recipient_id!==owner.account_id||existing.renter_id!==customer.user_id||
     existing.operator_ref!==refs[0]||existing.provider_ref!==refs[1]||existing.review_ref!==refs[2]||
     existing.expires_ms!==a.expiresMs||existing.operator_approved!==1||existing.lt_no_iv_sct_allowed!==1||
     existing.distinct_person_verified!==1)throw deny();
   return;
  }
  db.prepare("INSERT INTO private_sct_pilot_v1 VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
   .run(1,owner.user_id,listing,platform,owner.account_id,customer.user_id,1,1,1,...refs,a.expiresMs,null,null,null);
  result.approvalInserted=true;
 })();
 result.approvalRowExists=Boolean(db.prepare("SELECT 1 FROM private_sct_pilot_v1 WHERE slot=1").get());
 return result;
}
