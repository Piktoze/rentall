// Inactive until explicitly wired and enabled. No storage or provider side effects.
const routes = {
 GET: [
  /^\/rentals\/(?:availability|calendar)$/,
  /^\/(?:config|runtime-config|health|listings|auth\/me|supplier\/(?:account-risk-terms|account-risk-status|listing-risk-terms|listings|trader-status|trader-profile)|admin\/(?:listing-reviews|trader-reviews))$/,
  /^\/admin\/ops\/cutover-webhook-receipts$/,
  /^\/admin\/contract-withdrawals\/[a-f0-9-]{36}$/,
  /^\/listings\/[^/]+\/(?:trader-disclosure|reputation)$/
 ],
 POST: [
  /^\/auth\/(?:register|login|logout|forgot-password|reset-password|enable-supplier)$/,
  /^\/supplier\/(?:account-risk-consent|listings|trader-status|trader-profile)$/,
  /^\/supplier\/listings\/[^/]+\/(?:archive|calendar-block)$/,
  /^\/uploads\/image$/,
  /^\/admin\/listings\/[^/]+\/(?:review|moderation)$/,
  /^\/admin\/trader-reviews\/[^/]+$/
 ],
 DELETE: [/^\/supplier\/listings\/[^/]+$/]
};
export function listingIntakeAllows(method,path){
 if(typeof path!=='string'||path.includes('%')||path.includes('\\')||path.includes('//'))return false;
 const verb=method==='HEAD'?'GET':method;
 return (routes[verb]||[]).some(re=>re.test(path));
}
export function listingIntakeGuard(enabled=false){
 return (req,res,next)=>{
  if(!enabled||listingIntakeAllows(req.method,req.path))return next();
  res.set('Cache-Control','no-store');
  return res.status(403).json({code:'LISTING_INTAKE_ONLY',error:'Rezervacijos ir mokėjimai dar neaktyvūs.'});
 };
}
