import assert from 'node:assert/strict';

// Run after the public domain is moved, before enabling commercial payments.
const canonical = 'https://rentinorbit.com';

async function read(origin, path) {
  return fetch(origin + path, {
    redirect: 'manual',
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000)
  });
}

async function expectStatus(path, status) {
  const response = await read(canonical, path);
  assert.equal(response.status, status, path);
  return response;
}

const checks = {
  'canonical homepage': async () => {
    const response = await expectStatus('/', 200);
    assert.match(response.headers.get('content-type') ?? '', /text\/html/);
    assert.match(await response.text(), /RentInOrbit/i);
  },
  'www redirect': async () => {
    const path = '/password-reset?lang=lt';
    const response = await read('https://www.rentinorbit.com', path);
    assert.equal(response.status, 308);
    assert.equal(response.headers.get('location'), canonical + path);
  },
  'anonymous account session': async () => {
    const response = await expectStatus('/api/auth/me', 200);
    const session = await response.json();
    assert.equal(session.user, null);
  },
  'public password recovery form': async () => {
    const response = await expectStatus('/password-reset?lang=lt', 200);
    assert.match(await response.text(), /id="resetEmail"/);
  },
  'public password completion form': async () => {
    const response = await expectStatus('/password-reset/complete?lang=lt', 200);
    assert.match(await response.text(), /id="resetPassword"/);
  },
  'invitation page absent': async () => {
    await expectStatus('/__invite', 404);
  },
  'payments disabled during cutover': async () => {
    const response = await expectStatus('/api/config', 200);
    const config = await response.json();
    for (const [field, expected] of Object.entries({
      catalogOnly: false,
      listingIntakeOnly: true,
      stripeConfigured: false,
      demoPaymentsEnabled: false,
      testCardWalletEnabled: false,
      publicConnectV1Onboarding: false,
      stripePublishableKey: ''
    })) {
      assert.ok(config[field] === expected, field);
    }
  }
};

const results = await Promise.allSettled(Object.values(checks).map(check => check()));
for (const [index, result] of results.entries()) {
  const name = Object.keys(checks)[index];
  if (result.status === 'fulfilled') {
    console.log(`PASS ${name}`);
  } else {
    process.exitCode = 1;
    const error = result.reason;
    console.error(`FAIL ${name}${error instanceof assert.AssertionError ? ': ' + error.message : ''}`);
  }
}
