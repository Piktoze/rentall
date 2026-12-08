import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import {inspectCommissionSeries} from './modules/initial-commission-series.js';

test('closed production series readback is read-only and counts only the current Vilnius LIVE series',()=>{
 const db=new Database(':memory:');
 try{
  const now=new Date('2026-12-31T22:01:00Z');
  assert.deepEqual(inspectCommissionSeries({db,now}),{
   year:2027,lastNumber:null,seriesConfirmedUnused:false,documents:null,ledgerPresent:false
  });
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM sqlite_master WHERE type='table'").get().count,0);
  db.exec(`CREATE TABLE commission_series(year INTEGER,last_number INTEGER,approval TEXT);
   CREATE TABLE commission_documents(number TEXT);
   INSERT INTO commission_series VALUES(2026,1,'confirmed_unused'),(2027,2,'confirmed_unused');
   INSERT INTO commission_documents VALUES('RIO-2026-000001'),('TEST-RIO-2027-000001'),('RIO-2027-000001'),('RIO-2027-000002');`);
  assert.deepEqual(inspectCommissionSeries({db,now}),{
   year:2027,lastNumber:2,seriesConfirmedUnused:true,documents:2,ledgerPresent:true
  });
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM commission_documents').get().count,4);
 }finally{db.close();}
});
