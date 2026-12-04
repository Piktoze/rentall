import Database from 'better-sqlite3';
import {createHash} from 'node:crypto';
import {resolveDatabaseConfig} from '../config.js';

const project='a9cc79be-565a-4b5b-a237-09d91977f68b';
const environment='ca5aa000-83a9-40b9-b9b6-74b3602f3dde';
const service='dc5bb7ad-5e0c-4c52-81b1-4fe9700f7b77';
const platform='acct_1UT4J2LlutaSFdau';
const fingerprint=value=>createHash('sha256').update(value).digest('hex');
export function retryWindow(createdMs,now){
 const age=now-createdMs;
 return Number.isSafeInteger(createdMs)&&age>=0&&age<23*3600000;
}
export async function inspectOnboarding(env=process.env,now=Date.now()){
 const {RENTINORBIT_CONNECT_REVIEW:raw,CONNECT_ONBOARDING_SECRET_KEY:key}=env;
 const args=JSON.parse(raw);
 if(env.RAILWAY_PROJECT_ID!==project||env.RAILWAY_ENVIRONMENT_ID!==environment||env.RAILWAY_SERVICE_ID!==service||
    env.PRIVATE_TEST_ENABLED==='true'||env.RENTINORBIT_COMMERCIAL_SANDBOX==='true'||
    !/^rk_live_[A-Za-z0-9_-]+$/.test(key||'')||
    !/^[a-f0-9]{64}$/.test(args.ownerHash||'')||!Number.isSafeInteger(args.expiresMs)||
    args.expiresMs<=now||args.expiresMs>now+45*60*1000)throw Error('CONNECT_REVIEW_SCOPE_INVALID');
 const config=resolveDatabaseConfig(env);
 if(!config.ok||config.path!=='/data/commercial-v1/commercial.sqlite')throw Error('CONNECT_REVIEW_STORAGE_INVALID');
 const db=new Database(config.path,{readonly:true,fileMustExist:true});
 let row;
 try{
  if(!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='sct_supplier_onboarding'").get())return {state:'no_local_attempt'};
  const matches=db.prepare("SELECT user_id,email FROM app_users WHERE role='supplier'").all()
   .filter(user=>fingerprint(user.email.trim().toLowerCase())===args.ownerHash);
  if(matches.length!==1)return {state:'owner_not_unique'};
  const owner=matches[0];
  row=db.prepare('SELECT * FROM sct_supplier_onboarding WHERE user_id=?').get(owner.user_id);
  if(!row)return {state:'no_local_attempt'};
  const connection=db.prepare('SELECT stripe_account_id FROM stripe_connections WHERE user_id=?').get(owner.user_id);
  if(row.mode!=='live'||row.platform_account!==platform||row.user_email.toLowerCase()!==owner.email.toLowerCase()||
     row.digest!==fingerprint(row.payload)||connection&&connection.stripe_account_id!==row.account_id)
   return {state:'local_binding_conflict'};
 }finally{db.close();}

 const local={created_ms:row.created_ms,retryValid:retryWindow(row.created_ms,now),requestFingerprint:fingerprint(row.request_key),
  localStatus:['uncertain','created','provider_access_denied'].includes(row.status)?row.status:'unknown',linked:Boolean(row.account_id)};
 console.log(JSON.stringify({type:'connect_onboarding_review_local',...local}));
 const get=async url=>{
  const response=await fetch(url,{headers:{Authorization:'Bearer '+key,'Stripe-Version':'2026-08-26.dahlia'},redirect:'error',signal:AbortSignal.timeout(2500)});
  if(!response.ok)throw Error('CONNECT_REVIEW_STRIPE_READ_'+response.status);
  return response.json();
 };
 const stripeOrigin='https://api.stripe.com';
 if((await get(stripeOrigin+'/v1/account')).id!==platform)throw Error('CONNECT_REVIEW_PLATFORM_MISMATCH');
 let cursor=new URL(stripeOrigin+'/v2/core/accounts'),matched=0,pages=0;
 while(cursor){
  if(cursor.origin!==stripeOrigin||cursor.pathname!=='/v2/core/accounts'||++pages>4)throw Error('CONNECT_REVIEW_INCOMPLETE_LIST');
  const page=await get(cursor);
  if(!Array.isArray(page.data)||!Object.hasOwn(page,'next_page_url')||page.data.some(account=>account.livemode!==true))
   throw Error('CONNECT_REVIEW_INCOMPLETE_LIST');
  matched+=page.data.filter(account=>account.id===row.account_id||account.metadata?.rentinorbitUserId===row.user_id||
   String(account.contact_email||'').toLowerCase()===row.user_email.toLowerCase()).length;
  cursor=page.next_page_url?new URL(page.next_page_url,stripeOrigin):null;
 }
 const requestFingerprint=fingerprint(row.request_key);
 const retryValid=retryWindow(row.created_ms,now);
 return {state:row.account_id?'already_linked':matched?'candidate_requires_ownership_review':retryValid?'original_key_retry_window_open':'expired_requires_workbench_reconciliation',
  created_ms:row.created_ms,retryValid,requestFingerprint,matched,pages,
  localStatus:['uncertain','created','provider_access_denied'].includes(row.status)?row.status:'unknown',
  previousRequest:'compare_fingerprint_and_created_ms_with_stripe_workbench'};
}
