import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {frozenCatalogRequestAllowed} from './modules/commercial-cutover-freeze.js';

const source=fs.readFileSync(new URL('./ops/railway-operator-sandbox.mjs',import.meta.url),'utf8');

test('frozen catalog explains the observed Stripe TEST 503',()=>{
  assert.equal(frozenCatalogRequestAllowed('POST','/api/stripe/webhook/operator'),false);
  assert.equal(frozenCatalogRequestAllowed('POST','/api/stripe/webhook'),false);
});

test('isolated operator proxy exposes only the dedicated webhook path and forwards it internally',()=>{
  assert.match(source,/pathname === '\/api\/stripe\/webhook'/,
    'the public ordinary webhook path must not be forwarded by the operator proxy');
  assert.match(source,/req\.url === '\/api\/stripe\/webhook\/operator' \? '\/api\/stripe\/webhook' : req\.url/,
    'the configured Stripe operator endpoint must reach the signed internal webhook handler');
  assert.match(source,/hostname:'127\.0\.0\.1', port:internal/,
    'the TEST application must remain loopback-only behind the proxy');
});
