import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import express from 'express';
import {operatorSandboxAccess} from './modules/operator-sandbox-access.js';
import {createOperatorSandboxProxy, operatorInternalRequest} from './modules/operator-sandbox-proxy.mjs';
import {testCommissionEvidence} from './modules/test-commission-evidence.js';

const origin = new URL('https://operator.test');
const moderator = {role: 'admin', email: 'moderator@example.test'};
const supplier = {role: 'supplier', email: 'supplier@example.test'};
const sessions = new Map([
  ['rentinorbit_session=moderator-fixture', moderator],
  ['rentinorbit_session=supplier-fixture', supplier],
  ['rentinorbit_session=unlisted-fixture', {role: 'admin', email: 'unlisted@example.test'}]
]);

async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server.address().port;
}

async function exercise({sandbox = true, environment = 'test', stripeMode = 'test', runtimeMode = 'test'} = {}, check) {
  const db = new DatabaseSync(':memory:');
  const app = express();
  const upstream = createServer(app);
  let proxy;
  try {
    db.exec(`
      CREATE TABLE commission_documents (booking_id TEXT, kind TEXT, number TEXT, amount_cents INTEGER, snapshot TEXT);
      INSERT INTO commission_documents VALUES
        ('booking-a', 'invoice', 'TEST-RIO-2026-000001', 1500, 'private fixture'),
        ('booking-a', 'credit', 'TEST-RIO-2026-000002', 500, 'private fixture'),
        ('booking-other', 'invoice', 'RIO-2026-000003', 1900, 'private fixture'),
        ('booking-other', 'credit', 'TEST-RIO-2026-000004', 300, 'private fixture');
      PRAGMA query_only = ON;
    `);
    const before = db.prepare('SELECT total_changes() AS count').get().count;

    // Stub only session lookup and the route's app-level role middleware.
    // The deployed proxy, hostname guard, identity allowlist and evidence handler
    // are used directly over loopback HTTP. server.js startup is not exercised.
    function sessionUser(req) {
      const user = sessions.get(req.get('cookie'));
      return !operatorSandbox || operatorSandbox.allowedUser(user) ? user : null;
    }
    const operatorSandbox = sandbox ? operatorSandboxAccess({
      env: {
        RENTINORBIT_OPERATOR_SANDBOX: 'true', RENTINORBIT_COMMERCIAL_SANDBOX: 'true',
        NODE_ENV: environment, HOST: '127.0.0.1', APP_URL: origin.origin, PUBLIC_BASE_URL: origin.origin,
        OPERATOR_SANDBOX_SUPPLIER_EMAIL: supplier.email, OPERATOR_SANDBOX_MODERATOR_EMAIL: moderator.email,
        OPERATOR_SANDBOX_CUSTOMER_EMAIL: 'customer@example.test'
      },
      sessionUser, isBrowserAsset: () => false
    }) : null;
    if (operatorSandbox) app.use(operatorSandbox.middleware);
    app.get('/api/admin/rentals/:bookingId/evidence/test-commission', (req, res, next) => {
      const user = sessionUser(req);
      if (!user) return res.sendStatus(401);
      if (user.role !== 'admin') return res.sendStatus(403);
      req.appUser = user;
      next();
    }, testCommissionEvidence({db, operatorSandbox, environment, stripeMode, runtimeMode}));

    const internal = await listen(upstream);
    proxy = createServer(createOperatorSandboxProxy({origin, internal}));
    const port = await listen(proxy);
    const get = (bookingId, session) => operatorInternalRequest({
      origin, internal: port, path: '/api/admin/rentals/' + bookingId + '/evidence/test-commission',
      cookie: session ? 'rentinorbit_session=' + session + '-fixture' : undefined
    });
    await check(get);
    assert.equal(db.prepare('SELECT total_changes() AS count').get().count, before);
  } finally {
    if (proxy?.listening) await new Promise(resolve => proxy.close(resolve));
    if (upstream.listening) await new Promise(resolve => upstream.close(resolve));
    db.close();
  }
}

test('operator proxy forwards only the eligible invoice for an allowed moderator', async () => {
  await exercise({}, async get => {
    const response = await get('booking-a', 'moderator');
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.deepEqual(await response.json(), {bookingId: 'booking-a', number: 'TEST-RIO-2026-000001', amountCents: 1500});
    assert.equal((await get('booking-a')).status, 401);
    assert.equal((await get('booking-a', 'supplier')).status, 403);
    assert.equal((await get('booking-a', 'unlisted')).status, 401);
    assert.equal((await get('booking-other', 'moderator')).status, 404);
    assert.equal((await get('missing', 'moderator')).status, 404);
  });
});

test('evidence stays unavailable over HTTP without sandbox or with either LIVE mode', async () => {
  for (const context of [
    {sandbox: false, environment: 'production'},
    {sandbox: false},
    {stripeMode: 'live'},
    {runtimeMode: 'live'}
  ]) {
    await exercise(context, async get => {
      assert.equal((await get('booking-a', 'moderator')).status, 404);
    });
  }
});
