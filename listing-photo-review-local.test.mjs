import test from 'node:test';
import { Buffer } from 'node:buffer';

function checkPhotoReview({db,submitListingReview,getFullRentalListing,listPendingListingReviews},decode) {
  function check(ok, label) { if (!ok) throw new Error(label); }
  // Two generated 1x1 RGB PNGs. The listing stores upload paths, not file bytes.
  const files = new Map([
    ['/uploads/fixture-teal.png',decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAAD0lEQVR4AQEEAPv/AADJtwJNAYHQqJS9AAAAAElFTkSuQmCC')],
    ['/uploads/fixture-orange.png',decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAAD0lEQVR4AQEEAPv/AP9mJgPzAYxPf7vUAAAAAElFTkSuQmCC')]
  ]);
  const photos = [...files.keys()];
  const expected = JSON.stringify(photos);
  const owner = 'supplier@example.invalid';
  const submitted = submitListingReview({title:'Synthetic drill',quantity:1,photos},owner);
  const id = submitted.id;
  check(id && submitted.reviewStatus === 'pending_review','submission');
  photos.reverse(); // Mutating the input must not change the stored cover.
  const saved = getFullRentalListing(id);
  const item = db.prepare('SELECT * FROM listing_reviews WHERE listing_id=?').get(id);
  const pending = listPendingListingReviews().filter(row=>row.listingId===id);
  check(item?.status==='pending_review' && item.revision && pending.length===1,'review count/status');
  check(pending[0].revision===item.revision && pending[0].ownerEmail===owner,'revision/owner');
  for (const record of [saved,JSON.parse(item.draft_json),pending[0].listing]) {
    check(record.id===id && record.ownerEmail===owner,'listing identity');
    check(JSON.stringify(record.photos)===expected,'photo order');
    for (const url of record.photos)
      check(files.get(url)?.slice(0,8).join(',')==='137,80,78,71,13,10,26,10','PNG signature');
  }
  check(files.get(saved.photos[0]).join()!==files.get(saved.photos[1]).join(),'distinct PNGs');
}

test('two PNG references survive listing storage and pending moderation in order', async t=>{
  // Run in a dedicated local test process only.
  if (process.env.RAILWAY_PROJECT_ID || process.env.NODE_ENV==='production')
    throw new Error('Local test only');
  const originalEnv = process.env;
  t.after(()=>{process.env=originalEnv;});
  process.env = {NODE_ENV:'test',DB_PATH:':memory:',PRIVATE_TEST_ENABLED:'false'};
  const api = await import('./db.js');
  if (api.databaseRuntime.path!==':memory:') throw new Error('Expected in-memory database');
  t.after(()=>api.db.close());
  checkPhotoReview(api, s=>Buffer.from(s,'base64'));
});
