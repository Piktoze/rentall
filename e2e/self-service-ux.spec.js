import {test,expect} from '@playwright/test';
import {confirmSupplierDialog} from './supplier-consent-fixture.js';

test.beforeEach(({page})=>page.on('pageerror',err=>console.error('PAGE_ERROR',err.stack)));

const locales={
 lt:['Peržiūrėti užklausą','Siųsti rezervacijos užklausą','Kada galiu apmokėti rezervaciją?'],
 en:['Review request','Send booking request','When can I pay for my booking?'],
 es:['Revisar solicitud','Enviar solicitud de reserva','¿Cuándo puedo pagar mi reserva?'],
 de:['Anfrage prüfen','Buchungsanfrage senden','Wann kann ich meine Buchung bezahlen?'],
 ru:['Проверить заявку','Отправить заявку на бронирование','Когда можно оплатить бронирование?']
};

for(const width of [390,1280]) for(const [lang,[review,request,faq]] of Object.entries(locales)){
 test(`self-service copy and renter signup · ${width}px · ${lang}`,async({page})=>{
  await page.setViewportSize({width,height:900});
  await page.goto('/');
  await page.locator('#lang').selectOption(lang);
  await expect(page.locator('#payBtn')).toHaveText(request);
  await expect(page.locator('.checkout-step[data-step="5"] h2')).toHaveText(review);
  await expect(page.locator('[data-help-section="renters"]')).toHaveAttribute('href',`/help?lang=${lang}#renters`);
  if(width===390)await page.locator('[data-v120-mobile="account"]').click();
  else await page.locator('#supplierAuthBtn').click();
  await page.locator('[data-auth-tab="register"]').click();
  const reg=page.locator('#supplierRegisterForm');
  await expect(reg.locator('#regBusinessName')).toBeVisible();
  await expect(reg.locator('#regContactName')).toBeHidden();
  await expect(reg.locator('#regArea')).toBeHidden();
  await expect(reg.locator('#regPasswordConfirmation')).toBeVisible();
  expect(await page.locator('#authModal .auth-panel').evaluate(x=>x.scrollWidth-x.clientWidth)).toBeLessThan(3);
  await page.goto(`/help?lang=${lang}`);
  await expect(page.getByText(faq,{exact:true})).toBeVisible();
 });
}

async function makeCustomer(request,email){
 const response=await request.post('/api/auth/register',{data:{
  email,password:'UxDisposable123!',role:'customer',termsAccepted:true,displayName:'Synthetic customer'
 }});
 expect(response.ok()).toBeTruthy();
 return (await response.json()).user;
}
async function login(page,email,password='UxDisposable123!'){
 await page.locator('#loginEmail').fill(email);
 await page.locator('#loginPassword').fill(password);
 await page.locator('#supplierLoginForm button[type=submit]').click();
}

test('customer upgrades in place and cancelling the required disclosure does nothing',async({page,request})=>{
 const email='ux-upgrade-'+Date.now()+'@example.test';
 const original=await makeCustomer(request,email);
 await page.goto('/');
 await page.locator('#lang').selectOption('lt');
 await page.locator('#supplierAuthBtn').click();
 await login(page,email);
 await expect(page.locator('#supplierAuthBtn')).toContainText(email);
 await page.locator('#supplierAuthBtn').click();
 const add=page.locator('#supplierActionDrawer [data-supplier-action=add]');
 await add.click();
 const risk=page.locator('dialog[open]');
 await expect(risk.getByRole('checkbox')).toHaveCount(4);
 await page.keyboard.press('Escape');
 await expect(risk).toHaveCount(0);
 await expect(page.locator('#listingModal')).toBeHidden();
 expect((await (await page.request.get('/api/auth/me')).json()).user.role).toBe('customer');
 await page.locator('#supplierAuthBtn').click();
 await add.click();
 await confirmSupplierDialog(page,'Nuomotojo atsakomybės patvirtinimas');
 await expect(page.locator('#listingModal')).toBeVisible();
 const {user}=await (await page.request.get('/api/auth/me')).json();
 expect(user.userId).toBe(original.userId);
 expect(user.role).toBe('supplier');
 await page.locator('#closeListingModal').click();
 await page.locator('#supplierAuthBtn').click();
 await page.locator('[data-supplier-action=personal]').click();
 await expect(page.locator('#personalSettingsDialog')).toBeVisible();
 await expect(page.locator('[data-personal-identity]')).toContainText(email);
});

test('same listing, dates and quantity resume after sign-in; guest details and legacy drafts are not restored',async({page,request})=>{
 const email='ux-resume-'+Date.now()+'@example.test';
 await makeCustomer(request,email);
 await page.addInitScript(()=>{
  sessionStorage.setItem('rentinorbit:checkout:draft:v1',JSON.stringify({deliveryAddress:'OLD PRIVATE ADDRESS'}));
  localStorage.setItem('rentinorbit_delivery_details',JSON.stringify({address:'OLD PRIVATE ADDRESS'}));
 });
 await page.goto('/');
 const listing=page.locator('[data-availability-id="ci-drill-discovery"]').first();
 await expect(listing).toBeVisible();
 await listing.click();
 const qty=page.locator('#availabilityQuantity');
 await qty.fill('2');
 await qty.dispatchEvent('change');
 await expect(page.locator('#v145AvailabilityResult')).toHaveAttribute('data-state','success');
 await page.locator('#v145AvailabilityContinue').click();
 await expect(page.locator('#checkoutModal')).toBeVisible();
 const from=await page.locator('#rentalStart').inputValue(),to=await page.locator('#rentalEnd').inputValue();
 await expect(page.locator('#deliveryAddress')).toHaveValue('');
 await page.locator('#deliveryAddress').evaluate(x=>{x.value='PRIVATE GUEST ADDRESS';x.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.locator('#rentalStartTime').fill('11:30');
 await page.locator('#checkoutResumeSignIn').click();
 await expect(page.locator('#authModal')).toBeVisible();
 const check=page.waitForRequest(r=>r.url().includes('/api/rentals/availability?')&&new URL(r.url()).searchParams.get('quantity')==='2');
 await login(page,email);
 expect(new URL((await check).url()).searchParams.get('listingId')).toBe('ci-drill-discovery');
 await expect(page.locator('#checkoutModal')).toBeVisible();
 await expect(page.locator('#checkoutItems')).toContainText('CI Drill Test Rental');
 await expect(page.locator('#rentalStart')).toHaveValue(from);
 await expect(page.locator('#rentalEnd')).toHaveValue(to);
 await expect(page.locator('#rentalStartTime')).toHaveValue('11:30');
 await expect(page.locator('#deliveryAddress')).toHaveValue('');
 await expect(page.locator('#email')).toHaveValue(email);
 expect(await page.evaluate(()=>[sessionStorage.getItem('rentinorbit:checkout:draft:v1'),localStorage.getItem('rentinorbit_delivery_details')])).toEqual([null,null]);
});

test('payout UI separates transfer readiness, bank readiness and actual payout, no provider calls',async({page})=>{
 await page.route('**/api/stripe/connect/status',route=>route.fulfill({json:{state:'active',connectApi:'v2_recipient_sct_test',accountId:'acct_synthetic',detailsSubmitted:true,recipientTransfersReady:true,bankPayoutsReady:false,bankPayoutExecuted:false}}));
 await page.goto('/');
 await page.locator('#lang').selectOption('en');
 await page.locator('#supplierAuthBtn').click();
 await login(page,'journey-supplier-1280@example.test','SyntheticJourney123!');
 await expect(page.locator('#supplierAuthBtn')).toContainText('journey-supplier-1280@example.test');
 await page.locator('#supplierAuthBtn').click();
 await page.locator('[data-supplier-action=payouts]').click();
 await expect(page.locator('#supplierPaymentsPanel')).toBeVisible();
 await expect(page.locator('#stripePayoutText')).toHaveText('Ready');
 await expect(page.locator('#stripeBankText')).toHaveText('Unconfirmed');
 await expect(page.locator('#stripeTestPayoutNote')).toContainText('No real payouts');
 await expect(page.locator('#stripeLastBankPayout')).toBeHidden();
 await expect(page.locator('#openStripeDashboardBtn')).toBeHidden();
 await expect(page.locator('#paymentsScheduleSelect')).toHaveCount(0);
});

test('customer signup needs no location, extra contact, card or Stripe registration',async({page})=>{
 await page.setViewportSize({width:390,height:900});
 await page.goto('/');
 await page.locator('#lang').selectOption('en');
 await page.locator('[data-v120-mobile="account"]').click();
 await page.locator('[data-auth-tab="register"]').click();
 const form=page.locator('#supplierRegisterForm');
 const email='ux-signup-'+Date.now()+'@example.test';
 for(const [id,value] of [['regBusinessName','UX Customer'],['regEmail',email],['regPassword','UxDisposable123!'],['regPasswordConfirmation','UxDisposable123!']]){
   const field=form.locator('#'+id);await field.focus();await field.fill(value);
 }
 await form.locator('#regTerms').check();
 const submitted=page.waitForRequest(r=>r.method()==='POST'&&r.url().endsWith('/api/auth/register'));
 await form.locator('button[type=submit]').click();
 const data=(await submitted).postDataJSON();
 expect(data).toMatchObject({email,role:'customer',displayName:'UX Customer',country:null,city:null,termsAccepted:true});
 expect(data).not.toHaveProperty('supplierAccountRisk');
 await expect(page.locator('#authModal')).toBeHidden();
 const {user}=await (await page.request.get('/api/auth/me')).json();
 expect(user.email).toBe(email);
 expect(user.role).toBe('customer');
});

const accountMenuLabels={
 lt:['Nuomojuosi','Nuomoju','Paskyra ir pagalba','Mano rezervacijos','Gauti užsakymai','Išmokos ir banko sąskaita'],
 en:['Renting','Renting out','Account and help','My reservations','Received orders','Payouts and bank account'],
 es:['Alquilo','Alquilo mis artículos','Cuenta y ayuda','Mis reservas','Pedidos recibidos','Cobros y cuenta bancaria'],
 de:['Ich miete','Ich vermiete','Konto und Hilfe','Meine Reservierungen','Erhaltene Buchungen','Auszahlungen und Bankkonto'],
 ru:['Я арендую','Я сдаю в аренду','Аккаунт и помощь','Мои бронирования','Полученные заказы','Выплаты и банковский счёт']
};

for(const width of [390,1280]) for(const role of ['renter','supplier']){
 test(`account menu groups · ${width}px · ${role}`,async({page})=>{
  const account=width===390?'[data-v120-mobile="account"]':'#supplierAuthBtn';
  await page.setViewportSize({width,height:820});
  await page.goto('/');
  await page.locator(account).click();
  const email=`journey-${role}-${width}@example.test`;
  await login(page,email,'SyntheticJourney123!');
  await expect(page.locator('#authModal')).toBeHidden();
  await expect(page.locator('#supplierAuthBtn')).toContainText(email);
  const drawer=page.locator('#supplierActionDrawer');
  const group=(key)=>drawer.locator(`[data-account-group="${key}"]`);
  const action=(key)=>drawer.locator(`[data-supplier-action="${key}"]`);
  for(const [lang,labels] of Object.entries(accountMenuLabels)){
    await page.locator('#lang').selectOption(lang);
    await page.locator(account).click();
    await expect(drawer).toHaveAttribute('aria-hidden','false');
    await expect(group('renter').getByRole('heading')).toHaveText(labels[0]);
    await expect(group('renter').getByRole('button')).toHaveText(labels[3]);
    await expect(group('account').getByRole('heading')).toHaveText(labels[2]);
    await expect(action('messages')).toBeVisible();
    await expect(action('add')).toBeVisible();
    if(role==='supplier'){
      await expect(group('supplier').getByRole('heading')).toHaveText(labels[1]);
      await expect(action('orders')).toContainText(labels[4]);
      await expect(action('payouts')).toContainText(labels[5]);
      await expect(group('supplier').locator('[data-supplier-action=listings]')).toBeVisible();
      await expect(group('supplier').locator('[data-supplier-action=earnings]')).toBeVisible();
    }else{
      await expect(group('supplier')).toBeHidden();
      await expect(action('orders')).toBeHidden();
      await expect(action('payouts')).toBeHidden();
    }
    const panel=drawer.locator('.supplier-drawer-panel');
    expect(await panel.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThan(3);
    await action('my-rentals').click();
    await expect(drawer).toHaveAttribute('aria-hidden','true');
    await expect(page.locator('#customerBookingsSection')).toBeVisible();
  }
  if(role==='supplier'){
    await page.locator(account).click();
    await action('orders').click();
    await expect(page.locator('#bookingTableBody')).toBeVisible();
    await page.locator(account).click();
    await action('payouts').click();
    await expect(page.locator('#supplierPaymentsPanel')).toBeVisible();
    await expect(page.locator('#connectStripeBtn')).toBeAttached();
  }
 });
}
