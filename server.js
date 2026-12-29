import {canonicalOperatorTestEntry} from './modules/canonical-operator-test-entry.mjs';
import {effectivePricingOffer} from './modules/pricing-offers.js';
import {calculateSupplierPricing} from './modules/pricing-v194.js';
import {inspectCommissionSeries,prepareInitialCommissionSeries} from './modules/initial-commission-series.js';
import {installPricingAdmin} from './modules/pricing-admin.js';
import EvidencePDFDocument from 'pdfkit';
import {listingIntakeGuard} from './modules/listing-intake-guard.js';
import {PUBLIC_CATALOG_FIXED_PATHS,catalogCanonicalPathIsSafe,publicCatalogIndexingEligible,publicCatalogHtmlIndexable} from './modules/public-catalog-indexing.js';
import {createTestCardWallet,installTestCardWalletRoutes} from './modules/test-card-wallet.js';
import {publicConnectPilotConfig,publicConnectPilotAllows,publicConnectPilotRoute,liveV1GeneralConnectConfig,liveV1GeneralConnectRoute,liveV1GeneralConnectAccess} from './modules/public-connect-pilot.js';
import {bootstrapListingIntakeAdmin} from './modules/listing-intake-admin.js';
import {listingIntakeAccess,listingIntakeSupplierEmailAllowed,listingIntakeSessionAllowed} from './modules/listing-intake-access.js';
import {installIssuedCommissionDocuments,issuedDeliveryEnabled} from './modules/issued-commission-documents.js';
import {installSupplierCommissionDocuments} from './modules/supplier-commission-documents.js';
import {onboardingPilotAccess,onboardingPilotSupplierAllowed} from './modules/onboarding-pilot-access.js';
import {stagingCapacityReview} from './modules/staging-capacity-review.js';
import {installTestCommissionExamples} from './modules/test-commission-routes.js';
import {sweepExpiredAuth} from './modules/expired-auth-retention.js';
import {closedLaunchInventory} from './modules/closed-launch-inventory.js';
import {reconcileClosedPrivateRecipient} from './modules/closed-private-recipient-mirror.js';
import {inspectClosedPrivatePilot} from './modules/closed-private-pilot-preflight.js';
import {privatePilotReconciliationRoute,installClosedPrivatePilotReconciliation} from './modules/closed-private-pilot-reconciliation.js';
import {inspectPasswordRecovery} from './modules/password-recovery-diagnostic.js';
import {CLOSED_PRODUCTION_ORIGIN,isProductionListingIntake} from './modules/listing-intake-storage.js';
import {frozenCatalogRequestAllowed} from './modules/commercial-cutover-freeze.js';
import {backupWrites,createBackupWriteCoordinator} from './modules/backup-write-coordinator.js';
import {startCoordinatedBackupScheduler} from './ops/coordinated-backup-scheduler.js';
import {createOnboardingOnly,onboardingOnlyWriteGuard} from './modules/connect-onboarding-only.js';
import {createConnectPayoutReconciler} from './modules/connect-readiness.js';
import {installPrivateTestRecipientOnboarding} from './modules/private-test-recipient-onboarding.js';
import {installPrivateTestAccess} from './modules/private-test-access.js';
import {privateTestSettings,privateTestRequested} from './modules/private-test-mode.js';
import {createPasswordRecovery,decodeResetMail,RESET_REPLY} from './modules/password-recovery.js';
import {installIsolatedRecoveryProbe} from './modules/isolated-recovery-probe.js';
import {createSctTestRuntime,createPersistentSctTestRuntime} from './modules/sct-test-runtime.js';
import {installSctOnboardingRoutes} from './modules/sct-onboarding-routes.js';
import {connectV1PilotSupplierId,connectV1ReviewConfig,resolveConnectV1ReviewSupplier,connectV1PilotHasReceipt,connectV1ReviewRoute,installConnectV1ReviewRoutes} from './modules/connect-v1-review-routes.js';
import {createSctSupplierOnboarding} from './modules/sct-supplier-onboarding.js';
import {commercialSctNotifications} from './modules/commercial-sct-notifications.js';
import {LIVE_TRADER_REQUIRED} from './modules/commercial-live-trader-gate.js';
import {listingBookingActionAvailable} from './modules/public-commercial-booking.js';
import {notifyLateRentalReturns,rentalReturnOverdue} from './modules/late-rental-return.js';
import {createCommercialSctRuntime,createCommercialSandboxRuntime} from './modules/commercial-sct-runtime.js';
import {createCommercialStripeClient} from './modules/commercial-sct-client.js';
import {createIsolatedStripeTestClient} from './modules/isolated-stripe-test-client.js';
import {recordStripeRentalDispute,hasStripeRentalDisputeHold} from './modules/stripe-rental-disputes.js';
import {assessLegacyDirectChargeOperation} from './modules/sct-legacy-direct-charge-guard.js';
import {installSctPaymentReconciliationInbox,recordBoundSctPaymentReconciliationSignal} from './modules/sct-payment-reconciliation-inbox.js';
import {getSctBookingBinding} from './modules/sct-booking-binding.js';
import express from 'express';
import {assessCompanyRentalCheckout} from './modules/b2b-private-rental-gate-v287.js';
import {assessRentalInvoicePreflight} from './modules/rental-invoice-preflight-v292.js';
import {invoiceIssuerPlan} from './modules/invoice-issuer-plan.js';
import {operatorTaxProfile} from './modules/operator-tax-profile.js';
import {renderTestInvoicePdf,invoiceOperatorProfile,renderTestInvoiceEmailPreview,renderRentalTransactionConfirmationPdf} from './modules/accounting-sf-v286.js';
import Stripe from 'stripe';
import {liveWebhookPreflight,productionWebhookCutover,createCutoverReceiptStore} from './modules/live-webhook-preflight.js';
import {createLiveV1ConnectWebhookHandler} from './modules/connect-v1-webhooks.js';
import crypto from 'crypto';
import {
  frozenCatalog,
  beginWebhookEvent,
  markWebhookProcessed,
  markWebhookFailed,
  listWebhookEvents,
  insertSimulatedWebhook,
  getAvailability,
  createRentalBookingAtomic,
  updateRentalBookingStatus,
  getAvailabilityCalendar,
  setRentalListingDateBlocked,
  listRentalBookings,
  cancelRentalBookingWithRefund,
  markRentalReturned,
  resolveRentalSecurityDeposit,
  setRentalSecurityDepositProviderState,
  createRentalReview,
  listRentalReviews,
  createRentalDispute,
  listRentalDisputes,
  resolveRentalDispute,
  setListingModerationStatus,
  getAdminDashboardData,
  listCustomerRentalBookings,
  createAppUser,
  declareSupplierTraderStatus,
  getSupplierTraderDisclosure,
  getMarketplaceTraderProfile,
  saveMarketplaceTraderProfile,
  getVerifiedMarketplaceTraderPublicProfile,
  listMarketplaceTraderReviewQueue,
  reviewMarketplaceTraderProfile,
  enableSupplierForUser,
  authenticateAppUser,
  createAppSession,
  getAppUserBySessionToken,
  deleteAppSession,
  seedDefaultUsers,
  submitListingReview,
  listPendingListingReviews,
  decideListingReview,
  listPublicRentalListings,
  getLatestOwnerPublicListing,
  getPublicRentalListing,
  listOwnerRentalListings,
  archiveOwnerRentalListing,
  deleteOwnerRentalListing,
  saveStripeConnection,
  updateStripeConnectionCapability,
  getStripeConnectionByUserId,
  getStripeConnectionByEmail,
  verifyBookingPaymentToken,
  revokeBookingGuestAccess,
  setBookingPaymentDetails,
  setBookingPayoutDetails,
  getRentalBookingById,
  getRentalListing,
  getFullRentalListing,
  getCustomerBookingByAccessToken,
  expireStalePendingBookings,
  listUnreconciledExpiredBookings,
  setStripeRefundDetails,
  calculateRefundAmount,
  setRentalBookingStatusAfterRefund,
  claimWebhookRetry,
  db,
  bindTransactionalEmailPayload,
  createRentalNotification,
  listSupplierNotifications,
  listCustomerNotifications,
  markCustomerNotificationRead,
  listBookingNotifications,
  markSupplierNotificationRead,
  saveRentalSearch,
  listSavedSearches,
  deleteRentalSavedSearch,
  createAccountingInvoiceDraft,
  listAccountingInvoiceDrafts,
  accountingInvoiceSummary,
  voidAccountingInvoiceDraftOnFullRefund,
  getAccountingSupplierProfile,
  saveAccountingSupplierProfile,
  reviewAccountingSupplierProfile,
  listAccountingSupplierProfilesForReview,
  listAccountingSupplierReviewAudit,
  getAccountingInvoiceMandate,
  listAccountingInvoiceMandateAudit,
  acceptAccountingInvoiceMandate,
  reviewAccountingInvoiceMandate,
  revokeAccountingInvoiceMandate,
  invoiceIssuanceAuthorityStatus,
  invoiceDelegationTerms,
  scheduleAccountingInvoicePreview,
  listAccountingInvoiceDeliveryPreviews,
  issueAccountingSyntheticInvoice,
  addAccountingExpenseDraft,
  listAccountingExpenses,
  listAccountingRecipientDrafts,
  enqueueTransactionalEmail,
  listEmailOutbox,
  claimTransactionalEmails,
  completeTransactionalEmail,
  failTransactionalEmail,
  recoverInterruptedTransactionalEmails,
  beginBookingIdempotency,
  completeBookingIdempotency,
  releaseBookingIdempotency,
  createRentalAgreement,
  getRentalAgreement,
  getRentalAgreementAcceptanceAudit,
  rentalTransferStatus,
  issueRentalTransferCode,
  verifyAndConsumeRentalTransferCode,
  rentalIdentityVerificationStatus,
  acceptRentalAgreement,
  createOrGetRentalConversation,
  getRentalConversation,
  listRentalConversationsForUser,
  listRentalMessages,
  addRentalMessage,
  createRenterReview,
  getRenterReputation,
  getSupplierReputation,
  upsertPrelaunchSupplier,
  ensureSupplierOnboarding,
  listSupplierOnboarding,
  createSupplierActivationInvite,
  activateSupplierInvite,
  confirmSupplierListings,
  markStaleSupplierListings,
  listSuppliersNeedingFreshnessReminder,
  markSupplierFreshnessReminder,
  listSupplierResponseMaintenance,
  setSupplierReminderStage,
  markSupplierResponded,
  markSupplierAutoDeclined,
  recordSupplierMissedResponse,
  resetSupplierMissedResponses
  ,databaseRuntime
  ,checkDatabase
  ,closeDatabase
  ,REQUIRED_SCHEMA_VERSION
} from './db.js';
import {assertProductionConfig,productionConfigReport,productionStorageReport,runtimeConfig,stripeModeFor} from './config.js';
import {HELP_CENTER_COPY,PUBLIC_LISTING_HELP,getPolicyPage} from './modules/help-center-content-v177.js';
import {fullPlatformPolicy} from './modules/full-platform-policy.js';
import {supplierResponseSchedule,supplierTimezoneForListing} from './modules/supplier-response-clock-v187.js';
import {resolveRentalStart} from './modules/cancellation-policy-v197.js';
import {DEFAULT_COMMISSION_BPS} from './modules/pricing-v194.js';
import {installWithdrawalAdmin} from './modules/withdrawal-admin.js';
import {installContractWithdrawal,withdrawalCopy,withdrawalMail} from './modules/contract-withdrawal.js';
import {registerPrivacyRequestRoutes} from './modules/privacy-subject-requests-v253.js';
import {assertCancelledPaymentIntent} from './modules/stripe-cancellation-proof-v276.js';
import {assertPaymentCancellationConsistency} from './modules/stripe-cancellation-consistency-v277.js';
import {assertExistingRefundCoversCancellation} from './modules/stripe-refund-coverage-v278.js';
import {assertProviderRefundCoversCancellation} from './modules/stripe-refund-provider-coverage-v281.js';
import {createBookingCancellationSingleFlight} from './modules/booking-cancellation-singleflight-v282.js';
import {shouldApplyRefundStatus} from './modules/stripe-refund-status-order-v280.js';
import {assertConfirmedDepositCapture} from './modules/stripe-deposit-capture-proof-v283.js';
import {demoPayoutStatus} from './modules/demo-payout-state-v284.js';
import {
  calculateBookingPricingForSupplier,
  getBookingPricingSnapshot,
  saveBookingPricingSnapshot
} from './modules/pricing-store-v194.js';
import {
  createDirectMerchantAccountV2,
  retrieveDirectMerchantAccountV2,
  directMerchantCapabilityStatus,
  createEmbeddedOnboardingSession,
  createHostedOnboardingLink,
  createExpressLoginLink,
  createDirectChargePaymentIntent,
  retrieveDirectChargePaymentIntent,
  captureDirectChargePaymentIntent,
  cancelDirectChargePaymentIntent,
  refundDirectCharge,
  createDirectSecurityDepositIntent,
  captureDirectSecurityDeposit
} from './modules/stripe-connect-v195.js';
import {
  saveDirectMerchantMetadata,
  getDirectMerchantConnectionByUserId,
  getDirectMerchantConnectionByEmail,
  directMerchantReady
} from './modules/stripe-connect-store-v195.js';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

assertProductionConfig();
// Additive SCT audit inbox. No changes to existing reservations or Stripe payments.
installSctPaymentReconciliationInbox(db);

const app = express();
if(frozenCatalog){
 app.use((req,res,next)=>{
  if(frozenCatalogRequestAllowed(req.method,req.path)){
   // Public catalog only, with no authenticated draft photos or session refresh.
   delete req.headers.cookie;
   delete req.headers.authorization;
   return next();
  }
  return res.set({'Cache-Control':'no-store','Retry-After':'60'})
   .status(503).json({error:'CATALOG_TEMPORARILY_READ_ONLY'});
 });
}
// Canonical hostname for the public catalog; preserve path and query.
// Exact match prevents redirects based on arbitrary Host/forwarded headers.
app.use((req,res,next)=>{
  const host=String(req.get('host')||'').toLowerCase().replace(/:\d+$/,'');
  if(host==='www.rentinorbit.com'){
    return res.redirect(308,'https://rentinorbit.com'+req.originalUrl);
  }
  if(privateTestRequested()&&host==='rentall-staging.up.railway.app'&&req.method==='GET'&&req.path!=='/healthz'&&!req.path.startsWith('/api/'))return res.redirect(308,'https://rentinorbit.com'+req.originalUrl);
  next();
});

const publicWebhookCutover=productionWebhookCutover(process.env);
const cutoverReceiptStore=publicWebhookCutover?createCutoverReceiptStore(db,process.env.SESSION_SECRET):null;
const webhookPreflight=liveWebhookPreflight(process.env,{
 record:cutoverReceiptStore?(...args)=>backupWrites.writer(()=>cutoverReceiptStore(...args)):undefined
});
const generalLiveV1Connect=liveV1GeneralConnectConfig(process.env);
const standaloneLiveV1WebhookRequested=Boolean(generalLiveV1Connect?.registrationOnly)||
  Boolean(connectV1PilotSupplierId(process.env))&&
  (process.env.CONNECT_ONBOARDING_ONLY_ENABLED==='true'||process.env.RENTINORBIT_PUBLIC_CONNECT_ENABLED==='true');
if (webhookPreflight&&!standaloneLiveV1WebhookRequested) {
  // Deliveries are signature-checked before private access; this handler never settles transactions.
  app.post('/api/stripe/webhook', express.raw({type:'application/json', limit:'256kb'}), webhookPreflight);
}

const productionRecoveryProbes=[];
if(!frozenCatalog&&process.env.RENTINORBIT_PRODUCTION_RECOVERY_PROBE==='true'){
 const router=express.Router();
 router.use(express.json({limit:'2kb'}));
 for(const role of ['customer','supplier']){
  const probe=installIsolatedRecoveryProbe({app:router,env:process.env,productionRole:role,
   deliver:deliverTransactionalEmail,limit:simpleRateLimit({windowMs:900000,max:10,keyPrefix:'production-recovery-'+role})});
  productionRecoveryProbes.push(probe);
 }
 const paths=new Set(productionRecoveryProbes.flatMap(({prefix})=>[prefix,prefix+'/client.js',prefix+'/consume',prefix+'/status']));
 app.use((req,res,next)=>paths.has(req.path)?router(req,res,next):next());
}
app.use(listingIntakeAccess(process.env,{send:deliverTransactionalEmail,limit:simpleRateLimit({windowMs:600000,max:20,keyPrefix:'listing-invite'})}));

const guardOnboardingPilot=onboardingPilotAccess();
app.use((req,res,next)=>{
  // Stripe is authenticated by its raw-body signature, not the pilot UI's sign-in.
  if(standaloneLiveV1WebhookRequested&&req.method==='POST'&&req.path==='/api/stripe/webhook')return next();
  return guardOnboardingPilot(req,res,next);
});
app.use(backupWrites.http());
backupWrites.guardRoutes(app);

// Validate an address before queueing transactional email. This helper is
// intentionally local and does not contact any email provider.
function isEmail(value){
  return typeof value==='string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function safeOperationalError(error){
  let message=String(error?.message||error||'Operational error');
  for(const name of ['STRIPE_SECRET_KEY','STRIPE_WEBHOOK_SECRET','RESEND_API_KEY','SESSION_SECRET','EMAIL_WORKER_TOKEN']){
    const secret=String(process.env[name]||'');
    if(secret.length>=8)message=message.split(secret).join('[redacted]');
  }
  message=message.replace(/(?:[sr]k_(?:live|test)|whsec_|re_)[A-Za-z0-9_\-]{8,}/g,'[redacted]');
  return {name:String(error?.name||'Error'),code:String(error?.code||'UNKNOWN'),message:message.slice(0,300)};
}

const trustProxyHops=Number(process.env.TRUST_PROXY_HOPS||0);
if(Number.isInteger(trustProxyHops) && trustProxyHops>0){
  app.set('trust proxy',trustProxyHops);
}


// ---- V36 security hardening ----
app.disable('x-powered-by');

// Staging must not be indexed or expose test listings to search crawlers.
// This branch-only guard does not change public production SEO.
app.use((req,res,next)=>{
  if(process.env.RENTINORBIT_STAGING==='true'){
    res.setHeader('X-Robots-Tag','noindex, nofollow, noarchive');
  }else if(process.env.RENTINORBIT_PUBLIC_LISTING_INTAKE==='true'||privateTestRequested()){
    res.setHeader('X-Robots-Tag','noindex, nofollow, noarchive');
  }
  next();
});

app.use((req,res,next)=>{
  const incoming=String(req.get('x-request-id')||'').replace(/[^a-zA-Z0-9._:-]/g,'').slice(0,80);
  req.requestId=incoming || `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2,10)}`;
  res.setHeader('X-Request-Id',req.requestId);
  const started=Date.now();
  res.on('finish',()=>console.log(JSON.stringify({type:'http',requestId:req.requestId,method:req.method,path:req.path,status:res.statusCode,durationMs:Date.now()-started})));
  next();
});

app.use((req,res,next)=>{
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=(self)');
  res.setHeader('X-Frame-Options','SAMEORIGIN');
  if(process.env.NODE_ENV==='production') res.setHeader('Strict-Transport-Security','max-age=31536000; includeSubDomains');
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self' https://js.stripe.com https://connect-js.stripe.com https://unpkg.com",
      "style-src 'self' 'unsafe-inline' https://unpkg.com",
      "img-src 'self' data: blob: https://*.stripe.com https://tile.openstreetmap.org",
      "font-src 'self' data:",
      "connect-src 'self' https://api.stripe.com https://connect-js.stripe.com https://*.stripe.com https://tile.openstreetmap.org",
      "frame-src https://js.stripe.com https://connect-js.stripe.com https://hooks.stripe.com",
      "object-src 'none'",
      "worker-src 'self'",
      "manifest-src 'self'",
      "base-uri 'self'",
      "form-action 'self' https://hooks.stripe.com"+(privateTestRequested()?" https://connect.stripe.com":"")
    ].join('; ')
  );
  next();
});

// Optional navigation-only operator TEST entry; no session or API proxy.
app.use(canonicalOperatorTestEntry(process.env));

const privateTestAccess=installPrivateTestAccess(app,{send:deliverTransactionalEmail});

const rateBuckets=new Map();
let rateSweepCounter=0;
function simpleRateLimit({windowMs=60000,max=60,keyPrefix='global'}={}){
  return (req,res,next)=>{
    const now=Date.now();
    // Evict expired rate-limit buckets periodically without background timers.
    if(++rateSweepCounter%256===0){
      for(const [bucketKey,bucket] of rateBuckets){
        if(bucket.resetAt<=now)rateBuckets.delete(bucketKey);
      }
    }
    const ip=req.ip || req.socket?.remoteAddress || 'unknown';
    const key=`${keyPrefix}:${ip}`;
    let bucket=rateBuckets.get(key);
    if(!bucket || bucket.resetAt<=now){
      bucket={count:0,resetAt:now+windowMs};
      rateBuckets.set(key,bucket);
    }
    bucket.count++;
    if(bucket.count>max){
      res.setHeader('Retry-After',String(Math.max(1,Math.ceil((bucket.resetAt-now)/1000))));
      return res.status(429).json({error:'Too many requests. Try again later.'});
    }
    next();
  };
}

function sameOriginWriteGuard(req,res,next){
  if(!['POST','PUT','PATCH','DELETE'].includes(req.method)) return next();
  if(req.path==='/api/stripe/webhook') return next();

  const origin=req.headers.origin;
  if(!origin) return next(); // native clients / same-origin non-browser tools
  try{
    const expected=(isProductionListingIntake(process.env)&&process.env.RENTINORBIT_PUBLIC_LISTING_INTAKE!=='true')?CLOSED_PRODUCTION_ORIGIN:new URL(appUrl).origin;
    if(new URL(origin).origin!==expected){
      return res.status(403).json({error:'Invalid request origin'});
    }
  }catch{
    return res.status(403).json({error:'Invalid request origin'});
  }
  next();
}

const catalogOnly=process.env.RENTINORBIT_CATALOG_ONLY==='true';
const listingIntakeOnly=process.env.RENTINORBIT_LISTING_INTAKE_ONLY==='true';
const publicListingIntake=process.env.RENTINORBIT_PUBLIC_LISTING_INTAKE==='true';
if(publicListingIntake){
  if(process.env.LISTING_INTAKE_ADMIN_BOOTSTRAP_APPROVED==='true' ||
     process.env.LEGAL_CATALOG_OPERATOR_CONFIRMED!=='true' ||
     !['LEGAL_OPERATOR_NAME','LEGAL_IV_CERTIFICATE','LEGAL_PUBLIC_CORRESPONDENCE_ADDRESS'].every(key=>process.env[key]?.trim())){
    throw Error('PUBLIC_LISTING_INTAKE_OPERATOR_NOT_READY');
  }
  const synthetic = db.prepare(`SELECT listing_id,owner_email FROM rental_listings
    WHERE listing_id=? AND lifecycle_status!='archived'`).get('synthetic-launch-26351624-c409-4ce9-b60b-383e1a9d2e54');
  if(synthetic && !archiveOwnerRentalListing(synthetic.listing_id,synthetic.owner_email)){
    throw Error('PUBLIC_LISTING_INTAKE_SYNTHETIC_ARCHIVE_FAILED');
  }
  if(listPublicRentalListings().some(listing=>String(listing.id).startsWith('synthetic-launch-'))){
    throw Error('PUBLIC_LISTING_INTAKE_SYNTHETIC_LISTING_VISIBLE');
  }
  db.exec(`CREATE TABLE IF NOT EXISTS public_intake_upload_owners (
    photo_url TEXT PRIMARY KEY,
    user_id TEXT NOT NULL
  )`);
}
const initialCommissionSeries=process.env.NODE_ENV==='test'?null:prepareInitialCommissionSeries({db,env:process.env});
if(initialCommissionSeries)console.log(JSON.stringify({type:'initial_commission_series',...initialCommissionSeries}));
if(isProductionListingIntake(process.env)){
 if(process.env.CLOSED_PRIVATE_RECIPIENT_MIRROR_DIGEST){
  try{console.info(JSON.stringify({type:'production_private_recipient_mirror',...await reconcileClosedPrivateRecipient({db,env:process.env})}));}
  catch{console.warn(JSON.stringify({type:'production_private_recipient_mirror',state:'blocked'}));}
 }
 if(process.env.CLOSED_PRIVATE_PILOT_PREFLIGHT_DIGEST){
  try{console.info(JSON.stringify({type:'production_private_pilot_preflight',...await inspectClosedPrivatePilot({db,env:process.env})}));}
  catch{console.warn(JSON.stringify({type:'production_private_pilot_preflight',state:'blocked'}));}
 }
 console.info(JSON.stringify({type:'production_commission_series_readback',...inspectCommissionSeries({db})}));
 try{
  console.info(JSON.stringify({type:'production_closed_launch_inventory',...closedLaunchInventory(db,process.env)}));
 }catch{
  console.warn(JSON.stringify({type:'production_closed_launch_inventory_unavailable'}));
 }
}
const publicConnectPilot=generalLiveV1Connect||publicConnectPilotConfig(process.env);
const publicLiveV1Webhook=Boolean(publicConnectPilot)&&standaloneLiveV1WebhookRequested;
const connectV1PilotOwner=connectV1PilotSupplierId(process.env);
const connectV1Review=connectV1ReviewConfig(process.env);
const connectV1ReviewOwner=resolveConnectV1ReviewSupplier(db,connectV1Review,connectV1PilotOwner);
const connectV1ReviewEnabled=Boolean(connectV1Review);
if(connectV1ReviewEnabled)console.log(JSON.stringify({type:'connect_v1_admin_review_ready',
  targetPinned:Boolean(connectV1ReviewOwner),registrationEnabled:Boolean(connectV1PilotOwner&&connectV1PilotHasReceipt(db,connectV1PilotOwner))}));
if(generalLiveV1Connect)console.info(JSON.stringify({type:'connect_v1_general_self_service_ready',
  registrationOnly:generalLiveV1Connect.registrationOnly,registeredSupplierRequired:true,identityAllowlist:false}));
const guardListingIntake=listingIntakeGuard(listingIntakeOnly);
app.use('/api',function guardPublicConnectPilot(req,res,next){
  if(publicLiveV1Webhook&&req.method==='POST'&&req.path==='/stripe/webhook')return next();
  if(privatePilotReconciliationRoute(process.env,req.method,req.path))return next(); // exact GET; admin role still required
  if(connectV1ReviewEnabled&&connectV1ReviewRoute(req.method,req.path))return next(); // admin role still required on the exact route
  if(generalLiveV1Connect&&liveV1GeneralConnectRoute(req.method,req.path)){
    res.set('Cache-Control','private, no-store');
    const access=liveV1GeneralConnectAccess({config:generalLiveV1Connect,req,user:sessionUser(req),
      origin:new URL(runtimeConfig.appUrl).origin,riskAccepted:supplierAccountRiskAccepted});
    if(access.code)return res.status(access.status).json({code:access.code});
    if(access.status!==200)return res.sendStatus(access.status);
    return next();
  }
  const v1BankSelfService=Boolean(connectV1PilotOwner)&&req.method==='POST'&&req.path==='/stripe/connect/login-link';
  if(publicConnectPilot&&(publicConnectPilotRoute(req.method,req.path)||v1BankSelfService)){
    res.set('Cache-Control','private, no-store');
    const user=sessionUser(req);
    if(!user)return res.sendStatus(401);
    if(!publicConnectPilotAllows(publicConnectPilot,user)||(v1BankSelfService&&user.userId!==connectV1PilotOwner))return res.sendStatus(403);
    if(req.method==='POST'&&user.userId===connectV1PilotOwner&&!connectV1PilotHasReceipt(db,connectV1PilotOwner))
      return res.status(409).json({code:'SCT_ONBOARDING_RECONCILIATION_REQUIRED'});
    return next();
  }
  return guardListingIntake(req,res,next);
});
const catalogNotice='Skelbimų katalogas. Rezervacijos ir mokėjimai dar neaktyvūs.';

if(catalogOnly){
  // Apply before JSON parsing, authentication, callbacks and all API handlers.
  const publicReads=new Set(['/config','/health','/readiness','/ops/status',
    '/integrations/capabilities','/launch-readiness','/listings']);
  app.use('/api',(req,res,next)=>{
    const path=req.path.toLowerCase().replace(/\/$/,'');
    const publicListingDetail=/^\/listings\/[^/]+\/(?:trader-disclosure|reputation)$/.test(path);
    if((req.method==='GET'||req.method==='HEAD') &&
       (publicReads.has(path)||publicListingDetail))return next();
    res.set('Cache-Control','no-store');
    return res.status(403).json({code:'CATALOG_ONLY',error:catalogNotice});
  });
}

app.use('/api',sameOriginWriteGuard);

app.use('/api',(req,res,next)=>{
  if(req.path.startsWith('/auth/') || req.path.startsWith('/customer/') || req.path.startsWith('/supplier/') || req.path.startsWith('/admin/') || req.path.startsWith('/payments/') || req.path.startsWith('/stripe/') || req.path.startsWith('/rentals/') || req.path.startsWith('/bookings/') || req.path.startsWith('/messages/') || req.path.startsWith('/agreements/')){
    res.setHeader('Cache-Control','no-store, private');
    res.setHeader('Pragma','no-cache');
  }
  next();
});


const port = runtimeConfig.port;
const appUrl = runtimeConfig.appUrl;
// One trusted configured origin for all outbox links; never derive email URLs from a request Host.
const PUBLIC_BASE_URL = new URL(process.env.PUBLIC_BASE_URL||appUrl).origin;
function onboardingOnlyRequested(){return process.env.CONNECT_ONBOARDING_ONLY_ENABLED==='true';}
const stripeKey = process.env.STRIPE_SECRET_KEY || '';
const stripe = !listingIntakeOnly && !onboardingOnlyRequested() && !catalogOnly && stripeKey ? new Stripe(stripeKey,{apiVersion:'2026-08-26.dahlia',appInfo:{name:'RentInOrbit',version:runtimeConfig.appVersion}}) : null;
const commercialSandbox=process.env.RENTINORBIT_COMMERCIAL_SANDBOX==='true';
if(commercialSandbox&&(listingIntakeOnly||catalogOnly||onboardingOnlyRequested()))throw Error('COMMERCIAL_SANDBOX_MODE_CONFLICT');
const commercialNotifications=commercialSandbox||process.env.COMMERCIAL_SCT_RUNTIME_ENABLED==='true'
 ? commercialSctNotifications({db,enqueue:enqueueTransactionalEmail}):{};
const commercialRuntime=commercialSandbox
 ? await createCommercialSandboxRuntime({db,stripe:createIsolatedStripeTestClient(stripeKey),env:process.env,...commercialNotifications})
 : !listingIntakeOnly&&process.env.COMMERCIAL_SCT_RUNTIME_ENABLED==='true'
 ? await createCommercialSctRuntime({db,stripe:createCommercialStripeClient(stripeKey),env:process.env,...commercialNotifications}):null;
const sctRuntime=commercialRuntime||(!listingIntakeOnly&&!onboardingOnlyRequested()&&process.env.RENTINORBIT_SCT_TEST_RUNTIME==='true'
 ? (process.env.PRIVATE_TEST_STORAGE_MODE==='persistent'?createPersistentSctTestRuntime:createSctTestRuntime)({db,stripe:createIsolatedStripeTestClient(stripeKey),env:process.env}):null);
const testCardWallet=commercialSandbox&&process.env.RENTINORBIT_CARD_WALLET_TEST_ENABLED==='true'
 ? createTestCardWallet({db,env:process.env,commercialSandbox,runtimeMode:commercialRuntime?.mode,
    stripe:createIsolatedStripeTestClient(stripeKey)}) : null;
const onboardingOnlyEnabled=process.env.CONNECT_ONBOARDING_ONLY_ENABLED==='true';
if(onboardingOnlyEnabled&&(commercialRuntime||privateTestRequested()))throw Error('CONNECT_ONBOARDING_ONLY_REQUIRES_SEPARATE_STORE');
let sctOnboardingPromise=null,connectV1ReviewPromise=null;
function getConnectV1ReviewService(){
 if(!connectV1ReviewEnabled||!connectV1ReviewOwner)throw Error('SCT_CONNECT_V1_REVIEW_TARGET_UNVERIFIED');
 if(!connectV1ReviewPromise)connectV1ReviewPromise=createOnboardingOnly({
  db,publicCatalog:true,reviewSupplierId:connectV1ReviewOwner,
  stripe:createCommercialStripeClient(process.env.CONNECT_ONBOARDING_SECRET_KEY),
  env:{...process.env,CONNECT_ONBOARDING_ONLY_ENABLED:'true',CONNECT_ACCOUNTS_V1_LIVE_ENABLED:'false',CONNECT_ACCOUNTS_V1_GENERAL_ENABLED:'false',STRIPE_MODE:'live',
    STRIPE_SECRET_KEY:process.env.CONNECT_ONBOARDING_SECRET_KEY,COMMERCIAL_STRIPE_PLATFORM_ACCOUNT_ID:connectV1Review.platformAccount}
 }).then(({v2ReconciliationStatus,reconcileV2ForLiveV1})=>({v2ReconciliationStatus,reconcileV2ForLiveV1})).catch(err=>{connectV1ReviewPromise=null;throw err;});
 return connectV1ReviewPromise;
}
function readPublicRentalPathForStripe(owner){
 // Only the canonical public catalog can supply a supplier-facing product URL.
 if(PUBLIC_BASE_URL!=='https://rentinorbit.com'||privateTestRequested()||listingIntakeOnly&&!publicListingIntake)return null;
 const owned=getLatestOwnerPublicListing(owner.email);
 if(!owned)return null;
 const path=publicListingPath(safePublicListing(owned.listing));
 return catalogCanonicalPathIsSafe(path)?{path,ownerEmail:owned.ownerEmail}:null;
}
function getSctOnboarding(){
 if(onboardingOnlyEnabled||publicConnectPilot&&(!generalLiveV1Connect||generalLiveV1Connect.registrationOnly)){
  if(!sctOnboardingPromise)sctOnboardingPromise=createOnboardingOnly({db,publicCatalog:Boolean(publicConnectPilot),readPublicRentalPath:readPublicRentalPathForStripe,reviewSupplierId:connectV1ReviewOwner,stripe:createCommercialStripeClient(process.env.CONNECT_ONBOARDING_SECRET_KEY),env:{...process.env,CONNECT_ONBOARDING_ONLY_ENABLED:'true',CONNECT_BANK_READBACK_ENABLED:publicConnectPilot?'true':process.env.CONNECT_BANK_READBACK_ENABLED,STRIPE_MODE:'live',STRIPE_SECRET_KEY:process.env.CONNECT_ONBOARDING_SECRET_KEY,COMMERCIAL_STRIPE_PLATFORM_ACCOUNT_ID:process.env.CONNECT_PLATFORM_ACCOUNT_ID}}).catch(e=>{sctOnboardingPromise=null;throw e;});
  return sctOnboardingPromise;
 }
 if(!sctRuntime)throw new Error('SCT_RUNTIME_REQUIRED');
const live=commercialRuntime?.mode==='live';
 const onboardingKey=live?process.env.CONNECT_ONBOARDING_SECRET_KEY:stripeKey;
 if(live&&(!onboardingKey||onboardingKey===stripeKey))throw Error('COMMERCIAL_SEPARATE_ONBOARDING_KEY_REQUIRED');
 if(!sctOnboardingPromise)sctOnboardingPromise=createSctSupplierOnboarding({db,runtime:sctRuntime,readPublicRentalPath:readPublicRentalPathForStripe,
  env:live?{...process.env,STRIPE_SECRET_KEY:onboardingKey}:process.env,
  stripe:live?createCommercialStripeClient(onboardingKey):createIsolatedStripeTestClient(onboardingKey)}).catch(err=>{sctOnboardingPromise=null;throw err;});
 return sctOnboardingPromise;
}
app.use('/api',onboardingOnlyWriteGuard(onboardingOnlyEnabled,{allowV1Review:connectV1ReviewEnabled}));
installPrivateTestRecipientOnboarding(app,{getStripe:()=>createIsolatedStripeTestClient(stripeKey)});
const stripeMode = stripeModeFor(stripeKey);
const demoPaymentsEnabled=!listingIntakeOnly && !catalogOnly && String(process.env.RENTINORBIT_DEMO_PAYMENTS ?? (process.env.RENTINORBIT_STAGING==='true'?'true':'false')).trim()==='true' && process.env.RENTINORBIT_STAGING==='true';
const paymentProvider=demoPaymentsEnabled?'demo':(stripe?'stripe':'none');
// Authorization/capture experiment is isolated to staging and a Stripe TEST secret.
// Product rule: supplier confirms the request BEFORE any payment/authorization.
// Keep the legacy preauth branch inert during migration; no environment flag can enable it.
const rentalPreauthEnabled=false;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);



if (listingIntakeOnly && process.env.LISTING_INTAKE_ADMIN_BOOTSTRAP_APPROVED === 'true') {
  const result = bootstrapListingIntakeAdmin({db,createAppUser,env:process.env});
  console.log(JSON.stringify({type:'listing_intake_admin_bootstrap', ...result, migrationVersion:checkDatabase().migrationVersion}));
}
if(!listingIntakeOnly&&!privateTestRequested()&&!commercialRuntime&&!onboardingOnlyEnabled)seedDefaultUsers();

function parseCookies(req){
  const out={};
  const raw=req.headers.cookie||'';
  for(const pair of raw.split(';')){
    const idx=pair.indexOf('=');
    if(idx<0) continue;
    const key=pair.slice(0,idx).trim();
    const val=pair.slice(idx+1).trim();
    if(key) out[key]=decodeURIComponent(val);
  }
  return out;
}

const legacySessionCookie=['rent','all_','session'].join('');
function sessionUser(req){
  const cookies=parseCookies(req);
  const user=getAppUserBySessionToken(cookies.rentinorbit_session||cookies[legacySessionCookie]);
  return listingIntakeSessionAllowed(req,user)?user:null;
}

function requireAuth(req,res,next){
  const user=sessionUser(req);
  if(!user) return res.status(401).json({error:'Authentication required'});
  req.appUser=user;
  next();
}

function requireRole(...roles){
  return (req,res,next)=>{
    const user=sessionUser(req);
    if(!user) return res.status(401).json({error:'Authentication required'});
    if(!roles.includes(user.role)) return res.status(403).json({error:'Forbidden'});
    req.appUser=user;
    next();
  };
}


function canSupplierManageBooking(user, bookingId){
  if(!user) return false;
  if(user.role==='admin') return true;
  if(user.role!=='supplier') return false;
  const booking=getRentalBookingById(bookingId);
  if(!booking) return false;
  const listing=getRentalListing(booking.listingId);
  return !!listing && String(listing.ownerEmail||'').toLowerCase()===String(user.email||'').toLowerCase();
}


function updateDemoPayoutAfterReturn(booking,{completed=false}={}){
  if(booking?.paymentProvider!=='demo')return;
  const hasOpenDispute=!!db.prepare(
    "SELECT 1 FROM rental_disputes WHERE booking_id=? AND status='open' LIMIT 1"
  ).get(booking.bookingId);
  const status=demoPayoutStatus(booking,{hasOpenDispute,completed});
  setBookingPayoutDetails(booking.bookingId,{
    status,amount:Number(booking.supplierAmount||0),
    reference:`demo_po_${booking.bookingId}`
  });
}

async function handleStripeCancellationForBooking(booking, refundAmount){
  const sctGuard=assessLegacyDirectChargeOperation(db,booking?.bookingId);
  if(sctGuard.blocked){const e=new Error('SCT cancellation requires separate financial reconciliation');e.code=sctGuard.blocked;throw e;}
  if(booking?.paymentProvider==='demo' || String(booking?.stripePaymentIntentId||'').startsWith('demo_pi_')){
    const safeRefund=Math.min(Math.max(0,Number(refundAmount||0)),Math.max(0,Number(booking.orderValue||0)));
    if(safeRefund>0 && ['paid','partially_refunded'].includes(String(booking.paymentStatus||''))){
      setStripeRefundDetails(booking.bookingId,{refundId:`demo_re_${crypto.randomUUID()}`,refundStatus:'succeeded',refundAmount:safeRefund});
    }
    if(booking.securityDepositStatus==='authorized'){
      setRentalSecurityDepositProviderState(booking.bookingId,{paymentIntentId:booking.securityDepositPaymentIntentId||`demo_dep_${crypto.randomUUID()}`,providerStatus:'canceled',depositStatus:'released'});
      try{resolveRentalSecurityDeposit(booking.bookingId,{status:'released',resolution:'Demo deposit authorization released after cancellation.'})}catch{}
    }
    setBookingPayoutDetails(booking.bookingId,{status:'cancelled',amount:0,reference:`demo_po_${booking.bookingId}`});
    return {id:`demo_re_${booking.bookingId}`,status:'succeeded',amount:Math.round(safeRefund*100)};
  }
  // An unpaid booking without provider objects has nothing to cancel or refund.
  // Do not require Stripe Connect merely to release its inventory.
  const hasStripePayment=!!booking?.stripePaymentIntentId;
  const hasStripeDeposit=!!booking?.securityDepositPaymentIntentId;
  // A charged booking without its Stripe PaymentIntent cannot be safely
  // reconciled or refunded. In particular, an unrelated deposit intent is
  // not proof of collection of the rental payment.
  const markedCollected=new Set(['paid','partially_refunded','refunded'])
    .has(String(booking?.paymentStatus||'').toLowerCase()) || !!booking?.stripeRefundId;
  if(markedCollected && !hasStripePayment){
    const error=new Error('Paid booking has no Stripe rental PaymentIntent; manual reconciliation required');
    error.code='PAYMENT_INTENT_MISSING';
    throw error;
  }
  if(!hasStripePayment && !hasStripeDeposit) return null;
  // Never mark a charged/authorized booking cancelled when Stripe is unavailable:
  // we must first verify or cancel its provider objects to prevent lost refunds.
  if(!stripe) throw new Error('Stripe is unavailable; payment/deposit cancellation cannot be verified');
  const listing=getRentalListing(booking?.listingId);
  const connection=getDirectMerchantConnectionByEmail(db,listing?.ownerEmail);
  if(!connection?.stripeAccountId) throw new Error('Supplier Stripe account not found for booking');
  if(String(connection.connectApi||'')!=='v2_merchant_direct') throw new Error('Supplier Stripe account is not configured for Direct Charges');

  let refund=null;
  if(booking?.stripePaymentIntentId){
    const intent=await retrieveDirectChargePaymentIntent(stripe,{accountId:connection.stripeAccountId,paymentIntentId:booking.stripePaymentIntentId});
    // A stored PaymentIntent ID is not sufficient proof of booking ownership.
    // Fail closed before refund/cancellation unless the provider object matches.
    if(String(intent.id||'')!==String(booking.stripePaymentIntentId) ||
       String(intent.metadata?.bookingId||'')!==String(booking.bookingId) ||
       String(intent.metadata?.purpose||'')!=='rental_payment' ||
       Number(intent.amount)!==Math.round(Number(booking.orderValue||0)*100) ||
       String(intent.currency||'').toLowerCase()!=='eur'){
      throw new Error('Stripe payment intent does not match this booking; cancellation requires review');
    }
    assertPaymentCancellationConsistency(booking,intent);
    if(intent.status==='processing'){
      const error=new Error('Stripe payment is processing; cancellation must wait for settlement');
      error.code='PAYMENT_STILL_PROCESSING';
      throw error;
    }
    if(intent.status==='succeeded'){
      // A local refund ID and amount cannot prove total settled refunds.
      // Query all provider refunds for this direct charge before accepting
      // an existing refund as covering the policy amount.
      if(booking.stripeRefundId){
        assertExistingRefundCoversCancellation(booking,refundAmount);
        const refunds=await stripe.refunds.list(
          {payment_intent:intent.id,limit:100},
          {stripeAccount:connection.stripeAccountId}
        );
        assertProviderRefundCoversCancellation(booking,refundAmount,refunds);
      }else if(Number(booking.refundAmount||0)>0){
        const error=new Error('Untracked earlier refund requires manual Stripe reconciliation');
        error.code='REFUND_RECONCILIATION_REQUIRED';
        throw error;
      }
      if(!booking.stripeRefundId){
        const alreadyRefunded=Math.max(0,Number(booking.refundAmount||0));
        const orderValue=Math.max(0,Number(booking.orderValue||0));
        const remaining=Math.max(0,orderValue-alreadyRefunded);
        const requested=Math.max(0,Number(refundAmount||0));
        const cents=Math.round(Math.min(requested,remaining)*100);
        if(cents>0){
          refund=await refundDirectCharge(stripe,{accountId:connection.stripeAccountId,paymentIntentId:intent.id,amountCents:cents,bookingId:booking.bookingId,idempotencyKey:`booking:${booking.bookingId}:cancellation-refund:${cents}`});
          // Stripe can return a failed, canceled or unexpected refund result.
          // Do not report a booking as cancelled/refunded without provider proof.
          if(!String(refund?.id||'').startsWith('re_') ||
             String(refund.payment_intent||'')!==String(intent.id) ||
             Number(refund.amount)!==cents ||
             !new Set(['pending','succeeded']).has(String(refund.status||''))){
            const error=new Error('Stripe refund is not confirmed; cancellation requires reconciliation');
            error.code='REFUND_RECONCILIATION_REQUIRED';
            throw error;
          }
          setStripeRefundDetails(booking.bookingId,{refundId:refund.id,refundStatus:refund.status,refundAmount:cents/100});
        }
      }
    }else if(new Set(['requires_payment_method','requires_confirmation','requires_action','requires_capture']).has(intent.status)){
      const cancelledPayment=await cancelDirectChargePaymentIntent(stripe,{accountId:connection.stripeAccountId,paymentIntentId:intent.id,idempotencyKey:`booking:${booking.bookingId}:cancel-payment`});
      assertCancelledPaymentIntent(cancelledPayment,intent.id);
    }else if(intent.status!=='canceled'){
      throw new Error('Unexpected Stripe payment status; cancellation requires review');
    }
  }

  if(booking?.securityDepositPaymentIntentId && !['released','captured'].includes(String(booking.securityDepositStatus||''))){
    const deposit=await retrieveDirectChargePaymentIntent(stripe,{accountId:connection.stripeAccountId,paymentIntentId:booking.securityDepositPaymentIntentId});
    // Verify the provider hold belongs to this specific booking before releasing
    // inventory or changing any deposit accounting.
    if(String(deposit.id||'')!==String(booking.securityDepositPaymentIntentId) ||
       String(deposit.metadata?.bookingId||'')!==String(booking.bookingId) ||
       String(deposit.metadata?.purpose||'')!=='security_deposit' ||
       Number(deposit.amount)!==Math.round(Number(booking.securityDepositAmount||0)*100) ||
       String(deposit.currency||'').toLowerCase()!=='eur'){
      throw new Error('Stripe deposit does not match this booking; cancellation requires review');
    }
    if(new Set(['requires_capture','requires_payment_method','requires_confirmation','requires_action']).has(deposit.status)){
      const cancelledDeposit=await cancelDirectChargePaymentIntent(stripe,{accountId:connection.stripeAccountId,paymentIntentId:deposit.id,idempotencyKey:`booking:${booking.bookingId}:cancel-deposit`});
      assertCancelledPaymentIntent(cancelledDeposit,deposit.id,{deposit:true});
    }else if(deposit.status!=='canceled'){
      // In particular, do not erase a processing or captured security deposit.
      throw new Error('Stripe deposit is not safely cancellable; manual review required');
    }
    setRentalSecurityDepositProviderState(booking.bookingId,{paymentIntentId:deposit.id,providerStatus:'canceled',depositStatus:'released'});
    try{resolveRentalSecurityDeposit(booking.bookingId,{status:'released',resolution:'Security deposit authorization released after cancellation.'})}catch{}
  }
  return refund;
}

const cancelBookingSingleFlight=createBookingCancellationSingleFlight();
async function cancelBookingWithPaymentHandling(bookingId,reason,{forceFullRefund=false}={}){
  return cancelBookingSingleFlight(bookingId,async()=>{
  const booking=getRentalBookingById(bookingId);
  if(!booking) return null;
  if(!['pending','confirmed'].includes(String(booking.status||'')))throw Object.assign(new Error('Cancellation unavailable after handover or completion. Open a dispute instead.'),{code:'INVALID_TRANSITION'});
  if(sctRuntime?.owned(bookingId)){
    // Customer cancellations must respect the saved rental start in SCT too.
    const startInstant=new Date(booking.rentalStartAt||String(booking.startDate||'')+'T00:00:00Z');
    if(!forceFullRefund&&(!Number.isFinite(startInstant.getTime())||Date.now()>=startInstant.getTime())){
      throw Object.assign(new Error('Rental start date has passed or is invalid; automatic cancellation is unavailable. Open a dispute instead.'),{code:'INVALID_TRANSITION'});
    }
    if(['unpaid','requires_payment_method'].includes(booking.paymentStatus)){
      await sctRuntime.cancelUnpaid(bookingId);
      return {booking:getRentalBookingById(bookingId),refundAmount:0};
    }
    const cents=Math.round((forceFullRefund?Number(booking.orderValue):calculateRefundAmount(booking,booking.cancellationPolicySnapshot,new Date()))*100);
    await sctRuntime.refund(bookingId,cents);
    return {booking:getRentalBookingById(bookingId),refundAmount:cents/100};
  }
  const sctGuard=assessLegacyDirectChargeOperation(db,bookingId);
  if(sctGuard.blocked){const e=new Error('SCT cancellation requires separate financial flow');e.code=sctGuard.blocked;throw e;}
  if(hasStripeRentalDisputeHold(db,bookingId)){
    const error=new Error('Stripe dispute requires manual financial reconciliation');
    error.code='STRIPE_DISPUTE_RECONCILIATION_REQUIRED';
    throw error;
  }
  // Check before calling Stripe: a terminal or handed-over rental must
  // never trigger an automatic cancellation/refund, even through other routes.
  if(!['pending','confirmed'].includes(String(booking.status||''))){
    const err=new Error('Cancellation unavailable after handover or completion. Open a dispute instead.');
    err.code='INVALID_TRANSITION';
    throw err;
  }
  const startDate=String(booking.startDate||'');
  const startInstant=new Date(booking.rentalStartAt || startDate+'T00:00:00Z');
  // Keep the renter's legacy time cutoff; supplier-initiated full refunds
  // remain available before handover, even after the scheduled start.
  if(!forceFullRefund && !Number.isNaN(startInstant.getTime()) && Date.now()>=startInstant.getTime()){
    const err=new Error('Rental start date has passed; automatic cancellation is unavailable. Open a dispute instead.');
    err.code='INVALID_TRANSITION';
    throw err;
  }
  // A captured deposit is real money, not a releasable authorization.
  // Require manual reconciliation before any automatic rental refund.
  if(String(booking.securityDepositStatus||'').toLowerCase()==='captured'){
    const error=new Error('Captured security deposit requires manual review before cancellation');
    error.code='DEPOSIT_RECONCILIATION_REQUIRED';
    throw error;
  }
  const listing=getRentalListing(booking.listingId);
  let collectedPayment=new Set(['paid','partially_refunded','refunded'])
    .has(String(booking.paymentStatus||'unpaid').toLowerCase());
  // A succeeded Stripe Direct Charge may reach us before its webhook updates
  // the booking. Never silently treat that charged booking as unpaid when
  // calculating the customer's cancellation refund.
  if(!collectedPayment && booking.stripePaymentIntentId &&
     booking.paymentProvider!=='demo' && !String(booking.stripePaymentIntentId).startsWith('demo_pi_')){
    if(!stripe) throw new Error('Cannot verify Stripe payment before cancellation');
    const connection=getDirectMerchantConnectionByEmail(db,listing?.ownerEmail);
    if(!connection?.stripeAccountId || String(connection.connectApi||'')!=='v2_merchant_direct'){
      throw new Error('Supplier Stripe connection unavailable for cancellation payment verification');
    }
    const stripeIntent=await retrieveDirectChargePaymentIntent(stripe,{
      accountId:connection.stripeAccountId,paymentIntentId:booking.stripePaymentIntentId
    });
    if(stripeIntent.status==='processing'){
      const error=new Error('Payment is still processing; try cancellation again after Stripe settles the charge');
      error.code='PAYMENT_STILL_PROCESSING';
      throw error;
    }
    if(stripeIntent.status==='succeeded'){
      if(String(stripeIntent.metadata?.bookingId||'')!==String(booking.bookingId) ||
         Number(stripeIntent.amount)!==Math.round(Number(booking.orderValue||0)*100) ||
         String(stripeIntent.currency||'').toLowerCase()!=='eur'){
        throw new Error('Stripe charge does not match this booking; cancellation requires review');
      }
      collectedPayment=true;
    }
  }
  const refundAmount=collectedPayment
    ? (forceFullRefund
      ? Number(booking.orderValue||0)
      : calculateRefundAmount(booking,booking.cancellationPolicySnapshot||listing?.cancellationPolicy||'moderate'))
    : 0;

  await handleStripeCancellationForBooking(booking,refundAmount);

  const result=cancelRentalBookingWithRefund(bookingId,reason,new Date(),{
    forceFullRefund,
    refundAmountOverride:refundAmount
  });
  return {...result,refundAmount};
  });
}

function bookingAccessAllowed(req, bookingId){
  const user=sessionUser(req);
  if(canSupplierManageBooking(user,bookingId)) return true;
  const booking=getRentalBookingById(bookingId);
  if(
    booking &&
    user?.email &&
    String(booking.customerEmail||'').toLowerCase()===String(user.email).toLowerCase()
  ) return true;
  // Guest booking links must not override an authenticated account identity.
  // Signed-in users can access a booking only through actual ownership.
  if(user) return false;
  const token=req.body?.accessToken || req.query?.accessToken || '';
  return !!verifyBookingPaymentToken(bookingId,token);
}

function setSessionCookie(res,token,maxAgeSeconds=14*86400){
  const secure = String(appUrl).startsWith('https://') ? '; Secure' : '';
  res.setHeader('Set-Cookie',
    `rentinorbit_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure}`
  );
}

function requireStripe(req, res, next) {
  if (!stripe) {
    return res.status(503).json({
      error: 'Stripe is not configured. Add STRIPE_SECRET_KEY to .env.'
    });
  }
  next();
}

function statusFromLegacyAccountDuringV2Migration(account) {
  const requirements=account?.requirements||{};
  const currentlyDue=Array.isArray(requirements.currently_due)?requirements.currently_due:[];
  const eventuallyDue=Array.isArray(requirements.eventually_due)?requirements.eventually_due:[];
  return {
    accountId:account?.id||null,
    state:'migration_required',
    connectApi:'legacy_read_only',
    transferCapabilityStatus:'unknown_until_v2_retrieval',
    currentlyDue,
    eventuallyDue,
    disabledReason:requirements.disabled_reason||null
  };
}



function requireSupplierDirectChargeCapability(connection,res){
  if(!connection?.stripeAccountId){
    res.status(409).json({error:'Supplier has not connected Stripe yet.',code:'SUPPLIER_STRIPE_NOT_CONNECTED'});
    return false;
  }
  if(!directMerchantReady(connection)){
    res.status(409).json({error:'Supplier Stripe account is not ready to accept direct card payments yet.',code:'SUPPLIER_DIRECT_CHARGES_INACTIVE'});
    return false;
  }
  return true;
}

const standaloneLiveV1Webhook=standaloneLiveV1WebhookRequested&&(onboardingOnlyEnabled||publicLiveV1Webhook);
const liveV1Webhook=Boolean(connectV1PilotOwner||generalLiveV1Connect)&&(standaloneLiveV1Webhook||commercialRuntime?.mode==='live');
const webhookStripe=onboardingOnlyEnabled||publicLiveV1Webhook?createCommercialStripeClient(process.env.CONNECT_ONBOARDING_SECRET_KEY):stripe;
const webhookMode=onboardingOnlyEnabled||publicLiveV1Webhook?'live':stripeMode;
const verifyConnectV1Event=liveV1Webhook?createLiveV1ConnectWebhookHandler({db,
 stripe:standaloneLiveV1Webhook?webhookStripe:createCommercialStripeClient(process.env.CONNECT_ONBOARDING_SECRET_KEY),
 platformAccount:standaloneLiveV1Webhook?process.env.CONNECT_PLATFORM_ACCOUNT_ID:process.env.COMMERCIAL_STRIPE_PLATFORM_ACCOUNT_ID}):null;
const v1ConnectSecret=liveV1Webhook?(generalLiveV1Connect?.connectSecret||process.env.STRIPE_CONNECT_WEBHOOK_SECRET||
 (publicLiveV1Webhook&&webhookPreflight?process.env.STRIPE_LIVE_PREFLIGHT_CONNECT_SECRET:null)):null;
const connectPayoutReconciler=(onboardingOnlyEnabled||sctRuntime)&&webhookStripe?createConnectPayoutReconciler({db,stripe:webhookStripe,livemode:webhookMode==='live'}):null;
// Stripe webhook must receive RAW body.
function expectedStripeAccountForBooking(booking){
  const listing=booking?getRentalListing(booking.listingId):null;
  const connection=getDirectMerchantConnectionByEmail(db,listing?.ownerEmail);
  return connection?.stripeAccountId||null;
}

function validateDirectEventAccount(eventAccount,booking){
  const expected=expectedStripeAccountForBooking(booking);
  if(!expected) return {ok:false,reason:'supplier_stripe_account_not_found'};
  if(!eventAccount) return {ok:false,reason:'connected_account_missing'};
  if(String(eventAccount)!==String(expected)) return {ok:false,reason:'connected_account_mismatch'};
  return {ok:true};
}

function validateRentalPaymentIntentBinding(pi,booking,eventAccount=null){
  if(!pi||!booking) return {ok:false,reason:'missing_payment_or_booking'};
  const accountBinding=validateDirectEventAccount(eventAccount,booking);
  if(!accountBinding.ok) return accountBinding;
  if(String(pi.id||'')!==String(booking.stripePaymentIntentId||'')) return {ok:false,reason:'payment_intent_id_mismatch'};
  if(String(pi.metadata?.bookingId||'')!==String(booking.bookingId||'')) return {ok:false,reason:'booking_metadata_mismatch'};
  if(String(pi.metadata?.purpose||'')!=='rental_payment') return {ok:false,reason:'payment_purpose_mismatch'};
  const expectedAmount=Math.round(Math.max(0,Number(booking.orderValue||0))*100);
  if(Number(pi.amount)!==expectedAmount) return {ok:false,reason:'payment_amount_mismatch'};
  if(String(pi.currency||'').toLowerCase()!=='eur') return {ok:false,reason:'payment_currency_mismatch'};
  return {ok:true};
}

function validateSecurityDepositIntentBinding(pi,booking,eventAccount=null){
  if(!pi||!booking) return {ok:false,reason:'missing_payment_or_booking'};
  const accountBinding=validateDirectEventAccount(eventAccount,booking);
  if(!accountBinding.ok) return accountBinding;
  if(String(pi.id||'')!==String(booking.securityDepositPaymentIntentId||'')) return {ok:false,reason:'deposit_intent_id_mismatch'};
  if(String(pi.metadata?.bookingId||'')!==String(booking.bookingId||'')) return {ok:false,reason:'deposit_booking_metadata_mismatch'};
  if(String(pi.metadata?.purpose||'')!=='security_deposit') return {ok:false,reason:'deposit_purpose_mismatch'};
  const expectedAmount=Math.round(Math.max(0,Number(booking.securityDepositAmount||0))*100);
  if(Number(pi.amount)!==expectedAmount) return {ok:false,reason:'deposit_amount_mismatch'};
  if(String(pi.currency||'').toLowerCase()!=='eur') return {ok:false,reason:'deposit_currency_mismatch'};
  return {ok:true};
}


app.post('/api/stripe/webhook',
  express.raw({ type: 'application/json' }),
  async (req, res) => {
    if (!webhookStripe) {
      return res.status(503).send('Stripe not configured');
    }

    const sig = req.headers['stripe-signature'];
    // Keep platform-only preflight observational during registration-only rollout.
    const preflightPlatformSecret=process.env.STRIPE_LIVE_PREFLIGHT_PLATFORM_SECRET;
    if(generalLiveV1Connect?.registrationOnly&&webhookPreflight&&preflightPlatformSecret?.startsWith('whsec_')&&
       preflightPlatformSecret!==v1ConnectSecret){
      let platformProbe;
      try{platformProbe=webhookStripe.webhooks.constructEvent(req.body,sig,preflightPlatformSecret);}catch{}
      if(platformProbe&&!platformProbe.account)return webhookPreflight(req,res);
    }
    let event,verifiedConnectSource=false;

    try {
      // Platform events and Connect direct-charge events may arrive through
      // separate Stripe endpoints with distinct signing secrets.
      // Never accept unsigned JSON in any environment.
      const connectSigningSecret=liveV1Webhook?v1ConnectSecret:process.env.STRIPE_CONNECT_WEBHOOK_SECRET;
      if(liveV1Webhook&&(!connectSigningSecret?.startsWith('whsec_')||
          [process.env.STRIPE_WEBHOOK_SECRET,process.env.STRIPE_LIVE_PREFLIGHT_PLATFORM_SECRET].includes(connectSigningSecret))){
        return res.status(503).send('A distinct Connect webhook secret is required');
      }
      const signingSecrets=[
        process.env.STRIPE_WEBHOOK_SECRET,
        connectSigningSecret
      ].filter(Boolean);
      if (!signingSecrets.length) {
        return res.status(503).send('Stripe webhook secret is not configured');
      }
      let signatureError=null;
      for(const signingSecret of new Set(signingSecrets)){
        try{
          event=webhookStripe.webhooks.constructEvent(req.body,sig,signingSecret);
          verifiedConnectSource=signingSecret===connectSigningSecret;
          break;
        }catch(error){signatureError=error;}
      }
      if(!event) throw signatureError||new Error('Invalid Stripe webhook signature');
    } catch (err) {
      // Signature / parse failures do not have a trustworthy Stripe event_id.
      const syntheticId = `evt_invalid_${Date.now()}_${Math.random().toString(36).slice(2,8)}`;
      const result = beginWebhookEvent({
        eventId: syntheticId,
        type: 'webhook.parse_error',
        account: null,
        source: 'stripe',
        payload: null
      });
      if (!result.duplicate) {
        markWebhookFailed(syntheticId, err.message);
      }
      return res.status(400).send(`Webhook Error: ${err.message}`);
    }

    if((onboardingOnlyEnabled||publicLiveV1Webhook)&&!event.account)return res.status(403).send('Onboarding-only: financial events disabled');
    if(!!event.account!==verifiedConnectSource)return res.status(400).send('Stripe webhook signing source mismatch');
    if(event.type?.startsWith('v2.')||!event.data?.object)return res.status(400).send('Snapshot event required');
    if(privateTestRequested()&&event.livemode!==false)return res.status(400).send('TEST events required');
    const eventMode = event.livemode === true ? 'live' : event.livemode === false ? 'test' : null;
    if (eventMode !== webhookMode) {
      return res.status(400).send('Stripe webhook mode does not match the configured Stripe key');
    }
    if(liveV1Webhook&&event.account&&(!/^evt_[A-Za-z0-9]+$/.test(event.id||'')||
       !/^acct_[A-Za-z0-9]+$/.test(event.account)||typeof event.type!=='string'))return res.sendStatus(400);

    // Idempotency gate:
    // INSERT succeeds only once because event_id has a UNIQUE constraint.
    const started = beginWebhookEvent({
      eventId: event.id,
      type: event.type,
      account: event.account || event.data?.object?.account || null,
      source: 'stripe',
      // Preserve event identity for audit and retries, not the full Stripe object
      // (which can contain customer and payment-related personal information).
      payload:{
        id:event.id,type:event.type,account:event.account||null,
        livemode:event.livemode===true,created:event.created||null,
        objectId:event.data?.object?.id||null
      }
    });

    if (started.duplicate) {
      if(liveV1Webhook&&event.account){
        const prior=db.prepare('SELECT event_type,stripe_account,payload_json FROM webhook_events WHERE event_id=?').get(event.id);
        let priorObject;
        try{priorObject=JSON.parse(prior?.payload_json||'null')?.objectId;}catch{return res.sendStatus(400);}
        if(prior?.event_type!==event.type||prior.stripe_account!==event.account||
           priorObject!==(event.data.object.id||null))return res.sendStatus(400);
      }
      // Already-processed events are idempotent no-ops.
      // Failed or stale-processing events are explicitly reclaimed so Stripe
      // retries can actually execute the side effects again.
      const retry=claimWebhookRetry(event.id,{staleMinutes:5});
      if(!retry.claimed){
        return res.json({
          received:true,
          duplicate:true,
          eventId:event.id,
          status:started.event?.status || 'processed'
        });
      }
    }

    try {
      if(event.account&&verifyConnectV1Event){const r=await verifyConnectV1Event(event);
        if(r.handled){markWebhookProcessed(event.id);return res.json({received:true,...r});}}
      if(event.account&&connectPayoutReconciler){const r=await connectPayoutReconciler(event);if(r.handled){markWebhookProcessed(event.id);return res.json({received:true,...r});}}
      if(standaloneLiveV1Webhook){
        markWebhookFailed(event.id,'CONNECT_V1_WEBHOOK_EVENT_NOT_BOUND');
        return res.status(403).send('Onboarding-only: event has no verified recipient binding');
      }
      if(commercialRuntime){const result=await commercialRuntime.handleVerifiedEvent(event);
       if(result.handled){markWebhookProcessed(event.id);return res.json({received:true,eventId:event.id,duplicate:result.duplicate===true});}}
      switch (event.type) {
        case 'account.updated':
          console.log('Connected account updated:', event.data.object.id);
          break;
        case 'account.external_account.updated':
          console.log('External bank/card updated:', event.data.object.id);
          break;
        case 'payout.paid':
        case 'payout.failed':
          console.log('Payout event:', event.type, event.data.object.id);
          break;
        case 'refund.created':
        case 'refund.updated':
        case 'refund.failed': {
          const providerRefund=event.data.object;
          const bookingId=String(providerRefund?.metadata?.bookingId||'');
          if(sctRuntime?.owned(bookingId)){
            if(event.account||event.livemode!==false||providerRefund.livemode===true)throw new Error('SCT_TEST_PLATFORM_EVENT_REQUIRED');
            // Retrieve provider truth, never trust a webhook's amount or status alone.
            if(providerRefund.status==='succeeded')await sctRuntime.recover(bookingId,'refund');
            else if(['failed','canceled'].includes(providerRefund.status))sctRuntime.setHold(bookingId,'Stripe refund requires manual review');
            break;
          }
          const booking=bookingId?getRentalBookingById(bookingId):null;
          if(!booking || !booking.stripeRefundId || !booking.stripePaymentIntentId) break;
          const accountBinding=validateDirectEventAccount(event.account,booking);
          const amountCents=Math.round(Math.max(0,Number(booking.refundAmount||0))*100);
          if(!accountBinding.ok ||
             String(providerRefund.id||'')!==String(booking.stripeRefundId) ||
             String(providerRefund.payment_intent||'')!==String(booking.stripePaymentIntentId) ||
             String(providerRefund.metadata?.bookingId||'')!==String(bookingId) ||
             !Number.isInteger(Number(providerRefund.amount)) ||
             Number(providerRefund.amount)!==amountCents ||
             (providerRefund.currency && String(providerRefund.currency).toLowerCase()!=='eur')){
            console.warn('Ignoring unbound refund event',event.id,accountBinding.reason||'refund_identity_mismatch');
            break;
          }
          const providerStatus=String(providerRefund.status||'').toLowerCase();
          if(!new Set(['pending','succeeded','failed','canceled']).has(providerStatus)){
            console.warn('Ignoring unknown refund provider status',event.id);
            break;
          }
          // Out-of-order refund updates must not reopen terminal states,
          // including failed or canceled refunds requiring manual review.
          // Archive only authenticated, account-bound and amount-bound events.
          // Record before the state update, allowing the existing retry path to recover.
          recordBoundDirectRefundEvidence(event,bookingId,providerRefund,providerStatus,amountCents);
          if(!shouldApplyRefundStatus(booking.refundStatus,providerStatus)) break;
          setStripeRefundDetails(bookingId,{
            refundId:providerRefund.id,
            refundStatus:providerStatus,
            refundAmount:amountCents/100
          });

          if(process.env.RENTINORBIT_STAGING==='true' && process.env.STRIPE_MODE==='test' &&
             providerRefund.livemode===false && providerStatus==='succeeded' &&
             amountCents===Math.round(Number(booking.orderValue||0)*100)){
            try{voidAccountingInvoiceDraftOnFullRefund({bookingId,actor:'stripe-test-refund'});}
            catch(err){console.warn(JSON.stringify({type:'invoice_refund_review_required',bookingId,error:safeOperationalError(err)}));}
          }
          if(providerStatus==='succeeded' || providerStatus==='failed' || providerStatus==='canceled'){
            const label=providerStatus==='succeeded'?'completed':'could not be completed';
            const title=providerStatus==='succeeded'?'Refund completed':'Refund needs review';
            const listing=getRentalListing(booking.listingId);
            if(booking.customerEmail) createRentalNotification({
              uniqueKey:`refund:${providerRefund.id}:${providerStatus}:customer`,
              audience:'customer',userEmail:booking.customerEmail,bookingId,
              type:'payment.refund_status',title,
              message:`Your €${(amountCents/100).toFixed(2)} refund ${label}.`
            });
            if(listing?.ownerEmail) createRentalNotification({
              uniqueKey:`refund:${providerRefund.id}:${providerStatus}:supplier`,
              audience:'supplier',userEmail:listing.ownerEmail,bookingId,
              type:'payment.refund_status',title,
              message:`The €${(amountCents/100).toFixed(2)} refund for booking ${bookingId} ${label}.`
            });
          }
          break;
        }
        case 'payment_intent.amount_capturable_updated': {
          const pi=event.data.object;
          const bookingId=pi.metadata?.bookingId;
          if(String(pi.metadata?.purpose||'')!=='security_deposit') break;
          const booking=bookingId?getRentalBookingById(bookingId):null;
          const binding=booking?validateSecurityDepositIntentBinding(pi,booking,event.account):{ok:false,reason:'booking_not_found'};
          if(!booking||!binding.ok){console.warn('Ignoring unbound security deposit authorization',pi.id,bookingId,binding.reason);break;}
          if(pi.status!=='requires_capture'){console.warn('Ignoring non-capturable deposit update',pi.id,pi.status);break;}
          // A delayed authorization event must never reopen a released or
          // captured security deposit after final provider settlement.
          if(['released','captured'].includes(String(booking.securityDepositStatus||'').toLowerCase())){
            console.warn('Ignoring stale security deposit authorization',event.id,bookingId);
            break;
          }
          setRentalSecurityDepositProviderState(bookingId,{paymentIntentId:pi.id,providerStatus:pi.status,depositStatus:'authorized'});
          if(booking.customerEmail)createRentalNotification({uniqueKey:`deposit:${pi.id}:authorized:customer`,audience:'customer',userEmail:booking.customerEmail,bookingId,type:'deposit.authorized',title:'Security deposit authorized',message:`Your €${Number(booking.securityDepositAmount||0).toFixed(2)} security deposit is authorized, not charged, and will be released after a satisfactory return.`});
          break;
        }
        case 'payment_intent.canceled': {
          const pi=event.data.object;
          const bookingId=pi.metadata?.bookingId;
          if(String(pi.metadata?.purpose||'')!=='security_deposit') break;
          const booking=bookingId?getRentalBookingById(bookingId):null;
          const binding=booking?validateSecurityDepositIntentBinding(pi,booking,event.account):{ok:false,reason:'booking_not_found'};
          if(!booking||!binding.ok){console.warn('Ignoring unbound security deposit cancellation',pi.id,bookingId,binding.reason);break;}
          // A stale cancel event must not erase an already captured deposit.
          if(String(booking.securityDepositStatus||'').toLowerCase()==='captured'){
            console.warn('Ignoring deposit cancellation after capture',event.id,bookingId);
            break;
          }
          setRentalSecurityDepositProviderState(bookingId,{paymentIntentId:pi.id,providerStatus:'canceled',depositStatus:'released'});
          break;
        }
        case 'payment_intent.succeeded': {
          const pi=event.data.object;
          // SCT platform payments require a separate authoritative reconciliation flow.
          // Fail closed and retain retry visibility rather than processing them as
          // legacy connected-account Direct Charges and falsely marking them paid.
          if(pi?.metadata?.paymentFlow==='separate_charges_and_transfers'){
            if(sctRuntime?.owned(pi.metadata.bookingId)){
              if(event.account!=null||event.livemode!==false||pi.livemode!==false)throw new Error('SCT platform TEST event required');
              await sctRuntime.settle(pi.metadata.bookingId);
              break;
            }
            const inboxBooking=pi?.metadata?.bookingId?getRentalBookingById(pi.metadata.bookingId):null;
            const immutableBinding=pi?.metadata?.bookingId?getSctBookingBinding(db,pi.metadata.bookingId):null;
            const recorded=recordBoundSctPaymentReconciliationSignal(db,event,inboxBooking,immutableBinding);
            console.info(JSON.stringify({type:'sct_payment_signal',eventId:event.id,
              result:recorded.status||recorded.blocked}));
            if(recorded.blocked){
              // Do not acknowledge an unbound payment or enter the legacy Direct Charges path.
              throw new Error('SCT payment binding requires financial review');
            }
            // Acknowledge only the durable inbox write. Do not mark booking paid,
            // release funds, issue invoices, or send settlement notifications here.
            break;
          }
          const bookingId=pi.metadata?.bookingId;
          let lateTerminalRefunded=false;
          let lateTerminalRefundPending=false;
          if(bookingId){
            const booking=getRentalBookingById(bookingId);
            if(booking){
              const binding=validateRentalPaymentIntentBinding(pi,booking,event.account);
              if(!binding.ok){
                console.warn('Ignoring unbound payment_intent.succeeded',pi.id,bookingId,binding.reason);
                break;
              }
              // A delayed succeeded event must not reopen a previously refunded
              // booking or send a misleading "payment received" notification.
              if(booking.stripeRefundId ||
                 ['refunded','partially_refunded'].includes(String(booking.paymentStatus||'').toLowerCase()))
                break;
              if(!booking.stripeRefundId){
                setBookingPaymentDetails({
                  bookingId,
                  paymentIntentId:pi.id,
                  paymentStatus:'paid',
                platformFeeAmount:Number(booking.platformFeeAmount||0),
                  supplierAmount:Number(booking.supplierAmount||0)
                });
              }

              // A legacy pending payment must never count as supplier approval.
              const terminalNonPayable=new Set(['pending','expired','cancelled','declined']);
              if(terminalNonPayable.has(booking.status) && !booking.stripeRefundId && !hasStripeRentalDisputeHold(db,bookingId)){
                const refund=await refundDirectCharge(stripe,{
                  accountId:String(event.account),
                  paymentIntentId:pi.id,
                  amountCents:Math.round(Math.max(0,Number(booking.orderValue||0))*100),
                  bookingId,
                  idempotencyKey:`booking:${bookingId}:late-terminal-refund`
                });
                const expectedRefundCents=Math.round(Math.max(0,Number(booking.orderValue||0))*100);
                if(!String(refund?.id||'').startsWith('re_') ||
                   String(refund.payment_intent||'')!==String(pi.id) ||
                   Number(refund.amount)!==expectedRefundCents ||
                   !new Set(['pending','succeeded']).has(String(refund.status||''))){
                  throw new Error('Late payment refund requires provider reconciliation');
                }
                setStripeRefundDetails(bookingId,{
                  refundId:refund.id,
                  refundStatus:refund.status,
                  refundAmount:Number(booking.orderValue||0)
                });
                lateTerminalRefunded=true;
                lateTerminalRefundPending=String(refund.status)==='pending';
              }
            }
          }
          if(bookingId){
            let paidBooking=getRentalBookingById(bookingId);
            const paidListing=paidBooking ? getRentalListing(paidBooking.listingId) : null;
            // Never auto-confirm a pending reservation from a payment webhook.
            // Supplier approval is the only action that unlocks payment.
            if(paidBooking?.customerEmail){
              createRentalNotification({
                uniqueKey:`payment:${pi.id}:customer`,
                audience:'customer',userEmail:paidBooking.customerEmail,bookingId,
                type:lateTerminalRefunded?'payment.refunded':'payment.paid',
                title:lateTerminalRefunded?(lateTerminalRefundPending?'Refund initiated':'Payment automatically refunded'):'Payment received',
                message:lateTerminalRefunded
                  ? (lateTerminalRefundPending
                    ? `Payment for booking ${bookingId} arrived after closure. Refund initiated; awaiting Stripe confirmation.`
                    : `Payment for booking ${bookingId} arrived after closure and was refunded.`)
                  : `Payment for booking ${bookingId} was received.`
              });
            }
            /* STAGING_POSTPAYMENT_EMAIL_V1 */
            if(!lateTerminalRefunded && paidBooking?.customerEmail && isEmail(paidBooking.customerEmail)){
              enqueueTransactionalEmail({
                recipient:paidBooking.customerEmail,
                templateKey:'booking_paid',
                subject:`RentInOrbit · Payment received · ${bookingId}`,
                dedupeKey:`booking:${bookingId}:payment:${pi.id}:customer-email`,
                payload:{
                  templateVersion:1,
                  bookingId,
                  listingTitle:paidListing?.title||'Rental item',
                  status:'paid',
                  message:'Your payment was received successfully. The booking remains confirmed until the rental is handed over.',
                  bookingUrl:null,
                  accountBookingPath:`/?view=my-bookings&booking=${encodeURIComponent(bookingId)}`
                }
              });
            }
            if(paidListing?.ownerEmail){
              createRentalNotification({
                uniqueKey:`payment:${pi.id}:supplier`,
                audience:'supplier',userEmail:paidListing.ownerEmail,bookingId,
                type:lateTerminalRefunded?'payment.refunded':'payment.paid',
                title:lateTerminalRefunded?(lateTerminalRefundPending?'Late payment refund initiated':'Late payment refunded'):'Booking payment received',
                message:lateTerminalRefunded
                  ? (lateTerminalRefundPending
                    ? `A late payment for ${paidListing.title} booking ${bookingId} triggered a refund awaiting Stripe confirmation.`
                    : `A late payment for ${paidListing.title} booking ${bookingId} was refunded.`)
                  : `Payment for ${paidListing.title} booking ${bookingId} was received.`
              });
            }
            if(!lateTerminalRefunded && paidListing?.ownerEmail && isEmail(paidListing.ownerEmail)){
              enqueueTransactionalEmail({
                recipient:paidListing.ownerEmail,
                templateKey:'booking_paid_supplier',
                subject:`RentInOrbit · Booking payment received · ${bookingId}`,
                dedupeKey:`booking:${bookingId}:payment:${pi.id}:supplier-email`,
                payload:{
                  templateVersion:1,
                  bookingId,
                  listingTitle:paidListing.title||'Rental item',
                  status:'paid',
                  message:`The customer payment was received. Supplier share: €${Number(paidBooking?.supplierAmount||0).toFixed(2)} before Stripe processing fees.`,
                  bookingUrl:null,
                  accountBookingPath:`/?view=supplier-bookings&booking=${encodeURIComponent(bookingId)}`
                }
              });
            }
          }

          // SF V286: only a non-legal synthetic commission DRAFT for new Stripe TEST payments.
          // No issued document, email or mutation of existing bookings.
          if(process.env.RENTINORBIT_STAGING==='true' && process.env.STRIPE_MODE==='test' &&
             pi.livemode===false && !lateTerminalRefunded && bookingId){
            try{
              const confirmed=getRentalBookingById(bookingId);
              const listing=confirmed?getRentalListing(confirmed.listingId):null;
              const cents=Math.round(Number(confirmed?.platformFeeAmount||0)*100);
              if(confirmed?.paymentStatus==='paid' && !hasStripeRentalDisputeHold(db,bookingId) && listing?.ownerEmail && Number.isSafeInteger(cents) && cents>0){
                createAccountingInvoiceDraft({
                  documentKey:'TEST-FEE-'+pi.id,
                  issuerKey:'TEST-RENTOBIT-OPERATOR',
                  recipientKey:listing.ownerEmail,
                  bookingId,
                  kind:'platform_fee',
                  amountCents:cents,
                  taxMode:'pending_review',
                  payload:{synthetic:true,piId:pi.id,description:'TEST commission draft; NOT a tax invoice'},
                  actor:'stripe-test-webhook'
                });
                scheduleAccountingInvoicePreview({documentKey:'TEST-FEE-'+pi.id,recipientEmail:listing.ownerEmail});
              }
            }catch(err){console.warn(JSON.stringify({type:'invoice_draft_requires_review',bookingId,error:safeOperationalError(err)}));}
          }
          console.log('Payment succeeded:', pi.id);
          break;
        }
        case 'payment_intent.payment_failed': {
          const pi=event.data.object;
          const bookingId=pi.metadata?.bookingId;
          if(bookingId){
            const booking=getRentalBookingById(bookingId);
            const binding=booking?validateRentalPaymentIntentBinding(pi,booking,event.account):{ok:false,reason:'booking_not_found'};
            if(booking && binding.ok &&
               !['paid','succeeded','refunded','partially_refunded'].includes(String(booking.paymentStatus||'').toLowerCase()) &&
               !booking.stripeRefundId){
              setBookingPaymentDetails({
                bookingId,
                paymentIntentId:pi.id,
                paymentStatus:'failed',
                platformFeeAmount:Number(booking.platformFeeAmount||0),
                supplierAmount:Number(booking.supplierAmount||0)
              });
              if(booking.customerEmail){
                createRentalNotification({
                  uniqueKey:`payment:${pi.id}:failed:customer`,
                  audience:'customer',userEmail:booking.customerEmail,bookingId,
                  type:'payment.failed',title:'Payment failed',
                  message:`Payment for booking ${bookingId} was not completed. You can retry while the reservation is still open.`
                });
              }
            }
          }
          break;
        }
        case 'charge.dispute.created':
        case 'charge.dispute.updated':
        case 'charge.dispute.closed': {
          const result=recordStripeRentalDispute(db,event,{
            getBooking:getRentalBookingById,accountForBooking:expectedStripeAccountForBooking
          });
          console[result==='recorded'||result==='stale'?'info':'warn'](JSON.stringify({
            type:'stripe_rental_dispute',eventId:event.id,disputeId:event.data?.object?.id,
            account:event.account||null,result
          }));
          break;
        }
        default:
          break;
      }

      markWebhookProcessed(event.id);
      console.log(JSON.stringify({
        type:'stripe_webhook_processed',eventId:event.id,eventType:event.type,
        account:event.account||null,objectId:event.data?.object?.id||null
      }));

      return res.json({
        received: true,
        duplicate: false,
        eventId: event.id,
        status: 'processed'
      });
    } catch (err) {
      markWebhookFailed(event.id, err.message);

      // Return 500 so Stripe can retry.
      return res.status(500).json({
        received: true,
        eventId: event.id,
        status: 'failed',
        error: err.message
      });
    }
  }
);


function publicOrigin(req){
  const configured=String(process.env.PUBLIC_BASE_URL||'').trim().replace(/\/+$/,'');
  if(configured) return configured;
  const proto=req.get('x-forwarded-proto')?.split(',')[0]?.trim() || req.protocol;
  return `${proto}://${req.get('host')}`;
}

const canIndexPublicCatalog=req=>publicCatalogIndexingEligible(process.env,req.get('host'),{privateTest:privateTestRequested()});
function markPublicCatalogHtml(req,res,canonicalPath){
  // Call only after a public route has proved visibility (including moderation).
  if(publicCatalogHtmlIndexable(process.env,req.get('host'),{
      privateTest:privateTestRequested(),requestTarget:req.originalUrl,canonicalPath
  }))res.removeHeader('X-Robots-Tag');
}

app.get('/robots.txt',(req,res)=>{
  const catalogIndexing=canIndexPublicCatalog(req);
  if((process.env.RENTINORBIT_STAGING==='true'||publicListingIntake||privateTestRequested())&&!catalogIndexing)
    return res.type('text/plain').send('User-agent: *\nDisallow: /\n');
  if(catalogIndexing)res.removeHeader('X-Robots-Tag');
  const origin=publicOrigin(req);
  res.type('text/plain').send(
`User-agent: *
Allow: /
Disallow: /api/
Sitemap: ${origin}/sitemap.xml
`
  );
});

app.get('/sitemap.xml',(req,res)=>{
  const catalogIndexing=canIndexPublicCatalog(req);
  if((process.env.RENTINORBIT_STAGING==='true'||publicListingIntake||privateTestRequested())&&!catalogIndexing)
    return res.status(404).type('text/plain').send('Not available in staging');
  if(catalogIndexing)res.removeHeader('X-Robots-Tag');
  const origin=publicOrigin(req);
  const listingUrls=listPublicRentalListings().map(l=>publicListingPath(safePublicListing(l)));
  const paths=[...PUBLIC_CATALOG_FIXED_PATHS,...listingUrls].filter(url=>!catalogIndexing||catalogCanonicalPathIsSafe(url));
  const urls=[...new Set(paths)].map(url=>`  <url><loc>${escapeXml(origin+url)}</loc></url>`).join('\n');
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`);
});

function escapeXml(value){return String(value??'').replace(/[<>&"']/g,ch=>({"<":'&lt;',">":'&gt;',"&":'&amp;',"\"":'&quot;',"'":'&apos;'}[ch]||ch));}
function seoSlug(value){return String(value||'rental').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,80)||'rental';}
function publicListingPath(listing){return `/listing/${encodeURIComponent(listing.id)}/${seoSlug(listing.title)}`;}
function absoluteAsset(origin,url){const v=String(url||'');if(!v)return null;if(/^https?:\/\//i.test(v))return v;if(v.startsWith('/'))return origin+v;return origin+'/'+v.replace(/^\/+/, '');}
function pageLanguage(req){
  const supported=['lt','en','es','de','ru'];
  const q=String(req.query.lang||'').toLowerCase();if(supported.includes(q))return q;
  const accept=String(req.get('accept-language')||'').toLowerCase();const found=supported.find(x=>accept.startsWith(x)||accept.includes(','+x));
  return found||'lt';
}
const PAGE_SHELL_COPY={
  lt:{marketplace:'Nuomos platforma',help:'Pagalba',tagline:'Nuomokis protingiau. Pirk rečiau.',terms:'Taisyklės',privacy:'Privatumas',cookies:'Slapukai',fees:'Kainos ir mokesčiai'},
  en:{marketplace:'Marketplace',help:'Help',tagline:'Rent smarter. Buy less.',terms:'Terms',privacy:'Privacy',cookies:'Cookies',fees:'Fees'},
  es:{marketplace:'Marketplace',help:'Ayuda',tagline:'Alquila de forma más inteligente. Compra menos.',terms:'Condiciones',privacy:'Privacidad',cookies:'Cookies',fees:'Comisiones'},
  de:{marketplace:'Marktplatz',help:'Hilfe',tagline:'Cleverer mieten. Weniger kaufen.',terms:'Bedingungen',privacy:'Datenschutz',cookies:'Cookies',fees:'Gebühren'},
  ru:{marketplace:'Маркетплейс',help:'Помощь',tagline:'Арендуй разумнее. Покупай реже.',terms:'Условия',privacy:'Конфиденциальность',cookies:'Cookies',fees:'Комиссии'}
};
const LISTING_SEO_COPY={
  lt:{eyebrow:'RentInOrbit nuomos platforma',fallbackDescription:'Nuomojamas daiktas per RentInOrbit.',location:'Vieta',seeListing:'Žiūrėti skelbimą',dailyPrice:'Kaina dienai',available:'Kiekis',fulfilment:'Atsiėmimas / pristatymas',delivery:'Galimas pristatymas',pickup:'Atsiėmimas',cta:'Peržiūrėti prieinamumą ir rezervuoti'},
  en:{eyebrow:'RentInOrbit marketplace',fallbackDescription:'Rental item available through RentInOrbit.',location:'Location',seeListing:'See listing',dailyPrice:'Daily price',available:'Available',fulfilment:'Pickup / delivery',delivery:'Delivery available',pickup:'Pickup',cta:'View availability & book'},
  es:{eyebrow:'Marketplace RentInOrbit',fallbackDescription:'Artículo disponible para alquilar en RentInOrbit.',location:'Ubicación',seeListing:'Ver anuncio',dailyPrice:'Precio por día',available:'Disponibles',fulfilment:'Recogida / entrega',delivery:'Entrega disponible',pickup:'Recogida',cta:'Ver disponibilidad y reservar'},
  de:{eyebrow:'RentInOrbit Marktplatz',fallbackDescription:'Mietartikel über RentInOrbit verfügbar.',location:'Ort',seeListing:'Anzeige ansehen',dailyPrice:'Preis pro Tag',available:'Verfügbar',fulfilment:'Abholung / Lieferung',delivery:'Lieferung verfügbar',pickup:'Abholung',cta:'Verfügbarkeit prüfen & buchen'},
  ru:{eyebrow:'Маркетплейс RentInOrbit',fallbackDescription:'Вещь доступна для аренды через RentInOrbit.',location:'Место',seeListing:'Открыть объявление',dailyPrice:'Цена за день',available:'Доступно',fulfilment:'Самовывоз / доставка',delivery:'Доставка доступна',pickup:'Самовывоз',cta:'Проверить доступность и забронировать'}
};
function pageShell({req,title,description,body,canonicalPath}){
  const origin=publicOrigin(req),canonical=origin+canonicalPath,lang=pageLanguage(req),c=PAGE_SHELL_COPY[lang]||PAGE_SHELL_COPY.en;
  const langNames={lt:'LT',en:'EN',es:'ES',de:'DE',ru:'RU'};
  const langLinks=Object.entries(langNames).map(([code,label])=>`<a class="legal-lang${code===lang?' active':''}" href="${canonicalPath}?lang=${code}" lang="${code}">${label}</a>`).join('');
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeEmailHtml(title)}</title><meta name="description" content="${escapeEmailHtml(description)}"><link rel="canonical" href="${escapeEmailHtml(canonical)}"><meta property="og:title" content="${escapeEmailHtml(title)}"><meta property="og:description" content="${escapeEmailHtml(description)}"><meta property="og:url" content="${escapeEmailHtml(canonical)}"><meta property="og:type" content="website"><link rel="stylesheet" href="/styles.css?v=225"><link rel="stylesheet" href="/light-premium-v161.css?v=226"><link rel="stylesheet" href="/brand-v193.css?v=225"></head><body class="theme-aurora legal-shell"><header class="topbar legal-topbar"><div class="container nav"><a class="brand legal-brand brand-logo" href="/" aria-label="RentInOrbit"><img src="/assets/brand/rentinorbit-logo-horizontal-dark-web.png?v=203" alt="RentInOrbit" width="248" height="66"></a><nav class="navlinks"><a href="/">${c.marketplace}</a><a href="/help?lang=${lang}">${c.help}</a><div class="legal-lang-switch" aria-label="Language">${langLinks}</div></nav></div></header><main class="section legal-main"><div class="container">${body}</div></main><footer><div class="container footer-grid"><div><b>RentInOrbit</b><p>${c.tagline}</p></div><div><a href="/help?lang=${lang}">${c.help}</a><a href="/fees?lang=${lang}">${c.fees}</a><a href="/terms?lang=${lang}">${c.terms}</a><a href="/contract-withdrawal?lang=${lang}">${withdrawalCopy[lang][0]}</a></div><div><a href="/privacy?lang=${lang}">${c.privacy}</a><a href="/cookies?lang=${lang}">${c.cookies}</a><small>RentInOrbit · ${c.marketplace}</small></div></div></footer></body></html>`;
}

function publicBookingActionAvailable(listing){
  return listingBookingActionAvailable({db,listing,catalogOnly,listingIntakeOnly,onboardingOnly:onboardingOnlyEnabled,
    providerMode:stripeMode,commercialRuntime,readListingRisk:approvedListingRiskEvidence});
}

app.get('/listing/:listingId/:slug?',(req,res)=>{
  const stored=getPublicRentalListing(req.params.listingId);
  if(!stored)return res.status(404).send('Listing not found');
  const listing=safePublicListing(stored);
  const origin=publicOrigin(req),canonicalPath=publicListingPath(listing);
  const lang=pageLanguage(req),seoCopy=LISTING_SEO_COPY[lang]||LISTING_SEO_COPY.en;
  const location=[listing.city,listing.country].filter(Boolean).join(', '),description=String(listing.description||seoCopy.fallbackDescription).slice(0,160);
  const image=absoluteAsset(origin,listing.coverPhoto||listing.photos?.[0]);
  const title=`${listing.title}${location?' · '+location:''} | RentInOrbit`;
  const shareEnabled=!privateTestRequested()&&(!listingIntakeOnly||publicListingIntake);
  const share=shareEnabled?`<div data-rio-p3-share-url="${escapeEmailHtml(canonicalPath)}" data-rio-p3-share-title="${escapeEmailHtml(listing.title)}"></div>`:'';
  const indexingCanonical=canIndexPublicCatalog(req)&&catalogCanonicalPathIsSafe(canonicalPath);
  if(indexingCanonical&&req.path!==canonicalPath){
    // Strip unrelated query parameters; retain only a supported explicit display locale.
    const langSuffix=req.query.lang===lang?`?lang=${lang}`:'';
    return res.redirect(308,canonicalPath+langSuffix);
  }
  if(indexingCanonical)markPublicCatalogHtml(req,res,canonicalPath);

  const body=`<article class="seo-listing-page"><div class="eyebrow">${seoCopy.eyebrow}</div><h1>${escapeEmailHtml(listing.title)}</h1>${share}<p class="hero-copy">${escapeEmailHtml(listing.description||seoCopy.fallbackDescription)}</p>${image?`<img src="${escapeEmailHtml(image)}" alt="${escapeEmailHtml(listing.title)}" style="width:min(720px,100%);max-height:480px;object-fit:cover;border-radius:22px;border:1px solid #dde4de">`:''}<div class="v92-facts" style="margin:24px 0"><div><span>${seoCopy.location}</span><b>${escapeEmailHtml(location||seoCopy.seeListing)}</b></div><div><span>${seoCopy.dailyPrice}</span><b>€${Number(listing.priceDay||0).toFixed(2)}</b></div><div><span>${seoCopy.available}</span><b>${Number(listing.quantity||1)}</b></div><div><span>${seoCopy.fulfilment}</span><b>${listing.deliveryEnabled?seoCopy.delivery:seoCopy.pickup}</b></div></div><p><a class="primary" href="/?listing=${encodeURIComponent(listing.id)}">${publicBookingActionAvailable(stored)?seoCopy.cta:seoCopy.seeListing}</a></p>${catalogOnly?`<p lang="lt">${catalogNotice}</p>`:''}</article>`;
  let html=pageShell({req,title,description,body,canonicalPath});
  const socialImage=image||absoluteAsset(origin,'/assets/brand/rentinorbit-logo-horizontal-dark-web.png');
  const socialAlt=image?listing.title:'RentInOrbit';
  const ogLocale={lt:'lt_LT',en:'en_GB',es:'es_ES',de:'de_DE',ru:'ru_RU'}[lang];
  html=html.replace('</head>',`<meta property="og:image" content="${escapeEmailHtml(socialImage)}"><meta property="og:image:alt" content="${escapeEmailHtml(socialAlt)}"><meta property="og:locale" content="${ogLocale}"><meta name="twitter:card" content="${image?'summary_large_image':'summary'}">${shareEnabled?'<script defer src="/modules/p3-listing-share.js?v=1"></script>':''}</head>`);
  res.type('html').send(html);
});

function renderFaqGroup(title,items){
  return `<section class="help-group"><h2>${escapeEmailHtml(title)}</h2><div class="faq-list">${items.map(([q,a])=>`<details class="faq-item"><summary>${escapeEmailHtml(q)}</summary><div class="faq-answer"><p>${escapeEmailHtml(a)}</p></div></details>`).join('')}</div></section>`;
}
function renderHelpPage(lang){
  const c=HELP_CENTER_COPY[lang]||HELP_CENTER_COPY.en;
  return `<article class="legal-page help-center"><div class="eyebrow">${escapeEmailHtml(c.eyebrow)}</div><h1>${escapeEmailHtml(c.pageTitle)}</h1><p class="legal-lead">${escapeEmailHtml(c.intro)}</p><nav class="help-jump" aria-label="Help topics"><a href="#renters">${escapeEmailHtml(c.renterTitle)}</a><a href="#suppliers">${escapeEmailHtml(c.supplierTitle)}</a><a href="#safety">${escapeEmailHtml(c.safetyTitle)}</a></nav><div id="renters">${renderFaqGroup(c.renterTitle,c.renter)}</div><div id="suppliers">${renderFaqGroup(c.supplierTitle,c.supplier)}</div><div id="safety">${renderFaqGroup(c.safetyTitle,c.safety)}</div><section class="help-contact"><h2>${escapeEmailHtml(c.contactTitle)}</h2><p>${escapeEmailHtml(c.contactText)}</p></section><p><a class="secondary" href="/">← RentInOrbit</a></p></article>`;
}

function catalogDocument(key){
  const confirmed=process.env.LEGAL_CATALOG_OPERATOR_CONFIRMED==='true';
  const values=['LEGAL_OPERATOR_NAME','LEGAL_IV_CERTIFICATE','LEGAL_PUBLIC_CORRESPONDENCE_ADDRESS'].map(k=>confirmed?String(process.env[k]||'').trim():'');
  const identity=values.every(Boolean)?values.join('; '):'Operatoriaus rekvizitai dar nepatvirtinti. Viešas katalogo paleidimas dar nebaigtas.';
  const contact='Kontaktas ir privatumo prašymai: info@rentinorbit.com.';
  const mode=publicListingIntake
    ?'Galite naršyti skelbimus, registruotis ir pateikti skelbimus moderuoti. Rezervacijos, nuomos sutarčių sudarymas ir mokėjimai svetainėje išjungti.'
    :'Šiuo metu veikia tik skelbimų katalogas. Registracija, prisijungimas, skelbimų pateikimas, vidinės žinutės, rezervacijos, sutartys ir mokėjimai išjungti.';
  const pages={
    terms:{title:'Katalogo naudojimosi taisyklės',intro:mode,sections:[
      ['Operatorius',[identity,contact]],
      ['Katalogo paskirtis',['Galima peržiūrėti viešus skelbimus ir naudotis paieška. Skelbimo peržiūra nesukuria rezervacijos ar nuomos sutarties. Skelbimo kaina yra informacinė; katalogas nepatvirtina daikto prieinamumo ir nepriima užsakymų.']],
      ['Turinys ir pranešimai',['Draudžiama neteisėtai naudoti svetainę, bandyti pasiekti neviešus duomenis ar trikdyti jos veikimą. Apie klaidinantį ar neteisėtą turinį praneškite info@rentinorbit.com, nurodydami puslapio adresą ir problemą.']],
      ['Vėlesni etapai',['Komisiniai, užstatai, mokėjimai, grąžinimai ir elektroninės nuomos sutartys katalogo režime netaikomi. Atitinkamos sąlygos bus paskelbtos prieš įjungiant šias funkcijas. Privalomos teisės aktuose nustatytos teisės neribojamos.']]
    ]},
    privacy:{title:'Katalogo privatumo politika',intro:'Politika taikoma katalogo naršymui ir bendravimui el. paštu. '+mode,sections:[
      ['Duomenų valdytojas',[identity,contact]],
      ['Duomenys, tikslai ir pagrindai',['Svetainės pateikimui ir saugumui infrastruktūra gauna IP adresą, užklausos laiką, adresą ir naršyklės techninius duomenis. Programos užklausų žurnaluose fiksuojami užklausos identifikatorius, metodas, kelias, atsakymo kodas ir trukmė. Pagrindas – teisėtas interesas teikti saugią ir veikiančią svetainę (BDAR 6 straipsnio 1 dalies f punktas).',
      'Rašant el. paštu tvarkomas siuntėjo adresas, vardas, laiško turinys ir priedai, kad galėtume atsakyti. Pagrindas – teisėtas interesas spręsti užklausas arba, kai taikoma, veiksmai jūsų prašymu prieš sutartį. Teisinės pareigos vykdomos pagal BDAR 6 straipsnio 1 dalies c punktą. Nesiųskite nereikalingų jautrių duomenų. Katalogas naujų rezervacijų ir mokėjimų nerenka.']],
      ['Gavėjai ir perdavimai',['Talpinimas – Railway (dabartinis regionas JAV, iad); pašto dėžutė – Zoho ES paskyra; domenas ir DNS – Porkbun. Resend siuntimo konfigūracija išsaugota, tačiau kataloge rezervavimo ir mokėjimo veiksmai neaktyvūs.',
      'Leaflet ištekliai gaunami iš unpkg.com; naudojant žemėlapį gali būti kreipiamasi į OpenStreetMap. Išorinės užklausos atskleidžia IP adresą ir techninius duomenis. Vien ES pašto paskyra nereiškia, kad visa svetainės infrastruktūra yra ES.',
      'Railway duomenų tvarkymo priedas įtrauktas į paslaugos sąlygas, kai taikomas duomenų tvarkymui; perdavimams už EEE ribų jame numatytos standartinės sutarčių sąlygos ir, kai taikoma, ES–JAV duomenų privatumo sistema. Railway gali tvarkyti duomenis JAV. Su Zoho Corporation B.V. pasirašytas duomenų tvarkymo priedas. Zoho paslaugoms gali būti taikomas duomenų perdavimas už EEE ribų pagal priede nustatytas sąlygas. Paskyros sutartiniai rekvizitai ir konkrečios paslaugos aprėptis dar tikslinami.']],
      ['Saugojimas',['Įprastos el. pašto užklausos saugomos 12 mėnesių po jų išsprendimo. Ilgiau saugoma tik esant dokumentuotam teisiniam poreikiui. Terminą administruoja operatorė; automatinė pašto ištrynimo taisyklė šiuo metu neįjungta.']],
      ['Techniniai žurnalai ir atsarginės kopijos',[
      '2026-11-17 patikrinta Railway Hobby paskyra. Pagal šio plano sąlygas žurnalai paskyroje pasiekiami 7 dienas. Tai prieigos langas, o ne patvirtintas fizinio ištrynimo terminas: Railway nurodo, kad pakeitus planą gali tapti prieinami senesni žurnalai. Tiekėjo infrastruktūros žurnalų fizinio ištrynimo datos operatorė nekontroliuoja.',
      'Automatinės duomenų bazės kopijos įjungtos kas 6 valandas, Railway S3 suderinamoje saugykloje taikoma 28 naujausių kopijų riba. Senesnių kopijų šalinimas atliekamas kopijavimo procedūros metu; sutrikus kopijavimui ar šalinimui kopijos gali likti ilgiau. Ši riba negarantuoja ištrynimo po 7 kalendorinių dienų. Kopijų metaduomenys saugomi paskutinės patikrintos kopijos įrodymams. Pirminėje duomenų bazėje esančių duomenų ištrynimas savaime neperrašo ankstesnių kopijų.'
    ]],
      ['Jūsų teisės',['Galite prašyti susipažinti su duomenimis, juos ištaisyti, ištrinti, apriboti tvarkymą, nesutikti su teisėtu interesu grindžiamu tvarkymu ir, kai taikoma, perkelti duomenis. Rašykite info@rentinorbit.com. Tapatybė tikrinama tik būtina apimtimi.',
      'Į prašymus atsakoma nepagrįstai nedelsiant, paprastai per vieną mėnesį; teisės aktuose leidžiamas pratęsimas paaiškinamas pareiškėjui. Galite skųstis Valstybinei duomenų apsaugos inspekcijai (vdai.lrv.lt). Duomenų pateikimas el. paštu neprivalomas, bet be kontakto ar klausimo aprašymo gali nepavykti atsakyti.']]
    ]},
    cookies:{title:'Katalogo slapukai ir vietinė saugykla',intro:mode,sections:[
      ['Naršyklės saugykla',['Sąsaja naudoja vietinę saugyklą kalbai, paieškai ir rodymo pasirinkimams. Ankstesnio apsilankymo duomenys gali likti naršyklėje, kol juos išvalysite.']],
      ['Prisijungimas',['Nauji prisijungimai blokuojami. Pilnos sistemos rentinorbit_session slapukas skirtas prisijungimui ir turi iki 14 dienų galiojimą; ankstesnis slapukas gali likti naršyklėje. Naujos rezervacijos ir mokėjimai nepradedami.']],
      ['Išoriniai ištekliai',['Naudojami Leaflet ištekliai iš unpkg.com; žemėlapis gali kreiptis į OpenStreetMap. Katalogo pagrindinio HTML Google Fonts nuorodos pašalintos. Reklaminės analitikos įjungimas nėra šio katalogo paleidimo dalis.']],
      ['Valdymas',['Svetainės duomenis galima išvalyti naršyklės nustatymuose; tuomet kalbą ir kitus pasirinkimus reikės nustatyti iš naujo.']]
    ]},
    fees:{title:'Katalogo kainos ir mokesčiai',intro:mode,sections:[
      ['Katalogo peržiūra',['RentInOrbit už katalogo peržiūrą mokesčio nerenka. Nuomos, užstato ir platformos komisinio apmokėti negalima.']],
      ['Skelbimų kainos',['Skelbimų kainos yra informacinės. Skelbimo peržiūra nesukuria užsakymo ar prievolės mokėti. 15 procentų komisinis ir atšaukimo bei pinigų grąžinimo taisyklės šiame etape netaikomi.']],
      ['Patvirtinta būsimos pilnos platformos kainodara',['Naujoms rezervacijoms numatytas 15 % platformos komisinis ir 85 % nuomotojo dalis. Stripe apdorojimo, Connect ir banko išmokų kaštus dengs RentInOrbit; jie papildomai nebus atskaitomi iš nuomotojo dalies. Šis pasirinkimas neįjungia rezervacijų ar mokėjimų kataloge.']],
      ['Kontaktas',[contact]]
    ]},
    help:{title:'Katalogo pagalba',intro:mode,sections:[
      ['Kaip naudotis?',['Peržiūrėkite skelbimus ir naudokite paieškos filtrus. Tuščias sąrašas reiškia, kad šiuo metu nėra viešų patvirtintų skelbimų arba jie neatitinka filtrų.']],
      ['Kaip susisiekti?',[contact,'Norėdami pasiūlyti daiktą būsimam katalogui ar pranešti apie problemą, parašykite el. paštu. Laiškas savaime nereiškia skelbimo paskelbimo ar nuomos patvirtinimo.']]
    ]}
  };
  if(publicListingIntake){
    pages.terms.sections.splice(2,0,['Paskyros ir skelbimų moderavimas',[
      'Nuomotojas pateikia teisingą informaciją ir nuotraukas, kurias turi teisę skelbti. Skelbimas viešinamas po administratoriaus peržiūros. Apie atmetimo priežastį informuojame paskyroje. Dėl sprendimo peržiūros arba neteisėto turinio rašykite info@rentinorbit.com.',
      'Kataloge negalima skelbti neteisėtų, nesaugių ar klaidinančiai aprašytų daiktų. Kaina informacinė. Skelbimo pateikimas ir paskyros naudojimas šiame etape nemokami.'
    ]]);
    pages.privacy.intro=mode;
    pages.privacy.sections[1][1].push('Paskyrai tvarkome el. paštą, slaptažodžio maišą ir naudotojo pasirinktus profilio duomenis. Skelbimui tvarkome pateiktą aprašą, vietovę, kainas, nuotraukas ir moderavimo įrašus. Pagrindas – paskyros ir skelbimų paslaugos vykdymas bei veiksmai jūsų prašymu prieš sutartį. Moderuojant turinį ir saugant svetainę remiamės teisėtu interesu, o vykdydami privalomus reikalavimus – teisine prievole. Patvirtinto skelbimo turinys skelbiamas viešai. Verslininko duomenys rodomi tiek, kiek taikoma pagal teisės aktus ir skelbimo pateikimo tvarką.');
    pages.privacy.sections[2][1][0]='Svetainę talpina Railway (JAV, iad). Operacinius laiškus siunčia Resend. Užklausoms naudojama Zoho ES pašto dėžutė. Domeną ir DNS administruoja Porkbun. Katalogas nesiunčia mokėjimų ar nuomotojo tapatybės duomenų į Stripe.';
    pages.privacy.sections[3][1].push('Neaktyvią paskyrą peržiūrime po 24 mėnesių ir suteikiame 30 dienų atsakyti į pranešimą. Uždarius paskyrą, neprivalomus profilio duomenis numatome pašalinti arba nuasmeninti per 30 dienų. Pašalintų arba atmestų skelbimų duomenis ir nesusietas nuotraukas peržiūrime po 90 dienų. Gali būti taikomos privalomo saugojimo ir dokumentuoto ginčo išimtys.');
    pages.cookies.sections[1][1][0]='Prisijungimui naudojamas būtinas rentinorbit_session slapukas, galiojantis iki 14 dienų. Rezervacijos ir mokėjimai išjungti.';
    pages.help.sections[1][1][1]='Daiktą galite pateikti moderuoti prisijungę prie nuomotojo paskyros.';
  }
  return pages[key]||pages.terms;
}

function renderPolicyPage(lang,key,preview=false){
  const approved=process.env.LEGAL_COMMERCIAL_TERMS_PUBLICATION_APPROVED==='true';
  const page=!preview&&(catalogOnly||publicListingIntake)?catalogDocument(key):fullPlatformPolicy(getPolicyPage(lang,key),{key,lang});
  const complaintTitle={lt:'Skundų nagrinėjimas',en:'Handling complaints',es:'Gestión de reclamaciones',de:'Beschwerdebearbeitung',ru:'Рассмотрение жалоб'}[lang];
  const complaintLinks=approved&&key==='terms'&&(!catalogOnly&&!publicListingIntake||preview)
    ? '<p><a href="https://vvtat.lrv.lt/lt/kaip-pateikti-prasyma/">VVTAT</a> · <a href="https://www.vtis.lt/">VTIS</a></p>' : '';
  const sections=(page.sections||[]).map(([title,paras])=>`<section class="policy-section"><h2>${escapeEmailHtml(title)}</h2>${paras.map(p=>`<p>${escapeEmailHtml(p)}</p>`).join('')}${title===complaintTitle?complaintLinks:''}${title===page.withdrawalForm?.title?`<p><a href="/contract-withdrawal?lang=${encodeURIComponent(lang)}">${escapeEmailHtml(page.withdrawalForm.label)}</a></p>`:''}</section>`).join('');
  const stagingSource={
    lt:['Staging versija','Šis tekstas yra informacinis produkto juodraštis. Prieš viešą komercinį paleidimą jį turi peržiūrėti teisės ir apskaitos specialistai.'],
    en:['Staging draft','This is a product-information draft. It must receive appropriate legal and accounting review before public commercial launch.'],
    es:['Borrador de staging','Este texto es un borrador informativo y debe ser revisado por profesionales jurídicos y contables antes del lanzamiento comercial.'],
    de:['Staging-Entwurf','Dieser Text ist ein Informationsentwurf und muss vor dem kommerziellen Start rechtlich und steuerlich geprüft werden.'],
    ru:['Черновик staging','Это информационный черновик, который до коммерческого запуска должен пройти юридическую и бухгалтерскую проверку.']
  }[lang]||['Staging draft','Professional legal review required before public launch.'];
  const stageNote=publicListingIntake?'':catalogOnly?`<aside class="staging-note"><b>Rengiama viešam katalogui</b><p>Operatoriaus rekvizitai ir saugojimo tvarka patvirtinti. Zoho duomenų tvarkymo priedas pasirašytas. Viešas paleidimas laukia galutinės privatumo dokumentų peržiūros. Kontaktas: info@rentinorbit.com.</p></aside>`:process.env.RENTINORBIT_STAGING==='true'?`<aside class="staging-note"><b>${escapeEmailHtml(stagingSource[0])}</b><p>${escapeEmailHtml(stagingSource[1])}</p></aside>`:'';
  return `<article class="legal-page policy-page"><div class="eyebrow">RENTINORBIT</div><h1>${escapeEmailHtml(page.title)}</h1><p class="legal-lead">${escapeEmailHtml(page.intro)}</p>${sections}${stageNote}<p><a class="secondary" href="/">← RentInOrbit</a></p></article>`;
}

app.get('/help',(req,res)=>{
  if(publicListingIntake){
    markPublicCatalogHtml(req,res,'/help');
    const lang=pageLanguage(req);
    const [title,intro,find,findText,list,listText,support,supportText]=PUBLIC_LISTING_HELP[lang]||PUBLIC_LISTING_HELP.lt;
    const body=`<article class="legal-page help-center"><h1>${escapeEmailHtml(title)}</h1><p class="legal-lead">${escapeEmailHtml(intro)}</p><section class="help-group" id="renters"><h2>${escapeEmailHtml(find)}</h2><p>${escapeEmailHtml(findText)}</p></section><section class="help-group" id="suppliers"><h2>${escapeEmailHtml(list)}</h2><p>${escapeEmailHtml(listText)}</p></section><section class="help-contact" id="safety"><h2>${escapeEmailHtml(support)}</h2><p>${escapeEmailHtml(supportText)}</p></section><p><a class="secondary" href="/">← RentInOrbit</a></p></article>`;
    return res.type('html').send(pageShell({req,title:title+' | RentInOrbit',description:intro,body,canonicalPath:'/help'}));
  }
  if(catalogOnly){req.query.lang='lt';const page=catalogDocument('help');return res.type('html').send(pageShell({req,title:page.title+' | RentInOrbit',description:page.intro,body:renderPolicyPage('lt','help'),canonicalPath:'/help'}));}
  const lang=pageLanguage(req),c=HELP_CENTER_COPY[lang]||HELP_CENTER_COPY.en;
  res.type('html').send(pageShell({req,title:`${c.pageTitle} | RentInOrbit`,description:c.intro,body:renderHelpPage(lang),canonicalPath:'/help'}));
});
function commercialTermsPreviewAllowed(){
  return publicListingIntake&&!catalogOnly&&!commercialRuntime&&
    process.env.STRIPE_MODE!=='live'&&process.env.COMMISSION_ISSUANCE_ENABLED!=='true'&&
    process.env.LEGAL_COMMERCIAL_TERMS_PUBLICATION_APPROVED==='true';
}

app.get('/terms/commercial-preview',(req,res)=>{
  res.set({'Cache-Control':'no-store','X-Robots-Tag':'noindex'});
  if(!commercialTermsPreviewAllowed()) return res.status(404).end();
  const lang=pageLanguage(req),page=getPolicyPage(lang,'terms');
  const notice={
    lt:'Komercinių taisyklių peržiūra. Rezervacijos ir mokėjimai dar išjungti.',
    en:'Commercial terms preview. Bookings and payments are disabled.',
    es:'Vista previa de las condiciones comerciales. Las reservas y los pagos están desactivados.',
    de:'Vorschau der Geschäftsbedingungen. Buchungen und Zahlungen sind deaktiviert.',
    ru:'Предварительный просмотр условий. Бронирования и платежи отключены.'
  }[lang];
  res.type('html').send(pageShell({req,title:page.title+' | RentInOrbit',description:notice,
    body:'<p class="staging-note">'+escapeEmailHtml(notice)+'</p>'+renderPolicyPage(lang,'terms',true),
    canonicalPath:'/terms/commercial-preview'}));
});

for(const [pathName,key] of [['/terms','terms'],['/privacy','privacy'],['/cookies','cookies'],['/fees','fees']]){
  app.get(pathName,(req,res)=>{
    if(publicListingIntake)markPublicCatalogHtml(req,res,pathName);
    if(catalogOnly||publicListingIntake)req.query.lang='lt';
    const lang=pageLanguage(req),page=(catalogOnly||publicListingIntake)?catalogDocument(key):getPolicyPage(lang,key);
    res.type('html').send(pageShell({req,title:`${page.title} | RentInOrbit`,description:page.intro,body:renderPolicyPage(lang,key)+(key==='terms'&&commercialTermsPreviewAllowed()?'<p class="legal-page"><a href="/terms/commercial-preview?lang=lt">Komercinių taisyklių peržiūra</a></p>':''),canonicalPath:pathName}));
  });
}


function bookingRequestHash(body){
 const stable={listingId:Number(body?.listingId||0),startDate:String(body?.startDate||''),endDate:String(body?.endDate||''),quantity:Number(body?.quantity||1),customerEmail:String(body?.customerEmail||'').trim().toLowerCase(),fulfillment:String(body?.fulfillment||body?.deliveryMethod||'')};
 return crypto.createHash('sha256').update(JSON.stringify(stable)).digest('hex');
}
function requireLivePair(kind){
  return (req,res,next)=>{
    if(stripeMode!=='live'&&commercialRuntime?.mode!=='live')return next();
    try{
      if(stripeMode!=='live'||commercialRuntime?.mode!=='live')throw Error('LIVE_MODE_MISMATCH');
      if(kind==='listing')commercialRuntime.assertPilotListing(req.body?.listingId,{start:true,session:sessionUser(req)??null});
      else commercialRuntime.assertPilotBooking(req.body?.bookingId,sessionUser(req)??null);
    }catch{
      return res.status(409).json({code:'COMMERCIAL_LIVE_PAIR_REQUIRED',error:'Šiam skelbimui mokėjimai dar neįjungti.'});
    }
    return next();
  };
}

function bookingIdempotency(req,res,next){
 const key=String(req.get('idempotency-key')||'').trim();
 if(!key)return next();
 if(key.length<12||key.length>160)return res.status(400).json({error:'Invalid idempotency key'});
 const hash=bookingRequestHash(req.body), state=beginBookingIdempotency(key,hash);
 if(state.state==='conflict')return res.status(409).json({error:'Idempotency key was already used for a different booking'});
 if(state.state==='replay')return res.status(200).json({...state.response,idempotentReplay:true});
 if(state.state==='in_progress'){res.setHeader('Retry-After','2');return res.status(409).json({error:'Booking request is already processing',retryable:true});}
 const original=res.json.bind(res);
 res.json=(payload)=>{
   try{
     if(res.statusCode>=200&&res.statusCode<300) completeBookingIdempotency(key,hash,payload);
     else releaseBookingIdempotency(key,hash);
   }catch(e){ console.warn('Booking idempotency finalization failed',e.message); }
   return original(payload);
 };
 res.on('close',()=>{
   if(!res.writableEnded){
     try{ releaseBookingIdempotency(key,hash); }catch(e){ console.warn('Booking idempotency disconnect cleanup failed',e.message); }
   }
 });
 next();
}

// JSON routes after webhook raw parser.
app.use(express.json({ limit: '15mb' }));




const APP_VERSION=runtimeConfig.appVersion;

function platformDiagnostics(){
  const databaseCheck=checkDatabase();
  return {
    ok:databaseCheck.ok,
    service:'rentinorbit-marketplace',
    version:APP_VERSION,
    database:databaseCheck.ok?'ok':'error',
    migrationVersion:databaseCheck.migrationVersion,
    stripe:stripe ? 'configured' : 'not_configured',
    environment:process.env.NODE_ENV || 'development',
    timestamp:new Date().toISOString()
  };
}


function databaseBackupStatus(){
  const required=Boolean(runtimeConfig.deployment&&String(process.env.RENTINORBIT_STAGING||'').trim()!=='true');
  const enabled=String(process.env.DB_BACKUP_ENABLED||'').trim().toLowerCase()==='true';
  const maxAgeHours=Math.max(1,Math.min(168,Number(process.env.DB_BACKUP_MAX_AGE_HOURS)||30));
  const defaultEvidence=path.join(path.dirname(runtimeConfig.database.path),'backups','last-verified-backup.json');
  const evidencePath=String(process.env.DB_BACKUP_EVIDENCE_PATH||defaultEvidence);
  let verifiedAt=null,integrity=null,ageHours=null,evidenceValid=false,restoreVerified=false,restoreVerifiedAt=null;
  try{
    const evidence=JSON.parse(fs.readFileSync(evidencePath,'utf8'));
    verifiedAt=String(evidence.verifiedAt||'');integrity=String(evidence.integrity||'');
    const ts=new Date(verifiedAt).getTime();
    if(Number.isFinite(ts)){ageHours=(Date.now()-ts)/3600000;evidenceValid=evidence.ok===true&&integrity==='ok'&&ageHours>=0&&ageHours<=maxAgeHours;}
    // Proof is published only after the downloaded backup passes an isolated
    // SQLite restore. It must match this exact backup, not an older one.
    const proofPath=path.join(path.dirname(path.resolve(evidencePath)),'last-restored-backup.json');
    const proof=JSON.parse(fs.readFileSync(proofPath,'utf8'));
    restoreVerifiedAt=String(proof.restoreVerifiedAt||'');
    const restoreTs=new Date(restoreVerifiedAt).getTime();
    restoreVerified=proof.ok===true&&proof.integrity==='ok'&&
      proof.backupKey===evidence.backupKey&&proof.backupFile===evidence.backupFile&&
      proof.storage===evidence.storage&&Number(proof.bytes)===Number(evidence.bytes)&&
      /^[a-f0-9]{64}$/.test(String(evidence.sha256||''))&&proof.sha256===evidence.sha256&&
      Number.isFinite(restoreTs)&&restoreTs>=ts&&restoreTs<=Date.now()&&
      Number(proof.tableCount)>=1&&Number(proof.migrationVersion)>=1;
  }catch{}
  return {required,enabled,evidenceValid,restoreVerified,restoreVerifiedAt:restoreVerifiedAt||null,verifiedAt:verifiedAt||null,ageHours:ageHours==null?null:Number(ageHours.toFixed(2)),maxAgeHours};
}

function launchGate(){
  const report=productionConfigReport();
  const storage=productionStorageReport();
  const database=checkDatabase();
  const backup=databaseBackupStatus();
  const checks=[...report.checks.map(({id,required,ready})=>({id,required,ready})),...storage.checks.map(({id,required,ready})=>({id,required,ready})),{id:'database_connection',required:true,ready:database.ok},{id:'database_migration',required:true,ready:database.migrationVersion>=REQUIRED_SCHEMA_VERSION},{id:'database_backup_enabled',required:backup.required,ready:backup.enabled},{id:'database_backup_recent_verified',required:backup.required,ready:backup.enabled&&backup.evidenceValid},{id:'database_backup_restore_verified',required:backup.required,ready:backup.enabled&&backup.evidenceValid&&backup.restoreVerified},{id:'accepting_traffic',required:true,ready:!shuttingDown}];
  const blocking=checks.filter(x=>x.required&&!x.ready).map(x=>x.id);
  return {ready:blocking.length===0,production:report.production,deployment:report.deployment,checks,blocking,database:{driver:database.driver,source:database.source,persistent:database.persistent,volumeConfigured:storage.database.volumeConfigured,migrationVersion:database.migrationVersion,backup},stripe:report.stripe,email:report.email,maps:report.maps,notifications:report.notifications};
}

app.get('/api/launch-readiness',(req,res)=>{
  const gate=launchGate();
  res.setHeader('Cache-Control','no-store, private');
  res.status(gate.ready?200:503).json(gate);
});

app.get('/api/runtime-config',(req,res)=>{
  res.setHeader('Cache-Control',listingIntakeOnly?'private, no-store':'public, max-age=300');
  res.json({
    version:APP_VERSION,
    paymentsConfigured:Boolean(stripe),
    transactionalEmailConfigured:Boolean(process.env.EMAIL_PROVIDER && process.env.EMAIL_FROM),
    supportEmail:process.env.SUPPORT_EMAIL || null
  });
});

app.get('/api/health', (req,res)=>{
  const diagnostics=platformDiagnostics();
  res.setHeader('Cache-Control','no-store');
  const gate=launchGate();
  res.status(diagnostics.ok?200:503).json({
    ok:diagnostics.ok,
    ready:gate.ready,
    service:diagnostics.service,
    version:diagnostics.version
  });
});



function requireEmailWorker(req,res,next){
  const expected=String(process.env.EMAIL_WORKER_TOKEN||'');
  const supplied=String(req.get('authorization')||'').replace(/^Bearer\s+/i,'');
  if(!expected || !supplied || supplied.length!==expected.length ||
     !crypto.timingSafeEqual(Buffer.from(supplied),Buffer.from(expected))){
    return res.status(401).json({error:'Unauthorized'});
  }
  next();
}

app.post('/api/internal/email-outbox/claim', requireEmailWorker, (req,res)=>{
  const limit=Math.max(1,Math.min(100,Number(req.body?.limit)||20));
  const maxAttempts=Math.max(1,Math.min(20,Number(process.env.EMAIL_MAX_ATTEMPTS)||5));
  res.setHeader('Cache-Control','no-store, private');
  res.json({items:claimTransactionalEmails({limit,maxAttempts})});
});
app.post('/api/internal/email-outbox/:id/sent', requireEmailWorker, (req,res)=>{
  res.setHeader('Cache-Control','no-store, private');
  if(!completeTransactionalEmail(req.params.id)) return res.status(404).json({error:'Message not found'});
  res.json({ok:true});
});
app.post('/api/internal/email-outbox/:id/failed', requireEmailWorker, (req,res)=>{
  const maxAttempts=Math.max(1,Math.min(20,Number(process.env.EMAIL_MAX_ATTEMPTS)||5));
  res.setHeader('Cache-Control','no-store, private');
  if(!failTransactionalEmail(req.params.id,req.body?.error,{maxAttempts})) return res.status(404).json({error:'Message not found'});
  res.json({ok:true});
});

app.get('/api/admin/email-preview/:id', requireRole('admin'), (req,res)=>{
  const id=Number(req.params.id);
  const item=listEmailOutbox(200).find(row=>Number(row.id)===id);
  if(!item) return res.status(404).send('Email not found');
  const key=item.templateKey||item.type||'';
  if(!key.startsWith('booking_') && !['supplier_booking_received','supplier_activation','supplier_freshness','supplier_response_reminder'].includes(key)) return res.status(400).send('Preview unavailable');
  let payload={}; try{payload=typeof item.payload==='string'?JSON.parse(item.payload):item.payload||{};}catch{}
  res.setHeader('Cache-Control','no-store, private');
  res.type('html').send(
    key==='supplier_booking_received' ? renderSupplierBookingReceivedEmail(payload) :
    key==='supplier_activation' ? renderSupplierActivationEmail(payload) :
    key==='supplier_freshness' ? renderSupplierFreshnessEmail(payload) :
    key==='supplier_response_reminder' ? renderSupplierResponseReminderEmail(payload) :
    key==='booking_received' ? renderBookingReceivedEmail(payload) :
    renderBookingStatusEmail(payload)
  );
});

app.get('/api/admin/email-outbox', requireRole('admin'), (req,res)=>{
  const limit=Math.max(1,Math.min(200,Number(req.query.limit)||100));
  res.setHeader('Cache-Control','no-store, private');
  res.json({deliveryMode:process.env.EMAIL_DELIVERY_MODE||'outbox',items:listEmailOutbox(limit)});
});


/* SF_LEDGER_V286_ADMIN_DRAFT_API
 * All routes are restricted to staging admins. No issued invoices or email side effects.
 */


installTestCommissionExamples(app,{enabled:()=>privateTestRequested()&&stripeMode==='test',requireRole});
const ownedCommissionDocuments=installSupplierCommissionDocuments(app,{enabled:()=>privateTestRequested()&&stripeMode==='test',requireRole,db});
process.once('exit',()=>ownedCommissionDocuments.cleanup());
installIssuedCommissionDocuments(app,{enabled:()=>!listingIntakeOnly&&issuedDeliveryEnabled(process.env),requireRole,getDb:()=>db});
app.get('/api/supplier/accounting/documents',requireRole('supplier'),(req,res)=>{
 if(process.env.RENTINORBIT_STAGING!=='true')return res.status(404).end();
 res.setHeader('Cache-Control','no-store, private');
 res.json({automatedIssuance:false,documents:listAccountingRecipientDrafts(req.appUser.email)});
});
app.get('/api/supplier/accounting/documents/:id.pdf',requireRole('supplier'),async(req,res)=>{
 if(process.env.RENTINORBIT_STAGING!=='true')return res.status(404).end();
 const doc=listAccountingRecipientDrafts(req.appUser.email).find(d=>d.id===Number(req.params.id));
 if(!doc)return res.status(404).end();
 try{
  const pdf=await renderTestInvoicePdf(doc,{issuer:invoiceOperatorProfile(),recipientName:req.appUser.email});
  res.setHeader('Cache-Control','no-store, private');
  res.setHeader('Content-Disposition','attachment; filename="rentinorbit-test-commission-draft.pdf"');
  res.type('application/pdf').send(pdf);
 }catch(err){console.warn(JSON.stringify({type:'invoice_recipient_pdf_error',error:safeOperationalError(err)}));res.status(500).json({error:'Invoice TEST PDF unavailable'});}
});

app.get('/api/supplier/accounting/profile',requireRole('supplier'),(req,res)=>{
 res.setHeader('Cache-Control','no-store, private');
 const profile=getAccountingSupplierProfile(req.appUser.email);
 res.json({profile,reviewed:profile?.reviewed===1,
   notice:'Sąskaitų automatinis išrašymas nuomotojo vardu dar neįjungtas; tapatybės patikra nėra SF išrašymo įgaliojimų patvirtinimas.'});
});
app.put('/api/supplier/accounting/profile',
 requireRole('supplier'),simpleRateLimit({windowMs:15*60*1000,max:12,keyPrefix:'supplier-invoice-profile'}),(req,res)=>{
 res.setHeader('Cache-Control','no-store, private');
 try{
  if(!req.body||typeof req.body!=='object'||Array.isArray(req.body))return res.status(400).json({error:'Invalid profile'});
  const profile=saveAccountingSupplierProfile(req.appUser.email,req.body);
  res.json({profile,reviewed:false,automaticInvoicing:false});
 }catch(err){res.status(400).json({error:String(err.message||'Invalid profile').slice(0,180)});}
});



/* V292: read-only admin/supplier preflight. Never accepts caller-provided invoice amounts. */
function trustedRentalInvoicePreflight(bookingId){
 const booking=getRentalBookingById(String(bookingId||''));
 if(!booking)return null;
 const listing=getRentalListing(booking.listingId);
 const supplierEmail=String(listing?.ownerEmail||'').trim().toLowerCase();
 const assessment=assessRentalInvoicePreflight({
  booking,listing,
  profile:getAccountingSupplierProfile(supplierEmail),
  mandate:getAccountingInvoiceMandate(supplierEmail),
  terms:invoiceDelegationTerms(),
  hasOpenDispute:hasStripeRentalDisputeHold(db,bookingId)||!!db.prepare("SELECT 1 FROM rental_disputes WHERE booking_id=? AND status='open' LIMIT 1").get(booking.bookingId)
 });
 try{const tax=operatorTaxProfile();return {...assessment,issuerPlan:invoiceIssuerPlan({booking,listing,profile:getAccountingSupplierProfile(supplierEmail),operatorVatMode:tax.vatMode,foreignServicesVatReviewRequired:tax.foreignServicesVatReviewRequired})};}
 catch{return {...assessment,issuerPlan:null,issuerPlanBlocker:'ACCOUNTING_SNAPSHOT_REVIEW_REQUIRED'};}
}
app.get('/api/admin/accounting/bookings/:bookingId/invoice-preflight',requireRole('admin'),(req,res)=>{
 if(process.env.RENTINORBIT_STAGING!=='true')return res.status(404).end();
 const preflight=trustedRentalInvoicePreflight(req.params.bookingId);
 if(!preflight)return res.status(404).json({error:'Booking not found'});
 res.setHeader('Cache-Control','no-store, private');
 res.json(preflight);
});
app.get('/api/supplier/accounting/bookings/:bookingId/invoice-preflight',requireRole('supplier'),(req,res)=>{
 if(process.env.RENTINORBIT_STAGING!=='true')return res.status(404).end();
 if(!canSupplierManageBooking(req.appUser,req.params.bookingId))return res.status(404).end();
 const preflight=trustedRentalInvoicePreflight(req.params.bookingId);
 if(!preflight)return res.status(404).end();
 res.setHeader('Cache-Control','no-store, private');
 res.json(preflight);
});

/* V291: Two-sided delegated invoice authority, TEST-only. No fiscal issuance. */
app.get('/api/supplier/accounting/delegation',requireRole('supplier'),(req,res)=>{
 if(process.env.RENTINORBIT_STAGING!=='true')return res.status(404).end();
 res.setHeader('Cache-Control','no-store, private');
 res.json({terms:invoiceDelegationTerms(),mandate:getAccountingInvoiceMandate(req.appUser.email),
  authority:invoiceIssuanceAuthorityStatus(req.appUser.email)});
});
app.post('/api/supplier/accounting/delegation/accept',
 requireRole('supplier'),simpleRateLimit({windowMs:15*60*1000,max:8,keyPrefix:'invoice-delegation-accept'}),(req,res)=>{
 if(process.env.RENTINORBIT_STAGING!=='true'||process.env.STRIPE_MODE!=='test')return res.status(404).end();
 if(req.body?.explicitConsent!==true)return res.status(400).json({error:'Supplier explicit consent required'});
 try{
  const mandate=acceptAccountingInvoiceMandate({supplierEmail:req.appUser.email,actorUserId:req.appUser.userId,
   version:req.body?.version,termsDigest:req.body?.termsDigest});
  res.setHeader('Cache-Control','no-store, private');
  res.json({mandate,realInvoiceIssuanceEnabled:false});
 }catch(err){res.status(409).json({error:String(err.message||'Delegation unavailable').slice(0,180)});}
});
app.post('/api/supplier/accounting/delegation/revoke',
 requireRole('supplier'),simpleRateLimit({windowMs:15*60*1000,max:8,keyPrefix:'invoice-delegation-revoke'}),(req,res)=>{
 if(process.env.RENTINORBIT_STAGING!=='true')return res.status(404).end();
 try{
  const mandate=revokeAccountingInvoiceMandate({supplierEmail:req.appUser.email,actorUserId:req.appUser.userId});
  res.setHeader('Cache-Control','no-store, private');
  res.json({mandate,realInvoiceIssuanceEnabled:false});
 }catch(err){res.status(409).json({error:String(err.message||'Delegation unavailable').slice(0,180)});}
});
app.get('/api/admin/accounting/delegations/:email',requireRole('admin'),(req,res)=>{
 if(process.env.RENTINORBIT_STAGING!=='true')return res.status(404).end();
 res.setHeader('Cache-Control','no-store, private');
 res.json({mandate:getAccountingInvoiceMandate(req.params.email),
   audit:listAccountingInvoiceMandateAudit(req.params.email),authority:invoiceIssuanceAuthorityStatus(req.params.email)});
});
app.post('/api/admin/accounting/delegations/:email/review',
 requireRole('admin'),simpleRateLimit({windowMs:15*60*1000,max:12,keyPrefix:'invoice-delegation-review'}),(req,res)=>{
 if(process.env.RENTINORBIT_STAGING!=='true'||process.env.STRIPE_MODE!=='test')return res.status(404).end();
 if(req.body?.confirmEvidenceReviewed!==true)return res.status(400).json({error:'Independent legal evidence review required'});
 try{
  const mandate=reviewAccountingInvoiceMandate({supplierEmail:req.params.email,adminUserId:req.appUser.userId,
   decision:req.body?.decision,evidenceReference:req.body?.evidenceReference,reason:req.body?.reason});
  res.setHeader('Cache-Control','no-store, private');
  res.json({mandate,realInvoiceIssuanceEnabled:false});
 }catch(err){res.status(409).json({error:String(err.message||'Delegation review unavailable').slice(0,180)});}
});

/* B2B_ACCOUNTING_REVIEW_V288: admin-only, staging-only, explicit evidence. */
app.get('/api/admin/accounting/supplier-profiles',requireRole('admin'),(req,res)=>{
 if(process.env.RENTINORBIT_STAGING!=='true')return res.status(404).end();
 res.setHeader('Cache-Control','no-store, private');
 res.json({profiles:listAccountingSupplierProfilesForReview({limit:req.query?.limit}),automaticInvoiceIssuance:false});
});
app.get('/api/admin/accounting/supplier-profiles/:email/audit',requireRole('admin'),(req,res)=>{
 if(process.env.RENTINORBIT_STAGING!=='true')return res.status(404).end();
 res.setHeader('Cache-Control','no-store, private');
 res.json({reviews:listAccountingSupplierReviewAudit(req.params.email)});
});
app.post('/api/admin/accounting/supplier-profiles/:email/review',
 requireRole('admin'),simpleRateLimit({windowMs:15*60*1000,max:20,keyPrefix:'supplier-accounting-review'}),(req,res)=>{
 if(process.env.RENTINORBIT_STAGING!=='true')return res.status(404).end();
 res.setHeader('Cache-Control','no-store, private');
 if(req.body?.confirmEvidenceReviewed!==true)
  return res.status(400).json({error:'Independent identity review confirmation required'});
 try{
  const result=reviewAccountingSupplierProfile({
   supplierEmail:req.params.email,
   reviewerUserId:req.appUser.userId,
   decision:req.body?.decision,
   evidenceReference:req.body?.evidenceReference,
   reviewNote:req.body?.reviewNote
  });
  res.json({result,realInvoiceIssuanceEnabled:false,companyRenterReviewGate:'evaluates supplier business status'});
 }catch(err){res.status(400).json({error:String(err?.message||'Review invalid').slice(0,180)});}
});


/* Invoice delivery previews are NOT real emails; never submitted to email_outbox. */
app.get('/api/admin/accounting/delivery-previews',requireRole('admin'),(req,res)=>{
 if(process.env.RENTINORBIT_STAGING!=='true')return res.status(404).end();
 res.setHeader('Cache-Control','no-store, private');
 res.json({mode:'preview_only',deliveryEnabled:false,items:listAccountingInvoiceDeliveryPreviews({limit:req.query?.limit})});
});
app.get('/api/supplier/accounting/delivery-previews',requireRole('supplier'),(req,res)=>{
 if(process.env.RENTINORBIT_STAGING!=='true')return res.status(404).end();
 res.setHeader('Cache-Control','no-store, private');
 res.json({mode:'preview_only',deliveryEnabled:false,items:listAccountingInvoiceDeliveryPreviews({recipientEmail:req.appUser.email})});
});
app.post('/api/admin/accounting/test-drafts/:id/prepare-delivery',
 requireRole('admin'),simpleRateLimit({windowMs:15*60*1000,max:12,keyPrefix:'invoice-preview'}),(req,res)=>{
 if(process.env.RENTINORBIT_STAGING!=='true'||process.env.STRIPE_MODE!=='test')return res.status(404).end();
 if(req.body?.acknowledgeSynthetic!==true)return res.status(400).json({error:'Explicit synthetic preview acknowledgement required'});
 const doc=listAccountingInvoiceDrafts({limit:100}).find(x=>x.id===Number(req.params.id));
 if(!doc||!doc.document_key.startsWith('TEST-'))return res.status(404).end();
 if(doc.booking_id&&hasStripeRentalDisputeHold(db,doc.booking_id))
   return res.status(409).json({code:'STRIPE_DISPUTE_RECONCILIATION_REQUIRED'});
 try{
   const result=scheduleAccountingInvoicePreview({documentKey:doc.document_key,recipientEmail:doc.recipient_key});
   res.setHeader('Cache-Control','no-store, private');
   res.status(200).json({deliveryPreview:result,realEmailSent:false,mode:'preview_only'});
 }catch(err){res.status(409).json({error:String(err?.message||'Preview preparation failed').slice(0,180)});}
});

app.get('/api/admin/accounting/invoices',requireRole('admin'),(req,res)=>{
  res.setHeader('Cache-Control','no-store, private');
  if(process.env.RENTINORBIT_STAGING!=='true')return res.status(404).json({error:'Not found'});
  const limit=Math.max(1,Math.min(100,Number(req.query?.limit)||50));
  res.json({summary:accountingInvoiceSummary(),documents:listAccountingInvoiceDrafts({limit})});
});

const safeInvoiceText=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeInvoiceCsv=value=>{
 const str=String(value??'');
 const protectedValue=/^[\s]*[=+\-@]/.test(str)?"'"+str:str;
 return '"'+protectedValue.replaceAll('"','""')+'"';
};


app.get('/api/admin/accounting/expenses',requireRole('admin'),(req,res)=>{
 if(process.env.RENTINORBIT_STAGING!=='true')return res.status(404).end();
 res.setHeader('Cache-Control','no-store, private');
 res.json({vatAssessment:'pending_review',items:listAccountingExpenses({limit:req.query?.limit})});
});
app.post('/api/admin/accounting/expenses/test',requireRole('admin'),(req,res)=>{
 if(process.env.RENTINORBIT_STAGING!=='true'||process.env.STRIPE_MODE!=='test')return res.status(404).end();
 if(req.body?.acknowledgeSynthetic!==true)return res.status(400).json({error:'Explicit synthetic acknowledgement required'});
 try{
  const row=addAccountingExpenseDraft(req.body);
  res.setHeader('Cache-Control','no-store, private');
  res.status(201).json({expense:row,realExpensesEnabled:false});
 }catch(err){res.status(400).json({error:String(err.message||'Invalid expense').slice(0,180)});}
});
app.get('/api/admin/accounting/expenses.csv',requireRole('admin'),(req,res)=>{
 if(process.env.RENTINORBIT_STAGING!=='true')return res.status(404).end();
 const keys=['record_key','supplier_name','supplier_country','category','invoice_date','currency',
  'gross_amount_cents','expense_owner','vat_review_status','reverse_charge_assessed','source_reference'];
 const csv=[keys.join(','),...listAccountingExpenses({limit:200}).map(row=>keys.map(k=>safeInvoiceCsv(row[k])).join(','))].join('\r\n');
 res.setHeader('Cache-Control','no-store, private');
 res.setHeader('Content-Disposition','attachment; filename="rentinorbit-iv-test-expenses.csv"');
 res.type('text/csv; charset=utf-8').send('\ufeff'+csv);
});

app.get('/api/admin/accounting',requireRole('admin'),(req,res)=>{
 if(process.env.RENTINORBIT_STAGING!=='true')return res.status(404).end();
 const documents=listAccountingInvoiceDrafts({limit:100});
 const deliveryPreviews=listAccountingInvoiceDeliveryPreviews({limit:100});
 const deliveryByDocumentId=new Map(deliveryPreviews.map(p=>[Number(p.documentId),p.status]));
 const trs=documents.map(d=>{
   const id=Number(d.id);
   const cols=[d.id,d.document_key,d.kind,d.status,(d.amount_cents/100).toFixed(2)+' EUR',d.created_at];
   const deliveryStatus=deliveryByDocumentId.get(id)||'nesuplanuota';
   return '<tr>'+cols.map(value=>'<td>'+safeInvoiceText(value)+'</td>').join('')+
      '<td>'+safeInvoiceText(deliveryStatus)+'</td>'+
      '<td><a href="/api/admin/accounting/test-drafts/'+id+'.pdf">PDF TEST</a> · '+
      '<a href="/api/admin/accounting/test-drafts/'+id+'/email-preview">Laiško peržiūra</a></td></tr>';
 }).join('');
 const page='<!doctype html><html lang="lt"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+
 '<title>RentInOrbit – SF registras (TEST)</title>'+
 '<style>body{font:15px system-ui,sans-serif;color:#193149;padding:24px;max-width:1100px;margin:auto}'+
 'h1{color:#164cab}table{border-collapse:collapse;width:100%}th,td{padding:10px;border-bottom:1px solid #ccd6e2;text-align:left}'+
 'a{color:#164cab}small{color:#7a3445}.wrap{overflow-x:auto}</style></head><body>'+
 '<h1>RentInOrbit – SF TEST registras</h1>'+
 '<p><strong>Neišrašyti juodraščiai. Tikrų sąskaitų automatinis išrašymas išjungtas.</strong></p>'+
 '<p><a href="/api/admin/accounting/invoices.csv">Atsisiųsti CSV</a> · <a href="/api/admin/accounting/delivery-previews">Pristatymo peržiūrų įrašai</a></p>'+
 '<div class="wrap"><table><thead><tr><th>ID</th><th>Raktas</th><th>Tipas</th><th>Būsena</th>'+
 '<th>Suma</th><th>Data</th><th>Pristatymo būklė</th><th>Dokumentas</th></tr></thead><tbody>'+
 (trs||'<tr><td colspan="8">Kol kas nėra TEST dokumentų.</td></tr>')+
 '</tbody></table></div><p><small>TEST peržiūra nėra teisiškai galiojanti sąskaita faktūra.</small></p></body></html>';
 res.setHeader('Cache-Control','no-store, private');
 res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'");
 res.type('html').send(page);
});

app.get('/api/admin/accounting/invoices.csv',requireRole('admin'),(req,res)=>{
 if(process.env.RENTINORBIT_STAGING!=='true')return res.status(404).end();
 const rows=listAccountingInvoiceDrafts({limit:100});
 const keys=['id','document_key','kind','status','issuer_key','recipient_key','amount_cents','currency','tax_mode','invoice_number','created_at'];
 const csv=[keys.join(','),...rows.map(row=>keys.map(key=>safeInvoiceCsv(row[key])).join(','))].join('\r\n');
 res.setHeader('Cache-Control','no-store, private');
 res.setHeader('Content-Disposition','attachment; filename="rentinorbit-sf-test-register.csv"');
 res.type('text/csv; charset=utf-8').send('\ufeff'+csv);
});


app.post('/api/admin/accounting/test-drafts/:id/number',requireRole('admin'),(req,res)=>{
 if(process.env.RENTINORBIT_STAGING!=='true'||process.env.STRIPE_MODE!=='test')return res.status(404).end();
 if(req.body?.acknowledgeSynthetic!==true)return res.status(400).json({error:'Explicit synthetic acknowledgement required'});
 const row=listAccountingInvoiceDrafts({limit:100}).find(item=>item.id===Number(req.params.id));
 if(!row||!row.document_key.startsWith('TEST-'))return res.status(404).end();
 try{
  if(row.booking_id&&hasStripeRentalDisputeHold(db,row.booking_id))
    return res.status(409).json({code:'STRIPE_DISPUTE_RECONCILIATION_REQUIRED'});
  const numbered=issueAccountingSyntheticInvoice(row.document_key,{actor:'staging-admin'});
  res.setHeader('Cache-Control','no-store, private');
  res.status(200).json({document:numbered,realIssuanceEnabled:false});
 }catch(err){res.status(409).json({error:String(err?.message||'Synthetic numbering failed').slice(0,180)});}
});


app.get('/api/admin/accounting/test-drafts/:id/email-preview',requireRole('admin'),(req,res)=>{
 if(process.env.RENTINORBIT_STAGING!=='true')return res.status(404).end();
 const draft=listAccountingInvoiceDrafts({limit:100}).find(row=>row.id===Number(req.params.id));
 if(!draft || !draft.document_key.startsWith('TEST-'))return res.status(404).end();
 res.setHeader('Cache-Control','no-store, private');
 res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'");
 res.type('html').send(renderTestInvoiceEmailPreview(draft));
});

app.get('/api/admin/accounting/test-drafts/:id.pdf',requireRole('admin'),async(req,res)=>{
 if(process.env.RENTINORBIT_STAGING!=='true')return res.status(404).end();
 const row=listAccountingInvoiceDrafts({limit:100}).find(item=>item.id===Number(req.params.id));
 if(!row||!row.document_key.startsWith('TEST-'))return res.status(404).end();
 try{
  const pdf=await renderTestInvoicePdf(row,{issuer:invoiceOperatorProfile()});
  res.setHeader('Cache-Control','no-store, private');
  res.setHeader('Content-Disposition','attachment; filename="rentinorbit-sf-test-draft.pdf"');
  res.type('application/pdf').send(pdf);
 }catch(err){
  console.warn(JSON.stringify({type:'invoice_pdf_error',error:safeOperationalError(err)}));
  res.status(500).json({error:'Invoice TEST PDF unavailable'});
 }
});

app.get('/api/admin/accounting/test-drafts/:id/print',requireRole('admin'),(req,res)=>{
 if(process.env.RENTINORBIT_STAGING!=='true')return res.status(404).send('Not found');
 const row=listAccountingInvoiceDrafts({limit:100}).find(item=>item.id===Number(req.params.id));
 if(!row||!row.document_key.startsWith('TEST-'))return res.status(404).send('Not found');
 res.setHeader('Cache-Control','no-store, private');
 res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'");
 const amount=(row.amount_cents/100).toFixed(2);
 const issueName=safeInvoiceText(process.env.LEGAL_OPERATOR_NAME||'[operatoriaus rekvizitai dar nepatvirtinti]');
 const issueAddress=safeInvoiceText(process.env.LEGAL_OPERATOR_ADDRESS||'[VMI registruotas adresas įrašomas saugioje konfigūracijoje]');
 const invoiceHtml=`<!doctype html><html lang="lt"><head><meta charset="utf-8"><title>TEST – sąskaitos juodraštis</title>
 <style>body{font:16px system-ui,Arial,sans-serif;max-width:760px;margin:48px auto;color:#10223c;padding:0 20px}
 h1{font-size:28px}header{border-bottom:2px solid #164cab;padding-bottom:20px}
 .warn{background:#fff4da;padding:14px;font-weight:bold;margin-top:22px}
 table{width:100%;border-collapse:collapse;margin-top:32px}td,th{text-align:left;padding:12px;border-bottom:1px solid #ccc}
 td:last-child,th:last-child{text-align:right}@media print{body{margin:22px}.warn{border:1px solid #111}}</style></head>
 <body><header><strong>RentInOrbit</strong><h1>TEST – negaliojantis apskaitos dokumentas</h1></header>
 <div class="warn">DOKUMENTO JUODRAŠTIS. NE SĄSKAITA FAKTŪRA. NENAUDOTI APSKAITOJE.</div>
 <p>Juodraščio raktas: ${safeInvoiceText(row.document_key)}</p>
 <p>Išrašytojas: ${issueName}<br>Adresas: ${issueAddress}</p>
 <p>Gavėjas: ${safeInvoiceText(row.recipient_key)}</p>
 <table><thead><tr><th>Paslauga</th><th>Suma</th></tr></thead>
 <tbody><tr><td>Platformos tarpininkavimo paslauga (TEST)</td><td>${amount} EUR</td></tr></tbody></table>
 <p><strong>Iš viso: ${amount} EUR</strong></p><p>PVM statusas: nepatvirtintas TEST režimu.</p>
 </body></html>`;
 res.type('html').send(invoiceHtml);
});

app.post('/api/admin/accounting/test-drafts',requireRole('admin'),(req,res)=>{
  res.setHeader('Cache-Control','no-store, private');
  if(process.env.RENTINORBIT_STAGING!=='true' || process.env.STRIPE_MODE!=='test')return res.status(404).json({error:'Not found'});
  if(req.body?.acknowledgeSynthetic!==true)return res.status(400).json({error:'Explicit synthetic data acknowledgement required'});
  try{
    const amountCents=Number(req.body?.amountCents);
    if(!Number.isSafeInteger(amountCents)||amountCents<0||amountCents>10000000)return res.status(400).json({error:'Invalid test amount'});
    const kind=String(req.body?.kind||'platform_fee');
    const key=String(req.body?.documentKey||'');
    if(!/^TEST-[A-Za-z0-9_-]{8,80}$/.test(key))return res.status(400).json({error:'Synthetic documentKey required'});
    const invoice=createAccountingInvoiceDraft({
      documentKey:key,issuerKey:'TEST-RENTOBIT-OPERATOR',recipientKey:'TEST-RECIPIENT',
      kind,amountCents,taxMode:'pending_review',
      payload:{synthetic:true,description:'TEST - negaliojantis apskaitos dokumentas'},
      actor:'staging-admin'
    });
    return res.status(201).json({invoice,automatedIssuanceEnabled:false});
  }catch(err){return res.status(400).json({error:String(err?.message||'Invoice draft failed').slice(0,180)});}
});

app.get('/api/admin/diagnostics', requireRole('admin'), (req,res)=>{
  res.setHeader('Cache-Control','no-store, private');
  res.status(platformDiagnostics().ok?200:503).json(platformDiagnostics());
});

installTestCardWalletRoutes(app,{wallet:testCardWallet,requireRole,
  limit:simpleRateLimit({windowMs:60000,max:18,keyPrefix:'test-card-wallet'})});

app.get('/api/config', (req,res)=>{
  res.set('Cache-Control','private, no-store');
  const pilotUser=publicConnectPilot?sessionUser(req):null;
  const pilotAllowed=publicConnectPilotAllows(publicConnectPilot,pilotUser);
  res.json({
    testCardWalletEnabled:Boolean(testCardWallet),
    publicConnectPilot:pilotAllowed,
    publicConnectV1Onboarding:Boolean(generalLiveV1Connect&&pilotAllowed),
    publicConnectV1Pilot:Boolean(pilotAllowed&&(generalLiveV1Connect||
      connectV1PilotOwner===pilotUser?.userId&&connectV1PilotHasReceipt(db,connectV1PilotOwner))),
    catalogOnly,
    listingIntakeOnly,
    stripePublishableKey:(catalogOnly||listingIntakeOnly)?'':(process.env.STRIPE_PUBLISHABLE_KEY || ''),
    stripeConfigured:!!stripe,
    demoPaymentsEnabled,
    rentalPreauthEnabled,
    paymentProvider,
    platformFeePercent:DEFAULT_COMMISSION_BPS/100
  });
});

async function privateTestOwnerSetup(req,user){
 if(!privateTestRequested()||!['private-test','private-test-persistent'].includes(runtimeConfig.database.source))return user;
 const s=privateTestSettings();
 if(req.privateTestIdentity?.email!==s.owner||user.email!==s.owner)return user;
 // Ownership is attested by the allowlisted mailbox gate AND the normal account password.
 db.prepare("UPDATE app_users SET role='admin' WHERE user_id=? AND email=? COLLATE NOCASE").run(user.userId,s.owner);
 ensureSupplierOnboarding(s.owner,{active:true});
 if(sctRuntime&&/^acct_[A-Za-z0-9]+$/.test(process.env.PRIVATE_TEST_RECIPIENT_ID||'')){
  try{await sctRuntime.registerRecipient(s.owner,process.env.PRIVATE_TEST_RECIPIENT_ID,'individual');}
  catch(e){console.warn(JSON.stringify({type:'private_test_recipient_pending',code:String(e.code||'RECIPIENT_NOT_READY')}));}
 }
 return {...user,role:'admin'};
}

const SUPPLIER_ACCOUNT_RISK_VERSION='rio-supplier-account-risk-lt-v1';
const SUPPLIER_ACCOUNT_RISK_TEXT=Object.freeze([
  'Patvirtinu, kad savanoriškai vykdau daiktų nuomą.',
  'Suprantu, kad pats sprendžiu dėl savo daiktų nuomos ir prisiimu su ja susijusią riziką.',
  'Suprantu, kad RentInOrbit neteikia draudimo ir negarantuoja nuostolių dėl daikto sugadinimo, vagystės, praradimo ar negrąžinimo atlyginimo.',
  'Pretenzijas dėl daikto sprendžiu tiesiogiai su nuomininku; tai nepanaikina privalomų platformos pareigų pagal įstatymus.'
]);
db.exec(`CREATE TABLE IF NOT EXISTS supplier_account_risk_evidence_v1 (
  actor_user_id TEXT NOT NULL, version TEXT NOT NULL, evidence_json TEXT NOT NULL, accepted_at TEXT NOT NULL,
  PRIMARY KEY(actor_user_id,version)
)`);
function validSupplierAccountRisk(value){
  return value?.version===SUPPLIER_ACCOUNT_RISK_VERSION&&Array.isArray(value.answers)&&
    value.answers.length===SUPPLIER_ACCOUNT_RISK_TEXT.length&&value.answers.every(x=>x===true);
}
function recordSupplierAccountRisk(user,source){
  if(!user?.userId)throw Error('Supplier identity unavailable');
  const acceptedAt=new Date().toISOString();
  const evidence={actorUserId:String(user.userId),actorEmail:String(user.email),version:SUPPLIER_ACCOUNT_RISK_VERSION,
    statements:SUPPLIER_ACCOUNT_RISK_TEXT,answers:SUPPLIER_ACCOUNT_RISK_TEXT.map(()=>true),acceptedAt,source};
  db.prepare('INSERT OR IGNORE INTO supplier_account_risk_evidence_v1 (actor_user_id,version,evidence_json,accepted_at) VALUES(?,?,?,?)')
    .run(String(user.userId),SUPPLIER_ACCOUNT_RISK_VERSION,JSON.stringify(evidence),acceptedAt);
}
app.get('/api/supplier/account-risk-terms',(req,res)=>{
  res.set('Cache-Control','no-store').json({version:SUPPLIER_ACCOUNT_RISK_VERSION,statements:SUPPLIER_ACCOUNT_RISK_TEXT});
});
function supplierAccountRiskAccepted(user){
  return !!user?.userId&&!!db.prepare('SELECT 1 FROM supplier_account_risk_evidence_v1 WHERE actor_user_id=? AND version=?').get(String(user.userId),SUPPLIER_ACCOUNT_RISK_VERSION);
}
function requireSupplierAccountRisk(req,res,next){
  if(req.appUser?.role==='admin'||supplierAccountRiskAccepted(req.appUser))return next();
  return res.status(409).json({code:'SUPPLIER_ACCOUNT_RISK_REQUIRED',error:'Pirmiausia patvirtinkite nuomotojo atsakomybės sąlygas.'});
}
app.get('/api/supplier/account-risk-status',requireRole('supplier','admin'),(req,res)=>{
  res.set('Cache-Control','no-store, private').json({accepted:req.appUser.role==='admin'||supplierAccountRiskAccepted(req.appUser),version:SUPPLIER_ACCOUNT_RISK_VERSION});
});
app.post('/api/supplier/account-risk-consent',requireRole('supplier'),(req,res)=>{
  if(!validSupplierAccountRisk(req.body))return res.status(409).json({code:'SUPPLIER_ACCOUNT_RISK_REQUIRED',error:'Patvirtinkite nuomotojo atsakomybės sąlygas.'});
  recordSupplierAccountRisk(req.appUser,'existing-supplier-session');
  res.json({accepted:true});
});

// The Railway mail probe exercises the same enqueue path on a loopback-only
// server, with a disposable store and two addresses in the approved test inbox.
function registrationMailProbeRecipient(email){
  const run=process.env.RENTINORBIT_REGISTRATION_MAIL_PROBE_ID;
  return process.env.NODE_ENV==='test'&&process.env.STRIPE_MODE==='test'&&
    runtimeConfig.host==='127.0.0.1'&&/^[a-f0-9]{32}$/.test(run||'')&&
    db.name===process.env.DB_PATH&&/[/]rio-notification-[A-Za-z0-9]+[/]probe[.]sqlite$/.test(db.name)&&
    ['supplier','customer'].some(role=>email===`blizgut+rio-${run.slice(0,12)}-${role}@gmail.com`);
}

app.post('/api/auth/register', simpleRateLimit({windowMs:15*60*1000,max:12,keyPrefix:'auth-register'}), async (req,res)=>{
  try{
    const {email,password,displayName=null,businessName=null,country=null,city=null,role='supplier'}=req.body||{};
    if(req.body?.termsAccepted!==true){
      return res.status(400).json({error:'Platform terms must be accepted before registration',code:'TERMS_ACCEPTANCE_REQUIRED'});
    }
    if(String(password||'').length<8){
      return res.status(400).json({error:'Password must contain at least 8 characters'});
    }
    const safeRole=req.listingIntakeSupplierEmail?'supplier':role==='customer'?'customer':'supplier';
    if(!listingIntakeSupplierEmailAllowed(req,email))return res.status(403).json({error:'Naudokite kvietime nurodytą el. pašto adresą.'});
    if(safeRole==='supplier'&&!validSupplierAccountRisk(req.body?.supplierAccountRisk))return res.status(409).json({code:'SUPPLIER_ACCOUNT_RISK_REQUIRED',error:'Patvirtinkite nuomotojo atsakomybės sąlygas.'});
    let user=db.transaction(()=>{const created=createAppUser({email,password,role:safeRole,displayName,businessName,country,city});if(safeRole==='supplier')recordSupplierAccountRisk(created,'registration');return created;})();
    user=await privateTestOwnerSetup(req,user);
    if(safeRole==='supplier') ensureSupplierOnboarding(user.email,{active:true});
    if(listingIntakeOnly&&safeRole==='supplier'){try{enqueueTransactionalEmail({recipient:user.email,templateKey:'listing_intake_welcome',subject:'Sveiki prisijungę prie RentInOrbit',dedupeKey:'listing-intake-welcome:'+user.userId});}catch{console.warn(JSON.stringify({type:'listing_intake_welcome_queue_failed'}));}}
    if(!listingIntakeOnly&&(commercialRuntime||registrationMailProbeRecipient(user.email))){try{enqueueTransactionalEmail({recipient:user.email,templateKey:'commercial_registration_welcome',subject:'Sveiki prisijungę prie RentInOrbit',dedupeKey:'commercial-registration-welcome:'+user.userId,payload:{role:safeRole}});}catch{console.warn(JSON.stringify({type:'commercial_registration_welcome_queue_failed'}));}}
    const session=createAppSession(user.userId);
    setSessionCookie(res,session.token);
    res.json({user});
  }catch(err){
    res.status(err.code==='EMAIL_EXISTS'?409:400).json({error:err.message,code:err.code||null});
  }
});

app.post('/api/auth/login', simpleRateLimit({windowMs:15*60*1000,max:12,keyPrefix:'auth-login'}), async (req,res)=>{
  const {email,password}=req.body||{};
  if(!listingIntakeSupplierEmailAllowed(req,email))return res.status(401).json({error:'Invalid email or password'});
  let user=authenticateAppUser(email,password);
  if(!user||!listingIntakeSessionAllowed(req,user)) return res.status(401).json({error:'Invalid email or password'});
  try{user=await privateTestOwnerSetup(req,user);}catch{return res.status(503).json({error:'TEST account setup unavailable'});}
  const session=createAppSession(user.userId);
  setSessionCookie(res,session.token);
  res.json({user});
});

app.post('/api/auth/logout', (req,res)=>{
  const cookies=parseCookies(req);
  const token=cookies.rentinorbit_session||cookies[legacySessionCookie];
  if(token) deleteAppSession(token);
  res.setHeader('Set-Cookie',[
    'rentinorbit_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0',
    `${legacySessionCookie}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`
  ]);
  res.json({ok:true});
});

app.get('/api/auth/me', (req,res)=>{
  res.json({user:sessionUser(req)});
});

const passwordRecoveryEligible=user=>(!runtimeConfig.deployment||!['admin@rentinorbit.test','demo@rentinorbit.test'].includes(user.email))&&
 (!privateTestAccess||privateTestAccess.settings.emails.includes(user.email.toLowerCase()));
const passwordRecovery=String(process.env.SESSION_SECRET||'').length>=32
 ?createPasswordRecovery({db,enqueue:enqueueTransactionalEmail,origin:(isProductionListingIntake(process.env)&&process.env.RENTINORBIT_PUBLIC_LISTING_INTAKE!=='true')?CLOSED_PRODUCTION_ORIGIN:appUrl,secret:process.env.SESSION_SECRET,resetPath:'/password-reset/complete',
  eligible:passwordRecoveryEligible}):null;
if(isProductionListingIntake(process.env)&&process.env.RECOVERY_DIAGNOSTIC_ACCOUNT_SHA256){
 try{
  const result=inspectPasswordRecovery(db,process.env.RECOVERY_DIAGNOSTIC_ACCOUNT_SHA256,passwordRecoveryEligible);
  if(result)console.info(JSON.stringify({type:'production_recovery_diagnostic',...result}));
 }catch{console.warn(JSON.stringify({type:'production_recovery_diagnostic_unavailable'}));}
}
app.post('/api/auth/forgot-password',simpleRateLimit({windowMs:900000,max:5,keyPrefix:'password-reset-request'}),(req,res)=>{
 res.set('Cache-Control','no-store');
 const hasResend=String(process.env.EMAIL_PROVIDER||'').toLowerCase()==='resend'&&
  Boolean(process.env.RESEND_API_KEY?.trim()&&process.env.EMAIL_FROM?.trim());
 const deliverFreshReset=process.env.NODE_ENV==='production'&&!privateTestRequested()&&
  !frozenCatalog&&!catalogOnly&&hasResend&&
  (productionIntakePreview||(!listingIntakeOnly&&process.env.EMAIL_WORKER_ENABLED!=='true'));
 if(!passwordRecovery||(productionIntakePreview&&!deliverFreshReset))
  return res.status(503).json({code:'PASSWORD_RECOVERY_UNAVAILABLE'});
 try{
  if(listingIntakeSupplierEmailAllowed(req,req.body?.email)){
   passwordRecovery.request(req.body?.email,deliverFreshReset?id=>{
    setImmediate(()=>backupWrites.writer(()=>deliverNewPasswordReset(id))
     .catch(()=>console.warn(JSON.stringify({type:'password_recovery_delivery_failed'}))));
   }:undefined);
  }
 }catch{console.warn(JSON.stringify({type:'password_recovery_queue_failed'}));}
 return res.status(202).json(RESET_REPLY);
});
app.post('/api/auth/reset-password',simpleRateLimit({windowMs:900000,max:10,keyPrefix:'password-reset-consume'}),(req,res)=>{
 res.set('Cache-Control','no-store');
 if(!passwordRecovery)return res.status(503).json({error:'Slaptažodžio atkūrimas šiuo metu nepasiekiamas.'});
 if(typeof req.body?.password!=='string'||req.body.password.length<8||req.body.password.length>256)
  return res.status(400).json({error:'Slaptažodis turi būti nuo 8 iki 256 simbolių.'});
 if(!passwordRecovery.consume(req.body?.token,req.body?.password,user=>listingIntakeSessionAllowed(req,user)))
  return res.status(400).json({code:'RESET_LINK_INVALID',error:'Nuoroda nebegalioja arba jau panaudota. Paprašykite naujos nuorodos.'});
 res.setHeader('Set-Cookie','rentinorbit_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
 return res.json({message:'Slaptažodis pakeistas. Prisijunkite iš naujo.'});
});
app.get(['/password-reset','/password-reset/complete'],(req,res)=>{
 if(catalogOnly)return res.status(403).send(catalogNotice);
 const complete=req.path==='/password-reset/complete';
 const lang=pageLanguage(req);
 const nonce=crypto.randomBytes(16).toString('base64');
 res.set({'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow, noarchive',
  'Content-Security-Policy':`default-src 'none'; script-src 'self'; style-src 'self' 'nonce-${nonce}'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`});
 const field=complete?
  `<label for="resetPassword" data-password-copy="newPassword">Naujas slaptažodis</label>
   <div class="password-field">
    <input id="resetPassword" type="password" autocomplete="new-password" minlength="8" maxlength="256" aria-describedby="resetPasswordHint" required>
    <button class="password-toggle" type="button" data-password-toggle="resetPassword" aria-controls="resetPassword" aria-label="Rodyti slaptažodį"></button>
   </div>
   <small id="resetPasswordHint" data-password-copy="resetLength">Naudokite nuo 8 iki 256 simbolių.</small>`:
  '<label for="resetEmail" data-password-copy="email">Paskyros el. paštas</label><input id="resetEmail" type="email" autocomplete="email" maxlength="254" required>';
 res.type('html').send(`<!doctype html><html lang="${lang}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title data-password-copy="resetTitle">Slaptažodžio atkūrimas | RentInOrbit</title>
  <link rel="stylesheet" href="/password-controls.css?v=1">
  <style nonce="${nonce}">body{background:#f1f5f9;color:#12263a;font:16px/1.5 system-ui,sans-serif;margin:0;padding:24px}main{max-width:420px;margin:8vh auto 0;background:white;border:1px solid #d4dce5;border-radius:16px;padding:24px}h1{font-size:1.6rem;line-height:1.2}label,input,small,button{display:block}input,button{box-sizing:border-box;min-height:46px;width:100%;font:inherit;border-radius:8px;padding:10px;margin:8px 0}input{border:1px solid #65758a}button{border:0;background:#16416b;color:#fff;font-weight:600;cursor:pointer}a{color:#16416b}small{margin-bottom:12px}</style>
  <main data-reset-mode="${complete?'complete':'request'}"><b>RentInOrbit</b>
   <h1 data-password-copy="${complete?'completeTitle':'requestTitle'}">${complete?'Nustatykite naują slaptažodį':'Atkurkite slaptažodį'}</h1>
   <form>${field}<button type="submit" data-password-copy="${complete?'save':'send'}">${complete?'Išsaugoti slaptažodį':'Siųsti atkūrimo nuorodą'}</button></form>
   <p role="status" aria-live="polite"></p>
   ${complete?`<p><a href="/password-reset?lang=${lang}" id="requestAgain" data-password-copy="again" hidden>Paprašyti naujos nuorodos</a></p>`:''}
   <a href="/" data-password-copy="back">Grįžti ir prisijungti</a>
  </main>
  <script src="/password-controls.js?v=2" defer></script><script src="/password-reset.js?v=3" defer></script>
 </html>`);
});
app.post('/api/admin/sct-test/recipients',requireRole('admin'),async(req,res)=>{
 if(!sctRuntime||commercialRuntime)return res.status(404).end();
 try{res.json(await sctRuntime.registerRecipient(req.body?.email,req.body?.accountId,req.body?.entityType));}
 catch(err){res.status(409).json({code:err.code||'SCT_TEST_PROVIDER_UNAVAILABLE'});}
});
app.post('/api/admin/sct-test/bookings/:id/:action',requireRole('admin'),async(req,res)=>{
 if(!sctRuntime||commercialRuntime)return res.status(404).end();
 try{
  const {id,action}=req.params;
  if(action==='hold')return res.json(sctRuntime.setHold(id,req.body?.reason));
  if(action==='reconcile')return res.json(await sctRuntime.recover(id,req.body?.kind));
  if(action==='settle')return res.json(await sctRuntime.settle(id));
  if(action==='transfer')return res.json(await sctRuntime.transfer(id));
  return res.status(404).end();
 }catch(err){res.status(409).json({code:err.code||'SCT_TEST_RECONCILIATION_REQUIRED'});}
});
app.post('/api/admin/sct-commercial/recipients',requireRole('admin'),async(req,res)=>{
 if(!commercialRuntime)return res.status(404).end();
 try{res.json(await commercialRuntime.registerRecipient(req.body?.email,req.body?.accountId,req.body?.entityType));}
 catch(err){res.status(409).json({code:err.code||'COMMERCIAL_PROVIDER_UNAVAILABLE'});}
});
app.post('/api/admin/sct-commercial/bookings/:id/:action',requireRole('admin'),async(req,res)=>{
 if(!commercialRuntime)return res.status(404).end();
 try{const {id,action}=req.params;
  if(action==='hold')return res.json(commercialRuntime.setHold(id,req.body?.reason));
  if(action==='reconcile')return res.json(await commercialRuntime.recover(id,req.body?.kind));
  if(action==='retry')return res.json(await commercialRuntime.retryUncertain(id,req.body?.kind));
  if(action==='reconcile-canceled-deposit')return res.json(await commercialRuntime.releaseDeposit(id,{reconcileOnly:true,reconcileCanceledDeposit:true,actorId:req.appUser.userId,note:req.body?.note}));
  if(action==='reconcile-credit')return res.json(await commercialRuntime.reconcileRefundCredit(id));
  if(action==='settle-dispute')return res.json(await commercialRuntime.settleDispute(id,{
   actorId:req.appUser.userId,note:req.body?.note
  }));
  return res.status(404).end();
 }catch(err){res.status(409).json({code:err.code||'COMMERCIAL_RECONCILIATION_REQUIRED'});}
});
registerPrivacyRequestRoutes(app, db, requireAuth, enqueueTransactionalEmail);
const testPricingOffers=commercialRuntime?.mode==='test'&&process.env.NODE_ENV==='test'&&process.env.RENTINORBIT_TEST_PRICING_OFFERS==='true';
installPricingAdmin(app,{db,sessionUser,origin:new URL(appUrl).origin,allowOffers:testPricingOffers,enqueue:enqueueTransactionalEmail});
installContractWithdrawal(app,{
 db,sessionUser,booking:getRentalBookingById,agreement:getRentalAgreement,trader:getSupplierTraderDisclosure,
 enqueue:enqueueTransactionalEmail,origin:new URL(appUrl).origin,language:pageLanguage,
 limit:simpleRateLimit({windowMs:60000,max:20,keyPrefix:'contract-withdrawal'}),
 available:()=>!catalogOnly&&!onboardingOnlyEnabled,
 kick:()=>{if(process.env.EMAIL_WORKER_ENABLED==='true')void runEmailWorker().catch(()=>console.warn('Withdrawal email worker retry pending'));}
});
installWithdrawalAdmin(app,{db,sessionUser,origin:new URL(appUrl).origin,agreement:getRentalAgreement});

app.post('/api/auth/enable-supplier', requireRole('customer','supplier','admin'), (req,res)=>{
  try{
    if(!validSupplierAccountRisk(req.body?.supplierAccountRisk))return res.status(409).json({code:'SUPPLIER_ACCOUNT_RISK_REQUIRED',error:'Patvirtinkite nuomotojo atsakomybės sąlygas.'});
    const user=db.transaction(()=>{const changed=enableSupplierForUser(req.appUser.userId);recordSupplierAccountRisk(changed,'enable-supplier');return changed;})();
    res.json({user});
  }catch(err){res.status(400).json({error:err.message});}
});



app.get('/api/customer/saved-searches', requireRole('customer','supplier','admin'), (req,res)=>{
  res.json({savedSearches:listSavedSearches(req.appUser.email)});
});
app.post('/api/customer/saved-searches', requireRole('customer','supplier','admin'), (req,res)=>{
  try{
    const savedSearch=saveRentalSearch(req.appUser.email,{
      savedSearchId:req.body?.savedSearchId||null,
      name:req.body?.name||'Saved search',
      query:req.body?.query||{}
    });
    res.json({savedSearch});
  }catch(err){res.status(400).json({error:err.message});}
});
app.delete('/api/customer/saved-searches/:savedSearchId', requireRole('customer','supplier','admin'), (req,res)=>{
  const deleted=deleteRentalSavedSearch(req.appUser.email,req.params.savedSearchId);
  res.status(deleted?200:404).json({deleted});
});

app.get('/api/customer/notifications', requireRole('customer','supplier','admin'), (req,res)=>{try{res.setHeader('Cache-Control','no-store, private');res.json({notifications:listCustomerNotifications(req.appUser.email,{limit:Number(req.query.limit||100)})});}catch(err){res.status(400).json({error:err.message});}});
app.post('/api/customer/notifications/:notificationId/read', requireRole('customer','supplier','admin'), (req,res)=>{try{markCustomerNotificationRead(req.params.notificationId,req.appUser.email);res.json({ok:true});}catch(err){res.status(400).json({error:err.message});}});

app.get('/api/supplier/notifications', requireRole('supplier','admin'), (req,res)=>{
  try{
    res.json({
      notifications:listSupplierNotifications(req.appUser.email,{
        limit:Number(req.query.limit||100)
      })
    });
  }catch(err){res.status(400).json({error:err.message});}
});

app.post('/api/supplier/notifications/:notificationId/read', requireRole('supplier','admin'), (req,res)=>{
  try{
    markSupplierNotificationRead(req.params.notificationId,req.appUser.email);
    res.json({ok:true});
  }catch(err){res.status(400).json({error:err.message});}
});




function escapeEmailHtml(value){
  return String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}
function renderSupplierBookingReceivedEmail(payload={}){
  const e=v=>escapeEmailHtml(String(v??''));
  const total=Number(payload.total||0).toFixed(2);
  const dashboardUrl=String(payload.supplierDashboardUrl||`${PUBLIC_BASE_URL}/?view=supplier-bookings${payload.bookingId?`&booking=${encodeURIComponent(payload.bookingId)}`:''}`);
  return `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#17221b">
    <h2>New booking request</h2>
    <p><strong>${e(payload.listingTitle||'Rental item')}</strong></p>
    <p>Booking ${e(payload.bookingId||'')}</p>
    <p>${e(payload.startDate||'')} → ${e(payload.endDate||'')} · Qty ${Number(payload.quantity||1)}</p>
    <p>Customer: ${e(payload.customerName||'Customer')}</p>
    <p>Total: <strong>€${e(total)}</strong></p>
    <p><a href="${e(dashboardUrl)}">Open supplier dashboard</a></p>
  </body></html>`;
}

function renderSupplierActivationEmail(payload={}){
  const url=String(payload.activationUrl||PUBLIC_BASE_URL);
  return `<!doctype html><html><body style="margin:0;background:#f4f7f4;font-family:Arial,sans-serif;color:#172019"><table role="presentation" width="100%"><tr><td align="center" style="padding:28px 12px"><table role="presentation" width="100%" style="max-width:620px;background:#fff;border-radius:18px;padding:28px"><tr><td><div style="font-size:22px;font-weight:800">RentInOrbit</div><h1>Your supplier profile is ready</h1><p>We prepared your RentInOrbit supplier profile and ${Number(payload.listingCount||0)} rental listing(s).</p><p>Activate your account, review the listings and confirm that they are still available. Nothing becomes public until you confirm it.</p><p><a href="${escapeEmailHtml(url)}" style="display:inline-block;padding:13px 18px;border-radius:10px;background:#173f2a;color:#fff;text-decoration:none;font-weight:700">Activate supplier account</a></p><p style="font-size:12px;color:#66706a">This secure activation link expires on ${escapeEmailHtml(payload.expiresAt||'the stated date')}.</p></td></tr></table></td></tr></table></body></html>`;
}
function renderSupplierFreshnessEmail(payload={}){
  const url=String(payload.dashboardUrl||`${PUBLIC_BASE_URL}/?view=supplier-listings`);
  return `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#172019"><h2>Are your RentInOrbit listings still available?</h2><p>Confirm your listings so customers only see current availability.</p><p><a href="${escapeEmailHtml(url)}">Review and confirm listings</a></p><p>If they are not confirmed, stale listings are automatically hidden after 30 days.</p></body></html>`;
}
function renderSupplierResponseReminderEmail(payload={}){
  const url=String(payload.dashboardUrl||`${PUBLIC_BASE_URL}/?view=supplier-bookings`);
  return `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#172019"><h2>Customer is waiting for your response</h2><p><strong>${escapeEmailHtml(payload.listingTitle||'Rental item')}</strong> · booking ${escapeEmailHtml(payload.bookingId||'')}</p><p>Please accept or decline the request before ${escapeEmailHtml(payload.dueAt||'the response deadline')}.</p><p><a href="${escapeEmailHtml(url)}">Open booking request</a></p><p>Repeated unanswered requests can automatically pause your listings to protect customers.</p></body></html>`;
}

function renderBookingReceivedEmail(payload={}){
  const fmt=v=>new Intl.NumberFormat('en',{style:'currency',currency:payload.currency||'EUR'}).format(Number(v||0));
  const url=payload.bookingUrl||(payload.accountBookingPath?`${PUBLIC_BASE_URL}${payload.accountBookingPath}`:PUBLIC_BASE_URL);
  return `<!doctype html><html><body style="margin:0;background:#f4f7f4;font-family:Arial,sans-serif;color:#172019"><table role="presentation" width="100%"><tr><td align="center" style="padding:28px 12px"><table role="presentation" width="100%" style="max-width:620px;background:#fff;border-radius:18px;padding:28px"><tr><td>
  <div style="font-size:22px;font-weight:800">RentInOrbit</div><h1>Booking request received</h1>
  <p>Reference <strong>${escapeEmailHtml(payload.bookingId)}</strong></p>
  <p>Hi ${escapeEmailHtml(payload.customerName||'there')}, your request for <strong>${escapeEmailHtml(payload.listingTitle||'rental item')}</strong> has been received.</p>
  <table role="presentation" width="100%"><tr><td>Dates</td><td align="right"><strong>${escapeEmailHtml(payload.startDate)} → ${escapeEmailHtml(payload.endDate)}</strong></td></tr><tr><td>Quantity</td><td align="right"><strong>${escapeEmailHtml(payload.quantity)}</strong></td></tr><tr><td>Rental</td><td align="right"><strong>${fmt(payload.rentalSubtotal)}</strong></td></tr>${Number(payload.deliveryFee||0)>0?`<tr><td>Delivery</td><td align="right"><strong>${fmt(payload.deliveryFee)}</strong></td></tr>`:''}<tr><td>Total</td><td align="right"><strong>${fmt(payload.total)}</strong></td></tr></table>
  <p><strong>Next:</strong> ${escapeEmailHtml(payload.nextStep||'Supplier review pending')}</p><p><a href="${escapeEmailHtml(url)}" style="display:inline-block;padding:13px 18px;border-radius:10px;background:#173f2a;color:#fff;text-decoration:none;font-weight:700">View booking</a></p>
  <p style="font-size:12px;color:#66706a">For your security, do not forward a guest booking link.</p></td></tr></table></td></tr></table></body></html>`;
}


function renderBookingStatusEmail(payload={}){
  const url=payload.bookingUrl||(payload.accountBookingPath?`${PUBLIC_BASE_URL}${payload.accountBookingPath}`:PUBLIC_BASE_URL);
  const status=String(payload.status||'updated');
  const heading=status==='confirmed'?'Booking confirmed':status==='paid'?'Payment received':status==='declined'?'Booking declined':status==='cancelled'?'Booking cancelled':'Booking updated';
  return `<!doctype html><html><body style="margin:0;background:#f4f7f4;font-family:Arial,sans-serif;color:#172019"><table role="presentation" width="100%"><tr><td align="center" style="padding:28px 12px"><table role="presentation" width="100%" style="max-width:620px;background:#fff;border-radius:18px;padding:28px"><tr><td><div style="font-size:22px;font-weight:800">RentInOrbit</div><h1>${escapeEmailHtml(heading)}</h1><p>Reference <strong>${escapeEmailHtml(payload.bookingId)}</strong></p><p>Your booking for <strong>${escapeEmailHtml(payload.listingTitle||'rental item')}</strong> is now <strong>${escapeEmailHtml(status)}</strong>.</p><p>${escapeEmailHtml(payload.message||'Open your booking for the latest details.')}</p><p><a href="${escapeEmailHtml(url)}" style="display:inline-block;padding:13px 18px;border-radius:10px;background:#173f2a;color:#fff;text-decoration:none;font-weight:700">${escapeEmailHtml(payload.ctaText||'Open RentInOrbit')}</a></p>${payload.paymentDueAt?`<p><strong>Payment deadline:</strong> ${escapeEmailHtml(payload.paymentDueAt)}</p>`:''}<p style="font-size:12px;color:#66706a">If you booked as a guest, use the secure View booking link in your original booking receipt.</p></td></tr></table></td></tr></table></body></html>`;
}
function queueBookingStatusEmail(booking,status,{message=''}={}){
  if(!booking?.customerEmail || !isEmail(booking.customerEmail)) return false;
  const listing=getFullRentalListing(booking.listingId);
  enqueueTransactionalEmail({
    recipient:booking.customerEmail,
    templateKey:`booking_${status}`,
    subject:`RentInOrbit · ${status==='confirmed'?'Booking confirmed — complete payment':status==='declined'?'Booking declined':status==='cancelled'?'Booking cancelled':'Booking updated'} · ${booking.bookingId}`,
    dedupeKey:`booking:${booking.bookingId}:status:${status}`,
    payload:{templateVersion:2,bookingId:booking.bookingId,listingTitle:listing?.title||'Rental item',status,message:status==='confirmed'?(message||'The supplier confirmed your rental. Complete payment before the payment window expires.'):message,bookingUrl:null,accountBookingPath:status==='confirmed'?`/?view=my-bookings&booking=${encodeURIComponent(booking.bookingId)}&pay=1`:'/?view=my-bookings',ctaText:status==='confirmed'?'Pay now':'Open RentInOrbit',paymentDueAt:status==='confirmed'?(booking.expiresAt||booking.expires_at||null):null} /* STAGING_CONFIRMED_EMAIL_CTA_V2 */
  });
  return true;
}


// V139 production transactional email worker. Explicitly disabled unless enabled by deployment config.
function renderTransactionalEmail(item){
  const key=String(item?.templateKey||''), payload=item?.payload||{};
  if(key==='supplier_pricing_offer')return '<h1>RentInOrbit kainodaros pasiūlymas</h1><p>Peržiūrėkite galiojimo datas, komisinį ir mėnesinį mokestį.</p><p><a href="'+escapeEmailHtml(payload.url)+'">Peržiūrėti pasiūlymą</a></p>';
  if(key==='contract_withdrawal_receipt'||key==='contract_withdrawal_notice')return withdrawalMail(item);
  if(key==='listing_intake_invite')return '<!doctype html><html lang="lt"><h1>RentInOrbit kvietimas</h1><p><a href="'+escapeEmailHtml(payload.url)+'">Atidaryti RentInOrbit</a></p><p>Nuoroda vienkartinė ir galioja 15 minučių.</p></html>';
  if(key==='private_test_access')return '<!doctype html><html lang="lt"><h1>Privati RentInOrbit TEST prieiga</h1><p>Kodas: <strong>'+escapeEmailHtml(payload.code)+'</strong></p><p>Galioja 10 minučių. Kodo niekam neperduokite.</p></html>';
  if(key==='privacy_request_notify'){
    return `<!doctype html><html lang="lt"><body style="font-family:Arial,sans-serif;color:#15354f"><h1>Gautas BDAR prašymas</h1>
      <p>Užregistruotas naujas duomenų subjekto prašymas. Atidarykite apsaugotą administratoriaus skydelį ir įvertinkite jį.</p>
      <p>Registracijos numeris: <strong>${escapeEmailHtml(payload.requestId||'')}</strong></p>
      <p>Tipas: ${escapeEmailHtml(payload.type||'')}</p>
      <p><a href="${escapeEmailHtml(new URL('/?privacy-requests=1',appUrl).toString())}">Atidaryti apsaugotą BDAR prašymų skydelį</a></p>
      <p>Nuoroda nėra prisijungimo ar prieigos suteikimo būdas – reikalinga administratoriaus paskyra.</p>
      <p>Neatsakinėkite į šį pranešimą pateikdami asmens duomenis.</p></body></html>`;
  }
  if(key==='rental_message_received'){
    const url=new URL('/',PUBLIC_BASE_URL);
    url.searchParams.set('conversation',payload.conversationId);
    return `<!doctype html><html lang="lt"><h1>Nauja RentInOrbit žinutė</h1>
      <p>Gavote žinutę apie savo rezervaciją.</p>
      <p><a href="${escapeEmailHtml(url.href)}">Atidaryti apsaugotą pokalbį</a></p></html>`;
  }
  if(key==='listing_review_submitted'||key==='listing_review_decision'){
    const esc=escapeEmailHtml;
    const logo=new URL('/assets/brand/rentinorbit-logo-horizontal-dark-web.png',PUBLIC_BASE_URL);
    const reviewUrl=new URL('/',PUBLIC_BASE_URL);
    reviewUrl.searchParams.set('reviewListing',payload.listingId||'');
    const when=payload.submittedAt?new Intl.DateTimeFormat('lt-LT',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Vilnius'}).format(new Date(payload.submittedAt)):'';
    const approved=payload.status==='approved';
    return `<!doctype html><html lang="lt"><body style="font-family:Arial,sans-serif;color:#15354f">
      <img src="${esc(logo.href)}" width="160" alt="RentInOrbit">
      <h1>${key==='listing_review_submitted'?'Skelbimas pateiktas moderuoti':approved?'Skelbimas patvirtintas':'Skelbimas atmestas'}</h1>
      <p><strong>${esc(payload.title||'')}</strong></p>
      ${key==='listing_review_submitted'
        ?`<p>Nuomotojas: ${esc(payload.supplier)}<br>Kaina: ${esc(String(payload.priceDay))} €/para<br>Miestas: ${esc(payload.city)}<br>Pateikta: ${esc(when)} (Lietuvos laiku)</p><p><a href="${esc(reviewUrl.href)}">Atidaryti skelbimo moderavimą</a></p>`
        :approved?'':`<p>Atmetimo priežastis: ${esc(payload.reason||'')}</p>`}
      </body></html>`;
  }
  if(key==='listing_intake_welcome')return '<!doctype html><html lang="lt"><h1>Sveiki prisijungę prie RentInOrbit</h1><p>Jūsų nuomotojo paskyra sukurta. Prisijungę galite pateikti daiktų skelbimus administratoriaus peržiūrai. Rezervacijos ir mokėjimai dar neaktyvūs.</p></html>';
  if(key==='commercial_registration_welcome'){
    const message=payload.role==='supplier'?'Jūsų nuomotojo paskyra sukurta. Prisijungę pateikite daiktų skelbimus administratoriaus peržiūrai ir užbaikite Stripe paskyros prijungimą, kad galėtumėte priimti apmokamas rezervacijas.':'Jūsų nuomininko paskyra sukurta. Ieškokite daiktų, pateikite rezervacijos užklausą ir, nuomotojui ją patvirtinus, saugiai apmokėkite užsakymą.';
    return '<!doctype html><html lang="lt"><h1>Sveiki prisijungę prie RentInOrbit</h1><p>'+message+'</p><p><a href="https://rentinorbit.com/">Atidaryti RentInOrbit</a></p><p>Pagalba: info@rentinorbit.com</p></html>';
  }
  if(key==='password_reset'){
    const mail=decodeResetMail(payload,process.env.SESSION_SECRET);
    return '<!doctype html><html lang="lt"><h1>RentInOrbit – slaptažodžio atkūrimas</h1><p>Nuoroda galioja 30 minučių ir gali būti panaudota vieną kartą.</p><p><a href="'+escapeEmailHtml(mail.url)+'">Pakeisti slaptažodį</a></p><p>Jei atkūrimo neprašėte, šį laišką ignoruokite.</p></html>';
  }
  if(key==='supplier_booking_received') return renderSupplierBookingReceivedEmail(payload);
  if(key==='supplier_activation') return renderSupplierActivationEmail(payload);
  if(key==='supplier_freshness') return renderSupplierFreshnessEmail(payload);
  if(key==='supplier_response_reminder') return renderSupplierResponseReminderEmail(payload);
  if(key==='booking_received') return renderBookingReceivedEmail(payload);
  if(key==='commission_document_ready'){
    const href=/^\/api\/supplier\/issued-commission-documents\/\d+\.pdf$/.test(payload.documentPath||'')
      ?PUBLIC_BASE_URL+payload.documentPath:PUBLIC_BASE_URL;
    return `<!doctype html><html lang="lt"><body><h1>RentInOrbit komisinio sąskaita</h1><p>Sąskaita ${escapeEmailHtml(payload.number)} parengta. Prisijunkite prie savo RentInOrbit paskyros ir atsisiųskite PDF.</p><p><a href="${escapeEmailHtml(href)}">Atsisiųsti sąskaitą</a></p></body></html>`;
  }
  if(key.startsWith('booking_')) return renderBookingStatusEmail(payload);
  throw new Error(`Unsupported email template: ${key}`);
}
async function deliverTransactionalEmail(item,{isolatedRecovery=false}={}){
  if(listingIntakeOnly&&!['password_reset','listing_intake_welcome','listing_intake_invite','listing_review_submitted','listing_review_decision','contract_withdrawal_receipt','contract_withdrawal_notice'].includes(item.templateKey))throw new Error('LISTING_INTAKE_EMAIL_TEMPLATE_BLOCKED');
  const recoveryRun=process.env.RECOVERY_PROBE_RUN_ID||'';
  const permittedProbe=isolatedRecovery===true&&privateTestRequested()&&privateTestSettings().valid&&process.env.PRIVATE_TEST_STORAGE_MODE!=='persistent'&&process.env.RENTINORBIT_ISOLATED_RECOVERY_PROBE==='true'&&/^[a-f0-9]{32}$/.test(recoveryRun)&&process.env.RECOVERY_PROBE_RECIPIENT==='info@rentinorbit.com'&&item.recipient==='info@rentinorbit.com'&&item.templateKey==='password_reset'&&item.id==='isolated-recovery-'+recoveryRun&&item.deliveryIdempotencyKey==='recovery-probe-'+recoveryRun&&item.subject.startsWith('[TEST] ');
  if(privateTestRequested()&&!permittedProbe&&!privateTestSettings().emails.includes(String(item.recipient||'').toLowerCase()))throw new Error('PRIVATE_TEST_RECIPIENT_NOT_ALLOWED');
  const provider=String(process.env.EMAIL_PROVIDER||'console').toLowerCase();
  const from=String(process.env.EMAIL_FROM||'').trim();
  if(provider==='console'){
    if(process.env.NODE_ENV==='production') throw new Error('Console email provider is forbidden in production worker mode');
    console.log(JSON.stringify({type:'email.preview',id:item.id,to:item.recipient,template:item.templateKey}));
    return {provider:'console',id:`console-${item.id}`};
  }
  if(provider==='resend'){
    const apiKey=String(process.env.RESEND_API_KEY||'').trim();
    if(!apiKey||!from) throw new Error('RESEND_API_KEY and EMAIL_FROM are required');
    const bodyJson=JSON.stringify({from,to:[item.recipient],subject:item.subject,html:renderTransactionalEmail(item)});
    if(Number.isSafeInteger(item.firstAttemptMs))bindTransactionalEmailPayload(item.id,item.deliveryIdempotencyKey,crypto.createHash('sha256').update(bodyJson).digest('hex'));
    const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{authorization:`Bearer ${apiKey}`,'content-type':'application/json',...(item.deliveryIdempotencyKey?{'Idempotency-Key':item.deliveryIdempotencyKey}:{})},body:bodyJson});
    const text=await response.text();let body={};try{body=JSON.parse(text)}catch{}
    if(!response.ok) throw new Error(`Email provider rejected request (${response.status}): ${String(body?.message||text||'unknown error').slice(0,300)}`);
    return {provider:'resend',id:body?.id||null};
  }
  throw new Error(`Unsupported EMAIL_PROVIDER: ${provider}`);
}
async function deliverNewPasswordReset(id){
  const [item]=claimTransactionalEmails({passwordResetId:id});
  if(!item)return;
  try{
    const receipt=await deliverTransactionalEmail(item);
    completeTransactionalEmail(item.id,receipt);
    console.log(JSON.stringify({type:'password_recovery_email_accepted',provider:receipt.provider}));
  }catch{
    failTransactionalEmail(item.id,'PASSWORD_RECOVERY_DELIVERY_FAILED',{maxAttempts:1});
    throw new Error('PASSWORD_RECOVERY_DELIVERY_FAILED');
  }
}
let emailWorkerBusy=false;
async function processTransactionalEmailOutbox(){
  if(emailWorkerBusy)return {processed:0,busy:true};emailWorkerBusy=true;
  const maxAttempts=Math.max(1,Math.min(20,Number(process.env.EMAIL_MAX_ATTEMPTS)||5)),batchSize=Math.max(1,Math.min(50,Number(process.env.EMAIL_WORKER_BATCH_SIZE)||10));
  let processed=0,sent=0,failed=0;
  try{
    const items=claimTransactionalEmails({limit:batchSize,maxAttempts,listingIntakeOnly});
    for (const item of items) {
      processed++;
      try {
        const receipt = await deliverTransactionalEmail(item);
        completeTransactionalEmail(item.id,receipt);
        sent++;
        if (listingIntakeOnly) {
          console.log(JSON.stringify({type:'listing_intake_email_accepted',template:item.templateKey,provider:receipt.provider}));
        }
      } catch (err) {
        failTransactionalEmail(item.id,err?.message||'Delivery failed',{maxAttempts});
        failed++;
        console.warn(JSON.stringify({type:'email.delivery_failed',id:item.id,template:item.templateKey,error:String(err?.message||err).slice(0,300)}));
      }
    }
    return {processed,sent,failed};
  }finally{emailWorkerBusy=false}
}
function calculateAuthoritativeRentalPrice(listing,startDate,endDate,quantity){
  const {days}=validateAvailabilityWindow(startDate,endDate);
  const qty=validateRequestedQuantity(quantity);
  const day=Math.max(0,Number(listing?.priceDay||0));
  const week=Math.max(0,Number(listing?.priceWeek||0));
  if(!Number.isFinite(day) || day<=0) throw new Error('Listing has no valid daily price');
  const dailyTotal=days*day;
  const weekMix=week>0 ? Math.floor(days/7)*week+(days%7)*day : dailyTotal;
  return {days,quantity:qty,rental:Number((Math.min(dailyTotal,weekMix)*qty).toFixed(2))};
}
function calculateAuthoritativeBookingTotal(listing,input){
  const price=calculateAuthoritativeRentalPrice(listing,input.startDate,input.endDate,input.quantity);
  const pickupOnly=listing?.delivery==='Pickup only' || !(listing?.accommodationDelivery==='yes' || listing?.accommodationDelivery===true);
  const deliveryRequested=pickupOnly
    ? Boolean(String(input.deliveryAddress||input.accommodationName||'').trim())
    : Boolean(String(input.deliveryCity||input.deliveryAddress||input.accommodationName||'').trim());
  let delivery=0;
  if(deliveryRequested){
    if(listing?.delivery==='Pickup only' || !(listing?.accommodationDelivery==='yes' || listing?.accommodationDelivery===true))
      throw new Error('Delivery is not available for this listing');
    const city=String(input.deliveryCity||'').trim().toLocaleLowerCase('lt');
    const serviceCities=Array.isArray(listing?.deliveryZones)
      ?listing.deliveryZones
      :String(listing?.deliveryZones||'').split(',');
    const allowedCities=serviceCities.map(value=>String(value||'').trim().toLocaleLowerCase('lt')).filter(Boolean);
    if(!allowedCities.length && listing?.city)allowedCities.push(String(listing.city).trim().toLocaleLowerCase('lt'));
    if(!city || !allowedCities.includes(city))throw new Error('Delivery is not available in the selected city');
    if(!String(input.deliveryAddress||'').trim())throw new Error('Delivery address is required');
    const minOrder=Math.max(0,Number(listing?.minOrder||0));
    if(price.rental<minOrder) throw new Error(`Minimum rental subtotal for delivery is €${minOrder.toFixed(2)}`);
    delivery=Math.max(0,Number(listing?.hotelDeliveryFee||0));
  }
  const securityDeposit=Math.max(0,Number(listing?.deposit||0));
  return {...price,delivery,securityDeposit,total:Number((price.rental+delivery).toFixed(2)),
    paymentExposure:Number((price.rental+delivery+securityDeposit).toFixed(2))};
}

function listingPhotoBelongsToUser(photo,user){
  return Boolean(user && (
    db.prepare('SELECT 1 FROM public_intake_upload_owners WHERE photo_url=? AND user_id=?').get(photo,String(user.userId)) ||
    listOwnerRentalListings(user.email).some(listing=>listing.photos?.includes(photo))
  ));
}

function validateSupplierListingInput(listing,user){
  if(!listing || typeof listing!=='object') throw new Error('Invalid listing');
  const title=String(listing.title||'').trim();
  const city=String(listing.city||'').trim();
  const quantity=Number(listing.quantity);
  const priceDay=Number(listing.priceDay);
  const minimumRentalDays=Number(listing.minimumRentalDays ?? 1);
  if(!Number.isInteger(minimumRentalDays)||minimumRentalDays<1||minimumRentalDays>366) throw new Error('Invalid minimum rental duration');
  if(title.length<3 || title.length>120) throw new Error('Listing title must be 3–120 characters');
  if(city.length<2 || city.length>100) throw new Error('Valid city is required');
  if(!Number.isInteger(quantity) || quantity<1 || quantity>100000) throw new Error('Quantity must be between 1 and 100000');
  if(!Number.isFinite(priceDay) || priceDay<0 || priceDay>1000000) throw new Error('Invalid daily price');
  if(listing.latitude!=null && (Number(listing.latitude)<-90 || Number(listing.latitude)>90)) throw new Error('Invalid latitude');
  if(listing.longitude!=null && (Number(listing.longitude)<-180 || Number(listing.longitude)>180)) throw new Error('Invalid longitude');
  if([title,city,listing.description,listing.deliveryWindow,listing.deliveryLeadTime].some(containsOffPlatformContact))
    throw Object.assign(new Error('Pašalinkite kontaktinius duomenis ir raginimus tartis už platformos ribų.'),{code:'LISTING_CONTACT_DETAILS_BLOCKED'});
  const photos=Array.isArray(listing.photos)?listing.photos:[];
  // New public listings require 2-5 successfully uploaded images. The
  // validation applies to real supplier API requests, not pre-existing rows.
  if(photos.length<2||photos.length>5)
    throw Object.assign(new Error('Skelbimui reikia nuo 2 iki 5 nuotraukų.'),{code:'LISTING_PHOTOS_REQUIRED'});
  for(const photo of photos){
    if(typeof photo!=='string' || !/^\/uploads\/[a-zA-Z0-9_-]+\.(?:png|jpe?g|webp)$/.test(photo))
      throw Object.assign(new Error('Nuotrauka turi būti įkelta per saugų failų įkėlimą.'),{code:'LISTING_PHOTO_INVALID'});
    if(publicListingIntake&&!listingPhotoBelongsToUser(photo,user))
      throw Object.assign(new Error('Naudokite savo įkeltas nuotraukas.'),{code:'LISTING_PHOTO_INVALID'});
    if(!fs.existsSync(path.join(runtimeConfig.uploadsDir,path.basename(photo))))
      throw Object.assign(new Error('Nuotraukos failas nerastas. Įkelk jį iš naujo.'),{code:'LISTING_PHOTO_MISSING'});
  }
  if(listing.coverPhoto && listing.coverPhoto!==photos[0])
    throw Object.assign(new Error('Pagrindinė nuotrauka turi sutapti su pirmąja.'),{code:'LISTING_PHOTO_INVALID'});
  return {
    ...Object.fromEntries(['id','category','country','latitude','longitude','delivery','deliveryEnabled',
      'pickupEnabled','accommodationDelivery','deliveryZones','hotelDeliveryFee','minOrder',
      'deliveryLeadTime','deliveryWindow','bookingMode','supplierResponseHours','supplierTimezone',
      'cancellationPolicy','sourceLanguage','ownerType'].filter(key=>Object.hasOwn(listing,key))
      .map(key=>[key,listing[key]])),
    title,
    city,
    description:String(listing.description||'').slice(0,3000),
    photos,
    coverPhoto:photos[0],
    quantity,
    priceDay,
    minimumRentalDays,
    priceWeek:Math.max(0,Number(listing.priceWeek||0)),
    deposit:Math.max(0,Number(listing.deposit||0))
  };
}

app.get('/api/listings', simpleRateLimit({windowMs:60000,max:180,keyPrefix:'public-listings'}), (req,res)=>{
  const user=sessionUser(req);
  res.set('Cache-Control','no-store, private');
  let listings=listPublicRentalListings();
  if(req.query.startDate || req.query.endDate){
    try{
      const {startDate,endDate,quantity=1}=req.query;
      const {days}=validateAvailabilityWindow(startDate,endDate);
      const requestedQuantity=validateRequestedQuantity(quantity);
      listings=listings.filter(listing=>days>=Number(listing.minimumRentalDays||1)&&
        getAvailability({listingId:listing.id,startDate,endDate,requestedQuantity})?.available);
    }catch(error){return res.status(400).json({error:error.message});}
  }
  res.json({listings:listings.map(({ownerEmail,...listing})=>{
    const ownsListing=user?.role==='supplier'&&String(user.email||'').toLowerCase()===ownerEmail;
    const disclosure=getSupplierTraderDisclosure(ownerEmail);
    const safeListing=safePublicListing(listing);
    return {
      ...safeListing,
      ...(!privateTestRequested()&&(!listingIntakeOnly||publicListingIntake)?{publicListingPath:publicListingPath(safeListing)}:{}),
      cancellationPolicy:'full-before-start',
      ...(ownsListing||user?.role==='admin'?{ownerEmail}:{}),
      supplierTraderStatus:disclosure.status,
      supplierTraderVerified:disclosure.verified,
      supplierPublicIdentity:publicTraderIdentity(ownerEmail)
    };
  })});
});

// Trader/private classification is a marketplace declaration, not Stripe identity.
// Never represent self-disclosure as a verified trader due-diligence outcome.
// Current, server-authoritative disclosure for pre-contract renter information.
// Never trust cached ownerType or a caller-provided 'verified' attribute.
app.get('/api/listings/:listingId/trader-disclosure',
 simpleRateLimit({windowMs:60000,max:120,keyPrefix:'public-trader-status'}),(req,res)=>{
 const listing=getPublicRentalListing(req.params.listingId);
 if(!listing)return res.status(404).json({error:'Skelbimas nerastas.'});
 const trader=getSupplierTraderDisclosure(listing.ownerEmail);
 res.set('Cache-Control','no-store');
 res.json({listingId:String(listing.id),status:trader.status,verified:trader.verified,
  publicIdentity:publicTraderIdentity(listing.ownerEmail),bookingActionAvailable:publicBookingActionAvailable(listing)});
});

app.get('/api/supplier/trader-status',requireRole('supplier','admin'),(req,res)=>{
  res.set('Cache-Control','no-store, private');
  res.json({trader:getSupplierTraderDisclosure(req.appUser.email)});
});
app.post('/api/supplier/trader-status',requireRole('supplier','admin'),
 simpleRateLimit({windowMs:60000,max:12,keyPrefix:'supplier-trader-declaration'}),(req,res)=>{
  const status=String(req.body?.status||'').trim().toLowerCase();
  if(!['private','trader'].includes(status))
    return res.status(400).json({error:'Pasirinkite privatų nuomotoją arba verslininką.',code:'INVALID_TRADER_STATUS'});
  if(req.body?.confirmed!==true)
    return res.status(400).json({error:'Būtina aiškiai patvirtinti tiekėjo statusą.',code:'TRADER_DECLARATION_REQUIRED'});
  const trader=declareSupplierTraderStatus(req.appUser.userId,status);
  res.set('Cache-Control','no-store, private');
  res.json({trader});
});

// This endpoint stores a supplier-submitted draft; it is NOT DSA verification.
// ID/eID and payment-account checks must occur via approved verification flows.
app.get('/api/supplier/trader-profile',requireRole('supplier','admin'),(req,res)=>{
  res.set('Cache-Control','no-store, private');
  res.json({profile:getMarketplaceTraderProfile(req.appUser.userId)});
});
app.post('/api/supplier/trader-profile',requireRole('supplier','admin'),
 simpleRateLimit({windowMs:60000,max:8,keyPrefix:'supplier-trader-profile'}),(req,res)=>{
  try{
    const profile=saveMarketplaceTraderProfile(req.appUser.userId,req.body||{});
    res.set('Cache-Control','no-store, private');
    res.json({profile,verificationRequired:true});
  }catch(err){
    res.status(err.code==='TRADER_STATUS_REQUIRED'?409:400)
      .json({error:'Tiekėjo atsekamumo duomenys neužpildyti arba statusas netinkamas.',code:err.code||'TRADER_PROFILE_INVALID'});
  }
});

app.get('/api/supplier/listings', requireRole('supplier','admin'), (req,res)=>{
  res.json({listings:listOwnerRentalListings(req.appUser.email).map(listing=>({...listing,listingRiskReconfirmationRequired:!approvedListingRiskEvidence(listing.id,req.appUser.email).currentDeclarations.length}))});
});

const LISTING_RISK_VERSION='rio-listing-risk-lt-v1';
const LISTING_RISK_STATEMENTS=Object.freeze([
 'Patvirtinu, kad turiu teisę nuomoti šį daiktą.',
 'Patvirtinu, kad pateikiau teisingą informaciją apie daikto būklę, komplektaciją ir saugų naudojimą.',
 'Savanoriškai prisiimu su šio daikto nuoma susijusią riziką. RentInOrbit neteikia draudimo ir negarantuoja nuostolių atlyginimo; tai nepanaikina privalomų platformos pareigų pagal įstatymus.'
]);
db.exec(`CREATE TABLE IF NOT EXISTS supplier_listing_risk_evidence_v1 (
 event_id TEXT PRIMARY KEY, listing_id TEXT NOT NULL, revision TEXT NOT NULL,
 actor_user_id TEXT NOT NULL, evidence_json TEXT NOT NULL, accepted_at TEXT NOT NULL
)`);
db.exec(`CREATE TABLE IF NOT EXISTS booking_listing_revision_evidence_v1 (
 booking_id TEXT PRIMARY KEY, listing_id TEXT NOT NULL, revision TEXT,
 evidence_json TEXT NOT NULL, captured_at TEXT NOT NULL
)`);
app.get('/api/supplier/listing-risk-terms',requireRole('supplier','admin'),(req,res)=>{
 res.set('Cache-Control','no-store, private').json({version:LISTING_RISK_VERSION,statements:LISTING_RISK_STATEMENTS});
});
function validListingRisk(value){
 return value?.version===LISTING_RISK_VERSION&&Array.isArray(value.answers)&&value.answers.length===LISTING_RISK_STATEMENTS.length&&value.answers.every(x=>x===true);
}
function approvedListingRiskEvidence(listingId,ownerEmail){
 const review=db.prepare('SELECT revision,approved_revision,status,draft_json FROM listing_reviews WHERE listing_id=?').get(String(listingId));
 const revision=review?.status==='approved'&&review.revision===review.approved_revision?review.revision:null;
 const listingSha256=revision?crypto.createHash('sha256').update(review.draft_json).digest('hex'):null;
 const declarations=revision?db.prepare('SELECT evidence_json FROM supplier_listing_risk_evidence_v1 WHERE listing_id=? AND revision=? ORDER BY accepted_at,event_id').all(String(listingId),revision).map(row=>JSON.parse(row.evidence_json)).filter(ev=>ev.listingSha256===listingSha256&&String(ev.actorEmail).toLowerCase()===String(ownerEmail).toLowerCase()):[];
 const currentDeclarations=declarations.filter(ev=>validListingRisk(ev)&&Array.isArray(ev.statements)&&JSON.stringify(ev.statements)===JSON.stringify(LISTING_RISK_STATEMENTS));
 return {revision,listingSha256,declarations,currentDeclarations};
}
function queueListingSubmission(listing,revision,supplier,submittedAt){
  return enqueueTransactionalEmail({recipient:'info@rentinorbit.com',templateKey:'listing_review_submitted',
    subject:'RentInOrbit – skelbimas pateiktas moderuoti',
    payload:{listingId:listing.id,title:listing.title,priceDay:listing.priceDay,city:listing.city,supplier,submittedAt},
    dedupeKey:'listing-review-submitted:'+revision});
}
function kickListingEmailWorker(){
  if(process.env.EMAIL_WORKER_ENABLED==='true'&&process.env.EMAIL_PROVIDER==='resend')
    runEmailWorker().catch(err=>console.error(JSON.stringify({type:'email_worker_error',error:safeOperationalError(err)})));
}

app.post('/api/supplier/listings', requireRole('supplier','admin'), requireSupplierAccountRisk, (req,res)=>{
  try{
    const safeListing=validateSupplierListingInput({...req.body?.listing,bookingMode:'request'},req.appUser);
    const payoutConnection=getDirectMerchantConnectionByEmail(db,req.appUser.email);
    const payoutVerified=directMerchantReady(payoutConnection);
    if(safeListing.bookingMode==='instant' && req.appUser.role!=='admin' && !payoutVerified){
      return res.status(409).json({error:'Instant Book is available after payout identity/account verification is complete.',code:'INSTANT_BOOK_REQUIRES_VERIFICATION'});
    }
    if(req.appUser.role!=='supplier')return res.status(403).json({code:'LISTING_OWNER_CONSENT_REQUIRED',error:'Skelbimą turi pateikti pats nuomotojas.'});
    if(!validListingRisk(req.body?.listingRiskConsent))return res.status(409).json({code:'LISTING_RISK_CONSENT_REQUIRED',error:'Patvirtinkite atsakomybę už konkretų daiktą.'});
    const listing=db.transaction(()=>{
      ensureSupplierOnboarding(req.appUser.email,{active:true});
      const previousRevision=safeListing.id?db.prepare('SELECT revision FROM listing_reviews WHERE listing_id=?').get(safeListing.id)?.revision:null;
      const submitted=submitListingReview({...safeListing,lifecycleStatus:'active'},req.appUser.email);
      const review=db.prepare('SELECT revision,draft_json FROM listing_reviews WHERE listing_id=?').get(submitted.id);
      if(!review?.revision)throw Error('Skelbimo redakcija nerasta.');
      const acceptedAt=new Date().toISOString(),eventId=crypto.randomUUID();
      const evidence={eventId,listingId:submitted.id,revision:review.revision,actorUserId:String(req.appUser.userId),
        actorEmail:String(req.appUser.email),version:LISTING_RISK_VERSION,statements:LISTING_RISK_STATEMENTS,
        answers:req.body.listingRiskConsent.answers,listingSha256:crypto.createHash('sha256').update(review.draft_json).digest('hex'),acceptedAt};
      db.prepare('INSERT INTO supplier_listing_risk_evidence_v1 (event_id,listing_id,revision,actor_user_id,evidence_json,accepted_at) VALUES(?,?,?,?,?,?)')
        .run(eventId,submitted.id,review.revision,String(req.appUser.userId),JSON.stringify(evidence),acceptedAt);
      if(previousRevision!==review.revision)queueListingSubmission(submitted,review.revision,req.appUser.displayName||req.appUser.businessName||req.appUser.email,acceptedAt);
      return submitted;
    }).immediate();
    kickListingEmailWorker();
    res.json({listing});
  }catch(err){res.status(400).json({error:err.message});}
});

// Retain booking/payment audit history and remove only the public listing.
app.post('/api/supplier/listings/:listingId/archive', requireRole('supplier','admin'), (req,res)=>{
  try{
    const listing=archiveOwnerRentalListing(req.params.listingId,req.appUser.email);
    if(!listing)return res.status(404).json({error:'Skelbimas nerastas arba nepriklauso šiai paskyrai.'});
    res.json({ok:true,listingId:listing.id,archived:true});
  }catch(err){res.status(400).json({error:'Nepavyko pašalinti skelbimo iš viešos paieškos.'});}
});

app.delete('/api/supplier/listings/:listingId', requireRole('supplier','admin'), (req,res)=>{
  const ok=deleteOwnerRentalListing(req.params.listingId,req.appUser.email);
  if(!ok) return res.status(404).json({error:'Listing not found'});
  res.json({ok:true});
});

// V135 production diagnostics: safe operational signal, never secrets.
app.get('/api/ops/status',(req,res)=>{
  const gate=launchGate();
  const database=checkDatabase();
  const checks={
    runtime:{ok:runtimeConfig.production,detail:runtimeConfig.nodeEnv},
    stripe:{ok:gate.stripe.configured&&['test','live'].includes(gate.stripe.mode),detail:gate.stripe.configured?`${gate.stripe.mode}-${gate.stripe.keyType}`:'missing'},
    database:{ok:database.ok&&(!runtimeConfig.production||database.persistent),detail:database.ok?`${database.driver}-${database.source}`:'unavailable'},
    maps:{ok:Boolean(process.env.MAPS_PUBLIC_TOKEN),detail:process.env.MAPS_PUBLIC_TOKEN?(process.env.MAPS_PROVIDER||'configured'):'stub'},
    notifications:{ok:Boolean(process.env.EMAIL_PROVIDER&&process.env.EMAIL_PROVIDER!=='console'),detail:process.env.EMAIL_PROVIDER||'console'},emailWorker:{ok:process.env.EMAIL_WORKER_ENABLED==='true',detail:process.env.EMAIL_WORKER_ENABLED==='true'?'enabled':'disabled'}
  };
  const productionReady=gate.ready&&checks.runtime.ok&&checks.stripe.ok&&checks.database.ok&&checks.notifications.ok&&checks.emailWorker.ok;
  res.set('Cache-Control','no-store');
  res.status(productionReady||!runtimeConfig.production?200:503).json({ok:productionReady,checks,version:APP_VERSION});
});

installClosedPrivatePilotReconciliation(app,{db,env:process.env,requireRole,getPublicListing:getPublicRentalListing});

// Admin-only read-only triage; never returns payment IDs, PII or secrets.
// This queue is NOT authorization to cancel Stripe objects or release inventory.
app.get('/api/admin/ops/cutover-webhook-receipts',requireRole('admin'),(req,res)=>{
  res.set('Cache-Control','private, no-store');
  const receipts=db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='commercial_cutover_webhook_receipts'").get();
  if(!receipts)return res.json({receipts:[]});
  const after=req.query.after??0;
  if(!/^\d+$/.test(String(after))||!Number.isSafeInteger(Number(after)))return res.sendStatus(400);
  const rows=db.prepare(`SELECT c.rowid AS cursor,c.source,c.event_id AS eventId,c.event_type AS eventType,
      c.received_at AS receivedAt,w.status AS processorStatus
    FROM commercial_cutover_webhook_receipts c LEFT JOIN webhook_events w
      ON w.event_id=c.event_id AND w.event_type=c.event_type AND w.source='stripe'
      AND (c.source='connect')=(w.stripe_account IS NOT NULL)
    WHERE c.rowid>? ORDER BY c.rowid LIMIT 100`).all(Number(after));
  return res.json({receipts:rows,nextCursor:rows.length===100?rows.at(-1).cursor:null});
});

app.get('/api/admin/ops/unreconciled-expired-bookings',requireRole('admin'),(req,res)=>{
  try{
    const bookings=listUnreconciledExpiredBookings({limit:req.query.limit});
    res.set('Cache-Control','no-store, private');
    res.json({ok:true,bookings,action:'manual_stripe_provider_review_required'});
  }catch(error){
    console.warn('Unreconciled expiry queue failed',safeOperationalError(error));
    res.status(503).json({error:'Unreconciled bookings queue unavailable'});
  }
});

// Read-only Stripe provider reconciliation preview for one expired pending
// booking. No Stripe writes, inventory release, database mutation or identifiers
// are returned; actual remediation remains a separately authorized operation.
app.get('/api/admin/ops/unreconciled-expired-bookings/:bookingId/verify',
  requireRole('admin'),
  simpleRateLimit({windowMs:60000,max:10,keyPrefix:'expired-provider-verify'}),
  async (req,res)=>{
    res.set('Cache-Control','no-store, private');
    if(process.env.RENTINORBIT_STAGING!=='true') return res.status(404).json({error:'Not found'});
    if(!stripe) return res.status(503).json({error:'Stripe verification unavailable'});
    const booking=getRentalBookingById(String(req.params.bookingId||''));
    if(!booking || booking.status!=='pending' || !booking.expiresAt ||
       Date.parse(booking.expiresAt)>Date.now() ||
       (!booking.stripePaymentIntentId && !booking.securityDepositPaymentIntentId)){
      return res.status(404).json({error:'Unreconciled expired booking not found'});
    }
    const listing=getRentalListing(booking.listingId);
    const connection=getDirectMerchantConnectionByEmail(db,listing?.ownerEmail);
    if(!connection?.stripeAccountId || connection.connectApi!=='v2_merchant_direct'){
      return res.status(409).json({error:'Supplier Stripe connection requires review'});
    }
    try{
      const response={bookingId:booking.bookingId,verifiedAt:new Date().toISOString(),
        payment:null,deposit:null,requiresManualReview:true,inventoryReleased:false};
      if(booking.stripePaymentIntentId){
        const intent=await retrieveDirectChargePaymentIntent(stripe,{
          accountId:connection.stripeAccountId,paymentIntentId:booking.stripePaymentIntentId
        });
        const binding=validateRentalPaymentIntentBinding(intent,booking,connection.stripeAccountId);
        if(!binding.ok) return res.status(409).json({error:'Rental payment binding requires review'});
        response.payment={status:String(intent.status||'unknown')};
      }
      if(booking.securityDepositPaymentIntentId){
        const deposit=await retrieveDirectChargePaymentIntent(stripe,{
          accountId:connection.stripeAccountId,paymentIntentId:booking.securityDepositPaymentIntentId
        });
        const binding=validateSecurityDepositIntentBinding(deposit,booking,connection.stripeAccountId);
        if(!binding.ok) return res.status(409).json({error:'Security deposit binding requires review'});
        response.deposit={status:String(deposit.status||'unknown')};
      }
      res.json(response);
    }catch(error){
      console.warn('Expired booking provider verification failed',safeOperationalError(error));
      res.status(502).json({error:'Unable to verify Stripe provider state'});
    }
  }
);

// V130 non-secret integration capability contract.
app.get('/api/integrations/capabilities',(req,res)=>{
 res.set('Cache-Control','no-store');
 res.json({maps:{provider:process.env.MAPS_PROVIDER||'stub',configured:Boolean(process.env.MAPS_PUBLIC_TOKEN),mode:process.env.MAPS_PUBLIC_TOKEN?'live':'stub'},email:{provider:process.env.EMAIL_PROVIDER||'console',configured:Boolean(process.env.EMAIL_PROVIDER&&process.env.EMAIL_PROVIDER!=='console')},sms:{provider:process.env.SMS_PROVIDER||'disabled',configured:Boolean(process.env.SMS_PROVIDER&&process.env.SMS_PROVIDER!=='disabled')},push:{provider:process.env.PUSH_PROVIDER||'disabled',configured:Boolean(process.env.PUSH_PROVIDER&&process.env.PUSH_PROVIDER!=='disabled')},environment:process.env.NODE_ENV||'development'});
});

// V125 non-secret production readiness.
app.get('/healthz',(req,res)=>res.status(shuttingDown?503:200).json({ok:!shuttingDown,service:'rentinorbit',version:APP_VERSION}));

app.get('/api/readiness',(req,res)=>{
  res.set('Cache-Control','no-store');
  const gate=launchGate();
  res.status(gate.ready?200:503).json({ready:gate.ready,environment:runtimeConfig.nodeEnv,checks:gate.checks,blocking:gate.blocking,database:gate.database,stripe:gate.stripe,email:gate.email,version:APP_VERSION});
});

installConnectV1ReviewRoutes(app,{enabled:()=>connectV1ReviewEnabled,supplierId:connectV1ReviewOwner,getService:getConnectV1ReviewService,
 requireRole,limit:simpleRateLimit({windowMs:60000,max:5,keyPrefix:'sct-v1-reconciliation'}),origin:new URL(appUrl).origin});
installSctOnboardingRoutes(app,{requireExplicitLenderType:()=>Boolean(generalLiveV1Connect),enabled:()=>!!sctRuntime||onboardingOnlyEnabled||!!publicConnectPilot,allowed:req=>publicConnectPilot?publicConnectPilotAllows(publicConnectPilot,req.appUser):onboardingPilotSupplierAllowed(req),getService:getSctOnboarding,requireRole,rateLimit:simpleRateLimit({windowMs:60000,max:12,keyPrefix:'sct-onboarding'})});

// Stripe Connect for authenticated suppliers — V195 direct-charge merchant model.
function directStatusResponse(status,{demo=false}={}){
  const reqs=Array.isArray(status?.requirements)?status.requirements:[];
  const currentlyDue=reqs.map(entry=>{
    if(typeof entry==='string') return entry;
    // Accounts v2 requirement entries expose the actionable field path in
    // `description` (for example `identity.individual.phone`).  Treating a
    // missing legacy `reference` as "nothing due" incorrectly marked fresh
    // restricted accounts as submitted and hid the exact onboarding work.
    return entry?.description || entry?.reference || entry?.type || entry?.reason || null;
  }).filter(Boolean);
  const active=String(status?.merchantCapabilityStatus||'')==='active';
  return {
    ...status,
    detailsSubmitted:active || currentlyDue.length===0,
    payoutsEnabled:active,
    currentlyDue,
    demo
  };
}

app.post('/api/stripe/connect/create-account', requireRole('supplier','admin'), async (req,res)=>{
  try{
    if(demoPaymentsEnabled){
      const existing=getStripeConnectionByUserId(req.appUser.userId);
      const saved=existing||saveStripeConnection({userId:req.appUser.userId,userEmail:req.appUser.email,stripeAccountId:`acct_demo_${req.appUser.userId}`,connectApi:'demo_merchant_direct',transferCapabilityStatus:'not_applicable',requirements:[]});
      return res.json({accountId:saved.stripeAccountId,state:'active',connectApi:'demo_merchant_direct',merchantCapabilityStatus:'active',detailsSubmitted:true,payoutsEnabled:true,demo:true});
    }
    if(!stripe) return res.status(503).json({error:'Stripe is not configured'});
    const country=String(req.body?.country||req.appUser.country||'').trim().toUpperCase();
    const legalEntityType=String(req.body?.legalEntityType||'').trim().toLowerCase();
    if(!/^[A-Z]{2}$/.test(country)) return res.status(400).json({error:'A 2-letter supplier country code is required'});
    if(!['individual','company'].includes(legalEntityType)) return res.status(400).json({error:'Choose whether the supplier is an individual or company'});

    let existing=getDirectMerchantConnectionByUserId(db,req.appUser.userId);
    if(existing){
      if(String(existing.connectApi||'')!=='v2_merchant_direct'){
        return res.status(409).json({error:'This supplier has a legacy Stripe connection. The new Direct Charges preview is available only to newly onboarded accounts.',code:'LEGACY_CONNECT_ACCOUNT_NOT_ELIGIBLE'});
      }
      const account=await retrieveDirectMerchantAccountV2(stripe,existing.stripeAccountId);
      const parsed=directMerchantCapabilityStatus(account);
      saveDirectMerchantMetadata(db,{userId:req.appUser.userId,accountId:existing.stripeAccountId,merchantCapabilityStatus:parsed.merchantCapabilityStatus,dashboard:parsed.dashboard,feesCollector:parsed.feesCollector,lossesCollector:parsed.lossesCollector,onboardingStatus:parsed.state==='active'?'complete':'pending',requirements:parsed.requirements});
      return res.json(directStatusResponse(parsed));
    }

    // A row from an older Connect implementation must not be silently repurposed;
    // Express + Stripe-owned losses is a new-accounts-only public preview path.
    const legacy=getStripeConnectionByUserId(req.appUser.userId);
    if(legacy){
      return res.status(409).json({error:'This supplier already has a legacy Stripe account. Create a fresh supplier test account for the Direct Charges preview.',code:'LEGACY_CONNECT_ACCOUNT_NOT_ELIGIBLE'});
    }

    const account=await createDirectMerchantAccountV2(stripe,{
      email:req.appUser.email,
      displayName:req.appUser.businessName || req.appUser.displayName || req.appUser.email,
      country,
      legalEntityType
    });
    saveStripeConnection({userId:req.appUser.userId,userEmail:req.appUser.email,stripeAccountId:account.id,connectApi:'v2_merchant_direct',transferCapabilityStatus:'not_applicable',requirements:[]});
    const parsed=directMerchantCapabilityStatus(account);
    saveDirectMerchantMetadata(db,{userId:req.appUser.userId,accountId:account.id,merchantCapabilityStatus:parsed.merchantCapabilityStatus,dashboard:'express',feesCollector:'stripe',lossesCollector:'stripe',onboardingStatus:parsed.state==='active'?'complete':'pending',country,entityType:legalEntityType,requirements:parsed.requirements});
    res.json(directStatusResponse(parsed));
  }catch(err){
    console.warn('Stripe connected account creation failed',sctRuntime?String(err.code||'SCT_ONBOARDING_UNAVAILABLE'):err.message);
    res.status(400).json({error:process.env.NODE_ENV==='production'?'Unable to create Stripe connected account':err.message});
  }
});

app.post('/api/stripe/connect/onboarding-link', requireRole('supplier','admin'), async (req,res)=>{
  try{
    if(demoPaymentsEnabled) return res.json({demo:true,state:'active',clientSecret:null,mode:'demo'});
    if(!stripe) return res.status(503).json({error:'Stripe is not configured'});
    const connection=getDirectMerchantConnectionByUserId(db,req.appUser.userId);
    if(!connection) return res.status(404).json({error:'No connected account'});
    if(String(connection.connectApi||'')!=='v2_merchant_direct') return res.status(409).json({error:'Supplier account requires a new Direct Charges Connect account.',code:'SUPPLIER_CONNECT_V2_DIRECT_REQUIRED'});
    const session=await createEmbeddedOnboardingSession(stripe,connection.stripeAccountId);
    res.json({accountId:connection.stripeAccountId,clientSecret:session.client_secret,mode:'embedded'});
  }catch(err){res.status(400).json({error:process.env.NODE_ENV==='production'?'Unable to start Stripe onboarding':err.message});}
});

app.post('/api/stripe/connect/hosted-onboarding-link', requireRole('supplier','admin'), async (req,res)=>{
  try{
    if(demoPaymentsEnabled) return res.json({demo:true,state:'active',url:null});
    if(!stripe) return res.status(503).json({error:'Stripe is not configured'});
    const connection=getDirectMerchantConnectionByUserId(db,req.appUser.userId);
    if(!connection) return res.status(404).json({error:'No connected account'});
    if(String(connection.connectApi||'')!=='v2_merchant_direct') return res.status(409).json({error:'Supplier account requires a new Direct Charges Connect account.',code:'SUPPLIER_CONNECT_V2_DIRECT_REQUIRED'});
    const origin=publicOrigin(req);
    const link=await createHostedOnboardingLink(stripe,connection.stripeAccountId,{
      refreshUrl:`${origin}/?view=supplier-payouts&stripe_onboarding=refresh`,
      returnUrl:`${origin}/?view=supplier-payouts&stripe_onboarding=return`
    });
    res.json({url:link.url,expiresAt:link.expires_at||null,mode:'hosted'});
  }catch(err){res.status(400).json({error:process.env.NODE_ENV==='production'?'Unable to start Stripe onboarding':err.message});}
});

app.post('/api/stripe/connect/login-link', requireRole('supplier','admin'), async (req,res)=>{
  try{
    if(demoPaymentsEnabled) return res.json({demo:true,state:'active',url:null});
    if(!stripe) return res.status(503).json({error:'Stripe is not configured'});
    const connection=getDirectMerchantConnectionByUserId(db,req.appUser.userId);
    if(!connection) return res.status(404).json({error:'No connected account'});
    if(String(connection.connectApi||'')!=='v2_merchant_direct') return res.status(409).json({error:'Supplier account requires Direct Charges migration.',code:'SUPPLIER_CONNECT_V2_DIRECT_REQUIRED'});
    const link=await createExpressLoginLink(stripe,connection.stripeAccountId);
    res.json({url:link.url});
  }catch(err){res.status(400).json({error:process.env.NODE_ENV==='production'?'Unable to open Stripe Dashboard':err.message});}
});

app.get('/api/stripe/connect/status', requireRole('supplier','admin'), async (req,res)=>{
  try{
    if(demoPaymentsEnabled){
      let connection=getStripeConnectionByUserId(req.appUser.userId);
      if(!connection) connection=saveStripeConnection({userId:req.appUser.userId,userEmail:req.appUser.email,stripeAccountId:`acct_demo_${req.appUser.userId}`,connectApi:'demo_merchant_direct',transferCapabilityStatus:'not_applicable',requirements:[]});
      return res.json({accountId:connection.stripeAccountId,state:'active',connectApi:'demo_merchant_direct',merchantCapabilityStatus:'active',detailsSubmitted:true,payoutsEnabled:true,demo:true});
    }
    if(!stripe) return res.status(503).json({error:'Stripe is not configured'});
    const connection=getDirectMerchantConnectionByUserId(db,req.appUser.userId);
    if(!connection) return res.json({state:'not_created',connectApi:'v2_merchant_direct_target',detailsSubmitted:false,payoutsEnabled:false});
    if(String(connection.connectApi||'')!=='v2_merchant_direct') return res.json({accountId:connection.stripeAccountId,state:'migration_required',connectApi:connection.connectApi,detailsSubmitted:false,payoutsEnabled:false});
    const account=await retrieveDirectMerchantAccountV2(stripe,connection.stripeAccountId);
    const status=directMerchantCapabilityStatus(account);
    saveDirectMerchantMetadata(db,{userId:req.appUser.userId,accountId:connection.stripeAccountId,merchantCapabilityStatus:status.merchantCapabilityStatus,dashboard:status.dashboard,feesCollector:status.feesCollector,lossesCollector:status.lossesCollector,onboardingStatus:status.state==='active'?'complete':'pending',requirements:status.requirements});
    res.json(directStatusResponse(status));
  }catch(err){res.status(500).json({error:process.env.NODE_ENV==='production'?'Unable to retrieve Stripe account status':err.message});}
});

// Staging-only, read-only supplier/Stripe binding audit. No email, token,
// credentials, database mutation or third-party Stripe request.
app.get('/api/stripe/connect/booking-binding/:bookingId', requireRole('supplier','admin'), (req,res)=>{
  if(process.env.RENTINORBIT_STAGING!=='true') return res.status(404).json({error:'Not found'});
  const bookingId=String(req.params.bookingId||'');
  if(!canSupplierManageBooking(req.appUser,bookingId)) return res.status(404).json({error:'Booking not found'});
  const booking=getRentalBookingById(bookingId);
  const listing=booking?getRentalListing(booking.listingId):null;
  if(!booking||!listing) return res.status(404).json({error:'Booking not found'});
  const ownerConnection=getDirectMerchantConnectionByEmail(db,listing.ownerEmail);
  const loggedInConnection=getDirectMerchantConnectionByUserId(db,req.appUser.userId);
  const supplierOwnsListing=String(req.appUser.email||'').toLowerCase()===String(listing.ownerEmail||'').toLowerCase();
  const sameConnection=!!ownerConnection&&!!loggedInConnection&&
    ownerConnection.userId===loggedInConnection.userId&&
    ownerConnection.stripeAccountId===loggedInConnection.stripeAccountId;
  res.setHeader('Cache-Control','private, no-store');
  res.json({
    bookingId,
    bookingStatus:booking.status,
    paymentStatus:booking.paymentStatus,
    bookingHasPaymentIntent:Boolean(booking.stripePaymentIntentId),
    supplierOwnsListing,
    hasOwnerStripeConnection:Boolean(ownerConnection),
    ownerStripeAccountLast4:ownerConnection?.stripeAccountId?.slice(-4)||null,
    ownerConnectApi:ownerConnection?.connectApi||null,
    ownerDirectChargeReady:directMerchantReady(ownerConnection),
    loggedInStripeConnectionMatchesOwner:supplierOwnsListing?sameConnection:null,
    note:'This report uses current staging database bindings, not a live Stripe capability query.'
  });
});

// Read-only staging preflight for reusing an existing Accounts v2 TEST account.
// This deliberately does not create, attach, or update a Stripe connection.
app.post('/api/admin/stripe/connect/verify-existing-binding', requireRole('admin'), async (req,res)=>{
  res.setHeader('Cache-Control','private, no-store');
  if(process.env.RENTINORBIT_STAGING!=='true') return res.status(404).json({error:'Not found'});
  if(!stripe || String(process.env.STRIPE_MODE||'').toLowerCase()!=='test') {
    return res.status(409).json({error:'Staging TEST Stripe configuration required'});
  }
  const bookingId=String(req.body?.bookingId||'').trim();
  const accountId=String(req.body?.accountId||'').trim();
  if(!/^RB-[a-zA-Z0-9_-]{5,90}$/.test(bookingId) || !/^acct_[a-zA-Z0-9]{8,80}$/.test(accountId)){
    return res.status(400).json({error:'Valid bookingId and accountId required'});
  }
  const booking=getRentalBookingById(bookingId);
  const listing=booking?getRentalListing(booking.listingId):null;
  if(!booking||!listing) return res.status(404).json({error:'Booking not found'});
  const ownerEmail=String(listing.ownerEmail||'').trim().toLowerCase();
  const owner=db.prepare('SELECT user_id,role FROM app_users WHERE email=? COLLATE NOCASE').get(ownerEmail);
  const byUser=owner?getDirectMerchantConnectionByUserId(db,owner.user_id):null;
  const byEmail=getDirectMerchantConnectionByEmail(db,ownerEmail);
  const byAccount=db.prepare('SELECT user_id FROM stripe_connections WHERE stripe_account_id=?').get(accountId);
  try{
    const account=await retrieveDirectMerchantAccountV2(stripe,accountId);
    const parsed=directMerchantCapabilityStatus(account);
    const contactEmail=String(account?.contact_email||'').trim().toLowerCase();
    const responsibilities=account?.defaults?.responsibilities||{};
    const ownerMatchesStripe=!!ownerEmail && !!contactEmail && ownerEmail===contactEmail;
    const assignedUser=byAccount?db.prepare('SELECT user_id,email,role FROM app_users WHERE user_id=?').get(byAccount.user_id):null;
    const assignedConnection=byAccount?getDirectMerchantConnectionByUserId(db,byAccount.user_id):null;
    const assignedListings=assignedUser?db.prepare('SELECT COUNT(*) AS count FROM rental_listings WHERE owner_email=? COLLATE NOCASE').get(assignedUser.email)?.count||0:0;
    const assignedMatchesStripe=!!assignedUser && !!contactEmail && assignedUser.email.trim().toLowerCase()===contactEmail;
    const accountAlreadyAssigned=!!byAccount;
    const ownerHasConnection=!!byUser || !!byEmail;
    const providerCompatible=account?.livemode===false &&
      account?.dashboard==='express' &&
      parsed.merchantCapabilityStatus==='active' &&
      responsibilities.fees_collector==='stripe' &&
      responsibilities.losses_collector==='stripe';
    // No owner email, identity information, Stripe tokens, or account details in response.
    const eligibleForReview=Boolean(owner && owner.role==='supplier' &&
      ownerMatchesStripe && !accountAlreadyAssigned && !ownerHasConnection &&
      providerCompatible);
    return res.json({
      bookingFound:true,
      bookingStatus:booking.status,
      supplierUserExists:Boolean(owner),
      supplierRoleValid:owner?.role==='supplier',
      stripeAccountFound:true,
      stripeAccountTestMode:account?.livemode===false,
      ownerMatchesStripeContact:ownerMatchesStripe,
      ownerHasConnection,
      accountAlreadyAssigned,
      assignedUserExists:Boolean(assignedUser),
      assignedUserRoleValid:assignedUser?.role==='supplier',
      assignedUserMatchesStripeContact:assignedMatchesStripe,
      assignedUserIsSeedDemo:assignedMatchesStripe && contactEmail==='demo@rentinorbit.test',
      assignedUserHasListings:assignedListings>0,
      assignedListingCount:assignedListings,
      assignedConnectionReady:directMerchantReady(assignedConnection),
      providerCompatible,
      capabilityStatus:parsed.merchantCapabilityStatus,
      eligibleForReview,
      writePerformed:false,
      note:'Read-only result. No existing Stripe account was linked or modified.'
    });
  }catch(error){
    console.warn('Staging Stripe binding preflight failed',safeOperationalError(error));
    return res.status(502).json({error:'Could not verify existing Stripe account',writePerformed:false});
  }
});

// Admin-only provider-state bridge for test fixtures and recovery tooling.
// Only an authoritative, server-side Stripe response may change capabilities.
// Never accept a caller-supplied account object as proof that payments are active.
app.post('/api/admin/stripe/connect/v2-capability-sync', requireRole('admin'), async (req,res)=>{
  try{
    if(process.env.RENTINORBIT_STAGING!=='true') return res.status(404).json({error:'Not found'});
    if(!stripe) return res.status(503).json({error:'Stripe is not configured'});
    const userId=String(req.body?.userId||'').trim();
    if(!userId) return res.status(400).json({error:'userId is required'});
    const existing=getDirectMerchantConnectionByUserId(db,userId);
    if(!existing) return res.status(404).json({error:'Stripe connection not found'});
    if(String(existing.connectApi)!=='v2_merchant_direct') return res.status(409).json({error:'Legacy account cannot be automatically converted'});
    const account=await retrieveDirectMerchantAccountV2(stripe,existing.stripeAccountId);
    if(String(account?.id||'')!==String(existing.stripeAccountId)) return res.status(409).json({error:'Stripe account does not match supplier'});
    const status=directMerchantCapabilityStatus(account);
    const saved=saveDirectMerchantMetadata(db,{userId,accountId:existing.stripeAccountId,merchantCapabilityStatus:status.merchantCapabilityStatus,dashboard:status.dashboard,feesCollector:status.feesCollector,lossesCollector:status.lossesCollector,onboardingStatus:status.state==='active'?'complete':'pending',requirements:status.requirements});
    res.setHeader('Cache-Control','no-store, private');
    res.json({ok:true,status,saved:{userId:saved?.userId,accountId:saved?.stripeAccountId,connectApi:saved?.connectApi,merchantCapabilityStatus:saved?.merchantCapabilityStatus}});
  }catch(err){
    console.warn('Stripe account capability sync failed',safeOperationalError(err));
    res.status(502).json({error:'Could not verify supplier capability with Stripe'});
  }
});

function requireCheckoutEnabled(req,res,next){
 if(catalogOnly||listingIntakeOnly||onboardingOnlyRequested()||
    (stripeMode==='live'&&commercialRuntime?.mode!=='live')){
  return res.status(503).json({code:'COMMERCIAL_PAYMENTS_DISABLED'});
 }
 return next();
}

app.post('/api/payments/deposit-intent', requireCheckoutEnabled, simpleRateLimit({windowMs:60000,max:12,keyPrefix:'deposit-payment'}), requireLivePair('booking'), requireStripe, async (req,res)=>{
  try{
    const {bookingId,accessToken}=req.body||{}; if(!bookingId)return res.status(400).json({error:'bookingId is required'});
    const booking=getRentalBookingById(bookingId); if(!booking)return res.status(404).json({error:'Booking not found'});
    const user=sessionUser(req);
    const accountOwner=!!(user?.email&&String(user.email).toLowerCase()===String(booking.customerEmail||'').toLowerCase());
    const guestOwner=!user&&!!verifyBookingPaymentToken(bookingId,accessToken);
    if(!accountOwner&&!guestOwner)return res.status(403).json({error:'Booking access denied'});
    if(commercialRuntime?.depositEnabled&&commercialRuntime.owned(bookingId)){
      res.set('Cache-Control','private, no-store');
      return res.json(await commercialRuntime.authorizeDeposit(bookingId));
    }
    if(commercialRuntime?.mode==='live')return res.status(409).json({code:'COMMERCIAL_SCT_ENROLLMENT_REQUIRED',error:'Šiam užsakymui mokėjimai dar neįjungti.'});
    const sctGuard=assessLegacyDirectChargeOperation(db,bookingId);
    if(sctGuard.blocked)return res.status(409).json({code:sctGuard.blocked,error:'SCT deposit requires separate authorization'});
    if(hasStripeRentalDisputeHold(db,bookingId))
      return res.status(409).json({code:'STRIPE_DISPUTE_RECONCILIATION_REQUIRED'});
    // Security-deposit holds must not precede supplier approval or rental payment.
    if(booking.status!=='confirmed')return res.status(409).json({error:'Supplier confirmation required before deposit authorization',code:'SUPPLIER_CONFIRMATION_REQUIRED'});
    if(booking.paymentStatus!=='paid')return res.status(409).json({error:'Rental must be paid before deposit authorization',code:'RENTAL_PAYMENT_REQUIRED'});
    const amount=Math.round(Math.max(0,Number(booking.securityDepositAmount||0))*100);
    if(amount<=0)return res.status(409).json({error:'This booking does not require a security deposit'});
    const listing=getRentalListing(booking.listingId);
    const corporateDepositGate=assessCompanyRentalCheckout({customerLegalKind:booking.customerLegalKind,supplierProfile:getAccountingSupplierProfile(listing?.ownerEmail)});
    if(!corporateDepositGate.allowed)return res.status(409).json({error:corporateDepositGate.message,code:corporateDepositGate.code});
    const connection=getDirectMerchantConnectionByEmail(db,listing?.ownerEmail);
    if(!connection || !requireSupplierDirectChargeCapability(connection,res)) return;
    let intent;
    if(booking.securityDepositPaymentIntentId){
      intent=await retrieveDirectChargePaymentIntent(stripe,{accountId:connection.stripeAccountId,paymentIntentId:booking.securityDepositPaymentIntentId});
      if(String(intent.metadata?.bookingId||'')!==String(bookingId)||String(intent.metadata?.purpose||'')!=='security_deposit'||Number(intent.amount)!==amount||String(intent.currency||'').toLowerCase()!=='eur')
        return res.status(409).json({error:'Stored deposit authorization does not match this booking'});
    }else{
      intent=await createDirectSecurityDepositIntent(stripe,{accountId:connection.stripeAccountId,amountCents:amount,bookingId,listingId:booking.listingId,idempotencyKey:`booking:${bookingId}:security-deposit`});
    }
    const depositStatus=intent.status==='requires_capture'?'authorized':'authorization_pending';
    setRentalSecurityDepositProviderState(bookingId,{paymentIntentId:intent.id,providerStatus:intent.status,depositStatus});
    res.json({clientSecret:intent.client_secret,paymentIntentId:intent.id,stripeAccountId:connection.stripeAccountId,status:intent.status,depositStatus,amount:amount/100,currency:'eur'});
  }catch(err){if(err.code===LIVE_TRADER_REQUIRED)return res.status(409).json({code:err.code,error:err.message});
    console.warn('Deposit authorization failed',err.message);res.status(400).json({error:process.env.NODE_ENV==='production'?'Unable to prepare security deposit':err.message});}
});

async function processExpiredBookings(){
  const expiredIds=expireStalePendingBookings();
  for(const bookingId of expiredIds){
    if(hasStripeRentalDisputeHold(db,bookingId)) continue;
    try{
      const booking=getRentalBookingById(bookingId); if(!booking)continue;
      // Never attempt a connected-account Stripe operation for a platform SCT charge.
      if(assessLegacyDirectChargeOperation(db,bookingId).blocked)continue;
      const listing=getRentalListing(booking.listingId);
      const connection=getDirectMerchantConnectionByEmail(db,listing?.ownerEmail);
      if(stripe && connection?.stripeAccountId && booking.stripePaymentIntentId && booking.paymentStatus!=='paid'){
        const pi=await retrieveDirectChargePaymentIntent(stripe,{accountId:connection.stripeAccountId,paymentIntentId:booking.stripePaymentIntentId});
        if(new Set(['requires_payment_method','requires_confirmation','requires_action','requires_capture']).has(pi.status)){
          await cancelDirectChargePaymentIntent(stripe,{accountId:connection.stripeAccountId,paymentIntentId:pi.id,idempotencyKey:`booking:${bookingId}:expiry-payment-cancel`});
        }
      }
      if(stripe && connection?.stripeAccountId && booking.securityDepositPaymentIntentId && !['released','captured'].includes(booking.securityDepositStatus)){
        const dpi=await retrieveDirectChargePaymentIntent(stripe,{accountId:connection.stripeAccountId,paymentIntentId:booking.securityDepositPaymentIntentId});
        if(String(dpi.id||'')!==String(booking.securityDepositPaymentIntentId) ||
           String(dpi.metadata?.bookingId||'')!==String(bookingId) ||
           String(dpi.metadata?.purpose||'')!=='security_deposit' ||
           Number(dpi.amount)!==Math.round(Number(booking.securityDepositAmount||0)*100) ||
           String(dpi.currency||'').toLowerCase()!=='eur'){
          throw new Error('Expired booking deposit does not match provider authorization');
        }
        if(new Set(['requires_capture','requires_payment_method','requires_confirmation','requires_action']).has(dpi.status)){
          await cancelDirectChargePaymentIntent(stripe,{accountId:connection.stripeAccountId,paymentIntentId:dpi.id,idempotencyKey:`booking:${bookingId}:expiry-deposit-cancel`});
        }else if(dpi.status!=='canceled'){
          // Processing or captured deposits must not be falsely marked released.
          throw new Error('Expired booking deposit requires provider reconciliation');
        }
        setRentalSecurityDepositProviderState(bookingId,{paymentIntentId:dpi.id,providerStatus:'canceled',depositStatus:'released'});
        resolveRentalSecurityDeposit(bookingId,{status:'released',resolution:'Booking expired before completion; deposit authorization released.'});
      }
      if(booking.customerEmail)createRentalNotification({uniqueKey:`booking:${bookingId}:expired:customer`,audience:'customer',userEmail:booking.customerEmail,bookingId,type:'booking.expired',title:'Booking request expired',message:'This booking request expired before payment/confirmation was completed. No active reservation remains.'});
      if(listing?.ownerEmail)createRentalNotification({uniqueKey:`booking:${bookingId}:expired:supplier`,audience:'supplier',userEmail:listing.ownerEmail,bookingId,type:'booking.expired',title:'Booking request expired',message:`The pending request for ${listing.title} expired and its availability has been released.`});
    }catch(err){console.warn('Expired booking cleanup failed',bookingId,err.message)}
  }
  return expiredIds;
}
const BOOKING_EXPIRY_SWEEP_MS=Math.max(60000,Number(process.env.BOOKING_EXPIRY_SWEEP_MS||60000));
const bookingExpiryTimer=(catalogOnly||listingIntakeOnly)?null:setInterval(()=>backupWrites.writer(()=>processExpiredBookings()).catch(err=>console.warn('Booking expiry sweep failed',err.message)),BOOKING_EXPIRY_SWEEP_MS);
bookingExpiryTimer?.unref?.();

app.post('/api/payments/create-intent', requireCheckoutEnabled, simpleRateLimit({windowMs:60000,max:20,keyPrefix:'payment'}), requireLivePair('booking'), async (req,res)=>{
  try{
    await processExpiredBookings();
    const {bookingId,paymentToken}=req.body||{};
    const booking=getRentalBookingById(bookingId);
    if(!booking) return res.status(404).json({error:'Booking not found'});
    const paymentUser=sessionUser(req);
    const accountOwner=!!(paymentUser?.email&&String(paymentUser.email).toLowerCase()===String(booking.customerEmail||'').toLowerCase());
    const guestOwner=!paymentUser&&!!verifyBookingPaymentToken(bookingId,paymentToken);
    if(!accountOwner&&!guestOwner) return res.status(403).json({error:'Booking access denied'}); /* STAGING_PAYMENT_OWNER_ACCESS_V2 */
    if(sctRuntime?.owned(bookingId)){
      // Only established TEST wallet owners can bind the optional Customer.
      // Guests, prior unbound intents, deposits and all LIVE paths remain unchanged.
      const wallet=testCardWallet&&accountOwner&&['customer','supplier'].includes(paymentUser.role)?testCardWallet:null;
      const customer=wallet?.knownCustomer(paymentUser);
      const {sandboxPaymentCustomer,...intent}=await sctRuntime.createPayment(bookingId,customer?{sandboxPaymentCustomer:customer}:undefined);
      if(wallet&&customer&&customer===sandboxPaymentCustomer&&intent.paymentStage!=='deposit'&&['requires_payment_method','requires_confirmation'].includes(intent.status)){
        try{intent.customerSessionClientSecret=await wallet.paymentSession(paymentUser,customer);}catch{
          // Stripe may deny restricted-key Customer Session calls. Keep one-off payment available.
          intent.savedCardsUnavailable=true;
        }
      }
      return res.json(intent);
    }
    if(commercialRuntime?.mode==='live')return res.status(409).json({code:'COMMERCIAL_SCT_ENROLLMENT_REQUIRED',error:'Šiam užsakymui mokėjimai dar neįjungti.'});
    const sctGuard=assessLegacyDirectChargeOperation(db,bookingId);
    if(sctGuard.blocked)return res.status(409).json({code:sctGuard.blocked,error:'SCT booking requires separate payment flow'});
    if(hasStripeRentalDisputeHold(db,bookingId))
      return res.status(409).json({code:'STRIPE_DISPUTE_RECONCILIATION_REQUIRED'});
    if(!['pending','confirmed'].includes(booking.status)){
      return res.status(409).json({error:`Booking cannot be paid in status ${booking.status}`});
    }
    // A successfully paid booking must never re-enter checkout, even if its
    // lifecycle status is still 'confirmed'. Reject before touching Stripe.
    if(['paid','succeeded','refunded','partially_refunded'].includes(String(booking.paymentStatus||'').toLowerCase()) || booking.stripeRefundId){
      return res.status(409).json({error:'This booking has already been paid or refunded',code:'BOOKING_PAYMENT_FINAL'});
    }

    const listing=getRentalListing(booking.listingId);
    const b2bPaymentGate=assessCompanyRentalCheckout({customerLegalKind:booking.customerLegalKind,supplierProfile:getAccountingSupplierProfile(listing?.ownerEmail)});
    if(!b2bPaymentGate.allowed)return res.status(409).json({error:b2bPaymentGate.message,code:b2bPaymentGate.code});
    // Payment, authorization and Stripe intent creation are forbidden until
    // the supplier confirms a request booking, in ALL environments.
    const preauthorizeRequest=false;
    if(booking.status!=='confirmed'){
      return res.status(409).json({error:'Supplier confirmation is required before payment.',code:'SUPPLIER_CONFIRMATION_REQUIRED'});
    }
    const amount=Math.round(Number(booking.orderValue||0)*100);
    if(amount<50) return res.status(400).json({error:'Booking amount is too small'});

    // An existing Stripe intent must retain the commission agreed when it
    // was created. A supplier plan change must not invalidate an in-flight
    // customer payment or rewrite its original accounting.
    const storedPricing=getBookingPricingSnapshot(db,booking.bookingId);
    const currentPricing=calculateBookingPricingForSupplier(db,{supplierEmail:listing?.ownerEmail,bookingAmountCents:amount});
    const pricing=storedPricing||currentPricing;
    if(storedPricing && (
      Number(storedPricing.bookingAmountCents)!==amount ||
      Number(storedPricing.commissionAmountCents)<0 ||
      !Number.isSafeInteger(Number(storedPricing.commissionAmountCents)) ||
      Number(storedPricing.supplierAmountCents)!==amount-Number(storedPricing.commissionAmountCents) ||
      String(storedPricing.currency||'').toLowerCase()!=='eur'
    )) return res.status(409).json({error:'Stored booking pricing does not match the booking',code:'BOOKING_PRICING_MISMATCH'});
    const platformFee=pricing.commissionAmountCents;
    const supplierAmount=pricing.supplierAmountCents;
    if(demoPaymentsEnabled){
      const paymentIntentId=booking.stripePaymentIntentId?.startsWith('demo_pi_')?booking.stripePaymentIntentId:`demo_pi_${crypto.randomUUID()}`;
      saveBookingPricingSnapshot(db,{bookingId:booking.bookingId,pricing});
      const updated=setBookingPaymentDetails({bookingId:booking.bookingId,paymentIntentId,paymentStatus:'requires_payment_method',platformFeeAmount:platformFee/100,supplierAmount:supplierAmount/100,paymentProvider:'demo'});
      setBookingPayoutDetails(booking.bookingId,{status:'pending',amount:supplierAmount/100,reference:`demo_po_${booking.bookingId}`});
      return res.json({provider:'demo',demo:true,paymentIntentId,status:updated.paymentStatus,amount:amount/100,platformFee:platformFee/100,supplierAmount:supplierAmount/100,securityDeposit:Number(booking.securityDepositAmount||0)});
    }
    if(!stripe) return res.status(503).json({error:'Stripe is not configured'});
    const connection=getDirectMerchantConnectionByEmail(db,listing?.ownerEmail);
    if(!connection) return res.status(409).json({error:'Supplier has not connected Stripe yet'});
    if(!requireSupplierDirectChargeCapability(connection,res)) return;

    let intent;
    if(booking.stripePaymentIntentId){
      intent=await retrieveDirectChargePaymentIntent(stripe,{accountId:connection.stripeAccountId,paymentIntentId:booking.stripePaymentIntentId});
      const intentBookingId=String(intent.metadata?.bookingId||'');
      const intentPurpose=String(intent.metadata?.purpose||'');
      if(intentBookingId!==String(booking.bookingId) || Number(intent.amount)!==amount || String(intent.currency||'').toLowerCase()!=='eur' || intentPurpose!=='rental_payment' || Number(intent.application_fee_amount)!==platformFee){
        return res.status(409).json({error:'Stored payment intent does not match this booking'});
      }
      if(intent.status==='canceled') return res.status(409).json({error:'Payment intent was cancelled; create a new booking payment attempt'});
      if(preauthorizeRequest && intent.capture_method!=='manual') return res.status(409).json({error:'Existing payment intent is not an authorization',code:'PREAUTH_INTENT_MISMATCH'});
      saveBookingPricingSnapshot(db,{bookingId:booking.bookingId,pricing});
    }else{
      intent=await createDirectChargePaymentIntent(stripe,{
        accountId:connection.stripeAccountId,
        amountCents:amount,
        applicationFeeCents:platformFee,
        currency:'eur',
        idempotencyKey:`booking:${booking.bookingId}:rental-payment`,
        manualCapture:preauthorizeRequest,
        metadata:{bookingId:booking.bookingId,listingId:booking.listingId,purpose:'rental_payment',supplierEmail:String(listing?.ownerEmail||''),paymentFlow:preauthorizeRequest?'preauthorize_then_capture':'pay_after_confirmation'}
      });
      saveBookingPricingSnapshot(db,{bookingId:booking.bookingId,pricing});
      setBookingPaymentDetails({bookingId:booking.bookingId,paymentIntentId:intent.id,paymentStatus:intent.status,platformFeeAmount:platformFee/100,supplierAmount:supplierAmount/100,paymentProvider:'stripe'});
    }

    res.json({
      clientSecret:intent.client_secret,
      paymentIntentId:intent.id,
      stripeAccountId:connection.stripeAccountId,
      captureMethod:intent.capture_method,
      preauthorization:preauthorizeRequest || (intent.capture_method==='manual' && intent.metadata?.paymentFlow==='preauthorize_then_capture'),
      status:intent.status,
      amount:amount/100,
      platformFee:platformFee/100,
      supplierAmount:supplierAmount/100
    });
  }catch(err){
    if(err.code===LIVE_TRADER_REQUIRED)return res.status(409).json({code:err.code,error:err.message});
    console.warn('Payment intent creation failed',err.message);
    res.status(400).json({error:process.env.NODE_ENV==='production'?'Unable to prepare payment':err.message});
  }
});

app.post('/api/payments/demo/confirm', requireCheckoutEnabled, simpleRateLimit({windowMs:60000,max:30,keyPrefix:'demo-payment'}), async (req,res)=>{
  try{
    if(!demoPaymentsEnabled) return res.status(404).json({error:'Demo payments are disabled'});
    const {bookingId,paymentToken,outcome='succeeded'}=req.body||{};
    const user=sessionUser(req);
    const booking=getRentalBookingById(bookingId);
    if(!booking) return res.status(404).json({error:'Booking not found'});
    const accountOwner=!!(user?.email&&String(user.email).toLowerCase()===String(booking.customerEmail||'').toLowerCase());
    const guestOwner=!user&&!!verifyBookingPaymentToken(bookingId,paymentToken);
    if(!accountOwner&&!guestOwner) return res.status(403).json({error:'Booking access denied'});
    if(!['pending','confirmed'].includes(booking.status))
      return res.status(409).json({error:'Booking is no longer payable',code:'BOOKING_PAYMENT_FINAL'});
    if(['paid','succeeded','refunded','partially_refunded'].includes(String(booking.paymentStatus||'').toLowerCase())||booking.stripeRefundId)
      return res.status(409).json({error:'Payment was already completed or refunded',code:'BOOKING_PAYMENT_FINAL'});
    const listingForPayment=getRentalListing(booking.listingId);
    if(booking.status!=='confirmed')
      return res.status(409).json({error:'Supplier confirmation required before payment',code:'SUPPLIER_CONFIRMATION_REQUIRED'});
    if(booking.paymentProvider!=='demo'||!String(booking.stripePaymentIntentId||'').startsWith('demo_pi_'))
      return res.status(409).json({error:'Demo checkout must be initiated before confirmation',code:'PAYMENT_INTENT_REQUIRED'});
    if(!['failed','succeeded'].includes(outcome))
      return res.status(400).json({error:'Invalid demo payment result',code:'INVALID_PAYMENT_OUTCOME'});
    if(outcome==='failed'){
      const failed=setBookingPaymentDetails({bookingId,paymentIntentId:booking.stripePaymentIntentId||`demo_pi_${crypto.randomUUID()}`,paymentStatus:'failed',platformFeeAmount:booking.platformFeeAmount||0,supplierAmount:booking.supplierAmount||0,paymentProvider:'demo'});
      return res.status(402).json({provider:'demo',status:'failed',error:'Demo card was declined.',booking:failed});
    }
    const paid=setBookingPaymentDetails({bookingId,paymentIntentId:booking.stripePaymentIntentId||`demo_pi_${crypto.randomUUID()}`,paymentStatus:'paid',platformFeeAmount:booking.platformFeeAmount||0,supplierAmount:booking.supplierAmount||0,paymentProvider:'demo'});
    let deposit={status:'not_required',amount:0};
    const depositAmount=Math.max(0,Number(paid.securityDepositAmount||0));
    if(depositAmount>0){
      const depositIntentId=paid.securityDepositPaymentIntentId||`demo_dep_${crypto.randomUUID()}`;
      setRentalSecurityDepositProviderState(bookingId,{paymentIntentId:depositIntentId,providerStatus:'requires_capture',depositStatus:'authorized'});
      deposit={status:'authorized',amount:depositAmount,paymentIntentId:depositIntentId};
    }
    if(paid.customerEmail) createRentalNotification({uniqueKey:`demo-payment:${bookingId}:customer`,audience:'customer',userEmail:paid.customerEmail,bookingId,type:'payment.succeeded',title:'Test payment completed',message:`Demo payment of €${Number(paid.orderValue||0).toFixed(2)} completed. No real money was charged.`});
    const listing=getRentalListing(paid.listingId);
    if(listing?.bookingMode==='instant' && getRentalBookingById(bookingId)?.status==='pending'){
      const confirmed=updateRentalBookingStatus(bookingId,'confirmed');
      markSupplierResponded(bookingId);
      // Instant booking approval is not a supplier signature.
      try{queueBookingStatusEmail(confirmed,'confirmed',{message:'Instant Book confirmed automatically after payment.'})}catch{}
    }
    if(listing?.ownerEmail) createRentalNotification({uniqueKey:`demo-payment:${bookingId}:supplier`,audience:'supplier',userEmail:listing.ownerEmail,bookingId,type:'payment.succeeded',title:listing.bookingMode==='instant'?'Instant booking confirmed':'Test payment received',message:listing.bookingMode==='instant'?`Booking ${bookingId} was confirmed automatically.`:`Booking ${bookingId} is paid in demo mode and ready for confirmation.`});
    res.json({provider:'demo',demo:true,status:'paid',booking:getRentalBookingById(bookingId),deposit});
  }catch(err){res.status(400).json({error:err.message});}
});

// Read persistent webhook event log from SQLite.
app.get('/api/stripe/webhook-events', requireRole('admin'), (req, res) => {
  const { limit = 50, type = null, status = null, from = null, to = null } = req.query;
  const safeLimit=Math.max(1,Math.min(200,Number(limit)||50));
  const events = listWebhookEvents({ limit:safeLimit, type, status, from, to });
  res.set('Cache-Control','no-store, private');
  res.json({ events });
});

// Demo webhook-event simulator for UI testing.
// This does NOT forge a signed Stripe webhook; it only returns a sample event payload.
app.post('/api/stripe/connect/simulate-event', requireRole('admin'), (req, res) => {
  if(process.env.NODE_ENV==='production' && process.env.ENABLE_STRIPE_SIMULATOR!=='true'){
    return res.status(404).json({error:'Not found'});
  }
  const { type = 'account.updated', supplierId = 'demo', fail = false, eventId = null } = req.body || {};

  const event = {
    id: eventId || `evt_sim_${Date.now()}`,
    object: 'event',
    type,
    livemode: false,
    created: Math.floor(Date.now() / 1000),
    account: `acct_sim_${supplierId}`,
    data: {
      object: {
        id: `acct_sim_${supplierId}`,
        details_submitted: type !== 'account.created',
        payouts_enabled: type === 'account.updated',
        charges_enabled: type === 'account.updated'
      }
    }
  };

  const existingOrNew = insertSimulatedWebhook({
    eventId: event.id,
    type: event.type,
    account: event.account,
    status: fail ? 'failed' : 'processed',
    error: fail ? 'Simulated processing error' : null,
    source: 'simulator',
    payload: event
  });

  console.log('[Simulated webhook]', event.type, event.id);
  res.json({ ...event, log: existingOrNew });
});



// V62: live availability inputs must be bounded and must never be served stale.
function parseRentalDate(value,label){
  const text=String(value||'');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(text)) throw new Error(`${label} must use YYYY-MM-DD`);
  const date=new Date(`${text}T00:00:00Z`);
  if(Number.isNaN(date.getTime()) || date.toISOString().slice(0,10)!==text) throw new Error(`${label} is invalid`);
  return date;
}
function validateAvailabilityWindow(startValue,endValue,{maxDays=366,allowPast=false}={}){
  const start=parseRentalDate(startValue,'startDate');
  const end=parseRentalDate(endValue,'endDate');
  if(end<=start) throw new Error('endDate must be after startDate');
  const days=(end-start)/86400000;
  if(days>maxDays) throw new Error(`Rental window cannot exceed ${maxDays} days`);
  if(!allowPast){
    const now=new Date();
    const todayUtc=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()));
    if(start<todayUtc) throw new Error('startDate cannot be in the past');
    if(start>new Date(todayUtc.getTime()+730*86400000)) throw new Error('startDate is too far in the future');
  }
  return {start,end,days};
}
function validateRequestedQuantity(value){
  const quantity=Number(value);
  if(!Number.isInteger(quantity) || quantity<1 || quantity>999) throw new Error('quantity must be an integer from 1 to 999');
  return quantity;
}
function noStoreAvailability(res){
  res.setHeader('Cache-Control','no-store, max-age=0');
  res.setHeader('Pragma','no-cache');
}

// ---- Rental availability / anti-double-booking API ----
app.post('/api/rentals/listings/sync', requireRole('supplier','admin'), (req, res) => {
  try {
    const items = Array.isArray(req.body?.listings) ? req.body.listings : [];
    const synced = [];
    for(const raw of items.slice(0,250)){
      const item=validateSupplierListingInput(raw);
      const existing=getRentalListing(item.id);
      if(existing?.ownerEmail &&
         existing.ownerEmail.toLowerCase()!==req.appUser.email.toLowerCase() &&
         req.appUser.role!=='admin'){
        continue;
      }
      // Legacy cache sync cannot create, edit, or submit moderation revisions.
      if(existing && existing.ownerEmail?.toLowerCase()===req.appUser.email.toLowerCase()) synced.push(existing);

    }
    res.json({ synced });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/rentals/availability', simpleRateLimit({windowMs:60000,max:120,keyPrefix:'availability'}), (req, res) => {
  try {
    const { listingId, startDate, endDate, quantity = 1 } = req.query;
    if (!listingId || !startDate || !endDate) {
      return res.status(400).json({ error: 'listingId, startDate and endDate are required' });
    }
    const listing=getRentalListing(listingId);
    const actor=sessionUser(req);
    if(!getPublicRentalListing(listingId) && !(listing && actor &&
      (actor.role==='admin'||(actor.role==='supplier'&&actor.email===listing.ownerEmail))))
      return res.status(404).json({error:'Listing not found'});
    const {days}=validateAvailabilityWindow(startDate,endDate);
    const minimumRentalDays=Number(getFullRentalListing(listingId)?.minimumRentalDays||1);
    const requestedQuantity=validateRequestedQuantity(quantity);
    const availability = getAvailability({
      listingId,
      startDate,
      endDate,
      requestedQuantity
    });
    if (!availability) return res.status(404).json({ error: 'Listing not found' });
    noStoreAvailability(res);
    res.json({...availability,minimumRentalDays,available:availability.available&&days>=minimumRentalDays});
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/supplier/listings/:listingId/calendar-block',requireRole('supplier'),(req,res)=>{
  const {listingId}=req.params;
  const listing=getRentalListing(listingId);
  if(!listing || listing.ownerEmail?.toLowerCase()!==req.appUser.email?.toLowerCase())
    return res.status(404).json({error:'Listing not found'});
  const {date,blocked}=req.body||{};
  if(typeof date!=='string'||typeof blocked!=='boolean')
    return res.status(400).json({code:'INVALID_CALENDAR_BLOCK'});
  try {
    const day=parseRentalDate(date,'date');
    const next=new Date(day.getTime()+86400000).toISOString().slice(0,10);
    validateAvailabilityWindow(date,next,{maxDays:1});
  } catch {
    return res.status(400).json({code:'INVALID_CALENDAR_BLOCK'});
  }
  setRentalListingDateBlocked({listingId,date,blocked});
  noStoreAvailability(res);
  res.json({date,blocked});
});

app.get('/api/rentals/calendar', simpleRateLimit({windowMs:60000,max:60,keyPrefix:'calendar'}), (req, res) => {
  try {
    const { listingId, fromDate, toDate } = req.query;
    if (!listingId || !fromDate || !toDate) {
      return res.status(400).json({ error: 'listingId, fromDate and toDate are required' });
    }
    const listing=getRentalListing(listingId);
    const actor=sessionUser(req);
    if(!getPublicRentalListing(listingId) && !(listing && actor &&
      (actor.role==='admin'||(actor.role==='supplier'&&actor.email===listing.ownerEmail))))
      return res.status(404).json({error:'Listing not found'});
    validateAvailabilityWindow(fromDate,toDate,{maxDays:93});
    const calendar = getAvailabilityCalendar({ listingId, fromDate, toDate });
    if (!calendar) return res.status(404).json({ error: 'Listing not found' });
    noStoreAvailability(res);
    res.json(calendar);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/rentals/bookings', simpleRateLimit({windowMs:60000,max:12,keyPrefix:'booking-create'}), requireLivePair('listing'), bookingIdempotency, (req, res) => {
  try {
    const {
      listingId, startDate, endDate, quantity = 1, status = 'pending',
      customerName = null, customerEmail = null, customerPhone = null,
      accommodationName = null, deliveryCity = null, deliveryAddress = null,
      roomNumber = null, contactPerson = null, deliveryInstructions = null,
      orderValue = null, termsAccepted = false, rentalStartTime = null,
      customerLegalKind = 'individual', customerCompanyName = null
    } = req.body || {};
    if (!listingId || !startDate || !endDate) {
      return res.status(400).json({ error: 'listingId, startDate and endDate are required' });
    }
    if(termsAccepted!==true){
      return res.status(400).json({error:'Rental terms must be accepted before booking',code:'TERMS_REQUIRED'});
    }
    validateAvailabilityWindow(startDate,endDate);
    const qty=validateRequestedQuantity(quantity);
    const sessionUserForValidation=sessionUser(req);
    if(commercialRuntime&&!['customer','supplier'].includes(sessionUserForValidation?.role))return res.status(401).json({code:'COMMERCIAL_RENTER_ACCOUNT_REQUIRED',error:'Prisijunkite prieš komercinę rezervaciją: reikės atskirai patvirtinti grąžinimą.'});
    const emailForValidation=sessionUserForValidation?.email || customerEmail || '';
    if(emailForValidation && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(emailForValidation))){
      return res.status(400).json({error:'Valid customer email is required'});
    }
    if(customerName && String(customerName).length>120){
      return res.status(400).json({error:'Customer name is too long'});
    }
    if(customerPhone && String(customerPhone).length>40){
      return res.status(400).json({error:'Customer phone is too long'});
    }
    const inventoryListing=getRentalListing(listingId);
    const listingForBooking=getPublicRentalListing(listingId);
    if(!inventoryListing || !listingForBooking || listingForBooking.moderationStatus==='blocked' || inventoryListing.lifecycleStatus!=='active'){
      return res.status(404).json({error:'Listing not found'});
    }
    if(listingForBooking.bookingMode==='instant')return res.status(409).json({code:'MANUAL_SUPPLIER_APPROVAL_REQUIRED',error:'Šį skelbimą nuomotojas turi atnaujinti į rezervaciją pagal užklausą.'});
    const legalKind=String(customerLegalKind||'');
    if(!['individual','company'].includes(legalKind))return res.status(400).json({error:'Pasirinkite, ar nuomininkas yra privatus asmuo, ar įmonė.',code:'CUSTOMER_LEGAL_KIND_INVALID'});
    if(legalKind==='company' && (!String(customerCompanyName||'').trim()||String(customerCompanyName).length>180))return res.status(400).json({error:'Įrašykite įmonės pavadinimą.',code:'CUSTOMER_COMPANY_NAME_REQUIRED'});
    const sellerForTax=getAccountingSupplierProfile(listingForBooking.ownerEmail);
    const b2bGate=assessCompanyRentalCheckout({customerLegalKind:legalKind,supplierProfile:sellerForTax});
    if(!b2bGate.allowed)return res.status(409).json({error:b2bGate.message,code:b2bGate.code});
    const authenticatedUser=sessionUser(req);
    const effectiveCustomerEmail=authenticatedUser?.email || customerEmail || null;
    if(effectiveCustomerEmail && String(listingForBooking.ownerEmail||'').toLowerCase()===String(effectiveCustomerEmail).toLowerCase()){
      return res.status(403).json({code:'OWN_LISTING_BOOKING_FORBIDDEN'});
    }
    const effectiveCustomerName=authenticatedUser?.displayName || authenticatedUser?.name || customerName || null;
    const supplierTimezone=supplierTimezoneForListing(listingForBooking);
    // Legacy API clients without a time may still book, but receive a
    // conservative midnight cutoff, never an invented local pickup time.
    const rentalStartAt=rentalStartTime ? resolveRentalStart({startDate,startTime:rentalStartTime,timeZone:supplierTimezone}) : null;
    if(rentalStartAt && new Date(rentalStartAt).getTime()<=Date.now()) return res.status(400).json({error:'Rental start must be in the future'});
    const minimumRentalDays=Number(listingForBooking.minimumRentalDays||1);
    if(validateAvailabilityWindow(startDate,endDate).days<minimumRentalDays) return res.status(400).json({code:'MINIMUM_RENTAL_DAYS',minimumRentalDays});
    const authoritativePrice=calculateAuthoritativeBookingTotal(listingForBooking,{
      startDate,endDate,quantity:qty,deliveryCity,deliveryAddress,accommodationName
    });
    const bookingId = `RB-${Date.now()}-${Math.random().toString(36).slice(2,8)}`;
    if(sctRuntime){
      if(!authenticatedUser) return res.status(401).json({error:'SCT requires an authenticated renter'});
      if(authoritativePrice.securityDeposit!==0&&!commercialRuntime?.depositEnabled)return res.status(409).json({code:'SCT_TEST_DEPOSIT_REQUIRES_SEPARATE_FLOW'});
      if(commercialRuntime?.mode==='live')commercialRuntime.assertPilotListing(listingId,{start:true,session:authenticatedUser,
        price:{rent:authoritativePrice.total,deposit:authoritativePrice.securityDeposit}});
      sctRuntime.newBookingRecipient(listingForBooking.ownerEmail);
    }
    const commercialFullRefund=Boolean(commercialRuntime)&&!(process.env.NODE_ENV==='test'&&process.env.COMMERCIAL_CANCELLATION_REHEARSAL==='true');
    const result = db.transaction(()=>{
    const {revision,listingSha256,declarations,currentDeclarations}=approvedListingRiskEvidence(listingId,listingForBooking.ownerEmail);
    if((commercialRuntime||(process.env.NODE_ENV==='test'&&process.env.RENTINORBIT_TEST_REQUIRE_LISTING_RISK==='true'))&&(!revision||!currentDeclarations.length))
      throw Object.assign(new Error('Nuomotojas turi atnaujinti skelbimą ir patvirtinti atsakomybės sąlygas prieš priimant naujas rezervacijas.'),{code:'LISTING_RISK_RECONFIRMATION_REQUIRED'});
    const created=createRentalBookingAtomic({
      bookingId,
      listingId,
      startDate,
      endDate,
      rentalStartAt,rentalStartTime:rentalStartTime||null,rentalTimeZone:supplierTimezone,
      commercialFullRefund,
      quantity: qty,
      status: 'pending',
      customerName:effectiveCustomerName,
      customerEmail:effectiveCustomerEmail,
      customerPhone,
      customerLegalKind:legalKind,
      customerCompanyName:legalKind==='company'?String(customerCompanyName).trim():null,
      accommodationName,
      deliveryCity,
      deliveryAddress,
      roomNumber,
      contactPerson,
      deliveryInstructions,
      orderValue:authoritativePrice.total,
      securityDepositAmount:authoritativePrice.securityDeposit,
      holdMinutes:Number(process.env.BOOKING_HOLD_MINUTES || 30)
    });
    if(commercialRuntime){
      const bookingAmountCents=Math.round(authoritativePrice.total*100);
      const owner=testPricingOffers?db.prepare('SELECT user_id FROM app_users WHERE email=? COLLATE NOCASE').get(listingForBooking.ownerEmail):null;
      const offer=owner?effectivePricingOffer(db,owner.user_id):null;
      const pricing=offer?{snapshot:calculateSupplierPricing({bookingAmountCents,plan:offer,pricingSource:'accepted_pricing_offer:'+offer.offerId})}:
        calculateBookingPricingForSupplier(db,{supplierEmail:listingForBooking.ownerEmail,bookingAmountCents});
      if(!offer&&(pricing.snapshot.planCode!=='STARTER'||pricing.snapshot.commissionBps!==1500||pricing.snapshot.monthlyFeeCents!==0))
        throw Object.assign(Error('Komerciniam paleidimui galimas tik STARTER planas.'),{code:'COMMERCIAL_STARTER_PLAN_REQUIRED'});
      saveBookingPricingSnapshot(db,{bookingId,pricing});
    }
    if(sctRuntime)sctRuntime.enrollNewBooking(bookingId,listingForBooking.ownerEmail,authenticatedUser);
    const capturedAt=new Date().toISOString();
    const binding={bookingId,listingId,revision,listingSha256,capturedAt,declarations,
      status:revision?(declarations.length?'revision-and-consent-captured':'revision-captured-consent-missing'):'legacy-revision-unavailable'};
    db.prepare('INSERT INTO booking_listing_revision_evidence_v1 (booking_id,listing_id,revision,evidence_json,captured_at) VALUES(?,?,?,?,?)')
      .run(String(bookingId),String(listingId),revision,JSON.stringify(binding),capturedAt);
    return created;}).immediate();
    const agreement=createRentalAgreement({
      bookingId,
      termsVersion:'rentinorbit-rental-v4'+(commercialRuntime?'-bilateral-commission-v1':''),
      // Agreeing to platform checkout terms does not replace signing the
      // booking-specific rental agreement. Each party accepts explicitly.
      customerAcceptedAt:null,
      snapshot:{
        platform:'RentInOrbit',bookingId,listingId,listingTitle:listingForBooking.title,
        customerUserId:authenticatedUser?.userId||null,
        supplierTraderStatus:getSupplierTraderDisclosure(listingForBooking.ownerEmail).status,
        supplierEmail:listingForBooking.ownerEmail||null,customerName:effectiveCustomerName||null,customerEmail:effectiveCustomerEmail||null,
        customerLegalKind:legalKind, customerCompanyName:legalKind==='company'?String(customerCompanyName).trim():null,
        startDate,endDate,rentalStartAt,rentalStartTime:rentalStartTime||null,rentalTimeZone:supplierTimezone,quantity:qty,currency:'EUR',rentalAmount:authoritativePrice.rental,deliveryFee:authoritativePrice.delivery,
        total:authoritativePrice.total,securityDeposit:authoritativePrice.securityDeposit,
        cancellationPolicy:result.booking.cancellationPolicySnapshot||listingForBooking.cancellationPolicy||'moderate',
        cancellationPolicyVersion:result.booking.cancellationPolicyVersion,
        terms:[
          ...(commercialRuntime?[
            'Tarpininkavimo paslauga laikoma užbaigta, kai abi šalys atskirai patvirtina tinkamą daikto grąžinimą ir nėra neišspręsto ginčo ar išmokos sulaikymo. Tuo metu platforma išrašo sąskaitą tik už savo 15 % komisinį ir inicijuoja 85 % pervedimą į nuomotojo Stripe balansą. Stripe apdorojimo, Connect ir banko išmokų kaštus dengia platforma. Pervedimas į Stripe balansą nėra banko išmoka.',
            'Jei komisinis sumažėja po sąskaitos išrašymo, parengiamas susietas kreditinis dokumentas, originalas išsaugomas. Visiškai atšaukus iki paslaugos užbaigimo ir komisiniui esant nuliui, komisinio sąskaita neišrašoma.'
          ]:[]),
          'Nuomotojas patvirtina, kad turi teisę nuomoti skelbime aprašytą daiktą, pateikia tikslią informaciją apie būklę, komplektaciją, saugų naudojimą ir sutartą perdavimo būdą.',
          'Nuomininkas naudoja daiktą pagal paskirtį, laikosi pateiktų saugos instrukcijų, saugo komplektaciją ir laiku grąžina daiktą pagal rezervacijos sąlygas, atsižvelgiant į įprastą nusidėvėjimą.',
          'Nuomotojas savanoriškai pasirenka, ar priimti rezervaciją, įvertina nuomos riziką ir pats sprendžia dėl daikto draudimo. RentInOrbit neteikia daikto draudimo ir negarantuoja žalos, vagystės, praradimo ar negrąžinimo nuostolių atlyginimo. Tai nepanaikina privalomų platformos pareigų ar atsakomybės už jos veiksmus.',
          'Nuomininkas atsako už jo atsakomybei pagal sutartį ir taikomą teisę priskirtiną daikto sugadinimą, praradimą ar negrąžinimą. Įprastas nusidėvėjimas savaime nėra žala. Reikalavimai pagrindžiami faktiniais įrodymais; automatinis visos daikto vertės priteisimas nenumatomas. Šalys dėl žalos atlyginimo pirmiausia kreipiasi viena į kitą, neprarasdamos teisės naudotis platformos ginčo funkcija ar kitais teisėtais būdais.',
          'Abi šalys atskirai patvirtina šią konkrečios rezervacijos sutartį. Iki abiejų patvirtinimų daikto perdavimas pagal RentInOrbit kodą negalimas.',
          'Perduodant daiktą nuomotojas patikrina nuomininko pateiktą vienkartinį perdavimo kodą. Kodas galioja iki panaudojimo; panaudotas dar kartą nepriimamas.',
          'Grąžinimą RentInOrbit sistemoje patvirtina nuomotojas be papildomo nuomininko grąžinimo kodo. Šalys raginamos išsaugoti perdavimo ir grąžinimo būklės nuotraukas bei kitus įrodymus.',
          ...(commercialFullRefund?['Nuomininkui atšaukus iki sutartos nuomos pradžios ir daikto perdavimo, grąžinama visa sumokėta nuomos suma. Ši sutartinė taisyklė neapriboja taikomų privalomų vartotojų teisių.']:[]),
          'Atšaukimo terminai, nuomos pradžios laikas ir grąžintina suma nustatomi pagal šiai rezervacijai išsaugotą atšaukimo politiką, nepažeidžiant privalomų vartotojų teisių.',
          'Nuomotojui atšaukus iki daikto perdavimo, grąžinama visa apmokėta nuomos suma, netaikant atskiros platformos atšaukimo baudos. Nuomotojas nurodo priežastį ir patvirtina atšaukimą sistemoje. Po perdavimo taikomas grąžinimo arba ginčo procesas. Pinigų grąžinimo užklausa savaime nėra įvykdyto grąžinimo patvirtinimas.',
          'Užstatas, jei taikomas, yra atskiras nuo nuomos mokesčio. Jo panaudojimas dėl pagrįstos žalos ar negrąžinimo priklauso nuo faktinių įrodymų, užsakymo sąlygų ir mokėjimo paslaugos apribojimų.',
          'Dėl žalos, trūkumo, vėlavimo ar nesutarimo šalys praneša per RentInOrbit užsakymo ginčo funkciją, pateikia turimus įrodymus ir bendradarbiauja sprendžiant ginčą.',
          'RentInOrbit paprastai teikia tarpininkavimo, rezervavimo, mokėjimų integravimo ir komunikacijos infrastruktūrą; nuomojamo daikto šalys yra nuomotojas ir nuomininkas. Ši sąlyga nepanaikina privalomų teisinių RentInOrbit pareigų.',
          'Su šia rezervacija susiję platformos mokėjimai ir sutarties pakeitimai tvarkomi sistemoje; jokios sąlygos neapriboja šalių privalomų teisinių teisių ir teisėtų ginčų nagrinėjimo būdų.'
        ]
      }
    });

    if(isEmail(effectiveCustomerEmail)){
      try{
        const guestBookingUrl=result.paymentToken
          ? `${PUBLIC_BASE_URL}/?booking=${encodeURIComponent(result.booking.bookingId)}&access=${encodeURIComponent(result.paymentToken)}`
          : null;
        enqueueTransactionalEmail({
          recipient:effectiveCustomerEmail,
          templateKey:'booking_received',
          subject:`RentInOrbit booking received · ${listingForBooking.title}`,
          dedupeKey:`booking:${result.booking.bookingId}:received`,
          payload:{
            templateVersion:2,
            bookingId:result.booking.bookingId,
            listingId,
            listingTitle:listingForBooking.title,
            customerName:effectiveCustomerName,
            startDate,endDate,quantity:qty,
            rentalSubtotal:authoritativePrice.rental,
            deliveryFee:authoritativePrice.delivery,
            total:authoritativePrice.total,
            currency:'EUR',
            fulfillment:authoritativePrice.delivery>0?'delivery':'pickup',
            deliveryCity:deliveryCity||null,
            deliveryAddress:deliveryAddress||null,
            accommodationName:accommodationName||null,
            bookingUrl:guestBookingUrl,
            accountBookingPath:result.paymentToken?null:'/?view=my-bookings',
            nextStep:'Supplier review pending'
          }
        });
      }catch(err){ console.warn('Could not queue booking email',err.message); }
    }

    const listing=listingForBooking;
    if(isEmail(listing?.ownerEmail)){
      try{
        enqueueTransactionalEmail({
          recipient:listing.ownerEmail,
          templateKey:'supplier_booking_received',
          subject:`New RentInOrbit booking request · ${listing.title}`,
          dedupeKey:`supplier:booking:${result.booking.bookingId}:received`,
          payload:{templateVersion:1,bookingId:result.booking.bookingId,listingId,listingTitle:listing.title,
            customerName:effectiveCustomerName||'Customer',startDate,endDate,quantity:qty,
            total:authoritativePrice.total,currency:'EUR',fulfillment:authoritativePrice.delivery>0?'delivery':'pickup',
            supplierDashboardUrl:`${PUBLIC_BASE_URL}/?view=supplier-bookings`}
        });
      }catch(err){ console.warn('Could not queue supplier booking email',err.message); }
    }
    if(listing?.ownerEmail){
      createRentalNotification({
        uniqueKey:`booking:${bookingId}:created:supplier`,
        audience:'supplier',
        userEmail:listing.ownerEmail,
        bookingId,
        type:'booking.created',
        title:'New booking request',
        message:`${effectiveCustomerName||'Customer'} requested ${qty} × ${listing.title} for ${startDate} → ${endDate}.`
      });
    }
    if(effectiveCustomerEmail){
      createRentalNotification({
        uniqueKey:`booking:${bookingId}:created:customer`,
        audience:'customer',
        userEmail:effectiveCustomerEmail,
        bookingId,
        type:'booking.created',
        title:'Reservation created',
        message:`Your reservation is pending. Inventory is held until ${result.booking?.expiresAt||'payment expiry'}.`
      });
    }

    res.json({...result,price:authoritativePrice,agreement});
  } catch (err) {
    if(err.code==='COMMERCIAL_LIVE_PAIR_REQUIRED'||err.code===LIVE_TRADER_REQUIRED||err.code==='LISTING_RISK_RECONFIRMATION_REQUIRED')return res.status(409).json({code:err.code,error:err.message});
    if (err.code === 'INSUFFICIENT_AVAILABILITY') {
      return res.status(409).json({
        error: err.message,
        code: err.code,
        availability: err.availability
      });
    }
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/rentals/bookings', requireRole('supplier','admin'), (req,res)=>{
  try{
    const ownerEmail=req.appUser.role==='admin'
      ? (req.query.ownerEmail || null)
      : req.appUser.email;
    res.json({bookings:listRentalBookings({ownerEmail})});
  }catch(err){
    res.status(400).json({error:err.message});
  }
});

// Supplier's voluntary decision is independently archived before approval/payment side effects.
const SUPPLIER_RISK_VERSION='rio-supplier-risk-lt-v1';
const SUPPLIER_RISK_STATEMENTS=Object.freeze([
  'Patvirtinu, kad savanoriškai sutinku išnuomoti nurodytą daiktą šiam nuomininkui šiomis rezervacijos sąlygomis.',
  'Suprantu, kad pats sprendžiu dėl nuomos ir prisiimu su savo daikto nuoma susijusią riziką.',
  'Suprantu, kad RentInOrbit neteikia draudimo ir negarantuoja žalos, vagystės, praradimo ar negrąžinimo nuostolių atlyginimo. Savo daikto draudimu pasirūpinu pats, jei jo pageidauju.',
  'Suprantu, kad pretenzijas dėl daikto sugadinimo, vagystės, praradimo ar negrąžinimo sprendžiu tiesiogiai su nuomininku; tai nepanaikina privalomų platformos pareigų pagal įstatymus.'
]);
db.exec(`CREATE TABLE IF NOT EXISTS supplier_risk_consent_v1 (
  booking_id TEXT PRIMARY KEY, actor_user_id TEXT NOT NULL, actor_email TEXT NOT NULL,
  version TEXT NOT NULL, digest TEXT NOT NULL, evidence_json TEXT NOT NULL,
  accepted_at TEXT NOT NULL
)`);
function supplierRiskChallenge(bookingId,user){
  const b=getRentalBookingById(bookingId), ag=getRentalAgreement(bookingId);
  if(!b||!ag||b.status!=='pending'||user?.role!=='supplier'||!user.userId||!canSupplierManageBooking(user,bookingId))return null;
  const s=ag.snapshot||{};
  if(String(s.supplierEmail||'').toLowerCase()!==String(user.email||'').toLowerCase())return null;
  const context={bookingId:String(bookingId),listingId:s.listingId,listingTitle:s.listingTitle,
    supplierEmail:s.supplierEmail,customerName:s.customerName,customerEmail:s.customerEmail,
    startDate:s.startDate,endDate:s.endDate,quantity:s.quantity,total:s.total,currency:s.currency,
    termsVersion:ag.termsVersion,agreementSha256:crypto.createHash('sha256').update(JSON.stringify(s)).digest('hex')};
  const payload={version:SUPPLIER_RISK_VERSION,statements:SUPPLIER_RISK_STATEMENTS,context,actorUserId:String(user.userId)};
  const digest=crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
  return {...payload,digest,summary:[context.bookingId,context.listingTitle,context.customerName||context.customerEmail,context.startDate+' – '+context.endDate,context.quantity+' vnt.',context.total+' '+context.currency].join(' · ')};
}
app.get('/api/rentals/bookings/:bookingId/supplier-risk-consent',requireRole('supplier'),requireSupplierAccountRisk,(req,res)=>{
  const challenge=supplierRiskChallenge(req.params.bookingId,req.appUser);
  if(!challenge)return res.status(409).json({code:'SUPPLIER_RISK_NOT_AVAILABLE',error:'Rezervacijos patvirtinti negalima.'});
  res.set('Cache-Control','no-store, private');res.json(challenge);
});
function persistSupplierRiskConsent(bookingId,user,submitted){
  const challenge=supplierRiskChallenge(bookingId,user);
  if(!challenge||submitted?.version!==challenge.version||submitted?.digest!==challenge.digest||
    !Array.isArray(submitted?.answers)||submitted.answers.length!==challenge.statements.length||
    !submitted.answers.every(answer=>answer===true))return false;
  const existing=db.prepare('SELECT digest,actor_user_id FROM supplier_risk_consent_v1 WHERE booking_id=?').get(bookingId);
  if(existing)return existing.digest===challenge.digest&&existing.actor_user_id===String(user.userId);
  const acceptedAt=new Date().toISOString();
  db.prepare('INSERT INTO supplier_risk_consent_v1 (booking_id,actor_user_id,actor_email,version,digest,evidence_json,accepted_at) VALUES(?,?,?,?,?,?,?)')
    .run(bookingId,String(user.userId),String(user.email),challenge.version,challenge.digest,
      JSON.stringify({...challenge,answers:submitted.answers,acceptedAt,authMethod:'session'}),acceptedAt);
  return true;
}
// Retention review is deliberately read-only. No deletion is authorized here.
function bookingEvidenceRetention(id){
 const b=getRentalBookingById(id);
 if(!b)return null;
 const holds=[];
 const terminal=['completed','cancelled','declined','expired'].includes(b.status);
 if(!terminal)holds.push('OBLIGATIONS_NOT_COMPLETED');
 const disputes=db.prepare('SELECT status,resolved_at FROM rental_disputes WHERE booking_id=?').all(id);
 if(disputes.some(d=>d.status!=='resolved'||!d.resolved_at))holds.push('DISPUTE_UNRESOLVED');
 const payment=String(b.paymentStatus||'').toLowerCase();
 const refund=String(b.refundStatus||'').toLowerCase();
 const payout=String(b.payoutStatus||'').toLowerCase();
 if(!['unpaid','paid','refunded','cancelled','canceled','failed','not_required'].includes(payment))holds.push('PAYMENT_REVIEW_REQUIRED');
 if(refund&&!['succeeded','refunded','not_required','none'].includes(refund))holds.push('REFUND_REVIEW_REQUIRED');
 if(Number(b.securityDepositAmount||0)>0&&!['released','captured'].includes(b.securityDepositStatus))holds.push('DEPOSIT_UNRESOLVED');
 if(b.status==='completed'&&!['paid','refunded'].includes(payment))holds.push('COMPLETION_PAYMENT_REVIEW_REQUIRED');
 if(b.status==='completed'&&Number(b.supplierAmount||0)>0&&!['paid','completed','transferred'].includes(payout))holds.push('PAYOUT_REVIEW_REQUIRED');
 if(['cancelled','declined','expired'].includes(b.status)&&payment==='paid')holds.push('TERMINAL_PAID_BOOKING_REVIEW_REQUIRED');
 if(payout&&!['not_ready','not_required','none','paid','completed','transferred'].includes(payout))holds.push('PAYOUT_STATE_REVIEW_REQUIRED');
 const candidates=[b.updatedAt,b.returnedAt,b.cancelledAt,b.payoutCompletedAt,b.securityDepositResolvedAt,...disputes.map(d=>d.resolved_at)].filter(Boolean);
 const dates=candidates.map(x=>Date.parse(x));
 if(!dates.length||dates.some(x=>!Number.isFinite(x)))holds.push('CLOSURE_DATE_UNVERIFIED');
 const from=holds.length?null:new Date(Math.max(...dates));
 let reviewAt=null;
 if(from){
  const d=new Date(from);const month=d.getUTCMonth();d.setUTCFullYear(d.getUTCFullYear()+10);
  if(d.getUTCMonth()!==month)d.setUTCDate(0);
  reviewAt=d.toISOString();
 }
 return {bookingId:id,policyVersion:'rio-contract-evidence-review-v1',minimumYears:10,
   basis:'provisional contract evidence review; not a blanket retention rule',
   status:holds.length?'hold':Date.parse(reviewAt)<=Date.now()?'review_due':'retained',
   holds,provisionalClosureAt:from?.toISOString()||null,reviewAt,
   automaticDeletion:false,legalAndFinancialReviewRequired:true};
}
app.get('/api/admin/rentals/:bookingId/evidence/retention',requireRole('admin'),(req,res)=>{
 const result=bookingEvidenceRetention(String(req.params.bookingId));
 if(!result)return res.status(404).end();
 res.set('Cache-Control','no-store, private').json(result);
});
function buildBookingEvidence(id){
  const b=getRentalBookingById(id);
  const risk=db.prepare('SELECT evidence_json FROM supplier_risk_consent_v1 WHERE booking_id=?').get(id);
  if(!b&&!risk)return null;
  const riskEvidence=risk?JSON.parse(risk.evidence_json):null;
  const accountEvidence=riskEvidence?.actorUserId?db.prepare('SELECT evidence_json FROM supplier_account_risk_evidence_v1 WHERE actor_user_id=? AND accepted_at<=? ORDER BY accepted_at').all(String(riskEvidence.actorUserId),String(riskEvidence.acceptedAt||'')).map(row=>JSON.parse(row.evidence_json)):[];
  const listingEvidence=riskEvidence?.actorUserId&&b?.listingId?db.prepare('SELECT evidence_json FROM supplier_listing_risk_evidence_v1 WHERE listing_id=? AND actor_user_id=? AND accepted_at<=? ORDER BY accepted_at,event_id').all(String(b.listingId),String(riskEvidence.actorUserId),String(riskEvidence.acceptedAt||'')).map(row=>JSON.parse(row.evidence_json)):[];
  return {
    bookingId:id,supplierRiskConsent:riskEvidence,
    supplierAccountConsentsBeforeApproval:accountEvidence,
    listingConsentHistoryBeforeApproval:listingEvidence,
    listingConsentBinding:(()=>{const row=db.prepare('SELECT evidence_json FROM booking_listing_revision_evidence_v1 WHERE booking_id=?').get(id);return row?JSON.parse(row.evidence_json):{status:'historical-booking-not-pinned'};})(),
    supplierCancellationIntents:db.prepare('SELECT evidence_json FROM supplier_cancellation_evidence_v1 WHERE booking_id=? ORDER BY accepted_at,event_id').all(id).map(row=>JSON.parse(row.evidence_json)),
    supplierCancellationOutcomes:db.prepare('SELECT evidence_json FROM supplier_cancellation_outcome_v1 WHERE booking_id=? ORDER BY recorded_at,event_id').all(id).map(row=>JSON.parse(row.evidence_json)),
    refundWebhookEvidence:db.prepare('SELECT evidence_json FROM booking_refund_webhook_evidence_v1 WHERE booking_id=? ORDER BY recorded_at,event_id').all(id).map(row=>JSON.parse(row.evidence_json)),
    sctTestFinancialEvidence:(()=>{
      // SCT command storage is optional in runtimes without SCT enabled.
      if(!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='sct_test_commands'").get())return {status:'not_available',operations:[]};
      const rows=db.prepare('SELECT kind,status,provider_id,created_ms FROM sct_test_commands WHERE booking_id=? ORDER BY created_ms,kind').all(id);
      return {status:rows.length?'recorded':'not_recorded',mode:'test',
        source:'persisted SCT command state; done refund and transfer commands require provider readback; transfer is not bank payout',
        operations:rows.map(row=>({kind:row.kind,status:row.status,providerId:row.provider_id||null,
          commandCreatedAt:Number.isFinite(row.created_ms)&&Math.abs(row.created_ms)<=8640000000000000?new Date(row.created_ms).toISOString():null}))};
    })(),
    agreement:getRentalAgreement(id),agreementAcceptance:getRentalAgreementAcceptanceAudit(id),
    handoverEvidence:db.prepare("SELECT purpose,party,created_at AS createdAt,consumed_at AS consumedAt FROM rental_party_transfer_codes WHERE booking_id=? AND party='customer' AND consumed_at IS NOT NULL ORDER BY purpose").all(id),
    returnEvidence:b?{recordedReturnedAt:b.returnedAt,condition:b.returnCondition,notes:b.returnNotes,timestampMayReflectCompletion:true}:null,
    financialEvidence:b?{source:'recorded booking state; not independent provider confirmation',
      paymentProvider:b.paymentProvider,paymentStatus:b.paymentStatus,paymentIntentId:b.stripePaymentIntentId,
      orderValue:b.orderValue,platformFeeAmount:b.platformFeeAmount,supplierAmount:b.supplierAmount,
      refundAmount:b.refundAmount,refundStatus:b.refundStatus,refundId:b.stripeRefundId,cancelledAt:b.cancelledAt,
      payoutStatus:b.payoutStatus,payoutAmount:b.payoutAmount,payoutReference:b.payoutReference,
      payoutReadyAt:b.payoutReadyAt,payoutCompletedAt:b.payoutCompletedAt,
      securityDepositAmount:b.securityDepositAmount,securityDepositStatus:b.securityDepositStatus,
      securityDepositResolvedAt:b.securityDepositResolvedAt}:null,
    disputeEvidence:db.prepare('SELECT dispute_id AS disputeId,opened_by AS openedBy,status,created_at AS createdAt,resolved_at AS resolvedAt FROM rental_disputes WHERE booking_id=? ORDER BY created_at,dispute_id').all(id),
    booking:b?{status:b.status,paymentStatus:b.paymentStatus,refundAmount:b.refundAmount,
      listingId:b.listingId,startDate:b.startDate,endDate:b.endDate,quantity:b.quantity,orderValue:b.orderValue}:null
  };
}

db.exec(`CREATE TABLE IF NOT EXISTS booking_evidence_pdf_v1 (
 booking_id TEXT NOT NULL, source_sha256 TEXT NOT NULL, pdf_sha256 TEXT NOT NULL,
 pdf_bytes BLOB NOT NULL, generated_at TEXT NOT NULL, PRIMARY KEY(booking_id,source_sha256)
)`);
app.get('/api/admin/rentals/:bookingId/evidence',requireRole('admin'),(req,res)=>{
 const evidence=buildBookingEvidence(String(req.params.bookingId));
 if(!evidence)return res.status(404).end();
 res.set('Cache-Control','no-store, private').attachment('rentinorbit-rental-evidence.json').json(evidence);
});
app.post('/api/admin/rentals/:bookingId/evidence/pdf',requireRole('admin'),async(req,res)=>{
 try{
  const id=String(req.params.bookingId),evidence=buildBookingEvidence(id);
  if(!evidence)return res.status(404).end();
  const source=JSON.stringify(evidence,null,2);
  const sourceHash=crypto.createHash('sha256').update(source).digest('hex');
  const lookup=()=>db.prepare('SELECT * FROM booking_evidence_pdf_v1 WHERE booking_id=? AND source_sha256=?').get(id,sourceHash);
  let row=lookup();
  if(!row){
   const doc=new EvidencePDFDocument({size:'A4',margin:48,info:{Title:'RentInOrbit – rezervacijos įrodymų išrašas',Author:'RentInOrbit'}});
   const chunks=[];doc.on('data',p=>chunks.push(p));
   const done=new Promise((resolve,reject)=>{doc.on('error',reject);doc.on('end',()=>resolve(Buffer.concat(chunks)));});
   doc.font('node_modules/dejavu-fonts-ttf/ttf/DejaVuSans.ttf');
   doc.fontSize(18).text('RentInOrbit – rezervacijos įrodymų išrašas');
   doc.moveDown().fontSize(10).text('Administratoriaus dokumentas. Ne sąskaita faktūra ir ne kvalifikuotas elektroninis parašas.');
   doc.text('Rezervacija: '+id).text('Šaltinio SHA-256: '+sourceHash).moveDown();
   doc.fontSize(9).text(source,{lineGap:2});
   doc.end();const bytes=await done;
   const pdfHash=crypto.createHash('sha256').update(bytes).digest('hex');
   db.prepare('INSERT OR IGNORE INTO booking_evidence_pdf_v1 VALUES(?,?,?,?,?)').run(id,sourceHash,pdfHash,bytes,new Date().toISOString());
   row=lookup();
  }
  if(crypto.createHash('sha256').update(row.pdf_bytes).digest('hex')!==row.pdf_sha256)throw Error('Evidence PDF integrity mismatch');
  res.set('Cache-Control','no-store, private').set('X-Evidence-SHA256',row.pdf_sha256).set('X-Evidence-Source-SHA256',sourceHash);
  res.attachment('rentinorbit-rental-evidence.pdf').type('application/pdf').send(row.pdf_bytes);
 }catch(err){console.warn(JSON.stringify({type:'evidence_pdf_error',error:safeOperationalError(err)}));res.status(500).json({error:'Įrodymų PDF laikinai nepasiekiamas'});}
});


app.post('/api/rentals/bookings/:bookingId/status', requireRole('supplier','admin'), async (req,res)=>{
  try{
    if(!canSupplierManageBooking(req.appUser,req.params.bookingId)){
      return res.status(403).json({error:'Forbidden'});
    }
    const requestedStatus=req.body?.status || 'confirmed';
    if(requestedStatus==='confirmed'&&req.appUser.role==='supplier'&&!supplierAccountRiskAccepted(req.appUser))return res.status(409).json({code:'SUPPLIER_ACCOUNT_RISK_REQUIRED',error:'Pirmiausia patvirtinkite nuomotojo atsakomybės sąlygas.'});
    // Cancellation must always pass through the dedicated provider-aware
    // endpoint; a direct status change would bypass Stripe refund/deposit
    // reconciliation and could release inventory without returning funds.
    if(requestedStatus==='cancelled')
      return res.status(409).json({error:'Atšaukimui naudokite rezervacijos atšaukimo veiksmą, kuris patikrina mokėjimą ir grąžinimą.',code:'CANCELLATION_FLOW_REQUIRED'});
    if(['active','returned'].includes(requestedStatus))
      return res.status(409).json({error:'Daikto išdavimui ir grąžinimui reikalingas vienkartinis nuomininko kodas.',code:'TRANSFER_CODE_REQUIRED'});
    if(requestedStatus==='completed' &&
      getRentalBookingById(req.params.bookingId)?.status==='active')
      return res.status(409).json({error:'Prieš užbaigdami nuomą patvirtinkite daikto grąžinimą vienkartiniu kodu.',code:'RETURN_CODE_REQUIRED'});
    // Physical return does not resolve an outstanding dispute. Keep the
    // booking in its returned state until the dispute is adjudicated.
    if(requestedStatus==='completed'){
      const unresolved=db.prepare("SELECT 1 FROM rental_disputes WHERE booking_id=? AND status='open' LIMIT 1").get(req.params.bookingId);
      if(unresolved)
        return res.status(409).json({error:'Nuomos užbaigimas galimas tik išsprendus atvirą ginčą.',code:'OPEN_DISPUTE_BLOCKS_COMPLETION'});
      // A physical return is not proof that a security deposit was released
      // or that a damage claim has settled. Never present a deposit-bearing
      // rental as completed while provider reconciliation is outstanding.
      const completionBooking=getRentalBookingById(req.params.bookingId);
      if(completionBooking?.status==='returned' &&
         Number(completionBooking.securityDepositAmount||0)>0 &&
         !['released','captured'].includes(String(completionBooking.securityDepositStatus||'').toLowerCase()))
        return res.status(409).json({error:'Prieš užbaigdami nuomą išspręskite užstato atlaisvinimą arba pagrįstą nuskaičiavimą.',code:'DEPOSIT_RECONCILIATION_REQUIRED'});
    }

    // Refresh expired requests before an approval can capture any funds.
    if(requestedStatus==='confirmed'){
      await processExpiredBookings();
      // A repeated supplier approval must not refresh the payment deadline.
      // Check after expiry processing so stale requests cannot be revived.
      const approvalState=getRentalBookingById(req.params.bookingId);
      if(!approvalState)return res.status(404).json({error:'Booking not found'});
      if(approvalState.status!=='pending')
        return res.status(409).json({error:'Ši rezervacija jau patvirtinta arba nebegali būti patvirtinta.',code:'APPROVAL_REPLAY_BLOCKED'});
    }

    if(requestedStatus==='confirmed' && !persistSupplierRiskConsent(req.params.bookingId,req.appUser,req.body?.supplierRiskConsent)){
      return res.status(409).json({code:'SUPPLIER_RISK_CONSENT_REQUIRED',error:'Nuomotojas turi pats patvirtinti visus nuomos rizikos teiginius.'});
    }

    if(requestedStatus==='declined'){
      // Declining is a response to an unanswered request, not an alternative
      // cancellation/refund action after the supplier has approved it.
      const beforeDecline=getRentalBookingById(req.params.bookingId);
      if(!beforeDecline) return res.status(404).json({error:'Booking not found'});
      if(beforeDecline.status!=='pending')
        return res.status(409).json({error:'Atmesti galima tik dar nepatvirtintą rezervacijos užklausą. Patvirtintai rezervacijai naudokite atšaukimo veiksmą.',code:'DECLINE_REQUIRES_PENDING'});
      markSupplierResponded(req.params.bookingId);
      const responseListing=getRentalListing(getRentalBookingById(req.params.bookingId)?.listingId);
      if(responseListing?.ownerEmail) resetSupplierMissedResponses(responseListing.ownerEmail);
      const cancelled=await cancelBookingWithPaymentHandling(
        req.params.bookingId,
        req.body?.reason || 'Declined by supplier',
        {forceFullRefund:true}
      );
      if(!cancelled) return res.status(404).json({error:'Booking not found'});

      // Record final supplier-facing declined state after funds are handled.
      const bookingRow=getRentalBookingById(req.params.bookingId);
      if(bookingRow?.status==='cancelled'){
        setRentalBookingStatusAfterRefund(req.params.bookingId,'declined');
      }
      const booking=getRentalBookingById(req.params.bookingId);
      const availability=getAvailability({
        listingId:booking.listingId,
        startDate:booking.startDate,
        endDate:booking.endDate,
        requestedQuantity:1
      });
      try{
        queueBookingStatusEmail(booking,'declined',{message:req.body?.reason||'Declined by supplier'});
      }catch(err){ console.warn('Could not queue booking declined email',err.message); }
      return res.json({booking,availability,refundAmount:cancelled.refundAmount});
    }

    // Capture the customer's previously authorized rental amount only when
    // the supplier confirms. Never capture a mismatched, expired or terminal intent.
    if(requestedStatus==='confirmed' && rentalPreauthEnabled){
      const before=getRentalBookingById(req.params.bookingId);
      const listing=before?getRentalListing(before.listingId):null;
      if(before && listing?.bookingMode==='request' && before.status==='pending' && !before.stripePaymentIntentId){
        return res.status(409).json({error:'Nuomininkas dar neautorizavo nuomos mokesčio kortelėje.',code:'CUSTOMER_AUTHORIZATION_REQUIRED'});
      }
      if(before && listing?.bookingMode==='request' && before.stripePaymentIntentId && !before.stripePaymentIntentId.startsWith('demo_pi_')){
        const connection=getDirectMerchantConnectionByEmail(db,listing.ownerEmail);
        if(!stripe || !connection?.stripeAccountId) return res.status(409).json({error:'Supplier TEST Stripe is not ready',code:'SUPPLIER_STRIPE_NOT_READY'});
        const pi=await retrieveDirectChargePaymentIntent(stripe,{accountId:connection.stripeAccountId,paymentIntentId:before.stripePaymentIntentId});
        if(pi.capture_method==='manual' && pi.metadata?.paymentFlow==='preauthorize_then_capture'){
          const bound=validateRentalPaymentIntentBinding(pi,before,connection.stripeAccountId);
          if(!bound.ok) return res.status(409).json({error:'Authorization does not match this rental',code:'PREAUTH_BINDING_INVALID'});
          if(!['pending','confirmed'].includes(before.status)) return res.status(409).json({error:'Rental is not eligible for capture',code:'BOOKING_NOT_PAYABLE'});
          let captured=pi;
          if(pi.status==='requires_capture'){
            captured=await captureDirectChargePaymentIntent(stripe,{
              accountId:connection.stripeAccountId,paymentIntentId:pi.id,
              idempotencyKey:`booking:${before.bookingId}:approval-capture`
            });
          }else if(pi.status!=='succeeded'){
            return res.status(409).json({error:'Nuomininko mokėjimo rezervacija dar nepatvirtinta. Palaukite kortelės autorizacijos.',code:'CUSTOMER_AUTHORIZATION_REQUIRED'});
          }
          if(captured.status!=='succeeded') return res.status(409).json({error:'Nepavyko nuskaičiuoti rezervuotos nuomos sumos.',code:'CAPTURE_INCOMPLETE'});
          setBookingPaymentDetails({
            bookingId:before.bookingId,paymentIntentId:captured.id,paymentStatus:'paid',
            platformFeeAmount:Number(before.platformFeeAmount||0),
            supplierAmount:Number(before.supplierAmount||0),paymentProvider:'stripe'
          });
        }
      }
    }

    const booking = updateRentalBookingStatus(
      req.params.bookingId,
      requestedStatus,
      req.body?.reason || null
    );
    if (!booking) return res.status(404).json({ error: 'Booking not found' });
    if(requestedStatus==='confirmed'){
      markSupplierResponded(req.params.bookingId);
      const responseListing=getRentalListing(booking.listingId);
      if(responseListing?.ownerEmail) resetSupplierMissedResponses(responseListing.ownerEmail);
      // Supplier must explicitly accept the rental agreement in the app.
      if(responseListing?.bookingMode==='request' && String(booking.paymentStatus||'unpaid')!=='paid'){
        const minutes=Math.max(10,Math.min(240,Number(process.env.POST_CONFIRM_PAYMENT_MINUTES||60)));
        const nowIso=new Date().toISOString();
        const dueIso=new Date(Date.now()+minutes*60000).toISOString();
        db.prepare('UPDATE rental_bookings SET expires_at=?, updated_at=? WHERE booking_id=?').run(dueIso,nowIso,req.params.bookingId);
      }
    }
    if(requestedStatus==='returned' && booking.paymentProvider==='demo' && booking.paymentStatus==='paid'){
      updateDemoPayoutAfterReturn(getRentalBookingById(booking.bookingId));
    }
    if(requestedStatus==='completed' && booking.paymentProvider==='demo' && booking.paymentStatus==='paid'){
      const latest=getRentalBookingById(booking.bookingId);
      if(latest?.securityDepositStatus==='authorized'){
        setRentalSecurityDepositProviderState(booking.bookingId,{paymentIntentId:latest.securityDepositPaymentIntentId||`demo_dep_${crypto.randomUUID()}`,providerStatus:'canceled',depositStatus:'released'});
        try{resolveRentalSecurityDeposit(booking.bookingId,{status:'released',resolution:'Demo deposit released at completion.'})}catch{}
      }
      updateDemoPayoutAfterReturn(getRentalBookingById(booking.bookingId),{completed:true});
    }

    const availability = getAvailability({
      listingId: booking.listingId,
      startDate: booking.startDate,
      endDate: booking.endDate,
      requestedQuantity: 1
    });

    if(booking.customerEmail){
      try{
        queueBookingStatusEmail(booking,booking.status,{message:req.body?.reason||''});
      }catch(err){ console.warn('Could not queue booking status email',err.message); }
      createRentalNotification({
        uniqueKey:`booking:${booking.bookingId}:status:${booking.status}`,
        audience:'customer',
        userEmail:booking.customerEmail,
        bookingId:booking.bookingId,
        type:`booking.${booking.status}`,
        title:`Booking ${booking.status}`,
        message:`Your booking status changed to ${booking.status}.`
      });
    }

    res.json({ booking, availability });
  } catch (err) {
    const code = ['INVALID_TRANSITION','INVALID_STATUS','BOOKING_CANCELLATION_IN_PROGRESS','STRIPE_DISPUTE_RECONCILIATION_REQUIRED'].includes(err.code) ? 409 : 400;
    res.status(code).json({ error: err.message, code: err.code || null });
  }
});


const SUPPLIER_CANCEL_VERSION='rio-supplier-cancel-lt-v1';
const SUPPLIER_CANCEL_STATEMENT='Patvirtinu, kad rezervaciją atšaukiu savo iniciatyva ir suprantu, kad nuomininkui grąžinama visa sumokėta nuomos suma.';
const SUPPLIER_CANCEL_REASONS=Object.freeze({changed:'Persigalvojau dėl nuomos',unavailable:'Daiktas nebepasiekiamas',damaged:'Daiktas sugedo',trust:'Nesijaučiu užtikrintas dėl nuomos',personal:'Asmeninės priežastys',other:'Kita priežastis'});
db.exec(`CREATE TABLE IF NOT EXISTS supplier_cancellation_evidence_v1 (
  event_id TEXT PRIMARY KEY, booking_id TEXT NOT NULL, actor_user_id TEXT NOT NULL,
  evidence_json TEXT NOT NULL, accepted_at TEXT NOT NULL
)`);
db.exec(`CREATE TABLE IF NOT EXISTS supplier_cancellation_outcome_v1 (
 event_id TEXT PRIMARY KEY, booking_id TEXT NOT NULL, evidence_json TEXT NOT NULL, recorded_at TEXT NOT NULL
)`);
db.exec(`CREATE TABLE IF NOT EXISTS booking_refund_webhook_evidence_v1 (
 event_id TEXT PRIMARY KEY, booking_id TEXT NOT NULL, evidence_json TEXT NOT NULL, recorded_at TEXT NOT NULL
)`);
function recordBoundDirectRefundEvidence(event,bookingId,refund,status,amountCents){
 const recordedAt=new Date().toISOString();
 const evidence={eventId:event.id,eventType:event.type,bookingId,refundId:refund.id,
   paymentIntentId:refund.payment_intent,status,amountCents,currency:'eur',
   livemode:event.livemode===true,recordedAt,source:'verified and booking-bound direct refund webhook'};
 db.prepare('INSERT OR IGNORE INTO booking_refund_webhook_evidence_v1(event_id,booking_id,evidence_json,recorded_at) VALUES(?,?,?,?)')
   .run(event.id,bookingId,JSON.stringify(evidence),recordedAt);
}
function recordSupplierCancellationOutcome(intent,result){
 if(!intent||!result?.booking)return;
 const b=result.booking,recordedAt=new Date().toISOString();
 const evidence={eventId:intent.eventId,bookingId:intent.bookingId,recordedAt,
   source:'cancellation handler result; provider settlement may follow asynchronously',
   status:b.status,paymentStatus:b.paymentStatus,refundStatus:b.refundStatus??null,
   refundAmount:Number(result.refundAmount||0),refundId:b.stripeRefundId??null,
   paymentIntentId:b.stripePaymentIntentId??null};
 db.prepare('INSERT OR IGNORE INTO supplier_cancellation_outcome_v1(event_id,booking_id,evidence_json,recorded_at) VALUES(?,?,?,?)')
   .run(intent.eventId,intent.bookingId,JSON.stringify(evidence),recordedAt);
}
function recordSupplierCancellationIntent(booking,user,submitted){
  if(!booking||!user?.userId||user.role!=='supplier'||!canSupplierManageBooking(user,booking.bookingId)||
    submitted?.version!==SUPPLIER_CANCEL_VERSION||submitted?.accepted!==true||
    typeof submitted.reasonCode!=='string'||!Object.hasOwn(SUPPLIER_CANCEL_REASONS,submitted.reasonCode))return null;
  const other=submitted.reasonCode==='other'&&typeof submitted.otherReason==='string'?submitted.otherReason.trim():null;
  if(submitted.reasonCode==='other'&&(!other||other.length>500))return null;
  const eventId=crypto.randomUUID(),acceptedAt=new Date().toISOString();
  const evidence={eventId,bookingId:booking.bookingId,actorUserId:String(user.userId),actorEmail:String(user.email),
    version:SUPPLIER_CANCEL_VERSION,statement:SUPPLIER_CANCEL_STATEMENT,accepted:true,
    reasonCode:submitted.reasonCode,reasonLabel:SUPPLIER_CANCEL_REASONS[submitted.reasonCode],otherReason:other,
    priorStatus:booking.status,priorPaymentStatus:booking.paymentStatus,acceptedAt,authMethod:'session'};
  db.prepare('INSERT INTO supplier_cancellation_evidence_v1 (event_id,booking_id,actor_user_id,evidence_json,accepted_at) VALUES(?,?,?,?,?)')
    .run(eventId,booking.bookingId,String(user.userId),JSON.stringify(evidence),acceptedAt);
  return evidence;
}
app.post('/api/rentals/bookings/:bookingId/cancel', simpleRateLimit({windowMs:60000,max:12,keyPrefix:'booking-cancel'}), async (req,res)=>{
  try{
    if(!bookingAccessAllowed(req,req.params.bookingId)){
      return res.status(403).json({error:'Booking access denied'});
    }
    const actor=sessionUser(req);
    const supplierInitiated=canSupplierManageBooking(actor,req.params.bookingId);
    const bookingBeforeCancellation=getRentalBookingById(req.params.bookingId);
    // Server-side guard: do not refund after handover, return or completion.
    // Disputes use a separate flow, with evidence and appropriate authorization.
    if(bookingBeforeCancellation && ['active','returned','completed'].includes(String(bookingBeforeCancellation.status||'').toLowerCase())){
      return res.status(409).json({error:'Cannot cancel after handover, return or completion. Open a dispute instead.',code:'CANCELLATION_LOCKED_AFTER_HANDOVER'});
    }
    if(!bookingBeforeCancellation||!['pending','confirmed'].includes(String(bookingBeforeCancellation.status||'')))
      return res.status(409).json({code:'INVALID_TRANSITION',error:'Rezervacija nebeatšaukiama.'});
    let supplierCancellation=null;
    if(actor?.role==='supplier'&&supplierInitiated){
      supplierCancellation=recordSupplierCancellationIntent(bookingBeforeCancellation,actor,req.body?.supplierCancellation);
      if(!supplierCancellation)return res.status(409).json({code:'SUPPLIER_CANCELLATION_CONSENT_REQUIRED',error:'Pasirinkite atšaukimo priežastį ir patvirtinkite savo sprendimą.'});
    }
    const result=await cancelBookingWithPaymentHandling(
      req.params.bookingId,
      supplierCancellation?.reasonLabel || req.body?.reason || null,
      {forceFullRefund:supplierInitiated}
    );
    if(!result) return res.status(404).json({error:'Booking not found'});
    // Do not turn a completed financial operation into a retriable HTTP failure
    // solely because the supplementary evidence write failed.
    if(supplierCancellation){
      try{recordSupplierCancellationOutcome(supplierCancellation,result);}
      catch(err){console.error(JSON.stringify({type:'supplier_cancellation_outcome_write_failed',bookingId:supplierCancellation.bookingId,eventId:supplierCancellation.eventId}));}
    }
    const booking=result.booking;
    const listing=booking ? getRentalListing(booking.listingId) : null;
    // A Stripe refund may be pending after the rental is cancelled.
    // Do not tell either party their money is already back before settlement.
    const pendingRefund=String(booking?.refundStatus||'').toLowerCase()==='pending' &&
      Number(result.refundAmount||0)>0;
    const refundNotice=pendingRefund
      ? `Refund initiated (awaiting Stripe confirmation): €${Number(result.refundAmount||0).toFixed(2)}.`
      : `Refund: €${Number(result.refundAmount||0).toFixed(2)}.`;

    if(listing?.ownerEmail){
      createRentalNotification({
        uniqueKey:`booking:${booking.bookingId}:cancelled:supplier`,
        audience:'supplier',userEmail:listing.ownerEmail,bookingId:booking.bookingId,
        type:'booking.cancelled',title:'Booking cancelled',
        message:`Booking ${booking.bookingId} was cancelled. ${refundNotice}`
      });
    }
    if(booking?.customerEmail){
      createRentalNotification({
        uniqueKey:`booking:${booking.bookingId}:cancelled:customer`,
        audience:'customer',userEmail:booking.customerEmail,bookingId:booking.bookingId,
        type:'booking.cancelled',title:'Booking cancelled',
        message:`Your booking was cancelled. ${refundNotice}`
      });
    }
    try{
      const refundText=pendingRefund
        ? 'Refund initiated (awaiting Stripe confirmation): €'+Number(result.refundAmount||0).toFixed(2)
        : '€'+Number(result.refundAmount||0).toFixed(2);
      if(booking?.customerEmail && isEmail(booking.customerEmail)){
        enqueueTransactionalEmail({
          recipient:booking.customerEmail,
          templateKey:'booking_cancelled',
          subject:`RentInOrbit · Booking cancelled · ${booking.bookingId}`,
          dedupeKey:`booking:${booking.bookingId}:cancelled:email:customer`,
          payload:{
            templateVersion:1,
            bookingId:booking.bookingId,
            listingTitle:getFullRentalListing(booking.listingId)?.title||listing?.title||'Rental item',
            status:'cancelled',
            message:`Your booking was cancelled. Refund: ${refundText}.`,
            accountBookingPath:`/?view=my-bookings&booking=${encodeURIComponent(booking.bookingId)}`
          }
        });
      }
      if(listing?.ownerEmail && isEmail(listing.ownerEmail)){
        enqueueTransactionalEmail({
          recipient:listing.ownerEmail,
          templateKey:'booking_cancelled_supplier',
          subject:`RentInOrbit · Booking cancelled · ${booking.bookingId}`,
          dedupeKey:`booking:${booking.bookingId}:cancelled:email:supplier`,
          payload:{
            templateVersion:1,
            bookingId:booking.bookingId,
            listingTitle:getFullRentalListing(booking.listingId)?.title||listing?.title||'Rental item',
            status:'cancelled',
            message:`Booking ${booking.bookingId} was cancelled. Customer refund: ${refundText}.`,
            bookingUrl:`${PUBLIC_BASE_URL}/?view=supplier-bookings&booking=${encodeURIComponent(booking.bookingId)}`
          }
        });
      }
    }catch(err){ console.warn('Could not queue cancellation emails',err.message); }
    res.json(result);
  }catch(err){
    res.status(['INVALID_TRANSITION','BOOKING_CANCELLATION_IN_PROGRESS','STRIPE_DISPUTE_RECONCILIATION_REQUIRED'].includes(err.code)?409:400)
      .json({error:err.message,code:err.code||null});
  }
});

app.post('/api/rentals/bookings/:bookingId/return', requireRole('supplier','admin'), simpleRateLimit({windowMs:60000,max:20,keyPrefix:'booking-return'}), (req,res)=>{
  try{
    return res.status(409).json({error:'Patvirtinkite grąžinimą nuomininko vienkartiniu kodu.',code:'TRANSFER_CODE_REQUIRED'});
    if(!canSupplierManageBooking(req.appUser,req.params.bookingId)){
      return res.status(403).json({error:'Forbidden'});
    }
    const booking=markRentalReturned(
      req.params.bookingId,
      req.body?.condition || 'good',
      req.body?.notes || null
    );
    if(!booking) return res.status(404).json({error:'Booking not found'});
    const listing=getRentalListing(booking.listingId);
    const depositAmount=Math.max(0,Number(booking.securityDepositAmount||0));
    let deposit=booking;
    if(depositAmount>0){
      const depositStatus=booking.returnCondition==='good'?'release_pending':'claim_pending';
      const resolution=booking.returnCondition==='good'
        ?'Item returned in good condition; deposit release is pending payment-provider confirmation.'
        :`Return recorded as ${booking.returnCondition}; deposit claim requires review before any capture.`;
      deposit=resolveRentalSecurityDeposit(booking.bookingId,{status:depositStatus,resolution});
      if(booking.paymentProvider==='demo' && depositStatus==='release_pending'){
        setRentalSecurityDepositProviderState(booking.bookingId,{paymentIntentId:booking.securityDepositPaymentIntentId||`demo_dep_${crypto.randomUUID()}`,providerStatus:'canceled',depositStatus:'released'});
        deposit=resolveRentalSecurityDeposit(booking.bookingId,{status:'released',resolution:'Demo deposit automatically released after a good return.'});
      }
      if(booking.customerEmail) createRentalNotification({
        uniqueKey:`booking:${booking.bookingId}:deposit:${depositStatus}:customer`,
        audience:'customer',userEmail:booking.customerEmail,bookingId:booking.bookingId,
        type:`deposit.${depositStatus}`,title:depositStatus==='release_pending'?'Deposit release started':'Deposit under review',
        message:depositStatus==='release_pending'
          ?`Your €${depositAmount.toFixed(2)} security deposit is marked for release.`
          :`Your €${depositAmount.toFixed(2)} security deposit is under review because the return was recorded as ${booking.returnCondition}.`
      });
    }
    if(booking.paymentProvider==='demo' && booking.paymentStatus==='paid'){
      updateDemoPayoutAfterReturn(getRentalBookingById(booking.bookingId));
    }
    if(booking.customerEmail) createRentalNotification({uniqueKey:`booking:${booking.bookingId}:returned:customer`,audience:'customer',userEmail:booking.customerEmail,bookingId:booking.bookingId,type:'booking.returned',title:'Item return recorded',message:`Return recorded as ${booking.returnCondition||'good'}.`});
    if(listing?.ownerEmail) createRentalNotification({uniqueKey:`booking:${booking.bookingId}:returned:supplier`,audience:'supplier',userEmail:listing.ownerEmail,bookingId:booking.bookingId,type:'booking.returned',title:'Item return recorded',message:`Return recorded as ${booking.returnCondition||'good'}.`});
    res.json({booking:deposit,deposit:{amount:depositAmount,status:deposit?.securityDepositStatus||'not_required'}});
  }catch(err){
    res.status(err.code==='INVALID_TRANSITION'?409:400)
      .json({error:err.message,code:err.code||null});
  }
});


// Staging-only, booking-bound acceptance and handover.
// Identity check stays not_verified until a real ID-verification provider is integrated.
app.get('/api/rentals/bookings/:bookingId/trust',simpleRateLimit({windowMs:60000,max:100,keyPrefix:'rental-trust'}),(req,res)=>{
  const id=req.params.bookingId;
  if(!bookingAccessAllowed(req,id))return res.status(403).json({error:'Prieiga prie rezervacijos draudžiama.'});
  res.set('Cache-Control','no-store, private');
  const agreement=getRentalAgreement(id);
  const acceptanceAudit=getRentalAgreementAcceptanceAudit(id);
  // Independent acceptance evidence is separate from supplier order confirmation.
  const partyEvidence=Object.fromEntries(['customer','supplier'].map(party=>{
    const record=acceptanceAudit.find(row=>row.party===party);
    const acceptedAt=party==='customer'?agreement?.customerAcceptedAt:agreement?.supplierAcceptedAt;
    return [party,{
      verified:!!record && !!acceptedAt && record.acceptedAt===acceptedAt,
      acceptedAt:record?.acceptedAt||null
    }];
  }));
  res.json({agreement,acceptanceEvidence:partyEvidence,transfer:rentalTransferStatus(id),identityVerification:rentalIdentityVerificationStatus(id)});
});
app.post('/api/rentals/bookings/:bookingId/agreement/accept',
  simpleRateLimit({windowMs:60000,max:12,keyPrefix:'agreement-accept'}),(req,res)=>{
  const id=req.params.bookingId,user=sessionUser(req),booking=getRentalBookingById(id);
  if(!booking||!bookingAccessAllowed(req,id))return res.status(403).json({error:'Rezervacija nepasiekiama.'});
  const supplier=user?.role==='supplier'&&canSupplierManageBooking(user,id);
  const accountCustomer=!!user?.email&&String(user.email).toLowerCase()===String(booking.customerEmail||'').toLowerCase();
  // A guest token is not an identity switch for an authenticated third party.
  // To sign as a guest, the renter must use an unauthenticated browser session.
  const guestCustomer=!user&&!!verifyBookingPaymentToken(id,req.body?.accessToken||'');
  const customer=!supplier&&(accountCustomer||guestCustomer);
  if(!supplier&&!customer)return res.status(403).json({error:'Negalite patvirtinti šios sutarties.'});
  // An agreement may be signed independently while a request awaits approval,
  // but an already handed-over, returned or terminal booking cannot acquire
  // new signatures through a stale tab or replayed HTTP request.
  if(!['pending','confirmed'].includes(String(booking.status||'')))
    return res.status(409).json({error:'Šios rezervacijos sutarties patvirtinti nebegalima.',code:'AGREEMENT_BOOKING_CLOSED'});
  if(req.body?.accepted!==true)return res.status(400).json({error:'Būtinas aiškus sutarties patvirtinimas.'});
  const agreement=getRentalAgreement(id);
  if(!agreement)return res.status(404).json({error:'Sutartis nerasta.'});
  res.set('Cache-Control','no-store, private');
  res.json({agreement:acceptRentalAgreement(id,supplier?'supplier':'customer',{
    actorEmail:supplier?String(user.email):String(booking.customerEmail||''),
    authMethod:user?'session':'booking_guest_token'
  })});
});
app.post('/api/rentals/bookings/:bookingId/transfer-code',
  simpleRateLimit({windowMs:60000,max:8,keyPrefix:'transfer-issue'}),(req,res)=>{
  const id=req.params.bookingId,booking=getRentalBookingById(id),user=sessionUser(req);
  if(!booking)return res.status(404).json({error:'Rezervacija nerasta.'});
  const isSupplier=!!user&&user.role==='supplier'&&canSupplierManageBooking(user,id);
  const isAccountCustomer=!!user?.email&&String(user.email).toLowerCase()===String(booking.customerEmail||'').toLowerCase();
  const isGuestCustomer=!user&&!!verifyBookingPaymentToken(id,req.body?.accessToken||'');
  // A supplier cannot request a renter PIN. An authenticated unrelated user
  // cannot upgrade their identity by attaching somebody else's guest token.
  if(isSupplier||(!isAccountCustomer&&!isGuestCustomer))
    return res.status(403).json({error:'Tik nuomininkas gali gauti šios rezervacijos kodą.'});
  try{
    if(req.body?.purpose==='return')
      return res.status(409).json({error:'Grąžinimą patvirtina nuomotojas be papildomo kodo.',code:'RETURN_PIN_NOT_REQUIRED'});
    const value=issueRentalTransferCode(id,req.body?.purpose,'customer');
    res.set('Cache-Control','no-store, private');
    res.json(value);
  }catch(err){
    const conflict=['TRANSFER_NOT_READY','TRANSFER_ALREADY_USED','OWN_AGREEMENT_REQUIRED'].includes(err.code);
    res.status(conflict?409:400).json({error:err.message,code:err.code||null});
  }
});
app.post('/api/rentals/bookings/:bookingId/transfer-confirm',
  requireRole('supplier'),simpleRateLimit({windowMs:60000,max:10,keyPrefix:'transfer-confirm'}),async (req,res)=>{
  const id=req.params.bookingId;
  if(!canSupplierManageBooking(req.appUser,id))return res.status(403).json({error:'Rezervacija nepriklauso šiam nuomotojui.'});
  if(req.body?.purpose==='return')
    return res.status(409).json({error:'Grąžinimą nuomotojas patvirtina be kodo.',code:'RETURN_PIN_NOT_REQUIRED'});
  try{
    const currentBooking=getRentalBookingById(id);
    if(req.body?.purpose==='pickup'&&commercialRuntime?.owned(id)&&Number(currentBooking?.securityDepositAmount)>0){
      if(!currentBooking.securityDepositPaymentIntentId)return res.status(409).json({code:'SCT_DEPOSIT_HANDOVER_BLOCKED'});
      const authorization=await commercialRuntime.authorizeDeposit(id,{verifyExistingOnly:true});
      if(authorization.depositStatus!=='authorized')return res.status(409).json({code:'SCT_DEPOSIT_HANDOVER_BLOCKED'});
    }
    const result=verifyAndConsumeRentalTransferCode(id,req.body?.purpose,req.body?.code,{
      returnCondition:req.body?.returnCondition,returnNotes:req.body?.returnNotes
    });
    if(!result.ok)return res.status(409).json({error:'Neteisingas nuomininko kodas.',code:result.reason});
    const booking=result.booking;
    const listing=booking?getRentalListing(booking.listingId):null;
    const purpose=req.body?.purpose;
    if(purpose==='return'&&booking){
      const amount=Math.max(0,Number(booking.securityDepositAmount||0));
      if(amount>0){
        try{
          const good=booking.returnCondition==='good';
          resolveRentalSecurityDeposit(id,{
            status:good?'release_pending':'claim_pending',
            resolution:good?'Grąžinimas patvirtintas kodu; užstato atlaisvinimas laukia mokėjimų patikros.':'Daikto būklė pažymėta kaip netinkama; užstato klausimą turi peržiūrėti administratorius.'
          });
        }catch(err){console.error('Deposit review update after verified return failed',id,err.message);}
      }
    }
    // Handover/return events are booking-bound and recorded even if notification delivery fails.
    try{
      const label=purpose==='pickup'?'Daiktas išduotas':'Daiktas grąžintas';
      if(booking?.customerEmail)createRentalNotification({
        uniqueKey:`transfer:${id}:${purpose}:customer`,audience:'customer',userEmail:booking.customerEmail,bookingId:id,
        type:`booking.${purpose}`,title:label,message:'Perdavimas patvirtintas vienkartiniu kodu.'
      });
      if(listing?.ownerEmail)createRentalNotification({
        uniqueKey:`transfer:${id}:${purpose}:supplier`,audience:'supplier',userEmail:listing.ownerEmail,bookingId:id,
        type:`booking.${purpose}`,title:label,message:'Perdavimas patvirtintas vienkartiniu kodu.'
      });
    }catch(err){console.warn('Could not notify verified transfer',id,err.message);}
    res.set('Cache-Control','no-store, private');
    res.json({...result,booking:getRentalBookingById(id)});
  }catch(err){res.status(err.code==='TRANSFER_CODE_EXPIRED'||err.code==='TRANSFER_NOT_READY'||err.code==='AGREEMENT_REQUIRED'?409:400).json({error:err.message,code:err.code||null});}
});

// Supplier records physical return; no second renter PIN is required.
// A return condition is mandatory, and a damage claim never auto-captures a deposit.
app.get('/api/rentals/bookings/:bookingId/return-acceptance',requireRole('customer','supplier'),(req,res)=>{
 const id=req.params.bookingId;if(!commercialRuntime||!commercialRuntime.owned(id))return res.status(404).end();
 const b=getRentalBookingById(id),l=b&&getRentalListing(b.listingId);const email=req.appUser.email.toLowerCase();
 const party=email===b?.customerEmail?.toLowerCase()?'customer':email===l?.ownerEmail?.toLowerCase()?'supplier':null;
 if(!party||b.status!=='returned')return res.status(404).end();
 const state=commercialRuntime.commission.readiness(id);res.json({...state,accepted:state.parties.some(p=>p.party===party)});
});
app.post('/api/rentals/bookings/:bookingId/return-acceptance',requireRole('customer','supplier'),simpleRateLimit({windowMs:60000,max:10,keyPrefix:'return-acceptance'}),(req,res)=>{
 if(!commercialRuntime||!commercialRuntime.owned(req.params.bookingId))return res.status(404).end();
 if(req.body?.condition!=='good')return res.status(400).json({code:'EXPLICIT_GOOD_RETURN_ACCEPTANCE_REQUIRED'});
 try{res.json(commercialRuntime.commission.accept(req.params.bookingId,req.appUser));}catch(e){res.status(409).json({code:e.code||'RETURN_ACCEPTANCE_FAILED'});}
});
app.post('/api/rentals/bookings/:bookingId/return-confirm',
  requireRole('supplier'),simpleRateLimit({windowMs:60000,max:10,keyPrefix:'return-confirm'}),(req,res)=>{
  const id=req.params.bookingId;
  if(!canSupplierManageBooking(req.appUser,id))
    return res.status(403).json({error:'Tik šio daikto nuomotojas gali patvirtinti grąžinimą.'});
  const condition=String(req.body?.returnCondition||'').trim().toLowerCase();
  const notes=String(req.body?.returnNotes||'').trim();
  if(!['good','damaged','missing'].includes(condition))
    return res.status(400).json({error:'Privaloma nurodyti daikto būklę.',code:'RETURN_CONDITION_REQUIRED'});
  if(condition!=='good'&&!notes)
    return res.status(400).json({error:'Nurodykite pastebėtus pažeidimus ar trūkumus.',code:'RETURN_NOTES_REQUIRED'});
  try{
    const current=getRentalBookingById(id);
    if(!current||current.status!=='active')
      return res.status(409).json({error:'Grąžinimą galima patvirtinti tik aktyviai nuomai.',code:'TRANSFER_NOT_READY'});
    const booking=db.transaction(()=>{
    const booking=markRentalReturned(id,condition,notes||null);
    queueBookingStatusEmail(booking,'returned',{message:'Nuomotojas užfiksavo daikto grąžinimą. Peržiūrėkite būklę užsakyme; jei nesutinkate, galite pranešti apie problemą.'});
    const returnListing=getRentalListing(booking.listingId);
    if(returnListing?.ownerEmail)enqueueTransactionalEmail({recipient:returnListing.ownerEmail,templateKey:'booking_returned_supplier',
      subject:`RentInOrbit · Daikto grąžinimas užfiksuotas · ${id}`,dedupeKey:`booking:${id}:returned:supplier`,
      payload:{bookingId:id,listingTitle:returnListing.title,status:'returned',message:'Daikto grąžinimas užfiksuotas. Pervedimas priklauso nuo grąžinimo būklės, ginčų ir sulaikymų.',accountBookingPath:`/?view=supplier-bookings&booking=${encodeURIComponent(id)}`}});
    return booking;
    })();
    const listing=getRentalListing(booking.listingId);
    if(Math.max(0,Number(booking.securityDepositAmount||0))>0){
      try{
        resolveRentalSecurityDeposit(id,{
          status:condition==='good'?'release_pending':'claim_pending',
          resolution:condition==='good'
            ?'Nuomotojas patvirtino grąžinimą; užstato atlaisvinimas laukia mokėjimų patikros.'
            :'Nuomotojas nurodė pažeidimus ar trūkumus; užstato klausimas laukia peržiūros.'
        });
      }catch(err){console.error('Return deposit review failed',id,err.message);}
    }
    // Recompute synthetic payout readiness after the authoritative return
    // condition and any deposit hold are persisted. Never claim a real payout.
    updateDemoPayoutAfterReturn(getRentalBookingById(id));
    try{
      if(booking.customerEmail)createRentalNotification({
        uniqueKey:`return-confirm:${id}:customer`,audience:'customer',
        userEmail:booking.customerEmail,bookingId:id,type:'booking.return',
        title:'Nuomotojas patvirtino grąžinimą',
        message:condition==='good'
          ?'Daiktas pažymėtas kaip grąžintas tvarkingas. Jei nesutinkate, galite pradėti ginčą.'
          :'Daiktas pažymėtas kaip grąžintas su pastabomis dėl būklės. Galite peržiūrėti užsakymą ir pradėti ginčą.'
      });
      if(listing?.ownerEmail)createRentalNotification({
        uniqueKey:`return-confirm:${id}:supplier`,audience:'supplier',
        userEmail:listing.ownerEmail,bookingId:id,type:'booking.return',
        title:'Grąžinimas užfiksuotas',message:'Daikto grąžinimo būklė įrašyta į užsakymą.'
      });
    }catch(err){console.warn('Return notification failed',id,err.message);}
    res.set('Cache-Control','no-store, private');
    res.json({ok:true,booking:getRentalBookingById(id)});
  }catch(err){res.status(err.code==='INVALID_TRANSITION'?409:400).json({error:err.message,code:err.code||null});}
});


/* V290 – neutral proof of a paid rental, NOT a RentInOrbit rental invoice. */
app.get('/api/rentals/bookings/:bookingId/transaction-confirmation.pdf',requireRole('customer','supplier','admin'),async(req,res)=>{
 if(process.env.RENTINORBIT_STAGING!=='true')return res.status(404).end();
 const bookingId=String(req.params.bookingId||'');
 if(!bookingAccessAllowed(req,bookingId))return res.status(404).end();
 const booking=getRentalBookingById(bookingId);
 const listing=booking?getRentalListing(booking.listingId):null;
 if(!booking||!listing)return res.status(404).end();
 if(!['paid','succeeded'].includes(String(booking.paymentStatus||'').toLowerCase()) ||
    booking.stripeRefundId || Number(booking.refundAmount||0)>0 ||
    ['cancelled','declined','expired'].includes(String(booking.status||'')))
   return res.status(409).json({error:'Sandorio patvirtinimas pasiekiamas tik už apmokėtą ir negrąžintą nuomą.',code:'TRANSACTION_CONFIRMATION_NOT_READY'});
 const supplier=getAccountingSupplierProfile(listing.ownerEmail);
 const supplierName=(supplier?.reviewed===1 && ['individual','company'].includes(supplier.legal_kind))?
  supplier.legal_name:'Nuomotojas nurodytas nuomos sutartyje';
 try{
  const pdf=await renderRentalTransactionConfirmationPdf({booking,listing,supplierName});
  res.setHeader('Cache-Control','no-store, private');
  res.setHeader('Content-Disposition','attachment; filename="rentinorbit-nuomos-sandorio-patvirtinimas.pdf"');
  res.type('application/pdf').send(pdf);
 }catch(err){
  console.warn(JSON.stringify({type:'rental_transaction_pdf_error',error:safeOperationalError(err)}));
  res.status(500).json({error:'Nuomos sandorio dokumentas laikinai nepasiekiamas'});
 }
});

app.get('/api/rentals/bookings/:bookingId/agreement',(req,res)=>{
  try{
    if(!bookingAccessAllowed(req,req.params.bookingId) && !canSupplierManageBooking(sessionUser(req),req.params.bookingId)){
      return res.status(403).json({error:'Booking access denied'});
    }
    const agreement=getRentalAgreement(req.params.bookingId);
    if(!agreement)return res.status(404).json({error:'Agreement not found'});
    res.setHeader('Cache-Control','no-store, private');
    res.json({agreement});
  }catch(err){res.status(400).json({error:err.message});}
});

function conversationParticipant(user,conversation){
  if(!user||!conversation)return false;
  const e=String(user.email||'').toLowerCase();
  return user.role==='admin'||e===String(conversation.customerEmail||'').toLowerCase()||e===String(conversation.supplierEmail||'').toLowerCase();
}
function containsOffPlatformContact(text){
  const value=String(text||'').normalize('NFKC').replace(/[\u200B-\u200F\uFEFF]/g,'');
  const withoutDates=value.replace(/\b\d{4}-\d{2}-\d{2}\b/g,'');
  return /https?:\/\/|www\.|[\w.+-]+\s*@\s*[\w.-]+\.[a-z]{2,}|\b(?:whatsapp|telegram|messenger|instagram|facebook|signal|viber)\b|\b(?:skambink\p{L}*|tiesiogiai susisiek\p{L}*|apeinant platformą|be platformos|off.platform|contact me directly)\b|(?:^|\s)(?:g\.|pr\.|al\.|gatvė|prospektas)\s*\d/iu.test(value)
    || /(?:\+?\d[\s().-]*){7,}/.test(withoutDates);
}
const paidConversationStatuses=new Set(['confirmed','active','returned','completed']);
function paidConversationBooking(booking){
  return booking?.paymentStatus==='paid'&&paidConversationStatuses.has(booking.status);
}
function canSendRentalMessage(user,conversation){
  const email=String(user?.email||'').toLowerCase();
  const booking=conversation.bookingId&&getRentalBookingById(conversation.bookingId);
  if(!paidConversationBooking(booking)||String(booking.listingId)!==String(conversation.listingId))return false;
  const customer=String(booking.customerEmail||'').toLowerCase();
  const supplier=String(getRentalListing(booking.listingId)?.ownerEmail||'').toLowerCase();
  return user.role!=='admin'&&customer&&supplier&&customer!==supplier&&
    customer===String(conversation.customerEmail||'').toLowerCase()&&
    supplier===String(conversation.supplierEmail||'').toLowerCase()&&(email===customer||email===supplier);
}
const conversationPaymentRequired={code:'PAID_BOOKING_REQUIRED',error:'Žinutės galimos tik apmokėtos ir patvirtintos rezervacijos dalyviams.'};
function publicConversation(conversation,user){
  const {customerEmail,supplierEmail,lastMessage,...details}=conversation;
  const canSend=!!canSendRentalMessage(user,conversation);
  return {...details,canSend,lastMessage:!canSend&&containsOffPlatformContact(lastMessage)?null:lastMessage};
}
function safePublicListing(listing){
  const publicFields=['id','title','description','city','country','category','quantity','priceDay','priceWeek',
    'minimumRentalDays','deposit','photos','coverPhoto','pickupEnabled','deliveryEnabled','accommodationDelivery','minOrder',
    'hotelDeliveryFee','deliveryLeadTime','deliveryWindow','bookingMode','supplierResponseHours','supplierTimezone',
    'sourceLanguage','ownerType','createdAt','availabilityConfirmedAt'];
  const publicValue=value=>['string','number','boolean'].includes(typeof value)||value===null;
  const result=Object.fromEntries(publicFields.filter(key=>publicValue(listing[key])).map(key=>[key,listing[key]]));
  const isPhoto=value=>typeof value==='string'&&/^\/uploads\/[a-zA-Z0-9_-]+\.(?:png|jpe?g|webp)$/.test(value);
  result.photos=Array.isArray(listing.photos)?listing.photos.filter(isPhoto):[];
  result.coverPhoto=isPhoto(listing.coverPhoto)?listing.coverPhoto:result.photos[0];
  for(const key of ['title','description','city','deliveryLeadTime','deliveryWindow']){
    if(containsOffPlatformContact(result[key]))delete result[key];
  }
  if(!result.title)result.title='RentInOrbit';
  return result;
}
function publicTraderIdentity(email){
  const identity=getVerifiedMarketplaceTraderPublicProfile(email);
  if(!identity)return null;
  const {contactEmail,contactPhone,contactAddress,...details}=identity;
  if(containsOffPlatformContact(details.legalName))delete details.legalName;
  return details;
}
db.exec(`CREATE TABLE IF NOT EXISTS rental_conversation_reads (
  conversation_id TEXT NOT NULL, user_email TEXT NOT NULL COLLATE NOCASE,
  last_read_row INTEGER NOT NULL, PRIMARY KEY(conversation_id,user_email)
)`);
const unreadConversationMessages=db.prepare(`SELECT COUNT(*) AS count FROM rental_messages m
  WHERE conversation_id=? AND sender_email<>? COLLATE NOCASE AND m.rowid>COALESCE(
    (SELECT last_read_row FROM rental_conversation_reads WHERE conversation_id=? AND user_email=?),0)`);
const markConversationRead=db.prepare(`INSERT INTO rental_conversation_reads VALUES (?,?,
  COALESCE((SELECT MAX(rowid) FROM rental_messages WHERE conversation_id=?),0))
  ON CONFLICT(conversation_id,user_email) DO UPDATE SET last_read_row=excluded.last_read_row`);
app.get('/api/conversations',requireRole('customer','supplier','admin'),(req,res)=>{
  try{
    const email=String(req.appUser.email||'').toLowerCase();
    const conversations=listRentalConversationsForUser(email).map(row=>({
      ...publicConversation(row,req.appUser),
      unreadCount:unreadConversationMessages.get(row.conversationId,email,row.conversationId,email).count
    }));
    // Show booking-specific starters in Messages even if neither party has
    // initiated a conversation yet. Limit results to the logged-in member.
    const supplierBookings=req.appUser.role==='supplier'
      ? listRentalBookings({ownerEmail:email}) : [];
    const customerBookings=listCustomerRentalBookings(email);
    const seen=new Set();
    const bookingCandidates=[...supplierBookings.map(b=>({...b,side:'supplier'})),
      ...customerBookings.map(b=>({...b,side:'customer'}))]
      .filter(b=>{
        if(!paidConversationBooking(b)||!b.bookingId||!b.listingId||seen.has(String(b.bookingId)))return false;
        seen.add(String(b.bookingId));return true;
      })
      .sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||'')))
      .slice(0,80)
      .map(b=>({
        bookingId:String(b.bookingId),listingId:String(b.listingId),
        title:String(getRentalListing(b.listingId)?.title||'Nuomojamas daiktas'),
        counterparty:b.side==='supplier'?String(b.customerName||'Nuomininkas'):'Nuomotojas',
        side:b.side,status:String(b.status||'')
      }));
    res.set('Cache-Control','no-store, private');
    res.json({conversations,bookingCandidates});
  }catch(err){res.status(400).json({error:err.message});}
});
app.post('/api/conversations',requireRole('customer','supplier','admin'),simpleRateLimit({windowMs:60000,max:30,keyPrefix:'conversation-create'}),(req,res)=>{
  try{
    const listingId=String(req.body?.listingId||'');
    const bookingId=String(req.body?.bookingId||'');
    const booking=bookingId&&getRentalBookingById(bookingId);
    if(!paidConversationBooking(booking)||String(booking.listingId)!==listingId)return res.status(403).json(conversationPaymentRequired);
    const customerEmail=booking.customerEmail;
    const supplierEmail=getRentalListing(listingId)?.ownerEmail;
    if(!canSendRentalMessage(req.appUser,{listingId,bookingId,customerEmail,supplierEmail}))return res.status(403).json(conversationPaymentRequired);
    const conversation=createOrGetRentalConversation({listingId,bookingId,customerEmail,supplierEmail});
    res.json({conversation:publicConversation(conversation,req.appUser)});
  }catch(err){res.status(400).json({error:err.message});}
});
app.get('/api/conversations/:conversationId/messages',requireRole('customer','supplier','admin'),(req,res)=>{
  const conversation=getRentalConversation(req.params.conversationId);
  if(!conversation)return res.status(404).json({error:'Conversation not found'});
  if(!conversationParticipant(req.appUser,conversation))return res.status(403).json({error:'Forbidden'});
  res.setHeader('Cache-Control','no-store, private');
  const view=publicConversation(conversation,req.appUser);
  const own=String(req.appUser.email||'').toLowerCase();
  const messages=listRentalMessages(conversation.conversationId).map(({senderEmail,...message})=>({
    ...message,senderEmail:senderEmail===own?own:null,
    body:!view.canSend&&containsOffPlatformContact(message.body)?'Kontaktiniai duomenys paslėpti.':message.body
  }));
  if(req.appUser.role!=='admin')markConversationRead.run(conversation.conversationId,own,conversation.conversationId);
  res.json({conversation:view,messages});
});
app.post('/api/conversations/:conversationId/messages',requireRole('customer','supplier','admin'),simpleRateLimit({windowMs:60000,max:60,keyPrefix:'message-create'}),(req,res)=>{
  try{
    const conversation=getRentalConversation(req.params.conversationId);
    if(!conversation)return res.status(404).json({error:'Conversation not found'});
    if(!conversationParticipant(req.appUser,conversation))return res.status(403).json({error:'Forbidden'});
    const body=String(req.body?.body||'').trim();
    if(!canSendRentalMessage(req.appUser,conversation))return res.status(403).json(conversationPaymentRequired);
    const message=addRentalMessage({conversationId:conversation.conversationId,senderEmail:req.appUser.email,senderRole:req.appUser.role,body,clientMessageId:req.body?.clientMessageId??null});
    const recipient=String(req.appUser.email).toLowerCase()===String(conversation.customerEmail).toLowerCase()?conversation.supplierEmail:conversation.customerEmail;
    // The message is already persisted. A notification-store failure must not
    // falsely tell the sender it failed, which would encourage duplicate sends.
    if(recipient && !message.idempotentReplay){
      try{
        createRentalNotification({uniqueKey:`message:${message.messageId}`,audience:String(recipient).toLowerCase()===String(conversation.supplierEmail).toLowerCase()?'supplier':'customer',userEmail:recipient,bookingId:conversation.bookingId||null,type:'message.received',title:'New message',message:'You have a new RentInOrbit message.'});
      }catch(error){
        console.error(JSON.stringify({type:'message_notification_failure',code:String(error?.code||'NOTIFICATION_FAILED'),messageId:message.messageId}));
      }
    }
    if(recipient){
      try{
        enqueueTransactionalEmail({recipient,templateKey:'rental_message_received',
          subject:'RentInOrbit – nauja žinutė',payload:{conversationId:conversation.conversationId},
          dedupeKey:'rental-message:'+message.messageId});
        kickListingEmailWorker();
      }catch(error){console.error(JSON.stringify({type:'message_email_queue_failed',code:safeOperationalError(error)}));}
    }
    res.json({message});
  }catch(err){res.status(400).json({error:err.message,code:err.code||null});}
});

app.get('/api/listings/:listingId/reputation',(req,res)=>{
  const listing=getPublicRentalListing(req.params.listingId);if(!listing)return res.status(404).json({error:'Listing not found'});
  const payoutConnection=getDirectMerchantConnectionByEmail(db,listing.ownerEmail);
  const verifiedSupplier=directMerchantReady(payoutConnection);
  res.json({supplier:getSupplierReputation(listing.ownerEmail),verifiedSupplier});
});
app.get('/api/supplier/bookings/:bookingId/customer-reputation',requireRole('supplier','admin'),(req,res)=>{
  if(!canSupplierManageBooking(req.appUser,req.params.bookingId))return res.status(403).json({error:'Forbidden'});
  const booking=getRentalBookingById(req.params.bookingId);if(!booking)return res.status(404).json({error:'Booking not found'});
  res.json({customer:getRenterReputation(booking.customerEmail)});
});
app.post('/api/supplier/bookings/:bookingId/customer-review',requireRole('supplier','admin'),simpleRateLimit({windowMs:60000,max:20,keyPrefix:'renter-review'}),(req,res)=>{
  try{
    if(!canSupplierManageBooking(req.appUser,req.params.bookingId))return res.status(403).json({error:'Forbidden'});
    const booking=getRentalBookingById(req.params.bookingId);if(!booking)return res.status(404).json({error:'Booking not found'});
    if(!booking.customerEmail)return res.status(400).json({error:'Customer identity is unavailable for this booking',code:'CUSTOMER_IDENTITY_REQUIRED'});
    res.json(createRenterReview({bookingId:booking.bookingId,reviewerEmail:req.appUser.email,revieweeEmail:booking.customerEmail,rating:Number(req.body?.rating),comment:req.body?.comment||null}));
  }catch(err){const status=err.code==='REVIEW_ALREADY_EXISTS'||err.code==='REVIEW_NOT_ALLOWED'?409:400;res.status(status).json({error:err.message,code:err.code||null});}
});

app.get('/api/rentals/reviews', (req, res) => {
  try {
    const listingId=req.query.listingId;
    if (!listingId) return res.status(400).json({ error:'listingId is required' });
    const {reviews,summary}=listRentalReviews(listingId);
    res.json({reviews:reviews.map(({bookingId,...review})=>review),summary});
  } catch (err) {
    res.status(400).json({ error:err.message });
  }
});

app.post('/api/rentals/reviews', simpleRateLimit({windowMs:60000,max:20,keyPrefix:'review-create'}), (req,res)=>{
  try{
    const {bookingId,rating,comment=null}=req.body||{};
    if(!bookingId || !rating) return res.status(400).json({error:'bookingId and rating are required'});
    const user=sessionUser(req);
    const booking=getRentalBookingById(bookingId);
    const accountRenter=!!(user?.email&&String(booking?.customerEmail||'').toLowerCase()===String(user.email).toLowerCase());
    const guestRenter=!user&&!!verifyBookingPaymentToken(bookingId,req.body?.accessToken||req.query?.accessToken||'');
    if(!accountRenter&&!guestRenter){
      return res.status(403).json({error:'Booking access denied'});
    }
    const safeRating=Number(rating);
    if(!Number.isInteger(safeRating) || safeRating<1 || safeRating>5){
      return res.status(400).json({error:'Rating must be an integer from 1 to 5'});
    }
    const safeComment=String(comment||'').trim();
    if(safeComment.length>2000) return res.status(400).json({error:'Review comment is too long'});
    if(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(safeComment)){
      return res.status(400).json({error:'Review comment contains unsupported characters'});
    }
    res.json(createRentalReview({bookingId,rating:safeRating,comment:safeComment||null}));
  } catch (err) {
    const known=new Set(['REVIEW_NOT_ALLOWED','REVIEW_ALREADY_EXISTS','BOOKING_NOT_FOUND']);
    const code=err.code||null;
    const status=code==='BOOKING_NOT_FOUND'?404:(code==='REVIEW_NOT_ALLOWED'||code==='REVIEW_ALREADY_EXISTS'?409:400);
    res.status(status).json({
      error:known.has(code)?err.message:'Unable to create review',
      code:known.has(code)?code:null
    });
  }
});



// V182 admin-controlled supplier pre-launch onboarding.
// Manual review workflow; verification only after an authorized administrator
// attests that external identity, contact, registry and payment checks occurred.
app.get('/api/admin/trader-reviews',requireRole('admin'),(req,res)=>{
 res.set('Cache-Control','no-store, private');
 res.json({profiles:listMarketplaceTraderReviewQueue()});
});
app.post('/api/admin/trader-reviews/:userId',requireRole('admin'),
 simpleRateLimit({windowMs:60000,max:15,keyPrefix:'admin-trader-review'}),(req,res)=>{
 try{
  const result=reviewMarketplaceTraderProfile({
   userId:req.params.userId,reviewerUserId:req.appUser.userId,
   decision:req.body?.decision,submittedAt:req.body?.submittedAt,
   evidenceReference:req.body?.evidenceReference,reviewNote:req.body?.reviewNote,
   identityChecked:req.body?.identityChecked,contactChecked:req.body?.contactChecked,
   registryChecked:req.body?.registryChecked,
   paymentAccountChecked:req.body?.paymentAccountChecked
  });
  res.set('Cache-Control','no-store, private');
  res.json({review:result});
 }catch(err){
  res.status(['TRADER_PROFILE_CHANGED','TRADER_ALREADY_APPROVED'].includes(err.code)?409:400)
   .json({error:'Nepavyko atlikti tiekėjo patikros: patikrinkite duomenis ir įrodymus.',
          code:err.code||'TRADER_REVIEW_FAILED'});
 }
});

app.get('/api/admin/suppliers', requireRole('admin'), (req,res)=>{
  res.json({suppliers:listSupplierOnboarding()});
});
app.post('/api/admin/suppliers', requireRole('admin'), (req,res)=>{
  try{res.json({supplier:upsertPrelaunchSupplier(req.body||{})});}catch(err){res.status(400).json({error:err.message});}
});
app.post('/api/admin/suppliers/:email/invite', requireRole('admin'), (req,res)=>{
  try{
    const invite=createSupplierActivationInvite(decodeURIComponent(req.params.email),{hours:Number(req.body?.hours||168)});
    const listingCount=listOwnerRentalListings(invite.supplier.email).length;
    const activationUrl=`${PUBLIC_BASE_URL}/?supplier_invite=${encodeURIComponent(invite.token)}`;
    enqueueTransactionalEmail({recipient:invite.supplier.email,templateKey:'supplier_activation',subject:'Activate your RentInOrbit supplier account',dedupeKey:`supplier-activation:${invite.supplier.email}:${invite.expiresAt}`,payload:{activationUrl,expiresAt:invite.expiresAt,listingCount,businessName:invite.supplier.businessName}});
    res.json({supplier:invite.supplier,expiresAt:invite.expiresAt,queued:true});
  }catch(err){res.status(400).json({error:err.message});}
});
app.post('/api/admin/suppliers/invite-ready', requireRole('admin'), (req,res)=>{
  const suppliers=listSupplierOnboarding().filter(s=>['prelaunch','invited'].includes(s.status));
  let queued=0;
  for(const supplier of suppliers){
    try{
      const invite=createSupplierActivationInvite(supplier.email,{hours:Number(req.body?.hours||168)});
      const listingCount=listOwnerRentalListings(supplier.email).length;
      enqueueTransactionalEmail({recipient:supplier.email,templateKey:'supplier_activation',subject:'Activate your RentInOrbit supplier account',dedupeKey:`supplier-activation:${supplier.email}:${invite.expiresAt}`,payload:{activationUrl:`${PUBLIC_BASE_URL}/?supplier_invite=${encodeURIComponent(invite.token)}`,expiresAt:invite.expiresAt,listingCount,businessName:supplier.businessName}}); queued++;
    }catch{}
  }
  res.json({queued,total:suppliers.length});
});
app.post('/api/admin/suppliers/:email/listings', requireRole('admin'), (req,res)=>{
  try{
    const supplierEmail=decodeURIComponent(req.params.email).trim().toLowerCase();
    upsertPrelaunchSupplier({email:supplierEmail});
    const safe=validateSupplierListingInput(req.body?.listing||{});
    const listing=submitListingReview({...safe,lifecycleStatus:'prelaunch',availabilityConfirmedAt:null},supplierEmail);
    res.json({listing});
  }catch(err){res.status(400).json({error:err.message});}
});
app.get('/api/supplier/activation/:token', simpleRateLimit({windowMs:60000,max:60,keyPrefix:'supplier-activation-check'}), (req,res)=>{
  try{
    const token=String(req.params.token||'');
    const hash=crypto.createHash('sha256').update(token).digest('hex');
    const row=db.prepare(`SELECT email,business_name AS businessName,display_name AS displayName,invite_expires_at AS expiresAt FROM supplier_onboarding WHERE invite_token_hash=?`).get(hash);
    if(!row || !row.expiresAt || new Date(row.expiresAt).getTime()<Date.now()) return res.status(404).json({error:'Activation link is invalid or expired'});
    res.json({supplier:row,listingCount:listOwnerRentalListings(row.email).length});
  }catch(err){res.status(400).json({error:err.message});}
});
app.post('/api/supplier/activation', simpleRateLimit({windowMs:15*60*1000,max:12,keyPrefix:'supplier-activation'}), (req,res)=>{
  try{
    if(req.body?.termsAccepted!==true) return res.status(400).json({error:'Platform terms must be accepted before supplier activation',code:'TERMS_ACCEPTANCE_REQUIRED'});
    if(!validSupplierAccountRisk(req.body?.supplierAccountRisk))return res.status(409).json({code:'SUPPLIER_ACCOUNT_RISK_REQUIRED',error:'Patvirtinkite nuomotojo atsakomybės sąlygas.'});
    const result=db.transaction(()=>{const activated=activateSupplierInvite(req.body?.token,{password:req.body?.password});recordSupplierAccountRisk(activated.user,'invitation');return activated;})();
    const session=createAppSession(result.user.userId); setSessionCookie(res,session.token);
    res.json(result);
  }catch(err){res.status(err.code==='INVITE_INVALID'||err.code==='INVITE_EXPIRED'?404:400).json({error:err.message,code:err.code||null});}
});
app.post('/api/supplier/listings/confirm-current', requireRole('supplier','admin'), requireSupplierAccountRisk, (req,res)=>{
  try{res.json(confirmSupplierListings(req.appUser.email,{listingIds:req.body?.listingIds||null}));}catch(err){res.status(400).json({error:err.message});}
});

app.get('/api/admin/dashboard', requireRole('admin'), (req,res)=>{
  try { res.json(getAdminDashboardData()); }
  catch(err){ res.status(400).json({error:err.message}); }
});

app.get('/api/admin/listing-reviews',requireRole('admin'),(req,res)=>{
  res.set('Cache-Control','no-store, private').json({listings:listPendingListingReviews()});
});
app.post('/api/admin/listings/:listingId/review',requireRole('admin'),(req,res)=>{
  const {revision=null,status}=req.body||{};
  const reason=String(req.body?.reason||'').trim();
  if(status==='approved'&&req.body?.photosReviewed!==true)
    return res.status(400).json({error:'Patikrinkite, ar nuotraukose nėra kontaktinių duomenų arba kvietimų tartis už platformos ribų.'});
  if(!['approved','rejected'].includes(status)||reason.length>1000||(status==='rejected'&&!reason))
    return res.status(400).json({error:'Atmetant būtina nurodyti priežastį (iki 1000 simbolių).'});
  try{
    const decision=decideListingReview({listingId:req.params.listingId,revision,status,
      reason:reason||null,adminId:req.appUser.userId,validate:draft=>validateSupplierListingInput(draft,{email:draft.ownerEmail})});
    kickListingEmailWorker();
    res.json({decision});
  }catch(err){res.status(err.status||400).json({error:err.message});}
});

app.post('/api/admin/listings/:listingId/moderation', requireRole('admin'), (req,res)=>{
  try{
    const listing=setListingModerationStatus(
      req.params.listingId,
      req.body?.status || 'active',
      req.body?.reason || null
    );
    if(!listing) return res.status(404).json({error:'Listing not found'});
    res.json({listing});
  }catch(err){ res.status(400).json({error:err.message}); }
});

app.post('/api/rentals/disputes', simpleRateLimit({windowMs:60000,max:10,keyPrefix:'dispute-create'}), (req,res)=>{
  try{
    const {bookingId,openedBy='customer',reason,details=null,accessToken=''}=req.body||{};
    if(!bookingId||!reason) return res.status(400).json({error:'bookingId and reason are required'});
    const safeReason=String(reason).trim();
    const safeDetails=details==null?null:String(details).trim();
    if(!safeReason || safeReason.length>500) return res.status(400).json({error:'Dispute reason must be 1–500 characters'});
    if(safeDetails && safeDetails.length>5000) return res.status(400).json({error:'Dispute details are too long'});

    const user=sessionUser(req);
    const booking=getRentalBookingById(bookingId);
    if(!booking) return res.status(404).json({error:'Booking not found'});
    const supplierAllowed=canSupplierManageBooking(user,bookingId);
    const accountCustomerAllowed=!!(
      user?.email &&
      String(booking.customerEmail||'').toLowerCase()===String(user.email).toLowerCase()
    );
    // A guest link must never override an authenticated account identity.
    const guestCustomerAllowed=!user&&!!verifyBookingPaymentToken(bookingId,accessToken);
    if(!supplierAllowed && !accountCustomerAllowed && !guestCustomerAllowed){
      return res.status(403).json({error:'Booking access denied'});
    }

    const safeOpenedBy=supplierAllowed ? 'supplier' : 'customer';
    const dispute=createRentalDispute({bookingId,openedBy:safeOpenedBy,reason:safeReason,details:safeDetails});
    // A dispute filed AFTER physical return must revoke a premature demo
    // payout-ready label. This never implies reversing a real Stripe payout.
    if(booking.paymentProvider==='demo'){
      updateDemoPayoutAfterReturn(getRentalBookingById(bookingId));
    }
    // The dispute is already persisted. Failure to notify either party must
    // not erase that result or prevent the other party's notification.
    const listing=getRentalListing(booking.listingId);
    const recipients=[
      {email:listing?.ownerEmail,side:'supplier',title:'Gautas nuomos ginčas',
        message:`Užregistruotas ginčas dėl užsakymo ${bookingId}. Peržiūrėkite ginčo informaciją paskyroje.`},
      {email:booking?.customerEmail,side:'customer',title:'Ginčas užregistruotas',
        message:`Užregistruotas ginčas dėl užsakymo ${bookingId}. Būseną galite peržiūrėti paskyroje.`}
    ];
    for(const recipient of recipients){
      if(!recipient.email)continue;
      try{
        createRentalNotification({
          uniqueKey:`dispute:${dispute.disputeId}:${recipient.side}`,
          audience:recipient.side,userEmail:recipient.email,bookingId,
          type:'dispute.opened',title:recipient.title,message:recipient.message
        });
      }catch(notificationError){
        console.error(JSON.stringify({type:'rental_dispute_notification_failed',
          disputeId:dispute.disputeId,bookingId,side:recipient.side,
          errorCode:String(notificationError?.code||'NOTIFICATION_FAILED')}));
      }
    }
    res.set('Cache-Control','no-store, private');
    res.json({dispute});
  }catch(err){
    const status=err.code==='DISPUTE_ALREADY_OPEN'?409:(err.code==='BOOKING_NOT_FOUND'?404:400);
    res.status(status).json({error:err.message,code:err.code||null});
  }
});

// V100 — provider-confirmed security-deposit release/capture.
// Only admins can finalize collateral movement after return/claim review.
app.post('/api/admin/bookings/:bookingId/deposit/release', requireRole('admin'), simpleRateLimit({windowMs:60000,max:20,keyPrefix:'deposit-release'}), requireStripe, async (req,res)=>{
  try{
    const booking=getRentalBookingById(req.params.bookingId);
    if(!booking)return res.status(404).json({error:'Booking not found'});
    if(commercialRuntime?.owned(booking.bookingId))return res.status(409).json({code:'SCT_DEPOSIT_SETTLEMENT_NOT_ENABLED'});
    if(hasStripeRentalDisputeHold(db,booking.bookingId))
      return res.status(409).json({code:'STRIPE_DISPUTE_RECONCILIATION_REQUIRED'});
    if(booking.securityDepositStatus!=='release_pending')return res.status(409).json({error:'Deposit is not pending release'});
    if(!booking.securityDepositPaymentIntentId)return res.status(409).json({error:'No deposit authorization exists'});
    const listing=getRentalListing(booking.listingId);
    const connection=getDirectMerchantConnectionByEmail(db,listing?.ownerEmail);
    if(!connection?.stripeAccountId)return res.status(409).json({error:'Supplier Stripe account not found'});
    const intent=await retrieveDirectChargePaymentIntent(stripe,{accountId:connection.stripeAccountId,paymentIntentId:booking.securityDepositPaymentIntentId});
    const depositBinding=validateSecurityDepositIntentBinding(intent,booking,connection.stripeAccountId);
    if(!depositBinding.ok)return res.status(409).json({error:'Deposit authorization identity, amount or currency mismatch'});
    if(intent.status==='requires_capture'){
      const cancelled=await cancelDirectChargePaymentIntent(stripe,{
        accountId:connection.stripeAccountId,paymentIntentId:intent.id,
        idempotencyKey:`booking:${booking.bookingId}:deposit-release`
      });
      // A successful API call is not evidence of a canceled authorization.
      // Do not change local deposit accounting without the matching Stripe ID
      // and the terminal canceled status.
      assertCancelledPaymentIntent(cancelled,intent.id,{deposit:true});
    }else if(intent.status!=='canceled'){
      return res.status(409).json({error:`Deposit cannot be released from provider status ${intent.status}`});
    }
    setRentalSecurityDepositProviderState(booking.bookingId,{paymentIntentId:intent.id,providerStatus:'canceled',depositStatus:'released'});
    const updated=resolveRentalSecurityDeposit(booking.bookingId,{status:'released',resolution:String(req.body?.resolution||'Deposit authorization released after satisfactory return.').slice(0,3000)});
    if(updated.customerEmail)createRentalNotification({uniqueKey:`booking:${booking.bookingId}:deposit:released:customer`,audience:'customer',userEmail:updated.customerEmail,bookingId:booking.bookingId,type:'deposit.released',title:'Security deposit released',message:`Your €${Number(updated.securityDepositAmount||0).toFixed(2)} security deposit authorization has been released.`});
    res.json({booking:updated,deposit:{status:'released',amount:Number(updated.securityDepositAmount||0)}});
  }catch(err){res.status(400).json({error:process.env.NODE_ENV==='production'?'Unable to release security deposit':err.message});}
});

app.post('/api/admin/bookings/:bookingId/deposit/capture', requireCheckoutEnabled, requireRole('admin'), simpleRateLimit({windowMs:60000,max:10,keyPrefix:'deposit-capture'}), requireStripe, async (req,res)=>{
  try{
    const booking=getRentalBookingById(req.params.bookingId);
    if(!booking)return res.status(404).json({error:'Booking not found'});

    if(hasStripeRentalDisputeHold(db,booking.bookingId))
      return res.status(409).json({code:'STRIPE_DISPUTE_RECONCILIATION_REQUIRED'});
    const isCommercialDeposit=commercialRuntime?.owned(booking.bookingId);
    if(isCommercialDeposit&&!commercialRuntime.depositEnabled)
      return res.status(409).json({code:'SCT_DEPOSIT_SETTLEMENT_NOT_ENABLED'});
    if(isCommercialDeposit&&(!['number','string'].includes(typeof req.body?.amount)||!/^\d+(?:\.\d{1,2})?$/.test(String(req.body.amount))))
      return res.status(400).json({code:'EXPLICIT_DEPOSIT_CAPTURE_AMOUNT_REQUIRED'});
    if(booking.securityDepositStatus!=='claim_pending'&&!(isCommercialDeposit&&booking.securityDepositStatus==='captured'))return res.status(409).json({error:'Deposit claim is not pending review'});
    if(!booking.securityDepositPaymentIntentId)return res.status(409).json({error:'No deposit authorization exists'});
    const reason=String(req.body?.resolution||'').trim();
    if(reason.length<10||reason.length>3000)return res.status(400).json({error:'A clear damage/claim resolution is required'});
    const maxAmount=Math.round(Math.max(0,Number(booking.securityDepositAmount||0))*100);
    const requested=Number(req.body?.amount);
    const captureCents=Number.isFinite(requested)?Math.round(requested*100):maxAmount;
    if(captureCents<=0||captureCents>maxAmount)return res.status(400).json({error:'Capture amount exceeds the authorized security deposit'});
    if(isCommercialDeposit)return res.json({deposit:await commercialRuntime.captureDeposit(booking.bookingId,captureCents,reason)});
    const listing=getRentalListing(booking.listingId);
    const connection=getDirectMerchantConnectionByEmail(db,listing?.ownerEmail);
    if(!connection?.stripeAccountId)return res.status(409).json({error:'Supplier Stripe account not found'});
    const intent=await retrieveDirectChargePaymentIntent(stripe,{accountId:connection.stripeAccountId,paymentIntentId:booking.securityDepositPaymentIntentId,includeLatestCharge:true});
    const depositBinding=validateSecurityDepositIntentBinding(intent,booking,connection.stripeAccountId);
    if(!depositBinding.ok || intent.status!=='requires_capture')return res.status(409).json({error:'Deposit authorization is not capture-ready or does not match booking'});
    const captureBefore=intent.latest_charge?.payment_method_details?.card?.capture_before;
    if(!Number.isSafeInteger(captureBefore)||captureBefore<=Math.floor(Date.now()/1000))
      return res.status(409).json({code:'DEPOSIT_AUTHORIZATION_WINDOW_UNVERIFIED'});
    const captured=await captureDirectSecurityDeposit(stripe,{accountId:connection.stripeAccountId,paymentIntentId:intent.id,amountCents:captureCents,idempotencyKey:`booking:${booking.bookingId}:deposit-capture:${captureCents}`});
    assertConfirmedDepositCapture(captured,{
      paymentIntentId:intent.id,bookingId:booking.bookingId,amountCents:captureCents
    });
    setRentalSecurityDepositProviderState(booking.bookingId,{paymentIntentId:intent.id,providerStatus:captured.status,depositStatus:'captured'});
    const updated=resolveRentalSecurityDeposit(booking.bookingId,{status:'captured',resolution:reason});
    if(updated.customerEmail)createRentalNotification({uniqueKey:`booking:${booking.bookingId}:deposit:captured:${captureCents}:customer`,audience:'customer',userEmail:updated.customerEmail,bookingId:booking.bookingId,type:'deposit.captured',title:'Security deposit claim resolved',message:`€${(captureCents/100).toFixed(2)} of the security deposit was captured after claim review. Resolution: ${reason}`});
    res.json({booking:updated,deposit:{status:'captured',capturedAmount:captureCents/100,authorizedAmount:maxAmount/100}});
  }catch(err){
    if(['SCT_DEPOSIT_AUTHORIZATION_ENDED','SCT_DEPOSIT_AUTHORIZATION_WINDOW_UNVERIFIED'].includes(err.code)){
      return res.status(409).json({code:err.code,error:'Užstato nuskaitymas negalimas. Peržiūrėkite autorizacijos būseną ir išsaugokite žalos įrodymus.'});
    }
    res.status(400).json({error:process.env.NODE_ENV==='production'?'Unable to resolve security deposit claim':err.message});
  }
});

app.post('/api/admin/bookings/:id/escalate-late-return',requireRole('admin'),
 simpleRateLimit({windowMs:60000,max:10,keyPrefix:'admin-late-return'}),(req,res)=>{
  const note=typeof req.body?.note==='string'?req.body.note.trim():'';
  if(note.length<8||note.length>1000)return res.status(400).json({code:'LATE_RETURN_REVIEW_NOTE_REQUIRED'});
  try{
   const dispute=db.transaction(()=>{
    const booking=getRentalBookingById(req.params.id);
    if(!rentalReturnOverdue(booking))throw Object.assign(new Error(),{code:'RETURN_NOT_OVERDUE'});
    return createRentalDispute({bookingId:booking.bookingId,openedBy:'admin',
     reason:'Daiktas negrąžintas laiku',details:note+' [admin '+req.appUser.userId+']'});
   }).immediate();
   res.set('Cache-Control','no-store').json({disputeId:dispute.disputeId});
  }catch(err){res.status(409).json({code:err.code||'LATE_RETURN_REVIEW_FAILED'});}
});
app.get('/api/admin/disputes', requireRole('admin'), (req,res)=>{
  try{ res.json({disputes:listRentalDisputes()}); }
  catch(err){ res.status(400).json({error:err.message}); }
});

app.post('/api/admin/disputes/:disputeId/resolve', requireRole('admin'), simpleRateLimit({windowMs:60000,max:30,keyPrefix:'dispute-resolve'}), (req,res)=>{
  try{
    const dispute=resolveRentalDispute(req.params.disputeId,req.body?.resolution);
    if(!dispute) return res.status(404).json({error:'Dispute not found'});
    res.json({dispute});
  }catch(err){
    const status=err.code==='DISPUTE_ALREADY_RESOLVED'?409:400;
    res.status(status).json({error:err.message,code:err.code||null});
  }
});



app.get('/api/customer/bookings', requireRole('customer','supplier','admin'), (req,res)=>{
  try{
    res.json({bookings:listCustomerRentalBookings(req.appUser.email)});
  }catch(err){res.status(400).json({error:err.message});}
});

app.get('/api/customer/bookings/:bookingId', (req,res)=>{
  try{
    const user=sessionUser(req);
    let booking=null;
    if(user?.email){
      booking=listCustomerRentalBookings(user.email).find(b=>b.bookingId===req.params.bookingId)||null;
    }
    // A guest link cannot impersonate a different renter in an authenticated
    // supplier/customer session; sign out before opening a guest booking.
    if(!booking && !user){
      booking=getCustomerBookingByAccessToken(req.params.bookingId,req.query.accessToken||'');
    }
    if(!booking) return res.status(403).json({error:'Booking access denied'});
    res.setHeader('Cache-Control','no-store, private');
    res.json({
    booking,
    timeline:listBookingNotifications(req.params.bookingId),
    guestAccess:{revoked:Boolean(booking.guestAccessRevokedAt),revokedAt:booking.guestAccessRevokedAt||null}
  });
  }catch(err){res.status(400).json({error:err.message});}
});


// V191: recovery alternatives after a supplier decline / automatic no-response decline.
app.get('/api/customer/bookings/:bookingId/alternatives', (req,res)=>{
  try{
    const user=sessionUser(req);
    let booking=null;
    if(user?.email){
      booking=listCustomerRentalBookings(user.email).find(b=>b.bookingId===req.params.bookingId)||null;
    }
    // A guest link cannot impersonate a different renter in an authenticated
    // supplier/customer session; sign out before opening a guest booking.
    if(!booking && !user){
      booking=getCustomerBookingByAccessToken(req.params.bookingId,req.query.accessToken||'');
    }
    if(!booking) return res.status(403).json({error:'Booking access denied'});
    const status=String(booking.status||'').toLowerCase();
    if(!['declined','expired'].includes(status)) return res.json({alternatives:[],reason:'booking_not_declined'});

    const original=getFullRentalListing(booking.listingId)||{};
    const originalPrice=Math.max(0,Number(original.priceDay||0));
    const requestedQty=Math.max(1,Number(booking.quantity||1));
    const same=(a,b)=>String(a||'').trim().toLowerCase()===String(b||'').trim().toLowerCase();
    const scored=[];

    for(const listing of listPublicRentalListings()){
      if(!listing || String(listing.id)===String(booking.listingId)) continue;
      // V191 recovery flow always requires a fresh supplier confirmation.
      if(String(listing.bookingMode||'request')==='instant') continue;
      if(Number(listing.quantity||0)<requestedQty) continue;
      if(original.category && !same(listing.category,original.category)) continue;
      if(original.city){
        const zones=Array.isArray(listing.deliveryZones)?listing.deliveryZones:String(listing.deliveryZones||'').split(',').map(x=>x.trim()).filter(Boolean);
        const servesOriginalCity=same(listing.city,original.city)||zones.some(z=>same(z,original.city));
        if(!servesOriginalCity) continue;
      }
      let availability=null;
      try{
        availability=getAvailability({listingId:String(listing.id),startDate:booking.startDate,endDate:booking.endDate,requestedQuantity:requestedQty});
      }catch{}
      if(!availability?.available) continue;

      let score=0;
      if(original.category && same(listing.category,original.category)) score+=70;
      if(original.city && same(listing.city,original.city)) score+=40;
      else if(original.country && same(listing.country,original.country)) score+=18;
      const price=Math.max(0,Number(listing.priceDay||0));
      if(originalPrice>0 && price>0){
        const ratio=Math.min(originalPrice,price)/Math.max(originalPrice,price);
        score+=Math.round(ratio*22);
      }
      const responseHours=Math.max(1,Math.min(48,Number(listing.supplierResponseHours||4)));
      score+=Math.max(0,12-Math.min(12,responseHours));
      scored.push({
        score,
        id:String(listing.id),
        title:String(listing.title||'Rental item'),
        category:String(listing.category||''),
        city:String(listing.city||''),
        country:String(listing.country||''),
        priceDay:price,
        priceWeek:Math.max(0,Number(listing.priceWeek||0)),
        deposit:Math.max(0,Number(listing.deposit||0)),
        quantity:Number(listing.quantity||0),
        remainingQuantity:Number(availability.remainingQuantity||0),
        supplierResponseHours:responseHours,
        pickupEnabled:listing.pickupEnabled!==false,
        deliveryEnabled:Boolean(listing.deliveryEnabled || listing.accommodationDelivery==='yes' || listing.accommodationDelivery===true),
        delivery:String(listing.delivery||''),
        accommodationDelivery:listing.accommodationDelivery||'no',
        hotelDeliveryFee:Math.max(0,Number(listing.hotelDeliveryFee||0)),
        minOrder:Math.max(0,Number(listing.minOrder||0)),
        deliveryLeadTime:String(listing.deliveryLeadTime||''),
        deliveryWindow:String(listing.deliveryWindow||''),
        coverPhoto:String(listing.coverPhoto||''),
        description:String(listing.description||'').slice(0,500),
        cancellationPolicy:String(listing.cancellationPolicy||'moderate'),
        bookingMode:'request'
      });
    }
    scored.sort((a,b)=>b.score-a.score || a.supplierResponseHours-b.supplierResponseHours || a.priceDay-b.priceDay);
    res.setHeader('Cache-Control','no-store, private');
    res.json({
      alternatives:scored.slice(0,6).map(({score,...x})=>x),
      context:{bookingId:booking.bookingId,startDate:booking.startDate,endDate:booking.endDate,quantity:requestedQty,city:original.city||booking.deliveryCity||'',country:original.country||'',category:original.category||'',autoDeclined:Boolean(booking.supplierAutoDeclinedAt)}
    });
  }catch(err){res.status(400).json({error:err.message});}
});

app.post('/api/customer/bookings/:bookingId/revoke-guest-link', requireRole('customer','supplier','admin'), (req,res)=>{
  const user=sessionUser(req);
  const booking=getRentalBookingById(req.params.bookingId);
  if(!booking) return res.status(404).json({error:'Booking not found'});
  const ownsBooking=user?.email && String(booking.customerEmail||'').toLowerCase()===String(user.email).toLowerCase();
  if(!ownsBooking && !canSupplierManageBooking(user,req.params.bookingId)) return res.status(403).json({error:'Forbidden'});
  revokeBookingGuestAccess(req.params.bookingId);
  res.setHeader('Cache-Control','no-store, private');
  res.json({ok:true});
});


const uploadsDir = frozenCatalog?.uploads||runtimeConfig.uploadsDir;
fs.mkdirSync(uploadsDir, { recursive: true });
if(publicListingIntake){
  app.use('/uploads',(req,res,next)=>{
    res.set('Cache-Control','private, no-store');
    if(!/^\/[a-zA-Z0-9_-]+\.(?:png|jpe?g|webp)$/.test(req.path))return res.sendStatus(404);
    const photo='/uploads'+req.path;
    const user=sessionUser(req);
    if(user?.role==='admin'||listingPhotoBelongsToUser(photo,user)||
       listPublicRentalListings().some(listing=>listing.photos?.includes(photo)))return next();
    return res.sendStatus(404);
  });
}
app.use('/uploads', express.static(uploadsDir,{
  dotfiles:'deny', fallthrough:false,
  setHeaders(res){
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Cache-Control',publicListingIntake?'private, no-store':'public, max-age=31536000, immutable');
    res.setHeader('Content-Security-Policy',"default-src 'none'; img-src 'self'; sandbox");
  }
}));

function matchesImageSignature(bytes,mime){
  if(!Buffer.isBuffer(bytes) || bytes.length<12) return false;
  if(mime==='image/jpeg') return bytes[0]===0xff && bytes[1]===0xd8 && bytes[2]===0xff;
  if(mime==='image/png') return bytes.subarray(0,8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]));
  if(mime==='image/webp') return bytes.subarray(0,4).toString('ascii')==='RIFF' && bytes.subarray(8,12).toString('ascii')==='WEBP';
  return false;
}

function sanitizeExt(mime='image/jpeg'){
  if(mime==='image/png') return 'png';
  if(mime==='image/webp') return 'webp';
  return 'jpg';
}

app.post('/api/uploads/image', simpleRateLimit({windowMs:60000,max:30,keyPrefix:'upload'}), requireRole('supplier','admin'), (req,res)=>{
  try{
    const { dataUrl, fileName='image' } = req.body || {};
    if(!dataUrl || !/^data:image\/(png|jpeg|webp);base64,/.test(dataUrl)){
      return res.status(400).json({ error:'Valid PNG/JPEG/WEBP image is required' });
    }

    const [meta,b64]=dataUrl.split(',');
    const mime=(meta.match(/^data:(image\/[^;]+);base64$/)||[])[1] || 'image/jpeg';
    const bytes=Buffer.from(b64,'base64');
    const maxBytes=8*1024*1024;
    if(bytes.length>maxBytes){
      return res.status(413).json({error:'Image is too large. Maximum size is 8 MB.'});
    }
    if(bytes.length<32 || !matchesImageSignature(bytes,mime)){
      return res.status(400).json({error:'Image content does not match the declared file type.'});
    }
    const ext=sanitizeExt(mime);
    const safeBase=String(fileName).replace(/[^a-zA-Z0-9_-]/g,'-').slice(0,40) || 'image';
    const name=`${Date.now()}-${Math.random().toString(36).slice(2,8)}-${safeBase}.${ext}`;
    const photoName=publicListingIntake?crypto.randomUUID()+'.'+ext:name;
    const filePath=path.join(uploadsDir,photoName);
    backupWrites.assertWritable();
    fs.writeFileSync(filePath,bytes);

    const photoUrl=`/uploads/${photoName}`;
    if(publicListingIntake){
      try{
        db.prepare('INSERT INTO public_intake_upload_owners (photo_url,user_id) VALUES (?,?)').run(photoUrl,String(req.appUser.userId));
      }catch(error){
        fs.unlinkSync(filePath);
        throw error;
      }
    }
    res.json({url:photoUrl});
  }catch(err){
    res.status(400).json({ error:err.message });
  }
});

// Serve only browser entry points and assets. The application directory also
// contains backend code, test fixtures and deployment files.
const publicRootFiles=new Set([
  '/', '/index.html', '/app.js', '/password-reset.js', '/password-controls.js', '/password-controls.css', '/service-worker.js', '/manifest.webmanifest',
  '/styles.css', '/light-premium-v161.css', '/brand-v193.css', '/icon-192.svg', '/icon-512.svg'
]);
const publicBrowserModules=new Set(
  [...fs.readFileSync(path.join(__dirname,'index.html'),'utf8')
    .matchAll(/<script\b[^>]*\bsrc="(\/?modules\/[a-z0-9-]+\.js)(?:\?[^"]*)?"/gi)]
    .map(([,url])=>'/'+url.replace(/^\//,''))
);
if(privateTestRequested()){
  const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8').replace('<body class="theme-aurora">','<body class="theme-aurora"><p role="status" style="padding:8px;margin:0;background:#fff0b3;color:#15354f;text-align:center">Privatus TEST · Mokėjimai bandomieji · Duomenys laikini</p>');
  app.get(['/','/index.html'],(req,res)=>{
    const action=req.privateTestIdentity?.email===privateTestSettings().owner
      ?'<form action="/__test-access/stripe-recipient" method="post" style="padding:8px;text-align:center"><button type="submit">Užbaigti Stripe TEST sąlygas</button></form>':'';
    res.type('html').send(html.replace('<main id="home">',action+'<main id="home">'));
  });
}
if(listingIntakeOnly){
  const intakeHtml=fs.readFileSync(path.join(__dirname,'index.html'),'utf8')
    .replace('</head>', '<style>body.listing-intake-only #myBookingsBtn,body.listing-intake-only #messagesBtn,body.listing-intake-only #moreNotificationsBtn,body.listing-intake-only #v102NotificationBtn,body.listing-intake-only #supplierPaymentsBtn,body.listing-intake-only #supplierPaymentsPanel,body.listing-intake-only #supplierFinanceOverview,body.listing-intake-only #v128SupplierCockpit,body.listing-intake-only #v143SupplierCommand,body.listing-intake-only .kpi-grid,body.listing-intake-only .v104-revenue-panel,body.listing-intake-only #cartbar,body.listing-intake-only #customerBookingsSection,body.listing-intake-only #messagesModal,body.listing-intake-only #supplierNotificationSection,body.listing-intake-only #supplierAvailabilitySection,body.listing-intake-only .v93-ops,body.listing-intake-only .dashboard-panel:has(#bookingTableBody),body.listing-intake-only .profile-section:has(#accIban),body.listing-intake-only .availability-btn,body.listing-intake-only [data-availability-id],body.listing-intake-only #supplierOrderModal,body.listing-intake-only #returnBookingModal,body.listing-intake-only #moreSavedSearchesBtn,body.listing-intake-only #installAppBtn,body.listing-intake-only #v102NotificationPanel,body.listing-intake-only .addBtn{display:none!important}#listing-intake-notice{margin:0;padding:12px;text-align:center;background:#eef4f0;color:#173b32}</style></head>')
    .replace('<body class="theme-aurora">','<body class="theme-aurora listing-intake-only">'+(publicListingIntake?'':'<p id="listing-intake-notice" role="status" lang="lt">'+'RentInOrbit ruošiasi startui. Jau dabar galite susikurti nuomotojo paskyrą ir pateikti daiktų skelbimus. Rezervacijos ir mokėjimai dar neaktyvūs.</p>'));
  app.get(['/','/index.html'],(req,res)=>{
    if(publicListingIntake)markPublicCatalogHtml(req,res,'/');
    res.set('Cache-Control','private, no-store').type('html').send(intakeHtml);
  });
}
if(catalogOnly){
  const catalogHtml=fs.readFileSync(path.join(__dirname,'index.html'),'utf8')
    .replace(/<link\b[^>]*https:\/\/fonts\.(?:googleapis|gstatic)\.com[^>]*>/g,'')
    .replace('<body class="theme-aurora">',`<body class="theme-aurora catalog-only"><p id="catalog-only-notice" role="status" lang="lt">${catalogNotice}</p>`);
  app.get(['/','/index.html'],(req,res)=>{
    res.set('Cache-Control','no-store').type('html').send(catalogHtml);
  });
}
const servePublicFile=express.static(__dirname);
app.use((req,res,next)=>{
  if(publicRootFiles.has(req.path) || publicBrowserModules.has(req.path) || /^\/assets\/brand\/[a-z0-9-]+\.(?:png|svg)$/i.test(req.path)){
    return servePublicFile(req,res,next);
  }
  next();
});


let supplierMaintenanceRunning=false;
async function runSupplierReliabilityMaintenance(){
  if(supplierMaintenanceRunning) return;
  supplierMaintenanceRunning=true;
  try{
    markStaleSupplierListings({days:Number(process.env.SUPPLIER_LISTING_FRESH_DAYS||30)});
    for(const supplier of listSuppliersNeedingFreshnessReminder({days:Number(process.env.SUPPLIER_FRESHNESS_REMINDER_DAYS||25)})){
      enqueueTransactionalEmail({recipient:supplier.email,templateKey:'supplier_freshness',subject:'Please confirm your RentInOrbit listings',dedupeKey:`supplier-freshness:${supplier.email}:${new Date().toISOString().slice(0,10)}`,payload:{dashboardUrl:`${PUBLIC_BASE_URL}/?view=supplier-listings`}});
      markSupplierFreshnessReminder(supplier.email);
    }
    const now=Date.now();
    for(const item of listSupplierResponseMaintenance(new Date())){
      const schedule=supplierResponseSchedule(item.createdAt,item.supplierResponseHours||4,item.supplierTimezone||'UTC');
      const reminder1=new Date(schedule.reminder1At).getTime(), reminder2=new Date(schedule.reminder2At).getTime(), due=new Date(item.supplierResponseDueAt||schedule.dueAt).getTime();
      if(now>=reminder1 && Number(item.supplierReminderStage||0)<1){
        enqueueTransactionalEmail({recipient:item.supplierEmail,templateKey:'supplier_response_reminder',subject:`RentInOrbit booking is waiting · ${item.title}`,dedupeKey:`supplier-response:${item.bookingId}:1`,payload:{bookingId:item.bookingId,listingTitle:item.title,dueAt:item.supplierResponseDueAt,dashboardUrl:`${PUBLIC_BASE_URL}/?view=supplier-bookings&booking=${encodeURIComponent(item.bookingId)}`}});
        setSupplierReminderStage(item.bookingId,1);
      }
      if(now>=reminder2 && Number(item.supplierReminderStage||0)<2){
        enqueueTransactionalEmail({recipient:item.supplierEmail,templateKey:'supplier_response_reminder',subject:`Urgent: respond to RentInOrbit booking · ${item.title}`,dedupeKey:`supplier-response:${item.bookingId}:2`,payload:{bookingId:item.bookingId,listingTitle:item.title,dueAt:item.supplierResponseDueAt,dashboardUrl:`${PUBLIC_BASE_URL}/?view=supplier-bookings&booking=${encodeURIComponent(item.bookingId)}`}});
        setSupplierReminderStage(item.bookingId,2);
      }
      if(Number.isFinite(due) && due>0 && now>=due){
        try{
          const cancelled=await cancelBookingWithPaymentHandling(item.bookingId,'Supplier did not respond before the deadline',{forceFullRefund:true});
          if(cancelled){
            const row=getRentalBookingById(item.bookingId); if(row?.status==='cancelled') setRentalBookingStatusAfterRefund(item.bookingId,'declined');
            markSupplierAutoDeclined(item.bookingId); recordSupplierMissedResponse(item.supplierEmail,{suspendAt:Number(process.env.SUPPLIER_MISSED_RESPONSE_SUSPEND_AT||3)});
            const final=getRentalBookingById(item.bookingId); try{queueBookingStatusEmail(final,'declined',{message:'The supplier did not respond in time. Any eligible payment is being returned.'});}catch{}
          }
        }catch(err){console.warn('Supplier auto-decline failed',item.bookingId,err.message);}
      }
    }
  }finally{supplierMaintenanceRunning=false;}
}
if(!catalogOnly&&!listingIntakeOnly){
  const maintain=()=>backupWrites.writer(()=>runSupplierReliabilityMaintenance()).catch(err=>console.warn('Supplier maintenance failed',err.message));
  setTimeout(maintain,1500).unref?.();
  setInterval(maintain,5*60*1000).unref?.();
}

const recoveryProbe=frozenCatalog?null:installIsolatedRecoveryProbe({app,env:process.env,deliver:item=>deliverTransactionalEmail(item,{isolatedRecovery:true}),
 limit:simpleRateLimit({windowMs:900000,max:10,keyPrefix:'isolated-recovery-consume'})});
if(process.env.RIO_LAUNCH_BACKUP_ONCE==='true'){
  try {
    if(frozenCatalog) throw Error('LAUNCH_FROZEN_CATALOG');
    const {startOnce}=await import('./ops/launch/start-once.mjs');
    const outcome=await startOnce({db,uploads:uploadsDir,coordinator:backupWrites,
      file:runtimeConfig.database.path,env:process.env,root:'/data'});
    console.info(JSON.stringify(outcome==='already-attempted'
      ? {type:'launch_backup_once',state:'already-attempted'}
      : {type:'launch_backup_once',...outcome}));
  } catch {
    console.warn(JSON.stringify({type:'launch_backup_once',state:'failed'}));
  }
}
const server=app.listen(port,runtimeConfig.host, () => {
  if(recoveryProbe)void recoveryProbe.send();
  for(const probe of productionRecoveryProbes)void probe.send();
  try{const review=stagingCapacityReview();if(review)console.log(JSON.stringify(review));}catch(e){console.warn(JSON.stringify({type:'staging_volume_capacity_review',readOnly:true,errorCode:e.code||'CAPACITY_UNAVAILABLE'}));}
  const database=checkDatabase();
  const config=productionConfigReport();
  console.log(JSON.stringify({type:'startup',service:'rentinorbit',version:APP_VERSION,environment:runtimeConfig.nodeEnv,host:runtimeConfig.host,port,database:{driver:databaseRuntime.driver,source:databaseRuntime.source,persistent:databaseRuntime.persistent,migrationVersion:database.migrationVersion},stripe:config.stripe,paymentProvider,email:config.email,ready:launchGate().ready}));
});
const encryptedBackupScheduler=startCoordinatedBackupScheduler({coordinator:frozenCatalog?createBackupWriteCoordinator():backupWrites,db:frozenCatalog?.source||db,uploads:frozenCatalog?runtimeConfig.uploadsDir:uploadsDir,finalOnly:Boolean(frozenCatalog),env:process.env});
let emailWorkerTimer=null;
let sctWorkerTimer=null;
let lateReturnTimer=null;
if(!frozenCatalog&&!catalogOnly&&!listingIntakeOnly){
  const checkLateReturns=()=>backupWrites.writer(()=>notifyLateRentalReturns({db,notify:createRentalNotification}))
    .catch(error=>console.warn(JSON.stringify({type:'late_return_check_failed',error:safeOperationalError(error)})));
  lateReturnTimer=setInterval(checkLateReturns,60000);
  lateReturnTimer.unref?.();
}

if(sctRuntime&&!catalogOnly&&!listingIntakeOnly){
  const sweep=()=>backupWrites.writer(()=>sctRuntime.sweep()).then(result=>console.log(JSON.stringify({type:commercialRuntime?'sct_commercial_sweep':'sct_test_sweep',...result})))
    .catch(error=>console.warn(JSON.stringify({type:'sct_test_sweep_failed',error:safeOperationalError(error)})));
  sctWorkerTimer=setInterval(sweep,30000);sctWorkerTimer.unref?.();
  setTimeout(sweep,1500).unref?.();
}
const productionIntakePreview=isProductionListingIntake(process.env)||publicWebhookCutover;
let authRetentionTimer=null;
if(!frozenCatalog&&!catalogOnly&&!privateTestRequested()&&process.env.NODE_ENV==='production'){
 const sweepAuth=()=>backupWrites.writer(()=>sweepExpiredAuth(db))
  .catch(error=>console.warn(JSON.stringify({type:'expired_auth_retention_failed',error:safeOperationalError(error)})));
 authRetentionTimer=setInterval(sweepAuth,60*60*1000);
 authRetentionTimer.unref?.();
}
let emailWorkerPromise=null;
function runEmailWorker(){
  if(productionIntakePreview)return Promise.resolve();
  if(emailWorkerPromise)return emailWorkerPromise;
  emailWorkerPromise=backupWrites.writer(()=>processTransactionalEmailOutbox()).finally(()=>{emailWorkerPromise=null});
  return emailWorkerPromise;
}
if(!frozenCatalog&&!productionIntakePreview&&(listingIntakeOnly||!catalogOnly)&&process.env.EMAIL_WORKER_ENABLED==='true'&&(!listingIntakeOnly||String(process.env.EMAIL_PROVIDER||'').toLowerCase()==='resend')){
  for(const review of listPendingListingReviews()){
    const listing=review.listing;
    if(review.listingId!=='80a63b77-e54d-4940-a624-c3712e27e79b'||!review.revision)continue;
    const evidence=db.prepare('SELECT MIN(accepted_at) AS submittedAt FROM supplier_listing_risk_evidence_v1 WHERE listing_id=? AND revision=?')
      .get(review.listingId,review.revision);
    const supplier=db.prepare('SELECT display_name, business_name FROM app_users WHERE email=? COLLATE NOCASE').get(review.ownerEmail);
    queueListingSubmission(listing,review.revision,supplier?.display_name||supplier?.business_name||review.ownerEmail,evidence?.submittedAt);
  }
  const recovered=recoverInterruptedTransactionalEmails();
  const interval=Math.max(5000,Math.min(300000,Number(process.env.EMAIL_WORKER_INTERVAL_MS)||15000));
  emailWorkerTimer=setInterval(()=>runEmailWorker().catch(err=>console.error(JSON.stringify({type:'email_worker_error',error:safeOperationalError(err)}))),interval);
  emailWorkerTimer.unref?.();
  setTimeout(()=>runEmailWorker().catch(err=>console.error(JSON.stringify({type:'email_worker_startup_error',error:safeOperationalError(err)}))),500).unref?.();
  console.log(JSON.stringify({type:'email_worker_started',provider:process.env.EMAIL_PROVIDER||'console',intervalMs:interval,recovered}));
}

let shuttingDown=false;
function gracefulShutdown(signal){
  if(shuttingDown)return;shuttingDown=true;
  console.log(JSON.stringify({type:'shutdown',signal,timestamp:new Date().toISOString()}));
  encryptedBackupScheduler?.stop();
  clearInterval(bookingExpiryTimer);
  clearInterval(authRetentionTimer);
  if(sctWorkerTimer)clearInterval(sctWorkerTimer);
  if(lateReturnTimer)clearInterval(lateReturnTimer);
  if(emailWorkerTimer)clearInterval(emailWorkerTimer);
  if(!server.listening){try{closeDatabase()}catch{}process.exit(process.exitCode||1);return}
  server.close(async err=>{
    if(err){console.error(JSON.stringify({type:'http_shutdown_error',error:safeOperationalError(err)}));process.exitCode=1}
    if(emailWorkerPromise){
      await Promise.race([emailWorkerPromise.catch(()=>{}),new Promise(resolve=>setTimeout(resolve,5000))]);
    }
    try{closeDatabase()}catch(dbError){console.error(JSON.stringify({type:'database_shutdown_error',error:safeOperationalError(dbError)}));process.exitCode=1}
    process.exit(process.exitCode||0);
  });
  server.closeIdleConnections?.();
  setTimeout(()=>{console.error('Forced shutdown after timeout');server.closeAllConnections?.();try{closeDatabase()}catch{}process.exit(1)},10000).unref();
}
process.on('SIGTERM',()=>gracefulShutdown('SIGTERM'));
process.on('SIGINT',()=>gracefulShutdown('SIGINT'));
server.on('error',error=>{
  console.error(JSON.stringify({type:'server_error',code:String(error?.code||'UNKNOWN'),syscall:String(error?.syscall||'listen')}));
  process.exitCode=1;
  gracefulShutdown('serverError');
});
process.on('unhandledRejection',err=>console.error(JSON.stringify({type:'unhandled_rejection',error:safeOperationalError(err)})));
process.on('uncaughtException',err=>{console.error(JSON.stringify({type:'uncaught_exception',error:safeOperationalError(err)}));gracefulShutdown('uncaughtException')});

/* STAGING_CANCEL_EMAIL_V1 */
