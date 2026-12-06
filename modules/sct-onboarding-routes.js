// The only accepted principal is the application's verified server session.
export function installSctOnboardingRoutes(app,{enabled,getService,requireRole,allowed=()=>true,rateLimit=(req,res,next)=>next(),requireExplicitLenderType=()=>false}){
 const route=(method,path,action)=>app[method](path,requireRole('supplier','admin'),rateLimit,async(req,res,next)=>{
  if(!enabled())return next();
  if(!allowed(req))return res.status(403).json({code:'ONBOARDING_PILOT_SUPPLIER_NOT_ALLOWLISTED'});
  res.set('Cache-Control','private, no-store');
  if(action==='create'&&requireExplicitLenderType()){
   const {lenderType,legalEntityType}=req.body||{};
   if(lenderType==='private')return res.status(409).json({code:'SCT_ONBOARDING_PRIVATE_LENDER_NOT_CONFIRMED'});
   if(!((lenderType==='registered_individual'&&legalEntityType==='individual')||
      (lenderType==='legal_entity'&&legalEntityType==='company')))
    return res.status(400).json({code:'SCT_ONBOARDING_LENDER_TYPE_REQUIRED'});
  }
  let phase='initialize';
  try{
   const service=await getService();
   phase=action;
   res.json(await service[action](req.appUser,action==='create'?req.body||{}:undefined));
  }catch(error){
   const code=/^(SCT_|COMMERCIAL_)[A-Z0-9_]+$/.test(error.code||'')?error.code:error.statusCode===403?'SCT_ONBOARDING_PROVIDER_ACCESS_DENIED':'SCT_ONBOARDING_PROVIDER_UNAVAILABLE';
   const field=(value,pattern)=>typeof value==='string'&&pattern.test(value)?value:undefined;
   console.warn(JSON.stringify({
    type:'stripe_connect_onboarding_failed',phase,action,code,
    stripeCode:field(error.code,/^[a-z][a-z0-9_]{0,80}$/),
    stripeType:field(error.rawType,/^[a-z][a-z0-9_]{0,60}$/),
    stripeRequestId:field(error.requestId,/^req_[A-Za-z0-9]{1,60}$/),
    stripeStatus:Number.isInteger(error.statusCode)?error.statusCode:undefined
   }));
   res.status(409).json({code,error:'Stripe onboarding requires review or another attempt.'});
  }
 });
 route('post','/api/stripe/connect/create-account','create');
 route('get','/api/stripe/connect/status','status');
 route('post','/api/stripe/connect/hosted-onboarding-link','hostedLink');
 route('post','/api/stripe/connect/onboarding-link','session');
 route('post','/api/stripe/connect/login-link','dashboard');
}
