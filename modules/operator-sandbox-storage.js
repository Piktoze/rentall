import fs from 'node:fs';
import {randomBytes} from 'node:crypto';
import path from 'node:path';

export const operatorStore = '/data/operator-az-stripe-test-v1';
export const operatorStorePurpose = 'persistent-operator-commercial-sandbox';

export function operatorStoreAllowed(env, root) {
  return env.NODE_ENV === 'test' && env.STRIPE_MODE === 'test' &&
    env.RENTINORBIT_COMMERCIAL_SANDBOX === 'true' && env.RENTINORBIT_OPERATOR_SANDBOX === 'true' &&
    env.HOST === '127.0.0.1' && root === operatorStore;
}

export function prepareOperatorStore({platform, mount}) {
  if (mount !== '/data' || fs.realpathSync(mount) !== mount) throw Error('OPERATOR_TEST_VOLUME_REQUIRED');
  const expected = {version:1, purpose:operatorStorePurpose, platformAccount:platform, policy:'sct-a-15-85-v1'};
  const markerName = '.rentinorbit-commercial.json';
  if (!fs.existsSync(operatorStore)) {
    const candidate = fs.mkdtempSync(path.join(mount, '.operator-az-init-'));
    try {
      fs.mkdirSync(path.join(candidate, 'uploads'), {mode:0o700});
      fs.writeFileSync(path.join(candidate, markerName), JSON.stringify(expected), {mode:0o600});
      fs.writeFileSync(path.join(candidate, 'session.secret'), randomBytes(32).toString('hex'), {mode:0o600});
      try {fs.renameSync(candidate, operatorStore);}
      catch (error) {if (!['EEXIST','ENOTEMPTY'].includes(error.code)) throw error;}
    } finally {fs.rmSync(candidate, {recursive:true, force:true});}
  }
  for (const name of ['', 'uploads', markerName, 'session.secret', 'commercial.sqlite', 'commercial.sqlite-wal', 'commercial.sqlite-shm', 'commercial.sqlite-journal']) {
    const target = path.join(operatorStore, name);
    const stat = fs.lstatSync(target, {throwIfNoEntry:false});
    if (!stat && name.startsWith('commercial.sqlite')) continue;
    if (!stat || (name === '' || name === 'uploads' ? !stat.isDirectory() : !stat.isFile()) ||
        fs.realpathSync(target) !== target) throw Error('OPERATOR_TEST_VOLUME_LAYOUT_INVALID');
  }
  const actual = JSON.parse(fs.readFileSync(path.join(operatorStore, markerName), 'utf8'));
  if (!Object.entries(expected).every(([key, value]) => actual[key] === value)) throw Error('OPERATOR_TEST_VOLUME_MARKER_INVALID');
  const secret = fs.readFileSync(path.join(operatorStore, 'session.secret'), 'utf8');
  if (!/^[a-f0-9]{64}$/.test(secret)) throw Error('OPERATOR_TEST_SESSION_KEY_INVALID');
  return {root:operatorStore, secret};
}
