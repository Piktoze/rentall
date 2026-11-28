import test from 'node:test';
import assert from 'node:assert/strict';
import {bootstrapListingIntakeAdmin} from './modules/listing-intake-admin.js';
test('listing administrator bootstrap refuses missing approval before accessing database or storage',()=>{
 let calls=0;
 const db=new Proxy({}, {get(){calls++;throw Error('unexpected database access');}});
 assert.throws(()=>bootstrapListingIntakeAdmin({db,createAppUser(){calls++;},env:{}}),{code:'LISTING_INTAKE_ADMIN_NOT_APPROVED'});
 assert.equal(calls,0);
});
test('listing administrator bootstrap rejects unapproved environment before touching database',()=>{
 let calls=0;
 const db=new Proxy({}, {get(){calls++;throw Error('unexpected database access');}});
 assert.throws(()=>bootstrapListingIntakeAdmin({db,createAppUser(){calls++;},env:{LISTING_INTAKE_ADMIN_BOOTSTRAP_APPROVED:'true',RENTINORBIT_LISTING_INTAKE_ONLY:'true',RENTINORBIT_STAGING:'false'}}),{code:'LISTING_INTAKE_MODE_INVALID'});
 assert.equal(calls,0);
});
