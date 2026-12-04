import {test,expect} from '@playwright/test';

const localeHeading={lt:'Mokėjimo kortelės',en:'Payment cards',es:'Tarjetas de pago',de:'Zahlungskarten',ru:'Платёжные карты'};
async function login(page,email,width){
 await page.locator(width===390?'[data-v120-mobile="account"]':'#supplierAuthBtn').click();
 await page.locator('#loginEmail').fill(email);
 await page.locator('#loginPassword').fill('SyntheticJourney123!');
 await page.locator('#supplierLoginForm button[type=submit]').click();
 await expect(page.locator('#supplierAuthBtn')).toContainText(email);
}
async function personal(page,width){
 await page.locator(width===390?'[data-v120-mobile="account"]':'#supplierAuthBtn').click();
 await page.locator('[data-supplier-action=personal]').click();
 await expect(page.locator('#personalSettingsDialog')).toBeVisible();
}

for(const width of [390,1280])test(`unavailable card storage is clear in five languages (width ${width})`,async({page})=>{
 await page.setViewportSize({width,height:900});
 await page.goto('/');
 await login(page,`journey-renter-${width}@example.test`,width);
 for(const [lang,heading] of Object.entries(localeHeading)){
  await page.locator('#lang').selectOption(lang);
  await personal(page,width);
  await expect(page.locator('.rio-p2-card-panel h3')).toHaveText(heading);
  await expect(page.locator('.rio-p2-card-panel button')).toHaveCount(0);
  expect(await page.locator('#personalSettingsDialog').evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThan(3);
  await page.locator('#personalSettingsDialog form button').click();
 }
});

test('isolated TEST provider UI adds and removes a card with explicit confirmation; raw details stay outside the app',async({page})=>{
 let saved=false;
 await page.route('**/api/config',async route=>{
  const original=await route.fetch();
  await route.fulfill({response:original,json:{...await original.json(),testCardWalletEnabled:true,stripePublishableKey:'pk_test_browser_fixture'}});
 });
 await page.addInitScript(()=>{window.Stripe=()=>({
  elements:()=>({create:()=>({mount:el=>{el.textContent='Stripe test element';},destroy:()=>{}})}),
  confirmSetup:async()=>({setupIntent:{status:'succeeded'}})
 });});
 const card={id:'pm_browser_card',brand:'visa',last4:'4242',expiryMonth:9,expiryYear:2034};
 await page.route('**/api/customer/test-cards**',route=>{
  const path=new URL(route.request().url()).pathname;
  if(path.endsWith('/setup'))return route.fulfill({json:{setupIntentId:'seti_browser',clientSecret:'fixture'}});
  if(path.endsWith('/finalize')){saved=true;return route.fulfill({json:{saved:true}});}
  if(path.endsWith('/'+card.id)&&route.request().method()==='DELETE'){saved=false;return route.fulfill({json:{removed:true}});}
  return route.fulfill({json:{cards:saved?[card]:[]}});
 });
 await page.goto('/');await page.locator('#lang').selectOption('en');
 await login(page,'journey-renter-1280@example.test',1280);
 await personal(page,1280);
 const panel=page.locator('.rio-p2-card-panel');
 await panel.getByRole('button',{name:'Add a card'}).click();
 await panel.getByRole('button',{name:'Save card with Stripe'}).click();
 await expect(panel.getByRole('listitem')).toContainText('4242');
 page.once('dialog',d=>d.dismiss());
 await panel.getByRole('button',{name:'Remove'}).click();
 await expect(panel.getByRole('listitem')).toContainText('4242');
 page.once('dialog',d=>d.accept());
 await panel.getByRole('button',{name:'Remove'}).click();
 await expect(panel.getByText('No saved cards.')).toBeVisible();
 expect(await page.evaluate(()=>JSON.stringify({...localStorage,...sessionStorage}))).not.toContain('pm_browser_card');
});

test('saved-card selection only uses the scoped TEST Stripe session and the deposit remains separate',async({page})=>{
 let intent={paymentFlow:'separate_charges_and_transfers',status:'requires_payment_method',clientSecret:'fixture-intent',
  amount:100,platformFee:15,supplierAmount:85,customerSessionClientSecret:'fixture-customer-session'};
 await page.addInitScript(()=>{window.elementConfigs=[];
  window.Stripe=()=>({elements:options=>{
   window.elementConfigs.push(options);
   return {create:()=>({mount:selector=>{document.querySelector(selector).textContent='Stripe test checkout';},destroy:()=>{}})};
  }});});
 await page.route('**/api/config',async route=>{
  const original=await route.fetch();
  await route.fulfill({response:original,json:{...await original.json(),testCardWalletEnabled:true,demoPaymentsEnabled:false,stripeConfigured:true,stripePublishableKey:'pk_test_browser_fixture'}});
 });
 await page.route('**/api/customer/bookings/RB-P2-MOCK**',route=>route.fulfill({json:{booking:{status:'confirmed',paymentStatus:'unpaid'}}}));
 await page.route('**/api/payments/create-intent',route=>route.fulfill({json:intent}));
 await page.goto('/');await page.locator('#lang').selectOption('en');
 await page.evaluate(()=>prepareStripePayment('RB-P2-MOCK',''));
 expect(await page.evaluate(()=>window.elementConfigs.at(-1))).toEqual({clientSecret:'fixture-intent',customerSessionClientSecret:'fixture-customer-session'});
 await expect(page.locator('[data-p2-card-choice]')).toContainText('pay without saving');
 intent={...intent,paymentStage:'deposit',clientSecret:'fixture-deposit'};
 await page.evaluate(()=>prepareStripePayment('RB-P2-MOCK',''));
 expect(await page.evaluate(()=>window.elementConfigs.at(-1))).toEqual({clientSecret:'fixture-deposit'});
 await expect(page.locator('[data-p2-card-choice]')).toContainText('deposit authorization is separate');
});
