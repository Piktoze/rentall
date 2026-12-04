// Checkout progress only. The optional sign-in handoff is tab-local and kept in
// memory by app.js; no contact or delivery data is stored in browser storage.
(function(){
 const tr=k=>window.RentInOrbitI18n?.t?.(k)||k;
 try{sessionStorage.removeItem('rentinorbit:checkout:draft:v1');}catch{}
 try{localStorage.removeItem('rentinorbit_delivery_details');}catch{}
 function status(step){
   const el=document.getElementById('v137CheckoutStatus');if(!el)return;
   const phase=step<=2?1:(step===3?2:3),label=phase===1?tr('Rental & handover'):phase===2?tr('Your details'):window.rioSelfServiceText('review');
   el.querySelector('strong').textContent=label;
   el.querySelector('span').textContent=tr('Part')+' '+phase+' '+tr('of')+' 3';
 }
 document.addEventListener('rentinorbit:checkout-step',e=>{
   const n=Number(e.detail?.step||1);status(n);
   const active=document.querySelector('.checkout-step[data-step="'+n+'"]');
   if(active&&matchMedia('(max-width: 700px)').matches)active.querySelector('h2')?.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
 });
})();
