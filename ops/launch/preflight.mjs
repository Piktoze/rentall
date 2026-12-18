import { lstatSync, realpathSync } from 'node:fs';
const pos = n => typeof n === 'number' && Number.isSafeInteger(n) && n > 0;
const fail = reason => ({ok:false, reason});
function bytes(path, optional=false) {
  try {
    const s = lstatSync(path,{bigint:true});
    if (!s.isFile()) throw new Error('not regular');
    return s.size;
  } catch(e) { if(optional && e.code==='ENOENT') return 0n; throw e; }
}
// Call while holding the same snapshot guard as the subsequent serializer.
// Memory inputs must be measured for the same scope; stale inputs are not accepted.
export function preflight({db,file,logicalCap,limit,used,reserve,at,now=Date.now()}) {
  if (![logicalCap,limit,used,reserve,at,now].every(pos) || at>now || now-at>5000 || used>=limit)
    return fail('MEMORY_INPUT_UNAVAILABLE');
  try {
    bytes(file);
    const main=db.prepare('PRAGMA database_list').all().find(row=>row.name==='main');
    if (!main?.file || realpathSync(main.file)!==realpathSync(file)) return fail('SQLITE_SOURCE_MISMATCH');
    const pageCount=db.prepare('PRAGMA main.page_count').get()?.page_count;
    const pageSize=db.prepare('PRAGMA main.page_size').get()?.page_size;
    if (!pos(pageCount) || !pos(pageSize) || pageSize<512 || pageSize>65536 || (pageSize & (pageSize-1))!==0)
      return fail('SQLITE_METADATA_INVALID');
    const logical=BigInt(pageCount)*BigInt(pageSize);
    const files=bytes(file)+bytes(file+'-wal',true)+bytes(file+'-shm',true)+bytes(file+'-journal',true);
    if (logical>BigInt(logicalCap) || files>BigInt(logicalCap)) return fail('SQLITE_CAP_EXCEEDED');
    // Provisional conservative sizing model, not an observed serialization peak.
    const modeled=(logical>files?logical:files)*4n + BigInt(reserve);
    if (modeled>BigInt(limit)-BigInt(used)) return fail('MEMORY_HEADROOM_LOW');
    return {ok:true,logical:Number(logical),files:Number(files),modeled:Number(modeled)};
  } catch {return fail('METADATA_UNAVAILABLE');}
}
