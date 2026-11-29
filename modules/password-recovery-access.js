export function isPasswordRecoveryCompletion(req){
 return (req.method==='GET'||req.method==='HEAD')
  ? ['/password-reset/complete','/password-reset.js'].includes(req.path)
  : req.method==='POST'&&req.path==='/api/auth/reset-password';
}
