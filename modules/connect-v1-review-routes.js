import {publicConnectPilotConfig} from './public-connect-pilot.js';
// The pilot target comes from immutable startup configuration, never a request.
const path='/admin/stripe/connect-v1/reconcile';
export function connectV1ReviewRoute(method,route) {
 return (method==='GET'||method==='POST')&&route===path;
}
export function connectV1PilotSupplierId(env) {
 if(env.CONNECT_ACCOUNTS_V1_LIVE_ENABLED!=='true')return null;
 const userId=env.CONNECT_ACCOUNTS_V1_LIVE_SUPPLIER_ID;
 if(typeof userId!=='string'||!/^USR-[0-9]{10,16}-[a-f0-9]{8}$/.test(userId)){
  throw Object.assign(new Error('SCT_CONNECT_V1_PILOT_SUPPLIER_REQUIRED'),{code:'SCT_CONNECT_V1_PILOT_SUPPLIER_REQUIRED'});
 }
 return userId;
}
// The review switch uses the same restricted LIVE platform and payment-off
// preconditions as the public pilot, without enabling any supplier route.
export function connectV1ReviewConfig(env) {
 if(env.CONNECT_ACCOUNTS_V1_REVIEW_ENABLED!=='true')return null;
 const createdMs=env.CONNECT_ACCOUNTS_V1_REVIEW_CREATED_MS;
 if(env.RENTINORBIT_STAGING!=='true'||env.RENTINORBIT_CATALOG_ONLY==='true'||
    env.PRIVATE_TEST_ENABLED==='true'||env.RENTINORBIT_SCT_TEST_RUNTIME==='true'||
    env.RENTINORBIT_COMMERCIAL_SANDBOX==='true'||!/^acct_[A-Za-z0-9]+$/.test(env.CONNECT_PLATFORM_ACCOUNT_ID||'')||
    !/^\d{13}$/.test(createdMs||''))throw Error('SCT_CONNECT_V1_REVIEW_CONFIGURATION_INVALID');
 publicConnectPilotConfig({...env,RENTINORBIT_PUBLIC_CONNECT_ENABLED:'true'});
 return {createdMs:Number(createdMs),platformAccount:env.CONNECT_PLATFORM_ACCOUNT_ID};
}
// Pin the original row by exact millisecond and provider, and reject ambiguity
// even if one of two matching rows is no longer denied. No data are changed.
export function resolveConnectV1ReviewSupplier(db,config,pilotSupplierId=null) {
 if(!config||!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='sct_supplier_onboarding'").get())return null;
 const rows=db.prepare(`SELECT o.user_id,o.request_key,o.status,o.account_id,o.user_email,u.email,u.role
   FROM sct_supplier_onboarding o LEFT JOIN app_users u ON u.user_id=o.user_id
   WHERE o.mode='live' AND o.platform_account=? AND o.created_ms=? LIMIT 2`).all(config.platformAccount,config.createdMs);
 if(rows.length!==1)return null;
 const r=rows[0];
 return (!pilotSupplierId||r.user_id===pilotSupplierId)&&/^USR-[0-9]{10,16}-[a-f0-9]{8}$/.test(r.user_id)&&
  ['supplier','admin'].includes(r.role)&&r.email?.toLowerCase()===r.user_email?.toLowerCase()&&
  r.status==='provider_access_denied'&&!r.account_id&&
  r.request_key===`sct-recipient:live:${config.platformAccount}:${r.user_id}:v1`?r.user_id:null;
}
export function completeConnectV1Proof(evidence,min=2){
 return Array.isArray(evidence?.stripeRequestIds)&&evidence.stripeRequestIds.length>=min&&
  evidence.stripeRequestIds.length<=20&&new Set(evidence.stripeRequestIds).size===evidence.stripeRequestIds.length&&
  evidence.stripeRequestIds.every(id=>typeof id==='string'&&/^req_[A-Za-z0-9]{4,60}$/.test(id))&&
  typeof evidence.workbenchEvidenceReference==='string'&&/^[A-Za-z0-9_.:-]{4,120}$/.test(evidence.workbenchEvidenceReference)&&
  evidence.historyComplete===true&&evidence.noAccountCreated===true;
}
export function connectV1ReceiptApproved(receipt,row){
 if(!receipt||!row||receipt.original_request_key!==row.request_key||
    receipt.original_command_json!==JSON.stringify(row))return false;
 try{return completeConnectV1Proof(JSON.parse(receipt.evidence_json));}catch{return false;}
}
export function connectV1PilotHasReceipt(db,supplierId) {
 if(!supplierId||db.prepare(`SELECT count(*) AS n FROM sqlite_master WHERE type='table'
  AND name IN ('sct_supplier_onboarding','sct_onboarding_v2_reconciliations')`).get().n!==2)return false;
 const row=db.prepare('SELECT * FROM sct_supplier_onboarding WHERE user_id=?').get(supplierId);
 const receipt=db.prepare('SELECT * FROM sct_onboarding_v2_reconciliations WHERE user_id=?').get(supplierId);
 if(!row||!receipt)return false;
 let original;
 try{original=JSON.parse(receipt.original_command_json);}catch{return false;}
 if(!original||original.status!=='provider_access_denied'||original.account_id||original.mode!=='live'||
    original.user_id!==row.user_id||original.platform_account!==row.platform_account||
    original.user_email!==row.user_email||original.entity_type!==row.entity_type||row.mode!=='live'||
    original.request_key!==`sct-recipient:live:${row.platform_account}:${row.user_id}:v1`||
    !connectV1ReceiptApproved(receipt,original))return false;
 return row.request_key===`sct-recipient-accounts-v1:live:${row.platform_account}:${row.user_id}:v1`||
  connectV1ReceiptApproved(receipt,row);
}
export function installConnectV1ReviewRoutes(app,{enabled,supplierId,getService,requireRole,limit,origin}) {
 const handle=action=>async(req,res)=>{
  res.set('Cache-Control','private, no-store');
  if(!enabled())return res.sendStatus(404);
  if(!supplierId)return res.status(409).json({code:'SCT_CONNECT_V1_REVIEW_TARGET_UNVERIFIED'});
  if(action==='reconcileV2ForLiveV1'&&(req.get('origin')!==origin||!req.is('application/json'))){
   return res.status(403).json({code:'SCT_CONNECT_V1_REVIEW_ORIGIN_REQUIRED'});
  }
  const {expectedRequestFingerprint,stripeRequestIds,workbenchEvidenceReference,historyComplete,noAccountCreated}=req.body||{};
  if(!supplierId)return res.status(409).json({code:'SCT_CONNECT_V1_REVIEW_TARGET_UNVERIFIED'});
  if(action==='reconcileV2ForLiveV1'&&(
   typeof expectedRequestFingerprint!=='string'||!/^[a-f0-9]{64}$/.test(expectedRequestFingerprint)||
   !completeConnectV1Proof({stripeRequestIds,workbenchEvidenceReference,historyComplete,noAccountCreated}))){
   return res.status(400).json({code:'SCT_CONNECT_V1_REVIEW_EVIDENCE_REQUIRED'});
  }
  try{
   const service=await getService();
   return res.json(await service[action](req.appUser,{supplierUserId:supplierId,
    ...(action==='reconcileV2ForLiveV1'?{expectedRequestFingerprint,stripeRequestIds,workbenchEvidenceReference,historyComplete,noAccountCreated}:{})}));
  }catch(error){
   const code=/^SCT_[A-Z0-9_]{1,100}$/.test(error?.code||'')?error.code:'SCT_CONNECT_V1_REVIEW_UNAVAILABLE';
   return res.status(409).json({code});
  }
 };
 app.get('/api'+path,requireRole('admin'),limit,handle('v2ReconciliationStatus'));
 app.post('/api'+path,requireRole('admin'),limit,handle('reconcileV2ForLiveV1'));
}
