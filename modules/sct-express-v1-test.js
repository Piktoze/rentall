// Provider adapter for Express Accounts v1 onboarding. The caller owns the
// mode/configuration gate, pinned Stripe client, journal, and authenticated row.
import {LIVE_EXPRESS_V1_CONNECT_API,readLiveExpressRecipientAccount,readLiveExpressRecipientReadiness} from './connect-readiness.js';
const fail=code=>{throw Object.assign(new Error(code),{code});};
export function createExpressV1Adapter(stripe,origin,{live=false}={}){
 const connectApi=live?LIVE_EXPRESS_V1_CONNECT_API:'v1_express_sct_test';
 function verify(account,row){
  const metadata=account?.metadata;
  if(account?.id!==row.account_id||account.country!=='LT'||account.business_type!==row.entity_type||
     account.controller?.is_controller!==true||account.controller?.stripe_dashboard?.type!=='express'||
     account.controller?.fees?.payer!=='application'||account.controller?.losses?.payments!=='application'||
     metadata?.rentinorbitUserId!==row.user_id||metadata?.platformAccount!==row.platform_account||
     metadata?.paymentFlow!=='separate_charges_and_transfers'||metadata?.rentinorbitOnboardingApi!=='v1'||
     account.livemode===true||!['active','pending','inactive'].includes(account.capabilities?.transfers)||
     account.capabilities?.card_payments&&account.capabilities.card_payments!=='inactive')
    fail('SCT_ONBOARDING_PROVIDER_BINDING_MISMATCH');
  return account;
 }
 function safeUrl(value){
  let url;try{url=new URL(value);}catch{fail('SCT_ONBOARDING_UNTRUSTED_LINK');}
  if(url.protocol!=='https:'||url.port||url.username||url.password||
     !['connect.stripe.com','dashboard.stripe.com','accounts.stripe.com'].includes(url.hostname))
    fail('SCT_ONBOARDING_UNTRUSTED_LINK');
  return url.toString();
 }
 return {
  payload(user,platform,entityType,context){
   return {country:'LT',email:user.email,business_type:entityType,
    controller:{fees:{payer:'application'},losses:{payments:'application'},stripe_dashboard:{type:'express'}},
    capabilities:{transfers:{requested:true}},
    ...(live&&context?.businessProfile?{business_profile:context.businessProfile}:{}),
    ...(live&&entityType==='company'&&context?.companyName?{company:{name:context.companyName}}:{}),
    metadata:{rentinorbitUserId:user.user_id,platformAccount:platform,paymentFlow:'separate_charges_and_transfers',rentinorbitOnboardingApi:'v1'}};
  },
  create:(payload,key)=>stripe.accounts.create(payload,{idempotencyKey:key}),
  async retrieve(row){return live?readLiveExpressRecipientAccount(stripe,row):verify(await stripe.accounts.retrieve(row.account_id),row);},
  async status(row){
   if(live)return readLiveExpressRecipientReadiness(stripe,row);
   const account=await this.retrieve(row);
   const requirements=account.requirements;
   const detailsSubmitted=account.details_submitted===true&&!!requirements&&
    Array.isArray(requirements.currently_due)&&requirements.currently_due.length===0&&
    Array.isArray(requirements.past_due)&&requirements.past_due.length===0&&
    Array.isArray(requirements.pending_verification)&&requirements.pending_verification.length===0&&!requirements.disabled_reason;
   const bank=await stripe.accounts.listExternalAccounts(row.account_id,{object:'bank_account',limit:20});
   const bankPayoutsReady=detailsSubmitted&&account.payouts_enabled===true&&Array.isArray(bank.data)&&bank.data.some(item=>
    item.object==='bank_account'&&item.currency==='eur'&&item.default_for_currency===true&&item.status==='verified');
   return {state:detailsSubmitted?'active':'needs_information',accountId:account.id,connectApi:'v1_express_sct_test',
    detailsSubmitted,recipientTransfersReady:false,testRecipientTransfersReady:detailsSubmitted&&account.capabilities.transfers==='active',
    payoutsEnabled:false,bankPayoutsReady:false,testBankPayoutsReady:bankPayoutsReady,
    testExpressDashboardEligible:detailsSubmitted&&bankPayoutsReady,currentlyDue:requirements?.currently_due||[]};
  },
  async link(row){
   if(live)await this.retrieve(row);
   const link=await stripe.accountLinks.create({account:row.account_id,type:'account_onboarding',
    ...(live?{collection_options:{fields:'currently_due'}}:{}),
    refresh_url:origin+'/?view=supplier-payouts&stripe_onboarding=refresh',
    return_url:origin+'/?view=supplier-payouts&stripe_onboarding=return'});
   if(live&&(link?.livemode!==undefined&&link.livemode!==true||link?.account!==undefined&&link.account!==row.account_id||
     !Number.isSafeInteger(link?.expires_at)||link.expires_at<=0))fail('SCT_ONBOARDING_UNTRUSTED_LINK');
   return {url:safeUrl(link.url),expiresAt:link.expires_at,mode:'hosted',connectApi};
  },
  async dashboard(row){
   if(live){
    // Bank details may need to be fixed in Express. Authenticate the owner and
    // binding first; don't make a verified bank a prerequisite for fixing it.
    const account=await this.retrieve(row);
    if(account.details_submitted!==true)fail('SCT_ONBOARDING_LIVE_V1_DASHBOARD_NOT_READY');
   }else if(!(await this.status(row)).testExpressDashboardEligible)fail('SCT_ONBOARDING_TEST_DASHBOARD_NOT_READY');
   const link=await stripe.accounts.createLoginLink(row.account_id);
   if(live&&(link?.livemode!==undefined&&link.livemode!==true||link?.account!==undefined&&link.account!==row.account_id))
    fail('SCT_ONBOARDING_UNTRUSTED_LINK');
   return {url:safeUrl(link.url),mode:live?'live':'test',accountId:row.account_id};
  }
 };
}
