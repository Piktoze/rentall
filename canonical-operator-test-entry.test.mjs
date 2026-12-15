import assert from 'node:assert/strict';
import {createServer, request} from 'node:http';
import {once} from 'node:events';
import test from 'node:test';
import {canonicalOperatorTestEntry, ENTRY_PATH, TEST_ORIGIN} from './modules/canonical-operator-test-entry.mjs';

const env={RENTINORBIT_CANONICAL_TEST_ENTRY:'true', NODE_ENV:'production', APP_URL:'https://rentinorbit.com', PUBLIC_BASE_URL:'https://rentinorbit.com', RENTINORBIT_LISTING_INTAKE_ONLY:'true', RENTINORBIT_PUBLIC_LISTING_INTAKE:'true', COMMERCIAL_SCT_RUNTIME_ENABLED:'false', COMMISSION_ISSUANCE_ENABLED:'false', CONNECT_ONBOARDING_ONLY_ENABLED:'false'};
async function probe(overrides, fn){
  const handler=canonicalOperatorTestEntry({...env,...overrides});
  const server=createServer((req,res)=>{
    req.path=req.url.split('?')[0];req.originalUrl=req.url;req.get=name=>req.headers[name.toLowerCase()];
    res.set=(key,value)=>{if(typeof key==='object')for(const [k,v] of Object.entries(key))res.setHeader(k,v);else res.setHeader(key,value);return res;};
    res.sendStatus=status=>{res.statusCode=status;res.end();return res;};
    res.type=()=>res.set('Content-Type','text/html');res.send=body=>res.end(body);
    handler(req,res,()=>res.sendStatus(418));
  });
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const send=(path=ENTRY_PATH,method='GET',host='rentinorbit.com')=>new Promise((resolve,reject)=>{
    const req=request({hostname:'127.0.0.1',port:server.address().port,path,method,headers:{host,cookie:'rentinorbit_session=synthetic-production-secret',authorization:'Bearer synthetic-production-secret','x-forwarded-host':'rentinorbit.com'}},res=>{const chunks=[];res.on('data',x=>chunks.push(x));res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(chunks).toString()}));});req.on('error',reject);req.end();
  });
  try{await fn(send);}finally{await new Promise(resolve=>server.close(resolve));}
}
test('canonical entry is an explicit fixed cross-origin link, not a proxy or login',()=>probe({},async send=>{
  const r=await send();assert.equal(r.status,200);assert.ok(r.body.includes(`href="${TEST_ORIGIN}/" rel="noreferrer noopener"`));assert.ok(!r.body.includes('synthetic-production-secret'));assert.ok(!r.headers['set-cookie']);assert.ok(!r.headers.location);assert.equal(r.headers['referrer-policy'],'no-referrer');assert.equal(r.headers['cache-control'],'private, no-store');assert.ok(r.headers['content-security-policy'].includes("default-src 'none'"));assert.ok(!/<script|<form|<iframe/i.test(r.body));
  assert.equal((await send(ENTRY_PATH,'HEAD')).status,200);
}));
test('no caller-controlled destination, forwarded host, query or write method',()=>probe({},async send=>{
  assert.equal((await send(ENTRY_PATH+'?next=https://evil.example')).status,404);assert.equal((await send(ENTRY_PATH,'GET','evil.example')).status,404);assert.equal((await send(ENTRY_PATH,'POST')).status,405);assert.equal((await send('/api/payments/create-intent','POST')).status,418);assert.equal((await send('/api/stripe/webhook','POST')).status,418);
}));
test('entry fails closed outside explicitly enabled nonfinancial production intake',async()=>{
  for(const overrides of [{RENTINORBIT_CANONICAL_TEST_ENTRY:'false'},{COMMERCIAL_SCT_RUNTIME_ENABLED:'true'},{COMMISSION_ISSUANCE_ENABLED:'true'},{CONNECT_ONBOARDING_ONLY_ENABLED:'true'},{RENTINORBIT_STAGING:'true'},{APP_URL:TEST_ORIGIN},{RENTINORBIT_LISTING_INTAKE_ONLY:'false'}, {RENTINORBIT_PUBLIC_LISTING_INTAKE:'false'}])await probe(overrides,async send=>assert.equal((await send()).status,404));
});
