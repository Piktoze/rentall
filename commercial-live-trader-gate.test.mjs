import assert from 'node:assert/strict';
import test from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {assertLiveCommercialTrader} from './modules/commercial-live-trader-gate.js';
const code='COMMERCIAL_VERIFIED_TRADER_REQUIRED';
function fixture(){
 const db=new DatabaseSync(':memory:');
 db.exec(`CREATE TABLE app_users(user_id TEXT,email TEXT,role TEXT,marketplace_trader_status TEXT,marketplace_trader_declared_at TEXT,marketplace_trader_verified_at TEXT);
 CREATE TABLE marketplace_trader_profiles(user_id TEXT,eu_compliance_certified INTEGER,submitted_at TEXT,verified_at TEXT);
 CREATE TABLE marketplace_trader_review_audit(user_id TEXT,decision TEXT,source_submitted_at TEXT,reviewed_at TEXT);
 INSERT INTO app_users VALUES ('owner','owner@offline.test','supplier','trader','2026-12-01','2026-12-03');
 INSERT INTO marketplace_trader_profiles VALUES ('owner',1,'2026-12-02','2026-12-03');
 INSERT INTO marketplace_trader_review_audit VALUES ('owner','approved','2026-12-02','2026-12-03');`);
 return db;
}
test('paid LIVE trader gate accepts owner-bound review, not another recipient',()=>{
 const db=fixture();
 assert.doesNotThrow(()=>assertLiveCommercialTrader(db,'OWNER@offline.test'));
 assert.throws(()=>assertLiveCommercialTrader(db,'other@offline.test'),{code});
});
for(const cmd of [
 "UPDATE app_users SET marketplace_trader_status='private'",
 "UPDATE app_users SET marketplace_trader_status='undeclared'",
 "UPDATE app_users SET marketplace_trader_verified_at=NULL",
 "UPDATE marketplace_trader_profiles SET submitted_at='2026-12-04'",
 "UPDATE marketplace_trader_profiles SET eu_compliance_certified=0",
 "UPDATE marketplace_trader_review_audit SET user_id='another'",
 "INSERT INTO marketplace_trader_review_audit VALUES ('owner','rejected','2026-12-02','2026-12-04')",
 "UPDATE app_users SET marketplace_trader_declared_at='2026-12-04'"
]) test('paid LIVE trader gate denies: '+cmd,()=>{
 const db=fixture();db.exec(cmd);assert.throws(()=>assertLiveCommercialTrader(db,'owner@offline.test'),{code});
});
