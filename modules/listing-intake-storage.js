// Read-only preflight. Never creates, migrates or overwrites existing storage.
import fs from 'node:fs';
import path from 'node:path';
const fail=code=>{throw Object.assign(new Error(code),{code});};
const projectId='a9cc79be-565a-4b5b-a237-09d91977f68b';
const serviceId='dc5bb7ad-5e0c-4c52-81b1-4fe9700f7b77';
const stagingId='ca5aa000-83a9-40b9-b9b6-74b3602f3dde';
const productionId='5ce2b6d5-82c4-44bd-a59b-7b479b1a91c6';

export const CLOSED_PRODUCTION_ORIGIN='https://rentall-production.up.railway.app';

export function isProductionListingIntake(env){
 const webhookScope=env.RENTINORBIT_LIVE_WEBHOOK_PREFLIGHT==='false'||
  (env.RENTINORBIT_LIVE_WEBHOOK_PREFLIGHT==='true'&&env.RENTINORBIT_PUBLIC_LISTING_INTAKE==='true'&&
   env.RENTINORBIT_CATALOG_ONLY==='false'&&env.APP_URL==='https://rentinorbit.com'&&
   env.PUBLIC_BASE_URL===env.APP_URL&&env.EMAIL_WORKER_ENABLED==='false');
 return webhookScope&&env.RAILWAY_PROJECT_ID===projectId&&env.RAILWAY_SERVICE_ID===serviceId&&
  env.RAILWAY_ENVIRONMENT_ID===productionId&&env.RENTINORBIT_STAGING==='false'&&
  env.RENTINORBIT_LISTING_INTAKE_ONLY==='true'&&
  ['PRIVATE_TEST_ENABLED','PRIVATE_TEST_REQUIRED','RENTINORBIT_SCT_TEST_RUNTIME',
   'COMMERCIAL_SCT_RUNTIME_ENABLED','CONNECT_ONBOARDING_ONLY_ENABLED','RENTINORBIT_DEMO_PAYMENTS',
   'COMMISSION_ISSUANCE_ENABLED','COMMISSION_NUMBERING_ACTIVATION_APPROVED','BACKUP_SCHEDULER_ENABLED',
   'COMMERCIAL_SCT_LIVE_DEPOSIT_APPROVED','CONNECT_ACCOUNTS_V1_GENERAL_ENABLED',
   'LISTING_INTAKE_INITIALIZE_APPROVED',
   'LISTING_INTAKE_ADMIN_BOOTSTRAP_APPROVED'].every(name=>env[name]==='false')&&
  ['RENTINORBIT_COMMERCIAL_SANDBOX','RENTINORBIT_PUBLIC_CONNECT_ENABLED',
   'CONNECT_ACCOUNTS_V1_LIVE_ENABLED','CONNECT_ACCOUNTS_V1_REVIEW_ENABLED'].every(name=>env[name]!=='true')&&
  [env.STRIPE_MODE,env.STRIPE_SECRET_KEY,env.STRIPE_PUBLISHABLE_KEY].every(value=>!String(value||'').trim());
}

// Canonical exact production host binding for the single private reviewer pilot.
export function isProductionPrivatePilotHost(env){
 return env.NODE_ENV==='production'&&env.RAILWAY_PROJECT_ID===projectId&&
  env.RAILWAY_SERVICE_ID===serviceId&&env.RAILWAY_ENVIRONMENT_ID===productionId&&
  env.RENTINORBIT_STAGING==='false'&&env.APP_URL==='https://rentinorbit.com'&&
  env.PUBLIC_BASE_URL===env.APP_URL&&env.RENTINORBIT_LISTING_INTAKE_ONLY==='false'&&
  env.COMMERCIAL_SCT_RUNTIME_ENABLED==='true'&&env.STRIPE_MODE==='live'&&
  ['PRIVATE_TEST_ENABLED','PRIVATE_TEST_REQUIRED','RENTINORBIT_SCT_TEST_RUNTIME','RENTINORBIT_COMMERCIAL_SANDBOX',
   'CONNECT_ONBOARDING_ONLY_ENABLED','CONNECT_ACCOUNTS_V1_GENERAL_ENABLED'].every(k=>env[k]!=='true');
}

function listingIntakePaths(env){
 const stagingIntake=env.RENTINORBIT_LISTING_INTAKE_ONLY==='true'&&env.RENTINORBIT_STAGING==='true'&&
 env.RAILWAY_PROJECT_ID===projectId&&env.RAILWAY_ENVIRONMENT_ID===stagingId&&env.RAILWAY_SERVICE_ID===serviceId&&
 env.PRIVATE_TEST_ENABLED==='false'&&env.PRIVATE_TEST_REQUIRED==='false'&&
 env.RENTINORBIT_SCT_TEST_RUNTIME==='false'&&env.COMMERCIAL_SCT_RUNTIME_ENABLED==='false'&&
 env.CONNECT_ONBOARDING_ONLY_ENABLED==='false'&&env.RENTINORBIT_DEMO_PAYMENTS==='false'&&
 env.COMMISSION_ISSUANCE_ENABLED==='false'&&env.COMMISSION_NUMBERING_ACTIVATION_APPROVED==='false'&&
 env.BACKUP_SCHEDULER_ENABLED==='false'&&env.STRIPE_MODE==='test';
 if(!stagingIntake&&!isProductionListingIntake(env))fail('LISTING_INTAKE_MODE_INVALID');
 const root='/data/commercial-v1',db=path.join(root,'commercial.sqlite'),uploads=path.join(root,'uploads'),markerFile=path.join(root,'.rentinorbit-commercial.json');
 if(env.COMMERCIAL_SCT_STORAGE_ROOT!==root||env.DB_PATH!==db||env.UPLOADS_DIR!==uploads||
 (env.RENTINORBIT_DB_PATH&&env.RENTINORBIT_DB_PATH!==db)||env.DATABASE_URL||
 env.RAILWAY_VOLUME_MOUNT_PATH!=='/data')fail('LISTING_INTAKE_STORAGE_CONFIG_INVALID');
 return {root,db,uploads,markerFile};
}
export function inspectListingIntakeStorage(env=process.env){
 const {root,db,uploads,markerFile}=listingIntakePaths(env);
 for(const p of ['/data',root,db,uploads,markerFile]){
  if(fs.lstatSync(p).isSymbolicLink()||fs.realpathSync(p)!==p)fail('LISTING_INTAKE_STORAGE_SYMLINK');
 }
 if(!fs.statSync(db).isFile()||!fs.statSync(uploads).isDirectory()||!fs.statSync(markerFile).isFile())fail('LISTING_INTAKE_LAYOUT_INVALID');
 const marker=JSON.parse(fs.readFileSync(markerFile,'utf8'));
 if(marker.version!==1||marker.purpose!=='fresh-commercial-live'||marker.platformAccount!=='acct_1UT4J2LlutaSFdau'||marker.policy!=='sct-a-15-85-v1')fail('LISTING_INTAKE_MARKER_INVALID');
 return {root,db,uploads};
}

// Explicit one-time initialization; never automatically invoked by startup.
// Existing or partially created roots fail closed and require manual review.
export function initializeListingIntakeStorage(env=process.env){
 const {root,db,uploads,markerFile}=listingIntakePaths(env);
 if(env.LISTING_INTAKE_INITIALIZE_APPROVED!=='true')fail('LISTING_INTAKE_INIT_NOT_APPROVED');
 if(fs.lstatSync('/data').isSymbolicLink()||fs.realpathSync('/data')!=='/data'||!fs.statSync('/data').isDirectory())fail('LISTING_INTAKE_STORAGE_SYMLINK');
 const stats=fs.statfsSync('/data');
 if(Number(stats.bavail)*Number(stats.bsize)<100000000)fail('LISTING_INTAKE_CAPACITY_LOW');
 // mkdir without recursive guarantees an existing root is never reused or overwritten.
 fs.mkdirSync(root,{mode:0o700});
 fs.mkdirSync(uploads,{mode:0o700});
 fs.closeSync(fs.openSync(db,'wx',0o600));
 fs.writeFileSync(markerFile,JSON.stringify({version:1,purpose:'fresh-commercial-live',platformAccount:'acct_1UT4J2LlutaSFdau',policy:'sct-a-15-85-v1'})+'\n',{flag:'wx',mode:0o600});
 return inspectListingIntakeStorage(env);
}
