// Trusted, manually reviewed evidence only. No HTTP writer, automatic creation or
// provisioning. Missing table/row fails closed. Never accept these facts from checkout.
// A reviewer must independently verify a distinct natural person (including aliases),
// an actual listing, and provider permission for this LT no-IV use of this SCT account.
// References are SHA-256 fingerprints of retained decisions, not identity documents.
// Schema contract only, never executed by the app:
// CREATE TABLE private_sct_pilot_v1(slot INTEGER PRIMARY KEY CHECK(slot=1),
//   owner_id TEXT,listing_id TEXT,platform_id TEXT,recipient_id TEXT,renter_id TEXT,
//   operator_approved INTEGER,lt_no_iv_sct_allowed INTEGER,distinct_person_verified INTEGER,
//   operator_ref TEXT,provider_ref TEXT,review_ref TEXT,expires_ms INTEGER,
//   booking_id TEXT UNIQUE,rent_cents INTEGER,deposit_cents INTEGER);
export function checkPrivatePilot(p,owner,renter,ctx){
 const deny=()=>{throw Object.assign(Error('COMMERCIAL_LIVE_PAIR_REQUIRED'),{code:'COMMERCIAL_LIVE_PAIR_REQUIRED'});};
 const refs=[p?.operator_ref,p?.provider_ref,p?.review_ref];
 if(!p||p.slot!==1||p.operator_approved!==1||p.lt_no_iv_sct_allowed!==1||p.distinct_person_verified!==1||
    refs.some(x=>typeof x!=='string'||!/^[a-f0-9]{64}$/.test(x))||new Set(refs).size!==3||
    !Number.isSafeInteger(p.expires_ms)||!Number.isSafeInteger(ctx.now)||ctx.now>=p.expires_ms||
    !owner?.user_id||owner.role!=='supplier'||owner.marketplace_trader_status!=='private'||!owner.marketplace_trader_declared_at||
    !renter?.user_id||renter.role!=='customer'||owner.user_id===renter.user_id||
    !owner.email||!renter.email||owner.email.trim().toLowerCase()===renter.email.trim().toLowerCase()||
    p.owner_id!==owner.user_id||p.renter_id!==renter.user_id||p.listing_id!==ctx.listingId||
    !ctx.platform||ctx.platform!==p.platform_id||ctx.destination!==p.recipient_id||
    ctx.entity!=='individual'||ctx.destination===ctx.platform)deny();
 if(ctx.session!==undefined&&(ctx.session?.userId!==renter.user_id||ctx.session.role!=='customer'||
    ctx.session.email?.toLowerCase()!==renter.email.toLowerCase()))deny();
 if(ctx.start){
  if(!ctx.session||p.booking_id!==null||p.rent_cents!==null||p.deposit_cents!==null)deny();
 }else if(!ctx.id||p.booking_id!==ctx.id)deny();
 if(!ctx.price){if(!ctx.start||ctx.id)deny();return;}
 const {rent,deposit}=ctx.price;
 const cents=n=>Math.round(n*100);
 if(!Number.isFinite(rent)||rent<1||rent>2||rent!==cents(rent)/100||
    !Number.isFinite(deposit)||deposit<0||deposit>5||deposit!==cents(deposit)/100)deny();
 if(ctx.start&&!ctx.id)return;
 if(!ctx.id||ctx.bps!==1500||ctx.customer?.toLowerCase()!==renter.email.toLowerCase())deny();
 if(!ctx.start&&(p.rent_cents!==cents(rent)||p.deposit_cents!==cents(deposit)||
    ctx.bound?.livemode!==true||ctx.bound.id!==ctx.id||ctx.bound.amountCents!==p.rent_cents||ctx.bound.commissionBps!==1500))deny();
}
