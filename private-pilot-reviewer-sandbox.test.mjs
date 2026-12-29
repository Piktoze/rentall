import fs from 'node:fs';import assert from 'node:assert/strict';import http from 'node:http';import https from 'node:https';import {syncBuiltinESMExports} from 'node:module';
let networkCalls=0;for(const lib of [http,https]){lib.request=()=>{networkCalls++;throw Error('NETWORK_PROHIBITED');};lib.get=lib.request;}syncBuiltinESMExports();
// Run from the repository root, against a synthetic in-memory SQLite fixture.
if(process.env.RAILWAY_ENVIRONMENT_ID||process.env.NODE_ENV==='production'||process.env.DATABASE_URL)throw Error('SYNTHETIC_ISOLATION_REQUIRED');
process.env.NODE_ENV='test';process.env.DB_PATH=':memory:';process.env.RENTINORBIT_DB_PATH=':memory:';process.env.RENTINORBIT_LISTING_INTAKE_ONLY='false';

const {db,closeDatabase}=await import('./db.js');if(db.name!==':memory:')throw Error('SYNTHETIC_SQLITE_REQUIRED');const {createIsolatedStripeTestClient}=await import('./modules/isolated-stripe-test-client.js');
const data=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const moduleBase=new URL('./modules/',import.meta.url).href;
const hostUrl=data(fs.readFileSync('./modules/listing-intake-storage.js','utf8'));
const helperUrl=data(fs.readFileSync('./modules/private-pilot-platform-proof.js','utf8').replace("from './listing-intake-storage.js'","from '"+hostUrl+"'"));
const fsMock=`import fs from 'node:fs';const root='/tmp/rio-private-pilot-synthetic',file=root+'/commercial.sqlite',marker=root+'/.rentinorbit-commercial.json';export default {...fs,realpathSync(p){return p===':memory:'?file:p===file||p===marker?p:fs.realpathSync(p)},lstatSync(p){return [root,file,marker].includes(p)?{isSymbolicLink:()=>false}:fs.lstatSync(p)},readFileSync(p,...args){return p===marker?JSON.stringify(globalThis.__proofMarker):fs.readFileSync(p,...args)}};`;
const runtimeUrl=data(fs.readFileSync('./modules/commercial-sct-runtime.js','utf8').replace("from './private-pilot-platform-proof.js'","from '"+helperUrl+"'").replace("import fs from 'node:fs';","import fs from '"+data(fsMock)+"';").replaceAll("from './","from '"+moduleBase));

const {createCommercialSandboxRuntime,COMMERCIAL_SANDBOX_PLATFORM}=await import(runtimeUrl);
const key='sk_test_SYNTHETIC_000000000';const stripe=createIsolatedStripeTestClient(key);
stripe.accounts.retrieve=async()=>({id:COMMERCIAL_SANDBOX_PLATFORM,charges_enabled:true});stripe.balance.retrieve=async()=>({livemode:false});
globalThis.__proofMarker={version:1,purpose:'temporary-commercial-sandbox',platformAccount:COMMERCIAL_SANDBOX_PLATFORM,policy:'sct-a-15-85-v1'};
const env={NODE_ENV:'test',STRIPE_MODE:'test',STRIPE_SECRET_KEY:key,RENTINORBIT_COMMERCIAL_SANDBOX:'true',RENTINORBIT_STAGING:'true',HOST:'127.0.0.1',COMMERCIAL_SCT_RUNTIME_ENABLED:'false',CONNECT_ONBOARDING_ONLY_ENABLED:'false',COMMERCIAL_SCT_POLICY_VERSION:'sct-a-15-85-v1',COMMERCIAL_STRIPE_PLATFORM_ACCOUNT_ID:COMMERCIAL_SANDBOX_PLATFORM,COMMERCIAL_SCT_STORAGE_ROOT:'/tmp/rio-private-pilot-synthetic',SCT_STRIPE_FEE_PAYER:'platform',PRIVATE_PILOT_REVIEWER_PLATFORM_PROOF_ENABLED:'true',PRIVATE_PILOT_REVIEWER_PROOF:'invalid'};
const runtime=await createCommercialSandboxRuntime({db,stripe,env});
assert.equal(runtime.mode,'test');assert.equal(runtime.assertPilotListing('any'),undefined);assert.equal(db.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name='private_pilot_platform_admission_v1'").get().n,0);assert.equal(networkCalls,0);
closeDatabase();console.log(JSON.stringify({checks:4,sqliteReal:true,storageAndProviderMocked:true,providerNetworkCalls:networkCalls,realFunds:0,syntheticOnly:true}));
