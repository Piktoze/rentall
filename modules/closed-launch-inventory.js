import {assertLiveCommercialTrader,LIVE_TRADER_REQUIRED} from './commercial-live-trader-gate.js';
import {LIVE_EXPRESS_V1_CONNECT_API} from './connect-readiness.js';

// Aggregate, read-only evidence. Never expose account IDs, emails or key values.
export function closedLaunchInventory(db,env){
 const suppliers=db.prepare("SELECT email FROM app_users WHERE role='supplier'").all();
 let verifiedTraders=0,localV1Candidates=0;
 const findConnection=db.prepare(`SELECT 1 FROM app_users u JOIN stripe_connections c ON c.user_id=u.user_id
  WHERE u.email=? COLLATE NOCASE AND c.user_email=u.email COLLATE NOCASE AND c.connect_api=?
  AND c.transfer_capability_status='active' AND c.requirements_json='[]'
  AND c.stripe_account_id LIKE 'acct_%'`);
 for(const supplier of suppliers){
  try{assertLiveCommercialTrader(db,supplier.email);}
  catch(error){if(error.code===LIVE_TRADER_REQUIRED)continue;throw error;}
  verifiedTraders++;
  if(findConnection.get(supplier.email,LIVE_EXPRESS_V1_CONNECT_API))localV1Candidates++;
 }
 const payments=env.STRIPE_LIVE_PAYMENTS_CANDIDATE_KEY??'',connect=env.STRIPE_LIVE_CONNECT_CANDIDATE_KEY??'';
 return {suppliers:suppliers.length,verifiedTraders,localV1Candidates,
  keyCandidates:{distinctRestrictedLive:/^rk_live_[A-Za-z0-9_-]+$/.test(payments)&&/^rk_live_[A-Za-z0-9_-]+$/.test(connect)&&payments!==connect,
   publishableLive:/^pk_live_[A-Za-z0-9_-]+$/.test(env.STRIPE_LIVE_PUBLISHABLE_CANDIDATE_KEY??'')}};
}
