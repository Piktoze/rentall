import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import {notifyLateRentalReturns,rentalReturnOverdue} from './modules/late-rental-return.js';

test('Vilnius end date and physical return determine overdue status',()=>{
 const booking={status:'active',endDate:'2026-03-29'};
 assert.equal(rentalReturnOverdue(booking,new Date('2026-03-29T20:59:59Z')),false);
 assert.equal(rentalReturnOverdue(booking,new Date('2026-03-29T21:00:00Z')),true);
 assert.equal(rentalReturnOverdue({...booking,status:'returned'},new Date('2026-03-30T00:00:00Z')),false);
});

test('one notification per party and only for active overdue rentals',()=>{
 const db=new Database(':memory:');
 try{
  db.exec(`CREATE TABLE rental_bookings(booking_id,customer_email,listing_id,status,end_date);
   CREATE TABLE rental_listings(listing_id,owner_email);
   CREATE TABLE rental_notifications(unique_key PRIMARY KEY,audience);
   INSERT INTO rental_listings VALUES('item','supplier@example.test');
   INSERT INTO rental_bookings VALUES
    ('late','customer@example.test','item','active','2026-12-07'),
    ('returned','customer@example.test','item','returned','2026-12-07'),
    ('due-today','customer@example.test','item','active','2026-12-08');`);
  const notify=({uniqueKey,audience})=>db.prepare('INSERT OR IGNORE INTO rental_notifications VALUES(?,?)').run(uniqueKey,audience);
  const options={db,notify,now:new Date('2026-12-08T10:00:00Z')};
  assert.equal(notifyLateRentalReturns(options),1);
  assert.equal(notifyLateRentalReturns(options),0);
  assert.deepEqual(db.prepare('SELECT unique_key FROM rental_notifications ORDER BY unique_key').pluck().all(),[
   'late-return:late:customer','late-return:late:supplier'
  ]);
 }finally{db.close();}
});
