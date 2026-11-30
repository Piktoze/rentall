import Stripe from 'stripe';

const platformEvents = new Set([
  'payment_intent.succeeded', 'payment_intent.payment_failed',
  'refund.created', 'refund.updated', 'refund.failed',
  'charge.dispute.created', 'charge.dispute.updated', 'charge.dispute.closed'
]);
const connectEvents = new Set([
  'account.updated', 'account.external_account.updated', 'payout.paid', 'payout.failed'
]);

export function liveWebhookPreflight(env) {
  if (env.RENTINORBIT_LIVE_WEBHOOK_PREFLIGHT !== 'true') return null;
  if (env.RENTINORBIT_STAGING !== 'true' || env.RENTINORBIT_LISTING_INTAKE_ONLY !== 'true' ||
      env.RENTINORBIT_PUBLIC_LISTING_INTAKE === 'true' ||
      env.COMMERCIAL_SCT_RUNTIME_ENABLED !== 'false' ||
      env.CONNECT_ONBOARDING_ONLY_ENABLED !== 'false' ||
      env.COMMISSION_ISSUANCE_ENABLED !== 'false') {
    throw Error('LIVE_WEBHOOK_PREFLIGHT_REQUIRES_PRIVATE_INTAKE');
  }
  const platform = env.STRIPE_LIVE_PREFLIGHT_PLATFORM_SECRET;
  const connect = env.STRIPE_LIVE_PREFLIGHT_CONNECT_SECRET;
  if (platform && connect && platform === connect) throw Error('LIVE_WEBHOOK_PREFLIGHT_DISTINCT_SECRETS_REQUIRED');

  return (req, res) => {
    res.set('Cache-Control', 'no-store');
    for (const [secret, source, events] of [
      [platform, 'platform', platformEvents], [connect, 'connect', connectEvents]
    ]) {
      if (!secret?.startsWith('whsec_')) continue;
      let event;
      try {
        event = Stripe.webhooks.constructEvent(req.body, req.get('Stripe-Signature'), secret);
      } catch {
        continue;
      }
      if (event.livemode !== true || !event.data?.object ||
          Boolean(event.account) !== (source === 'connect') || !events.has(event.type) ||
          !/^evt_[a-zA-Z0-9]+$/.test(event.id ?? '')) return res.sendStatus(400);
      console.info(JSON.stringify({type:'live_webhook_preflight_receipt', source, eventId:event.id, eventType:event.type}));
      return res.json({received:true, preflight:true});
    }
    return res.sendStatus(platform || connect ? 400 : 503);
  };
}
