import {test,expect} from '@playwright/test';

const languages=['lt','en','es','de','ru'];
for(const lang of languages){
  test(`mobile landing essentials stay above the fold · ${lang}`,async({page})=>{
    await page.setViewportSize({width:390,height:820});
    await page.goto('/');
    await page.locator('#lang').selectOption(lang);
    const search=page.locator('#searchForm button[type=submit]');
    const link=page.locator('.hero-intent[href="#searchForm"]');
    const list=page.locator('#heroEarnStartBtn');
    await expect(link).toBeInViewport();
    await expect(list).toBeInViewport();
    await expect(page.locator('#keywordSearch')).toBeInViewport();
    await expect(search).toBeInViewport();
    await expect(link).toHaveText(await search.innerText());
    await expect(list).toHaveText(await page.locator('#navListItemBtn').textContent());
    if(lang==='lt')await expect(page.locator('[data-v120-mobile="account"] small')).toHaveText('Paskyra');
    expect(await page.locator('body').evaluate(el=>el.scrollWidth-innerWidth)).toBeLessThan(3);
    await link.click();
    await expect(page).toHaveURL(/#searchForm$/);
    if(lang==='lt'){
      await page.evaluate(()=>scrollTo(0,0));
      await list.click();
      await expect(page.locator('#authModal')).toBeVisible();
    }
  });
}

for(const width of [390,1280]){
  test(`listing photo, city, daily price and details · ${width}px`,async({page})=>{
    await page.setViewportSize({width,height:820});
    await page.route('**/uploads/visual-fixture.svg',route=>route.fulfill({
      contentType:'image/svg+xml', body:'<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"><rect width="640" height="400" fill="#1480cd"/></svg>'
    }));
    await page.route('**/api/listings',async route=>{
      const response=await route.fetch(), data=await response.json();
      const listing=data.listings.find(x=>x.id==='ci-drill-discovery');
      if(listing) listing.coverPhoto='/uploads/visual-fixture.svg';
      await route.fulfill({response,json:data});
    });
    await page.goto('/');
    await page.locator('#lang').selectOption('lt');
    const card=page.locator('#listingPreviewGrid .listing-card[data-listing-id="ci-drill-discovery"]');
    await expect(card).toBeVisible();
    await expect(card.locator('.listing-card-location')).toContainText('Klaipėda');
    await expect(card.locator('.listing-card-rate')).toContainText(/100[,.]00/);
    await expect(card.locator('.listing-card-rate')).toContainText('€');
    const image=card.locator('.listing-card-cover');
    await image.scrollIntoViewIfNeeded();
    await expect(image).toHaveAttribute('alt','CI Drill Test Rental');
    await expect.poll(()=>image.evaluate(img=>img.complete&&img.naturalWidth>0)).toBe(true);
    const media=await card.locator('.listing-card-media').boundingBox();
    expect(media.width/media.height).toBeCloseTo(1.6,1);
    const favorite=card.locator('[data-favorite-id]');
    await favorite.click();
    await expect(favorite).toHaveAttribute('aria-pressed','true');
    await card.locator('[data-detail-id]').click();
    await expect(page.locator('#listingDetailModal')).toBeVisible();
  });
}

test('payout activation stays outside the localized technical disclosure',async({page})=>{
  await page.route('**/api/stripe/connect/status',route=>route.fulfill({json:{state:'not_created'}}));
  await page.setViewportSize({width:390,height:820});
  await page.goto('/');
  await page.locator('#lang').selectOption('lt');
  await page.locator('[data-v120-mobile="account"]').click();
  await page.locator('#loginEmail').fill('journey-supplier-390@example.test');
  await page.locator('#loginPassword').fill('SyntheticJourney123!');
  await page.locator('#supplierLoginForm button[type=submit]').click();
  await expect(page.locator('#authModal')).toBeHidden();
  await page.locator('[data-v120-mobile="account"]').click();
  await page.locator('[data-supplier-action=payouts]').click();
  const panel=page.locator('#supplierPaymentsPanel');
  const activate=panel.locator('#connectStripeBtn');
  const details=panel.locator('details.payout-disclosure').first();
  await expect(activate).toBeVisible();
  await expect(activate).toHaveText('Aktyvuoti išmokas');
  await expect(details.locator('summary')).toHaveText('Išmokų parengties informacija');
  await expect(details.locator('#stripeStepIdentity')).toBeHidden();
  await details.locator('summary').click();
  await expect(details.locator('#stripeStepIdentity')).toBeVisible();
  await expect(activate).toBeVisible();
  await expect(panel.locator('[data-self-service-copy="support"]')).toBeVisible();
});

test('bank onboarding explains the provider before redirecting, in all five languages',async({page})=>{
  await page.route('**/api/config',async route=>{
    const response=await route.fetch(), data=await response.json();
    await route.fulfill({response,json:{...data,publicConnectPilot:true}});
  });
  await page.route('**/api/stripe/connect/status',route=>route.fulfill({json:{bankPayoutsReady:false}}));
  await page.goto('/');
  const pilot=page.locator('#supplierBankOnboarding');
  const help=pilot.locator('[data-bank-onboarding-help]');
  const names={lt:'Pridėti banko sąskaitą',en:'Add bank account',es:'Añadir cuenta bancaria',de:'Bankkonto hinzufügen',ru:'Добавить банковский счёт'};
  for(const [lang,name] of Object.entries(names)){
    await page.locator('#lang').selectOption(lang);
    const button=pilot.getByRole('button',{name,exact:true});
    await expect(button).toBeVisible();
    await expect(button).toHaveAttribute('aria-describedby','supplierBankOnboardingHelp');
    for(const word of ['Stripe','IBAN','RentInOrbit'])await expect(help).toContainText(word);
  }
  await page.locator('#lang').selectOption('lt');
  await pilot.getByRole('button',{name:'Patikrinti išmokų parengtį'}).click();
  await expect(pilot.getByRole('status')).toContainText('Banko sąskaita dar nepatvirtinta.');
  await page.locator('#lang').selectOption('en');
  await expect(pilot.getByRole('status')).toContainText('Your bank account is not verified yet.');
});
