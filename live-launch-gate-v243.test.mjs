import assert from 'node:assert/strict';
import {assertProductionConfig,liveLaunchReadinessReport,productionConfigReport} from './config.js';

// No credential literals, provider calls, Railway volume access or real payments.
const fake=(prefix,mode,name)=>[prefix,mode,name].join('_');
const base={
 NODE_ENV:'production',RAILWAY_ENVIRONMENT_ID:'test-environment',
 APP_URL:'https://rentinorbit.example',PUBLIC_BASE_URL:'https://rentinorbit.example',
 SESSION_SECRET:'R4nD0m!aB3cD4eF5gH6iJ7kL8mN9pQ2rS',
 TRUST_PROXY_HOPS:'1',RENTINORBIT_DB_PATH:'/data/rentinorbit.sqlite',
 UPLOADS_DIR:'/data/uploads',RAILWAY_VOLUME_MOUNT_PATH:'/data',
 STRIPE_MODE:'live',STRIPE_SECRET_KEY:fake('rk','live','syntheticRestrictedKey123'),
 STRIPE_PUBLISHABLE_KEY:fake('pk','live','syntheticPublicKey123'),
 STRIPE_WEBHOOK_SECRET:fake('whsec','syntheticWebhookKey123','test'),
 STRIPE_CONNECT_WEBHOOK_SECRET:fake('whsec','syntheticConnectWebhook123','test'),
 STRIPE_CONNECT_V2_PROVISIONING:'true',
 EMAIL_PROVIDER:'resend',EMAIL_FROM:'bookings@rentinorbit.example',
 RESEND_API_KEY:'re_syntheticApiKey123',EMAIL_WORKER_ENABLED:'true',
 EMAIL_WORKER_TOKEN:'V4lid-Worker-Token-2026-RentInOrbit-ghijkl!',
 SUPPORT_EMAIL:'support@rentinorbit.example',
 MAPS_PROVIDER:'stub',SMS_PROVIDER:'disabled',PUSH_PROVIDER:'disabled',
 LEGAL_OPERATOR_NAME:'Synthetic Operator for Tests',
 LEGAL_OPERATOR_LEGAL_FORM:'synthetic-business-form',
 LEGAL_IV_CERTIFICATE:'SYNTHETIC-CERTIFICATE',
 LEGAL_OPERATOR_ADDRESS:'Synthetic registered address, EU',
 LEGAL_SUPPORT_EMAIL:'support@example.invalid',
 LEGAL_COMPLAINTS_EMAIL:'complaints@example.invalid',
 LEGAL_PRIVACY_CONTACT:'privacy@example.invalid',
 LEGAL_TRADER_STATUS_DISCLOSURE_READY:'true',
 LEGAL_DSA_TRADER_VERIFICATION_READY:'true',
 LEGAL_PRIVACY_RETENTION_SCHEDULE_READY:'true',
 LEGAL_CONSUMER_ADR_INFO_READY:'true',
 LEGAL_TEXTS_REVIEWED:'true'
};
const liveV1={
 ...base, STRIPE_CONNECT_V2_PROVISIONING:'false',
 CONNECT_ACCOUNTS_V1_GENERAL_ENABLED:'true', CONNECT_ONBOARDING_ONLY_ENABLED:'false',
 CONNECT_ONBOARDING_SECRET_KEY:fake('rk','live','separateSyntheticConnectKey'),
 CONNECT_PLATFORM_ACCOUNT_ID:'acct_SyntheticPlatform',
 COMMERCIAL_STRIPE_PLATFORM_ACCOUNT_ID:'acct_SyntheticPlatform',
 RENTINORBIT_LISTING_INTAKE_ONLY:'false',RENTINORBIT_PUBLIC_LISTING_INTAKE:'false',
 RENTINORBIT_LIVE_WEBHOOK_PREFLIGHT:'false',RENTINORBIT_DEMO_PAYMENTS:'false',
 COMMERCIAL_SCT_RUNTIME_ENABLED:'true',COMMERCIAL_SCT_POLICY_VERSION:'sct-a-15-85-v1',
 SCT_STRIPE_FEE_PAYER:'platform',COMMERCIAL_SCT_STORAGE_ROOT:'/data/commercial-v1',
 RENTINORBIT_DB_PATH:'/data/commercial-v1/commercial.sqlite',UPLOADS_DIR:'/data/commercial-v1/uploads',
 COMMERCIAL_SCT_LIVE_DEPOSIT_APPROVED:'true',COMMISSION_ISSUANCE_ENABLED:'true',
 COMMISSION_ACCOUNTING_REVIEWED:'true'
};
const report=liveLaunchReadinessReport(liveV1);
assert.equal(report.ready,true);
assert.doesNotThrow(()=>assertProductionConfig(liveV1));
const closedProduction={
 ...base,RAILWAY_PROJECT_ID:'a9cc79be-565a-4b5b-a237-09d91977f68b',
 RAILWAY_ENVIRONMENT_ID:'5ce2b6d5-82c4-44bd-a59b-7b479b1a91c6',
 RAILWAY_SERVICE_ID:'dc5bb7ad-5e0c-4c52-81b1-4fe9700f7b77',
 RENTINORBIT_STAGING:'false',RENTINORBIT_LISTING_INTAKE_ONLY:'true',
 STRIPE_MODE:'',STRIPE_SECRET_KEY:'',STRIPE_PUBLISHABLE_KEY:'',
 STRIPE_WEBHOOK_SECRET:'',STRIPE_CONNECT_WEBHOOK_SECRET:'',STRIPE_CONNECT_V2_PROVISIONING:'false',
 ...Object.fromEntries(['PRIVATE_TEST_ENABLED','PRIVATE_TEST_REQUIRED','RENTINORBIT_SCT_TEST_RUNTIME',
  'COMMERCIAL_SCT_RUNTIME_ENABLED','CONNECT_ONBOARDING_ONLY_ENABLED','RENTINORBIT_DEMO_PAYMENTS',
  'COMMISSION_ISSUANCE_ENABLED','COMMISSION_NUMBERING_ACTIVATION_APPROVED','BACKUP_SCHEDULER_ENABLED',
  'COMMERCIAL_SCT_LIVE_DEPOSIT_APPROVED','CONNECT_ACCOUNTS_V1_GENERAL_ENABLED',
  'RENTINORBIT_LIVE_WEBHOOK_PREFLIGHT','LISTING_INTAKE_INITIALIZE_APPROVED',
  'LISTING_INTAKE_ADMIN_BOOTSTRAP_APPROVED'].map(name=>[name,'false']))
};
assert.doesNotThrow(()=>assertProductionConfig(closedProduction));
assert.equal(liveLaunchReadinessReport(closedProduction).ready,false);
for(const flag of ['COMMERCIAL_SCT_RUNTIME_ENABLED','CONNECT_ACCOUNTS_V1_GENERAL_ENABLED',
 'COMMISSION_ISSUANCE_ENABLED','LISTING_INTAKE_INITIALIZE_APPROVED','RENTINORBIT_PUBLIC_CONNECT_ENABLED']){
 assert.throws(()=>assertProductionConfig({...closedProduction,[flag]:'true'}),{code:'PRODUCTION_CONFIG_INVALID'});
}
assert.throws(()=>assertProductionConfig({...closedProduction,RESEND_API_KEY:''}),{code:'PRODUCTION_CONFIG_INVALID'});
assert.throws(()=>assertProductionConfig({...closedProduction,RAILWAY_ENVIRONMENT_ID:'wrong'}),{code:'PRODUCTION_CONFIG_INVALID'});
assert.ok(report.externalVerificationRequired.includes('platform_charges_enabled'));
const testMode={...base,STRIPE_MODE:'test',STRIPE_SECRET_KEY:fake('rk','test','syntheticRestrictedKey123'),
 STRIPE_PUBLISHABLE_KEY:fake('pk','test','syntheticPublicKey123')};
assert.equal(productionConfigReport(testMode).ready,true,
 'Legacy deployment gate intentionally supports test-mode configuration');
assert.equal(liveLaunchReadinessReport(testMode).ready,false,
 'A production deployment with test keys must never be marked LIVE launch-ready');
assert.doesNotThrow(()=>assertProductionConfig({...testMode,RENTINORBIT_STAGING:'true',LEGAL_TEXTS_REVIEWED:''}));
assert.throws(()=>assertProductionConfig(base),{code:'PRODUCTION_CONFIG_INVALID'});
assert.throws(()=>assertProductionConfig({...liveV1,LEGAL_TEXTS_REVIEWED:''}),
 {code:'LIVE_LAUNCH_CONFIG_INVALID'},'LIVE startup must enforce the existing launch prerequisites');
for(const [change,expected] of [
 [{RENTINORBIT_STAGING:'true'},'production_configuration'],
 [{STRIPE_SECRET_KEY:fake('rk','test','syntheticRestrictedKey123')},'stripe_live_secret'],
 [{STRIPE_PUBLISHABLE_KEY:fake('pk','test','syntheticPublicKey123')},'stripe_live_publishable'],
 [{STRIPE_WEBHOOK_SECRET:''},'stripe_webhook_signing'],
 [{STRIPE_CONNECT_WEBHOOK_SECRET:''},'stripe_connect_webhook_signing'],
 [{CONNECT_ACCOUNTS_V1_GENERAL_ENABLED:'false',STRIPE_CONNECT_V2_PROVISIONING:'true'},'stripe_connect_v1'],
 [{CONNECT_PLATFORM_ACCOUNT_ID:'acct_Different'},'stripe_connect_v1'],
 [{CONNECT_ONBOARDING_SECRET_KEY:liveV1.STRIPE_SECRET_KEY},'stripe_connect_v1'],
 [{STRIPE_CONNECT_WEBHOOK_SECRET:liveV1.STRIPE_WEBHOOK_SECRET},'stripe_connect_v1'],
 [{COMMERCIAL_SCT_RUNTIME_ENABLED:'false'},'deferred_supplier_transfer'],
 [{COMMERCIAL_SCT_LIVE_DEPOSIT_APPROVED:'false'},'deferred_supplier_transfer'],
 [{RENTINORBIT_LIVE_WEBHOOK_PREFLIGHT:'true'},'deferred_supplier_transfer'],
 [{COMMISSION_ACCOUNTING_REVIEWED:'false'},'commission_issuance']
]){
 assert.ok(liveLaunchReadinessReport({...liveV1,...change}).blocking.includes(expected),
   'LIVE gate must block '+expected);
}
const safeReport=JSON.stringify(report);
assert.ok(!safeReport.includes('syntheticRestrictedKey123'),'Never expose secret values');
assert.ok(!safeReport.includes('syntheticWebhookKey123'),'Never expose webhook secrets');
console.log('PASS LIVE launch readiness gate: test keys rejected, live mode required, external checks remain explicit');
