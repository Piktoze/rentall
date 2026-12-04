import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const code=readFileSync(new URL('./modules/p3-listing-share.js',import.meta.url),'utf8');
const origin='https://rentinorbit.com';
const window={location:{origin}};
runInNewContext(code,{URL,window,document:{readyState:'loading',addEventListener(){}}});
const {publicUrl,facebookUrl}=window.rioP3ListingShare;

test('canonical sharing strips access credentials and preserves only an approved same-listing path',()=>{
 assert.equal(publicUrl('rio-123','/listing/rio-123/chair?accessToken=secret#reset'),origin+'/listing/rio-123/chair');
 assert.equal(publicUrl('rio-123','https://rentinorbit.com/listing/rio-123/chair?email=private'),origin+'/listing/rio-123/chair');
 for(const path of ['https://elsewhere.test/listing/rio-123/chair','/listing/123/different','/listing/rio-123/segment/segment','/','/?pay=1','https://login:key@rentinorbit.com/listing/rio-123/chair']){
   assert.equal(publicUrl('rio-123',path),origin+'/listing/rio-123');
 }
 for(const ids of ['..','a/b','a%2fb',' <abc> ',''])assert.equal(publicUrl(ids,'/listing/demo'), '');
 assert.equal(publicUrl('rio-123','/listing/rio-123','file:///tmp'),'');
});

test('Facebook opens only the interactive composer with a public listing URL',()=>{
 const publicListing=publicUrl('rio-123','/listing/rio-123/chair?email=private#token');
 const fb=new URL(facebookUrl(publicListing));
 assert.equal(fb.origin,'https://www.facebook.com');
 assert.equal(fb.pathname,'/sharer/sharer.php');
 assert.deepEqual([...fb.searchParams],[['u',origin+'/listing/rio-123/chair']]);
});
