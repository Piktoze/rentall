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
export function installConnectV1ReviewRoutes(app,{enabled,supplierId,getService,requireRole,limit,origin}) {
 const handle=action=>async(req,res)=>{
  res.set('Cache-Control','private, no-store');
  if(!enabled())return res.sendStatus(404);
  if(action==='reconcileV2ForLiveV1'&&(req.get('origin')!==origin||!req.is('application/json'))){
   return res.status(403).json({code:'SCT_CONNECT_V1_REVIEW_ORIGIN_REQUIRED'});
  }
  const {expectedRequestFingerprint,stripeRequestIds,workbenchEvidenceReference,historyComplete,noAccountCreated}=req.body||{};
  if(action==='reconcileV2ForLiveV1'&&(
   typeof expectedRequestFingerprint!=='string'||!/^[a-f0-9]{64}$/.test(expectedRequestFingerprint)||
   !Array.isArray(stripeRequestIds)||stripeRequestIds.length<1||stripeRequestIds.length>20||
   stripeRequestIds.some(id=>typeof id!=='string'||!/^req_[A-Za-z0-9]{4,60}$/.test(id))||
   new Set(stripeRequestIds).size!==stripeRequestIds.length||
   typeof workbenchEvidenceReference!=='string'||!/^[A-Za-z0-9_.:-]{4,120}$/.test(workbenchEvidenceReference)||
   historyComplete!==true||noAccountCreated!==true)){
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
