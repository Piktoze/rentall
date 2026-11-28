import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectListingIntakeStorage,initializeListingIntakeStorage} from './modules/listing-intake-storage.js';
const env={RENTINORBIT_LISTING_INTAKE_ONLY:'true',RENTINORBIT_STAGING:'true',RAILWAY_PROJECT_ID:'a9cc79be-565a-4b5b-a237-09d91977f68b',RAILWAY_ENVIRONMENT_ID:'ca5aa000-83a9-40b9-b9b6-74b3602f3dde',RAILWAY_SERVICE_ID:'dc5bb7ad-5e0c-4c52-81b1-4fe9700f7b77',PRIVATE_TEST_ENABLED:'false',PRIVATE_TEST_REQUIRED:'false',RENTINORBIT_SCT_TEST_RUNTIME:'false',COMMERCIAL_SCT_RUNTIME_ENABLED:'false',CONNECT_ONBOARDING_ONLY_ENABLED:'false',RENTINORBIT_DEMO_PAYMENTS:'false',COMMISSION_ISSUANCE_ENABLED:'false',COMMISSION_NUMBERING_ACTIVATION_APPROVED:'false',BACKUP_SCHEDULER_ENABLED:'false',STRIPE_MODE:'test',COMMERCIAL_SCT_STORAGE_ROOT:'/data/commercial-v1',DB_PATH:'/data/commercial-v1/commercial.sqlite',UPLOADS_DIR:'/data/commercial-v1/uploads',RAILWAY_VOLUME_MOUNT_PATH:'/data'};
test('listing storage initialization refuses absent approval before filesystem access',()=>{
 assert.throws(()=>initializeListingIntakeStorage(env),{code:'LISTING_INTAKE_INIT_NOT_APPROVED'});
});
test('listing storage rejects wrong environment and financial or TEST activation before filesystem access',()=>{
 for(const key of ['PRIVATE_TEST_ENABLED','PRIVATE_TEST_REQUIRED','RENTINORBIT_SCT_TEST_RUNTIME','COMMERCIAL_SCT_RUNTIME_ENABLED','CONNECT_ONBOARDING_ONLY_ENABLED','RENTINORBIT_DEMO_PAYMENTS','COMMISSION_ISSUANCE_ENABLED','COMMISSION_NUMBERING_ACTIVATION_APPROVED','BACKUP_SCHEDULER_ENABLED']){
  assert.throws(()=>inspectListingIntakeStorage({...env,[key]:'true'}),{code:'LISTING_INTAKE_MODE_INVALID'});
 }
 for(const override of [{STRIPE_MODE:'live'},{RAILWAY_ENVIRONMENT_ID:'production'},{RAILWAY_PROJECT_ID:'other'},{RAILWAY_SERVICE_ID:'other'},{RENTINORBIT_STAGING:'false'}])assert.throws(()=>initializeListingIntakeStorage({...env,...override,LISTING_INTAKE_INITIALIZE_APPROVED:'true'}),{code:'LISTING_INTAKE_MODE_INVALID'});
});
test('listing storage rejects legacy paths and database overrides before filesystem access',()=>{
 for(const override of [{DB_PATH:'/data/rentinorbit.sqlite'},{UPLOADS_DIR:'/data/uploads'},{COMMERCIAL_SCT_STORAGE_ROOT:'/data'},{RENTINORBIT_DB_PATH:'/tmp/test.sqlite'},{DATABASE_URL:'file:/data/old.sqlite'},{RAILWAY_VOLUME_MOUNT_PATH:'/tmp'}])assert.throws(()=>initializeListingIntakeStorage({...env,...override,LISTING_INTAKE_INITIALIZE_APPROVED:'true'}),{code:'LISTING_INTAKE_STORAGE_CONFIG_INVALID'});
});
