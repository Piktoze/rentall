import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function commercialCutoverFreezeEnabled(env=process.env){
 if(env.RENTINORBIT_COMMERCIAL_CUTOVER_FREEZE!=='true')return false;
 if(env.RAILWAY_PROJECT_ID!=='a9cc79be-565a-4b5b-a237-09d91977f68b'||
    env.RAILWAY_ENVIRONMENT_ID!=='ca5aa000-83a9-40b9-b9b6-74b3602f3dde'||
    env.RAILWAY_SERVICE_ID!=='dc5bb7ad-5e0c-4c52-81b1-4fe9700f7b77'||
    env.RENTINORBIT_STAGING!=='true'||env.RENTINORBIT_LISTING_INTAKE_ONLY!=='true'||
    env.RENTINORBIT_PUBLIC_LISTING_INTAKE!=='true'||env.LISTING_INTAKE_INITIALIZE_APPROVED!=='false'||
    env.LISTING_INTAKE_ADMIN_BOOTSTRAP_APPROVED!=='false'||
    env.ENCRYPTED_BACKUP_SCHEDULER_ENABLED!=='true'||env.BACKUP_R2_ENABLED==='true'||
    env.BACKUP_S3_ENABLED!=='true'||env.BACKUP_S3_ENDPOINT!=='https://t3.storageapi.dev'||
    env.BACKUP_S3_BUCKET!=='rentinorbit-staging-backups-u4n51k'||
    ['RENTINORBIT_COMMERCIAL_SANDBOX','CONNECT_ONBOARDING_ONLY_ENABLED','COMMERCIAL_SCT_RUNTIME_ENABLED',
      'RENTINORBIT_SCT_TEST_RUNTIME','COMMISSION_ISSUANCE_ENABLED','BACKUP_SCHEDULER_ENABLED']
     .some(flag=>env[flag]==='true'))
  throw Error('COMMERCIAL_CUTOVER_FREEZE_SCOPE_INVALID');
 return true;
}

export async function prepareFrozenCatalog({openReadOnly,database,uploads}){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'rio-frozen-catalog-'));
 let source;
 const catalogDb=path.join(root,'catalog.sqlite'),catalogUploads=path.join(root,'uploads');
 try{
  source=openReadOnly(database);
  await source.backup(catalogDb);
  fs.cpSync(uploads,catalogUploads,{recursive:true,errorOnExist:true,force:false,filter:entry=>{
   const stat=fs.lstatSync(entry);
   if(!stat.isDirectory()&&!stat.isFile())throw Error('COMMERCIAL_CUTOVER_UNSAFE_UPLOAD');
   return true;
  }});
  return {source,database:catalogDb,uploads:catalogUploads};
 }catch(error){
  source?.close();
  fs.rmSync(root,{recursive:true,force:true});
  throw error;
 }
}

export function frozenCatalogRequestAllowed(method,pathname){
 if(!['GET','HEAD'].includes(method))return false;
 if(['/','/index.html','/healthz','/help','/privacy','/cookies','/terms','/robots.txt','/sitemap.xml',
  '/manifest.webmanifest','/service-worker.js','/app.js','/styles.css','/password-controls.js',
  '/password-controls.css','/light-premium-v161.css','/brand-v193.css','/icon-192.svg','/icon-512.svg'].includes(pathname))return true;
 if(/^\/(?:assets|modules|uploads)\//.test(pathname)||/^\/listing\/[A-Za-z0-9_-]+(?:\/[a-z0-9-]+)?$/.test(pathname))return true;
 return pathname==='/api/listings'||pathname==='/api/config'||pathname==='/api/health'||
  /^\/api\/listings\/[A-Za-z0-9_-]+\/(?:trader-disclosure|reputation)$/.test(pathname);
}
