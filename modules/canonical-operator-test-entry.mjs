// A navigation-only boundary: never proxy a TEST request on the production origin.
export const ENTRY_PATH = '/__operator-test';
export const TEST_ORIGIN = 'https://rentall-staging.up.railway.app';

export function canonicalOperatorTestEntry(env = process.env) {
  const enabled = env.RENTINORBIT_CANONICAL_TEST_ENTRY === 'true' &&
    env.NODE_ENV === 'production' && env.RENTINORBIT_STAGING !== 'true' &&
    env.APP_URL === 'https://rentinorbit.com' && env.PUBLIC_BASE_URL === env.APP_URL &&
    env.RENTINORBIT_LISTING_INTAKE_ONLY === 'true' &&
    env.RENTINORBIT_PUBLIC_LISTING_INTAKE === 'true' &&
    env.COMMERCIAL_SCT_RUNTIME_ENABLED === 'false' &&
    env.COMMISSION_ISSUANCE_ENABLED === 'false' &&
    env.CONNECT_ONBOARDING_ONLY_ENABLED === 'false';
  return (req, res, next) => {
    if (req.path !== ENTRY_PATH) return next();
    res.set({
      'Cache-Control':'private, no-store', 'Referrer-Policy':'no-referrer',
      'X-Robots-Tag':'noindex, nofollow, noarchive', 'X-Content-Type-Options':'nosniff',
      'X-Frame-Options':'DENY', 'Content-Security-Policy':"default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
      'Strict-Transport-Security':'max-age=31536000; includeSubDomains'
    });
    if (!enabled || req.get('host') !== 'rentinorbit.com' || req.originalUrl !== ENTRY_PATH) return res.sendStatus(404);
    if (!['GET','HEAD'].includes(req.method)) return res.set('Allow','GET, HEAD').sendStatus(405);
    return res.type('html').send(`<!doctype html><html lang="lt"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>RentInOrbit – izoliuotas TEST</title><main><h1>RentInOrbit · TEST</h1><p>Toliau atversite atskirą bandomąją aplinką. Joje naudokite tik TEST paskyras ir Stripe TEST korteles. Tikri užsakymai ir mokėjimai čia neatliekami.</p><p><a href="${TEST_ORIGIN}/" rel="noreferrer noopener">Atidaryti izoliuotą TEST aplinką</a></p><p>TEST adresas: ${TEST_ORIGIN}</p><p><a href="/" rel="noreferrer">Grįžti į viešą svetainę</a></p></main></html>`);
  };
}
