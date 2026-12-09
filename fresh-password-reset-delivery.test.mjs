import test from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV='test';
process.env.DB_PATH=':memory:';
process.env.PRIVATE_TEST_ENABLED='false';
process.env.PRIVATE_TEST_REQUIRED='false';
for(const key of ['DATABASE_URL','RENTINORBIT_DB_PATH','RAILWAY_VOLUME_MOUNT_PATH','RAILWAY_ENVIRONMENT_ID','RAILWAY_SERVICE_ID','RAILWAY_PROJECT_ID'])delete process.env[key];
const {db,enqueueTransactionalEmail,claimTransactionalEmails}=await import('./db.js');

test('a new recovery request claims only its own fresh row and claims it once',()=>{
 const add=templateKey=>enqueueTransactionalEmail({recipient:'synthetic@example.test',templateKey,subject:'TEST'});
 const stale=add('password_reset');
 db.prepare("UPDATE email_outbox SET created_at=datetime('now','-2 minutes') WHERE id=?").run(stale);
 const unrelated=add('booking_confirmed');
 const otherReset=add('password_reset');
 const fresh=add('password_reset');
 assert.deepEqual(claimTransactionalEmails({passwordResetId:stale}),[]);
 assert.deepEqual(claimTransactionalEmails({passwordResetId:unrelated}),[]);
 const claimed=claimTransactionalEmails({passwordResetId:fresh});
 assert.equal(claimed.length,1);
 assert.equal(claimed[0].id,fresh);
 assert.ok(claimed[0].deliveryIdempotencyKey);
 assert.deepEqual(claimTransactionalEmails({passwordResetId:fresh}),[]);
 for(const id of [stale,unrelated,otherReset]){
  assert.equal(db.prepare('SELECT status FROM email_outbox WHERE id=?').get(id).status,'pending');
 }
});
