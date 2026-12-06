import assert from 'node:assert/strict';
import test from 'node:test';
import {generateKeyPairSync} from 'node:crypto';
import {encryptedBackupPrefix,encryptedBackupRetentionEnabled,selectExpiredBundles} from './ops/coordinated-backup-scheduler.js';

const {publicKey}=generateKeyPairSync('rsa',{modulusLength:3072});
const db={name:'/data/commercial-v1/commercial.sqlite'};
const production={RAILWAY_ENVIRONMENT_ID:'5ce2b6d5-82c4-44bd-a59b-7b479b1a91c6'};
const isolated={ENCRYPTED_BACKUP_ISOLATE_KEY_GENERATION:'true'};
const productionIsolated={...production,...isolated};

test('production requires the commercial path and explicit isolated storage',()=>{
 assert.throws(()=>encryptedBackupPrefix(db,production,publicKey),/REQUIRES_ISOLATED_COMMERCIAL_DB/);
 assert.throws(()=>encryptedBackupPrefix({name:'/data/old.sqlite'},productionIsolated,publicKey),/REQUIRES_ISOLATED_COMMERCIAL_DB/);
});

test('same key still isolates scheduled production from staging and the first archive',()=>{
 const prefix=encryptedBackupPrefix(db,productionIsolated,publicKey);
 const initialArchiveOrStaging=encryptedBackupPrefix(db,isolated,publicKey);
 assert.match(prefix,/^commercial-v1\/bundles-v1\/production\/keys\/[a-f0-9]{64}\/$/);
 assert.match(initialArchiveOrStaging,/^commercial-v1\/bundles-v1\/keys\/[a-f0-9]{64}\/$/);
 const name='2026-11-25T01-02-03-123Z-deadbeef.enc';
 const keys=[prefix,initialArchiveOrStaging,'commercial-v1/bundles-v1/'].map(path=>({Key:path+name,LastModified:new Date('2026-11-25')})); 
 assert.deepEqual(selectExpiredBundles(keys,Date.parse('2026-12-06'),prefix),[{Key:prefix+name}]);
});

test('production retention requires explicit opt-in; omitted setting preserves other environments',()=>{
 assert.equal(encryptedBackupRetentionEnabled(production),false);
 assert.equal(encryptedBackupRetentionEnabled({...production,ENCRYPTED_BACKUP_RETENTION_ENABLED:'false'}),false);
 assert.equal(encryptedBackupRetentionEnabled({...production,ENCRYPTED_BACKUP_RETENTION_ENABLED:'true'}),true);
 assert.equal(encryptedBackupRetentionEnabled({}),true);
 assert.equal(encryptedBackupRetentionEnabled({ENCRYPTED_BACKUP_RETENTION_ENABLED:'false'}),false);
 assert.throws(()=>encryptedBackupRetentionEnabled({...production,ENCRYPTED_BACKUP_RETENTION_ENABLED:'TRUE'}),/RETENTION_FLAG_INVALID/);
});
