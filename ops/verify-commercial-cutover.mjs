import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {fileURLToPath,pathToFileURL} from 'node:url';

// Out-of-band trusted marker from the current commercial source is mandatory.
// The encrypted restore format does not carry the runtime marker. Never guess or synthesize it.
const markerName='.rentinorbit-commercial.json';
const markerExpected={version:1,purpose:'fresh-commercial-live',platformAccount:'acct_1UT4J2LlutaSFdau',policy:'sct-a-15-85-v1'};
const requiredSchema=184;
const required=Object.freeze({
 accounts:'app_users', listings:'rental_listings', bookings:'rental_bookings',
 traderProfiles:'marketplace_trader_profiles', traderReviews:'marketplace_trader_review_audit',
 listingReviews:'listing_reviews', stripeConnections:'stripe_connections',
 stripeOnboarding:'sct_supplier_onboarding', webhookEvents:'webhook_events'
});
const runtime=Object.freeze({
 stripeRecipients:'commercial_sct_recipients', stripeBookings:'commercial_sct_bindings',
 stripeCommands:'commercial_sct_commands', stripeDeposits:'commercial_sct_deposit_attempts',
 stripeClaims:'commercial_sct_deposit_claims', stripeDamageTransfers:'commercial_sct_damage_transfers',
 stripeVerifiedEvents:'connect_v1_verified_events', stripeReadiness:'connect_v1_readiness',
 stripePayouts:'connect_bank_payouts', issuedInvoices:'accounting_invoice_documents'
});
class CheckFailure extends Error {}
const stop=code=>{throw new CheckFailure(code);};
const perms=fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK;
const nameOk=name=>/^[A-Za-z0-9._-]+$/.test(name)&&name!=='.'&&name!=='..';
const signature=stat=>[stat.dev,stat.ino,stat.mode,stat.nlink,stat.size,stat.mtimeNs,stat.ctimeNs].join(':');
const lstat=file=>fs.lstatSync(file,{bigint:true});
function rootPath(input){
 if(typeof input!=='string'||!path.isAbsolute(input)||path.resolve(input)!==input||input==='/'||
   input==='/data'||input.startsWith('/data/'))stop('CUTOVER_OFFLINE_ROOT_REQUIRED');
 let p=path.parse(input).root;
 for(const part of input.slice(p.length).split(path.sep)){
  p=path.join(p,part);if(!lstat(p).isDirectory())stop('CUTOVER_UNSAFE_FILESYSTEM');
 }
 return input;
}
function fileMeta(file){
 const stat=lstat(file);
 if(!stat.isFile()||stat.nlink!==1n)stop('CUTOVER_UNSAFE_FILESYSTEM');
 return stat;
}
function readSafe(file,expected,fn){
 const fd=fs.openSync(file,perms);
 try{
  if(signature(fs.fstatSync(fd,{bigint:true}))!==signature(expected))stop('CUTOVER_SNAPSHOT_CHANGED');
  const result=fn(fd);
  if(signature(fs.fstatSync(fd,{bigint:true}))!==signature(expected)||signature(fileMeta(file))!==signature(expected))
   stop('CUTOVER_SNAPSHOT_CHANGED');
  return result;
 }finally{fs.closeSync(fd);}
}
function jsonFile(file,max){
 const stat=fileMeta(file);if(stat.size>BigInt(max))stop('CUTOVER_METADATA_INVALID');
 return readSafe(file,stat,fd=>{try{return JSON.parse(fs.readFileSync(fd,'utf8'));}catch{stop('CUTOVER_METADATA_INVALID');}});
}
function hashFile(file,stat){
 return readSafe(file,stat,fd=>{
  const hash=createHash('sha256'),buf=Buffer.allocUnsafe(1024*1024);
  for(let n;(n=fs.readSync(fd,buf,0,buf.length,null))>0;)hash.update(buf.subarray(0,n));
  return hash.digest('hex');
 });
}
function inspectLayout(input){
 const root=rootPath(input),rootNames=fs.readdirSync(root).sort();
 if(rootNames.some(n=>/^(?:commercial|database)\.sqlite-(?:wal|shm|journal)$/.test(n)))
  stop('CUTOVER_SQLITE_SIDECAR_PRESENT');
 const database=['database.sqlite','commercial.sqlite'].filter(n=>rootNames.includes(n));
 if(database.length!==1||!rootNames.includes('uploads')||
   rootNames.some(n=>![database[0],'uploads','manifest.json',markerName].includes(n))||
   (database[0]==='database.sqlite'&&!rootNames.includes('manifest.json'))||
   (database[0]==='commercial.sqlite'&&!rootNames.includes(markerName)))stop('CUTOVER_LAYOUT_INVALID');
 const nodes=new Map();
 function walk(relative){
  const absolute=path.join(root,relative),stat=lstat(absolute);
  if(!stat.isDirectory())stop('CUTOVER_UNSAFE_FILESYSTEM');
  nodes.set(relative,{absolute,stat,directory:true});
  for(const name of fs.readdirSync(absolute).sort()){
   if(!nameOk(name))stop('CUTOVER_UNSAFE_FILESYSTEM');
   const key=relative+'/'+name,file=path.join(absolute,name),st=lstat(file);
   if(st.isDirectory())walk(key);
   else nodes.set(key,{absolute:file,stat:fileMeta(file),directory:false});
  }
 }
 walk('uploads');
 const names=[database[0],...rootNames.filter(n=>[markerName,'manifest.json'].includes(n))];
 for(const name of names){const absolute=path.join(root,name);nodes.set(name,{absolute,stat:fileMeta(absolute),directory:false});}
 return {root,rootStat:lstat(root),database:database[0],nodes};
}
function inventories(layout){
 const hashes=new Map();
 for(const [name,node] of layout.nodes)if(!node.directory&&!['manifest.json',markerName].includes(name))
  hashes.set(name,hashFile(node.absolute,node.stat));
 return hashes;
}
function checkManifest(layout,hashes){
 if(!layout.nodes.has('manifest.json'))return;
 const manifest=jsonFile(path.join(layout.root,'manifest.json'),32*1024*1024);
 if(manifest?.version!==1||!Array.isArray(manifest.files)||manifest.files.length!==hashes.size)
  stop('CUTOVER_MANIFEST_INVALID');
 const seen=new Set();
 for(const item of manifest.files){
  const name=item?.path;
  if(seen.has(name)||!hashes.has(name)||!Number.isSafeInteger(item?.bytes)||item.bytes<0||
     BigInt(item.bytes)!==layout.nodes.get(name).stat.size||item.sha256!==hashes.get(name))stop('CUTOVER_MANIFEST_MISMATCH');
  seen.add(name);
 }
}
function checkMarker(layout){
 if(!layout.nodes.has(markerName))return false;
 const marker=jsonFile(path.join(layout.root,markerName),4096);
 if(!marker||Object.keys(markerExpected).some(k=>marker[k]!==markerExpected[k]))stop('CUTOVER_MARKER_INVALID');
 return true;
}
function compareLayout(before,after){
 if(signature(before.rootStat)!==signature(after.rootStat)||before.nodes.size!==after.nodes.size||
   [...before.nodes].some(([n,m])=>signature(m.stat)!==(after.nodes.has(n)?signature(after.nodes.get(n).stat):null)))
  stop('CUTOVER_SNAPSHOT_CHANGED');
}
function inspectSqlite(database){
 // immutable prevents journal writes even for a clean snapshot with a WAL-mode header.
 // Sidecars are independently rejected, and file identity is checked again after this read.
 const uri=pathToFileURL(database);uri.searchParams.set('immutable','1');uri.searchParams.set('mode','ro');
 const db=new DatabaseSync(uri.href,{readOnly:true,enableForeignKeyConstraints:false,allowExtension:false});
 try{
  db.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON;');
  const integral=db.prepare('PRAGMA integrity_check(1)').all().map(row=>Object.values(row)[0]);
  if(integral.length!==1||integral[0]!=='ok')stop('CUTOVER_SQLITE_INTEGRITY_FAILED');
  const actual=new Set(db.prepare("SELECT name FROM sqlite_schema WHERE type='table'").all().map(r=>r.name));
  if(!actual.has('schema_migrations')||Object.values(required).some(n=>!actual.has(n)))stop('CUTOVER_REQUIRED_TABLE_MISSING');
  const version=db.prepare('SELECT MAX(version) AS version FROM schema_migrations').get().version;
  if(version!==requiredSchema)stop('CUTOVER_SCHEMA_VERSION_MISMATCH');
  const rows={};
  for(const [name,table] of Object.entries({...required,...runtime})){
   rows[name]=actual.has(table)?db.prepare('SELECT count(*) AS n FROM '+table).get().n:null;
  }
  if(actual.has('commercial_sct_bindings')&&db.prepare(`SELECT 1 FROM commercial_sct_bindings
    WHERE stripe_mode IS NOT 'live' OR platform_account IS NOT ? LIMIT 1`).get(markerExpected.platformAccount))
   stop('CUTOVER_STRIPE_BINDING_MISMATCH');
  return {version,rows};
 }finally{db.close();}
}

// A match proves that these two offline roots preserve the same bytes and
// required data. It does NOT prove either is current, or authorize a cutover.
export function compareCommercialCutoverSnapshots(source,target){
 try{
  const a=inspectLayout(source),b=inspectLayout(target);
  if(a.root===b.root||a.root.startsWith(b.root+'/')||b.root.startsWith(a.root+'/')||
    (a.rootStat.ino===b.rootStat.ino&&a.rootStat.dev===b.rootStat.dev))stop('CUTOVER_DISTINCT_ROOTS_REQUIRED');
  const aMarker=checkMarker(a),bMarker=checkMarker(b);
  if(!aMarker&&!bMarker)stop('CUTOVER_TRUSTED_MARKER_REQUIRED');
  const ah=inventories(a),bh=inventories(b);
  checkManifest(a,ah);checkManifest(b,bh);
  if(ah.get(a.database)!==bh.get(b.database))stop('CUTOVER_DATABASE_BYTES_MISMATCH');
  const sameUploads=[...a.nodes].filter(([n])=>n==='uploads'||n.startsWith('uploads/'));
  if(sameUploads.length!==[...b.nodes.keys()].filter(n=>n==='uploads'||n.startsWith('uploads/')).length||
    sameUploads.some(([n,m])=>b.nodes.get(n)?.directory!==m.directory||ah.get(n)!==bh.get(n)))
    stop('CUTOVER_UPLOADS_MISMATCH');
  const summary=inspectSqlite(a.nodes.get(a.database).absolute);
  compareLayout(a,inspectLayout(a.root));compareLayout(b,inspectLayout(b.root));
  return {ok:true,schemaVersion:summary.version,rows:summary.rows,
   uploadFileCount:sameUploads.filter(([,metadata])=>!metadata.directory).length};
 }catch(error){
  return {ok:false,code:error instanceof CheckFailure?error.message:'CUTOVER_SNAPSHOT_UNREADABLE'};
 }
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2);
 const result=args.length===2?compareCommercialCutoverSnapshots(...args):{ok:false,code:'CUTOVER_TWO_OFFLINE_ROOTS_REQUIRED'};
 console.log(JSON.stringify(result));
 process.exitCode=result.ok?0:1;
}
