import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import https from 'node:https';
import {DatabaseSync} from 'node:sqlite';
import {createCommercialSctRuntime} from './modules/commercial-sct-runtime.js';
import {createCommercialStripeClient} from './modules/commercial-sct-client.js';

test('Stripe LIVE-shaped runtime starts without any trader; only a verified listing owner can enroll',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rio-traderless-startup-'));
  const platform='acct_syntheticPlatform';
  const file=path.join(root,'commercial.sqlite');
  const sql=new DatabaseSync(file);
  t.after(()=>{sql.close();fs.rmSync(root,{recursive:true,force:true});});
  const noNetwork=()=>{throw Error('Synthetic Stripe rehearsal must not call the network');};
  t.mock.method(http,'request',noNetwork);
  t.mock.method(https,'request',noNetwork);
  fs.writeFileSync(path.join(root,'.rentinorbit-commercial.json'),JSON.stringify({
    version:1,purpose:'fresh-commercial-live',platformAccount:platform,policy:'sct-a-15-85-v1'
  }));
  let inTransaction=false;
  const db={
    name:file, prepare:sql.prepare.bind(sql), exec:sql.exec.bind(sql),
    pragma(value,{simple=false}={}){
      if(simple) return Object.values(sql.prepare('PRAGMA '+value).get())[0];
      sql.exec('PRAGMA '+value);
    },
    get inTransaction(){return inTransaction;},
    transaction(fn){return {immediate(){
      assert.equal(inTransaction,true);
      sql.exec('SAVEPOINT nested');
      try{const value=fn();sql.exec('RELEASE nested');return value;}
      catch(error){sql.exec('ROLLBACK TO nested; RELEASE nested');throw error;}
    }}; }
  };
  sql.exec(`CREATE TABLE rental_bookings(booking_id TEXT PRIMARY KEY,listing_id TEXT,
    created_at TEXT,status TEXT,payment_status TEXT,stripe_payment_intent_id TEXT,
    security_deposit_amount INTEGER,order_value INTEGER,pricing_commission_bps INTEGER);
    CREATE TABLE rental_listings(listing_id TEXT PRIMARY KEY,owner_email TEXT);
    CREATE TABLE app_users(user_id TEXT PRIMARY KEY,email TEXT,role TEXT,marketplace_trader_status TEXT,
    marketplace_trader_declared_at TEXT,marketplace_trader_verified_at TEXT);
    CREATE TABLE marketplace_trader_profiles(user_id TEXT,eu_compliance_certified INTEGER,submitted_at TEXT,verified_at TEXT);
    CREATE TABLE marketplace_trader_review_audit(user_id TEXT,decision TEXT,source_submitted_at TEXT,reviewed_at TEXT);`);
  const key='sk_live_synthetic_no_network';
  const stripe=createCommercialStripeClient(key);
  let platformReads=0,balanceReads=0;
  stripe.accounts.retrieve=async()=>{platformReads++;return {id:platform,charges_enabled:true,payouts_enabled:true,
    details_submitted:true,capabilities:{card_payments:'active'},requirements:{currently_due:[],past_due:[]}};};
  stripe.balance.retrieve=async()=>{balanceReads++;return {livemode:true};};
  const svc=await createCommercialSctRuntime({db,stripe,env:{
    NODE_ENV:'test',STRIPE_MODE:'live',COMMERCIAL_SCT_RUNTIME_ENABLED:'true',
    COMMERCIAL_SCT_LIVE_DEPOSIT_APPROVED:'true',COMMERCIAL_SCT_POLICY_VERSION:'sct-a-15-85-v1',
    COMMERCIAL_STRIPE_PLATFORM_ACCOUNT_ID:platform,COMMERCIAL_SCT_STORAGE_ROOT:root,
    STRIPE_SECRET_KEY:key,SCT_STRIPE_FEE_PAYER:'platform'
  }});
  assert.equal(svc.mode,'live');
  assert.equal(svc.depositEnabled,true);
  assert.deepEqual([platformReads,balanceReads],[1,1]);
  assert.equal(sql.prepare('SELECT count(*) AS total FROM app_users').get().total,0);
  assert.equal(sql.prepare('SELECT count(*) AS total FROM commercial_sct_recipients').get().total,0);

  const createdAt=new Date().toISOString();
  for(const [id,status] of [['private','private'],['pending','trader'],['approved','trader']]){
    const email=id+'@offline.test';
    sql.prepare("INSERT INTO app_users VALUES (?,?,'supplier',?,'2026-01-01',?)")
      .run(id,email,status,id==='approved'?'2026-01-03':null);
    sql.prepare('INSERT INTO rental_listings VALUES (?,?)').run(id,email);
    sql.prepare("INSERT INTO rental_bookings VALUES (?,?,?,'pending','unpaid',NULL,0,100,1500)")
      .run('RB-'+id,id,createdAt);
    // Deliberately seed provider-ready mappings: recipient mapping alone must never pass the trader gate.
    sql.prepare("INSERT INTO commercial_sct_recipients VALUES (?,?,'individual','v2_recipient_sct_live')")
      .run(email,'acct_synthetic'+id);
  }
  sql.exec(`INSERT INTO marketplace_trader_profiles VALUES ('approved',1,'2026-01-02','2026-01-03');
    INSERT INTO marketplace_trader_review_audit VALUES ('approved','approved','2026-01-02','2026-01-03');`);
  function enroll(bookingId,ownerId){
    sql.exec('BEGIN IMMEDIATE');
    inTransaction=true;
    try{
      svc.enrollNewBooking('RB-'+bookingId,ownerId+'@offline.test');
      sql.exec('COMMIT');
    }catch(error){sql.exec('ROLLBACK');throw error;}
    finally{inTransaction=false;}
  }
  for(const id of ['private','pending']){
    assert.throws(()=>enroll(id,id),{code:'COMMERCIAL_VERIFIED_TRADER_REQUIRED'});
    assert.equal(svc.owned('RB-'+id),false);
  }
  assert.throws(()=>enroll('private','approved'),{code:'COMMERCIAL_AUTHENTICATED_RECIPIENT_BINDING_REQUIRED'});
  enroll('approved','approved');
  assert.equal(svc.owned('RB-approved'),true);
  assert.equal(sql.prepare('SELECT count(*) AS total FROM commercial_sct_bindings').get().total,1);
  assert.equal(sql.prepare('SELECT count(*) AS total FROM commercial_sct_commands').get().total,0);
});
