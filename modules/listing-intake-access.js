import {createHash,timingSafeEqual} from 'node:crypto';
export function listingIntakeAccess(env=process.env){
 if(env.RENTINORBIT_LISTING_INTAKE_ONLY!=='true')return (req,res,next)=>next();
 const hash=env.LISTING_INTAKE_ACCESS_SHA256;
 if(typeof hash!=='string'||! /^[a-f0-9]{64}$/.test(hash)||hash==='0'.repeat(64))throw Error('LISTING_INTAKE_PRIVATE_ACCESS_REQUIRED');
 const expected=Buffer.from(hash,'hex');
 return (req,res,next)=>{
  res.set('Cache-Control','private, no-store');
  res.set('X-Robots-Tag','noindex, nofollow, noarchive');
  if(req.path==='/healthz'&&(req.method==='GET'||req.method==='HEAD'))return next();
  const header=String(req.headers.authorization||'');
  let candidate='';
  if(/^Basic [A-Za-z0-9+/]+={0,2}$/.test(header)&&header.length<1500){
   const decoded=Buffer.from(header.slice(6),'base64').toString('utf8');
   if(decoded.startsWith('rentinorbit:'))candidate=decoded.slice('rentinorbit:'.length);
  }
  if(candidate.length>=24&&timingSafeEqual(createHash('sha256').update(candidate).digest(),expected))return next();
  res.set('WWW-Authenticate','Basic realm="RentInOrbit private listing intake", charset="UTF-8"');
  return res.status(401).send('Privati RentInOrbit peržiūra. Reikalinga suteikta prieiga.');
 };
}
