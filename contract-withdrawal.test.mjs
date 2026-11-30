import assert from 'node:assert/strict';
import express from 'express';
import Database from 'better-sqlite3';
import {installContractWithdrawal,withdrawalCopy,withdrawalMail} from './modules/contract-withdrawal.js';

const db=new Database(':memory:'),app=express(),mail=[];
const account={userId:'u-test',email:'renter@example.test',role:'customer'};
const booking={customerEmail:account.email};
const origin='https://rentinorbit.test';
let kicks=0;
installContractWithdrawal(app,{
 db,sessionUser:req=>req.get('Cookie')==='session=synthetic'?account:null,
 booking:ref=>ref==='RB-owned'?booking:ref==='RB-other'?{customerEmail:'other@example.test'}:null,
 agreement:()=>({snapshot:{supplierEmail:'supplier@example.test',supplierTraderStatus:'trader',customerLegalKind:'individual'}}),
 trader:()=>({status:'trader'}),enqueue:item=>mail.push(item),kick:()=>{kicks++;},
 origin,language:req=>Object.hasOwn(withdrawalCopy,req.query.lang)?req.query.lang:'lt',
 limit:(_req,_res,next)=>next(),available:()=>true
});
const server=app.listen(0,'127.0.0.1');
await new Promise(resolve=>server.once('listening',resolve));
const base='http://127.0.0.1:'+server.address().port+'/contract-withdrawal';
const cookie='session=synthetic';
const post=(body,{host=origin,session=cookie,lang='lt'}={})=>fetch(base+'?lang='+lang,{
 method:'POST',headers:{Origin:host,Cookie:session},body:new URLSearchParams(body)
});
const fields=html=>Object.fromEntries([...html.matchAll(/type="hidden" name="([^"]+)" value="([^"]*)"/g)].map(match=>[match[1],match[2]]));
try{
 for(const [lang,copy] of Object.entries(withdrawalCopy)){
  const res=await fetch(base+'?lang='+lang,{headers:{Cookie:cookie}});
  assert.equal(res.status,200);
  assert.match(res.headers.get('cache-control'),/no-store/);
  assert.match(res.headers.get('content-security-policy'),/frame-ancestors 'none'/);
  const html=await res.text();assert.ok(html.includes(copy[0]));assert.match(html,/width=device-width/);
 }
 const rental={scope:'rental',reference:'RB-owned',name:'Synthetic Renter',email:account.email};
 assert.equal((await post(rental,{session:''})).status,401);
 assert.equal((await post(rental,{host:'https://other.test'})).status,403);
 assert.equal((await post({...rental,email:'other@example.test'})).status,400);
 assert.equal((await post({...rental,reference:'RB-other'})).status,400);
 const reviewed=await post(rental);const form=fields(await reviewed.text());assert.ok(form.confirm);
 assert.equal(mail.length,0);assert.equal(kicks,0);
 assert.equal((await post({...form,name:'Changed name'})).status,400);
 assert.equal((await post({...form,expires:'1'})).status,400);
 const responses=await Promise.all([post(form),post(form)]);
 assert.deepEqual(responses.map(r=>r.status),[200,200]);
 assert.equal(mail.length,3);
 assert.equal(mail[0].recipient,account.email);
 assert.equal(mail[2].recipient,'supplier@example.test');
 assert.equal(mail[2].payload.email,undefined);
 const receipt=withdrawalMail(mail[0]);assert.match(receipt,/Synthetic Renter/);assert.match(receipt,/RB-owned/);
 assert.ok(receipt.includes(mail[0].payload.submittedAt));
 const platform=fields(await (await post({...rental,scope:'platform',reference:'not-used'},{lang:'en'})).text());
 assert.equal(platform.reference,'u-test');
 assert.equal((await post(platform,{lang:'en'})).status,200);
 assert.equal(mail.length,5);
 assert.equal(db.prepare('SELECT count(*) n FROM contract_withdrawal_statements').get().n,2);
 assert.equal(db.prepare("SELECT applicability FROM contract_withdrawal_statements WHERE scope='rental'").get().applicability,'consumer-trader-review');
 console.log('PASS: five locales, preview/confirm, own contract scope, cross-origin and tamper rejection, distinct parties, duplicate protection, durable-field receipt');
}finally{
 await new Promise(resolve=>server.close(resolve));db.close();
}
