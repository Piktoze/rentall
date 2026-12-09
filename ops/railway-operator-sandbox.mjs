import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {mkdirSync, mkdtempSync, writeFileSync} from 'node:fs';
import {createServer, request} from 'node:http';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {COMMERCIAL_SANDBOX_PLATFORM, COMMERCIAL_SANDBOX_RECIPIENT} from '../modules/commercial-sct-runtime.js';
import {createIsolatedStripeTestClient} from '../modules/isolated-stripe-test-client.js';
import {createCommissionCompletion, commissionSeriesYear} from '../modules/commission-completion.js';

const staging = 'ca5aa000-83a9-40b9-b9b6-74b3602f3dde';
const origin = new URL('https://rentall-staging.up.railway.app');
const internal = 32897;
const roles = [['SUPPLIER', 'supplier'], ['CUSTOMER', 'customer'], ['MODERATOR', 'admin']];

async function seed() {
  const {db, createAppUser, saveStripeConnection} = await import('../db.js');
  const accounts = Object.fromEntries(roles.map(([name, role]) => {
    const email = process.env['OPERATOR_SANDBOX_' + name + '_EMAIL'];
    const passwordName = 'OPERATOR_SANDBOX_' + name + '_PASSWORD';
    const user = createAppUser({email, password: process.env[passwordName], role});
    delete process.env[passwordName];
    return [role, user];
  }));
  const supplier = accounts.supplier;
  saveStripeConnection({userId:supplier.userId, userEmail:supplier.email, stripeAccountId:COMMERCIAL_SANDBOX_RECIPIENT,
    connectApi:'v2_recipient_sct_test', transferCapabilityStatus:'active', requirements:[]});
  createCommissionCompletion({db,env:process.env}).approveSeries(commissionSeriesYear(new Date()), {unused:true});
  await import('../server.js');
}

function forward(req, res) {
  if (req.headers.host !== origin.host || !req.url?.startsWith('/') || req.url.startsWith('//')) {
    res.writeHead(421).end();
    return;
  }
  const headers = {...req.headers};
  for (const name of Object.keys(headers)) {
    if (name === 'forwarded' || name.startsWith('x-forwarded-')) delete headers[name];
  }
  const upstream = request({hostname:'127.0.0.1', port:internal, path:req.url, method:req.method, headers}, response => {
    res.writeHead(response.statusCode, response.headers);
    response.pipe(res);
  });
  upstream.on('error', () => {
    if (res.headersSent) res.destroy();
    else res.writeHead(503).end();
  });
  res.on('close', () => upstream.destroy());
  req.pipe(upstream);
}

async function start() {
  if (process.env.RAILWAY_ENVIRONMENT_ID !== staging || process.env.STRIPE_MODE !== 'test' ||
      process.env.RENTINORBIT_OPERATOR_SANDBOX !== 'true' ||
      !/^pk_test_/.test(process.env.STRIPE_PUBLISHABLE_KEY || '') ||
      !/^whsec_/.test(process.env.OPERATOR_SANDBOX_TEST_WEBHOOK_SECRET || '')) throw Error('OPERATOR_STAGING_CONFIGURATION_REQUIRED');
  const stripe = createIsolatedStripeTestClient(process.env.STRIPE_SECRET_KEY);
  if ((await stripe.accounts.retrieve()).id !== COMMERCIAL_SANDBOX_PLATFORM ||
      (await stripe.balance.retrieve()).livemode !== false ||
      (await stripe.v2.core.accounts.retrieve(COMMERCIAL_SANDBOX_RECIPIENT)).livemode !== false) {
    throw Error('OPERATOR_STRIPE_TEST_ACCOUNT_REQUIRED');
  }

  const root = mkdtempSync(join(tmpdir(), 'rio-operator-sandbox-'));
  const uploads = join(root, 'uploads');
  mkdirSync(uploads, {mode:0o700});
  writeFileSync(join(root, '.rentinorbit-commercial.json'), JSON.stringify({
    version:1, purpose:'temporary-commercial-sandbox', platformAccount:COMMERCIAL_SANDBOX_PLATFORM, policy:'sct-a-15-85-v1'
  }), {mode:0o600});

  const env = {
    PATH:process.env.PATH, NODE_ENV:'test', HOST:'127.0.0.1', PORT:String(internal),
    APP_URL:origin.origin, PUBLIC_BASE_URL:origin.origin, SESSION_SECRET:randomBytes(32).toString('hex'),
    DB_PATH:join(root,'commercial.sqlite'), UPLOADS_DIR:uploads, COMMERCIAL_SCT_STORAGE_ROOT:root,
    RENTINORBIT_STAGING:'true', RENTINORBIT_COMMERCIAL_SANDBOX:'true', RENTINORBIT_OPERATOR_SANDBOX:'true',
    COMMERCIAL_SCT_DEPOSIT_TEST:'true', COMMERCIAL_SCT_POLICY_VERSION:'sct-a-15-85-v1',
    COMMERCIAL_STRIPE_PLATFORM_ACCOUNT_ID:COMMERCIAL_SANDBOX_PLATFORM, RENTINORBIT_DEMO_PAYMENTS:'false',
    COMMISSION_ISSUANCE_ENABLED:'true', SCT_STRIPE_FEE_PAYER:'platform', PLATFORM_FEE_PERCENT:'15',
    STRIPE_MODE:'test', STRIPE_SECRET_KEY:process.env.STRIPE_SECRET_KEY,
    STRIPE_PUBLISHABLE_KEY:process.env.STRIPE_PUBLISHABLE_KEY, STRIPE_WEBHOOK_SECRET:process.env.OPERATOR_SANDBOX_TEST_WEBHOOK_SECRET,
    EMAIL_WORKER_ENABLED:'false', EMAIL_PROVIDER:'disabled', DB_BACKUP_ENABLED:'false',
    BACKUP_SCHEDULER_ENABLED:'false', ENCRYPTED_BACKUP_SCHEDULER_ENABLED:'false'
  };
  const emails = new Set();
  for (const [name] of roles) {
    const prefix = 'OPERATOR_SANDBOX_' + name;
    const email = String(process.env[prefix + '_EMAIL'] || '').trim().toLowerCase();
    const password = process.env[prefix + '_PASSWORD'];
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || emails.has(email) ||
        typeof password !== 'string' || password.length < 20) throw Error('OPERATOR_TEST_ACCOUNTS_REQUIRED');
    emails.add(email);
    env[prefix + '_EMAIL'] = email;
    env[prefix + '_PASSWORD'] = password;
  }

  const state = spawn(process.execPath, [fileURLToPath(import.meta.url), 'seed'], {env, stdio:'inherit'});
  state.on('exit', code => process.exit(code || 1));
  process.once('SIGTERM', () => state.kill('SIGTERM'));
  process.once('SIGINT', () => state.kill('SIGINT'));

  async function internalRequest(path, data, cookie) {
    return fetch('http://127.0.0.1:' + internal + path, {
      method:data ? 'POST' : 'GET',
      headers:{host:origin.host, origin:origin.origin, 'content-type':'application/json', ...(cookie ? {cookie} : {})},
      body:data ? JSON.stringify(data) : undefined, signal:AbortSignal.timeout(5000)
    });
  }
  try {
    let ready = false;
    for (let attempt = 0; attempt < 40 && !ready; attempt++) {
      ready = await internalRequest('/healthz').then(response => response.ok).catch(() => false);
      if (!ready) await delay(500);
    }
    if (!ready) throw Error('OPERATOR_TEST_HEALTH_UNAVAILABLE');
    let cookie;
    for (const [name, role] of roles) {
      const prefix = 'OPERATOR_SANDBOX_' + name;
      const login = await internalRequest('/api/auth/login', {
        email:env[prefix + '_EMAIL'], password:env[prefix + '_PASSWORD']
      });
      const {user} = await login.json();
      const sessionCookie = login.headers.get('set-cookie')?.split(';')[0];
      if (!login.ok || !sessionCookie || user?.role !== role) throw Error('OPERATOR_TEST_ROLE_UNAVAILABLE');
      if (role === 'admin') cookie = sessionCookie;
    }
    const anonymous = await internalRequest('/api/listings');
    if (anonymous.status !== 401) throw Error('OPERATOR_TEST_GUEST_ISOLATION_REQUIRED');
    const bind = await internalRequest('/api/admin/sct-commercial/recipients', {
      email:env.OPERATOR_SANDBOX_SUPPLIER_EMAIL, accountId:COMMERCIAL_SANDBOX_RECIPIENT, entityType:'individual'
    }, cookie);
    if (!bind.ok) throw Error('OPERATOR_TEST_RECIPIENT_UNAVAILABLE');
    createServer(forward).listen(Number(process.env.PORT), '0.0.0.0');
  } catch (error) {
    state.kill();
    throw error;
  }
}

try {
  if (process.argv[2] === 'seed') await seed();
  else await start();
} catch (error) {
  console.error(/^OPERATOR_[A-Z_]+$/.test(error.message) ? error.message : 'OPERATOR_TEST_START_FAILED');
  process.exitCode = 1;
}
