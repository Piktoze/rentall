import {randomUUID} from 'node:crypto';

export function installPricingOffers(db){
 db.exec(`CREATE TABLE IF NOT EXISTS supplier_pricing_offers(
  id TEXT PRIMARY KEY,supplier_id TEXT NOT NULL REFERENCES app_users(user_id),
  plan_code TEXT NOT NULL,plan_name TEXT NOT NULL,commission_bps INTEGER NOT NULL,
  monthly_fee_cents INTEGER NOT NULL,starts_at TEXT NOT NULL,ends_at TEXT NOT NULL,
  proposed_by TEXT NOT NULL,accepted_at TEXT,disabled_at TEXT
 ); CREATE INDEX IF NOT EXISTS supplier_pricing_offers_lookup ON supplier_pricing_offers(supplier_id,starts_at)`);
}
export function validOfferDate(value){
 return typeof value==='string'&&/^\d{4}-\d\d-\d\d$/.test(value)&&
  Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
}
export function proposePricingOffer(db,{supplier,plan,rate,start,end,actor,enqueue,origin}){
 if(!validOfferDate(start)||!validOfferDate(end)||start>=end||!Number.isInteger(rate)||rate<0||rate>=10000)
  throw Error('INVALID_PRICING_OFFER');
 return db.transaction(()=>{
  if(db.prepare(`SELECT 1 FROM supplier_pricing_offers WHERE supplier_id=? AND disabled_at IS NULL AND starts_at<? AND ends_at>? LIMIT 1`).get(supplier.user_id,end,start))
    throw Error('OVERLAPPING_PRICING_OFFER');
  const id=randomUUID();
  db.prepare(`INSERT INTO supplier_pricing_offers(id,supplier_id,plan_code,plan_name,commission_bps,monthly_fee_cents,starts_at,ends_at,proposed_by)
   VALUES (?,?,?,?,?,?,?,?,?)`).run(id,supplier.user_id,plan.code,plan.name,rate,plan.monthly_fee_cents,start,end,actor);
  if(!enqueue({recipient:supplier.email,templateKey:'supplier_pricing_offer',subject:'RentInOrbit kainodaros pasiūlymas',dedupeKey:'supplier-pricing:'+id,
   payload:{plan:plan.name,rate,monthly:plan.monthly_fee_cents,start,end,url:origin+'/supplier-pricing/offer/'+id}}))
     throw Error('PRICING_OFFER_NOTIFICATION_NOT_QUEUED');
  return id;
 }).immediate();
}
export function effectivePricingOffer(db,supplierId,now=new Date()){
 const date=now.toISOString().slice(0,10);
 const r=db.prepare(`SELECT * FROM supplier_pricing_offers WHERE supplier_id=? AND accepted_at IS NOT NULL AND disabled_at IS NULL
 AND starts_at<=? AND ends_at>? ORDER BY starts_at DESC LIMIT 1`).get(supplierId,date,date);
 return r?{offerId:r.id,code:r.plan_code,name:r.plan_name,commissionBps:r.commission_bps,monthlyFeeCents:r.monthly_fee_cents,currency:'EUR',startsAt:r.starts_at,endsAt:r.ends_at}:null;
}
export function previewMonthlyPricingTest(offer,month,env){
 if(env.NODE_ENV!=='test'||env.STRIPE_MODE!=='test'||!offer?.offerId||!validOfferDate(month+'-01')||
    month+'-01'<offer.startsAt||month+'-01'>=offer.endsAt||
    !Number.isSafeInteger(offer.monthlyFeeCents)||offer.monthlyFeeCents<0)throw Error('ISOLATED_MONTHLY_TEST_REQUIRED');
 return {idempotencyKey:'subscription:'+offer.offerId+':'+month,amountCents:offer.monthlyFeeCents,currency:'EUR',testOnly:true};
}
