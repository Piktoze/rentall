import assert from 'node:assert/strict';
import {createServer, request} from 'node:http';
import {once} from 'node:events';
import {createHmac} from 'node:crypto';
import test from 'node:test';
import {frozenCatalogRequestAllowed} from './modules/commercial-cutover-freeze.js';
import {createOperatorSandboxProxy, operatorInternalRequest} from './modules/operator-sandbox-proxy.mjs';

test('frozen catalog explains the observed Stripe TEST 503',()=>{
  assert.equal(frozenCatalogRequestAllowed('POST','/api/stripe/webhook/operator'),false);
  assert.equal(frozenCatalogRequestAllowed('POST','/api/stripe/webhook'),false);
});

const origin = new URL('https://rentall-staging.up.railway.app');
const secret = 'synthetic-test-secret';
const payload = Buffer.from('{"id":"evt_test","object":"event","livemode":false}\n');
const signature = body => 't=123,v1=' + createHmac('sha256', secret).update('123.').update(body).digest('hex');
const listen = async server => {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server.address().port;
};
const close = server => new Promise(resolve => server.close(resolve));
function send(port, path, {method='POST', host=origin.host, body=payload, sig=signature(body)}={}) {
  return new Promise((resolve,reject) => {
    const req=request({hostname:'127.0.0.1',port,path,method,headers:{host,'content-type':'application/json','content-length':body.length,'stripe-signature':sig,'x-forwarded-host':'rentinorbit.com','forwarded':'host=rentinorbit.com'}}, res => {
      res.resume(); res.on('end',()=>resolve(res.statusCode));
    });
    req.on('error',reject); req.end(body);
  });
}

test('real loopback HTTP proxy forwards exact raw signed payload; rejects public aliases and spoofed hosts', async () => {
  const received=[];
  const upstream=createServer(async (req,res)=>{
    const chunks=[]; for await (const chunk of req) chunks.push(chunk);
    const body=Buffer.concat(chunks);
    received.push({path:req.url,headers:req.headers,body});
    if(req.url==='/api/stripe/webhook') return res.writeHead(req.headers['stripe-signature']===signature(body)?200:400).end();
    res.writeHead(401).end();
  });
  const internal=await listen(upstream);
  const proxy=createServer(createOperatorSandboxProxy({origin,internal}));
  const port=await listen(proxy);
  try {
    assert.equal(await send(port,'/api/stripe/webhook/operator'),200);
    assert.equal(received[0].path,'/api/stripe/webhook');
    assert.deepEqual(received[0].body,payload);
    assert.equal(received[0].headers['stripe-signature'],signature(payload));
    assert.equal(received[0].headers['x-forwarded-host'],undefined);
    assert.equal(received[0].headers.forwarded,undefined);
    assert.equal(await send(port,'/api/stripe/webhook/operator',{sig:'invalid'}),400);
    for(const path of ['/api/stripe/webhook','/API/STRIPE/WEBHOOK/','/api/stripe/webhook?x=1']) assert.equal(await send(port,path),421);
    for(const path of ['/api/stripe/webhook/operator/','/API/STRIPE/WEBHOOK/OPERATOR','/api/stripe/webhook/operator?x=1']) assert.equal(await send(port,path),404);
    assert.equal(await send(port,'/api/stripe/webhook/operator',{method:'GET',body:Buffer.alloc(0)}),404);
    assert.equal(await send(port,'/api/stripe/webhook/operator',{host:'rentinorbit.com'}),421);
    assert.equal(received.length,2);
    assert.equal(await send(port,'/api/listings',{method:'GET',body:Buffer.alloc(0)}),401);
  } finally {await close(proxy);await close(upstream);}
});

test('proxy returns 503 when isolated upstream is not listening',async()=>{
  const unavailable=createServer(); const internal=await listen(unavailable); await close(unavailable);
  const proxy=createServer(createOperatorSandboxProxy({origin,internal})); const port=await listen(proxy);
  try {assert.equal(await send(port,'/api/stripe/webhook/operator'),503);} finally {await close(proxy);}
});

test('Railway health hostname can only reach the health probe',async()=>{
  const seen=[];
  const upstream=createServer((req,res)=>{
    seen.push([req.method,req.url,req.headers.host]);
    res.writeHead(req.url==='/healthz'&&req.headers.host===origin.host?200:400).end();
  });
  const internal=await listen(upstream);
  const proxy=createServer(createOperatorSandboxProxy({origin,internal}));
  const port=await listen(proxy);
  const host='healthcheck.railway.app';
  try {
    assert.equal(await send(port,'/healthz',{host,method:'GET',body:Buffer.alloc(0)}),200);
    assert.equal(await send(port,'/healthz',{host,method:'HEAD',body:Buffer.alloc(0)}),200);
    assert.equal(await send(port,'/healthz',{host}),421);
    assert.equal(await send(port,'/healthz?x=1',{host,method:'GET',body:Buffer.alloc(0)}),421);
    assert.equal(await send(port,'/api/stripe/webhook/operator',{host}),421);
    assert.equal(await send(port,'/api/listings',{host,method:'GET',body:Buffer.alloc(0)}),421);
    assert.deepEqual(seen,[['GET','/healthz',origin.host],['HEAD','/healthz',origin.host]]);
  } finally {await close(proxy);await close(upstream);}
});

test('operator startup loopback calls preserve Host, Origin, body and session cookie',async()=>{
  const seen=[];
  const server=createServer(async(req,res)=>{
    const chunks=[];for await(const chunk of req)chunks.push(chunk);
    seen.push({host:req.headers.host,origin:req.headers.origin,path:req.url,method:req.method,
      body:Buffer.concat(chunks).toString('utf8'),cookie:req.headers.cookie});
    if(req.headers.host!==origin.host)return res.writeHead(421).end();
    if(req.url==='/healthz')return res.writeHead(200).end('{"ok":true}');
    if(req.url==='/api/auth/login')return res.writeHead(200,{'set-cookie':'rentinorbit_session=synthetic; Path=/; Secure'}).end('{"user":{"role":"admin"}}');
    return res.writeHead(401).end();
  });
  const internal=await listen(server);
  const call=(path,data,cookie)=>operatorInternalRequest({origin,internal,path,data,cookie});
  try {
    assert.equal((await call('/healthz')).ok,true);
    const login=await call('/api/auth/login',{email:'synthetic@example.test',password:'synthetic'});
    assert.equal((await login.json()).user.role,'admin');
    const cookie=login.headers.get('set-cookie').split(';')[0];
    assert.equal(await call('/api/listings',undefined,cookie).then(r=>r.status),401);
    assert.deepEqual(seen.map(x=>x.host),[origin.host,origin.host,origin.host]);
    assert.deepEqual(seen.map(x=>x.origin),[origin.origin,origin.origin,origin.origin]);
    assert.equal(seen[1].method,'POST');
    assert.deepEqual(JSON.parse(seen[1].body),{email:'synthetic@example.test',password:'synthetic'});
    assert.equal(seen[2].cookie,'rentinorbit_session=synthetic');
  } finally {await close(server);}
});
