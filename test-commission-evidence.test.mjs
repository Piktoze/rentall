import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import {testCommissionEvidence} from './modules/test-commission-evidence.js';

const admin = {role: 'admin', userId: 'test-moderator'};
const operatorSandbox = {allowedUser: user => user.userId === admin.userId};
const modes = {operatorSandbox, environment: 'test', stripeMode: 'test', runtimeMode: 'test'};

function request({bookingId = 'booking-a', appUser = admin, ...overrides} = {}) {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(`
      CREATE TABLE commission_documents (booking_id TEXT, kind TEXT, number TEXT, amount_cents INTEGER, snapshot TEXT);
      INSERT INTO commission_documents VALUES
        ('booking-a', 'invoice', 'TEST-RIO-2026-000001', 1500, 'private fixture'),
        ('booking-a', 'credit', 'TEST-RIO-2026-000002', 500, 'private fixture'),
        ('booking-b', 'invoice', 'TEST-RIO-2026-000003', 2000, 'private fixture'),
        ('booking-live', 'invoice', 'RIO-2026-000004', 1500, 'private fixture'),
        ('booking-credit', 'credit', 'TEST-RIO-2026-000005', 500, 'private fixture');
      PRAGMA query_only = ON;
    `);
    const before = db.prepare('SELECT total_changes() AS count').get().count;
    const response = {
      statusCode: 200,
      set(name, value) { this.cacheControl = value; return this; },
      status(code) { this.statusCode = code; return this; },
      end() { return this; },
      json(body) { this.body = {...body}; return this; },
    };
    testCommissionEvidence({db, ...modes, ...overrides})({appUser, params: {bookingId}}, response);
    assert.equal(db.prepare('SELECT total_changes() AS count').get().count, before);
    assert.equal(response.cacheControl, 'private, no-store');
    return [response.statusCode, response.body];
  } finally {
    db.close();
  }
}

test('authorized TEST administrator receives only one invoice and three fields', () => {
  assert.deepEqual(request(), [200, {bookingId: 'booking-a', number: 'TEST-RIO-2026-000001', amountCents: 1500}]);
  assert.deepEqual(request({bookingId: 'booking-b'}), [200, {bookingId: 'booking-b', number: 'TEST-RIO-2026-000003', amountCents: 2000}]);
});

test('rejects suppliers, anonymous callers and administrators outside the sandbox allowlist', () => {
  for (const appUser of [null, {...admin, role: 'supplier'}, {...admin, userId: 'unlisted'}]) {
    assert.deepEqual(request({appUser}), [403, undefined]);
  }
});

test('rejects production, missing sandbox and either LIVE mode', () => {
  for (const context of [{environment: 'production'}, {operatorSandbox: null}, {stripeMode: 'live'}, {runtimeMode: 'live'}]) {
    assert.deepEqual(request(context), [404, undefined]);
  }
});

test('does not disclose other bookings, real numbers or credit notes', () => {
  for (const bookingId of ['missing', 'booking-live', 'booking-credit', '%']) {
    assert.deepEqual(request({bookingId}), [404, undefined]);
  }
});
