import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash,randomBytes} from 'node:crypto';
import {spawn,execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {createIsolatedStripeTestClient} from '../modules/isolated-stripe-test-client.js';
import {createSctTestRuntime} from '../modules/sct-test-runtime.js';
import {createSctSupplierOnboarding} from '../modules/sct-supplier-onboarding.js';

const run=process.env.RENTINORBIT_STRIPE_BROWSER_PROBE_ID;
const recipient='acct_1UdAsYLM72k4RDTw',platform='acct_1UT4JCLM72MR015z';
const base='http://127.0.0.1:32897';
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let step='gate',root,db,server,browser;
const report={type:'stripe_browser_privacy',financialOperations:0,profiles:[]};
try{
 assert.match(run||'',/^[a-f0-9]{32}$/);
 assert.equal(process.env.RAILWAY_ENVIRONMENT_ID,'ca5aa000-83a9-40b9-b9b6-74b3602f3dde');
 assert.equal(process.env.RENTINORBIT_STAGING,'true');
 assert.equal(process.env.STRIPE_MODE,'test');
 assert.match(process.env.STRIPE_PUBLISHABLE_KEY||'',/^pk_test_/);
 const stripe=createIsolatedStripeTestClient(process.env.STRIPE_SECRET_KEY);
 assert.equal((await stripe.balance.retrieve()).livemode,false);
 assert.equal((await stripe.accounts.retrieve()).id,platform);
 assert.equal((await stripe.v2.core.accounts.retrieve(recipient)).livemode,false);

 step='browser-install';
 root=fs.mkdtempSync(path.join(os.tmpdir(),'rio-stripe-browser-'));
 execFileSync('npm',['install','--prefix',root,'--no-audit','--no-fund','@sparticuz/chromium@131.0.1'],{stdio:'ignore',timeout:90000});
 const require=createRequire(path.join(root,'package.json'));
 const binary=require('@sparticuz/chromium');
 const {chromium,devices}=await import('playwright');
 browser=await chromium.launch({executablePath:await binary.executablePath(),args:binary.args.filter(arg=>arg!=='--single-process')});
 step='isolated-app';
 for(const k of ['RAILWAY_ENVIRONMENT_ID','RAILWAY_PROJECT_ID','RAILWAY_SERVICE_ID','RAILWAY_VOLUME_MOUNT_PATH','PERSISTENT_DATA_DIR','RENTINORBIT_DB_PATH','DATABASE_URL'])delete process.env[k];
 Object.assign(process.env,{
  NODE_ENV:'test',DB_PATH:path.join(root,'test.sqlite'),UPLOADS_DIR:path.join(root,'uploads'),HOST:'127.0.0.1',PORT:'32897',
  APP_URL:base,PUBLIC_BASE_URL:base,SESSION_SECRET:randomBytes(32).toString('hex'),
  PRIVATE_TEST_ENABLED:'false',PRIVATE_TEST_REQUIRED:'false',PRIVATE_TEST_STORAGE_MODE:'',
  RENTINORBIT_LISTING_INTAKE_ONLY:'false',RENTINORBIT_CATALOG_ONLY:'false',RENTINORBIT_DEMO_PAYMENTS:'false',
  COMMERCIAL_SCT_RUNTIME_ENABLED:'false',CONNECT_ONBOARDING_ONLY_ENABLED:'false',CONNECT_BANK_READBACK_ENABLED:'false',
  RENTINORBIT_ISOLATED_RECOVERY_PROBE:'false',RENTINORBIT_SCT_TEST_RUNTIME:'true',SCT_STRIPE_FEE_PAYER:'platform',PLATFORM_FEE_PERCENT:'15',
  DB_BACKUP_ENABLED:'false',BACKUP_SCHEDULER_ENABLED:'false',ENCRYPTED_BACKUP_SCHEDULER_ENABLED:'false',
  EMAIL_WORKER_ENABLED:'false',EMAIL_PROVIDER:'disabled',STRIPE_WEBHOOK_SECRET:'',STRIPE_CONNECT_WEBHOOK_SECRET:''
 });
 const d=await import('../db.js');db=d.db;assert.equal(db.name,process.env.DB_PATH);
 const runtime=createSctTestRuntime({db,stripe,env:process.env});
 const supplier='browser-supplier@example.test',customer='browser-renter@example.test',password=randomBytes(24).toString('hex');
 const user=d.createAppUser({email:supplier,password,role:'supplier'});
 d.createAppUser({email:customer,password,role:'customer'});
 await runtime.registerRecipient(supplier,recipient,'individual');
 await createSctSupplierOnboarding({db,stripe,env:process.env,runtime});
 const payload='{}',digest=createHash('sha256').update(payload).digest('hex');
 db.prepare('INSERT INTO sct_supplier_onboarding VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(user.userId,supplier,'test',platform,'individual',payload,digest,'browser-'+run,Date.now(),recipient,'created');
 d.upsertRentalListing({listingId:'stripe-private-item',ownerEmail:supplier,title:'Synthetic privacy fixture',totalQuantity:2});
 server=spawn(process.execPath,['server.js'],{stdio:'ignore'});
 for(let i=0;i<120;i++){
  if((await fetch(base+'/healthz').catch(()=>null))?.ok)break;
  if(i===119||server.exitCode!==null)throw Error('ISOLATED_SERVER_NOT_READY');
  await sleep(250);
 }
 for(const [name,profile] of [['desktop',{viewport:{width:1280,height:900}}],['mobile',devices['iPhone 13']]]){
  const id='RB-browser-'+run+'-'+name;
  db.transaction(()=>{
   d.createRentalBookingAtomic({bookingId:id,listingId:'stripe-private-item',startDate:'2099-01-01',endDate:'2099-01-02',quantity:1,status:'pending',customerEmail:customer,customerName:'Synthetic',orderValue:100});
   runtime.enrollNewBooking(id,supplier);
  }).immediate();
  d.updateRentalBookingStatus(id,'confirmed');
  for(const [surface,email] of [['payment',customer],['connect',supplier]]){
   step=name+'-'+surface+'-context';
   const context=await browser.newContext({...profile,serviceWorkers:'block'});
   const page=await context.newPage();
   const hosts=new Set();
   page.on('request',req=>{const url=new URL(req.url());if(url.protocol==='https:')hosts.add(url.hostname)});
   try{
    step=name+'-'+surface+'-login';
    const login=await context.request.post(base+'/api/auth/login',{data:{email,password}});
    assert.equal(login.ok(),true);
    step=name+'-'+surface+'-baseline';
    await page.goto(base+(surface==='payment'?'/?view=my-bookings':'/?view=supplier-payouts'),{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>document.readyState==='complete');
    assert.equal([...hosts].some(h=>/(^|\.)(stripe\.com|stripe\.network)$/.test(h)),false,'Unexpected Stripe request before action');
    const baselineHosts=[...hosts].sort();hosts.clear();
    step=name+'-'+surface+'-open';
    if(surface==='payment'){
     await page.locator(`.v231-pay-booking[data-id="${id}"]`).click({timeout:15000});
     await page.frameLocator('#stripePaymentElement iframe').getByRole('textbox',{name:/card number|kortelės numeris/i}).waitFor({timeout:25000});
     const binding=db.prepare('SELECT payment_intent_id FROM sct_booking_bindings WHERE booking_id=?').get(id);
     const intent=await stripe.paymentIntents.retrieve(binding.payment_intent_id);
     assert.equal(intent.livemode,false);
     assert.equal(intent.status,'requires_payment_method');
    }else{
     const status=await context.request.get(base+'/api/stripe/connect/status');
     assert.equal(status.ok(),true);
     assert.equal((await status.json()).accountId,recipient);
     step=name+'-'+surface+'-link';
     const link=await context.request.post(base+'/api/stripe/connect/hosted-onboarding-link',{data:{}});
     assert.equal(link.ok(),true);
     assert.match(link.headers()['cache-control'],/no-store/);
     const url=new URL((await link.json()).url);
     assert.equal(url.hostname,'connect.stripe.com');
     step=name+'-'+surface+'-navigate';
     await page.goto(url.href,{waitUntil:'domcontentloaded'});
     await page.locator('body').waitFor({state:'visible'});
     assert.match(new URL(page.url()).hostname,/(^|\.)stripe\.com$/);
    }
    const cookies=(await context.cookies()).map(({domain,name})=>({domain,name}));
    const frames=await Promise.all(page.frames().map(async frame=>{
     const origin=new URL(frame.url()||'about:blank').origin;
     try{return {origin,...await frame.evaluate(()=>({localKeys:Object.keys(localStorage),sessionKeys:Object.keys(sessionStorage)}))};}
     catch{return {origin,storageUnavailable:true};}
    }));
    report.profiles.push({name,surface,baselineHosts,externalHosts:[...hosts].sort(),cookies,frames});
   }finally{await context.close();}
  }
 }
 report.result='PASS';
}catch(error){
 report.result='FAIL';
 report.step=step;
 report.code=error.code||error.name;
 process.exitCode=1;
}finally{
 await browser?.close();
 server?.kill();
 db?.close();
 if(root)fs.rmSync(root,{recursive:true,force:true});
 console.log(JSON.stringify(report));
}
