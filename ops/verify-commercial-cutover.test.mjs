import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {compareCommercialCutoverSnapshots as compare} from './verify-commercial-cutover.mjs';

const platform='acct_1UT4J2LlutaSFdau';
const markerName='.rentinorbit-commercial.json';
const photo='uploads/listing/example.png';
const required=[
 'app_users','rental_listings','rental_bookings','marketplace_trader_profiles',
 'marketplace_trader_review_audit','listing_reviews','stripe_connections','sct_supplier_onboarding','webhook_events'
];
function manifest(root){
 const files=['database.sqlite',photo].map(p=>{
  const data=fs.readFileSync(path.join(root,p));
  return {path:p,bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')};
 });
 fs.writeFileSync(path.join(root,'manifest.json'),JSON.stringify({version:1,files}));
 return files;
}
function setup(t,{mode='live',version=184,omit}={}){
 const root=fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()),'rio-offline-cutover-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const source=path.join(root,'source'),target=path.join(root,'target');
 for(const p of [source,target]){
  fs.mkdirSync(path.join(p,'uploads/listing'),{recursive:true});
  fs.writeFileSync(path.join(p,photo),Buffer.from('synthetic image bytes'));
 }
 const sourceDb=path.join(source,'database.sqlite'),targetDb=path.join(target,'commercial.sqlite');
 const db=new DatabaseSync(sourceDb);
 db.exec('PRAGMA journal_mode=WAL; CREATE TABLE schema_migrations(version INTEGER);');
 db.prepare('INSERT INTO schema_migrations VALUES(?)').run(version);
 for(const name of required.filter(n=>n!==omit)){
  db.exec('CREATE TABLE '+name+'(data TEXT);');
  db.prepare('INSERT INTO '+name+' VALUES(?)').run('never-print-mock-private-name');
 }
 db.exec('CREATE TABLE commercial_sct_bindings (stripe_mode TEXT,platform_account TEXT);');
 db.prepare('INSERT INTO commercial_sct_bindings VALUES(?,?)').run(mode,platform);
 db.close();
 fs.copyFileSync(sourceDb,targetDb);
 fs.writeFileSync(path.join(target,markerName),JSON.stringify({version:1,purpose:'fresh-commercial-live',platformAccount:platform,policy:'sct-a-15-85-v1'}));
 manifest(source);
 return {root,source,target,sourceDb,targetDb};
}

test('matches restored backup against offline deployment layout by all bytes, no sidecars, and aggregate-only report',t=>{
 const {source,target}=setup(t);
 const before=[fs.readdirSync(source).sort(),fs.readdirSync(target).sort()];
 const out=compare(source,target);
 assert.equal(out.ok,true,JSON.stringify(out));
 assert.equal(out.schemaVersion,184);
 assert.equal(out.uploadFileCount,1);
 assert.equal(out.rows.stripeConnections,1);
 assert.equal(out.rows.stripeBookings,1);
 assert.equal(out.rows.stripeDeposits,null);
 assert.doesNotMatch(JSON.stringify(out),/account_id|acct_|never-print|example\.png|rio-offline-cutover/);
 assert.deepEqual([fs.readdirSync(source).sort(),fs.readdirSync(target).sort()],before);
});
test('rejects tampered upload bytes, mismatched manifests and changes to SQLite bytes',t=>{
 const {source,target,targetDb}=setup(t);
 fs.writeFileSync(path.join(target,photo),Buffer.from('tampered image bytes!'));
 assert.deepEqual(compare(source,target),{ok:false,code:'CUTOVER_UPLOADS_MISMATCH'});
 fs.copyFileSync(path.join(source,photo),path.join(target,photo));
 const m=manifest(source);m[1]=m[0];
 fs.writeFileSync(path.join(source,'manifest.json'),JSON.stringify({version:1,files:m}));
 assert.deepEqual(compare(source,target),{ok:false,code:'CUTOVER_MANIFEST_MISMATCH'});
 manifest(source);
 fs.appendFileSync(targetDb,Buffer.from('unallowed byte data'));
 assert.deepEqual(compare(source,target),{ok:false,code:'CUTOVER_DATABASE_BYTES_MISMATCH'});
});
test('rejects sidecars, symlinks, overlapping roots, and current mounted data path before reading',t=>{
 const {source,target,targetDb,root}=setup(t);
 fs.writeFileSync(targetDb+'-wal','synthetic active sidecar');
 assert.deepEqual(compare(source,target),{ok:false,code:'CUTOVER_SQLITE_SIDECAR_PRESENT'});
 fs.rmSync(targetDb+'-wal');
 fs.symlinkSync(path.join(source,photo),path.join(target,'uploads','symlink.png'));
 assert.deepEqual(compare(source,target),{ok:false,code:'CUTOVER_UNSAFE_FILESYSTEM'});
 assert.deepEqual(compare(source,source),{ok:false,code:'CUTOVER_DISTINCT_ROOTS_REQUIRED'});
 fs.symlinkSync(source,path.join(root,'symlink-source'));
 assert.deepEqual(compare(path.join(root,'symlink-source'),source),{ok:false,code:'CUTOVER_UNSAFE_FILESYSTEM'});
 assert.deepEqual(compare('/data/commercial-v1',source),{ok:false,code:'CUTOVER_OFFLINE_ROOT_REQUIRED'});
});
test('requires a valid marker, pending source provenance is not inferred',t=>{
 const {source,target,targetDb}=setup(t);
 fs.renameSync(targetDb,path.join(target,'database.sqlite'));
 fs.rmSync(path.join(target,markerName));manifest(target);
 assert.deepEqual(compare(source,target),{ok:false,code:'CUTOVER_TRUSTED_MARKER_REQUIRED'});
 fs.writeFileSync(path.join(target,markerName),JSON.stringify({version:1,purpose:'fresh-commercial-live',platformAccount:'acct_fake',policy:'sct-a-15-85-v1'}));
 assert.deepEqual(compare(source,target),{ok:false,code:'CUTOVER_MARKER_INVALID'});
});
test('rejects matched snapshots with wrong schema version, missing inventory or non-live bindings',t=>{
 for(const [options,code] of [[{version:183},'CUTOVER_SCHEMA_VERSION_MISMATCH'],
  [{omit:'stripe_connections'},'CUTOVER_REQUIRED_TABLE_MISSING'],[{mode:'test'},'CUTOVER_STRIPE_BINDING_MISMATCH']]){
   const {source,target}=setup(t,options);
   assert.deepEqual(compare(source,target),{ok:false,code});
 }
});
test('no path or internal error text emitted for invalid SQLite',t=>{
 const {source,target,targetDb,sourceDb}=setup(t);
 for(const db of [sourceDb,targetDb])fs.writeFileSync(db,'bad SQLite never-print-internal');
 manifest(source);
 assert.deepEqual(compare(source,target),{ok:false,code:'CUTOVER_SNAPSHOT_UNREADABLE'});
});
