import {inspectListingIntakeStorage} from '../modules/listing-intake-storage.js';
import {listingIntakeAccess} from '../modules/listing-intake-access.js';
import {preparePrivateTestEnvironment} from '../modules/private-test-mode.js';
import {assertProductionConfig,assertProductionStorage,productionConfigReport} from '../config.js';

try{
  if(process.env.RENTINORBIT_LISTING_INTAKE_ONLY==='true'){
    listingIntakeAccess(process.env);
    inspectListingIntakeStorage(process.env);
    // Do not open the database until full intake integration has passed its release gate.
    throw Object.assign(new Error('LISTING_INTAKE_INTEGRATION_PENDING'),{code:'LISTING_INTAKE_INTEGRATION_PENDING'});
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
