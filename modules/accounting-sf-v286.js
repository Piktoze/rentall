// RentInOrbit invoice renderer. This module produces TEST PDFs only; it does NOT issue invoices.
// The production issuance gate is intentionally not provided before tax/legal sign-off.
import PDFDocument from 'pdfkit';
import fs from 'node:fs';
import path from 'node:path';
import {renderCommissionPdfLayout} from './issued-commission-documents.js';
import {operatorTaxProfile} from './operator-tax-profile.js';

const fontFile=path.resolve('node_modules','dejavu-fonts-ttf','ttf','DejaVuSans.ttf');
const brandLogoFile=path.resolve('assets','brand','rentinorbit-logo-horizontal-dark-web.png');
const money=cents=>{
  if(!Number.isSafeInteger(Number(cents)) || Number(cents)<0)throw new Error('Invalid invoice amount');
  return (Number(cents)/100).toFixed(2).replace('.',',')+' EUR';
};
const clean=v=>String(v??'').replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,260);

export function invoiceOperatorProfile(env=process.env){
 return Object.freeze({
  brand:'RentInOrbit',
  issuerName:clean(env.LEGAL_OPERATOR_NAME||''),
  issuerAddress:clean(env.LEGAL_OPERATOR_ADDRESS||''),
  individualActivityCertificate:clean(env.LEGAL_IV_CERTIFICATE||''),
  vatMode:operatorTaxProfile(env).vatMode,
  activityCode:operatorTaxProfile(env).activityCode,
  foreignServicesVatReviewRequired:operatorTaxProfile(env).foreignServicesVatReviewRequired,
  emailShown:false
 });
}

export async function renderTestInvoicePdf(invoice,{issuer={},recipientName='TEST – nuomotojas'}={}){
 if(!invoice || !String(invoice.document_key||'').startsWith('TEST-') || !['draft','issued'].includes(invoice.status)){
  throw new Error('Only isolated synthetic invoice drafts may be rendered');
 }
 money(invoice.amount_cents); // Preserve the TEST amount validation.
 const date=invoice.issued_at||invoice.created_at;
 const issuedAt=Number.isFinite(Date.parse(date))?date:'';
 return renderCommissionPdfLayout({
  syntheticPreview:true,kind:invoice.kind==='credit_note'?'credit':'invoice',
  number:clean(invoice.invoice_number||invoice.document_key),issuedAt,amountCents:Number(invoice.amount_cents),
  originalNumber:clean(invoice.related_invoice_number),reason:clean(invoice.reason)||'Platformos komisinio sumažinimas',
  snapshot:{
   issuer:clean(issuer.issuerName)||'TEST – nepatvirtintas operatorius',
   issuerAddress:clean(issuer.issuerAddress)||'TEST – adresas nepatvirtintas',
   activityCertificate:clean(issuer.individualActivityCertificate),vatStatus:issuer.vatMode,
   recipientName:clean(recipientName),recipientAddress:clean(invoice.recipient_address),
   serviceCompletedAt:clean(invoice.service_completed_at),description:'RentInOrbit tarpininkavimo paslauga'
  }
 });
}


const escapeEmail=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
// Email preview is intentionally inert. The actual sender must be enabled only after
// operator VAT status, issuance authority, legal documents and delivery ownership are verified.
export function renderTestInvoiceEmailPreview(invoice,{recipientName='TEST – gavėjas'}={}){
 if(!invoice||!String(invoice.document_key||'').startsWith('TEST-'))throw new Error('Only TEST invoice email preview supported');
 const name=escapeEmail(clean(recipientName));
 const key=escapeEmail(clean(invoice.document_key));
 const amount=escapeEmail(money(invoice.amount_cents));
 return '<!doctype html><html lang="lt"><head><meta charset="utf-8"><title>RentInOrbit TEST SF</title></head>'+
  '<body style="font-family:Arial,sans-serif;color:#18324b;background:#f5f8ff;padding:26px">'+
  '<main style="background:white;max-width:620px;margin:auto;padding:26px;border-radius:14px">'+
  '<h1 style="color:#164cab">RentInOrbit</h1>'+
  '<p><strong>TEST – negaliojantis apskaitos dokumentas</strong></p>'+
  '<p>Sveiki, '+name+'.</p><p>Sukurtas sąskaitos juodraštis: '+key+'.</p>'+
  '<p>Suma: <strong>'+amount+'</strong></p>'+
  '<p>Šis laiškas yra tik peržiūra. Tikrų SF išrašymas ir siuntimas išjungti.</p>'+
  '</main></body></html>';
}

// V290: a neutral proof of transaction for the actual rental parties.
// Never represents a platform-issued rental invoice, tax invoice or fiscal receipt.
export async function renderRentalTransactionConfirmationPdf({booking,listing,supplierName='Nuomotojas nurodytas nuomos sutartyje'}={}){
 if(!booking||!listing||String(booking.listingId)!==String(listing.listingId||listing.id))
  throw new Error('Matching booking and listing required');
 const status=String(booking.paymentStatus||'').toLowerCase();
 if(!['paid','succeeded'].includes(status) || booking.stripeRefundId || Number(booking.refundAmount||0)>0 ||
    ['cancelled','declined','expired'].includes(String(booking.status||'')))
  throw new Error('Completed payment without refund required for transaction confirmation');
 const cents=Math.round(Number(booking.orderValue||0)*100);
 if(!Number.isSafeInteger(cents)||cents<=0)throw new Error('Invalid rental amount');
 if(!fs.existsSync(fontFile))throw new Error('PDF Lithuanian font package not installed');
 const renter=clean(booking.customerLegalKind==='company'?
  (booking.customerCompanyName||'Įmonės pavadinimas nepatvirtintas'):
  (booking.customerName||'Nuomininkas pagal sutartį'));
 const supplier=clean(supplierName);
 const doc=new PDFDocument({size:'A4',margin:48,compress:true,info:{
   Title:'RentInOrbit – nuomos sandorio patvirtinimas',Author:'RentInOrbit',
   Subject:'Informacinis nuomos sandorio patvirtinimas – ne sąskaita faktūra'
 }});
 const chunks=[];
 doc.on('data',part=>chunks.push(part));
 const ended=new Promise((resolve,reject)=>{doc.on('error',reject);doc.on('end',()=>resolve(Buffer.concat(chunks)))});
 doc.registerFont('Lithuanian',fontFile);
 doc.font('Lithuanian');
 if(fs.existsSync(brandLogoFile)){doc.image(brandLogoFile,48,36,{fit:[220,62]});doc.x=48;doc.y=110;}
 else doc.fillColor('#164cab').fontSize(18).text('RentInOrbit').moveDown(.7);
 doc.fillColor('#142437').fontSize(19).text('Nuomos sandorio patvirtinimas');
 doc.moveDown(.35).fontSize(10).fillColor('#b42a2a')
   .text('NE SĄSKAITA FAKTŪRA. RentInOrbit nėra nuomojamo daikto pardavėjas.');
 doc.moveDown(1).fontSize(11).fillColor('#142437')
   .text('Užsakymo numeris: '+clean(booking.bookingId))
   .text('Nuomotojas: '+supplier)
   .text('Nuomininkas: '+renter)
   .text('Daiktas: '+clean(listing.title||'Nuomojamas daiktas'))
   .text('Nuomos laikotarpis: '+clean(booking.startDate)+' – '+clean(booking.endDate))
   .text('Apmokėjimo būsena: apmokėta')
   .moveDown(.8)
   .fontSize(13).text('Nuomos sandorio suma: '+money(cents))
   .moveDown(1.2).fontSize(10).fillColor('#64748b')
   .text('Šis dokumentas patvirtina platformoje užregistruotą nuomos sandorį. Jis nepatvirtina jokios asmens mokestinės registracijos ir nepakeičia teisės aktų nustatyta tvarka išrašomos nuomos sąskaitos ar sutarties. RentInOrbit tarpininkavimo mokestis yra atskiras platformos sandoris.')
   .moveDown(.6).text('Norėdami pagrįsti įmonės apskaitos išlaidas, išsaugokite nuomos sutartį, mokėjimo įrodymą ir tinkamą nuomotojo apskaitos dokumentą, kai jo reikalaujama.');
 doc.end();
 return await ended;
}
