// Plain text only. Keep the five supported locales aligned.
(function(){
 const rows={
  review:['Peržiūrėti užklausą','Review request','Revisar solicitud','Anfrage prüfen','Проверить заявку'],
  request:['Siųsti rezervacijos užklausą','Send booking request','Enviar solicitud de reserva','Buchungsanfrage senden','Отправить заявку на бронирование'],
  requestNote:['Pateikite užklausą. Kortelės duomenys įvedami tik saugioje Stripe formoje, jei ši rodoma.','Send your request. Enter card details only if the secure Stripe form appears.','Envía tu solicitud. Introduce los datos de la tarjeta solo si aparece el formulario seguro de Stripe.','Sende deine Anfrage. Gib Kartendaten nur ein, wenn das sichere Stripe-Formular erscheint.','Отправьте заявку. Вводите данные карты только в защищённой форме Stripe, если она появится.'],
  rentalTotal:['Nuoma ir pristatymas','Rental and delivery','Alquiler y entrega','Miete und Lieferung','Аренда и доставка'],
  hold:['Užstatas: atskira laikina rezervacija kortelėje','Deposit: separate temporary card hold','Depósito: retención temporal separada en la tarjeta','Kaution: separater vorübergehender Kartenbetrag','Залог: отдельная временная блокировка на карте'],
  resume:['Prisijungti ir tęsti šią užklausą','Sign in and continue this request','Iniciar sesión y continuar esta solicitud','Anmelden und diese Anfrage fortsetzen','Войти и продолжить эту заявку'],
  activate:['Aktyvuoti išmokas','Activate payouts','Activar cobros','Auszahlungen aktivieren','Активировать выплаты'],
  continueSetup:['Tęsti patvirtinimą','Continue verification','Continuar verificación','Verifizierung fortsetzen','Продолжить проверку'],
  stripeNote:["„Stripe“ yra mūsų mokėjimų partneris. Atidarytoje saugioje formoje pateikite banko sąskaitos numerį (IBAN) ir, jei prašoma, patvirtinkite tapatybę.","Stripe is our payments partner. Enter your bank account number (IBAN) in the secure form and verify your identity if asked.","Stripe es nuestro proveedor de pagos. Introduce el número de tu cuenta (IBAN) en el formulario seguro y verifica tu identidad si se te solicita.","Stripe ist unser Zahlungspartner. Gib deine Bankverbindung (IBAN) im sicheren Formular ein und bestätige bei Bedarf deine Identität.","Stripe — наш платёжный партнёр. Укажите номер банковского счёта (IBAN) в защищённой форме и при необходимости подтвердите личность."],
  payoutPanel:['Patikrinkite išmokų parengtį ir banko būseną.','Check payout setup and bank status.','Comprueba la configuración de cobros y el estado del banco.','Prüfe die Auszahlungsbereitschaft und den Bankstatus.','Проверьте готовность выплат и статус банковского счёта.'],
  bankHelp:['Dėl banko sąskaitos keitimo kreipkitės į pagalbą.','Contact support to change your bank account.','Contacta con soporte para cambiar tu cuenta bancaria.','Wende dich an den Support, um dein Bankkonto zu ändern.','Для смены банковского счёта обратитесь в службу поддержки.'],
  transferred:['Pervesta į Stripe balansą','Transferred to Stripe balance','Transferido al saldo de Stripe','Auf Stripe-Guthaben überwiesen','Переведено на баланс Stripe'],
  recordedSplit:['Užregistruotas paskirstymas','Recorded split','Reparto registrado','Erfasste Aufteilung','Распределение записано'],
  forecast:['Prognozė','Forecast','Previsión','Prognose','Прогноз'],
  transferReady:['Pervedimai į Stripe balansą','Transfers to your Stripe balance','Transferencias a tu saldo de Stripe','Überweisungen auf dein Stripe-Guthaben','Переводы на баланс Stripe'],
  bankReady:['Stripe išmokos į banką','Stripe payouts to your bank','Pagos de Stripe a tu banco','Stripe-Auszahlungen auf dein Bankkonto','Выплаты Stripe на банковский счёт'],
  bankPaid:['Stripe pažymėjo išmoką kaip išsiųstą; banko gavimas nepatvirtintas.','Stripe marked the payout as paid; receipt by the bank is not confirmed.','Stripe marcó el pago como enviado; el ingreso bancario no está confirmado.','Stripe meldet die Auszahlung als ausgeführt; der Bankeingang ist nicht bestätigt.','Stripe отметил выплату как отправленную; поступление в банк не подтверждено.'],
  testMode:['Bandomoji Stripe aplinka. Tikros išmokos nevykdomos.','Stripe test environment. No real payouts.','Entorno de pruebas de Stripe. No hay pagos reales.','Stripe-Testumgebung. Keine echten Auszahlungen.','Тестовая среда Stripe. Реальных выплат нет.'],
  support:['Susisiekti su pagalba','Contact support','Contactar con soporte','Support kontaktieren','Связаться с поддержкой'],
  personal:['Asmeniniai duomenys ir nustatymai','Personal details and settings','Datos personales y ajustes','Persönliche Daten und Einstellungen','Личные данные и настройки'],
  messages:['Žinutės','Messages','Mensajes','Nachrichten','Сообщения'],
  listingChecklist:['Pasiruoškite nuotraukas, kainą, datas ir perdavimo informaciją. Skelbimas viešinamas tik patvirtinus.','Get your photos, price, dates and handover details ready. Your listing is not public until approved.','Prepara las fotos, el precio, las fechas y los datos de entrega. El anuncio solo será público tras aprobarse.','Halte Fotos, Preis, Termine und Übergabedaten bereit. Das Inserat wird erst nach Freigabe veröffentlicht.','Подготовьте фото, цену, даты и условия передачи. Объявление станет публичным после одобрения.'],
  listingHelp:['Pagalba dėl skelbimo','Listing help','Ayuda con anuncios','Hilfe zum Inserat','Помощь с объявлением'],
  bookingHelp:['Pagalba dėl rezervacijos','Booking help','Ayuda con reservas','Hilfe zur Buchung','Помощь с бронированием'],
  invalidLogin:['Patikrinkite el. paštą ir slaptažodį. Jei reikia, atkurkite slaptažodį.','Check your email and password, or reset your password.','Comprueba tu correo y contraseña o restablécela.','Prüfe E-Mail und Passwort oder setze das Passwort zurück.','Проверьте почту и пароль или восстановите пароль.'],
  emailExists:['Šiuo el. paštu jau sukurta paskyra. Prisijunkite arba atkurkite slaptažodį.','This email already has an account. Sign in or reset your password.','Ya existe una cuenta con ese correo. Inicia sesión o restablece tu contraseña.','Für diese E-Mail-Adresse gibt es bereits ein Konto. Melde dich an oder setze dein Passwort zurück.','На эту почту уже зарегистрирован аккаунт. Войдите или восстановите пароль.'],
  authFailed:['Nepavyko tęsti. Patikrinkite duomenis ir bandykite dar kartą.','Could not continue. Check your details and try again.','No se pudo continuar. Revisa los datos e inténtalo de nuevo.','Fortfahren nicht möglich. Prüfe deine Angaben und versuche es erneut.','Не удалось продолжить. Проверьте данные и повторите попытку.'],
  loadingPayment:['Ruošiamas saugus mokėjimas…','Preparing secure payment…','Preparando el pago seguro…','Sichere Zahlung wird vorbereitet…','Подготавливаем безопасную оплату…'],
  paymentUnavailable:['Mokėjimo formos atidaryti nepavyko.','The payment form could not open.','No se pudo abrir el formulario de pago.','Das Zahlungsformular konnte nicht geöffnet werden.','Не удалось открыть форму оплаты.'],
  cancelSummary:['Atšaukti rezervaciją? Nuomos grąžinimas ir užstato atlaisvinimas yra atskiri veiksmai. Jų būsenas matysite užsakyme.','Cancel this booking? A rent refund and a deposit release are separate. Check their status in the booking.','¿Cancelar la reserva? El reembolso del alquiler y la liberación del depósito son distintos. Consulta sus estados en la reserva.','Buchung stornieren? Mieterstattung und Freigabe der Kaution sind getrennt. Prüfe den Status in der Buchung.','Отменить бронирование? Возврат аренды и разблокировка залога выполняются отдельно. Статус указан в бронировании.'],
  receipt:['Nuomos sandorio patvirtinimas (PDF)','Rental transaction confirmation (PDF)','Confirmación de la transacción (PDF)','Bestätigung der Miettransaktion (PDF)','Подтверждение сделки аренды (PDF)'],
  deliveryMethod:['Kaip norite gauti daiktą?','How would you like to get the item?','¿Cómo quieres recibir el artículo?','Wie möchtest du den Artikel erhalten?','Как вы хотите получить предмет?'],
  pickupFree:['Atsiimsiu pats: 0 €','Pick up: €0','Recogida: 0 €','Abholung: 0 €','Самовывоз: 0 €'],
  toAddress:['Pristatymas nurodytu adresu','Delivery to your address','Entrega a tu dirección','Lieferung an deine Adresse','Доставка по вашему адресу'],
  noDelivery:['Pristatymas nesiūlomas','Delivery not offered','Entrega no disponible','Keine Lieferung verfügbar','Доставка не предлагается'],
  pickupOnly:['Nuomotojas siūlo tik atsiėmimą.','The owner offers pickup only.','El propietario solo ofrece recogida.','Der Vermieter bietet nur Abholung an.','Доступен только самовывоз.'],
  deliveryNote:['Pristatymas galimas nuomotojo aptarnaujamoje teritorijoje. Kaina tikrinama prieš rezervaciją.','Delivery is available in the owner’s service area. The price is checked before booking.','La entrega está disponible en la zona del propietario. El precio se comprueba antes de reservar.','Lieferung ist im Gebiet des Vermieters möglich. Der Preis wird vor der Buchung geprüft.','Доставка доступна в зоне владельца. Цена проверяется до бронирования.'],
  unavailableListing:['Skelbimo nebėra. Pasirinkite kitą daiktą.','This listing is no longer available. Choose another item.','El anuncio ya no está disponible. Elige otro artículo.','Dieses Inserat ist nicht mehr verfügbar. Wähle einen anderen Artikel.','Объявление больше недоступно. Выберите другой предмет.']
 };
 const t=key=>rows[key]?.[['lt','en','es','de','ru'].indexOf(String(window.RentInOrbitI18n?.getLanguage?.()||document.documentElement.lang||'lt').slice(0,2))]||rows[key]?.[1]||key;
 window.rioSelfServiceText=t;
 function apply(){
   document.querySelectorAll('[data-self-service-copy]').forEach(el=>{el.textContent=t(el.dataset.selfServiceCopy);});
   const lang=(window.RentInOrbitI18n?.getLanguage?.()||document.documentElement.lang||'lt').slice(0,2);
   document.querySelectorAll('[data-help-section]').forEach(el=>{el.href='/help?lang='+encodeURIComponent(lang)+'#'+encodeURIComponent(el.dataset.helpSection);});
 }
 document.addEventListener('DOMContentLoaded',apply);
 document.addEventListener('rentinorbit:language-changed',apply);
})();
