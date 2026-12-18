import {lstat,mkdir,open,realpath,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {prepareOneShot} from './one-shot/one-shot.mjs';

async function readMemory(){
  const at=Date.now();
  const [limit,used]=await Promise.all(['memory.max','memory.current'].map(async name=>
    Number((await readFile('/sys/fs/cgroup/'+name,'utf8')).trim())));
  return {limit,used,at,reserve:512*1024*1024};
}

export async function startOnce({db,uploads,coordinator,file,env,root,prepare=prepareOneShot}){
  if(env.RIO_LAUNCH_BACKUP_ONCE!=='true') return;
  if(env.NODE_ENV!=='production'||env.RAILWAY_ENVIRONMENT_NAME!=='production'||
     env.RENTINORBIT_STAGING==='true'||env.RENTINORBIT_LISTING_INTAKE_ONLY!=='true'||
     env.COMMERCIAL_SCT_RUNTIME_ENABLED!=='false'||env.COMMISSION_ISSUANCE_ENABLED!=='false'||
     env.RIO_LAUNCH_SINGLE_WRITER_CONFIRMED!=='true'||
     env.BACKUP_SCHEDULER_ENABLED==='true'||env.ENCRYPTED_BACKUP_SCHEDULER_ENABLED==='true'||
     env.RAILWAY_VOLUME_MOUNT_PATH!==root||!coordinator?.snapshot||!coordinator?.verifyToken||
     file!==join(root,'commercial-v1','commercial.sqlite')||uploads!==join(root,'commercial-v1','uploads'))
    throw Error('LAUNCH_BINDING_INVALID');
  const volume=await lstat(root);
  if(!volume.isDirectory()||await realpath(root)!==root) throw Error('LAUNCH_VOLUME_INVALID');
  for(const [p,isFile] of [[file,true],[uploads,false]]){
    const s=await lstat(p);
    if(s.dev!==volume.dev||await realpath(p)!==p||!(isFile?s.isFile():s.isDirectory()))
      throw Error('LAUNCH_SOURCE_INVALID');
  }
  if(db.prepare('PRAGMA database_list').all().find(r=>r.name==='main')?.file!==file)
    throw Error('LAUNCH_DB_INVALID');
  const dir=join(root,'private-launch-backup');
  await mkdir(dir,{mode:0o700}).catch(e=>{if(e.code!=='EEXIST')throw e});
  const st=await lstat(dir);
  if(!st.isDirectory()||await realpath(dir)!==dir||st.dev!==volume.dev||
     st.uid!==process.getuid()||(st.mode&0o7777)!==0o700)throw Error('LAUNCH_DESTINATION_INVALID');
  const marker=join(dir,'attempted');
  const run=prepare({db,uploads,coordinator,file,output:join(dir,'launch.enc'),
    publicKey:env.ENCRYPTED_BACKUP_PUBLIC_KEY_PEM,expectedFingerprint:env.RIO_LAUNCH_PUBLIC_KEY_SHA256,
    logicalCap:64*1024*1024,encryptedCap:64*1024*1024,readMemory});
  let handle;
  try {handle=await open(marker,'wx',0o600)}
  catch(e){
    if(e.code!=='EEXIST')throw e;
    const m=await lstat(marker);
    if(!m.isFile()||m.uid!==process.getuid()||(m.mode&0o777)!==0o600)throw Error('LAUNCH_MARKER_INVALID');
    return 'already-attempted';
  }
  try {await handle.sync()} finally {await handle.close()}
  for(const path of [dir,root]){
    const d=await open(path,'r');
    try {await d.sync()} finally {await d.close()}
  }
  const proof=await run();
  return {state:'completed',bytes:proof.bytes,sha256:proof.sha256};
}
