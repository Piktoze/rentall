import test from 'node:test';
import assert from 'node:assert/strict';
import {publicCatalogIndexingEligible,publicCatalogHtmlIndexable,catalogCanonicalPathIsSafe} from './modules/public-catalog-indexing.js';

const enabled={NODE_ENV:'production',RENTINORBIT_STAGING:'true',RENTINORBIT_PUBLIC_INDEXING_ENABLED:'true',
 RENTINORBIT_PUBLIC_LISTING_INTAKE:'true',RENTINORBIT_LISTING_INTAKE_ONLY:'true',RENTINORBIT_CATALOG_ONLY:'false',
 PUBLIC_BASE_URL:'https://rentinorbit.com'};
test('indexing can opt in only on the canonical public catalogue; preview and private TEST cannot opt in',()=>{
 assert.equal(publicCatalogIndexingEligible(enabled,'rentinorbit.com'),true);
 for(const host of ['www.rentinorbit.com','rentall-staging.up.railway.app','rentinorbit.com:443','other.example','']){
  assert.equal(publicCatalogIndexingEligible(enabled,host),false,host);
 }
 for(const config of [{RENTINORBIT_PUBLIC_INDEXING_ENABLED:'false'},{RENTINORBIT_PUBLIC_LISTING_INTAKE:'false'},
  {RENTINORBIT_LISTING_INTAKE_ONLY:'false'},{NODE_ENV:'test'},{PUBLIC_BASE_URL:'https://rentall-staging.up.railway.app'},{RENTINORBIT_CATALOG_ONLY:'true'}]){
  assert.equal(publicCatalogIndexingEligible({...enabled,...config},'rentinorbit.com'),false,JSON.stringify(config));
 }
 assert.equal(publicCatalogIndexingEligible(enabled,'rentinorbit.com',{privateTest:true}),false);
});
test('only clean canonical public paths qualify; aliases, API, payment and synthetic fixtures do not',()=>{
 const listing='/listing/80a63b77-e54d-4940-a624-c3712e27e79b/oro-sausintuvas';
 assert.equal(catalogCanonicalPathIsSafe(listing),true);
 assert.equal(publicCatalogHtmlIndexable(enabled,'rentinorbit.com',{requestTarget:listing,canonicalPath:listing}),true);
 for(const path of ['/admin','/api/listings','/password-reset','/checkout','/listing/test-1/x','/listing/ci-x/fixture','/listing/synthetic-thing/demo','/listing/demo-hammer/hammer']){
  assert.equal(catalogCanonicalPathIsSafe(path),false,path);
  assert.equal(publicCatalogHtmlIndexable(enabled,'rentinorbit.com',{requestTarget:path,canonicalPath:path}),false,path);
 }
 for(const path of [listing+'?lang=en',listing+'?accessToken=not_public','/listing/80a63b77-e54d-4940-a624-c3712e27e79b/old'])assert.equal(
  publicCatalogHtmlIndexable(enabled,'rentinorbit.com',{requestTarget:path,canonicalPath:listing}),false,path
 );
});
