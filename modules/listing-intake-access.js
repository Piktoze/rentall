import {isPasswordRecoveryCompletion} from './password-recovery-access.js';
import {createHash,timingSafeEqual} from 'node:crypto';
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
export function listingIntakeAccess(env=process.env){
 if(env.RENTINORBIT_LISTING_INTAKE_ONLY!=='true')return (req,res,next)=>next();
 const hash=env.LISTING_INTAKE_ACCESS_SHA256;
 if(!validHash(hash))throw Error('LISTING_INTAKE_PRIVATE_ACCESS_REQUIRED');
 const expected=Buffer.from(hash,'hex');
 const suppliers=supplierAccessHashes(env,hash);
 return (req,res,next)=>{
  res.set('Cache-Control','private, no-store');
  res.set('X-Robots-Tag','noindex, nofollow, noarchive');
  if(req.path==='/healthz'&&(req.method==='GET'||req.method==='HEAD'))return next();
  const header=String(req.headers.authorization||'');
  if(/^Basic [A-Za-z0-9+/]+={0,2}$/.test(header)&&header.length<1500){
   const decoded=Buffer.from(header.slice(6),'base64').toString('utf8');
   const colon=decoded.indexOf(':');
   const username=colon<0?'':decoded.slice(0,colon);
   const candidate=colon<0?'':decoded.slice(colon+1);
   if(candidate.length>=24&&candidate.length<=1024){
    const actual=digest(candidate);
    if(username==='rentinorbit'&&timingSafeEqual(actual,expected))return next();
    const email=normalizeEmail(username),supplier=suppliers.get(email);
    if(supplier&&timingSafeEqual(actual,supplier)){
     req.listingIntakeSupplierEmail=email;
     return next();
    }
   }
  }
  // A mailbox token can complete recovery, but it never grants site access.
  if(isPasswordRecoveryCompletion(req))return next();
  // Challenge only an intentional top-level visit. A background 401 with
  // WWW-Authenticate can raise the browser login dialog over any page.
  const navigation=(req.method==='GET'||req.method==='HEAD')&&!req.path.startsWith('/api/')&&
   (req.get('Sec-Fetch-Mode')==='navigate'&&req.get('Sec-Fetch-Dest')==='document'||
    !req.get('Sec-Fetch-Mode')&&/text\/html/i.test(req.get('Accept')||''));
  if(!navigation)return res.status(403).json({code:'PRIVATE_LISTING_ACCESS_REQUIRED',error:'Šiam veiksmui reikia privačios RentInOrbit prieigos.'});
  res.set('WWW-Authenticate','Basic realm="RentInOrbit private listing intake", charset="UTF-8"');
  return res.status(401).send('Privati RentInOrbit peržiūra. Reikalinga suteikta prieiga.');
 };
}
