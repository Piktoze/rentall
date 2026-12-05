(function(){
 const panel=document.getElementById('supplierPaymentsPanel'),button=document.getElementById('openStripeDashboardBtn');
 if(!panel||!button)return;
 const rows={
  setupDetails:['Išmokų parengties informacija','Payout setup details','Detalles de la configuración de cobros','Details zur Auszahlungseinrichtung','Сведения о настройке выплат'],
  scheduleDetails:['Kaip veikia išmokų dažnis?','How does the payout schedule work?','¿Cómo funciona la frecuencia de cobros?','Wie funktioniert der Auszahlungszeitplan?','Как работает график выплат?'],
  dashboard:['Tvarkyti banko sąskaitą per Stripe (TEST)','Manage bank account in Stripe (TEST)','Gestionar cuenta bancaria en Stripe (TEST)','Bankkonto in Stripe verwalten (TEST)','Управление банковским счётом в Stripe (TEST)'],
  liveDashboard:['Tvarkyti banko sąskaitą ir išmokas','Manage bank account and payouts','Gestionar cuenta bancaria y cobros','Bankkonto und Auszahlungen verwalten','Управлять банковским счётом и выплатами'],
  liveBankHow:['Saugioje mokėjimų partnerio aplinkoje galite pakeisti banko sąskaitą ir peržiūrėti išmokas. Pakeitę duomenis grįžkite čia ir atnaujinkite būseną.','Use our payments partner’s secure dashboard to change your bank account and view payouts. After changing your details, return here and refresh your status.','En el panel seguro de nuestro proveedor de pagos puedes cambiar la cuenta bancaria y consultar tus cobros. Después de cambiar los datos, vuelve aquí y actualiza el estado.','Ändere dein Bankkonto und prüfe deine Auszahlungen im sicheren Bereich unseres Zahlungspartners. Kehre nach Änderungen hierher zurück und aktualisiere den Status.','Изменить банковский счёт и посмотреть выплаты можно в защищённом кабинете платёжного партнёра. После изменений вернитесь сюда и обновите статус.'],
  bankHow:['Stripe formoje pasirinkite „Balance“ arba „Account settings“ ir pridėkite ar pakeiskite išmokų sąskaitą. Naudokite tik bandomuosius duomenis. Pakeitę grįžkite čia ir atnaujinkite būseną.','In Stripe, open Balance or Account settings to add or change your payout account. Use test details only. Return here and refresh the status after changing it.','En Stripe, abre Saldo o Configuración de la cuenta para añadir o cambiar la cuenta de cobro. Usa solo datos de prueba. Después vuelve aquí y actualiza el estado.','Öffnen Sie in Stripe den Saldo oder die Kontoeinstellungen, um Ihr Auszahlungskonto hinzuzufügen oder zu ändern. Verwenden Sie nur Testdaten. Kehren Sie anschließend zurück und aktualisieren Sie den Status.','В Stripe откройте «Баланс» или настройки аккаунта, чтобы добавить или изменить счёт для выплат. Используйте только тестовые данные. Затем вернитесь сюда и обновите статус.'],
  setup:['Norėdami pradėti, atidarykite Stripe patvirtinimą aukščiau, jei jis pasiekiamas. Banko duomenis įveskite tik Stripe.','To get started, use the Stripe verification button above if available. Enter bank details only in Stripe.','Para empezar, abre la verificación de Stripe si está disponible. Introduce los datos bancarios solo en Stripe.','Starten Sie die Stripe-Verifizierung oben, sofern verfügbar. Geben Sie Bankdaten ausschließlich in Stripe ein.','Чтобы начать, откройте проверку Stripe выше, если она доступна. Вводите банковские данные только в Stripe.'],
  unavailable:['Banko savitarna šiuo metu nepasiekiama. Banko duomenų čia įvesti nereikia.','Bank self-service is not available here right now. Do not enter bank details here.','La gestión bancaria no está disponible aquí por ahora. No introduzcas datos bancarios aquí.','Die Bank-Selbstverwaltung ist hier derzeit nicht verfügbar. Geben Sie hier keine Bankdaten ein.','Управление счётом здесь пока недоступно. Не вводите здесь банковские данные.'],
  frequency:['Išmokų dažnis','Payout frequency','Frecuencia de cobros','Auszahlungshäufigkeit','Периодичность выплат'],
  notVerified:['Stripe dažnio dar nepatvirtino.','Stripe schedule not verified.','Stripe aún no ha confirmado la frecuencia.','Der Stripe-Zeitplan wurde nicht bestätigt.','График Stripe не подтверждён.'],
  schedules:['Dažnis taikomas išmokoms iš Stripe balanso, o ne pervedimui už konkretų užsakymą. Jei Stripe leidžia keisti dažnį, tai daroma Stripe nustatymuose.','This schedule applies to payouts from your Stripe balance, not transfers for a particular booking. If Stripe lets you change it, do so in Stripe settings.','La frecuencia se aplica a cobros desde tu saldo de Stripe, no a transferencias de una reserva concreta. Si Stripe permite cambiarla, hazlo en sus ajustes.','Dieser Zeitplan gilt für Auszahlungen aus Ihrem Stripe-Guthaben, nicht für einzelne Buchungsüberweisungen. Falls Stripe Änderungen erlaubt, nehmen Sie diese in den Stripe-Einstellungen vor.','График относится к выплатам с баланса Stripe, а не к переводам за отдельное бронирование. Если Stripe разрешает изменения, внесите их в настройках Stripe.'],
  manual:['Rankinis','Manual','Manual','Manuell','Вручную'],
  daily:['Kasdien','Daily','Diaria','Täglich','Ежедневно'],
  weekly:['Kas savaitę','Weekly','Semanal','Wöchentlich','Еженедельно'],
  monthly:['Kas mėnesį','Monthly','Mensual','Monatlich','Ежемесячно'],
  history:['Banko išmokų istorija','Bank payout history','Historial de cobros bancarios','Verlauf der Bankauszahlungen','История выплат на банковский счёт'],
  recent:['Naujausios Stripe patikrintos būsenos. Visą išmokų istoriją rasite Stripe, jei savitarna pasiekiama.','Latest statuses verified by Stripe. View the full payout history in Stripe when self-service is available.','Últimos estados verificados por Stripe. Consulta todo el historial en Stripe cuando esté disponible.','Die zuletzt von Stripe bestätigten Status. Den vollständigen Verlauf finden Sie in Stripe, sofern der Zugang verfügbar ist.','Последние статусы, подтверждённые Stripe. Полная история доступна в Stripe, если открыт доступ к кабинету.'],
  noHistory:['Patikrintų banko išmokų čia dar nėra.','There are no verified bank payouts to show here yet.','Aún no hay cobros bancarios verificados que mostrar aquí.','Hier liegen noch keine bestätigten Bankauszahlungen vor.','Здесь пока нет подтверждённых банковских выплат.'],
  historyUnknown:['Banko išmokų istorija čia nepatvirtinta.','Bank payout history is not verified here.','El historial bancario no está verificado aquí.','Der Verlauf der Bankauszahlungen wurde hier nicht bestätigt.','История банковских выплат здесь не подтверждена.'],
  pending:['Stripe laukia, kol išsiųs išmoką','Waiting for Stripe to send','Pendiente de envío por Stripe','Stripe wartet auf den Versand','Ожидает отправки Stripe'],
  in_transit:['Išmoka pakeliui','Payout on its way','Cobro en camino','Auszahlung unterwegs','Выплата в пути'],
  paid:['Stripe pažymėjo kaip išmokėtą; gavimo banke nepatvirtinome','Marked paid by Stripe; bank receipt not confirmed here','Stripe lo marcó como pagado; la recepción bancaria no se ha verificado aquí','Stripe meldet die Auszahlung als bezahlt; Geldeingang nicht bestätigt','Stripe отметил как выплаченную; поступление в банк здесь не подтверждено'],
  failed:['Išmoka nepavyko. Patikrinkite Stripe pranešimą ir banko duomenis.','Payout failed. Check the Stripe notice and your bank details.','El cobro falló. Revisa el aviso de Stripe y tus datos bancarios.','Auszahlung fehlgeschlagen. Prüfen Sie den Hinweis in Stripe und Ihre Bankdaten.','Выплата не прошла. Проверьте уведомление Stripe и банковские реквизиты.'],
  canceled:['Išmoka atšaukta','Payout canceled','Cobro cancelado','Auszahlung storniert','Выплата отменена'],
  notes:['Pervedimas į Stripe balansą dar nėra išmoka bankui.','A transfer to your Stripe balance is not a bank payout.','Una transferencia al saldo de Stripe no es un cobro bancario.','Eine Überweisung auf das Stripe-Guthaben ist keine Bankauszahlung.','Перевод на баланс Stripe — не выплата на банковский счёт.'],
  loading:['Atidaroma saugi Stripe forma…','Opening the secure Stripe screen…','Abriendo la pantalla segura de Stripe…','Stripe wird sicher geöffnet …','Открывается защищённая страница Stripe…'],
  retry:['Stripe lango atidaryti nepavyko. Atnaujinkite būseną ir pabandykite dar kartą.','Could not open Stripe. Refresh your status and try again.','No se pudo abrir Stripe. Actualiza el estado y vuelve a intentarlo.','Stripe konnte nicht geöffnet werden. Aktualisieren Sie den Status und versuchen Sie es erneut.','Не удалось открыть Stripe. Обновите статус и повторите попытку.'],
  provider:['Stripe šiame režime dar neleidžia atidaryti savitarnos. Banko duomenų čia neįveskite.','Stripe does not currently allow self-service in this mode. Do not enter bank details here.','Stripe no permite la gestión en este modo por ahora. No introduzcas datos bancarios aquí.','Stripe erlaubt den Selbstservice in diesem Modus derzeit nicht. Geben Sie hier keine Bankdaten ein.','Stripe пока не разрешает самообслуживание в этом режиме. Не вводите здесь банковские данные.'],
  expired:['Stripe nuoroda nebegalioja. Jei savitarna pasiekiama, atidarykite ją dar kartą.','The Stripe link expired. Open it again if self-service is available.','El enlace de Stripe ha caducado. Vuelve a abrirlo si está disponible.','Der Stripe-Link ist abgelaufen. Öffnen Sie ihn erneut, sofern der Zugang verfügbar ist.','Ссылка Stripe истекла. Откройте её снова, если доступ разрешён.'],
  docs:['Komisinių dokumentai','Commission documents','Documentos de comisiones','Provisionsdokumente','Документы по комиссии'],
  payouts:['Išmokų istorija','Payout history','Historial de cobros','Auszahlungsverlauf','История выплат'],
  noDocs:['Komisinių dokumentai šiame režime nepasiekiami.','Commission documents are not available in this mode.','Los documentos de comisiones no están disponibles en este modo.','Provisionsdokumente sind in diesem Modus nicht verfügbar.','Документы по комиссии недоступны в этом режиме.']
 };
 const langs=['lt','en','es','de','ru'];
 const lang=()=>String(window.RentInOrbitI18n?.getLanguage?.()||document.documentElement.lang||'lt').slice(0,2);
 const t=key=>rows[key]?.[langs.indexOf(lang())]??rows[key]?.[1]??'';
 const currentOwner=()=>typeof stripeStatusOwner==='function'?stripeStatusOwner():null;
 const make=(tag,cls)=>Object.assign(document.createElement(tag),cls?{className:cls}:{});
 const actions=make('div','stripe-action-stack');
 const how=make('p','muted'),state=make('p');state.setAttribute('role','status');
 const fallback=panel.querySelector('[data-self-service-copy="bankHelp"]');
 const supportLink=fallback?.parentElement?.querySelector('[data-self-service-copy="support"]');
 const box=fallback?.parentElement;if(!box)return;
 box.append(actions,how,state);actions.append(button);button.removeAttribute('data-i18n-text');button.dataset.i18nSkip='';
 const steps=panel.querySelector('.connect-card .setup-steps');
 const setupDetails=make('details','payout-disclosure'),setupSummary=make('summary');
 if(steps){
  const actionMessage=panel.querySelector('#stripeLiveMessage');
  if(actionMessage)actionMessage.after(setupDetails);else steps.before(setupDetails);
  setupDetails.append(setupSummary,steps);
 }
 const cadence=make('section','dashboard-panel'),freq=make('h4'),interval=make('p'),help=make('p','muted');
 const scheduleDetails=make('details','payout-disclosure'),scheduleSummary=make('summary');
 const history=make('section','dashboard-panel'),historyTitle=make('h4'),historyHelp=make('p','muted'),list=make('ul');
 history.id='rioP2PayoutHistory';history.tabIndex=-1;
 scheduleDetails.append(scheduleSummary,help);
 cadence.append(freq,interval,scheduleDetails);history.append(historyTitle,historyHelp,list);
 box.append(cadence,history);
 const docsNotice=make('p');docsNotice.setAttribute('role','status');panel.append(docsNotice);
 const quick=document.getElementById('supplierFinanceOverview')?.querySelector('.panel-head');
 const documentsButton=make('button','secondary'),historyButton=make('button','secondary');
 for(const b of [documentsButton,historyButton]){b.type='button';b.dataset.i18nSkip='';quick?.append(b);}
 let serial=0,current=null,busy=false,message='',noticeVersion=0;
 let refreshQuery=new URLSearchParams(location.search).get('stripe_dashboard')==='refresh';
 if(refreshQuery){const url=new URL(location.href);url.searchParams.delete('stripe_dashboard');window.history.replaceState({},document.title,url.pathname+url.search+url.hash);}
 const managementMode=(st,owner)=>{
  if(!owner||owner!==currentOwner()||!st||st.demo===true||!/^acct_[A-Za-z0-9]+$/.test(st.accountId||''))return '';
  if(st.connectApi==='v1_express_sct_live'&&st.detailsSubmitted===true&&['needs_information','active'].includes(st.state))return 'live';
  if(st.connectApi==='v2_recipient_sct_test'&&st.testExpressDashboardEligible===true&&st.state==='active'&&st.recipientTransfersReady===true)return 'test';
  return '';
 };
 const statuses=new Set(['pending','in_transit','paid','failed','canceled']);
 const intervals=new Set(['manual','daily','weekly','monthly']);
 function draw(){
  const {st,owner}=current||{},mode=managementMode(st,owner);
  const scope=st&&st.demo!==true&&/^(v2_recipient_sct_(live|test)|v1_express_sct_live)$/.test(st.connectApi||'')&&/^acct_[A-Za-z0-9]+$/.test(st.accountId||'');
  button.textContent=t(mode==='live'?'liveDashboard':'dashboard');button.hidden=!mode;button.disabled=!mode||busy;
  if(fallback)fallback.hidden=!!mode||st?.state==='not_created'||st?.state==='needs_information';
  if(supportLink)supportLink.hidden=!!mode;
  how.textContent=t(mode==='live'?'liveBankHow':mode==='test'?'bankHow':st?.state==='not_created'||st?.state==='needs_information'?'setup':'unavailable');
  state.textContent=t(message||(refreshQuery&&owner?'expired':''));
  setupSummary.textContent=t('setupDetails');scheduleSummary.textContent=t('scheduleDetails');
  freq.textContent=t('frequency');const value=scope?st.payoutSchedule?.interval:null;
  interval.textContent=t(intervals.has(value)?value:'notVerified');help.textContent=t('schedules');
  historyTitle.textContent=t('history');list.replaceChildren();
  historyHelp.textContent=t('historyUnknown');
  documentsButton.textContent=t('docs');historyButton.textContent=t('payouts');
  if(!scope)return;
  const observed=st.connectApi==='v2_recipient_sct_test'&&Array.isArray(st.testPayoutHistory)?st.testPayoutHistory:st.lastBankPayout?[st.lastBankPayout]:null;
  if(!observed)return;
  const checked=observed.filter(r=>r?.currency==='eur'&&Number.isSafeInteger(r.amount)&&r.amount>0&&statuses.has(r.status)).slice(0,12);
  historyHelp.textContent=checked.length?t('notes')+' '+t('recent'):t('noHistory');
  const money=new Intl.NumberFormat(lang()||'en',{style:'currency',currency:'EUR'});
  for(const entry of checked){const li=make('li');li.textContent=money.format(entry.amount/100)+' · '+t(entry.status);list.append(li);}
 }
 function render(st,owner){
  const before=current;
  if(!before||before.owner!==owner||before.st?.accountId!==st?.accountId||managementMode(before.st,before.owner)!==managementMode(st,owner)||!st){
    serial++;busy=false;message='';
  }
  current={st:owner&&owner===currentOwner()?st:null,owner};draw();
 }
 button.addEventListener('click',async()=>{
  const {st,owner}=current||{},mode=managementMode(st,owner);if(busy||!mode)return;
  const ticket=++serial;busy=true;message='loading';refreshQuery=false;draw();
  try{
   const res=await fetch('/api/stripe/connect/login-link',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:'{}'});
   const info=await res.json();
   if(ticket!==serial||managementMode(current?.st,owner)!==mode||st.accountId!==current?.st?.accountId)return;
   if(!res.ok){message=['SCT_ONBOARDING_PROVIDER_ACCESS_DENIED','SCT_ONBOARDING_TEST_DASHBOARD_NOT_READY','SCT_ONBOARDING_LIVE_V1_DASHBOARD_NOT_READY'].includes(info.code)?'provider':'retry';return;}
   const url=new URL(info.url);
   if(info.mode!==mode||info.accountId!==st.accountId||url.protocol!=='https:'||!['accounts.stripe.com','connect.stripe.com','dashboard.stripe.com'].includes(url.hostname)||url.port||url.username||url.password)
    throw Error('Untrusted Stripe link');
   location.assign(url.href);
  }catch{if(ticket===serial)message='retry';}
  finally{if(ticket===serial){busy=false;draw();}}
 });
 function visibleTestDocuments(){
  const target=document.getElementById('rioOwnedCommissionDocuments');
  if(!target||!target.hidden)return Promise.resolve(target||null);
  return new Promise(resolve=>{
   const observer=new MutationObserver(()=>{if(!target.hidden)finish(target);});
   const timer=setTimeout(()=>finish(null),1500);
   function finish(result){observer.disconnect();clearTimeout(timer);resolve(result);}
   observer.observe(target,{attributes:true,attributeFilter:['hidden']});
  });
 }
 function openPayouts(){
  if(!currentOwner())return false;
  document.dispatchEvent(new CustomEvent('rentinorbit:open-supplier-payouts'));
  document.getElementById('supplierPaymentsBtn')?.click();
  return true;
 }
 historyButton.addEventListener('click',()=>{if(openPayouts())requestAnimationFrame(()=>history.focus());});
 documentsButton.addEventListener('click',async()=>{
  if(!openPayouts())return;
  const owner=currentOwner(),ticket=++noticeVersion;docsNotice.textContent='';
  const target=await window.rioIssuedCommissionDocuments?.show?.()||await visibleTestDocuments();
  if(ticket!==noticeVersion||owner!==currentOwner()||!panel.classList.contains('open'))return;
  if(target){target.tabIndex=-1;target.focus();}else docsNotice.textContent=t('noDocs');
 });
 document.addEventListener('rentinorbit:auth-ui-updated',()=>{
  const owner=currentOwner();
  if(current?.owner!==owner){noticeVersion++;docsNotice.textContent='';render(null,owner);}
 });
 document.addEventListener('rentinorbit:language-changed',draw);
 window.rioP2Payout={render};
 render(null,currentOwner());
})();
