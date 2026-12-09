import express from 'express';
import {CLOSED_PRODUCTION_ORIGIN,isProductionListingIntake} from './listing-intake-storage.js';
import {isPasswordRecoveryCompletion} from './password-recovery-access.js';
import {createHash,randomBytes} from 'node:crypto';
const digest=value=>createHash('sha256').update(value).digest();
const validHash=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value)&&value!=='0'.repeat(64);
const normalizeEmail=value=>typeof value==='string'?value.trim().toLowerCase():'';
export function listingIntakeSupplierEmailAllowed(req,email){
 return !req.listingIntakeSupplierEmail||normalizeEmail(email)===req.listingIntakeSupplierEmail;
}
export function listingIntakeSessionAllowed(req,user){
 return !req.listingIntakeSupplierEmail||Boolean(user&&user.role==='supplier'&&listingIntakeSupplierEmailAllowed(req,user.email));
}
function supplierAccessHashes(env,operatorHash){
 const raw=env.LISTING_INTAKE_SUPPLIER_ACCESS_HASHES_JSON;
 if(!raw)return new Map();
 let parsed;
 try{parsed=JSON.parse(raw);}catch{throw Error('LISTING_INTAKE_SUPPLIER_ACCESS_INVALID');}
 if(!parsed||typeof parsed!=='object'||Array.isArray(parsed)||Object.keys(parsed).length>100)throw Error('LISTING_INTAKE_SUPPLIER_ACCESS_INVALID');
 const entries=new Map(),used=new Set([operatorHash]);
 for(const [email,hash] of Object.entries(parsed)){
  if(email!==normalizeEmail(email)||email.length>254||!/^[^\s@:]+@[^\s@:]+\.[^\s@:]+$/.test(email)||email==='info@rentinorbit.com'||!validHash(hash)||used.has(hash))throw Error('LISTING_INTAKE_SUPPLIER_ACCESS_INVALID');
  used.add(hash);entries.set(email,Buffer.from(hash,'hex'));
 }
 return entries;
}
export function listingIntakeAccess(env=process.env,{send,limit=(_req,_res,next)=>next()}={}){
 if(env.RENTINORBIT_PUBLIC_LISTING_INTAKE==='true'){
  if(env.RENTINORBIT_LISTING_INTAKE_ONLY!=='true'||env.RENTINORBIT_CATALOG_ONLY!=='false')
   throw Error('PUBLIC_LISTING_INTAKE_MODE_CONFLICT');
  return (_req,_res,next)=>next();
 }
 if(env.RENTINORBIT_LISTING_INTAKE_ONLY!=='true')return (req,res,next)=>next();
 const hash=env.LISTING_INTAKE_ACCESS_SHA256;
 if(!validHash(hash))throw Error('LISTING_INTAKE_PRIVATE_ACCESS_REQUIRED');
 const suppliers=supplierAccessHashes(env,hash);
 const owner='info@rentinorbit.com';
 const productionPreview=isProductionListingIntake(env);
 const origin=productionPreview?CLOSED_PRODUCTION_ORIGIN:'https://rentinorbit.com';
 const invitations=new Map(),sessions=new Map(),lastMail=new Map();
 const cookie='__Host-rio_invite';
 const eligible=email=>email===owner||suppliers.has(email);
 const router=express.Router();
 router.use((req,res,next)=>{
  res.set({'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow, noarchive','Referrer-Policy':'no-referrer'});
  for(const map of [invitations,sessions])for(const [key,value] of map)if(value.expires<=Date.now())map.delete(key);
  next();
 });
 router.get('/__invite',(req,res)=>{
  const nonce=randomBytes(16).toString('base64');
  res.set('Content-Security-Policy',`default-src 'none'; script-src 'nonce-${nonce}'; connect-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'`);
  res.type('html').send(`<!doctype html><html lang="lt"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Privati RentInOrbit prieiga</title><main><h1>RentInOrbit</h1><p>Jei turite kvietimą, atidarykite savo prieigos nuorodą.</p><form hidden><label>Pakviestos paskyros el. paštas <input type="email" required maxlength="254" autocomplete="email"></label><button>Siųsti prieigos nuorodą</button></form><p role="status"></p></main><script nonce="${nonce}">const form=document.querySelector('form'),status=document.querySelector('[role=status]'),button=form.querySelector('button');const token=new URLSearchParams(location.hash.slice(1)).get('token');history.replaceState(null,'',location.pathname);async function post(path,body){const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return r.ok}form.onsubmit=async e=>{e.preventDefault();button.disabled=true;try{status.textContent=await post('/__invite/request',{email:form.querySelector('input').value})?'Jei adresas pakviestas, gausite prieigos nuorodą.':'Nepavyko. Pabandykite vėliau.'}catch{status.textContent='Ryšio klaida.'}finally{button.disabled=false}};if(token){status.textContent='Atveriama svetainė…';post('/__invite/accept',{token}).then(ok=>{if(ok)location.replace('/');else throw Error()}).catch(()=>{status.textContent='Nuoroda nebegalioja arba jau panaudota.';form.hidden=false})}else form.hidden=false;</script></html>`);
 });
 router.use('/__invite',(req,res,next)=>{
  if(req.method!=='POST'||req.get('Origin')!==origin||!req.is('application/json'))return res.sendStatus(403);
  next();
 },limit,express.json({limit:'2kb'}));
 router.post('/__invite/request',(req,res)=>{
  const email=normalizeEmail(req.body?.email),now=Date.now();
  if(send&&eligible(email)&&(lastMail.get(email)||0)<=now){
   lastMail.set(email,now+120000);
   const token=randomBytes(32).toString('hex'), key=digest(token).toString('hex');
   invitations.set(key,{email,expires:now+15*60000});
   Promise.resolve().then(()=>send({recipient:email,templateKey:'listing_intake_invite',
    subject:'RentInOrbit – privataus kvietimo nuoroda',payload:{url:origin+'/__invite#token='+token},
    deliveryIdempotencyKey:'intake-link-'+key})).catch(()=>invitations.delete(key));
  }
  res.sendStatus(202);
 });
 router.post('/__invite/accept',(req,res)=>{
  const token=req.body?.token;
  if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))return res.sendStatus(403);
  const key=digest(token).toString('hex'),invitation=invitations.get(key);
  if(!invitation||!eligible(invitation.email))return res.sendStatus(403);
  invitations.delete(key);
  const session=randomBytes(32).toString('hex');
  sessions.set(digest(session).toString('hex'),{email:invitation.email,expires:Date.now()+12*3600000});
  res.set('Set-Cookie',cookie+'='+session+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=43200').sendStatus(204);
 });
 router.use((req,res,next)=>{
  if(req.path==='/healthz'&&(req.method==='GET'||req.method==='HEAD'))return next();
  const value=String(req.get('Cookie')||'').split(';').map(v=>v.trim()).find(v=>v.startsWith(cookie+'='))?.slice(cookie.length+1);
  const session=/^[a-f0-9]{64}$/.test(value??'')&&sessions.get(digest(value).toString('hex'));
  if(session&&eligible(session.email)){
   if(session.email!==owner)req.listingIntakeSupplierEmail=session.email;
   return next();
  }
  if(isPasswordRecoveryCompletion(req))return next();
  if(productionPreview){
   if(['GET','HEAD'].includes(req.method)&&req.path==='/password-reset')return next();
   if(req.method==='POST'&&req.path==='/api/auth/forgot-password'){
    if(req.get('Origin')===origin&&req.is('application/json'))return next();
    return res.sendStatus(403);
   }
  }
  if(req.method==='GET'&&(req.path==='/'||req.path==='/password-reset')&&req.accepts('html'))return res.redirect(303,'/__invite');
  res.status(403).json({code:'PRIVATE_LISTING_ACCESS_REQUIRED'});
 });
 return router;
}
