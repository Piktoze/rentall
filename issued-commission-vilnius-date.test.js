import test from 'node:test';
import assert from 'node:assert/strict';
import {formatCommissionVilniusDate} from './modules/issued-commission-documents.js';

test('commission PDF calendar dates agree with Vilnius at winter and summer midnight',()=>{
 const examples=[
  ['2026-12-31T21:59:59.999Z','2026-12-31'],
  ['2026-12-31T22:00:00.000Z','2027-01-01'],
  ['2027-06-30T20:59:59.999Z','2027-06-30'],
  ['2027-06-30T21:00:00.000Z','2027-07-01'],
  ['2027-07-01T00:00:00.000+03:00','2027-07-01']
 ];
 for(const [timestamp,date] of examples)assert.equal(formatCommissionVilniusDate(timestamp),date,timestamp);
});
