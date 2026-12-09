const publicAuth = new Map([
  ['/api/auth/me', 'GET'],
  ['/api/auth/login', 'POST'],
  ['/api/auth/forgot-password', 'POST'],
  ['/api/auth/reset-password', 'POST'],
  ['/api/stripe/webhook', 'POST']
]);

export function operatorSandboxAccess({env, sessionUser, isBrowserAsset}) {
  if (env.RENTINORBIT_OPERATOR_SANDBOX !== 'true') return null;

  const origin = new URL(env.APP_URL);
  const emails = [env.OPERATOR_SANDBOX_SUPPLIER_EMAIL, env.OPERATOR_SANDBOX_CUSTOMER_EMAIL, env.OPERATOR_SANDBOX_MODERATOR_EMAIL]
    .map(email => String(email || '').trim().toLowerCase());
  if (env.RENTINORBIT_COMMERCIAL_SANDBOX !== 'true' || env.NODE_ENV !== 'test' ||
      env.HOST !== '127.0.0.1' || origin.protocol !== 'https:' ||
      origin.origin !== env.APP_URL || origin.hostname === 'rentinorbit.com' ||
      origin.hostname === 'www.rentinorbit.com' || env.PUBLIC_BASE_URL !== origin.origin ||
      new Set(emails).size !== emails.length || !emails.every(email => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    throw new Error('OPERATOR_SANDBOX_CONFIGURATION_INVALID');
  }

  const allowedEmail = email => emails.includes(String(email || '').trim().toLowerCase());
  const allowedUser = user => {
    const email = String(user?.email || '').trim().toLowerCase();
    return (email === emails[0] && user.role === 'supplier') ||
      (email === emails[1] && user.role === 'customer') ||
      (email === emails[2] && user.role === 'admin');
  };

  function middleware(req, res, next) {
    res.set({'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow, noarchive'});
    if (req.get('host') !== origin.host) return res.sendStatus(421);
    // Pre-provision accounts. Public registration must never claim an allowlisted address.
    if (req.path.toLowerCase().replace(/\/+$/, '') === '/api/auth/register') return res.sendStatus(403);
    if (publicAuth.get(req.path) === req.method ||
        ((req.method === 'GET' || req.method === 'HEAD') && isBrowserAsset(req.path))) return next();
    return sessionUser(req) ? next() : res.sendStatus(401);
  }

  return {allowedEmail, allowedUser, middleware};
}
