(function(){
 const rows={
  heading:['Mokėjimo kortelės','Payment cards','Tarjetas de pago','Zahlungskarten','Платёжные карты'],
  disabled:['Kortelių išsaugojimas šiuo metu nepasiekiamas. Kai rezervacijos mokėjimas galimas, Stripe galite atsiskaityti kortelės neišsaugodami.','Saving cards is not available here. When booking payment is available, you can pay through Stripe without saving your card.','Aquí no se pueden guardar tarjetas. Cuando esté disponible el pago de una reserva, podrás pagar con Stripe sin guardar la tarjeta.','Das Speichern von Karten ist hier nicht verfügbar. Sobald Buchungszahlungen möglich sind, kannst du über Stripe zahlen, ohne die Karte zu speichern.','Сохранение карт здесь недоступно. Когда оплата бронирования доступна, можно заплатить через Stripe без сохранения карты.'],
  test:['Tik TEST. Naudokite tik Stripe bandomąją kortelę.','TEST only. Use a Stripe test card only.','Solo TEST. Usa únicamente una tarjeta de prueba de Stripe.','Nur TEST. Verwende ausschließlich eine Stripe-Testkarte.','Только TEST. Используйте только тестовую карту Stripe.'],
  add:['Pridėti kortelę','Add a card','Añadir tarjeta','Karte hinzufügen','Добавить карту'],
  save:['Išsaugoti kortelę Stripe','Save card with Stripe','Guardar tarjeta en Stripe','Karte bei Stripe speichern','Сохранить карту в Stripe'],
  remove:['Pašalinti','Remove','Eliminar','Entfernen','Удалить'],
  removeAsk:['Pašalinti išsaugotą kortelę, kurios paskutiniai skaitmenys','Remove the saved card ending in','¿Eliminar la tarjeta guardada que termina en','Gespeicherte Karte mit Endziffern entfernen:','Удалить сохранённую карту с последними цифрами'],
  empty:['Išsaugotų kortelių nėra.','No saved cards.','No hay tarjetas guardadas.','Keine gespeicherten Karten.','Нет сохранённых карт.'],
  saved:['Kortelė išsaugota. Pinigai nenuskaičiuoti.','Card saved. No charge was made.','Tarjeta guardada. No se ha realizado ningún cargo.','Karte gespeichert. Es wurde nichts abgebucht.','Карта сохранена. Списание не выполнялось.'],
  removed:['Kortelė pašalinta.','Card removed.','Tarjeta eliminada.','Karte entfernt.','Карта удалена.'],
  consent:['Pridėta kortelė bus išsaugota Stripe, kad vėliau galėtumėte ją pasirinkti patys. Automatiškai nenuskaičiuosime.','Stripe will save this card so you can select it yourself later. No automatic charge.','Stripe guardará esta tarjeta para que puedas seleccionarla más adelante. No se cobrará automáticamente.','Stripe speichert diese Karte, damit du sie später selbst auswählen kannst. Keine automatische Abbuchung.','Stripe сохранит карту, чтобы вы могли выбрать её позже. Автоматического списания не будет.'],
  wait:['Palaukite, kol baigsis mokėjimas, ir bandykite dar kartą.','Wait for the payment to finish, then try again.','Espera a que termine el pago e inténtalo de nuevo.','Warte bis die Zahlung abgeschlossen ist und versuche es erneut.','Дождитесь завершения оплаты и повторите попытку.'],
  verify:['Stripe dar nepatvirtino kortelės. Patikrinkite kortelės duomenis arba atnaujinkite sąrašą.','Stripe has not confirmed the card yet. Check the card details or refresh the list.','Stripe aún no ha confirmado la tarjeta. Revisa los datos o actualiza la lista.','Stripe hat die Karte noch nicht bestätigt. Prüfe die Daten oder aktualisiere die Liste.','Stripe ещё не подтвердил карту. Проверьте данные или обновите список.'],
  failed:['Kortelių tvarkymas kol kas nepasiekiamas. Jei mokėjimas galimas, galite atsiskaityti kortelės neišsaugodami.','Card management is unavailable for now. If payment is available, you can still pay without saving a card.','La gestión de tarjetas no está disponible por ahora. Si el pago está disponible, puedes pagar sin guardar la tarjeta.','Die Kartenverwaltung ist derzeit nicht verfügbar. Wenn Zahlungen möglich sind, kannst du trotzdem ohne Speichern zahlen.','Управление картами временно недоступно. Если оплата доступна, можно заплатить без сохранения карты.'],
  checkout:['Norėdami apmokėti neišsaugodami kortelės, naudokite naują kortelę ir nepažymėkite išsaugojimo, jei toks pasirinkimas rodomas.','To pay without saving a card, use a new card and leave the save option unchecked if shown.','Para pagar sin guardar una tarjeta, usa una tarjeta nueva y deja sin marcar la opción de guardarla si aparece.','Um ohne Speichern zu zahlen, nutze eine neue Karte und lass die Speicheroption aus, falls sie angezeigt wird.','Чтобы заплатить без сохранения карты, используйте новую карту и не отмечайте сохранение, если такой вариант показан.'],
  deposit:['Užstato autorizacija yra atskira. Ji neišsaugo kortelės būsimoms rezervacijoms.','The deposit authorization is separate. It does not save the card for future bookings.','La autorización del depósito es independiente. No guarda la tarjeta para futuras reservas.','Die Kautionsautorisierung ist separat. Sie speichert die Karte nicht für künftige Buchungen.','Авторизация залога выполняется отдельно. Она не сохраняет карту для будущих бронирований.']
 };
 const dialog=()=>document.getElementById('personalSettingsDialog');
 const owner=()=>String(currentServerUser?.userId||'');
 const lang=()=>String(window.RentInOrbitI18n?.getLanguage?.()||document.documentElement.lang||'lt').slice(0,2);
 const t=k=>rows[k]?.[['lt','en','es','de','ru'].indexOf(lang())]||rows[k]?.[1]||k;
 let panel=null,enabled=false,config=null,mount=null,version=0,mode=null,configRequested=false;
 function current(v){return v===version&&panel?.isConnected&&dialog()?.open;}
 function msg(k){panel?.querySelector('[role=status]')?.replaceChildren(k?document.createTextNode(t(k)):'');}
 function error(err){return err?.code==='TEST_CARD_PAYMENT_IN_PROGRESS'?'wait':err?.code==='TEST_CARD_SETUP_INCOMPLETE'?'verify':'failed';}
 function reset(){
  version++;mount?.destroy();mount=null;mode=null;panel?.remove();panel=null;
 }
 function button(el,copy,fn){
  const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent=t(copy);el.append(b);
  b.addEventListener('click',fn);return b;
 }
 async function load(v){
  const data=await apiJson('/api/customer/test-cards');
  if(!current(v))return;
  const list=panel.querySelector('[data-p2-card-list]');list.replaceChildren();
  if(!data.cards?.length){list.textContent=t('empty');return;}
  for(const card of data.cards){
   const li=document.createElement('li'),text=document.createElement('span');
   const expiry=card.expiryMonth&&card.expiryYear?' · '+String(card.expiryMonth).padStart(2,'0')+'/'+String(card.expiryYear):'';
   text.textContent=(card.brand||'card').toUpperCase()+' •••• '+card.last4+expiry;
   li.append(text);list.append(li);
   button(li,'remove',async e=>{
    if(!current(v)||!confirm(t('removeAsk')+' '+card.last4+'?'))return;
    const b=e.currentTarget;b.disabled=true;
    try{await apiJson('/api/customer/test-cards/'+encodeURIComponent(card.id),{method:'DELETE'});if(current(v)){await load(v);msg('removed');}}
    catch(err){if(current(v))msg(error(err));}
    finally{if(current(v))b.disabled=false;}
   });
  }
 }
 async function start(v,b){
  if(!current(v)||mode)return;
  mode='setup';b.disabled=true;msg(null);
  try{
   const attempt=await apiJson('/api/customer/test-cards/setup',{
    method:'POST',body:JSON.stringify({attemptId:crypto.randomUUID()})
   });
   if(!current(v))return;
   await loadStripeJs();
   if(!current(v))return;
   const client=Stripe(config.stripePublishableKey);
   const fields=client.elements({clientSecret:attempt.clientSecret,locale:lang()});
   mount=fields.create('payment',{wallets:{applePay:'never',googlePay:'never'}});
   const form=panel.querySelector('[data-p2-card-setup]');
   mount.mount(form);
   const save=button(panel,'save',async e=>{
    const s=e.currentTarget;s.disabled=true;
    try{
     const url=new URL(location.pathname,location.origin);url.searchParams.set('rio_test_card_setup','1');
     const result=await client.confirmSetup({elements:fields,redirect:'if_required',confirmParams:{return_url:url.href}});
     if(!current(v))return;
     if(result.error||result.setupIntent?.status!=='succeeded'){msg('verify');s.disabled=false;return;}
     await apiJson('/api/customer/test-cards/finalize',{method:'POST',body:JSON.stringify({setupIntentId:attempt.setupIntentId})});
     if(!current(v))return;
     mount?.destroy();mount=null;save.remove();mode=null;b.disabled=false;
     await load(v);msg('saved');
    }catch(err){if(current(v)){msg(error(err));s.disabled=false;}}
   });
  }catch(err){if(current(v)){mount?.destroy();mount=null;mode=null;b.disabled=false;msg(error(err));}}
 }
 function render(){
  const target=dialog();
  if(!target?.open||!owner()){reset();return;}
  if(panel)return;
  panel=document.createElement('section');panel.className='rio-p2-card-panel';
  const h=document.createElement('h3'),p=document.createElement('p'),status=document.createElement('p'),list=document.createElement('ul'),setup=document.createElement('div');
  h.textContent=t('heading');p.textContent=t(enabled?'test':'disabled');
  status.setAttribute('role','status');list.dataset.p2CardList='';setup.dataset.p2CardSetup='';
  panel.append(h,p,status,list,setup);target.insertBefore(panel,target.lastElementChild);
  const v=version;
  if(enabled){
   const note=document.createElement('p');note.textContent=t('consent');panel.append(note);
   button(panel,'add',e=>start(v,e.currentTarget));
   load(v).catch(err=>{if(current(v))msg(error(err));});
  }
 }
 async function init(){
  const target=dialog();if(!target)return;
  target.addEventListener('close',reset);
  async function configRead(){
   if(configRequested)return;
   configRequested=true;
   try{config=await apiJson('/api/config',{cache:'no-store'});enabled=config.testCardWalletEnabled===true&&String(config.stripePublishableKey||'').startsWith('pk_test_');}catch{}
   if(target.open){reset();render();}
  }
  new MutationObserver(()=>{if(target.open){render();void configRead();}else reset();}).observe(target,{attributes:true,attributeFilter:['open']});
  document.addEventListener('rentinorbit:auth-ui-updated',()=>{
   if(!owner()||target.dataset.owner!==owner()){if(target.open)target.close();reset();}
  });
  document.addEventListener('rentinorbit:language-changed',()=>{if(target.open&&!mode){reset();render();}});
  const u=new URL(location.href);
  if(u.searchParams.get('rio_test_card_setup')==='1'){
   const id=u.searchParams.get('setup_intent');
   for(const k of ['rio_test_card_setup','setup_intent','setup_intent_client_secret','redirect_status'])u.searchParams.delete(k);
   history.replaceState(null,'',u.pathname+u.search+u.hash);
   if(/^seti_[a-zA-Z0-9]+$/.test(id||''))void apiJson('/api/customer/test-cards/finalize',{method:'POST',body:JSON.stringify({setupIntentId:id})}).catch(()=>{});
  }
 }
 function checkout({deposit=false,unavailable=false,hide=false}={}){
  const panel=document.getElementById('securePaymentPanel'),host=document.getElementById('stripePaymentElement');
  if(!panel||!host)return;
  let p=panel.querySelector('[data-p2-card-choice]');
  if(!p){p=document.createElement('p');p.dataset.p2CardChoice='';p.className='secure-note';host.before(p);}
  p.hidden=hide;p.textContent=t(deposit?'deposit':unavailable?'failed':'checkout');
 }
 window.rioP2Cards={checkout,text:t};
 document.addEventListener('DOMContentLoaded',init,{once:true});
})();
