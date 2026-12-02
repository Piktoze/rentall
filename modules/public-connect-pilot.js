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
