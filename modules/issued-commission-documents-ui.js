(function(){
 const panel=document.getElementById('supplierPaymentsPanel');if(!panel)return;
 const copy={
  lt:['Mano užsakymų komisinio dokumentai','Komercinių dokumentų peržiūra (SINTETINIAI)','Iš anksto paruošti sintetiniai įrašai. Negalioja apskaitai; tikroji numeracija neaktyvuota.','Jau išrašyti dokumentai pagal išsaugotus gavėjo ir užsakymo duomenis.','Dokumentai pagal užsakymą:','Išrašytų komisinio dokumentų dar nėra.','Užsakymas','Kreditinė','Komisinio sąskaita','Pradinė sąskaita','Atsisiųsti PDF','Dokumentų įkelti nepavyko. Atidarykite išmokas iš naujo.','Ieškoti pagal užsakymą arba dokumento numerį','Atitinkančių dokumentų nerasta.'],
  en:['Commission documents for my bookings','Commercial document preview (SYNTHETIC)','Preloaded synthetic records. Not valid for accounting; live numbering is not enabled.','Issued documents based on the saved recipient and booking details.','Documents by booking:','No commission documents have been issued yet.','Booking','Credit note','Commission invoice','Original invoice','Download PDF','Could not load documents. Reopen Payouts to try again.','Search by booking or document number','No matching documents.'],
  es:['Documentos de comisiones de mis reservas','Vista previa de documentos comerciales (SINTÉTICOS)','Registros sintéticos precargados. No son válidos para contabilidad; la numeración real no está activa.','Documentos emitidos con los datos guardados del destinatario y la reserva.','Documentos por reserva:','Aún no se han emitido documentos de comisiones.','Reserva','Nota de abono','Factura de comisión','Factura original','Descargar PDF','No se pudieron cargar los documentos. Vuelve a abrir Cobros.','Buscar por reserva o número de documento','No se encontraron documentos.'],
  de:['Provisionsdokumente zu meinen Buchungen','Vorschau der Geschäftsdokumente (SYNTHETISCH)','Vorab bereitgestellte Testdatensätze. Nicht für die Buchhaltung; die echte Nummerierung ist nicht aktiv.','Ausgestellte Dokumente mit den gespeicherten Empfänger- und Buchungsdaten.','Dokumente nach Buchung:','Es wurden noch keine Provisionsdokumente ausgestellt.','Buchung','Gutschrift','Provisionsrechnung','Ursprüngliche Rechnung','PDF herunterladen','Die Dokumente konnten nicht geladen werden. Öffnen Sie Auszahlungen erneut.','Nach Buchung oder Dokumentnummer suchen','Keine passenden Dokumente.'],
  ru:['Документы по комиссии для моих бронирований','Предпросмотр коммерческих документов (ТЕСТОВЫЕ)','Предварительно загруженные тестовые записи. Не подходят для бухучёта; реальная нумерация не активна.','Выданные документы по сохранённым данным получателя и бронирования.','Документы по бронированиям:','Документы по комиссии пока не выданы.','Бронирование','Кредит-нота','Счёт за комиссию','Исходный счёт','Скачать PDF','Документы не загрузились. Откройте раздел выплат заново.','Поиск по бронированию или номеру документа','Нет подходящих документов.']
 };
 const lang=()=>String(window.RentInOrbitI18n?.getLanguage?.()||document.documentElement.lang||'lt').slice(0,2);
 const owner=()=>typeof stripeStatusOwner==='function'?stripeStatusOwner():null;
 const section=document.createElement('section');section.id='rioIssuedCommissionDocuments';section.className='dashboard-panel';section.hidden=true;section.tabIndex=-1;
 section.style.minWidth='0';section.style.overflowWrap='anywhere';
 const title=document.createElement('h3'),notice=document.createElement('p'),status=document.createElement('p'),list=document.createElement('div'),label=document.createElement('label'),search=document.createElement('input'),prompt=document.createElement('span');
 search.type='search';label.className='field';label.append(prompt,search);status.setAttribute('role','status');section.append(title,notice,label,status,list);panel.append(section);
 let version=0,cached=null,promise=null,boundOwner=null,failed=false;
 function draw(){
  const locale=lang(),words=copy[locale]||copy.en;
  list.replaceChildren();prompt.textContent=words[12];section.hidden=!cached&&!failed;
  label.hidden=!cached?.documents.length;
  title.textContent=cached?.syntheticPreview?words[1]:words[0];
  notice.textContent=cached?cached.syntheticPreview?words[2]:words[3]:'';
  if(!cached){status.textContent=failed?words[11]:'';return;}
  const needle=search.value.trim().toLowerCase();
  const docs=cached.documents.filter(d=>!needle||[d.bookingId,d.number,d.originalNumber].some(value=>String(value||'').toLowerCase().includes(needle)));
  status.textContent=docs.length?words[4]:cached.documents.length?words[13]:words[5];
  const groups=new Map();for(const d of docs){if(!groups.has(d.bookingId))groups.set(d.bookingId,[]);groups.get(d.bookingId).push(d);}
  const amount=new Intl.NumberFormat(copy[locale]?locale:'en',{style:'currency',currency:'EUR'});
  for(const [booking,items] of groups){const card=document.createElement('article');card.dataset.issuedBooking=booking;const h=document.createElement('h4');h.textContent=words[6]+' '+booking;card.append(h);
   for(const d of items.sort((a,b)=>a.id-b.id)){const row=document.createElement('p');row.dataset.issuedKind=d.kind;
    row.textContent=(d.kind==='credit'?words[7]:words[8])+' '+d.number+' · '+(d.kind==='credit'?'−':'')+amount.format(d.amountCents/100)+' · '+String(d.issuedAt).slice(0,10);
    if(d.originalNumber){const relation=document.createElement('span');relation.textContent=' · '+words[9]+': '+d.originalNumber;row.append(relation);}
    const link=document.createElement('a');link.href=d.url;link.className='secondary';link.textContent=words[10];link.style.display='block';link.style.whiteSpace='normal';row.append(link);card.append(row);}
   list.append(card);}
 }
 function clear(){version++;cached=null;promise=null;boundOwner=null;failed=false;search.value='';draw();}
 async function load(){
  const active=owner();if(!active||!panel.classList.contains('open'))return null;
  if(boundOwner===active&&cached)return section;
  if(boundOwner===active&&promise)return promise;
  clear();boundOwner=active;const ticket=version;
  const valid=()=>ticket===version&&owner()===active&&panel.classList.contains('open');
  promise=(async()=>{try{
   const response=await fetch('/api/supplier/issued-commission-documents',{credentials:'same-origin',cache:'no-store'});if(!valid())return null;
   if(!response.ok){failed=![401,403,404].includes(response.status);draw();return failed?section:null;}
   const data=await response.json();if(!valid())return null;
   if(data.documentClass!=='commercial'||typeof data.syntheticPreview!=='boolean'||!Array.isArray(data.documents))return null;
   const documents=data.documents.filter(d=>d&&['invoice','credit'].includes(d.kind)&&typeof d.bookingId==='string'&&Number.isSafeInteger(d.amountCents)&&d.amountCents>=0&&/^RIO-\d{4}-\d{6}$/.test(d.number)&&/^\/api\/supplier\/issued-commission-documents\/[1-9]\d*\.pdf$/.test(d.url)&&d.syntheticPreview===data.syntheticPreview);
   cached={syntheticPreview:data.syntheticPreview,documents};draw();return section;
  }catch{if(valid()){failed=true;draw();return section;}return null;}
  finally{if(ticket===version)promise=null;}})();
  return promise;
 }
 search.addEventListener('input',draw);
 document.addEventListener('rentinorbit:language-changed',draw);
 document.addEventListener('rentinorbit:auth-ui-updated',()=>{if(boundOwner!==owner()){clear();if(panel.classList.contains('open'))load();}});
 new MutationObserver(()=>{if(panel.classList.contains('open'))load();else clear();}).observe(panel,{attributes:true,attributeFilter:['class']});
 window.rioIssuedCommissionDocuments={show:load};
 if(panel.classList.contains('open'))load();
})();
