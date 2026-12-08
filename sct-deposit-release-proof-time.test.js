import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';

test('verified SCT deposit release stamps provider-observed transition without moving it on retry',()=>{
 const source=readFileSync(new URL('./modules/commercial-sct-runtime.js',import.meta.url),'utf8');
 const sql=source.match(/db\.prepare\(`(UPDATE rental_bookings SET security_deposit_status='released',[\s\S]*?)`\)/)?.[1];
 assert.ok(sql,'verified provider release persistence statement');
 const db=new DatabaseSync(':memory:');
 try{
  db.exec('CREATE TABLE rental_bookings (booking_id TEXT PRIMARY KEY, security_deposit_payment_intent_id TEXT, security_deposit_status TEXT, security_deposit_provider_status TEXT, security_deposit_resolved_at TEXT)');
  const pendingAt='2026-12-08T10:00:00.000Z', verifiedAt='2026-12-08T10:05:00.000Z', retryAt='2026-12-08T10:10:00.000Z';
  db.prepare('INSERT INTO rental_bookings VALUES(?,?,?,?,?)').run('synthetic','pi_synthetic','release_pending','requires_capture',pendingAt);
  const write=db.prepare(sql), read=db.prepare('SELECT security_deposit_resolved_at ts, security_deposit_status status, security_deposit_provider_status provider FROM rental_bookings');
  assert.equal(write.run(verifiedAt,verifiedAt,'synthetic','pi_synthetic').changes,1);
  assert.deepEqual({...read.get()},{ts:verifiedAt,status:'released',provider:'canceled'});
  assert.equal(write.run(retryAt,retryAt,'synthetic','pi_synthetic').changes,1);
  assert.equal(read.get().ts,verifiedAt);
 }finally{db.close();}
});
