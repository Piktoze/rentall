// Read-only delivery of immutable issued commission documents. No issuance/numbering API.
import PDFDocument from 'pdfkit';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const projectRoot=fileURLToPath(new URL('../',import.meta.url));
const base='/api/supplier/issued-commission-documents',numberPattern=/^RIO-\d{4}-\d{6}$/;
const testNumberPattern=/^TEST-RIO-\d{4}-\d{6}$/;
const vilniusDateFormatter=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Vilnius',year:'numeric',month:'2-digit',day:'2-digit'});
export function formatCommissionVilniusDate(value){
 const parts=vilniusDateFormatter.formatToParts(new Date(value));
 const part=type=>parts.find(p=>p.type===type).value;
 return `${part('year')}-${part('month')}-${part('day')}`;
}
const norm=v=>String(v||'').trim().toLowerCase();
const object=s=>{try{const v=JSON.parse(s);return v&&typeof v==='object'&&!Array.isArray(v)?v:null;}catch{return null;}};
export const issuedDeliveryEnabled=env=>env.COMMISSION_DOCUMENT_DELIVERY_ENABLED==='true'&&env.PRIVATE_TEST_ENABLED!=='true';
export function readIssuedCommissionDocuments(db,user,{preview=false}={}){
 if(!user?.userId||!user?.email||!db.prepare("SELECT 1 FROM sqlite_master WHERE name='commission_documents'").get())return [];
 // Historical recipient identity is authoritative. Current listing/profile edits cannot transfer an invoice.
 const rows=db.prepare(`SELECT d.*,i.number original_number,i.amount_cents original_amount,i.snapshot original_snapshot,i.booking_id original_booking,i.kind original_kind
 FROM commission_documents d JOIN commission_documents i ON i.document_id=CASE WHEN d.kind='credit' THEN d.source_id ELSE d.document_id END
 WHERE d.number GLOB 'RIO-*' AND i.number GLOB 'RIO-*' AND CASE WHEN json_valid(i.snapshot) THEN json_extract(i.snapshot,'$.recipientUserId') END=? ORDER BY d.document_id DESC`).all(user.userId);
 const settlement=db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='commercial_sct_commands'").get()
  ? db.prepare("SELECT status,provider_id FROM commercial_sct_commands WHERE booking_id=? AND kind='transfer'") : null;
 const valid=rows.flatMap(r=>{
  const s=object(r.original_snapshot),credit=object(r.snapshot);
  if(!Number.isSafeInteger(r.document_id)||r.document_id<=0||!s||s.quantity!==1||s.feePayer!=='platform'||!numberPattern.test(r.number)||!numberPattern.test(r.original_number)||r.original_kind!=='invoice'||!['invoice','credit'].includes(r.kind)||r.booking_id!==r.original_booking||s.bookingId!==r.booking_id)return [];
  if(s.recipientUserId!==user.userId||norm(s.recipientEmail)!==norm(user.email)||Boolean(s.syntheticPreview)!==preview)return [];
  if(![r.amount_cents,r.original_amount,s.grossRentalCents,s.commissionCents].every(n=>Number.isSafeInteger(n)&&n>=0)||s.commissionCents!==r.original_amount||s.currency!=='EUR'||s.vatStatus!=='not_vat_registered')return [];
  if(![s.issuer,s.issuerAddress,s.activityCertificate,s.recipientName,s.recipientAddress,s.description,s.serviceCompletedAt,r.issued_at].every(v=>typeof v==='string'&&v.trim())||!Number.isFinite(Date.parse(s.serviceCompletedAt))||!Number.isFinite(Date.parse(r.issued_at)))return [];
  if(r.kind==='credit'&&(!credit||credit.originalDocumentId!==r.source_id||credit.originalNumber!==r.original_number||typeof credit.reason!=='string'||!credit.reason.trim()))return [];
  const transfer=r.kind==='invoice'&&!preview?settlement?.get(r.booking_id):null;
  const commissionSettled=transfer?.status==='done'&&/^tr_[A-Za-z0-9]+$/.test(transfer.provider_id||'');
  return [{id:r.document_id,bookingId:r.booking_id,kind:r.kind,number:r.number,amountCents:r.amount_cents,issuedAt:r.issued_at,
   serviceCompletedAt:s.serviceCompletedAt,originalNumber:r.kind==='credit'?r.original_number:null,
   originalId:r.kind==='credit'?r.source_id:r.document_id,originalAmountCents:r.original_amount,
   reason:r.kind==='credit'?credit.reason:null,commissionSettled,snapshot:s,syntheticPreview:preview,url:`${base}/${r.document_id}.pdf`}];
 });
 // Corrupt/excessive credits fail closed for their complete document family.
 const totals=new Map();for(const d of valid)if(d.kind==='credit')totals.set(d.originalId,(totals.get(d.originalId)||0)+d.amountCents);
 return valid.filter(d=>(totals.get(d.originalId)||0)<=d.originalAmountCents);
}
export const issuedDocumentView=d=>{const {snapshot,reason,originalAmountCents,originalId,commissionSettled,...visible}=d;return visible;};
export async function renderIssuedCommissionPdf(d){
 const s=d.snapshot;
 if(!s||!(numberPattern.test(d.number)||(d.syntheticPreview&&testNumberPattern.test(d.number)))||
    Boolean(s.syntheticPreview)!==d.syntheticPreview)throw Error('ISSUED_SNAPSHOT_REQUIRED');
 return renderCommissionPdfLayout(d);
}
export async function renderCommissionPdfLayout(d){
 const s=d.snapshot;
 const date=new Date(d.issuedAt||0),pdf=new PDFDocument({size:'A4',margin:48,info:{Title:d.number,Author:s.issuer,CreationDate:date,ModDate:date}}),parts=[];
 const done=new Promise((resolve,reject)=>{pdf.on('data',b=>parts.push(b));pdf.on('end',()=>resolve(Buffer.concat(parts)));pdf.on('error',reject);});
 const fontRoot=path.join(projectRoot,'node_modules/dejavu-fonts-ttf/ttf');
 pdf.registerFont('LT',path.join(fontRoot,'DejaVuSans.ttf'));
 pdf.registerFont('LT-Bold',path.join(fontRoot,'DejaVuSans-Bold.ttf'));
 const ink='#142437',muted='#496175',accent='#176581',line='#cce4ee',tint='#eef8fc';
 const left=48,right=pdf.page.width-48,width=right-left,gap=32,column=(width-gap)/2;
 const clean=value=>String(value??'').replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,500);
 const money=cents=>new Intl.NumberFormat('lt-LT',{minimumFractionDigits:2,maximumFractionDigits:2}).format(cents/100)+' EUR';
 const credit=d.kind==='credit';
 const title=credit?'Kreditinė sąskaita faktūra':'Sąskaita faktūra';
 const text=(value,x,y,w,{size=10,color=ink,bold=false,align='left'}={})=>{
  pdf.font(bold?'LT-Bold':'LT').fontSize(size).fillColor(color).text(clean(value),x,y,{width:w,align,lineGap:2});
  return pdf.y;
 };
 const rule=y=>pdf.moveTo(left,y).lineTo(right,y).lineWidth(.7).strokeColor(line).stroke();
 pdf.image(path.join(projectRoot,'assets/brand/rentinorbit-logo-horizontal-dark-web.png'),left,49,{fit:[156,52]});
 const titleEnd=text(title,left+width-295,51,295,{size:19,bold:true,align:'right'});
 const numberEnd=text(d.number,left+width-240,titleEnd+5,240,{size:11,color:accent,bold:true,align:'right'});
 let y=text(d.issuedAt?'Išrašymo data '+formatCommissionVilniusDate(d.issuedAt):'',left+width-240,numberEnd+4,240,{color:muted,align:'right'})+22;
 rule(y);
 if(d.syntheticPreview)y=text('TEST PAVYZDYS · NEGALIOJA APSKAITAI',left,y+13,width,{size:9,color:accent,bold:true})+8;
 y+=26;
 function party(x,heading,name,address,registration){
  let bottom=text(heading,x,y,column,{size:9,bold:true,color:accent});
  bottom=text(name,x,bottom+8,column,{size:11,bold:true});
  bottom=text(address,x,bottom+5,column);
  if(registration)bottom=text(registration,x,bottom+5,column,{color:muted});
  return bottom;
 }
 y=Math.max(
  party(left,'IŠRAŠYTOJA',s.issuer,s.issuerAddress,s.activityCertificate?'IV pažymos Nr. '+s.activityCertificate:null),
  party(left+column+gap,'KLIENTAS',s.recipientName,s.recipientAddress,s.recipientRegistration?'Registracijos Nr. '+s.recipientRegistration:null)
 )+30;
 if(credit&&d.originalNumber)y=text('Pirminė sąskaita '+d.originalNumber,left,y,width,{color:muted})+9;
 else if(s.serviceCompletedAt)y=text('Paslaugos data '+formatCommissionVilniusDate(s.serviceCompletedAt),left,y,width,{color:muted})+9;
 const cells=[
  {x:left+10,w:width-264,label:'PASLAUGA',align:'left'},
  {x:right-244,w:48,label:'KIEKIS',align:'right'},
  {x:right-190,w:90,label:'VIENETO KAINA',align:'right'},
  {x:right-94,w:84,label:'SUMA',align:'right'}
 ];
 pdf.rect(left,y,width,28).fill(tint);
 for(const c of cells)text(c.label,c.x,y+8,c.w,{size:8,bold:true,color:accent,align:c.align});
 y+=39;
 const values=[credit?(d.reason==='commission_reduced'?'Platformos komisinio sumažinimas':d.reason):s.description,'1',money(credit?-d.amountCents:d.amountCents),money(credit?-d.amountCents:d.amountCents)];
 y=Math.max(...cells.map((c,i)=>text(values[i],c.x,y,c.w,{align:c.align})))+14;
 rule(y);
 const summaryWidth=235,summaryX=right-summaryWidth;
 y=text(s.vatStatus==='not_vat_registered'?'PVM neskaičiuojamas':'PVM režimas nepatvirtintas',summaryX,y+18,summaryWidth,{size:9,color:muted,align:'right'})+12;
 pdf.rect(summaryX,y,summaryWidth,58).fill(tint);
 text(credit?'KREDITUOJAMA SUMA':'GALUTINĖ SUMA',summaryX+12,y+8,summaryWidth-24,{size:8,color:accent,bold:true,align:'right'});
 text(money(credit?-d.amountCents:d.amountCents),summaryX+12,y+23,summaryWidth-24,{size:19,bold:true,align:'right'});
 if(!credit){
  const caption=d.commissionSettled?'Komisinis įskaitytas atsiskaitant už nuomą.':'Komisinio atsiskaitymas dar nepatvirtintas.';
  text(caption+' Papildomai nemokėkite.',left,y+73,width,{color:muted,align:'right'});
 }
 pdf.end();return done;
}
export function installIssuedCommissionDocuments(app,{enabled,requireRole,getDb,preview=false}){
 const available=(req,res,next)=>{res.set('Cache-Control','private, no-store');if(!enabled())return res.sendStatus(404);next();};
 app.get(base,requireRole('supplier','admin'),available,(req,res)=>res.json({documentClass:'commercial',syntheticPreview:preview,documents:readIssuedCommissionDocuments(getDb(),req.appUser,{preview}).map(issuedDocumentView)}));
 app.get(base+'/:id.pdf',requireRole('supplier','admin'),available,async(req,res)=>{
  const d=readIssuedCommissionDocuments(getDb(),req.appUser,{preview}).find(d=>String(d.id)===req.params.id);if(!d)return res.sendStatus(404);
  try{const pdf=await renderIssuedCommissionPdf(d);res.set('Content-Disposition',`attachment; filename="${d.syntheticPreview?'PREVIEW-':''}${d.number}.pdf"`);res.type('application/pdf').send(pdf);}catch{res.status(500).json({code:'ISSUED_DOCUMENT_UNAVAILABLE'});}
 });
}
