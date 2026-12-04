// V145: server-checked listing → availability → exact-listing checkout handoff.
(function(){
 let checked=null, request=0;
 const selections=new Map();
 const nextDate=(iso,days=1)=>{const date=new Date(iso+'T00:00:00Z');date.setUTCDate(date.getUTCDate()+days);return date.toISOString().slice(0,10)};
 const invalidRange={lt:'Pasirinkite nuomos pabaigą po pradžios datos.',en:'Choose an end date after the start date.',es:'Elige una fecha de fin posterior a la fecha de inicio.',de:'Wähle ein Enddatum nach dem Startdatum.',ru:'Выберите дату окончания позже даты начала.'};
 const daysLabel={lt:'Paros',en:'Days',es:'Días',de:'Tage',ru:'Дни'};
 const bookingUnavailable={lt:'Rezervacijos ir mokėjimai dar neaktyvūs.',en:'Bookings and payments are not active yet.',es:'Las reservas y los pagos aún no están activos.',de:'Buchungen und Zahlungen sind noch nicht aktiv.',ru:'Бронирование и оплата пока недоступны.'};
 const today=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Vilnius",dateStyle:"short"}).format(new Date());
 const t=(key)=>window.RentInOrbitI18n?.t?.(key)||key;
 window.rentinorbitAvailabilityClass=day=>day.remainingQuantity<=0?'soldout':day.remainingQuantity<day.totalQuantity?'limited':'free';

 window.rentinorbitRenderAvailabilityCalendar=async()=>{
  if(!activeAvailabilityListing)return;
  const from=document.getElementById('availabilityFrom').value,to=document.getElementById('availabilityTo').value,quantity=Number(document.getElementById('availabilityQuantity').value||1),grid=document.getElementById('availabilityCalendarGrid');if(!from||!to)return;
  const sequence=request;
  grid.textContent=t('Checking live availability…');
  try{const data=await apiJson(`/api/rentals/calendar?listingId=${encodeURIComponent(activeAvailabilityListing.id)}&fromDate=${encodeURIComponent(from)}&toDate=${encodeURIComponent(to)}`);if(sequence!==request)return;grid.innerHTML=data.days.map(day=>`<div class="availability-day ${day.remainingQuantity<quantity?'soldout':window.rentinorbitAvailabilityClass(day)}"><b>${day.date}</b><small>${day.remainingQuantity} ${t('of')} ${day.totalQuantity} ${t('available')}</small></div>`).join('')}
  catch(err){if(sequence!==request)return;grid.innerHTML=`<div class="webhook-error">${escapeHtml(err.message||'Unknown error')}</div>`}
 };

 async function checkSelection(){
  if(!activeAvailabilityListing)return false;
  const from=document.getElementById('availabilityFrom')?.value||'';
  const to=document.getElementById('availabilityTo')?.value||'';
  const quantity=Math.max(1,Number(document.getElementById('availabilityQuantity')?.value||1));
  const result=document.getElementById('v145AvailabilityResult');
  const proceed=document.getElementById('v145AvailabilityContinue');
  const sequence=++request;
  const listing=activeAvailabilityListing;
  selections.set(String(listing.id),{from,to,quantity});
  proceed.disabled=true;checked=null;
  if(!from||!to||from<today()||to<=from){result.textContent=invalidRange[document.documentElement.lang]||invalidRange.en;result.dataset.state='error';return false}
  result.textContent=t('Checking live availability…');result.dataset.state='loading';
  try{

   const data=await fetchAvailability(activeAvailabilityListing.id,from,to,quantity);
   if(sequence!==request)return false;
   checked={...data,from,to,quantity};
   result.textContent=data.available?`${quantity} ${t(quantity===1?'unit':'units')} ${t('available for your full rental. Continue to reserve.')}`:`${t('Not enough inventory for the full rental.')} ${data.remainingQuantity||0} ${t('available')}.`;
   if(data.available){
    const money=new Intl.NumberFormat(document.documentElement.lang,{style:'currency',currency:'EUR'});
    const preview=calculateListingPreview(listing,{from,to,qty:quantity,mode:'local'});
    const deposit=Number(listing.deposit||0);
    result.textContent+=' · '+(daysLabel[document.documentElement.lang]||daysLabel.en)+': '+rentalDays(from,to)+' · '+t('Rental')+': '+money.format(preview.rental)+' · '+t('Deposit')+': '+money.format(deposit)+' · '+t('Total')+': '+money.format(preview.total+deposit);
   }
   result.dataset.state=data.available?'success':'error';proceed.disabled=!data.available;
   await renderAvailabilityCalendar();
   return Boolean(data.available);
  }catch(err){if(sequence!==request)return false;result.textContent=err.message||t('Live availability could not be checked. Try again.');result.dataset.state='error';return false}
 }

 window.rentinorbitOpenAvailabilityV145=async function(listingId){
  const listing=loadUniversalListings().find(l=>String(l.id)===String(listingId));if(!listing)return;
  activeAvailabilityListing=listing;checked=null;
  document.getElementById('availabilityTitle').textContent=`${listing.title} · ${t('Availability')}`;
  const todayIso=today(),ctx=selections.get(String(listingId))||getCurrentSearchContext();
  const from=ctx.from>=todayIso?ctx.from:todayIso;
  const to=ctx.to>from?ctx.to:nextDate(from,7);
  const fromEl=document.getElementById('availabilityFrom'),toEl=document.getElementById('availabilityTo'),qty=document.getElementById('availabilityQuantity');
  fromEl.min=todayIso;fromEl.value=from;toEl.min=nextDate(from);toEl.value=to;
  qty.max=String(Math.max(1,Number(listing.quantity||1)));qty.value=String(Math.min(Number(qty.max),Math.max(1,Number(ctx.quantity||ctx.qty||1))));
  document.getElementById('v145AvailabilityContinue').disabled=true;
  const modal=document.getElementById('availabilityModal');modal.classList.add('open');modal.setAttribute('aria-hidden','false');
  await checkSelection();
 };
 openAvailabilityCalendar=window.rentinorbitOpenAvailabilityV145;

 window.rentinorbitCheckoutAvailabilityPreflight=async({listing,startDate,endDate,quantity})=>{
  const status=document.getElementById('v145CheckoutPreflight');status.textContent=t('Checking live availability…');status.dataset.state='loading';
  if(!listing){status.textContent='This listing could not be resolved. Return to the listing and try again.';status.dataset.state='error';return false}
  try{
   const data=await fetchAvailability(listing.id,startDate,endDate,quantity);
   status.textContent=data.available?`${t('Available')} · ${data.remainingQuantity} ${t('remain after this reservation.')}`:`${t('Those dates are no longer available for')} ${quantity} ${t(quantity===1?'unit':'units')}. ${data.remainingQuantity||0} ${t('remain')}.`;
   status.dataset.state=data.available?'success':'error';return Boolean(data.available);
  }catch(err){status.textContent=err.message||t('Availability could not be verified. Try again.');status.dataset.state='error';return false}
 };

 const oldRefresh=document.getElementById('refreshAvailabilityBtn');
 if(oldRefresh){const fresh=oldRefresh.cloneNode(true);oldRefresh.replaceWith(fresh);fresh.addEventListener('click',checkSelection)}
 document.getElementById('availabilityFrom')?.addEventListener('change',e=>{const to=document.getElementById('availabilityTo');if(to){to.min=e.target.value?nextDate(e.target.value):today();if(to.value<=e.target.value)to.value=''}checkSelection();});
 document.getElementById('availabilityTo')?.addEventListener('change',checkSelection);
 const qtyInput=document.getElementById('availabilityQuantity');
 const checkQuantity=()=>{
  const listingId=activeAvailabilityListing?.id;
  if(!listingId)return;
  // A blur can dispatch change just before the Continue click. Don't clear
  // a result for the identical selection that input already checked.
  const prior=selections.get(String(listingId));
  const quantity=Math.max(1,Number(qtyInput.value||1));
  if(prior?.quantity===quantity&&prior.from===document.getElementById('availabilityFrom')?.value&&prior.to===document.getElementById('availabilityTo')?.value)return;
  void checkSelection();
 };
 qtyInput?.addEventListener('input',checkQuantity);
 qtyInput?.addEventListener('change',checkQuantity);
 document.getElementById('v145AvailabilityContinue')?.addEventListener('click',()=>{
  if(!activeAvailabilityListing||!checked?.available)return;
  if(document.body.classList.contains('listing-intake-only')){
   const result=document.getElementById('v145AvailabilityResult');
   result.textContent=bookingUnavailable[document.documentElement.lang]||bookingUnavailable.en;
   result.dataset.state='notice';
   return;
  }
  const prior=getTripContext()||{};
  localStorage.setItem('rentinorbit_trip_search',JSON.stringify({...prior,listingId:activeAvailabilityListing.id,country:activeAvailabilityListing.country||prior.country||'',city:prior.city||activeAvailabilityListing.city||'',from:checked.from,to:checked.to,qty:checked.quantity,keyword:'',category:'all'}));
  cart=[{name:activeAvailabilityListing.title,price:calculateListingPreview(activeAvailabilityListing,{from:checked.from,to:checked.to,qty:checked.quantity,mode:'local'}).rental}];renderCart();
  for(const id of ['availabilityModal','listingDetailModal']){const modal=document.getElementById(id);modal.classList.remove('open');modal.setAttribute('aria-hidden','true');}
  document.getElementById('checkoutBtn')?.click();
 });
 document.getElementById('closeAvailabilityModal')?.addEventListener('click',()=>document.getElementById('availabilityModal').setAttribute('aria-hidden','true'));
})();
