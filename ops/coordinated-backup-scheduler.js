import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import crypto from 'node:crypto';
import {ListObjectsV2Command,DeleteObjectsCommand} from '@aws-sdk/client-s3';
import {createBackupS3,uploadBackupObject,downloadBackupObject} from './backup-s3.js';
import {sha256File} from '../modules/encrypted-backup-bundle.js';
import {coordinatedEncryptedBackup} from '../modules/coordinated-encrypted-backup.js';
import {encryptedEvidenceTarget,publishEncryptedReadback} from './encrypted-backup-readiness.js';
export const encryptedBackupReviewSettings=Object.freeze({enabled:false,intervalHours:6,maxCopies:28,maxAgeDays:7,prefix:'bundles-v1/'});
const commercialPrefix='commercial-v1/bundles-v1/';
const productionEnvironmentId='5ce2b6d5-82c4-44bd-a59b-7b479b1a91c6';
const productionBackup=env=>env.RAILWAY_ENVIRONMENT_ID===productionEnvironmentId;
export function encryptedBackupRetentionEnabled(env){
 const value=env.ENCRYPTED_BACKUP_RETENTION_ENABLED;
 if(value!==undefined&&value!=='true'&&value!=='false')throw Error('ENCRYPTED_BACKUP_RETENTION_FLAG_INVALID');
 // Start production in write-and-verify mode. Retention is a separate decision.
 return productionBackup(env)?value==='true':value!=='false';
}
export function encryptedBackupPrefix(db,env,key){
 const commercial=db?.name==='/data/commercial-v1/commercial.sqlite';
 const production=productionBackup(env);
 if(production&&(!commercial||env.ENCRYPTED_BACKUP_ISOLATE_KEY_GENERATION!=='true'))throw Error('ENCRYPTED_BACKUP_PRODUCTION_REQUIRES_ISOLATED_COMMERCIAL_DB');
 if(env.ENCRYPTED_BACKUP_ISOLATE_KEY_GENERATION==='true'){
  if(!commercial)throw Error('ENCRYPTED_BACKUP_KEY_GENERATION_REQUIRES_COMMERCIAL_DB');
  const fingerprint=crypto.createHash('sha256').update(key.export({format:'der',type:'spki'})).digest('hex');
  return commercialPrefix+(production?'production/':'')+'keys/'+fingerprint+'/';
 }
 return commercial?commercialPrefix:encryptedBackupReviewSettings.prefix;
}
function orderedBackupObjects(objects,prefix){
 return objects.filter(x=>typeof x.Key==='string'&&x.Key.startsWith(prefix)&&/^\d{4}-\d{2}-\d{2}T[0-9-]+Z-[0-9a-f]+\.enc$/.test(x.Key.slice(prefix.length))&&Number.isFinite(new Date(x.LastModified).getTime())).sort((a,b)=>new Date(b.LastModified)-new Date(a.LastModified)||b.Key.localeCompare(a.Key));
}
export function selectExpiredBundles(objects,now=Date.now(),prefix='bundles-v1/'){
 const {maxCopies,maxAgeDays}=encryptedBackupReviewSettings;
 return orderedBackupObjects(objects,prefix).filter((x,i)=>i>=maxCopies||now-new Date(x.LastModified).getTime()>maxAgeDays*86400000).map(x=>({Key:x.Key}));
}
async function listBackupObjects(client,bucket,prefix){
 let token;const objects=[];
 do{
  const page=await client.send(new ListObjectsV2Command({Bucket:bucket,Prefix:prefix,...(token?{ContinuationToken:token}:{})}));
  objects.push(...page.Contents||[]);
  if(page.IsTruncated&&!page.NextContinuationToken)throw Error('ENCRYPTED_BACKUP_LIST_INCOMPLETE');
  token=page.IsTruncated?page.NextContinuationToken:null;
 }while(token);
 return objects;
}
async function prune(client,bucket,prefix){
 const objects=await listBackupObjects(client,bucket,prefix);
 const stale=selectExpiredBundles(objects,Date.now(),prefix);for(let i=0;i<stale.length;i+=1000){const r=await client.send(new DeleteObjectsCommand({Bucket:bucket,Delete:{Objects:stale.slice(i,i+1000)}}));if(r.Errors?.length)throw Error('ENCRYPTED_RETENTION_DELETE_FAILED');}return stale.length;
}
export function r2BackupConfig(env=process.env){
 if(env.BACKUP_R2_ENABLED!=='true')return null;
 const required=['BACKUP_R2_ACCESS_KEY_ID','BACKUP_R2_SECRET_ACCESS_KEY','BACKUP_R2_BUCKET','BACKUP_R2_ENDPOINT'];
 if(required.some(k=>!env[k]))throw Error('BACKUP_R2_CONFIGURATION_INCOMPLETE');
 const endpoint=new URL(env.BACKUP_R2_ENDPOINT);
 if(endpoint.protocol!=='https:'||! /^[a-f0-9]{32}\.eu\.r2\.cloudflarestorage\.com$/.test(endpoint.hostname)||endpoint.pathname!=='/'||endpoint.username||endpoint.password||endpoint.port||endpoint.search||endpoint.hash||env.BACKUP_R2_BUCKET!=='rentinorbit-backups-eu')throw Error('BACKUP_R2_EU_ENDPOINT_REQUIRED');
 return {...env,BACKUP_S3_ACCESS_KEY_ID:env.BACKUP_R2_ACCESS_KEY_ID,BACKUP_S3_SECRET_ACCESS_KEY:env.BACKUP_R2_SECRET_ACCESS_KEY,BACKUP_S3_BUCKET:env.BACKUP_R2_BUCKET,BACKUP_S3_ENDPOINT:endpoint.origin,BACKUP_S3_REGION:'auto',BACKUP_S3_URL_STYLE:'path'};
}
export async function verifyEncryptedReplica({client,bucket,objectKey,output,downloaded,proof}){
 await uploadBackupObject(client,bucket,objectKey,output,'application/octet-stream');
 await downloadBackupObject(client,bucket,objectKey,downloaded);
 if(fs.statSync(downloaded).size!==proof.bytes||await sha256File(downloaded)!==proof.sha256)throw Error('ENCRYPTED_BACKUP_DOWNLOAD_HASH_MISMATCH');
}
export function startCoordinatedBackupScheduler({coordinator,db,uploads,finalOnly=false,env=process.env}){
 const commercial=db?.name==='/data/commercial-v1/commercial.sqlite';
 if(env.ENCRYPTED_BACKUP_SCHEDULER_ENABLED!=='true'){
  if(commercial)console.log(JSON.stringify({type:'commercial_backup_schedule',enabled:false}));
  return null;
 }
 if(env.ENCRYPTED_BACKUP_SINGLE_WRITER_CONFIRMED!=='true'||env.BACKUP_SCHEDULER_ENABLED==='true'||env.PRIVATE_TEST_ENABLED==='true')throw Error('ENCRYPTED_BACKUP_SINGLE_WRITER_REQUIRED');
 const publicKey=env.ENCRYPTED_BACKUP_PUBLIC_KEY_PEM;if(!publicKey||/PRIVATE KEY/.test(publicKey))throw Error('ENCRYPTED_BACKUP_PUBLIC_KEY_ONLY');
 const key=crypto.createPublicKey(publicKey);if(key.asymmetricKeyType!=='rsa'||key.asymmetricKeyDetails.modulusLength<3072)throw Error('ENCRYPTED_BACKUP_RSA_3072_REQUIRED');
 const prefix=encryptedBackupPrefix(db,env,key);
 const retentionEnabled=encryptedBackupRetentionEnabled(env);
 const publishEvidence=env.DB_BACKUP_ENCRYPTED_EVIDENCE_REQUIRED==='true';
 if(publishEvidence&&(!encryptedEvidenceTarget(env)||finalOnly||!commercial||env.ENCRYPTED_BACKUP_ISOLATE_KEY_GENERATION!=='true'))
  throw Error('ENCRYPTED_EVIDENCE_WRONG_TARGET');
 const mirrorConfig=r2BackupConfig(env);let running=false,stopped=false;const {client,bucket}=createBackupS3(env);const mirror=mirrorConfig?createBackupS3(mirrorConfig):null;
 const close=()=>{client.destroy();mirror?.client.destroy();};
 const run=async({applyRetention=true}={})=>{if(running||stopped)return {skipped:true};running=true;let root;
  try{root=fs.mkdtempSync(path.join(os.tmpdir(),'rio-coordinated-'));const output=path.join(root,'bundle.enc');const proof=await coordinatedEncryptedBackup({coordinator,db,uploads,output,publicKey});
   // The read/write pause ends before upload and retention; local bundle is immutable.
   const objectKey=prefix+new Date().toISOString().replace(/[:.]/g,'-')+'-'+crypto.randomBytes(8).toString('hex')+'.enc';
   await verifyEncryptedReplica({client,bucket,objectKey,output,downloaded:path.join(root,'downloaded.enc'),proof});
   if(mirror)await verifyEncryptedReplica({...mirror,objectKey,output,downloaded:path.join(root,'r2-downloaded.enc'),proof});
   // A read-back hash is only verification of the encrypted object, never a restore proof.
   if(publishEvidence)publishEncryptedReadback({objectKey,...proof});
   // Never delete in either store unless every enabled destination has a verified new copy.
   const deleteExpired=retentionEnabled&&applyRetention;
   const deleted=deleteExpired?await prune(client,bucket,prefix):0;
   const r2Deleted=deleteExpired&&mirror?await prune(mirror.client,mirror.bucket,prefix):0;
   return {ok:true,objectKey,...(finalOnly?{cutoverFinal:true}:{}),...proof,deleted,r2Verified:Boolean(mirror),r2Deleted};
  }finally{try{if(root)fs.rmSync(root,{recursive:true,force:true});}finally{running=false;if(stopped)close();}}
 };
 const tick=options=>run(options).then(r=>console.log(JSON.stringify({type:'coordinated_encrypted_backup',...r,output:undefined}))).catch(e=>console.error(JSON.stringify({type:'coordinated_encrypted_backup',ok:false,code:e.code||'BACKUP_FAILED'})));
 if(commercial){
  const {intervalHours,maxCopies,maxAgeDays}=encryptedBackupReviewSettings;
  const publicKeySha256=crypto.createHash('sha256').update(key.export({format:'der',type:'spki'})).digest('hex');
  console.log(JSON.stringify({type:'commercial_backup_schedule',enabled:true,intervalHours,maxCopies,maxAgeDays,retentionEnabled,prefix,publicKeySha256}));
  const reportInventory=async (destination,storage)=>{
   try{
    const objects=orderedBackupObjects(await listBackupObjects(storage.client,storage.bucket,prefix),prefix);
    const latest=objects[0];
    console.log(JSON.stringify({type:'commercial_backup_inventory',destination,count:objects.length,
      latest:latest?{key:latest.Key,bytes:latest.Size,modifiedAt:latest.LastModified}:null}));
   }catch{
    console.warn(JSON.stringify({type:'commercial_backup_inventory',destination,error:'BACKUP_LIST_FAILED'}));
   }
  };
  reportInventory('railway',{client,bucket});
  if(mirror)reportInventory('r2',mirror);
  if(finalOnly||env.ENCRYPTED_BACKUP_RUN_ON_START==='true')setImmediate(tick,{applyRetention:false});
 }
 const timer=finalOnly?null:setInterval(tick,encryptedBackupReviewSettings.intervalHours*3600000);timer?.unref();return {run,stop(){stopped=true;clearInterval(timer);if(!running)close();}};
}

