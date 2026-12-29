// Private pilot only. This verifier authenticates an explicitly trusted
// independent reviewer of an authorized Stripe OAuth read, NOT Stripe itself.
// A signed reviewer attestation cannot authorize a booking or payout on its own.
import {createHash,createPublicKey,verify} from 'node:crypto';
import {isProductionListingIntake,isProductionPrivatePilotHost} from './listing-intake-storage.js';

const sha=s=>createHash('sha256').update(s).digest('hex');
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const sku=x=>typeof x==='string'&&/^acct_[A-Za-z0-9]+$/.test(x);
const fail=()=>{throw Object.assign(Error('COMMERCIAL_PRIVATE_REVIEW_REQUIRED'),{code:'COMMERCIAL_PRIVATE_REVIEW_REQUIRED'});};
const decode=(x,max)=>{
 if(typeof x!=='string'||!x.length||x.length>max||!/^[A-Za-z0-9_-]+$/.test(x))fail();
 const b=Buffer.from(x,'base64url');
 if(b.toString('base64url')!==x)fail();
 return b;
};
const duration=10*60*1000;
const table=(db,name)=>Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name));

export function restrictedOwnPlatformCoreReady(a,platform){
 const r=a?.requirements;
 // Missing requirements are expected for own secret/restricted keys and are
 // never interpreted as an empty list. This only rules out explicit conflict.
 return Boolean(a?.id===platform&&(a.object===undefined||a.object==='account')&&
  (a.livemode===undefined||a.livemode===true)&&a.charges_enabled===true&&a.payouts_enabled===true&&
  a.details_submitted===true&&a.capabilities?.card_payments==='active'&&
  (r==null||(typeof r==='object'&&!Array.isArray(r)&&
   ['currently_due','past_due','pending_verification','errors'].every(k=>!Object.hasOwn(r,k)||(Array.isArray(r[k])&&r[k].length===0))&&
   (!Object.hasOwn(r,'disabled_reason')||r.disabled_reason===null))));
}

export function inspectPrivatePilotReviewerProof({env,platform,tupleDigest,renterDigest,now,closed=false,token=env.PRIVATE_PILOT_REVIEWER_PROOF}){
 const checks={enabled:env.PRIVATE_PILOT_REVIEWER_PLATFORM_PROOF_ENABLED==='true',productionScope:false,
  configured:Boolean(token||env.PRIVATE_PILOT_REVIEWER_PUBLIC_KEY||env.PRIVATE_PILOT_REVIEWER_KEY_PIN),
  trustPinMatches:false,signatureValid:false,scopeMatches:false,fresh:false,sourceSummaryClear:false,
  reviewerAttestationValid:false};
 const result={checks,proof:null};
 if(!checks.enabled)return result;
 checks.productionScope=env.NODE_ENV==='production'&&(closed?isProductionListingIntake(env):isProductionPrivatePilotHost(env));
 const pin=env.PRIVATE_PILOT_REVIEWER_KEY_PIN;
 if(!checks.productionScope||!sku(platform)||!digest(tupleDigest)||!digest(renterDigest)||!digest(pin))return result;
 try{
  if(typeof token!=='string'||token.length>4096)fail();
  const parts=token.split('.');
  if(parts.length!==3||parts[0]!=='v1')fail();
  const der=decode(env.PRIVATE_PILOT_REVIEWER_PUBLIC_KEY,128);
  if(der.length!==44||sha(der)!==pin)return result;
  checks.trustPinMatches=true;
  const key=createPublicKey({key:der,format:'der',type:'spki'});
  if(key.asymmetricKeyType!=='ed25519'||!key.export({format:'der',type:'spki'}).equals(der))return result;
  const payload=decode(parts[1],2048),sig=decode(parts[2],128);
  if(sig.length!==64||!verify(null,payload,key,sig))return result;
  checks.signatureValid=true;
  const p=JSON.parse(payload.toString('utf8'));
  if(!Array.isArray(p)||p.length!==9||!payload.equals(Buffer.from(JSON.stringify(p))))return result;
  const [format,account,tuple,renter,verifiedAt,expiresAt,retainedSourceDigest,summary,summaryDigest]=p;
  checks.scopeMatches=format==='rentinorbit-private-pilot-reviewer-2026-v1'&&account===platform&&tuple===tupleDigest&&renter===renterDigest;
  const t=now();
  checks.fresh=Number.isSafeInteger(t)&&Number.isSafeInteger(verifiedAt)&&Number.isSafeInteger(expiresAt)&&
   verifiedAt>=0&&verifiedAt<=t&&t<expiresAt&&expiresAt-verifiedAt<=duration;
  // Signed, PII-free summary. The boolean after Account object type is the
  // authorized LIVE OAuth request context. No manual JSON grants authority.
  const expected=['stripe-oauth-own-account-read-v1',platform,'account',true,true,true,true,'active',[],[],[],[],null];
  checks.sourceSummaryClear=digest(retainedSourceDigest)&&digest(summaryDigest)&&
   sha(JSON.stringify(summary))===summaryDigest&&JSON.stringify(summary)===JSON.stringify(expected);
  checks.reviewerAttestationValid=checks.scopeMatches&&checks.fresh&&checks.sourceSummaryClear;
  if(checks.reviewerAttestationValid)result.proof=Object.freeze({
   token,fingerprint:sha(token),verifiedAt,expiresAt,keyPin:pin,platform,tupleDigest,renterDigest
  });
 }catch{}
 return result;
}

// Validate the exact immutable local pilot scope before any LIVE fallback boot.
// All existing approval flags/refs and runtime pair checks remain mandatory.
export function readPrivatePilotReviewerScope(db,env,platform){
 if(!isProductionPrivatePilotHost(env)||!table(db,'private_sct_pilot_v1'))fail();
 const p=db.prepare('SELECT * FROM private_sct_pilot_v1 WHERE slot=1').get();
 const refs=[p?.operator_ref,p?.provider_ref,p?.review_ref];
 if(!p||p.operator_approved!==1||p.lt_no_iv_sct_allowed!==1||p.distinct_person_verified!==1||
    refs.some(x=>!digest(x))||new Set(refs).size!==3||!Number.isSafeInteger(p.expires_ms)||
    p.platform_id!==platform||p.owner_id!==env.COMMERCIAL_SCT_LIVE_SUPPLIER_USER_ID||
    p.listing_id!==env.COMMERCIAL_SCT_LIVE_LISTING_ID||!sku(p.recipient_id)||p.recipient_id===platform)fail();
 const owner=db.prepare('SELECT user_id,email,role,marketplace_trader_status,marketplace_trader_declared_at FROM app_users WHERE user_id=?').get(p.owner_id);
 const renter=db.prepare('SELECT user_id,email,role FROM app_users WHERE user_id=?').get(p.renter_id);
 const listing=db.prepare('SELECT listing_id,owner_email FROM rental_listings WHERE listing_id=?').get(p.listing_id);
 const map=db.prepare('SELECT account_id,entity_type,connect_api FROM commercial_sct_recipients WHERE email=? COLLATE NOCASE').get(owner?.email??'');
 if(owner?.role!=='supplier'||owner.marketplace_trader_status!=='private'||!owner.marketplace_trader_declared_at||
    renter?.role!=='customer'||owner.user_id===renter.user_id||!owner.email||!renter.email||
    owner.email.trim().toLowerCase()===renter.email.trim().toLowerCase()||
    listing?.owner_email?.toLowerCase()!==owner.email.toLowerCase()||
    map?.account_id!==p.recipient_id||map.entity_type!=='individual'||map.connect_api!=='v1_express_sct_live')fail();
 return {p,tupleDigest:sha(JSON.stringify([p.recipient_id,p.owner_id,p.listing_id])),
  renterDigest:sha(renter.email.trim().toLowerCase()),renterEmail:renter.email};
}

const admissionTable='private_pilot_platform_admission_v1';
export function installPrivatePilotReviewerAdmission(db){
 db.exec(`CREATE TABLE IF NOT EXISTS ${admissionTable}(
  slot INTEGER PRIMARY KEY CHECK(slot=1),booking_id TEXT NOT NULL UNIQUE,
  proof_token TEXT NOT NULL,proof_fingerprint TEXT NOT NULL,admitted_ms INTEGER NOT NULL,
  platform_id TEXT NOT NULL,tuple_digest TEXT NOT NULL,renter_digest TEXT NOT NULL,key_pin TEXT NOT NULL)`);
}

// Admission receipt is recorded only within the SAME transaction as the
// existing one-booking claim. No overwrite/backfill/reuse on later startups.
export function recordPrivatePilotReviewerAdmission(db,{id,scope,proof,now}){
 const t=now();
 if(!db.inTransaction||!proof||!Number.isSafeInteger(t)||t<proof.verifiedAt||t>=proof.expiresAt||
    scope.p.booking_id!==null||t>=scope.p.expires_ms||!id||proof.platform!==scope.p.platform_id||proof.tupleDigest!==scope.tupleDigest||
    proof.renterDigest!==scope.renterDigest)fail();
 if(db.prepare('SELECT booking_id FROM private_sct_pilot_v1 WHERE slot=1').get()?.booking_id!==id)fail();
 db.prepare(`INSERT INTO ${admissionTable} VALUES(?,?,?,?,?,?,?,?,?)`)
  .run(1,id,proof.token,proof.fingerprint,t,scope.p.platform_id,scope.tupleDigest,scope.renterDigest,proof.keyPin);
}

// Reboot after expiry: a previously admitted exact booking may still be
// reconciled, refunded, or paid out via unchanged runtime guards. Recovery
// authorization uses the cryptographically verified proof *at recorded
// admission time*, never treats an expired proof as fresh for checkout.
export function verifyPrivatePilotReviewerRecovery(db,{env,scope,platform,now}){
 const {p,tupleDigest,renterDigest,renterEmail}=scope;
 if(!p.booking_id||!table(db,admissionTable)||!table(db,'commercial_sct_bindings')||!table(db,'commercial_sct_enrollments'))fail();
 const rec=db.prepare(`SELECT * FROM ${admissionTable} WHERE slot=1`).get();
 const b=db.prepare('SELECT booking_id,listing_id,amount_cents,commission_bps,destination,platform_account,stripe_mode FROM commercial_sct_bindings WHERE booking_id=?').get(p.booking_id);
 const e=db.prepare('SELECT booking_id FROM commercial_sct_enrollments WHERE booking_id=?').get(p.booking_id);
 const order=db.prepare('SELECT listing_id,customer_email,order_value,security_deposit_amount,pricing_commission_bps FROM rental_bookings WHERE booking_id=?').get(p.booking_id);
 if(!rec||rec.booking_id!==p.booking_id||rec.platform_id!==platform||rec.tuple_digest!==tupleDigest||
    rec.renter_digest!==renterDigest||rec.key_pin!==env.PRIVATE_PILOT_REVIEWER_KEY_PIN||
    !Number.isSafeInteger(rec.admitted_ms)||rec.admitted_ms>now()||
    !Number.isSafeInteger(p.rent_cents)||p.rent_cents<100||p.rent_cents>200||
    !Number.isSafeInteger(p.deposit_cents)||p.deposit_cents<0||p.deposit_cents>500||
    b?.listing_id!==p.listing_id||b.amount_cents!==p.rent_cents||b.commission_bps!==1500||
    b.destination!==p.recipient_id||b.platform_account!==platform||b.stripe_mode!=='live'||e?.booking_id!==p.booking_id||
    order?.listing_id!==p.listing_id||order.customer_email?.toLowerCase()!==renterEmail.toLowerCase()||
    Number(order.order_value)!==p.rent_cents/100||Number(order.security_deposit_amount)!==p.deposit_cents/100||
    order.pricing_commission_bps!==1500)fail();
 const {proof}=inspectPrivatePilotReviewerProof({env,platform,tupleDigest,renterDigest,now:()=>rec.admitted_ms,token:rec.proof_token});
 if(!proof||proof.fingerprint!==rec.proof_fingerprint)fail();
 return true;
}

export function openPrivatePilotReviewerGuard({db,env,platform,paymentAccount,connectAccount,balanceLive,now=Date.now}){
 if(env.PRIVATE_PILOT_REVIEWER_PLATFORM_PROOF_ENABLED!=='true')fail();
 if(!/^rk_live_[A-Za-z0-9_-]{12,}$/.test(env.STRIPE_SECRET_KEY||'')||
    !/^rk_live_[A-Za-z0-9_-]{12,}$/.test(env.CONNECT_ONBOARDING_SECRET_KEY||'')||
    env.STRIPE_SECRET_KEY===env.CONNECT_ONBOARDING_SECRET_KEY||env.CONNECT_PLATFORM_ACCOUNT_ID!==platform||
    !restrictedOwnPlatformCoreReady(paymentAccount,platform)||!restrictedOwnPlatformCoreReady(connectAccount,platform)||balanceLive!==true)fail();
 const scope=readPrivatePilotReviewerScope(db,env,platform);
 const {proof}=inspectPrivatePilotReviewerProof({env,platform,tupleDigest:scope.tupleDigest,renterDigest:scope.renterDigest,now});
 if(scope.p.booking_id!==null)verifyPrivatePilotReviewerRecovery(db,{env,scope,platform,now});
 else if(!proof||scope.p.expires_ms<=now())fail();
 const fresh=()=>{const t=now();return Boolean(proof&&Number.isSafeInteger(t)&&t>=proof.verifiedAt&&t<proof.expiresAt&&t<scope.p.expires_ms);};
 return Object.freeze({
  assertFresh(){if(!fresh())fail();},
  fresh,
  assertPrivateScope(owner,listingId){if(owner?.user_id!==scope.p.owner_id||owner.marketplace_trader_status!=='private'||listingId!==scope.p.listing_id)fail();},
  admit(id){recordPrivatePilotReviewerAdmission(db,{id,scope,proof,now});}
 });
}
