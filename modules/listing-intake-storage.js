// Read-only preflight. Never creates, migrates or overwrites existing storage.
import fs from 'node:fs';
import path from 'node:path';
const fail=code=>{throw Object.assign(new Error(code),{code});};
export function inspectListingIntakeStorage(env=process.env){
 if(env.RENTINORBIT_LISTING_INTAKE_ONLY!=='true'||env.RENTINORBIT_STAGING!=='true'||
 env.RAILWAY_PROJECT_ID!=='a9cc79be-565a-4b5b-a237-09d91977f68b'||
 env.RAILWAY_ENVIRONMENT_ID!=='ca5aa000-83a9-40b9-b9b6-74b3602f3dde'||
 env.RAILWAY_SERVICE_ID!=='dc5bb7ad-5e0c-4c52-81b1-4fe9700f7b77'||
 env.PRIVATE_TEST_ENABLED!=='false'||env.PRIVATE_TEST_REQUIRED!=='false'||
 env.RENTINORBIT_SCT_TEST_RUNTIME!=='false'||env.COMMERCIAL_SCT_RUNTIME_ENABLED!=='false'||
 env.CONNECT_ONBOARDING_ONLY_ENABLED!=='false'||env.RENTINORBIT_DEMO_PAYMENTS!=='false'||
 env.COMMISSION_ISSUANCE_ENABLED!=='false'||env.COMMISSION_NUMBERING_ACTIVATION_APPROVED!=='false'||
 env.BACKUP_SCHEDULER_ENABLED!=='false'||env.STRIPE_MODE!=='test')fail('LISTING_INTAKE_MODE_INVALID');
 const root='/data/commercial-v1',db=path.join(root,'commercial.sqlite'),uploads=path.join(root,'uploads'),markerFile=path.join(root,'.rentinorbit-commercial.json');
 if(env.COMMERCIAL_SCT_STORAGE_ROOT!==root||env.DB_PATH!==db||env.UPLOADS_DIR!==uploads||
 (env.RENTINORBIT_DB_PATH&&env.RENTINORBIT_DB_PATH!==db)||env.DATABASE_URL||
 env.RAILWAY_VOLUME_MOUNT_PATH!=='/data')fail('LISTING_INTAKE_STORAGE_CONFIG_INVALID');
 for(const p of ['/data',root,db,uploads,markerFile]){
  if(fs.lstatSync(p).isSymbolicLink()||fs.realpathSync(p)!==p)fail('LISTING_INTAKE_STORAGE_SYMLINK');
 }
 if(!fs.statSync(db).isFile()||!fs.statSync(uploads).isDirectory()||!fs.statSync(markerFile).isFile())fail('LISTING_INTAKE_LAYOUT_INVALID');
 const marker=JSON.parse(fs.readFileSync(markerFile,'utf8'));
 if(marker.version!==1||marker.purpose!=='fresh-commercial-live'||marker.platformAccount!=='acct_1UT4J2LlutaSFdau'||marker.policy!=='sct-a-15-85-v1')fail('LISTING_INTAKE_MARKER_INVALID');
 return {root,db,uploads};
}
