import test from 'node:test';
import assert from 'node:assert/strict';
import {commercialRentalEnd} from './modules/commercial-sct-runtime.js';

test('commercial rental ends at 23:59:59 Vilnius time on both sides of daylight saving transitions',()=>{
 for(const [date,utc] of [
  ['2026-03-28','2026-03-28T21:59:59Z'],
  ['2026-03-29','2026-03-29T20:59:59Z'],
  ['2026-10-24','2026-10-24T20:59:59Z'],
  ['2026-10-25','2026-10-25T21:59:59Z']
 ])assert.equal(commercialRentalEnd(date),Date.parse(utc));
 assert.ok(Number.isNaN(commercialRentalEnd('2026-02-30')));
});
