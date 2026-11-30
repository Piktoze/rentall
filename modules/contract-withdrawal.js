import {createHmac,randomBytes,randomUUID,timingSafeEqual} from 'node:crypto';
import express from 'express';

export const withdrawalCopy={
 lt:['Atsisakyti sutarties čia','Pateikite pareiškimą apie nuomos arba RentInOrbit tarpininkavimo sutarties atsisakymą. Pareiškimas perduodamas peržiūrai.','Nuomos sutartis','RentInOrbit tarpininkavimo sutartis','Vardas ir pavardė','Sutarties arba rezervacijos numeris','El. paštas gavimo patvirtinimui','Peržiūrėti pareiškimą','Patvirtinti sutarties atsisakymą','Pareiškimas gautas','Atsisakau nurodytos sutarties.','Prisijunkite prie paskyros, su kuria sudarėte sutartį.','Patikrinkite informaciją arba peržiūrėkite pareiškimą dar kartą.','Pateikimo data ir laikas (UTC)','Atgal','Grįžti į RentInOrbit'],
 en:['Withdraw from contract here','Submit a statement about your rental or RentInOrbit marketplace service contract. Your statement is sent for review.','Rental contract','RentInOrbit marketplace service contract','Full name','Contract or booking reference','Email for acknowledgment','Review statement','Confirm withdrawal from contract','Statement received','I withdraw from the identified contract.','Sign in to the account used to conclude the contract.','Check your information or review the statement again.','Submission date and time (UTC)','Back','Back to RentInOrbit'],
 es:['Desistir del contrato aquí','Presenta una declaración de desistimiento del alquiler o del servicio de intermediación de RentInOrbit. Se remitirá para su revisión.','Contrato de alquiler','Contrato de intermediación de RentInOrbit','Nombre y apellidos','Referencia del contrato o reserva','Correo para el acuse de recibo','Revisar declaración','Confirmar el desistimiento del contrato','Declaración recibida','Desisto del contrato identificado.','Inicia sesión con la cuenta con la que celebraste el contrato.','Comprueba los datos o vuelve a revisar la declaración.','Fecha y hora de presentación (UTC)','Volver','Volver a RentInOrbit'],
 de:['Hier vom Vertrag zurücktreten','Reichen Sie Ihre Widerrufserklärung zum Mietvertrag oder RentInOrbit-Vermittlungsvertrag ein. Ihre Erklärung wird zur Prüfung weitergeleitet.','Mietvertrag','RentInOrbit-Vermittlungsvertrag','Vor- und Nachname','Vertrags- oder Buchungsnummer','E-Mail für die Empfangsbestätigung','Erklärung prüfen','Widerruf des Vertrags bestätigen','Erklärung eingegangen','Ich widerrufe den angegebenen Vertrag.','Melden Sie sich mit dem Konto an, über das der Vertrag geschlossen wurde.','Prüfen Sie die Angaben oder öffnen Sie die Vorschau erneut.','Datum und Uhrzeit der Einreichung (UTC)','Zurück','Zurück zu RentInOrbit'],
 ru:['Отказаться от договора здесь','Подайте заявление об отказе от договора аренды или посреднических услуг RentInOrbit. Заявление будет передано на рассмотрение.','Договор аренды','Договор посреднических услуг RentInOrbit','Имя и фамилия','Номер договора или бронирования','Электронная почта для подтверждения','Проверить заявление','Подтвердить отказ от договора','Заявление получено','Я отказываюсь от указанного договора.','Войдите в аккаунт, с которым заключили договор.','Проверьте данные или вернитесь к предварительному просмотру.','Дата и время подачи (UTC)','Назад','Вернуться в RentInOrbit']
};
const escape=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const getCopy=lang=>withdrawalCopy[lang]||withdrawalCopy.lt;
const clean=value=>typeof value==='string'?value.trim():'';
const support='info@rentinorbit.com';
const labels={en:'English',lt:'Lietuvių',es:'Español',de:'Deutsch',ru:'Русский'};
function statement(copy,entry){
 return '<p>'+escape(copy[10])+'</p><p>'+escape(copy[entry.scope==='rental'?2:3])+'</p><dl>'+[[copy[4],entry.name],[copy[5],entry.reference],[copy[6],entry.email]]
  .map(([label,value])=>'<dt>'+escape(label)+'</dt><dd>'+escape(value)+'</dd>').join('')+'</dl>';
}

export function withdrawalMail(item){
 const entry=item.payload,copy=getCopy(entry.lang);
 const details=item.templateKey==='contract_withdrawal_notice'
  ? '<p>'+escape(copy[10])+'</p><p>'+escape(copy[entry.scope==='rental'?2:3])+'</p><p>'+escape(copy[5])+' '+escape(entry.reference)+'</p>'
  : statement(copy,entry);
 return '<!doctype html><html lang="'+escape(entry.lang)+'"><h1>'+escape(copy[9])+'</h1>'+details+
  '<p>'+escape(copy[13])+' '+escape(entry.submittedAt)+'</p><p>'+escape(entry.id)+'</p>'+
  (entry.operatorUrl?'<p><a href="'+escape(entry.operatorUrl)+'">Administruoti pareiškimą</a></p>':'')+'</html>';
}

export function installContractWithdrawal(app,{db,sessionUser,booking,agreement,trader,enqueue,kick,origin,language,limit,available}){
 db.exec(`CREATE TABLE IF NOT EXISTS contract_withdrawal_statements (
  id TEXT PRIMARY KEY,user_id TEXT NOT NULL,scope TEXT NOT NULL,reference TEXT NOT NULL,
  submitted_at TEXT NOT NULL,name TEXT NOT NULL,email TEXT NOT NULL,lang TEXT NOT NULL,applicability TEXT NOT NULL,
  business_recipient TEXT,UNIQUE(user_id,scope,reference)
 )`);
 const lookup=db.prepare('SELECT * FROM contract_withdrawal_statements WHERE user_id=? AND scope=? AND reference=?');
 const insert=db.prepare('INSERT INTO contract_withdrawal_statements VALUES (?,?,?,?,?,?,?,?,?,?)');
 const key=randomBytes(32);
 const token=(user,entry,expires)=>createHmac('sha256',key).update(JSON.stringify([user.userId,entry.scope,entry.reference,entry.name,entry.email,entry.lang,expires])).digest('hex');
 const store=db.transaction((user,entry)=>{
  const existing=lookup.get(user.userId,entry.scope,entry.reference);
  if(existing)return {id:existing.id,scope:existing.scope,name:existing.name,email:existing.email,reference:existing.reference,submittedAt:existing.submitted_at};
  const stored={...entry,id:randomUUID(),submittedAt:new Date().toISOString()};
  insert.run(stored.id,user.userId,stored.scope,stored.reference,stored.submittedAt,stored.name,stored.email,stored.lang,stored.applicability,stored.recipient);
  const subject='RentInOrbit · '+getCopy(stored.lang)[9];
  if(!enqueue({recipient:stored.email,templateKey:'contract_withdrawal_receipt',subject,payload:stored,dedupeKey:'withdrawal:receipt:'+stored.id}))throw Error('WITHDRAWAL_RECEIPT_QUEUE_FAILED');
  for(const recipient of new Set([support,stored.recipient].filter(Boolean))){
   const payload={id:stored.id,scope:stored.scope,reference:stored.reference,lang:stored.lang,submittedAt:stored.submittedAt,...(recipient===support?{operatorUrl:origin+'/contract-withdrawal/admin/'+stored.id}:{})};
   if(!enqueue({recipient,templateKey:'contract_withdrawal_notice',subject,payload,dedupeKey:'withdrawal:notice:'+stored.id+':'+recipient}))throw Error('WITHDRAWAL_NOTICE_QUEUE_FAILED');
  }
  return stored;
 }).immediate;
 const hidden=(key,value)=>'<input type="hidden" name="'+key+'" value="'+escape(value)+'">';
 function render(res,lang,body,status=200){
  const nonce=randomBytes(18).toString('base64');
  const copy=getCopy(lang);
  res.set({'Cache-Control':'private, no-store','Referrer-Policy':'same-origin','X-Robots-Tag':'noindex, nofollow',
   'Content-Security-Policy':`default-src 'none'; style-src 'nonce-${nonce}'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'`});
  const langs=Object.entries(labels).map(([code,label])=>'<a lang="'+code+'" href="?lang='+code+'">'+escape(label)+'</a>').join(' ');
  res.status(status).type('html').send(`<!doctype html><html lang="${lang}"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(copy[0])} | RentInOrbit</title><style nonce="${nonce}">body{margin:0;background:#f1f5f9;color:#12263a;font:1rem/1.5 system-ui}main{background:#fff;max-width:37rem;margin:1rem auto;padding:clamp(1rem,4vw,2rem);overflow-wrap:anywhere}label,input,button,select{display:block}input,button,select{box-sizing:border-box;width:100%;min-height:44px;padding:.65rem;font:inherit;margin:.35rem 0 1rem}a{color:#174b80}button{background:#174b80;color:white;border:0}</style><main><nav>${langs}</nav><h1>${escape(copy[0])}</h1>${body}<p><a href="/?lang=${lang}">${escape(copy[15])}</a></p></main></html>`);
 }
 function form(user,copy,lang,reference=''){
  return '<p>'+escape(copy[1])+'</p><form method="post" action="/contract-withdrawal?lang='+lang+'">'+
   '<label>'+escape(copy[5])+' <input name="reference" value="'+escape(reference)+'" maxlength="120" placeholder="RB-… / '+escape(user.userId)+'"></label>'+
   '<label><select name="scope" aria-label="'+escape(copy[5])+'"><option value="rental">'+escape(copy[2])+'</option><option value="platform">'+escape(copy[3])+'</option></select></label>'+
   '<label>'+escape(copy[4])+' <input name="name" autocomplete="name" required maxlength="120"></label>'+
   '<label>'+escape(copy[6])+' <input name="email" type="email" readonly required value="'+escape(user.email)+'"></label>'+
   '<button>'+escape(copy[7])+'</button></form>';
 }
 const handler=(req,res)=>{
  const lang=language(req),copy=getCopy(lang),user=sessionUser(req);
  if(!available())return render(res,lang,'<p>'+escape(copy[12])+' <a href="mailto:'+support+'">'+support+'</a></p>',503);
  if(!user)return render(res,lang,'<p>'+escape(copy[11])+' <a href="/?lang='+lang+'">RentInOrbit</a></p><p><a href="mailto:'+support+'">'+support+'</a></p>',req.method==='GET'?200:401);
  if(req.method==='GET')return render(res,lang,form(user,copy,lang,clean(req.query.reference).slice(0,120)));
  const bad=()=>render(res,lang,'<p role="alert">'+escape(copy[12])+'</p>'+form(user,copy,lang),400);
  if(req.get('origin')!==origin)return res.sendStatus(403);
  const scope=clean(req.body.scope),name=clean(req.body.name),email=clean(req.body.email).toLowerCase();
  if(!['rental','platform'].includes(scope)||name.length<2||name.length>120||/[\x00-\x1f\x7f]/.test(name)||email!==String(user.email).toLowerCase())return bad();
  const reference=scope==='platform'?String(user.userId):clean(req.body.reference);
  if(!reference||reference.length>120)return bad();
  let recipient=null,applicability='platform-review';
  if(scope==='rental'){
   const rental=booking(reference),contract=rental&&agreement(reference);
   if(!contract||rental.customerEmail?.toLowerCase()!==email)return bad();
   const snapshot=contract.snapshot||{};
   if(snapshot.customerUserId&&snapshot.customerUserId!==user.userId)return bad();
   const counterparty=snapshot.supplierEmail;
   const classification=snapshot.supplierTraderStatus||'undeclared';
   applicability=snapshot.customerLegalKind==='company'?'business-review':classification==='trader'?'consumer-trader-review':'rental-status-review';
   if(counterparty&&(classification==='trader'||trader(counterparty).status==='trader'))recipient=counterparty;
  }
  const entry={scope,reference,name,email,lang,applicability,recipient};
  if(req.body.confirm===undefined){
   const expires=Date.now()+15*60*1000;
   const fields=Object.entries({...entry,recipient:undefined,applicability:undefined,expires,confirm:token(user,entry,expires)})
    .filter(([,value])=>value!==undefined).map(([key,value])=>hidden(key,value)).join('');
   return render(res,lang,statement(copy,entry)+'<form method="post" action="?lang='+lang+'">'+fields+
    '<button>'+escape(copy[8])+'</button></form><a href="?lang='+lang+'">'+escape(copy[14])+'</a>');
  }
  const expires=Number(req.body.expires),confirmation=clean(req.body.confirm);
  if(!Number.isSafeInteger(expires)||expires<Date.now()||expires>Date.now()+15*60*1000||!/^[a-f0-9]{64}$/.test(confirmation)||
    !timingSafeEqual(Buffer.from(confirmation,'hex'),Buffer.from(token(user,entry,expires),'hex')))return bad();
  const receipt=store(user,entry);
  kick();
  return render(res,lang,'<p role="status">'+escape(copy[9])+'</p>'+statement(copy,receipt)+
   '<p>'+escape(copy[13])+' <time datetime="'+escape(receipt.submittedAt)+'">'+escape(receipt.submittedAt)+'</time></p><p>'+escape(receipt.id)+'</p>');
 };
 app.get('/api/admin/contract-withdrawals/:id',(req,res)=>{
  res.set('Cache-Control','private, no-store');
  if(sessionUser(req)?.role!=='admin')return res.sendStatus(403);
  const entry=db.prepare('SELECT * FROM contract_withdrawal_statements WHERE id=?').get(req.params.id);
  return entry?res.json({entry}):res.sendStatus(404);
 });
 app.get('/contract-withdrawal',handler);
 app.post('/contract-withdrawal',limit,express.urlencoded({extended:false,limit:'4kb'}),handler);
}
