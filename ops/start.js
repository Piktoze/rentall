import {inspectListingIntakeStorage,initializeListingIntakeStorage} from '../modules/listing-intake-storage.js';
import {preparePrivateTestEnvironment} from '../modules/private-test-mode.js';
import {assertProductionConfig,assertProductionStorage,productionConfigReport} from '../config.js';

try{
  // One-time provisioning only. Never switches the running service to the new store.
  if(process.env.LISTING_INTAKE_INITIALIZE_APPROVED==='true'){
    try{
      const e=process.env;
      if(e.RENTINORBIT_STAGING!=='true'||e.RAILWAY_PROJECT_ID!=='a9cc79be-565a-4b5b-a237-09d91977f68b'||e.RAILWAY_ENVIRONMENT_ID!=='ca5aa000-83a9-40b9-b9b6-74b3602f3dde'||e.RAILWAY_SERVICE_ID!=='dc5bb7ad-5e0c-4c52-81b1-4fe9700f7b77'||e.RAILWAY_VOLUME_MOUNT_PATH!=='/data')throw Object.assign(new Error('LISTING_INTAKE_PREPARE_WRONG_TARGET'),{code:'LISTING_INTAKE_PREPARE_WRONG_TARGET'});
      const fs=await import('node:fs');
      if(!fs.readFileSync('/proc/self/mountinfo','utf8').split('\n').some(line=>line.split(' ')[4]==='/data'))throw Object.assign(new Error('LISTING_INTAKE_VOLUME_NOT_MOUNTED'),{code:'LISTING_INTAKE_VOLUME_NOT_MOUNTED'});
      // Scoped validation inputs describe the new store, not the running environment.
      // Never assign these values to process.env.
      const root='/data/commercial-v1';
      const target={RAILWAY_PROJECT_ID:e.RAILWAY_PROJECT_ID,RAILWAY_ENVIRONMENT_ID:e.RAILWAY_ENVIRONMENT_ID,RAILWAY_SERVICE_ID:e.RAILWAY_SERVICE_ID,RAILWAY_VOLUME_MOUNT_PATH:e.RAILWAY_VOLUME_MOUNT_PATH,RENTINORBIT_STAGING:e.RENTINORBIT_STAGING,RENTINORBIT_LISTING_INTAKE_ONLY:'true',LISTING_INTAKE_INITIALIZE_APPROVED:'true',PRIVATE_TEST_ENABLED:'false',PRIVATE_TEST_REQUIRED:'false',RENTINORBIT_SCT_TEST_RUNTIME:'false',COMMERCIAL_SCT_RUNTIME_ENABLED:'false',CONNECT_ONBOARDING_ONLY_ENABLED:'false',RENTINORBIT_DEMO_PAYMENTS:'false',COMMISSION_ISSUANCE_ENABLED:'false',COMMISSION_NUMBERING_ACTIVATION_APPROVED:'false',BACKUP_SCHEDULER_ENABLED:'false',STRIPE_MODE:'test',COMMERCIAL_SCT_STORAGE_ROOT:root,DB_PATH:root+'/commercial.sqlite',UPLOADS_DIR:root+'/uploads'};
      const existed=fs.existsSync(root);
      if(existed)inspectListingIntakeStorage(target);
      else initializeListingIntakeStorage(target);
      console.log(JSON.stringify({type:'listing_intake_storage_prepared',ok:true,created:!existed}));
    }catch(error){
      // A failed preparation never starts the intake runtime or changes the active database.
      console.error(JSON.stringify({type:'listing_intake_storage_prepared',ok:false,code:String(error?.code||'LISTING_INTAKE_PREPARE_FAILED')}));
    }
  }
  preparePrivateTestEnvironment();
  const config=assertProductionConfig();
  const storage=assertProductionStorage();
  console.log(JSON.stringify({
    type:'startup_preflight',
    environment:config.production?'production':'development',
    deployment:config.deployment,
    railway:config.railway,
    configurationReady:config.ready,
    storageReady:storage.ready,
    database:config.database,
    uploads:config.uploads,
    stripe:config.stripe,
    email:config.email,
    maps:config.maps,
    notifications:config.notifications
  }));
  if(process.env.ENCRYPTED_BACKUP_SCHEDULER_ENABLED==='true'&&process.env.BACKUP_SCHEDULER_ENABLED==='true')throw Error('BACKUP_SCHEDULERS_MUST_NOT_OVERLAP');
  if(process.env.RENTINORBIT_CONNECT_REVIEW){
    try{
      const {inspectOnboarding}=await import('./inspect-connect-onboarding.mjs');
      console.log(JSON.stringify({type:'connect_onboarding_review',...await inspectOnboarding()}));
    }catch(error){
      const reason=/^CONNECT_REVIEW_[A-Z_0-9]+$/.test(error?.message||'')?error.message:'CONNECT_REVIEW_INTERNAL';
      console.warn(JSON.stringify({type:'connect_onboarding_review',state:'diagnostic_blocked',reason}));
    }
  }
  await import('../server.js');
  if(String(process.env.BACKUP_SCHEDULER_ENABLED||'').toLowerCase()==='true'){
    const {startBackupScheduler}=await import('./backup-scheduler.js');
    startBackupScheduler();
  }
}catch(error){
  const report=productionConfigReport();
  console.error(JSON.stringify({
    type:'startup_blocked',
    code:String(error?.code||'STARTUP_FAILED'),
    blocking:Array.isArray(error?.blocking)?error.blocking:[],
    environment:report.production?'production':'development',
    deployment:report.deployment
  }));
  process.exit(1);
}
