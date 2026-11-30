import assert from 'node:assert/strict';
import express from 'express';
import Database from 'better-sqlite3';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {installContractWithdrawal,withdrawalCopy,withdrawalMail} from '../modules/contract-withdrawal.js';

const run=process.env.RENTINORBIT_WITHDRAWAL_PROBE_RUN_ID;
const report={type:'withdrawal_delivery_evidence',profiles:[],deliveries:[]};
const recipient='blizgut@gmail.com';
const origin='http://127.0.0.1:32896';
let root,browser,db,server,step='setup';
try{
 assert.match(run||'',/^[a-f0-9]{32}$/);
 assert.equal(process.env.RAILWAY_ENVIRONMENT_ID,'ca5aa000-83a9-40b9-b9b6-74b3602f3dde');
 assert.equal(process.env.RENTINORBIT_STAGING,'true');
 assert.match(process.env.RESEND_API_KEY||'',/^re_/);
 root=fs.mkdtempSync(path.join(os.tmpdir(),'rio-withdrawal-'));
 execFileSync('npm',['install','--prefix',root,'--no-audit','--no-fund','@sparticuz/chromium@131.0.1'],{stdio:'ignore',timeout:90000});
 const binary=createRequire(path.join(root,'package.json'))('@sparticuz/chromium');
 const {chromium,devices}=await import('playwright');
 browser=await chromium.launch({executablePath:await binary.executablePath(),args:binary.args.filter(arg=>arg!=='--single-process')});
 db=new Database(':memory:');
 const app=express(),mail=[];
 installContractWithdrawal(app,{
  db,origin,sessionUser:req=>req.get('Cookie')==='fixture=withdrawal'?{userId:'synthetic-'+run,email:recipient}:null,
  booking:ref=>ref==='RB-synthetic-withdrawal'?{customerEmail:recipient}:null,
  agreement:()=>({snapshot:{supplierEmail:'supplier@example.test',supplierTraderStatus:'trader',customerLegalKind:'individual'}}),
  trader:()=>({status:'trader'}),enqueue:item=>mail.push(item),kick:()=>{},
  language:req=>Object.hasOwn(withdrawalCopy,req.query.lang)?req.query.lang:'lt',limit:(_req,_res,next)=>next(),available:()=>true
 });
 server=app.listen(32896,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
 for(const [name,profile,lang,scope] of [
  ['desktop',{viewport:{width:1280,height:900}},'lt','rental'],
  ['phone',devices['iPhone 13'],'en','platform']
 ]){
  const context=await browser.newContext(profile);
  try{
   await context.addCookies([{name:'fixture',value:'withdrawal',url:origin}]);
   const page=await context.newPage(),copy=withdrawalCopy[lang];
   step=name+'-page';
   await page.goto(origin+'/contract-withdrawal?lang='+lang);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
   await page.locator('[name="scope"]').selectOption(scope);
   if(scope==='rental')await page.locator('[name="reference"]').fill('RB-synthetic-withdrawal');
   await page.getByLabel(copy[4]).fill('Synthetic TEST Renter');
   step=name+'-preview';
   await Promise.all([page.waitForResponse(r=>r.request().method()==='POST').then(r=>assert.equal(r.status(),200)),page.getByRole('button',{name:copy[7],exact:true}).click()]);
   step=name+'-confirm';
   await Promise.all([page.waitForResponse(r=>r.request().method()==='POST').then(r=>assert.equal(r.status(),200)),page.getByRole('button',{name:copy[8],exact:true}).click()]);
   await page.getByText(copy[9],{exact:true}).waitFor();
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
   report.profiles.push({name,lang,scope});
  }finally{await context.close();}
 }
 assert.equal(db.prepare('SELECT count(*) n FROM contract_withdrawal_statements').get().n,2);
 const receipts=mail.filter(item=>item.templateKey==='contract_withdrawal_receipt');
 assert.equal(receipts.length,2);assert.equal(mail.filter(item=>item.templateKey==='contract_withdrawal_notice').length,3);
 step='resend';
 const headers={Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json'};
 for(const item of receipts){
  assert.equal(item.recipient,recipient);
  const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{...headers,'Idempotency-Key':item.dedupeKey},
   body:JSON.stringify({from:process.env.EMAIL_FROM,to:[recipient],subject:'[TEST] '+item.subject,html:withdrawalMail(item)})});
  assert.equal(response.ok,true);
  const {id}=await response.json();assert.ok(id);
  report.deliveries.push({id,scope:item.payload.scope,status:'accepted'});
 }
 for(let i=0;i<36;i++){
  for(const entry of report.deliveries){
   if(entry.status==='delivered')continue;
   const response=await fetch('https://api.resend.com/emails/'+entry.id,{headers});
   if(!response.ok)continue;
   const result=await response.json();
   if(['delivered','opened','clicked'].includes(result.last_event))entry.status='delivered';
  }
  if(report.deliveries.every(entry=>entry.status==='delivered'))break;
  await new Promise(resolve=>setTimeout(resolve,1500));
 }
 assert.equal(report.deliveries.every(entry=>entry.status==='delivered'),true);
 report.result='PASS';
}catch(error){
 report.result='FAIL';report.step=step;report.code=error.code||error.name;
 process.exitCode=1;
}finally{
 await browser?.close();
 if(server)await new Promise(resolve=>server.close(resolve));
 db?.close();
 if(root)fs.rmSync(root,{recursive:true,force:true});
 console.log(JSON.stringify(report));
}
