import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import {closedLaunchInventory} from './modules/closed-launch-inventory.js';

test('closed launch inventory counts verified suppliers with matching v1 bindings and exposes no identifiers',()=>{
 const db=new Database(':memory:');
 try{
  db.exec(`CREATE TABLE app_users(user_id TEXT,email TEXT,role TEXT,marketplace_trader_status TEXT,
    marketplace_trader_declared_at TEXT,marketplace_trader_verified_at TEXT);
   CREATE TABLE marketplace_trader_profiles(user_id TEXT,eu_compliance_certified INTEGER,submitted_at TEXT,verified_at TEXT);
   CREATE TABLE marketplace_trader_review_audit(user_id TEXT,decision TEXT,source_submitted_at TEXT,reviewed_at TEXT);
   CREATE TABLE stripe_connections(user_id TEXT,user_email TEXT,stripe_account_id TEXT,connect_api TEXT,
    transfer_capability_status TEXT,requirements_json TEXT);
   INSERT INTO app_users VALUES('a','fixture@example.test','supplier','trader','2026-01-01','2026-01-03'),
    ('b','unverified@example.test','supplier','trader','2026-01-01','2026-01-03');
   INSERT INTO marketplace_trader_profiles VALUES('a',1,'2026-01-02','2026-01-03');
   INSERT INTO marketplace_trader_review_audit VALUES('a','approved','2026-01-02','2026-01-03');
   INSERT INTO stripe_connections VALUES('a','fixture@example.test','acct_fixture','v1_express_sct_live','active','[]');`);
  const result=closedLaunchInventory(db,{STRIPE_LIVE_PAYMENTS_CANDIDATE_KEY:'rk_live_a',
   STRIPE_LIVE_CONNECT_CANDIDATE_KEY:'rk_live_b',STRIPE_LIVE_PUBLISHABLE_CANDIDATE_KEY:'pk_live_c'});
  assert.deepEqual(result,{suppliers:2,verifiedTraders:1,localV1Candidates:1,
   keyCandidates:{distinctRestrictedLive:true,publishableLive:true}});
  db.prepare("UPDATE stripe_connections SET user_email='other@example.test'").run();
  assert.equal(closedLaunchInventory(db,{}).localV1Candidates,0);
 }finally{db.close();}
});
