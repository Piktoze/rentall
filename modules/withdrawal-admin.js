import express from 'express';
const base='/contract-withdrawal/admin';
const zone=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Vilnius',year:'numeric',month:'2-digit',day:'2-digit'});
const html=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const statuses={pending:'Laukia peržiūros',refund_due:'Grąžinimas reikalingas',no_refund:'Grąžinimas nereikalingas',refunded:'Grąžinimas įvykdytas'};
const transitions={pending:['refund_due','no_refund'],refund_due:['refunded','no_refund']};
export function withdrawalRefundTarget(receivedAt){
 const local=zone.format(new Date(receivedAt));
 const date=new Date(local+'T00:00:00Z');
 date.setUTCDate(date.getUTCDate()+14);
 return date.toISOString().slice(0,10);
}
export function installWithdrawalAdmin(app,{db,sessionUser,origin,agreement,now=()=>new Date()}){
 db.exec(`CREATE TABLE IF NOT EXISTS contract_withdrawal_decisions(
  seq INTEGER PRIMARY KEY,statement_id TEXT NOT NULL REFERENCES contract_withdrawal_statements(id),
  actor_id TEXT NOT NULL,state TEXT NOT NULL,note TEXT NOT NULL,refund_reference TEXT,refund_paid_at TEXT,recorded_at TEXT NOT NULL
 ); CREATE INDEX IF NOT EXISTS withdrawal_decisions_lookup ON contract_withdrawal_decisions(statement_id,seq DESC)`);
 const statements=db.prepare(`SELECT s.*,COALESCE(d.state,'pending') AS state,d.seq,d.refund_paid_at FROM contract_withdrawal_statements s
 LEFT JOIN contract_withdrawal_decisions d ON d.seq=(SELECT MAX(seq) FROM contract_withdrawal_decisions WHERE statement_id=s.id)`);
 const byId=db.prepare(statements.source+' WHERE s.id=?');
 const history=db.prepare('SELECT * FROM contract_withdrawal_decisions WHERE statement_id=? ORDER BY seq DESC');
 const insert=db.prepare('INSERT INTO contract_withdrawal_decisions(statement_id,actor_id,state,note,refund_reference,refund_paid_at,recorded_at) VALUES(?,?,?,?,?,?,?)');
 const decide=db.transaction((id,actor,data)=>{
  const entry=byId.get(id);
  if(!entry)return 404;
  if(String(entry.seq??0)!==data.version||!transitions[entry.state]?.includes(data.state))return 409;
  const note=typeof data.note==='string'?data.note.trim():'';
  const reference=typeof data.refundReference==='string'?data.refundReference.trim():'';
  const paidAt=typeof data.refundPaidAt==='string'?data.refundPaidAt.trim():'';
  const paidTime=Date.parse(paidAt);
  if(data.state==='refunded'&&(!Number.isFinite(paidTime)||paidTime<Date.parse(entry.submitted_at)||paidTime>+now()))return 400;
  if(data.state!=='refunded'&&paidAt)return 400;
  if(!note||note.length>2000||reference.length>150||(data.state==='refunded'&&!reference)||(data.state!=='refunded'&&reference))return 400;
  insert.run(id,actor.userId,data.state,note,reference||null,paidAt?new Date(paidTime).toISOString():null,now().toISOString());
  return 303;
 });
 const auth=(req,res,next)=>{
  res.set({'Cache-Control':'private, no-store','Referrer-Policy':'same-origin','X-Robots-Tag':'noindex, nofollow'});
  const actor=sessionUser(req);
  if(actor?.role!=='admin')return res.sendStatus(403);
  req.withdrawalAdmin=actor;next();
 };
 const page=(res,body)=>res.type('html').send(`<!doctype html><html lang="lt"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sutarties atsisakymai | RentInOrbit</title><link rel="stylesheet" href="/styles.css"><main class="container legal-page"><p><a href="${base}">Visi sutarties atsisakymai</a></p>${body}</main></html>`);
 function deadline(entry){
  const date=withdrawalRefundTarget(entry.submitted_at);
  const open=['pending','refund_due'].includes(entry.state);
  if(entry.state==='refunded'&&entry.refund_paid_at&&zone.format(new Date(entry.refund_paid_at))>date)return 'GRĄŽINTA PO KONTROLINĖS DATOS · '+date;
  return (open&&zone.format(now())>date?'PRADELSTA · ':open&&zone.format(now())===date?'ŠIANDIEN · ':'')+date;
 }
 app.get(base,auth,(_req,res)=>{
  const rows=statements.all().sort((a,b)=>Number(['pending','refund_due'].includes(b.state))-Number(['pending','refund_due'].includes(a.state))||a.submitted_at.localeCompare(b.submitted_at));
  page(res,`<h1>Gauti pareiškimai</h1><p>Vilniaus laiku rodoma konservatyvi 14 kalendorinių dienų kontrolinė data nuo gavimo. Jei grąžinimas privalomas, vykdykite jį nedelsiant. Taikymą ir išimtis pagrįskite sprendime.</p><ol>${rows.map(x=>`<li><a href="${base}/${html(x.id)}">${html(x.reference)}</a> · ${html(statuses[x.state])} · ${html(deadline(x))}</li>`).join('')}</ol>`);
 });
 app.get(base+'/:id',auth,(req,res)=>{
  const x=byId.get(req.params.id);if(!x)return res.sendStatus(404);
  const contract=x.scope==='rental'?agreement(x.reference):null;
  const actions=transitions[x.state]||[];
  const summary=contract?`<details><summary>Išsaugota nuomos sutartis</summary><p>${html(contract.agreementId)} · ${html(contract.termsVersion)}</p><ul>${(contract.snapshot?.terms||[]).map(term=>`<li>${html(term)}</li>`).join('')}</ul><p>Nuomininko patvirtinimas: ${html(contract.customerAcceptedAt||'—')} · Nuomotojo patvirtinimas: ${html(contract.supplierAcceptedAt||'—')}</p></details>`:'<p><a href="/terms?lang=lt">RentInOrbit tarpininkavimo taisyklės</a></p>';
  page(res,`<h1>Pareiškimas ${html(x.reference)}</h1><p>${html(x.scope==='rental'?'Nuomos sutartis':'Tarpininkavimo sutartis')} · ${html(x.name)} · ${html(x.email)}</p><p>Gauta ${html(x.submitted_at)} · Kontrolinė data: <strong>${html(deadline(x))}</strong> · ${html(statuses[x.state])}</p>${summary}<h2>Sprendimų istorija</h2><ol>${history.all(x.id).map(d=>`<li>${html(d.recorded_at)} · ${html(statuses[d.state])} · ${html(d.note)} ${html(d.refund_reference||'')} ${html(d.refund_paid_at||'')}</li>`).join('')}</ol>${actions.length?`<form method="post" action="${base}/${html(x.id)}"><input type="hidden" name="version" value="${x.seq??0}"><label>Sprendimas <select name="state" required>${actions.map(state=>`<option value="${state}">${statuses[state]}</option>`).join('')}</select></label><p><label>Pagrindimas <textarea name="note" maxlength="2000" required></textarea></label></p><p><label>Mokėjimo įrodymo nuoroda ar identifikatorius (privalomas žymint įvykdytą grąžinimą) <input name="refundReference" maxlength="150"></label></p><p><label>Faktinė grąžinimo data ir laikas ISO formatu su laiko juosta (pvz. 2026-11-30T14:30:00+02:00) <input name="refundPaidAt" maxlength="35"></label></p><button>Išsaugoti sprendimą</button></form>`:''}`);
 });
 app.post(base+'/:id',auth,express.urlencoded({extended:false,limit:'8kb'}),(req,res)=>{
  if(req.get('origin')!==origin)return res.sendStatus(403);
  const status=decide.immediate(req.params.id,req.withdrawalAdmin,req.body||{});
  if(status===303)return res.redirect(303,base+'/'+encodeURIComponent(req.params.id));
  return res.status(status).type('text').send(status===409?'Sprendimas pasikeitė. Perkraukite pareiškimą.':'Patikrinkite sprendimą, jo pagrindimą ir mokėjimo įrodymą.');
 });
}
