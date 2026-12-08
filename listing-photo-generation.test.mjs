import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('./app.js',import.meta.url),'utf8');
const selector="document.getElementById('listingPhotos')?.addEventListener('change'";
const uploadStart=source.indexOf('async function uploadListingPhotos(');
const listenerStart=source.indexOf(selector,uploadStart);
const listenerEnd=source.indexOf('\n});',listenerStart)+4;
const invalidatorStart=source.indexOf('let listingPhotoGeneration=');
const invalidatorEnd=source.indexOf('function closeListingModalAccessible',invalidatorStart);

function setup(){
  const input={dataset:{},files:[],addEventListener(name,fn){assert.equal(name,'change');this.change=fn;}};
  const preview={textContent:'',innerHTML:''};
  const calls=[];
  const context={
    document:{getElementById:id=>id==='listingPhotos'?input:preview},window:{},escapeHtml:String,
    fileToDataUrl:async file=>file,
    apiJson:(path,opts)=>new Promise((resolve,reject)=>calls.push({path,name:JSON.parse(opts.body).fileName,resolve,reject}))
  };
  runInNewContext('let pendingListingPhotoUrls=[];\n'+source.slice(invalidatorStart,invalidatorEnd)+source.slice(uploadStart,listenerEnd)+'\nthis.invalidate=invalidateListingPhotoUpload;this.photos=()=>[...pendingListingPhotoUrls];',context);
  return {input,preview,calls,context,select:(...names)=>{input.files=names.map(name=>({name}));return input.change({target:input});}};
}
const next=()=>new Promise(resolve=>setImmediate(resolve));

test('older file selection cannot populate photos or clear the in-progress guard',async()=>{
  const {input,preview,calls,context,select}=setup();
  const old=select('old-1','old-2'); await next();
  const current=select('new-1','new-2'); await next();
  calls[0].resolve({url:'/uploads/old-1'}); await old;
  assert.equal(input.dataset.uploading,'true');
  assert.equal(context.photos().length,0);
  assert.deepEqual(calls.map(x=>x.name),['old-1','new-1']);
  calls[1].resolve({url:'/uploads/new-1'}); await next();
  calls[2].resolve({url:'/uploads/new-2'}); await current;
  assert.equal(input.dataset.uploading,'false');
  assert.equal(context.photos().join(','),'/uploads/new-1,/uploads/new-2');
  assert.match(preview.innerHTML,/new-1/);
  assert.doesNotMatch(preview.innerHTML,/old-1/);
});

test('closing or resetting the listing ignores stale upload errors',async()=>{
  const {input,preview,calls,context,select}=setup();
  const old=select('old-1','old-2'); await next();
  context.invalidate();
  preview.textContent='Other listing photos';
  calls[0].reject(new Error('old upload failed')); await old;
  assert.equal(input.dataset.uploading,'false');
  assert.equal(preview.textContent,'Other listing photos');
  assert.equal(context.photos().length,0);
  assert.equal(calls.length,1);
  assert.match(source,/function closeListingModalAccessible\(\)\{\s*if\(!listingModal\) return;\s*invalidateListingPhotoUpload\(\)/);
  assert.match(source,/editingListing=null;\s*invalidateListingPhotoUpload\(\);\s*document.getElementById\('listingForm'\).reset\(\)/);
});
