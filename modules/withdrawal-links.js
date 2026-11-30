(function(){
 const copy={lt:'Atsisakyti sutarties čia',en:'Withdraw from contract here',es:'Desistir del contrato aquí',de:'Hier vom Vertrag zurücktreten',ru:'Отказаться от договора здесь'};
 const language=()=>window.RentInOrbitI18n?.getLanguage?.()||'lt';
 window.contractWithdrawalLabel=()=>copy[language()]||copy.lt;
 function localize(){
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
