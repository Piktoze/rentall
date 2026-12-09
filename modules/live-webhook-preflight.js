import Stripe from 'stripe';
import {isProductionListingIntake} from './listing-intake-storage.js';

const platformEvents = new Set([
  'payment_intent.succeeded', 'payment_intent.payment_failed', 'payment_intent.canceled',
  'refund.created', 'refund.updated', 'refund.failed',
  'charge.dispute.created', 'charge.dispute.updated', 'charge.dispute.closed', 'transfer.reversed'
]);
const connectEvents = new Set([
  'account.updated', 'account.external_account.updated', 'payout.paid', 'payout.failed'
]);

export function productionWebhookCutover(env) {
  return env.RENTINORBIT_LIVE_WEBHOOK_PREFLIGHT === 'true' && isProductionListingIntake(env);
}

export function liveWebhookPreflight(env, {record} = {}) {
  if (env.RENTINORBIT_LIVE_WEBHOOK_PREFLIGHT !== 'true') return null;
  const cutover = productionWebhookCutover(env);
  if ((!cutover && env.RENTINORBIT_STAGING !== 'true') || env.RENTINORBIT_LISTING_INTAKE_ONLY !== 'true' ||
      env.COMMERCIAL_SCT_RUNTIME_ENABLED !== 'false' ||
      env.CONNECT_ONBOARDING_ONLY_ENABLED !== 'false' ||
      env.COMMISSION_ISSUANCE_ENABLED !== 'false') {
    throw Error('LIVE_WEBHOOK_PREFLIGHT_REQUIRES_NONFINANCIAL_INTAKE');
  }
  const platform = cutover ? env.STRIPE_WEBHOOK_SECRET : env.STRIPE_LIVE_PREFLIGHT_PLATFORM_SECRET;
  const connect = cutover ? env.STRIPE_CONNECT_WEBHOOK_SECRET : env.STRIPE_LIVE_PREFLIGHT_CONNECT_SECRET;
  if (cutover && (![platform,connect].every(secret=>/^whsec_[A-Za-z0-9_-]{12,}$/.test(secret??'')) || typeof record!=='function'))
    throw Error('LIVE_WEBHOOK_CUTOVER_CONFIG_REQUIRED');
  if (platform && connect && platform === connect) throw Error('LIVE_WEBHOOK_PREFLIGHT_DISTINCT_SECRETS_REQUIRED');

  return async (req, res) => {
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
      if (cutover) {
        try {
          const duplicate=await record(source,event.id,event.type);
          return res.json({received:true,preflight:true,duplicate});
        } catch {
          return res.sendStatus(503);
        }
      }
      console.info(JSON.stringify({type:'live_webhook_preflight_receipt', source, eventId:event.id, eventType:event.type}));
      return res.json({received:true, preflight:true});
    }
    return res.sendStatus(platform || connect ? 400 : 503);
  };
}

export function createCutoverReceiptStore(db){
  db.pragma('synchronous = FULL');
  db.exec(`CREATE TABLE IF NOT EXISTS commercial_cutover_webhook_receipts (
    source TEXT NOT NULL, event_id TEXT NOT NULL, event_type TEXT NOT NULL,
    received_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY(source,event_id))`);
  const select=db.prepare('SELECT event_type FROM commercial_cutover_webhook_receipts WHERE source=? AND event_id=?');
  const insert=db.prepare('INSERT INTO commercial_cutover_webhook_receipts(source,event_id,event_type) VALUES(?,?,?)');
  const transaction=db.transaction((source,id,type)=>{
    const prior=select.get(source,id);
    if(prior){
      if(prior.event_type!==type)throw Error('WEBHOOK_EVENT_ID_CONFLICT');
      return true;
    }
    insert.run(source,id,type);
    return false;
  });
  return (source,id,type)=>transaction.immediate(source,id,type);
}
