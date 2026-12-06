import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {assessEncryptedEvidence,publishEncryptedReadback,readEncryptedEvidence} from './ops/encrypted-backup-readiness.js';

const prefix='commercial-v1/bundles-v1/production/keys/'+'a'.repeat(64)+'/';
const now=Date.parse('2026-12-06T21:00:00Z');
const backupFile='2026-12-06T20-00-00-000Z-0102030405060708.enc';
const verified={ok:true,version:1,kind:'encrypted-production-readback',storage:'s3',backupFile,
 backupKey:prefix+backupFile,bytes:1024,sha256:'b'.repeat(64),fileCount:3,verifiedAt:'2026-12-06T20:01:00Z'};
const restored={...verified,kind:'encrypted-production-restore',integrity:'ok',tableCount:74,migrationVersion:184,restoreVerifiedAt:'2026-12-06T20:03:00Z'};
const assess=(v=verified,r=restored,extra={})=>assessEncryptedEvidence({verified:v,restored:r,prefix,now,minMigrationVersion:184,...extra});
test('a read-back alone is not a restore',()=>{
 const r=assess(verified,null);assert.equal(r.evidenceValid,true);assert.equal(r.restoreVerified,false);
});
test('only an exact independently restored archive satisfies the gate',()=>{
 assert.equal(assess().restoreVerified,true);
 for(const replacement of [{sha256:'c'.repeat(64)},{fileCount:2},{bytes:1023},{storage:'filesystem'},{migrationVersion:183},{restoreVerifiedAt:'2026-12-06T19:58:00Z'}])
  assert.equal(assess(verified,{...restored,...replacement}).restoreVerified,false);
});
test('expired, future or wrong-environment copies fail closed',()=>{
 assert.equal(assess({...verified,verifiedAt:'2026-12-04T20:00:00Z'}).evidenceValid,false);
 assert.equal(assess({...verified,verifiedAt:'2026-12-06T21:05:00Z'}).evidenceValid,false);
 assert.equal(assess({...verified,backupKey:verified.backupKey.replace('/production','')}).evidenceValid,false);
});
test('atomic read-back publication cannot produce restore proof or reuse a previous restore after a new upload',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rio-evidence-gate-test-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const first=publishEncryptedReadback({objectKey:verified.backupKey,bytes:verified.bytes,sha256:verified.sha256,fileCount:3},dir);
 const opts={prefix,now:Date.parse(first.verifiedAt)+1,minMigrationVersion:184};
 assert.equal(readEncryptedEvidence(opts,dir).restoreVerified,false);
 fs.writeFileSync(path.join(dir,'last-restored-encrypted-backup.json'),JSON.stringify({...restored,restoreVerifiedAt:first.verifiedAt}));
 assert.equal(readEncryptedEvidence(opts,dir).restoreVerified,true);
 const next=publishEncryptedReadback({objectKey:verified.backupKey.replace('0102030405060708','1112030405060708'),bytes:verified.bytes,sha256:'c'.repeat(64),fileCount:3},dir);
 assert.equal(readEncryptedEvidence({...opts,now:Date.parse(next.verifiedAt)+1},dir).restoreVerified,false);
 assert.deepEqual(fs.readdirSync(dir).sort(),['last-restored-encrypted-backup.json','last-verified-encrypted-backup.json']);
});
