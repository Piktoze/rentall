import {constants as flags} from 'node:fs';
import {open,lstat,readdir,link,unlink,realpath} from 'node:fs/promises';
import {dirname,join,basename,isAbsolute} from 'node:path';
import {createPublicKey,randomBytes,publicEncrypt,constants,createCipheriv,createHash} from 'node:crypto';
import {pipeline} from 'node:stream/promises';
import {Transform, Writable} from 'node:stream';
import {createGzip} from 'node:zlib';
import {preflight} from '../preflight.mjs';

const MiB=2**20, MAX=64*MiB, FRAME=512;
const sha=b=>createHash('sha256').update(b).digest('hex');
const fail=code=>{throw Object.assign(new Error(code),{code});};
const positive=n=>Number.isSafeInteger(n)&&n>0;
const pad=n=>Buffer.alloc((FRAME-n%FRAME)%FRAME);

function tarHeader(name,n,type='0'){
 const b=Buffer.alloc(FRAME);
 if(!/^(?:database\.sqlite|manifest\.json|uploads\/[A-Za-z0-9._/-]*)$/.test(name)||Buffer.byteLength(name)>100)fail('UNSUPPORTED_ARCHIVE_PATH');
 b.write(name);b.write(type==='5'?'0000700\0':'0000600\0',100);
 b.write('0000000\0',108);b.write('0000000\0',116);b.write(n.toString(8).padStart(11,'0')+'\0',124);
 b.write('00000000000\0',136);b.fill(32,148,156);b[156]=type.charCodeAt(0);b.write('ustar\x00'+'00',257);
 b.write(b.reduce((a,v)=>a+v,0).toString(8).padStart(6,'0')+'\0 ',148);return b;
}

export function prepareOneShot({coordinator,db,file,uploads,output,publicKey,expectedFingerprint,readMemory,logicalCap,encryptedCap=MAX,maxPauseMs=10000}){
 if (![file,uploads,output].every(p=>typeof p==='string'&&isAbsolute(p)) || !/^[a-zA-Z0-9_-]+\.enc$/.test(basename(output)) ||
    !positive(logicalCap)||logicalCap>MAX||!positive(encryptedCap)||encryptedCap>MAX||
    !positive(maxPauseMs)||maxPauseMs>30000||typeof readMemory!=='function')fail('INVALID_BACKUP_BINDING');
 if(typeof publicKey!=='string'||!/^-----BEGIN PUBLIC KEY-----\r?\n[A-Za-z0-9+/=\r\n]+-----END PUBLIC KEY-----\s*$/.test(publicKey))fail('PUBLIC_KEY_ONLY');
 const key=createPublicKey(publicKey);
 if(key.asymmetricKeyType!=='rsa'||key.asymmetricKeyDetails.modulusLength<3072||sha(key.export({format:'der',type:'spki'}))!==expectedFingerprint)fail('BACKUP_KEY_MISMATCH');
 let started=false;
 return async function runOnce(){
  if(started)fail('BACKUP_ALREADY_ATTEMPTED');started=true;
  const parent=dirname(output);
  if(await realpath(parent)!==parent||await realpath(uploads)!==uploads||await realpath(file)!==file)fail('UNSUPPORTED_SYMLINK');
  const target=await lstat(parent), uploadRoot=await lstat(uploads);
  if(!target.isDirectory()||!uploadRoot.isDirectory()||target.uid!==process.getuid()||(target.mode&0o077)!==0||
     parent===uploads||parent.startsWith(uploads+'/')||parent===dirname(file))fail('PRIVATE_OUTPUT_REQUIRED');
  try{await lstat(output);fail('ARCHIVE_ALREADY_EXISTS');}catch(e){if(e.code!=='ENOENT')throw e;}
  return coordinator.snapshot(async token=>{
   const signal=AbortSignal.timeout(maxPauseMs);
   function check(){signal.throwIfAborted();if(!coordinator.verifyToken(token))fail('BACKUP_LEASE_LOST');}
   check();
   const memory=await readMemory();check();
   const bound=preflight({...memory,db,file,logicalCap,now:Date.now()});if(!bound.ok)fail(bound.reason);
   const entries=[];let sourceBytes=bound.logical, nodes=0;
   async function scan(dir,rel=''){
    check();
    const d=await open(dir,flags.O_RDONLY|flags.O_DIRECTORY|flags.O_NOFOLLOW);await d.close();
    for(const entry of await readdir(dir,{withFileTypes:true})){
     check();if(++nodes>2048||!/^[A-Za-z0-9._-]+$/.test(entry.name)||['.','..'].includes(entry.name))fail('UNSUPPORTED_UPLOAD_TREE');
     const p=join(dir,entry.name), r=rel+entry.name;
     if(Buffer.byteLength('uploads/'+r)>99)fail('UNSUPPORTED_ARCHIVE_PATH');
     if(entry.isDirectory())await scan(p,r+'/');
     else if(entry.isFile()){
      const stat=await lstat(p,{bigint:true});
      if(!stat.isFile()||stat.size>BigInt(MAX))fail('UNSUPPORTED_UPLOAD_ENTRY');
      sourceBytes+=Number(stat.size);if(sourceBytes>MAX)fail('SOURCE_CAP_EXCEEDED');
      entries.push({p,r,stat});
     }else fail('UNSUPPORTED_UPLOAD_ENTRY');
    }
   }
   await scan(uploads);
   const measured=preflight({...await readMemory(),db,file,logicalCap,now:Date.now()});check();
   if(!measured.ok)fail(measured.reason);
   if(measured.logical!==bound.logical||measured.files!==bound.files)fail('SOURCE_CHANGED');
   const sql=db.serialize();
   let secret, dest;
   const partial=join(parent,'.'+randomBytes(16).toString('hex')+'.partial');
   function same(a,b){return a.isFile()&&a.dev===b.dev&&a.ino===b.ino&&a.size===b.size&&a.mtimeNs===b.mtimeNs&&a.ctimeNs===b.ctimeNs;}
   try{
    check();if(sql.length!==measured.logical)fail('SQLITE_SIZE_CHANGED');
    secret=randomBytes(32);const iv=randomBytes(12);
    const wrapped=publicEncrypt({key,oaepHash:'sha256',padding:constants.RSA_PKCS1_OAEP_PADDING},secret);
    const meta=Buffer.from(JSON.stringify({version:1,cipher:'aes-256-gcm',wrap:'rsa-oaep-sha256',iv:iv.toString('base64'),wrappedKey:wrapped.toString('base64')}));
    const len=Buffer.alloc(4);len.writeUInt32BE(meta.length);
    const header=Buffer.concat([Buffer.from('RIOBKP1\n'),len,meta]), tagSize=16;
    if(header.length+tagSize>encryptedCap)fail('ENCRYPTED_CAP_EXCEEDED');
    const cipher=createCipheriv('aes-256-gcm',secret,iv);cipher.setAAD(header);
    const digest=createHash('sha256');let encryptedBytes=header.length+tagSize;
    const limiter=new Transform({transform(chunk,_,done){
      if(encryptedBytes+chunk.length>encryptedCap) return done(Object.assign(Error('ENCRYPTED_CAP_EXCEEDED'),{code:'ENCRYPTED_CAP_EXCEEDED'}));
      encryptedBytes+=chunk.length;done(null,chunk);
    }});
    const manifest={version:1,createdAt:new Date().toISOString(),files:[]};
    async function* contents(){
     check();
     manifest.files.push({path:'database.sqlite',bytes:sql.length,sha256:sha(sql)});
     yield tarHeader('database.sqlite',sql.length);yield sql;yield pad(sql.length);
     yield tarHeader('uploads/',0,'5');
     for(const {p,r,stat} of entries){
      check();const f=await open(p,flags.O_RDONLY|flags.O_NOFOLLOW|flags.O_NONBLOCK);
      try{
       const before=await f.stat({bigint:true});
       if(!same(before,stat))fail('SOURCE_CHANGED');
       const name='uploads/'+r, n=Number(stat.size), h=createHash('sha256');
       yield tarHeader(name,n);
       let offset=0;
       while(offset<n){
        check();const b=Buffer.alloc(Math.min(n-offset,65536));const {bytesRead}=await f.read(b,0,b.length,offset);
        if(!bytesRead)fail('SOURCE_CHANGED');
        offset+=bytesRead;const bytes=b.subarray(0,bytesRead);h.update(bytes);yield bytes;
       }
       if(!same(await f.stat({bigint:true}),stat))fail('SOURCE_CHANGED');
       manifest.files.push({path:name,bytes:n,sha256:h.digest('hex')});yield pad(n);
      }finally{await f.close();}
     }
     check();const m=Buffer.from(JSON.stringify(manifest));yield tarHeader('manifest.json',m.length);yield m;yield pad(m.length);yield Buffer.alloc(1024);
    }
    dest=await open(partial,'wx',0o600);
    let offset=0;
    async function write(chunk){
     check();digest.update(chunk);
     for(let i=0;i<chunk.length;){
      const {bytesWritten}=await dest.write(chunk,i,chunk.length-i,offset);
      if(!bytesWritten)fail('BACKUP_WRITE_FAILED');
      i+=bytesWritten;offset+=bytesWritten;
     }
    }
    await write(header);
    await pipeline(contents(),createGzip(),cipher,limiter,new Writable({write(chunk,_,cb){write(chunk).then(()=>cb(),cb);}}),{signal});
    await write(cipher.getAuthTag());
    if(offset!==encryptedBytes)fail('BACKUP_BYTE_MISMATCH');
    await dest.sync();check();
    await link(partial,output);
    return {bytes:encryptedBytes,sha256:digest.digest('hex')};
   }finally{
    secret?.fill(0);sql.fill(0);
    if(dest){try{await dest.close();}finally{await unlink(partial);}}
   }
  },{drainTimeoutMs:maxPauseMs});
 };
}
