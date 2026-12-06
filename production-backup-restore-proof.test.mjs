import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {createEncryptedBundle} from './modules/encrypted-backup-bundle.js';
import {verifyScheduledProductionRestore} from './ops/verify-encrypted-backup-restore.mjs';

const {publicKey,privateKey}=crypto.generateKeyPairSync('rsa',{modulusLength:3072});
const pem=privateKey.export({format:'pem',type:'pkcs8'});
const fingerprint=crypto.createHash('sha256').update(publicKey.export({format:'der',type:'spki'})).digest('hex');
const objectKey='commercial-v1/bundles-v1/production/keys/'+fingerprint+'/2026-12-06T20-00-00-000Z-0102030405060708.enc';
const makeFixture=async(t, sqliteValid=true)=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rio-synthetic-'));
 t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
 const db=new DatabaseSync(path.join(tmp,'source.sqlite'));
 t.after(()=>db.close());
 db.exec(sqliteValid?'CREATE TABLE schema_migrations(version INTEGER); INSERT INTO schema_migrations VALUES(184);':'CREATE TABLE unrelated(id INTEGER)');
 const uploads=path.join(tmp,'uploads');fs.mkdirSync(uploads);fs.writeFileSync(path.join(uploads,'synthetic.txt'),'synthetic upload only');
 const bundle=path.join(tmp,'archive.enc');
 const p=await createEncryptedBundle({db:{backup:async to=>db.prepare('VACUUM INTO ?').run(to)},uploads,output:bundle,publicKey,quiesced:true});
 let downloadedTo;
 const verify=(override={})=>verifyScheduledProductionRestore({objectKey,bytes:p.bytes,sha256:p.sha256,privateKey:pem,download:async(key,to)=>{
  assert.equal(key,objectKey);downloadedTo=to;fs.copyFileSync(bundle,to);
 },...override});
 return {verify,cleanup:()=>assert.equal(fs.existsSync(path.dirname(downloadedTo)),false)};
};
test('real synthetic archive restore binds exact identity and removes temporary plaintext',async t=>{
 const f=await makeFixture(t),proof=await f.verify();
 assert.equal(proof.backupKey,objectKey);assert.equal(proof.storage,'s3');assert.equal(proof.integrity,'ok');
 assert.equal(proof.migrationVersion,184);assert.equal(proof.fileCount,2);assert.equal(proof.ok,true);f.cleanup();
});
test('checksum mismatch refuses proof and cleans the download',async t=>{
 const f=await makeFixture(t);
 await assert.rejects(f.verify({sha256:'0'.repeat(64)}),/PRODUCTION_BACKUP_HASH_MISMATCH/);f.cleanup();
});
test('staging and wrong production key generation do not start a download',async()=>{
 const run=(key)=>verifyScheduledProductionRestore({objectKey:key,bytes:100,sha256:'a'.repeat(64),privateKey:pem,download:()=>assert.fail('downloaded')});
 await assert.rejects(run(objectKey.replace('/production','')),/EXPECTED_EVIDENCE_INVALID/);
 await assert.rejects(run(objectKey.replace(fingerprint,'0'.repeat(64))),/KEY_SCOPE_MISMATCH/);
});
test('an archive with no migration evidence cannot pass',async t=>{
 const f=await makeFixture(t,false);await assert.rejects(f.verify(),/schema_migrations|RESTORED_DATABASE_INVALID/);f.cleanup();
});
