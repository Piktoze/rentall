/* Display-only booking guidance. Payment eligibility and actions stay server-authoritative. */
(function(){
  const locales=['lt','en','es','de','ru'];
  const labels={
    waiting:['Laukite nuomotojo patvirtinimo. Kol kas mokėti nereikia.','Wait for the owner to confirm. No payment is needed yet.','Espera la confirmación del propietario. Aún no tienes que pagar.','Warte auf die Bestätigung des Vermieters. Jetzt ist keine Zahlung nötig.','Дождитесь подтверждения владельца. Пока платить не нужно.'],
    pay:['Nuomotojas patvirtino. Atidarykite mokėjimą šiame užsakyme.','The owner confirmed. Open payment on this booking.','El propietario confirmó. Abre el pago en esta reserva.','Der Vermieter hat bestätigt. Öffne die Zahlung in dieser Buchung.','Владелец подтвердил. Откройте оплату в этом заказе.'],
    processing:['Mokėjimas apdorojamas. Nemokėkite dar kartą; vėliau patikrinkite būseną.','Payment is processing. Do not pay again; check the status later.','El pago se está procesando. No vuelvas a pagar; revisa el estado más tarde.','Die Zahlung wird verarbeitet. Zahle nicht erneut und prüfe den Status später.','Платёж обрабатывается. Не платите повторно; проверьте статус позже.'],
    deposit:['Nuoma apmokėta. Patikrinkite, ar šiame užsakyme siūloma rezervuoti užstatą kortelėje.','Rent is paid. Check this booking for the option to authorize the deposit on your card.','El alquiler está pagado. Comprueba si puedes autorizar el depósito en tu tarjeta desde esta reserva.','Die Miete ist bezahlt. Prüfe, ob du die Kaution in dieser Buchung auf der Karte reservieren kannst.','Аренда оплачена. Проверьте, можно ли зарезервировать залог на карте в этом заказе.'],
    accept:['Peržiūrėkite ir patvirtinkite nuomos sutartį šiame užsakyme.','Review and accept the rental agreement on this booking.','Revisa y acepta el contrato de alquiler en esta reserva.','Prüfe und bestätige den Mietvertrag in dieser Buchung.','Проверьте и подтвердите договор аренды в этом заказе.'],
    pickup:['Pasiruoškite išdavimo kodą ir parodykite jį nuomotojui tik perduodant daiktą.','Get your pickup code and show it to the owner only at handover.','Prepara tu código de recogida y muéstralo al propietario solo durante la entrega.','Rufe den Abholcode ab und zeige ihn dem Vermieter erst bei der Übergabe.','Получите код выдачи и покажите его владельцу только при передаче вещи.'],
    handover:['Patikrinkite perdavimo laiką, vietą ir sutartį šiame užsakyme.','Check the handover time, location and agreement on this booking.','Consulta la hora y el lugar de entrega y el contrato de esta reserva.','Prüfe Übergabezeit, Ort und Vertrag in dieser Buchung.','Проверьте время, место передачи и договор в этом заказе.'],
    active:['Grąžinkite daiktą sutartu laiku. Jei rodomas grąžinimo kodas, pateikite jį tik grąžindami.','Return the item on time. If shown a return code, use it only at return.','Devuelve el artículo a tiempo. Si ves un código de devolución, úsalo solo al devolverlo.','Gib den Artikel pünktlich zurück. Nutze einen angezeigten Rückgabecode erst bei der Rückgabe.','Верните вещь вовремя. Если есть код возврата, используйте его только при возврате.'],
    returned:['Daiktas grąžintas. Šiame užsakyme stebėkite užbaigimą ir užstato būseną.','The item has been returned. Check this booking for completion and deposit status.','El artículo se ha devuelto. Consulta el cierre y el estado del depósito en esta reserva.','Der Artikel wurde zurückgegeben. Prüfe Abschluss und Kautionsstatus in dieser Buchung.','Вещь возвращена. Проверьте завершение заказа и статус залога.'],
    complete:['Nuoma baigta. Jei siūloma, palikite atsiliepimą.','The rental is complete. Leave a review if available.','El alquiler ha finalizado. Deja una reseña si está disponible.','Die Miete ist abgeschlossen. Hinterlasse eine Bewertung, falls verfügbar.','Аренда завершена. Оставьте отзыв, если эта возможность доступна.'],
    cancelled:['Rezervacija atšaukta. Čia galite patikrinti mokėjimo ir užstato būsenas.','The booking was cancelled. Check payment and deposit status here.','La reserva se canceló. Consulta aquí el estado del pago y del depósito.','Die Buchung wurde storniert. Prüfe hier Zahlungs- und Kautionsstatus.','Заказ отменён. Здесь можно проверить статус оплаты и залога.'],
    refunded:['Mokėjimas grąžintas. Patikrinkite užsakymo ir užstato būsenas.','The payment was refunded. Check booking and deposit status.','El pago se reembolsó. Consulta el estado de la reserva y del depósito.','Die Zahlung wurde erstattet. Prüfe Buchungs- und Kautionsstatus.','Платёж возвращён. Проверьте статус заказа и залога.'],
    ended:['Ši užklausa nebegalioja. Jei daiktas vis dar reikalingas, peržiūrėkite kitus pasiūlymus.','This request is closed. If you still need an item, look for another offer.','Esta solicitud está cerrada. Si aún necesitas el artículo, busca otra oferta.','Diese Anfrage ist geschlossen. Wenn du noch einen Artikel brauchst, suche ein anderes Angebot.','Заявка закрыта. Если вещь ещё нужна, найдите другое предложение.'],
    dispute:['Klausimas nagrinėjamas. Patikrinkite naujausią informaciją užsakyme; papildomai nemokėkite.','An issue is being reviewed. Check this booking for updates; do not make another payment.','Se está revisando una incidencia. Consulta las novedades en la reserva y no vuelvas a pagar.','Ein Problem wird geprüft. Prüfe den Stand der Buchung und zahle nicht erneut.','Проблема на рассмотрении. Проверьте обновления заказа и не платите повторно.'],
    check:['Patikrinkite užsakymo detales ir tuo metu rodomus veiksmus.','Check the booking details and the actions currently available.','Consulta los detalles de la reserva y las acciones disponibles.','Prüfe die Buchungsdetails und die aktuell verfügbaren Aktionen.','Проверьте детали заказа и доступные действия.'],
    help:['Pagalba dėl šio etapo','Help with this step','Ayuda con este paso','Hilfe zu diesem Schritt','Помощь на этом этапе'],
    paymentHelp:['Pagalba dėl mokėjimo ar užstato','Payment or deposit help','Ayuda sobre pagos o depósitos','Hilfe zu Zahlung oder Kaution','Помощь с оплатой или залогом'],
    expiredCard:['Kortelės galiojimas pasibaigęs. Pasirinkite kitą kortelę.','This card has expired. Use another card.','Esta tarjeta ha caducado. Usa otra tarjeta.','Diese Karte ist abgelaufen. Verwende eine andere Karte.','Срок действия карты истёк. Используйте другую карту.'],
    cardDetails:['Patikrinkite kortelės duomenis saugioje Stripe formoje.','Check the card details in the secure Stripe form.','Revisa los datos de la tarjeta en el formulario seguro de Stripe.','Prüfe die Kartendaten im sicheren Stripe-Formular.','Проверьте данные карты в защищённой форме Stripe.'],
    declined:['Bankas nepatvirtino kortelės operacijos. Pasirinkite kitą kortelę arba kreipkitės į banką.','The bank did not approve the card transaction. Use another card or contact your bank.','El banco no aprobó la operación. Usa otra tarjeta o consulta a tu banco.','Die Bank hat die Kartenzahlung nicht genehmigt. Nutze eine andere Karte oder kontaktiere deine Bank.','Банк не одобрил операцию. Используйте другую карту или обратитесь в банк.'],
    authentication:['Bankas nepatvirtino tapatybės. Bandykite dar kartą ir užbaikite banko patikrą.','Bank verification was not completed. Try again and finish the bank’s verification.','La verificación bancaria no terminó. Vuelve a intentarlo y completa la verificación.','Die Bankprüfung war nicht abgeschlossen. Versuche es erneut und schließe die Bankprüfung ab.','Проверка банка не завершена. Повторите попытку и завершите проверку банка.'],
    final:['Šio mokėjimo kartoti nereikia. Atnaujinkite užsakymą ir patikrinkite jo būseną.','Do not repeat this payment. Refresh the booking and check its status.','No repitas este pago. Actualiza la reserva y revisa su estado.','Wiederhole diese Zahlung nicht. Aktualisiere die Buchung und prüfe ihren Status.','Не повторяйте платёж. Обновите заказ и проверьте его статус.'],
    depositPrereq:['Užstatą galima rezervuoti tik apmokėjus nuomą. Patikrinkite užsakymo būseną.','The deposit is authorized only after rent is paid. Check the booking status.','El depósito se autoriza después de pagar el alquiler. Consulta el estado de la reserva.','Die Kaution wird erst nach Zahlung der Miete reserviert. Prüfe den Buchungsstatus.','Залог резервируется только после оплаты аренды. Проверьте статус заказа.'],
    paymentUnavailable:['Mokėjimo formos atidaryti nepavyko. Patikrinkite užsakymo būseną ir bandykite vėliau.','The payment form could not open. Check the booking status and try later.','No se pudo abrir el formulario de pago. Consulta el estado de la reserva e inténtalo más tarde.','Das Zahlungsformular konnte nicht geöffnet werden. Prüfe den Buchungsstatus und versuche es später.','Не удалось открыть форму оплаты. Проверьте статус заказа и повторите позже.'],
    paymentUnknown:['Mokėjimo baigties patvirtinti nepavyko. Prieš bandydami dar kartą, patikrinkite užsakymo būseną.','The payment result could not be confirmed. Check the booking status before trying again.','No se pudo confirmar el resultado del pago. Consulta la reserva antes de volver a intentarlo.','Das Zahlungsergebnis konnte nicht bestätigt werden. Prüfe die Buchung vor einem erneuten Versuch.','Не удалось подтвердить результат оплаты. Проверьте заказ перед повторной попыткой.'],
    depositUnknown:['Užstato rezervavimo baigties patvirtinti nepavyko. Prieš bandydami vėl, patikrinkite užstato būseną užsakyme.','The deposit authorization result could not be confirmed. Check deposit status on the booking before trying again.','No se pudo confirmar la retención del depósito. Consulta su estado antes de volver a intentarlo.','Die Kautionsreservierung konnte nicht bestätigt werden. Prüfe ihren Status vor einem erneuten Versuch.','Не удалось подтвердить резервирование залога. Проверьте его статус перед повторной попыткой.']
  };
  const lower=value=>String(value??'').trim().toLowerCase();
  const locale=()=>{const l=lower(window.RentInOrbitI18n?.getLanguage?.()||document.documentElement.lang).split('-')[0];return locales.includes(l)?l:'lt'};
  const t=key=>labels[key][locales.indexOf(locale())];
  function errorKey(err,stage,phase){
    const c=lower(err?.code), d=lower(err?.decline_code);
    if(c==='booking_payment_final'||c==='payment_intent_unexpected_state')return 'final';
    if(c==='supplier_confirmation_required')return 'waiting';
    if(c==='rental_payment_required')return 'depositPrereq';
    if(c==='stripe_dispute_reconciliation_required')return 'dispute';
    if(c==='expired_card'||d==='expired_card')return 'expiredCard';
    if(['incorrect_number','invalid_number','incorrect_cvc','invalid_cvc','invalid_expiry_month','invalid_expiry_year','incomplete_number','incomplete_cvc','incomplete_expiry'].includes(c))return 'cardDetails';
    if(c==='payment_intent_authentication_failure'||d==='authentication_required')return 'authentication';
    if(c==='card_declined'||d==='insufficient_funds')return 'declined';
    if(stage==='deposit')return 'depositUnknown';
    return phase==='initialize'?'paymentUnavailable':'paymentUnknown';
  }
  function nextKey(b,card){
    const s=lower(b?.status), p=lower(b?.paymentStatus||b?.payment_status), d=lower(b?.securityDepositStatus||b?.depositStatus||b?.deposit_status);
    if(['cancelled','canceled'].includes(s))return 'cancelled';
    if(p==='refunded')return 'refunded';
    if(['declined','expired','rejected'].includes(s))return 'ended';
    if(['disputed','on_hold'].includes(s))return 'dispute';
    if(s==='completed')return 'complete';
    if(s==='returned')return 'returned';
    if(['active','return_requested'].includes(s))return 'active';
    if(p==='processing')return 'processing';
    if(s==='pending'||s==='requested')return 'waiting';
    if(s==='confirmed'||s==='approved'){
      // Do not infer standalone payment authorization or pickup from a browser-only state.
      if(s==='confirmed'&&['','unpaid','requires_payment_method','requires_confirmation'].includes(p))return 'pay';
      if(['paid','succeeded'].includes(p)){
        if(Number(b?.securityDepositAmount)>0&&(!d||['not_required','authorization_pending'].includes(d)))return 'deposit';
        if(card?.querySelector('[data-rio-trust-renter="accept"]'))return 'accept';
        if(card?.querySelector('[data-rio-trust-renter="pickup"]'))return 'pickup';
      }
      return 'handover';
    }
    return 'check';
  }
  const snapshots=new WeakMap();
  window.rioP2PaymentText=Object.freeze({
    error:(err,stage,phase='confirm')=>t(errorKey(err,stage,phase)),
    next:(b,card)=>t(nextKey(b,card))
  });
  const helpHref=(section='renters')=>'/help?lang='+encodeURIComponent(locale())+'#'+section;
  function setText(el,copy){if(el&&el.textContent!==copy)el.textContent=copy}
  function ensureHelp(parent,kind){
    if(!parent)return;
    let a=parent.querySelector('a[data-rio-p2-help]');
    if(!a){a=document.createElement('a');a.className='muted';a.dataset.rioP2Help='';parent.append(a);}
    setText(a,t(kind));a.href=helpHref();
  }
  function mount(){
    window.customerBookingNextAction=b=>t(nextKey(b,null));
    const host=document.getElementById('customerBookingsList');
    const panel=document.getElementById('securePaymentPanel');
    const explain=()=>{
      if(panel&&!panel.hidden)ensureHelp(panel,'paymentHelp');
      host?.querySelectorAll('.customer-booking-card[data-booking-id]').forEach(card=>{
        const booking={status:card.dataset.bookingStatus,paymentStatus:card.dataset.paymentStatus,...snapshots.get(card)};
        // Only refine action copy whose control was actually rendered by the trust endpoint.
        if(card.querySelector('[data-rio-trust-renter="accept"],[data-rio-trust-renter="pickup"]')||card.querySelector('a[data-rio-p2-help]')){
          const next=t(nextKey(booking,card));
          const current=card.querySelector('.rio-booking-next');
          if(card.querySelector('[data-rio-trust-renter="accept"],[data-rio-trust-renter="pickup"]'))setText(current,next);
        }
        ensureHelp(card.querySelector('.customer-booking-actions'),'help');
      });
    };
    document.addEventListener('rentinorbit:booking-selected',e=>{
      const b=e.detail?.booking;if(!b?.bookingId)return;
      const card=Array.from(host?.querySelectorAll('.customer-booking-card[data-booking-id]')||[]).find(x=>x.dataset.bookingId===String(b.bookingId));
      if(!card)return;
      snapshots.set(card,b);
      queueMicrotask(explain);
    });
    if(host)new MutationObserver(explain).observe(host,{childList:true,subtree:true});
    if(panel)new MutationObserver(explain).observe(panel,{attributes:true,attributeFilter:['hidden']});
    document.addEventListener('rentinorbit:language-changed',explain);
    explain();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});
  else mount();
})();
