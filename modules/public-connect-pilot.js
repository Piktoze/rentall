const routes = new Set([
  'GET /stripe/connect/status',
  'POST /stripe/connect/create-account',
  'POST /stripe/connect/hosted-onboarding-link'
]);

export function publicConnectPilotConfig(env) {
  if (env.RENTINORBIT_PUBLIC_CONNECT_ENABLED !== 'true') return null;
  if (env.RENTINORBIT_PUBLIC_LISTING_INTAKE !== 'true' ||
      env.RENTINORBIT_LISTING_INTAKE_ONLY !== 'true' ||
      env.CONNECT_ONBOARDING_ONLY_ENABLED !== 'false' ||
      env.COMMERCIAL_SCT_RUNTIME_ENABLED !== 'false' ||
      env.RENTINORBIT_DEMO_PAYMENTS !== 'false' ||
      env.COMMISSION_ISSUANCE_ENABLED !== 'false' ||
      !/^rk_live_[A-Za-z0-9_-]{8,}$/.test(env.CONNECT_ONBOARDING_SECRET_KEY || '')) {
    throw Error('PUBLIC_CONNECT_PILOT_CONFIGURATION_INVALID');
  }
  return {enabled:true};
}

export function publicConnectPilotAllows(config, user) {
  return !!config && user?.role === 'supplier' && Boolean(user.userId && user.email);
}

export function publicConnectPilotRoute(method, path) {
  return routes.has(method + ' ' + path);
}

// Permanent supplier self-service: explicit feature switch independent of
// checkout. Registration-only is the first rollout, not a per-user pilot.
export function liveV1GeneralConnectConfig(env) {
  if (env.CONNECT_ACCOUNTS_V1_GENERAL_ENABLED !== 'true') return null;
  const off = name => env[name] === 'false';
  const registrationOnly = env.RENTINORBIT_LISTING_INTAKE_ONLY === 'true';
  const platform = env.CONNECT_PLATFORM_ACCOUNT_ID;
  if (env.RENTINORBIT_CATALOG_ONLY === 'true' || env.CONNECT_ACCOUNTS_V1_LIVE_ENABLED === 'true' ||
      !off('CONNECT_ONBOARDING_ONLY_ENABLED') || !off('RENTINORBIT_DEMO_PAYMENTS') ||
      ['PRIVATE_TEST_ENABLED','RENTINORBIT_COMMERCIAL_SANDBOX','RENTINORBIT_SCT_TEST_RUNTIME'].some(name => env[name] === 'true') ||
      !/^rk_live_[A-Za-z0-9_-]{8,}$/.test(env.CONNECT_ONBOARDING_SECRET_KEY || '') ||
      !/^acct_[A-Za-z0-9]+$/.test(platform || '')) throw Error('LIVE_V1_GENERAL_CONNECT_CONFIGURATION_INVALID');
  if (registrationOnly) {
    if (env.RENTINORBIT_PUBLIC_LISTING_INTAKE !== 'true' || !off('COMMERCIAL_SCT_RUNTIME_ENABLED') ||
        !off('COMMISSION_ISSUANCE_ENABLED')) throw Error('LIVE_V1_GENERAL_CONNECT_REQUIRES_CLOSED_PAYMENTS');
  } else if (!off('RENTINORBIT_LISTING_INTAKE_ONLY') ||
      env.COMMERCIAL_SCT_RUNTIME_ENABLED !== 'true' || env.STRIPE_MODE !== 'live' ||
      platform !== env.COMMERCIAL_STRIPE_PLATFORM_ACCOUNT_ID) {
    throw Error('LIVE_V1_GENERAL_CONNECT_REQUIRES_AUTHORIZED_COMMERCIAL_RUNTIME');
  }
  const preflightSecret = registrationOnly && env.RENTINORBIT_LIVE_WEBHOOK_PREFLIGHT === 'true'
    ? env.STRIPE_LIVE_PREFLIGHT_CONNECT_SECRET : null;
  const connectSecret = preflightSecret || env.STRIPE_CONNECT_WEBHOOK_SECRET;
  if (!/^whsec_[A-Za-z0-9_-]{12,}$/.test(connectSecret || '') ||
      [env.STRIPE_WEBHOOK_SECRET,env.STRIPE_LIVE_PREFLIGHT_PLATFORM_SECRET].includes(connectSecret)) {
    throw Error('LIVE_V1_GENERAL_CONNECT_WEBHOOK_SIGNATURE_REQUIRED');
  }
  return {enabled:true,registrationOnly,platform,connectSecret};
}
export function liveV1GeneralConnectRoute(method,path) {
  return publicConnectPilotRoute(method,path) || method === 'POST' && path === '/stripe/connect/login-link';
}

// This gate exposes only existing owner onboarding operations, never checkout.
export function liveV1GeneralConnectAccess({config,req,user,origin,riskAccepted}) {
  if (!config || !liveV1GeneralConnectRoute(req.method,req.path)) return null;
  if (!user) return {status:401};
  if (!publicConnectPilotAllows(config,user)) return {status:403};
  if (req.method === 'POST') {
    if (req.get('origin') !== origin || !req.is('application/json')) return {status:403};
    if (!riskAccepted(user)) return {status:409,code:'SUPPLIER_ACCOUNT_RISK_REQUIRED'};
  }
  return {status:200};
}
