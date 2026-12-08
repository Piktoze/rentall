import test from 'node:test';
import assert from 'node:assert/strict';
import {fullPlatformPolicy} from './modules/full-platform-policy.js';

function retentionText(env){
 const page=fullPlatformPolicy({sections:[]},{key:'privacy',lang:'lt',env});
 return page.sections.find(([heading])=>heading==='Saugojimas pagal esamą režimą')[1].join(' ');
}

const coordinated={ENCRYPTED_BACKUP_SCHEDULER_ENABLED:'true'};

test('coordinated copy schedule without automatic retention makes no cleanup promise',()=>{
 const copy=retentionText({...coordinated,ENCRYPTED_BACKUP_RETENTION_ENABLED:'false'});
 assert.match(copy,/planuojama kas 6 valandas/);
 assert.match(copy,/automatiškai senesnių kopijų netrina/);
 assert.doesNotMatch(copy,/28 naujausių|7 dienų kopijos/);
});

test('missing or malformed retention configuration does not advertise cleanup',()=>{
 for(const env of [coordinated,{...coordinated,ENCRYPTED_BACKUP_RETENTION_ENABLED:'invalid'}]){
  const copy=retentionText(env);
  assert.match(copy,/automatinio kopijų šalinimo taisyklė nepatvirtinta/);
  assert.doesNotMatch(copy,/28 naujausių|7 dienų kopijos/);
 }
});

test('explicit enabled retention preserves the existing cleanup wording',()=>{
 const copy=retentionText({...coordinated,ENCRYPTED_BACKUP_RETENTION_ENABLED:'true'});
 assert.match(copy,/28 naujausių/);
 assert.match(copy,/7 dienų kopijos/);
});

test('coordinated schedule text is absent when off and in private TEST',()=>{
 for(const env of [{},{...coordinated,PRIVATE_TEST_ENABLED:'true'}]){
  const copy=retentionText(env);
  assert.doesNotMatch(copy,/planuojama kas 6 valandas|senesnių kopijų netrina|28 naujausių/);
 }
});
