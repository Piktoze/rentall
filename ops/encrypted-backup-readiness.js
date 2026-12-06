import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const productionEvidenceDirectory='/data/commercial-v1/backup-evidence-v1';
export const encryptedEvidenceTarget=env=>env.RAILWAY_PROJECT_ID==='a9cc79be-565a-4b5b-a237-09d91977f68b'&&
 env.RAILWAY_ENVIRONMENT_ID==='5ce2b6d5-82c4-44bd-a59b-7b479b1a91c6'&&
 env.RAILWAY_SERVICE_ID==='dc5bb7ad-5e0c-4c52-81b1-4fe9700f7b77'&&
 env.RAILWAY_VOLUME_MOUNT_PATH==='/data'&&env.RENTINORBIT_STAGING!=='true';

export function encryptedEvidencePrefix(publicKey){
 const key=crypto.createPublicKey(publicKey);
 if(key.asymmetricKeyType!=='rsa'||key.asymmetricKeyDetails.modulusLength<3072)throw Error('ENCRYPTED_EVIDENCE_RSA_KEY_REQUIRED');
 return 'commercial-v1/bundles-v1/production/keys/'+crypto.createHash('sha256').update(key.export({format:'der',type:'spki'})).digest('hex')+'/';
}
const namePattern=/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z-[a-f0-9]{16}\.enc$/;

export function assessEncryptedEvidence({verified,restored,prefix,now=Date.now(),maxAgeHours=30,minMigrationVersion=1}){
 const result={evidenceValid:false,restoreVerified:false,verifiedAt:null,restoreVerifiedAt:null,integrity:null,ageHours:null};
 if(typeof prefix!=='string'||!/^commercial-v1\/bundles-v1\/production\/keys\/[a-f0-9]{64}\/$/.test(prefix)||
    verified?.kind!=='encrypted-production-readback'||verified.version!==1||verified.ok!==true||verified.storage!=='s3'||
    !Number.isSafeInteger(verified.bytes)||verified.bytes<1||!Number.isSafeInteger(verified.fileCount)||verified.fileCount<1||! /^[a-f0-9]{64}$/.test(verified.sha256??'')||
    !namePattern.test(verified.backupFile??'')||verified.backupKey!==prefix+verified.backupFile)return result;
 const ts=Date.parse(verified.verifiedAt),age=(now-ts)/3600000;
 if(!Number.isFinite(age)||age<0||age>maxAgeHours)return result;
 Object.assign(result,{evidenceValid:true,verifiedAt:verified.verifiedAt,ageHours:Number(age.toFixed(2))});
 const restoredTs=Date.parse(restored?.restoreVerifiedAt);
 if(restored?.kind==='encrypted-production-restore'&&restored.version===1&&restored.ok===true&&
    ['backupKey','backupFile','storage','bytes','sha256','fileCount'].every(k=>restored[k]===verified[k])&&
    restored.integrity==='ok'&&Number.isSafeInteger(restored.fileCount)&&restored.fileCount>=1&&
    Number.isSafeInteger(restored.tableCount)&&restored.tableCount>=1&&
    Number.isSafeInteger(restored.migrationVersion)&&restored.migrationVersion>=minMigrationVersion&&
    Number.isFinite(restoredTs)&&restoredTs>=ts&&restoredTs<=now){
  Object.assign(result,{restoreVerified:true,restoreVerifiedAt:restored.restoreVerifiedAt,integrity:'ok'});
 }
 return result;
}
const fileVerified='last-verified-encrypted-backup.json';
const fileRestored='last-restored-encrypted-backup.json';
function readEvidence(directory,name){
 try{const p=path.join(directory,name),stat=fs.lstatSync(p);if(stat.isFile()&&stat.size<=8192)return JSON.parse(fs.readFileSync(p,'utf8'));}catch{}
 return null;
}
export function readEncryptedEvidence(options,directory=productionEvidenceDirectory){
 return assessEncryptedEvidence({...options,verified:readEvidence(directory,fileVerified),restored:readEvidence(directory,fileRestored)});
}
export function publishEncryptedReadback({objectKey,bytes,sha256,fileCount},directory=productionEvidenceDirectory){
 const value={version:1,kind:'encrypted-production-readback',ok:true,backupKey:objectKey,
  backupFile:path.posix.basename(objectKey),storage:'s3',bytes,sha256,fileCount,verifiedAt:new Date().toISOString()};
 try{fs.mkdirSync(directory,{mode:0o700});}catch(err){if(err.code!=='EEXIST')throw err;}
 if(!fs.lstatSync(directory).isDirectory())throw Error('ENCRYPTED_EVIDENCE_DIRECTORY_REQUIRED');
 const temporary=path.join(directory,'.'+crypto.randomUUID()+'.tmp');
 try{
  fs.writeFileSync(temporary,JSON.stringify(value)+'\n',{flag:'wx',mode:0o600});
  fs.renameSync(temporary,path.join(directory,fileVerified));
 }finally{fs.rmSync(temporary,{force:true});}
 return value;
}
