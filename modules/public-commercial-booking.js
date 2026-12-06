import {assertLiveCommercialTrader} from './commercial-live-trader-gate.js';
import {LIVE_EXPRESS_V1_CONNECT_API} from './connect-readiness.js';

// A conservative display hint, never a financial authorization. No remote reads or writes.
// The booking/payment endpoints still perform their own fresh eligibility/provider checks.
export function listingBookingActionAvailable({
 db,listing,catalogOnly,listingIntakeOnly,onboardingOnly,providerMode,commercialRuntime,readListingRisk
}){
 if(!listing||catalogOnly||listingIntakeOnly||onboardingOnly)return false;
 if(commercialRuntime?.mode!=='live')return providerMode!=='live';
 if(!listing.ownerEmail||listing.bookingMode==='instant'||
    (Number(listing.deposit)>0&&!commercialRuntime.depositEnabled))return false;
 try{
  assertLiveCommercialTrader(db,listing.ownerEmail);
  const recipient=commercialRuntime.newBookingRecipient(listing.ownerEmail);
  if(!recipient?.account_id)return false;
  if(recipient.connect_api===LIVE_EXPRESS_V1_CONNECT_API){
   const state=db.prepare(`SELECT 1 FROM connect_v1_readiness r
    JOIN stripe_connections c ON c.stripe_account_id=r.account_id AND c.user_id=r.user_id
    JOIN connect_v1_verified_events e ON e.event_id=r.event_id AND e.account_id=r.account_id AND e.user_id=r.user_id
    WHERE r.account_id=? AND c.user_email=? COLLATE NOCASE AND c.connect_api=?
      AND r.recipient_transfers_ready=1 AND r.bank_payouts_ready=1`).get(recipient.account_id,listing.ownerEmail,LIVE_EXPRESS_V1_CONNECT_API);
   if(!state)return false;
  }
  const risk=readListingRisk(listing.id,listing.ownerEmail);
  return Boolean(risk?.revision&&risk.currentDeclarations?.length);
 }catch{
  return false;
 }
}
