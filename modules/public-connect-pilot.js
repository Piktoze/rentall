const routes = new Set([
  'GET /stripe/connect/status',
  'POST /stripe/connect/create-account',
  'POST /stripe/connect/hosted-onboarding-link'
]);

export function publicConnectPilotConfig(env) {
  if (env.RENTINORBIT_PUBLIC_CONNECT_PILOT !== 'true') return null;
  const email = env.CONNECT_ONBOARDING_ALLOWED_EMAILS?.trim().toLowerCase();
  const userId = env.CONNECT_ONBOARDING_APPROVED_USER_ID;
  if (env.RENTINORBIT_PUBLIC_LISTING_INTAKE !== 'true' ||
      env.RENTINORBIT_LISTING_INTAKE_ONLY !== 'true' ||
      env.CONNECT_ONBOARDING_ONLY_ENABLED !== 'false' ||
      env.COMMERCIAL_SCT_RUNTIME_ENABLED !== 'false' ||
      env.RENTINORBIT_DEMO_PAYMENTS !== 'false' ||
      env.COMMISSION_ISSUANCE_ENABLED !== 'false' ||
      !/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(email || '') ||
      !/^USR-\d+-[a-f0-9]{8}$/.test(userId || '') ||
      !/^rk_live_[A-Za-z0-9_-]{8,}$/.test(env.CONNECT_ONBOARDING_SECRET_KEY || '')) {
    throw Error('PUBLIC_CONNECT_PILOT_CONFIGURATION_INVALID');
  }
  return {email, userId};
}

export function publicConnectPilotAllows(config, user) {
  return !!config && user?.role === 'supplier' && user.userId === config.userId &&
    user.email?.toLowerCase() === config.email;
}

export function publicConnectPilotRoute(method, path) {
  return routes.has(method + ' ' + path);
}
