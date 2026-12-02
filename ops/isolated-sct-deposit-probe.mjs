import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createIsolatedStripeTestClient} from '../modules/isolated-stripe-test-client.js';
import {COMMERCIAL_SANDBOX_PLATFORM} from '../modules/commercial-sct-runtime.js';

assert.equal(process.env.STRIPE_MODE, 'test');
assert.match(process.env.RENTINORBIT_SCT_DEPOSIT_PROBE_ID || '', /^[a-f0-9]{32}$/);
const stripe = createIsolatedStripeTestClient(process.env.STRIPE_SECRET_KEY);
assert.equal((await stripe.accounts.retrieve()).id, COMMERCIAL_SANDBOX_PLATFORM);
assert.equal((await stripe.balance.retrieve()).livemode, false);

const completed = [];
for (const [scenario, captureCents] of [['returned-release', 0], ['cancelled-release', 0], ['partial-claim', 250], ['full-claim', 500]]) {
  const operation = randomUUID();
  const options = action => ({idempotencyKey: `deposit-probe:${operation}:${action}`});
  const payload = {
    amount: 500, currency: 'eur', payment_method_types: ['card'],
    payment_method: 'pm_card_visa', confirm: true, capture_method: 'manual',
    metadata: {purpose: 'security_deposit_sandbox_probe', scenario}
  };
  const authorized = await stripe.paymentIntents.create(payload, options('authorize'));
  try {
    assert.equal(authorized.livemode, false);
    assert.equal(authorized.status, 'requires_capture');
    assert.equal(authorized.amount_received, 0);
    const replay = await stripe.paymentIntents.create(payload, options('authorize'));
    assert.equal(replay.id, authorized.id);
    const current = await stripe.paymentIntents.retrieve(authorized.id, {expand: ['latest_charge']});
    const deadline = current.latest_charge?.payment_method_details?.card?.capture_before;
    assert.ok(Number.isSafeInteger(deadline) && deadline > Math.floor(Date.now() / 1000));
    if (captureCents) {
      const capture = () => stripe.paymentIntents.capture(authorized.id, {amount_to_capture: captureCents}, options('capture'));
      assert.equal((await capture()).status, 'succeeded');
      assert.equal((await capture()).amount_received, captureCents);
    } else {
      const release = () => stripe.paymentIntents.cancel(authorized.id, {}, options('release'));
      assert.equal((await release()).status, 'canceled');
      assert.equal((await release()).status, 'canceled');
    }
    const settled = await stripe.paymentIntents.retrieve(authorized.id);
    assert.equal(settled.livemode, false);
    assert.equal(settled.amount_received, captureCents);
    assert.equal(settled.amount_capturable, 0);
    completed.push({scenario, status: settled.status, capturedCents: captureCents});
  } finally {
    const current = await stripe.paymentIntents.retrieve(authorized.id);
    if (current.status === 'requires_capture') await stripe.paymentIntents.cancel(authorized.id, {}, options('cleanup'));
  }
}
console.log(JSON.stringify({type: 'sct_deposit_provider_probe', completed}));
