// Sweep only expired credentials and the existing 24-hour reset throttle.
export function sweepExpiredAuth(db,now=Date.now()){
 const iso=new Date(now).toISOString();
 const tables=new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('app_sessions','password_reset_tokens','password_reset_requests')").all().map(row=>row.name));
 return db.transaction(()=>{
  const remove=(table,column,cutoff)=>tables.has(table)?db.prepare(
   `DELETE FROM ${table} WHERE rowid IN (SELECT rowid FROM ${table} WHERE ${column}<=? ORDER BY ${column} LIMIT 500)`
  ).run(cutoff).changes:0;
  return {sessions:remove('app_sessions','expires_at',iso),
   tokens:remove('password_reset_tokens','expires_ms',now),
   throttles:remove('password_reset_requests','window_ms',now-86400000)};
 }).immediate();
}
