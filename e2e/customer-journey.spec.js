import {supplierConsent,confirmSupplierDialog} from './supplier-consent-fixture.js';
import {test,expect} from '@playwright/test';

test.describe('RentInOrbit customer journey',()=>{
 test.beforeEach(async({page})=>{
   page.on('pageerror',error=>console.error(`BROWSER_ERROR: ${error.stack||error.message}`));
 });
 test('home → discovery → listing detail is navigable',async({page})=>{
   await page.goto('/');
   await expect(page.locator('body')).toBeVisible();
   const details=page.locator(process.env.CI?'[data-detail-id="ci-drill-discovery"]':'[data-detail-id], .detail-btn').first();
   await expect(details).toBeVisible({timeout:10000});
   await details.click();
   await expect(page.locator('#listingDetailModal, #listingDetail, .listing-detail-modal').first()).toBeVisible();
 });
 test('booking surface exposes dates, quantity and authoritative total',async({page})=>{
   await page.goto('/');
   const details=page.locator(process.env.CI?'[data-detail-id="ci-drill-discovery"]':'[data-detail-id], .detail-btn').first();
   await expect(details).toBeVisible({timeout:10000});
   await details.click();
   const modal=page.locator('#listingDetailModal, #listingDetail, .listing-detail-modal').first();
   await expect(modal).toBeVisible();
   await expect(modal.locator('.v92-price')).toContainText('€100.00');
   await expect(modal.locator('#detailAvailabilityBtn')).toBeVisible();
 });
 test('availability is a guarded handoff into checkout',async({page})=>{
   await page.goto('/');
   const availability=page.locator(process.env.CI?'[data-availability-id="ci-drill-discovery"]':'[data-availability-id], .availability-btn').first();
   await expect(availability).toBeVisible({timeout:10000});
   await availability.click();
   await expect(page.locator('#availabilityModal')).toBeVisible();
   await expect(page.locator('#availabilityQuantity')).toHaveValue('1');
   // V145 immediately checks prefilled valid dates; proceed is correctly enabled.
   await expect(page.locator('#v145AvailabilityResult')).toHaveAttribute('data-state','success');
   await expect(page.locator('#v145AvailabilityContinue')).toBeEnabled();
   // Exceed the seeded listing's quantity and verify checkout remains blocked.
   await page.locator('#availabilityQuantity').fill('3');
   await page.locator('#availabilityQuantity').dispatchEvent('change');
   await expect(page.locator('#v145AvailabilityContinue')).toBeDisabled();
   await page.locator('#refreshAvailabilityBtn').click();
   await expect(page.locator('#v145AvailabilityResult')).toHaveAttribute('data-state','error');
   await expect(page.locator('#v145AvailabilityContinue')).toBeDisabled();
 });
 test('discovery, checkout navigation and authenticated My Bookings respond',async({page,request})=>{
   await page.route('**/api/rentals/availability?**',route=>route.fulfill({
     status:200,
     contentType:'application/json',
     body:JSON.stringify({available:true,remainingQuantity:2,totalQuantity:3})
   }));
   await page.route('**/api/rentals/calendar?**',route=>route.fulfill({
     status:200,
     contentType:'application/json',
     body:JSON.stringify({days:[]})
   }));
   await page.goto('/');
   // CI fixture is located in Klaipėda; the default search city is Vilnius.
   await page.locator('#countrySelect').selectOption('LT');
   await page.locator('#citySelect').selectOption('Klaipėda');
   await page.locator('#keywordSearch').fill('drill');
   await page.locator('#searchForm button[type="submit"]').click();
   await expect(page.locator('[data-detail-id="ci-drill-discovery"]')).toBeVisible();
   await page.locator('[data-availability-id="ci-drill-discovery"]').click();
   await expect(page.locator('#v145AvailabilityContinue')).toBeEnabled();
   await page.locator('#v145AvailabilityContinue').click();
   await expect(page.locator('#checkoutModal')).toBeVisible();
   // Rental start time became mandatory; the checkout must not advance without it.
   await page.locator('#rentalStartTime').fill('10:00');
   await page.locator('.checkout-step[data-step="1"] .next-step').click();
   await expect(page.locator('.checkout-step[data-step="2"]')).toHaveClass(/active/);
   await page.locator('#closeCheckout').click();
   // No booking or login: private customer navigation must be hidden.
   await expect(page.locator('#myBookingsBtn')).toBeHidden();
   // An actual customer session unlocks the bookings UI, without granting supplier access.
   const email=`customer-${Date.now()}@rentinorbit.test`;
   const password='demo12345';
   const registration=await request.post('/api/auth/register',{
     data:{email,password,role:'customer',displayName:'E2E Renter',termsAccepted:true}
   });
   expect(registration.ok()).toBeTruthy();
   await page.locator('#supplierAuthBtn').click();
   await page.locator('#loginEmail').fill(email);
   await page.locator('#loginPassword').fill(password);
   await page.locator('#supplierLoginForm button[type="submit"]').click();
   await expect(page.locator('#myBookingsBtn')).toBeVisible();
   await page.locator('#myBookingsBtn').click();
   await expect(page.locator('#customerBookingsList')).toBeVisible();
 });
 test('supplier sign-up keeps first step focused',async({page})=>{
   await page.goto('/');
   await page.locator('#supplierAuthBtn').click();
   await page.locator('[data-auth-tab="register"]').first().click();
   await expect(page.locator('#supplierRegisterForm')).toBeVisible();
   await expect(page.locator('#regEmail')).toBeVisible();
   await expect(page.locator('#regPlan')).toHaveCount(0);
 });
 test('supplier dashboard navigation responds after login',async({page,request})=>{
   const email=`supplier-${Date.now()}@rentinorbit.test`;
   const password='demo12345';
   const registration=await request.post('/api/auth/register',{
     data:{email,password,role:'supplier',displayName:'E2E Supplier',businessName:'E2E Rentals',termsAccepted:true,supplierAccountRisk:await supplierConsent(request)}
   });
   expect(registration.ok()).toBeTruthy();
   await page.goto('/');
   await page.locator('#supplierAuthBtn').click();
   await page.locator('#loginEmail').fill(email);
   await page.locator('#loginPassword').fill(password);
   await page.locator('#supplierLoginForm button[type="submit"]').click();
   await expect(page.locator('#supplier-dashboard')).toHaveClass(/unlocked/);
   // V178 moved supplier tools into the header drawer; old dashboard tabs are hidden.
   await page.locator('#supplierAuthBtn').click();
   await expect(page.locator('#supplierActionDrawer')).toHaveClass(/open/);
   await page.locator('#supplierActionDrawer [data-supplier-action="calendar"]').click();
   await expect(page.locator('#supplierActionDrawer')).not.toHaveClass(/open/);
   await expect(page.locator('#supplierAvailabilitySection')).toHaveClass(/supplier-v178-external-visible/);
 });
});

for(const viewport of [{width:1280,height:900},{width:390,height:844}]){
 for(const returning of [false,true]){
  test(`direct search ${viewport.width}px ${returning?'returning':'new'} visitor`,async({page})=>{
   await page.setViewportSize(viewport);
   if(returning)await page.addInitScript(()=>{
    localStorage.setItem('rentinorbit_onboarding_done','1');
    localStorage.setItem('rentinorbit_onboarding_prefs',JSON.stringify({intent:'trip',language:'lt',currency:'EUR'}));
   });
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto('/');
   await expect(page.locator('#searchForm')).toBeVisible();
   await expect(page.locator('#citySelect')).toBeEnabled();
   // The retired welcome opened on a 450ms timer. Check after that deadline.
   await page.waitForTimeout(700);
   await expect(page.locator('#onboardingModal, .onboarding-modal')).toHaveCount(0);
   expect(await page.evaluate(()=>getComputedStyle(document.body).overflowY)).not.toBe('hidden');
   expect(await page.evaluate(()=>getComputedStyle(document.documentElement).overflowY)).not.toBe('hidden');
   await page.evaluate(()=>window.scrollTo(0,400));
   await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeGreaterThan(0);
   await page.locator('#countrySelect').selectOption('LT');
   await page.locator('#citySelect').selectOption('Klaipėda');
   await page.locator('#keywordSearch').fill('drill');
   // Search must work without selecting either rental/travel mode.
   await page.locator('#searchForm button[type="submit"]').click();
   if(process.env.CI)await expect(page.locator('[data-detail-id="ci-drill-discovery"]')).toHaveCount(1);
   await page.reload();
   await expect(page.locator('#searchForm')).toBeVisible();
   await page.waitForTimeout(700);
   await expect(page.locator('#onboardingModal')).toHaveCount(0);
   expect(errors).toEqual([]);
  });
 }
}

async function fitsPhone(page,scope){
 const overflow=await page.evaluate(selector=>{
  const root=document.querySelector(selector),width=innerWidth;
  if(!root)return [{missing:selector}];
  return [...root.querySelectorAll('input,select,textarea,button')].flatMap(el=>{
   const r=el.getBoundingClientRect(),s=getComputedStyle(el);
   if(!r.width||!r.height||s.visibility==='hidden')return [];
   return r.left< -1||r.right>width+1?[{id:el.id,text:(el.textContent||'').trim().slice(0,35),left:r.left,right:r.right,width}]:[];
  });
 },scope);
 expect.soft(overflow,`Horizontal overflow in ${scope}`).toEqual([]);
}
for(const width of [320,390]){
 test(`phone ${width}px search, item, availability, checkout and registration`,async({page})=>{
  await page.setViewportSize({width,height:844});await page.goto('/');
  await expect(page.locator('#searchForm')).toBeVisible();await fitsPhone(page,'#searchForm');
  await page.locator('#countrySelect').selectOption('LT');await page.locator('#citySelect').selectOption('Klaipėda');
  await page.locator('#keywordSearch').fill('drill');await page.locator('#searchForm button[type="submit"]').click();
  await page.locator('[data-detail-id="ci-drill-discovery"]').click();
  await expect(page.locator('#listingDetailModal')).toBeVisible();await fitsPhone(page,'#listingDetailModal');
  await page.locator('#detailAvailabilityBtn').click();await expect(page.locator('#availabilityModal')).toBeVisible();
  await fitsPhone(page,'#availabilityModal');await expect(page.locator('#v145AvailabilityContinue')).toBeEnabled();
  await page.locator('#v145AvailabilityContinue').click();await expect(page.locator('#checkoutModal')).toBeVisible();
  await fitsPhone(page,'#checkoutModal');await page.locator('#rentalStartTime').fill('10:00');
  await page.locator('.checkout-step[data-step="1"] .next-step').click();await expect(page.locator('.checkout-step[data-step="2"]')).toHaveClass(/active/);
  await fitsPhone(page,'#checkoutModal');await page.locator('#closeCheckout').click();
  await page.locator('[data-v120-mobile="account"]').click();await page.locator('[data-auth-tab="register"]').first().click();
  await expect(page.locator('#supplierRegisterForm')).toBeVisible();await fitsPhone(page,'#supplierRegisterForm');
 });
}

for(const width of [1280,390])test(`supplier ${width}px registers and submits photos for moderation`,async({page})=>{
 await page.setViewportSize({width,height:900});
 const email=`listing-${width}-${Date.now()}@example.test`,password='Synthetic-listing-only-12345';
 await page.goto('/');await page.locator(width<700?'[data-v120-mobile="account"]':'#supplierAuthBtn').click();
 await page.locator('[data-auth-tab="register"]').first().click();
 await page.locator('#regRole').selectOption('supplier');
 await page.locator('#regBusinessName').focus();await page.locator('#regBusinessName').fill('Synthetic TEST owner');await page.locator('#regContactName').focus();await page.locator('#regContactName').fill('Synthetic owner');
 await page.locator('#regEmail').focus();await page.locator('#regEmail').fill(email);await page.locator('#regArea').fill('Klaipėda');
 await page.locator('#regPassword').focus();await page.locator('#regPassword').fill(password);
 await page.locator('#regPasswordConfirmation').focus();await page.locator('#regPasswordConfirmation').fill(password);
 await page.locator('#regTerms').check();
 const registered=page.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/api/auth/register'));
 await page.locator('#supplierRegisterForm button[type="submit"]').click();
 await confirmSupplierDialog(page,'Nuomotojo atsakomybės patvirtinimas');
 expect((await registered).ok()).toBeTruthy();
 await expect(page.locator('#supplier-dashboard')).toHaveClass(/unlocked/);
 if(width<700){await page.locator('[data-v120-mobile="account"]').click();await page.locator('#supplierActionDrawer [data-supplier-action="add"]').click();}
 else{await page.locator('#openListingFormBtn').click();}
 await expect(page.locator('#listingForm')).toBeVisible();await fitsPhone(page,'#listingForm');
 const title=`Synthetic TEST listing ${width}`;
 await page.locator('#listingTitle').fill(title);await page.locator('#listingCity').fill('Klaipėda');
 await page.locator('#listingCategory').selectOption('tools');await page.locator('#listingPriceDay').fill('20');
 await page.locator('#listingDescription').fill('Synthetic item used only for isolated browser checks.');
 const images=await page.evaluate(()=>['#224466','#663322'].map(color=>{
  const c=document.createElement('canvas');c.width=500;c.height=500;const ctx=c.getContext('2d');ctx.fillStyle=color;ctx.fillRect(0,0,500,500);return c.toDataURL('image/png').split(',')[1];
 }));
 await page.locator('#listingPhotos').setInputFiles(images.map((data,i)=>({name:`synthetic-${i}.png`,mimeType:'image/png',buffer:Buffer.from(data,'base64')})));
 await expect(page.locator('#listingPhotoPreview img')).toHaveCount(2);
 const submitted=page.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/api/supplier/listings'));
 await page.locator('#listingForm button[type="submit"]').click();
 await confirmSupplierDialog(page,'Atsakomybė už nuomojamą daiktą');
 const response=await submitted;
 expect(await response.text()).not.toContain('error');expect(response.ok()).toBeTruthy();
 const item=(await response.json()).listing;
 await expect(page.locator('#listingModal')).not.toHaveClass(/open/);
 const owned=await page.request.get('/api/supplier/listings');expect((await owned.json()).listings.some(x=>x.title===title)).toBe(true);
 const catalog=await page.request.get('/api/listings');expect((await catalog.json()).listings.some(x=>x.id===item.id||x.title===title)).toBe(false);
});
