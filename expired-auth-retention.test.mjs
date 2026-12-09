import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import {sweepExpiredAuth} from './modules/expired-auth-retention.js';

test('auth retention removes only expired rows and keeps batches bounded',()=>{
 const db=new Database(':memory:');
 try{
  db.exec('CREATE TABLE app_sessions(expires_at TEXT); CREATE TABLE app_users(id TEXT); INSERT INTO app_users VALUES (\'keep\')');
  const now=Date.parse('2026-12-09T12:00:00Z');
  const session=db.prepare('INSERT INTO app_sessions VALUES(?)');
  for(let i=0;i<501;i++)session.run('2026-12-09T11:00:00.000Z');
  session.run('2026-12-09T13:00:00.000Z');
  assert.deepEqual(sweepExpiredAuth(db,now),{sessions:500,tokens:0,throttles:0});
  db.exec('CREATE TABLE password_reset_tokens(expires_ms INTEGER); CREATE TABLE password_reset_requests(window_ms INTEGER)');
  const token=db.prepare('INSERT INTO password_reset_tokens VALUES(?)');
  const request=db.prepare('INSERT INTO password_reset_requests VALUES(?)');
  token.run(now);token.run(now+1);request.run(now-86400000);request.run(now-1000);
  assert.deepEqual(sweepExpiredAuth(db,now),{sessions:1,tokens:1,throttles:1});
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM app_sessions').get().n,1);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM password_reset_tokens').get().n,1);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM password_reset_requests').get().n,1);
  assert.deepEqual(db.prepare('SELECT id FROM app_users').all(),[{id:'keep'}]);
 }finally{db.close();}
});
