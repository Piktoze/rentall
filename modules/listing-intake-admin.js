// Explicit bootstrap for the new listing intake store. Not invoked automatically.
import fs from 'node:fs';
import {inspectListingIntakeStorage} from './listing-intake-storage.js';
const fail=code=>{throw Object.assign(new Error(code),{code});};
export function listingIntakeInitialPassword(env=process.env){
 const password=env.LISTING_INTAKE_ADMIN_INITIAL_PASSWORD;
 if(typeof password!=='string'||password.length<24||password.length>128||!/[A-Z]/.test(password)||!/[a-z]/.test(password)||!/[0-9]/.test(password)||! /[^A-Za-z0-9]/.test(password))fail('LISTING_INTAKE_ADMIN_STRONG_SECRET_REQUIRED');
 return password;
}
export function bootstrapListingIntakeAdmin({db,createAppUser,env=process.env}){
 if(env.LISTING_INTAKE_ADMIN_BOOTSTRAP_APPROVED!=='true')fail('LISTING_INTAKE_ADMIN_NOT_APPROVED');
 const storage=inspectListingIntakeStorage(env);
 if(db.name===':memory:'||fs.realpathSync(db.name)!==storage.db)fail('LISTING_INTAKE_ADMIN_DB_MISMATCH');
 const email='info@rentinorbit.com';
 const existing=db.prepare('SELECT role FROM app_users WHERE email=? COLLATE NOCASE').get(email);
 if(existing){
  if(existing.role!=='admin')fail('LISTING_INTAKE_ADMIN_EMAIL_CONFLICT');
  return {created:false,existing:true};
 }
 const password=listingIntakeInitialPassword(env);
 return db.transaction(()=>{
  if(db.prepare("SELECT 1 FROM app_users WHERE role='admin' LIMIT 1").get())fail('LISTING_INTAKE_ADMIN_ALREADY_EXISTS');
  createAppUser({email,password,role:'admin',displayName:'RentInOrbit administratorius',country:'LT'});
  return {created:true,existing:false};
 })();
}
