import fs from 'node:fs';
import {execFileSync} from 'node:child_process';

// Railway provides runtime variables to builds. Keep LIVE Connect and public
// listing intake out of build-time child processes, including production-mode HTTP fixtures.
process.env.RENTINORBIT_LISTING_INTAKE_ONLY='false';
delete process.env.RENTINORBIT_PUBLIC_LISTING_INTAKE;
delete process.env.RENTINORBIT_COMMERCIAL_CUTOVER_FREEZE;
// Deployed operator TEST mode is not the mode of the disposable build fixtures.
delete process.env.RENTINORBIT_OPERATOR_SANDBOX;
for(const key of Object.keys(process.env)){
  if(key.startsWith('OPERATOR_SANDBOX_'))delete process.env[key];
}
delete process.env.RENTINORBIT_PUBLIC_CONNECT_PILOT;
delete process.env.RENTINORBIT_PUBLIC_CONNECT_ENABLED;
delete process.env.CONNECT_ONBOARDING_SECRET_KEY;
delete process.env.CONNECT_ACCOUNTS_V1_REVIEW_ENABLED;
delete process.env.CONNECT_ACCOUNTS_V1_REVIEW_CREATED_MS;
delete process.env.CONNECT_ACCOUNTS_V1_GENERAL_ENABLED;
delete process.env.CONNECT_ACCOUNTS_V1_LIVE_ENABLED;
delete process.env.CONNECT_ACCOUNTS_V1_LIVE_SUPPLIER_ID;
delete process.env.STRIPE_LIVE_CONNECT_CANDIDATE_KEY;
delete process.env.STRIPE_LIVE_PAYMENTS_CANDIDATE_KEY;
delete process.env.RENTINORBIT_LIVE_WEBHOOK_PREFLIGHT;
delete process.env.STRIPE_LIVE_PREFLIGHT_PLATFORM_SECRET;
delete process.env.STRIPE_LIVE_PREFLIGHT_CONNECT_SECRET;
delete process.env.LISTING_INTAKE_ADMIN_BOOTSTRAP_APPROVED;
delete process.env.LISTING_INTAKE_ADMIN_INITIAL_PASSWORD;
delete process.env.LISTING_INTAKE_ACCESS_SHA256;

if(process.env.RENTINORBIT_SCT_ONBOARDING_PROBE_RUN_ID)execFileSync(process.execPath,['ops/isolated-sct-onboarding-probe.mjs'],{stdio:'inherit',timeout:120000,env:{...process.env,NODE_OPTIONS:''}});
if(process.env.RENTINORBIT_ENCRYPTED_BACKUP_PROBE_RUN_ID||process.env.RENTINORBIT_R2_PROBE_RUN_ID)execFileSync(process.execPath,['ops/isolated-encrypted-backup-probe.mjs'],{stdio:'inherit',timeout:180000,env:{...process.env,NODE_OPTIONS:''}});

// This build suite exercises the rental workflow in disposable test databases.
// Catalog-only behavior has its own browser and HTTP CI suite.
const rentalTestEnv={...process.env,ENCRYPTED_BACKUP_SCHEDULER_ENABLED:'false',CONNECT_ONBOARDING_ONLY_ENABLED:'false',CONNECT_BANK_READBACK_ENABLED:'false',COMMERCIAL_SCT_RUNTIME_ENABLED:'false',PRIVATE_TEST_ENABLED:'false',PRIVATE_TEST_REQUIRED:'false',RENTINORBIT_SCT_TEST_RUNTIME:'false',RENTINORBIT_CATALOG_ONLY:'false',RENTINORBIT_ISOLATED_RECOVERY_PROBE:'false'};
if(process.env.RENTINORBIT_NOTIFICATION_TEST_RUN_ID){
  execFileSync(process.execPath,['ops/notification-delivery-evidence.mjs'],{stdio:'inherit',timeout:120000,env:{...process.env,NODE_OPTIONS:''}});
}
execFileSync(process.execPath,['--test','full-platform-policy.test.mjs','email-delivery-receipt.test.mjs','invoice-issuer-plan.test.mjs','operator-tax-profile.test.mjs','persistent-storage-rehearsal.test.mjs'],{stdio:'inherit',env:{...rentalTestEnv,NODE_ENV:'test',DB_PATH:':memory:',DATABASE_URL:'',RENTINORBIT_DB_PATH:'',RAILWAY_VOLUME_MOUNT_PATH:'',RAILWAY_ENVIRONMENT_ID:'',RAILWAY_PROJECT_ID:'',RAILWAY_SERVICE_ID:''}});
// Only an explicitly requested Railway staging build may run real TEST APIs.
// Ordinary release/CI tests below use provider doubles and disposable storage.
if(process.env.RENTINORBIT_WITHDRAWAL_PROBE_RUN_ID){
  execFileSync(process.execPath,['ops/withdrawal-delivery-probe.mjs'],{stdio:'inherit',timeout:180000,env:{...process.env,NODE_OPTIONS:''}});
}
if(process.env.RENTINORBIT_COMMERCIAL_SANDBOX_RUN_ID){
  execFileSync(process.execPath,['ops/isolated-commercial-sandbox.mjs'],{stdio:'inherit',timeout:240000,env:{...process.env,NODE_OPTIONS:''}});
}
if(process.env.RENTINORBIT_STRIPE_BROWSER_PROBE_ID){
  execFileSync(process.execPath,['ops/isolated-stripe-browser-privacy.mjs'],{stdio:'inherit',timeout:280000,env:{...process.env,NODE_OPTIONS:''}});
}
if(process.env.RENTINORBIT_SCT_CANCELLATION_PROBE_RUN_ID){
  execFileSync(process.execPath,['ops/isolated-sct-cancellation-probe.mjs'],{stdio:'inherit',timeout:180000,env:{...process.env,NODE_OPTIONS:''}});
}
if(process.env.RENTINORBIT_SCT_REAL_TEST_RUN_ID){
  execFileSync(process.execPath,['ops/sct-real-test-evidence.mjs'],{stdio:'inherit',timeout:240000,env:{...process.env,NODE_OPTIONS:''}});
}

// Build-time suites must never inherit the deployed private database or access gate.
process.env.ENCRYPTED_BACKUP_SCHEDULER_ENABLED='false';process.env.CONNECT_ONBOARDING_ONLY_ENABLED='false';process.env.CONNECT_BANK_READBACK_ENABLED='false';process.env.COMMERCIAL_SCT_RUNTIME_ENABLED='false';process.env.PRIVATE_TEST_ENABLED='false';process.env.PRIVATE_TEST_REQUIRED='false';process.env.RENTINORBIT_SCT_TEST_RUNTIME='false';

// Verify invoice drafts, Lithuanian PDF fonts and supplier billing profiles before other suites.
const invoiceTestEnv={...rentalTestEnv,NODE_ENV:'test',DB_PATH:':memory:',RENTINORBIT_DB_PATH:'',
 DATABASE_URL:'',RAILWAY_ENVIRONMENT_ID:'',RAILWAY_PROJECT_ID:'',RAILWAY_SERVICE_ID:'',
 RAILWAY_VOLUME_MOUNT_PATH:'',PERSISTENT_DATA_DIR:'',UPLOADS_DIR:''};
// Newly introduced LIVE v1 paths are tested with synthetic Stripe doubles only.
execFileSync(process.execPath,['--test','connect-v1-review-routes.test.mjs','sct-express-v1-live-onboarding.test.mjs','sct-express-v1-readiness.test.mjs','commercial-sct-live-express-v1.test.mjs','sct-live-v1-connect-webhooks.test.mjs','sct-live-v1-connect-webhooks-http.test.mjs'],{stdio:'inherit',env:{...invoiceTestEnv,STRIPE_SECRET_KEY:'',STRIPE_WEBHOOK_SECRET:'',STRIPE_CONNECT_WEBHOOK_SECRET:''}});
execFileSync(process.execPath,['--test','general-live-v1-http.test.mjs','general-live-v1-onboarding.test.mjs','commercial-sct-live-express-v1-general.test.mjs','live-v1-payout-ui.test.mjs','live-v1-payout-polish.test.mjs','live-v1-lender-type-routes.test.mjs','commercial-live-trader-gate.test.mjs'],{stdio:'inherit',env:{...invoiceTestEnv,STRIPE_SECRET_KEY:'',STRIPE_WEBHOOK_SECRET:'',STRIPE_CONNECT_WEBHOOK_SECRET:''}});
execFileSync(process.execPath,['v203-stabilization.test.js'],{stdio:'inherit',env:invoiceTestEnv});
// New financial commands and password recovery run only against disposable databases.
execFileSync(process.execPath,['--test','onboarding-pilot-access.test.mjs','backup-write-coordination.test.mjs','test-commission-samples-http.test.mjs','connect-prelaunch.test.mjs','encrypted-backup-bundle.test.mjs','sct-supplier-onboarding-http.test.mjs','commercial-sct-runtime.test.mjs','commercial-sct-restart.test.mjs','private-test-recipient-onboarding.test.mjs','private-test-access.test.mjs','password-recovery.test.mjs','sct-test-runtime.test.mjs','isolated-recovery-probe.test.mjs','listing-intake-guard.test.mjs','listing-intake-storage.test.mjs','listing-intake-access.test.mjs','listing-intake-admin.test.mjs'],{stdio:'inherit',env:invoiceTestEnv});
execFileSync(process.execPath,['--test','operator-sandbox-webhook-route.test.mjs'],{stdio:'inherit',env:invoiceTestEnv});
execFileSync(process.execPath,['private-test-http.test.mjs'],{stdio:'inherit',env:invoiceTestEnv});
execFileSync(process.execPath,['password-recovery-http.test.mjs'],{stdio:'inherit',env:invoiceTestEnv});

// Guard all source-marked Lithuanian UI labels and booking completion accessibility.
execFileSync(process.execPath,['localization-coverage-v203.test.mjs'],{stdio:'inherit'});
execFileSync(process.execPath,['supplier-i18n-v203.test.mjs'],{stdio:'inherit'});

 // Verify backup and isolated restoration scripts have valid syntax before deploying.
for(const script of ['ops/backup-scheduler.js','ops/backup-and-verify.js','ops/test-backup-restore.js','ops/backup-s3.js']){
  execFileSync(process.execPath,['--check',script],{stdio:'inherit'});
}

// Browser suite syntax is checked at build time; execute with npm run test:e2e:privacy
// in an isolated test environment with Playwright Chromium installed.
execFileSync(process.execPath,['--check','e2e/privacy-requests-v261.spec.js'],{stdio:'inherit'});

// Source-only regression suites: safe during build, no Stripe or database mutations.
for(const suite of [
  'staging-indexing-audit-coverage-v268.test.mjs',
  'supplier-calendar-local-date-v269.test.mjs',
  'private-api-cache-v270.test.mjs',
  'rate-limit-bucket-cleanup-v271.test.mjs',
  'booking-concurrent-race-v272.test.mjs',
  'live-launch-gate-v243.test.mjs',
  'legal-launch-gate-v246.test.mjs',
  'booking-agreement-v247.test.mjs',
  'supplier-trader-ui-v248.test.mjs',
  'precontract-trader-disclosure-v250.test.mjs',
  'privacy-storage-v251.test.mjs',
  'cookie-storage-v252.test.mjs',
  'privacy-requests-v253.test.mjs',
  'privacy-requests-http-v255.test.mjs',
  'connect-fee-settlement-v244.test.mjs',
  'deposit-payment-timing-v245.test.mjs',
  'backup-evidence-order-v235.test.mjs',
  'backup-retention-order-v273.test.mjs',
  'backup-s3-pagination-v274.test.mjs',
  'backup-authoritative-restore-v275.test.mjs',
  'backup-s3-streaming-v279.test.mjs',
  'expiration.test.js',
  'payment-ops-security.test.js',
  'payment-race.test.js',
  'rental-preauth-v204.test.js',
  'transfer-signature-v206.test.js',
  'transfer-supplier-consent-v207.test.js',
  'return-notes-security-v265.test.mjs',
  'dispute-notification-safety-v266.test.mjs',
  'dispute-atomicity-v267.test.mjs',
  'rental-status-bypass-v208.test.js',
  'rental-identity-boundary-v209.test.js',
  'rental-http-e2e-v210.test.js',
  'minimal-supplier-offer-v211.test.js',
  'ux-focus-v212.test.js',
  'supplier-calendar-isolation-v213.test.js',
  'supplier-ux-navigation-v214.test.js',
  'localization-and-photos-v215.test.js',
  'localization-complete-v216.test.js',
  'listing-photo-submit-v217.test.js',
  'supplier-hub-removal-v218.test.js',
  'webhook-ordering.test.js',
  'webhook-signed-http-v231.test.js',
  'customer-pay-resume-v232.test.js',
  'stripe-booking-binding-v234.test.js',
  'stripe-pricing-resume-v236.test.mjs',
  'stripe-delayed-webhook-cancel-v237.test.mjs',
  'stripe-cancellation-proof-v276.test.mjs',
  'stripe-cancellation-consistency-v277.test.mjs',
  'stripe-refund-coverage-v278.test.mjs',
  'stripe-refund-provider-coverage-v281.test.mjs',
  'booking-cancellation-singleflight-v282.test.mjs',
  'stripe-deposit-capture-proof-v283.test.mjs',
  'demo-payout-state-v284.test.mjs',
  'atomic-booking-validation-v285.test.mjs',
  'inventory-reduction-v286.test.mjs',
  'post-refund-status-gate-v287.test.mjs',
  'message-idempotency-v288.test.mjs',
  'stripe-terminal-payment-ui-v238.test.mjs',
  'supplier-order-actions-layout-v239.test.mjs',
  'agreement-localization-state-v240.test.mjs',
  'optional-city-delivery-v241.test.mjs',
  'lithuania-handover-v242.test.mjs',
  'refund-accounting-v107.test.js',
  'booking-idempotency.test.js'
]){
  console.log(`RUN release suite: ${suite}`);
  execFileSync(process.execPath,[suite],{stdio:'inherit',env:rentalTestEnv});
}

const server=fs.readFileSync('./server.js','utf8');
const app=fs.readFileSync('./app.js','utf8');
const hub=fs.readFileSync('./modules/customer-booking-hub.js','utf8');
const pkg=JSON.parse(fs.readFileSync('./package.json','utf8'));
// Static payment safety checks supplement, but do not replace, Stripe TEST E2E.
const paymentRoute=server.split("app.post('/api/payments/create-intent'")[1]?.split("app.post(")[0]||'';
const paymentSafetyChecks=[
  ['payment access bound to customer or guest token',paymentRoute.includes('verifyBookingPaymentToken(bookingId,paymentToken)')&&paymentRoute.includes('if(!accountOwner&&!guestOwner)')],
  ['supplier approval required for request bookings',paymentRoute.includes("booking.status!=='confirmed'")&&paymentRoute.includes("code:'SUPPLIER_CONFIRMATION_REQUIRED'")],
  ['paid/refunded booking cannot restart checkout',paymentRoute.includes("code:'BOOKING_PAYMENT_FINAL'")&&paymentRoute.includes("'partially_refunded'")],
  ['Stripe payment intent uses booking idempotency key',paymentRoute.includes('idempotencyKey:`booking:${booking.bookingId}:rental-payment`')],
  ['reused Stripe payment intent verifies the original application fee',paymentRoute.includes('Number(intent.application_fee_amount)!==platformFee')],
  ['pricing snapshot is not persisted before checking an existing Stripe intent',(()=>{const feeCheck=paymentRoute.indexOf('Number(intent.application_fee_amount)!==platformFee');const conditional=paymentRoute.indexOf('if(booking.stripePaymentIntentId){');const stripeSave=paymentRoute.indexOf('saveBookingPricingSnapshot(db,{bookingId:booking.bookingId,pricing})',conditional);const demoStart=paymentRoute.indexOf('if(demoPaymentsEnabled){');const prematureSave=paymentRoute.slice(0,demoStart).includes('saveBookingPricingSnapshot(');return !prematureSave&&conditional>=0&&feeCheck>conditional&&stripeSave>feeCheck})()],
  ['cancellation refund uses booking idempotency key',server.includes('idempotencyKey:`booking:${booking.bookingId}:cancellation-refund:${cents}`')]
];
const checks=[
  ['version',pkg.version.startsWith('1.0.0-rc.')],
  ['webhook verification',server.includes('webhookStripe.webhooks.constructEvent')&&server.includes('verifiedConnectSource')&&server.includes('eventMode !== webhookMode')],
  ['supplier direct-charge gate',server.includes('requireSupplierDirectChargeCapability')],
  ['guest token protection',server.includes('verifyBookingPaymentToken')],
  ['invited supplier activation requires explicit terms consent',(()=>{const route=server.split("app.post('/api/supplier/activation'")[1]?.split("app.get('/api/supplier/listings/confirm-current'")[0]||'';const html=fs.readFileSync('./index.html','utf8');return route.includes('req.body?.termsAccepted!==true')&&route.includes("code:'TERMS_ACCEPTANCE_REQUIRED'")&&html.includes('id="supplierActivationTerms" required')&&app.includes("termsAccepted:document.getElementById('supplierActivationTerms')?.checked===true")})()],
  ['readiness',server.includes("app.get('/api/readiness'")],
  ['health probe',server.includes("app.get('/healthz'")],
  ['payment processing warning',(app+hub).includes('Do not pay again while Stripe is processing')],
  ['browser RC spec',fs.existsSync('./e2e/release-candidate.spec.js')],
  ['full 1.0 RC browser suite exists',fs.existsSync('./e2e/rentinorbit-1.0-rc.spec.js')],
  ['supplier payments use authoritative Stripe server status',app.includes("refreshLiveStripeStatus();")&&!app.includes('const connected=!!s.stripeConnected')&&!app.includes('accounts[idx].stripeConnected=true')],
  ['legacy Connect migration is clearly shown and cannot trigger new onboarding',app.includes("state==='migration_required'")&&app.includes('connectButton.disabled=legacyMigration')&&app.includes("reviewRequired||state==='retry_after_permission'?stripeOnboardingText()[4]")],
  ['Stripe status request not gated by legacy browser account',(()=>{const fn=app.split('async function refreshLiveStripeStatus(){')[1]?.split('\nlet stripeConnectInstance=')[0]||'';return fn.includes("apiJson('/api/stripe/connect/status')")&&!fn.includes('if(!supplierId) return')&&fn.includes('supplierPayoutVerified=false')})()],
  ['Stripe capability sync uses server-side Stripe retrieval, not caller supplied account data',(() => {const route=server.split("app.post('/api/admin/stripe/connect/v2-capability-sync'")[1]?.split("app.post(")[0]||'';return route.includes('await retrieveDirectMerchantAccountV2(stripe,existing.stripeAccountId)')&&route.includes("process.env.RENTINORBIT_STAGING!=='true'")&&!route.includes('const {userId,account}=req.body')} )()],
  ['supplier workspace module exists',fs.existsSync('./modules/supplier-workspace.js')],
  ['integration readiness module exists',fs.existsSync('./modules/integration-readiness.js')],
  ['validated startup exists',fs.existsSync('./ops/start.js')],
  ['Railway infrastructure exists',fs.existsSync('./.railway/railway.ts')],
  ['persistent upload storage',server.includes('runtimeConfig.uploadsDir')],
  ['public production smoke exists',fs.existsSync('./release/smoke-production.mjs')],
  ...paymentSafetyChecks
];
for(const [name,passed] of checks)console.log(`${passed?'PASS':'FAIL'} ${name}`);
if(checks.some(([,passed])=>!passed))process.exit(1);
console.log(`PASS release gate ${checks.length}/${checks.length}`);
