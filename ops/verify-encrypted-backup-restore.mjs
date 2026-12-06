// Operator-side verification of a new scheduled production archive. No live DB or private key transfer.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {parseArgs} from 'node:util';
import {pathToFileURL} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {restoreEncryptedBundle,sha256File} from '../modules/encrypted-backup-bundle.js';
import {createBackupS3,downloadBackupObject} from './backup-s3.js';

const scheduledKey=/^commercial-v1\/bundles-v1\/production\/keys\/([a-f0-9]{64})\/(\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z-[a-f0-9]{16}\.enc)$/;
export async function verifyScheduledProductionRestore({objectKey,bytes,sha256,privateKey,download}){
 const key=scheduledKey.exec(objectKey);
 if(!key||!Number.isSafeInteger(bytes)||bytes<=0||! /^[a-f0-9]{64}$/.test(sha256)||typeof download!=='function')throw Error('PRODUCTION_BACKUP_EXPECTED_EVIDENCE_INVALID');
 const publicKey=crypto.createPublicKey(privateKey);
 if(publicKey.asymmetricKeyType!=='rsa'||publicKey.asymmetricKeyDetails.modulusLength<3072)throw Error('PRODUCTION_BACKUP_RSA_KEY_REQUIRED');
 const fingerprint=crypto.createHash('sha256').update(publicKey.export({format:'der',type:'spki'})).digest('hex');
 if(fingerprint!==key[1])throw Error('PRODUCTION_BACKUP_KEY_SCOPE_MISMATCH');
 const tmp=fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()),'rio-verify-scheduled-'));
 const bundle=path.join(tmp,'bundle.enc'), target=path.join(tmp,'restored');
 try{
  await download(objectKey,bundle);
  if(!fs.lstatSync(bundle).isFile()||fs.statSync(bundle).size!==bytes||await sha256File(bundle)!==sha256)throw Error('PRODUCTION_BACKUP_HASH_MISMATCH');
  const {fileCount}=await restoreEncryptedBundle({bundle,privateKey,target});
  const db=new DatabaseSync(path.join(target,'database.sqlite'),{readOnly:true});
  let integrity,tableCount,migrationVersion;
  try{
   integrity=db.prepare('PRAGMA integrity_check').get().integrity_check;
   tableCount=db.prepare("SELECT COUNT(*) count FROM sqlite_master WHERE type='table'").get().count;
   migrationVersion=db.prepare('SELECT COALESCE(MAX(version),0) version FROM schema_migrations').get().version;
  }finally{db.close();}
  if(integrity!=='ok'||tableCount<1||migrationVersion<1||fileCount<1)throw Error('PRODUCTION_BACKUP_RESTORED_DATABASE_INVALID');
  return {version:1,kind:'encrypted-production-restore',ok:true,backupKey:objectKey,backupFile:key[2],storage:'s3',bytes,sha256,integrity,tableCount,migrationVersion,fileCount,restoreVerifiedAt:new Date().toISOString()};
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
}

if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
 let storage,material;
 try{
  const {values}=parseArgs({options:{key:{type:'string'},bytes:{type:'string'},sha256:{type:'string'},'private-key':{type:'string'}},strict:true});
  if(!values['private-key']||!values.key||!values.sha256||! /^\d+$/.test(values.bytes??''))throw Error('PRODUCTION_BACKUP_ARGUMENTS_REQUIRED');
  material=fs.readFileSync(values['private-key']);
  storage=createBackupS3();
  const proof=await verifyScheduledProductionRestore({objectKey:values.key,bytes:Number(values.bytes),sha256:values.sha256,privateKey:material,download:(key,to)=>downloadBackupObject(storage.client,storage.bucket,key,to)});
  console.log(JSON.stringify(proof));
 }catch(e){const code=/^PRODUCTION_BACKUP_[A-Z_]+$/.test(e?.message)?e.message:'PRODUCTION_BACKUP_RESTORE_FAILED';console.error(JSON.stringify({ok:false,code}));process.exitCode=1;}
 finally{material?.fill(0);storage?.client.destroy();}
}
