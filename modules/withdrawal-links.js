(function(){
 const copy={lt:'Atsisakyti sutarties čia',en:'Withdraw from contract here',es:'Desistir del contrato aquí',de:'Hier vom Vertrag zurücktreten',ru:'Отказаться от договора здесь'};
 const checkoutCopy={"lt":"Kai taikoma, nuotolinės paslaugų sutarties atsisakymo terminas yra 14 dienų nuo sudarymo. Taikymo sritis ir išimtys nurodytos nuomos taisyklėse.","en":"Where applicable, the withdrawal period is 14 days from conclusion of the distance service contract. See the rental terms for scope and exceptions.","es":"Cuando corresponda, el plazo de desistimiento es de 14 días desde la celebración del contrato a distancia. Consulte las condiciones de alquiler.","de":"Soweit anwendbar, beträgt die Widerrufsfrist 14 Tage ab Fernabsatzvertragsschluss. Einzelheiten und Ausnahmen stehen in den Mietbedingungen.","ru":"Если право отказа применимо, срок составляет 14 дней со дня заключения дистанционного договора. Условия и исключения указаны в правилах аренды."};
 const language=()=>window.RentInOrbitI18n?.getLanguage?.()||'lt';
 window.contractWithdrawalLabel=()=>copy[language()]||copy.lt;
 function localize(){
  for(const note of document.querySelectorAll('[data-checkout-withdrawal]')){
   note.textContent=checkoutCopy[language()]||checkoutCopy.lt;
  }
  for(const anchor of document.querySelectorAll('[data-contract-withdrawal]')){
   anchor.textContent=window.contractWithdrawalLabel();
   const url=new URL(anchor.href);
   url.searchParams.set('lang',language());
   anchor.href=url.pathname+url.search;
  }
 }
 document.addEventListener('rentinorbit:language-changed',localize);
 document.addEventListener('click',event=>{
  const anchor=event.target.closest?.('[data-contract-withdrawal]');
  if(anchor)localize();
 });
 localize();
}());
