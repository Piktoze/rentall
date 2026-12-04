import {test,expect} from '@playwright/test';

const pathname='/listing/ci-drill-discovery/ci-drill-test-rental';
const labels={lt:'Dalintis skelbimu',en:'Share listing',es:'Compartir anuncio',de:'Inserat teilen',ru:'Поделиться объявлением'};
for(const width of [390,1280])test(`public listing metadata and safe share · ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:900});
 await page.addInitScript(()=>{
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async url=>{window.p3Copied=url;}}});
 });
 for(const [lang,label] of Object.entries(labels)){
  const response=await page.goto(pathname+'?lang='+lang+'&accessToken=not-for-sharing#private');
  expect(response.status()).toBe(200);
  expect(await page.getAttribute('html','lang')).toBe(lang);
  await expect(page).toHaveTitle(/CI Drill Test Rental/);
  const canonical=await page.locator('link[rel="canonical"]').getAttribute('href');
  expect(new URL(canonical).pathname).toBe(pathname);
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content',/rentinorbit-logo-horizontal-dark-web\.png/);
  const control=page.locator('.p3-listing-share');
  await expect(control.locator('summary')).toHaveText(label);
  await control.locator('summary').click();
  const facebook=new URL(await control.locator('a[href*="facebook.com/sharer"]').getAttribute('href'));
  expect(facebook.searchParams.get('u')).toBe(canonical);
  expect(facebook.searchParams.get('u')).not.toContain('not-for-sharing');
  await control.locator('.p3-listing-share-actions button').last().click();
  await expect.poll(()=>page.evaluate(()=>window.p3Copied)).toBe(canonical);
 }
});

test('public catalogue details mount one share action with a canonical URL',async({page})=>{
 await page.goto('/?listing=ci-drill-discovery&lang=en');
 const panel=page.locator('#listingDetailContent');
 await expect(panel.locator('.p3-listing-share summary')).toHaveText('Share listing');
 await expect(panel.locator('[data-rio-p3-share-url]')).toHaveAttribute('data-rio-p3-share-url',pathname);
});

test('unpublished listings are not indexed or shareable',async({request})=>{
 const privateListing=await request.get('/listing/ci-catalog-pending');
 expect(privateListing.status()).toBe(404);
 const response=await request.get('/robots.txt');
 if(process.env.RENTINORBIT_STAGING==='true'){
  expect(await response.text()).toContain('Disallow: /');
  expect((await request.get('/sitemap.xml')).status()).toBe(404);
 }
});
