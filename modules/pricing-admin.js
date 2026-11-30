import express from 'express';
import {installPricingOffers,proposePricingOffer} from './pricing-offers.js';
import {randomUUID} from 'node:crypto';
const base='/supplier-pricing/admin';
const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function installPricingAdmin(app,{db,sessionUser,origin,allowOffers=false,enqueue}){
 installPricingOffers(db);
 // Proposed assignments are reviewed before any future plan activation.
 db.exec(`CREATE TABLE IF NOT EXISTS supplier_pricing_proposals(
  supplier_user_id TEXT PRIMARY KEY REFERENCES app_users(user_id),
  plan_id TEXT NOT NULL REFERENCES supplier_plans(plan_id),actor_id TEXT NOT NULL,updated_at TEXT NOT NULL
 )`);
 const auth=(req,res,next)=>{
  res.set({'Cache-Control':'private, no-store','Referrer-Policy':'same-origin','X-Robots-Tag':'noindex, nofollow'});
  const user=sessionUser(req);if(user?.role!=='admin')return res.sendStatus(403);
  req.pricingAdmin=user;next();
 };
 const money=value=>/^\d{1,6}(?:[.,]\d{1,2})?$/.test(String(value??''))?Math.round(Number(String(value).replace(',','.'))*100):NaN;
 app.get(base,auth,(_req,res)=>{
  const plans=db.prepare('SELECT code,name,commission_bps,monthly_fee_cents,active FROM supplier_plans ORDER BY active DESC, code').all();
  const proposals=db.prepare('SELECT u.email,p.code FROM supplier_pricing_proposals a JOIN app_users u ON u.user_id=a.supplier_user_id JOIN supplier_plans p ON p.plan_id=a.plan_id ORDER BY u.email').all();
  res.type('html').send(`<!doctype html><html lang="lt"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Nuomotojų kainodara</title><link rel="stylesheet" href="/styles.css"><main class="container legal-page"><h1>Nuomotojų kainodara</h1><p>STARTER yra vienintelis aktyvus paleidimo planas. Juodraščiai ir siūlomi priskyrimai neįjungia mokesčių.</p><ul>${plans.map(p=>`<li>${escape(p.code)} · ${escape(p.name)} · ${p.commission_bps/100} % · ${(p.monthly_fee_cents/100).toFixed(2)} €/mėn. · ${p.active?'Aktyvus':'Juodraštis'}</li>`).join('')}</ul>
  <h2>Plano juodraštis</h2><form method="post"><input type="hidden" name="action" value="draft"><p><label>Kodas <input name="code" required maxlength="25"></label></p><p><label>Pavadinimas <input name="name" required maxlength="80"></label></p><p><label>Komisinis % <input name="rate" type="number" min="0" max="100" step="0.01" required></label></p><p><label>Mėnesinis mokestis EUR <input name="monthly" type="number" min="0" step="0.01" required></label></p><button>Išsaugoti juodraštį</button></form>
  <h2>Siūlomi individualūs priskyrimai</h2><ul>${proposals.map(p=>`<li>${escape(p.email)} · ${escape(p.code)}</li>`).join('')}</ul><form method="post"><input type="hidden" name="action" value="proposal"><p><label>Nuomotojo el. paštas <input name="email" type="email" required></label></p><p><label>Plano juodraščio kodas <input name="code" required maxlength="25"></label></p><button>Išsaugoti siūlomą priskyrimą</button></form>${allowOffers?`<h2>TEST pasiūlymai su galiojimu</h2><form method="post"><input type="hidden" name="action" value="offer"><p><label>Nuomotojo el. paštas <input name="email" type="email" required></label></p><p><label>Plano kodas <input name="code" required></label></p><p><label>Individualus komisinis % (neprivaloma) <input name="rate" type="number" min="0" max="99.99" step=".01"></label></p><p><label>Nuo (UTC) <input name="start" type="date" required></label></p><p><label>Iki (neimtinai, UTC) <input name="end" type="date" required></label></p><button>Pranešti nuomotojui</button></form>${db.prepare('SELECT id,plan_code,starts_at,ends_at,accepted_at,disabled_at FROM supplier_pricing_offers ORDER BY starts_at').all().map(o=>`<form method="post"><input type="hidden" name="action" value="disable"><input type="hidden" name="id" value="${escape(o.id)}"><span>${escape(o.plan_code)} · ${o.starts_at} – ${o.ends_at} · ${o.disabled_at?'Išjungta':o.accepted_at?'Sutikimas gautas':'Laukia sutikimo'}</span> ${o.disabled_at?'':'<button>Išjungti</button>'}</form>`).join('')}`:''}</main></html>`);
 });
 app.post(base,auth,express.urlencoded({extended:false,limit:'4kb'}),(req,res)=>{
  if(req.get('origin')!==origin)return res.sendStatus(403);
  const data=req.body||{},code=String(data.code||'').trim().toUpperCase();
  if(data.action==='disable'){
   if(!allowOffers)return res.sendStatus(403);
   const changed=db.prepare('UPDATE supplier_pricing_offers SET disabled_at=CURRENT_TIMESTAMP WHERE id=? AND disabled_at IS NULL').run(String(data.id||'')).changes;
   return changed?res.redirect(303,base):res.sendStatus(404);
  }
  if(!/^[A-Z][A-Z0-9_-]{1,24}$/.test(code)||code==='STARTER')return res.sendStatus(400);
  if(data.action==='draft'){
   const name=String(data.name||'').trim(),rate=money(data.rate),monthly=money(data.monthly);
   if(!name||name.length>80||!Number.isSafeInteger(rate)||rate>10000||!Number.isSafeInteger(monthly))return res.sendStatus(400);
   const result=db.prepare(`INSERT INTO supplier_plans(plan_id,code,name,monthly_fee_cents,commission_bps,currency,active)
    VALUES (?,?,?,?,?,'EUR',0) ON CONFLICT(code) DO UPDATE SET name=excluded.name,
    monthly_fee_cents=excluded.monthly_fee_cents,commission_bps=excluded.commission_bps,updated_at=CURRENT_TIMESTAMP
    WHERE supplier_plans.active=0`).run('plan_'+randomUUID(),code,name,monthly,rate);
   if(!result.changes)return res.sendStatus(409);
  }else if(data.action==='offer'){
   if(!allowOffers)return res.sendStatus(403);
   const supplier=db.prepare("SELECT user_id,email FROM app_users WHERE email=? COLLATE NOCASE AND role='supplier'").get(String(data.email||'').trim());
   const plan=db.prepare('SELECT * FROM supplier_plans WHERE code=? AND active=0').get(code);
   if(!supplier||!plan)return res.sendStatus(404);
   try{proposePricingOffer(db,{supplier,plan,rate:data.rate?money(data.rate):plan.commission_bps,start:data.start,end:data.end,actor:req.pricingAdmin.userId,enqueue,origin});}
   catch{return res.sendStatus(409);}
  }else if(data.action==='proposal'){
   const user=db.prepare("SELECT user_id FROM app_users WHERE email=? COLLATE NOCASE AND role='supplier'").get(String(data.email||'').trim());
   const plan=db.prepare('SELECT plan_id FROM supplier_plans WHERE code=? AND active=0').get(code);
   if(!user||!plan)return res.sendStatus(404);
   db.prepare(`INSERT INTO supplier_pricing_proposals VALUES (?,?,?,CURRENT_TIMESTAMP)
    ON CONFLICT(supplier_user_id) DO UPDATE SET plan_id=excluded.plan_id,actor_id=excluded.actor_id,updated_at=CURRENT_TIMESTAMP`).run(user.user_id,plan.plan_id,req.pricingAdmin.userId);
  }else return res.sendStatus(400);
  res.redirect(303,base);
 });
 const offerPath='/supplier-pricing/offer/:id';
 const lookup=(req,res)=>{
  res.set({'Cache-Control':'private, no-store','Referrer-Policy':'same-origin','X-Robots-Tag':'noindex, nofollow'});
  const user=sessionUser(req);
  if(!allowOffers||user?.role!=='supplier')return null;
  return db.prepare('SELECT * FROM supplier_pricing_offers WHERE id=? AND supplier_id=? AND disabled_at IS NULL').get(req.params.id,user.userId);
 };
 app.get(offerPath,(req,res)=>{
  const offer=lookup(req,res);if(!offer)return res.sendStatus(404);
  res.type('html').send(`<!doctype html><html lang="lt"><meta charset="utf-8"><title>Kainodaros pasiūlymas</title><main><h1>${escape(offer.plan_name)}</h1><p>${offer.commission_bps/100} % · ${(offer.monthly_fee_cents/100).toFixed(2)} €/mėn. · ${offer.starts_at} – ${offer.ends_at} (neimtinai, UTC)</p>${offer.accepted_at?'<p>Sutikimas užregistruotas.</p>':'<form method="post"><button>Sutinku su šiomis sąlygomis</button></form>'}</main></html>`);
 });
 app.post(offerPath,(req,res)=>{
  if(req.get('origin')!==origin)return res.sendStatus(403);
  const offer=lookup(req,res);if(!offer)return res.sendStatus(404);
  if(offer.ends_at<=new Date().toISOString().slice(0,10))return res.sendStatus(409);
  db.prepare('UPDATE supplier_pricing_offers SET accepted_at=COALESCE(accepted_at,CURRENT_TIMESTAMP) WHERE id=? AND disabled_at IS NULL').run(offer.id);
  res.redirect(303,'/supplier-pricing/offer/'+offer.id);
 });

}
