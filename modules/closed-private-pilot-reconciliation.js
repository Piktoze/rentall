// A closed, admin-only planning calculation. This is not a fiscal document,
// settlement evidence, payment authorization, or permission to invoice oneself.
// No financial write, provider client, booking creation or document numbering.
import {createHash} from 'node:crypto';
import {closedLaunchInventory} from './closed-launch-inventory.js';
import {isProductionListingIntake} from './listing-intake-storage.js';
import {calculatePlatformCostSplit,PLATFORM_COST_POLICY} from './platform-cost-policy.js';

export const PRIVATE_PILOT_RECONCILIATION_PATH='/admin/ops/private-pilot-reconciliation-preview';
const sha=value=>createHash('sha256').update(value,'utf8').digest('hex');
const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value)&&value!=='0'.repeat(64);
const norm=value=>typeof value==='string'?value.trim().toLowerCase():'';
const table=(db,name)=>Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name));
const deny=()=>Object.assign(Error('PRIVATE_PILOT_RECONCILIATION_BLOCKED'),{code:'PRIVATE_PILOT_RECONCILIATION_BLOCKED'});

export function privatePilotReconciliationEnabled(env={}){
 return env.CLOSED_PRIVATE_PILOT_RECONCILIATION_PREVIEW_ENABLED==='true'&&isProductionListingIntake(env)&&
  env.RENTINORBIT_LISTING_INTAKE_ONLY==='true'&&env.RENTINORBIT_PUBLIC_LISTING_INTAKE==='true'&&
  env.RENTINORBIT_CATALOG_ONLY==='false'&&env.RENTINORBIT_STAGING!=='true'&&
  env.COMMERCIAL_SCT_RUNTIME_ENABLED==='false'&&env.COMMISSION_ISSUANCE_ENABLED==='false'&&
  ['PRIVATE_TEST_ENABLED','RENTINORBIT_SCT_TEST_RUNTIME','RENTINORBIT_COMMERCIAL_SANDBOX','RENTINORBIT_DEMO_PAYMENTS',
   'CONNECT_ONBOARDING_ONLY_ENABLED','CONNECT_ACCOUNTS_V1_GENERAL_ENABLED','CONNECT_ACCOUNTS_V1_LIVE_ENABLED',
   'COMMISSION_NUMBERING_ACTIVATION_APPROVED','COMMERCIAL_SCT_LIVE_DEPOSIT_APPROVED'].every(key=>env[key]!=='true')&&
  [env.STRIPE_MODE,env.STRIPE_SECRET_KEY,env.STRIPE_PUBLISHABLE_KEY].every(v=>!String(v||'').trim())&&
  env.SCT_STRIPE_FEE_PAYER==='platform'&&
  (env.PLATFORM_FEE_PERCENT===undefined||Number(env.PLATFORM_FEE_PERCENT)===15);
}
export function privatePilotReconciliationRoute(env,method,path){
 return privatePilotReconciliationEnabled(env)&&method==='GET'&&path===PRIVATE_PILOT_RECONCILIATION_PATH;
}

export function previewClosedPrivatePilotReconciliation({db,env,getPublicListing}){
 if(!privatePilotReconciliationEnabled(env))throw deny();
 const pin=env.CLOSED_PRIVATE_PILOT_RECONCILIATION_TUPLE_DIGEST,renterPin=env.CLOSED_PRIVATE_PILOT_RECONCILIATION_RENTER_DIGEST;
 if(!digest(pin)||!digest(renterPin)||typeof getPublicListing!=='function')throw deny();
 // Read one SQLite snapshot, with no writes, and match the explicitly pinned tuple.
 return db.transaction(()=>{
  const inventory=closedLaunchInventory(db,env).privateV1;
  if(inventory?.tupleSha256!==pin||inventory.privateDeclaredSuppliers!==1||inventory.activeListings!==1||
     !inventory.connectionMatches||!inventory.onboardingMatches||!inventory.createdChronologyMatches||
     !inventory.journalMatches||!inventory.recipientMatches)throw deny();
  const owners=db.prepare(`SELECT u.user_id,u.email,o.account_id FROM app_users u JOIN sct_supplier_onboarding o ON o.user_id=u.user_id
   WHERE u.role='supplier' AND u.marketplace_trader_status='private' AND u.marketplace_trader_declared_at IS NOT NULL
    AND o.status='created' AND o.mode='live' AND o.entity_type='individual' AND o.user_email=u.email COLLATE NOCASE`).all();
  if(owners.length!==1)throw deny();
  const owner=owners[0];
  const listings=db.prepare(`SELECT listing_id,total_quantity,booking_mode FROM rental_listings
   WHERE owner_email=? COLLATE NOCASE AND moderation_status='active' AND lifecycle_status='active'`).all(owner.email);
  if(listings.length!==1||sha(JSON.stringify([owner.account_id,owner.user_id,listings[0].listing_id]))!==pin||
     listings[0].total_quantity<1||listings[0].booking_mode!=='request')throw deny();
  const listing=getPublicListing(listings[0].listing_id);
  if(!listing||listing.id!==listings[0].listing_id||norm(listing.ownerEmail)!==norm(owner.email)||
     Number(listing.priceDay)!==2||Number(listing.deposit)!==5||Number(listing.minimumRentalDays||1)!==1)throw deny();
  const renters=db.prepare("SELECT user_id,email FROM app_users WHERE role='customer'").all().filter(r=>sha(norm(r.email))===renterPin);
  if(renters.length!==1||renters[0].user_id===owner.user_id||norm(renters[0].email)===norm(owner.email))throw deny();
  // Match current effective STARTER pricing if a subscription exists. Do not call
  // getSupplierPricingPlan: it might lazily create a subscription in production.
  const plan=db.prepare(`SELECT p.code,p.monthly_fee_cents,p.commission_bps,p.currency FROM supplier_subscriptions s
   JOIN supplier_plans p ON p.plan_id=s.plan_id WHERE s.supplier_user_id=? AND s.status IN ('active','trialing','past_due') AND p.active=1
   ORDER BY CASE s.status WHEN 'active' THEN 0 WHEN 'trialing' THEN 1 ELSE 2 END,s.started_at DESC LIMIT 1`).get(owner.user_id);
  if(plan&&(plan.code!=='STARTER'||plan.monthly_fee_cents!==0||plan.commission_bps!==1500||plan.currency!=='EUR'))throw deny();
  // A pre-transaction preview cannot become a settlement record. Once claimed,
  // stop instead of rendering a forecast as if it were the actually paid amount.
  if(table(db,'private_sct_pilot_v1')){
   const p=db.prepare('SELECT * FROM private_sct_pilot_v1 WHERE slot=1').get();
   if(p&&(p.owner_id!==owner.user_id||p.renter_id!==renters[0].user_id||p.listing_id!==listing.id||
    p.platform_id!==env.CONNECT_PLATFORM_ACCOUNT_ID||p.recipient_id!==owner.account_id||p.booking_id!==null||p.rent_cents!==null||p.deposit_cents!==null))throw deny();
  }
  const split=calculatePlatformCostSplit(200,1500);
  const preview=Object.freeze({
   kind:'internal_non_fiscal_planning_preview_v1',label:'Vidinis planuojamas suderinimas – NE sąskaita faktūra',
   state:'planned_only',currency:'EUR',rentalDays:1,quantity:1,deliveryCents:0,rentCents:200,
   separateRefundableDepositCents:500,depositIncludedInCommissionBase:false,commissionBps:1500,
   platformGrossAllocationCents:split.platformCommissionCents,recipientGrossAllocationCents:split.supplierCents,
   processorCostCents:null,processorCostBearer:'platform',processorCostDeductedFromRecipientCents:0,
   costPolicyVersion:PLATFORM_COST_POLICY.version,pricingSubscriptionPresent:Boolean(plan),
   actualPaymentCents:null,actualRecipientTransferCents:null,actualBankPayoutCents:null,
   actualDepositAuthorizationCents:null,fiscalDocument:false,documentNumber:null,accountingTreatment:'pending_confirmation',
   legalApproval:false,providerApproval:false,paymentAuthorization:false,payoutAuthorization:false,
   distinctPersonVerified:false,recordPersisted:false
  });
  // Stable immutable content digest binds the proposed allocation to the exact
  // tuple and renter pin without displaying personal identifiers or their hashes.
  // It is a content fingerprint, not a signature or proof of a transaction.
  return Object.freeze({...preview,previewSha256:sha(JSON.stringify([pin,renterPin,preview]))});
 })();
}

export function installClosedPrivatePilotReconciliation(app,{db,env,requireRole,getPublicListing}){
 app.get('/api'+PRIVATE_PILOT_RECONCILIATION_PATH,requireRole('admin'),(req,res)=>{
  res.set({'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow, noarchive','Referrer-Policy':'no-referrer'});
  if(!privatePilotReconciliationRoute(env,req.method,req.path.slice(4))||Object.keys(req.query||{}).length)return res.sendStatus(404);
  try{return res.json(previewClosedPrivatePilotReconciliation({db,env,getPublicListing}));}
  catch{return res.status(409).json({code:'PRIVATE_PILOT_RECONCILIATION_BLOCKED'});}
 });
}
