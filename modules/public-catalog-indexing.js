const canonicalHost='rentinorbit.com';
export const PUBLIC_CATALOG_ORIGIN='https://'+canonicalHost;
export const PUBLIC_CATALOG_FIXED_PATHS=Object.freeze(['/','/help','/terms','/privacy','/cookies','/fees']);

export function publicCatalogIndexingEligible(env,rawHost,{privateTest=false}={}){
  // Independent of Stripe, but only the real canonical host in public-intake mode.
  // Never rely on client-supplied forwarded headers to opt the preview host in.
  return env.RENTINORBIT_PUBLIC_INDEXING_ENABLED==='true'&&
    env.RENTINORBIT_PUBLIC_LISTING_INTAKE==='true'&&
    env.RENTINORBIT_LISTING_INTAKE_ONLY==='true'&&env.RENTINORBIT_CATALOG_ONLY!=='true'&&
    env.NODE_ENV==='production'&&!privateTest&&String(rawHost||'').toLowerCase()===canonicalHost&&
    String(env.PUBLIC_BASE_URL||'').replace(/\/+$/,'')===PUBLIC_CATALOG_ORIGIN;
}
export function catalogCanonicalPathIsSafe(path){
  return PUBLIC_CATALOG_FIXED_PATHS.includes(path)||
    /^\/listing\/(?!ci-|test-|demo-|synthetic-)[A-Za-z0-9][A-Za-z0-9_.-]{0,159}\/[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(path||'');
}
export function publicCatalogHtmlIndexable(env,rawHost,{privateTest=false,requestTarget,canonicalPath}={}){
  return publicCatalogIndexingEligible(env,rawHost,{privateTest})&&
    requestTarget===canonicalPath&&catalogCanonicalPathIsSafe(canonicalPath);
}
