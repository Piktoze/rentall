import fs from 'fs';
const db=fs.readFileSync('./db.js','utf8'),server=fs.readFileSync('./server.js','utf8'),env=fs.readFileSync('./.env.example','utf8');
function assert(v,m){if(!v)throw new Error(m)}
assert(db.includes('export function claimTransactionalEmails'),'Outbox claim helper missing');
assert(db.includes("WHERE id=? AND status='pending'"),'Atomic pending-to-sending guard missing');
assert(db.includes("status=terminal?'failed':'pending'"),'Retry/dead-letter behavior missing');
assert(server.includes('function requireEmailWorker'),'Worker authentication missing');
assert(server.includes("crypto.timingSafeEqual"),'Worker token comparison must be timing-safe');
assert(server.includes("app.post('/api/internal/email-outbox/claim', requireEmailWorker"),'Protected claim endpoint missing');
assert(server.includes("app.post('/api/internal/email-outbox/:id/sent', requireEmailWorker"),'Protected sent endpoint missing');
assert(server.includes("app.post('/api/internal/email-outbox/:id/failed', requireEmailWorker"),'Protected failure endpoint missing');
assert(env.includes('EMAIL_WORKER_TOKEN='),'Worker token config missing');
console.log('PASS: V55 transactional email worker/retry security checks passed.');

const welcomeStart=server.indexOf("if(key==='commercial_registration_welcome'){");
const welcomeEnd=server.indexOf("if(key==='password_reset')",welcomeStart);
assert(welcomeStart>=0&&welcomeEnd>welcomeStart,'Commercial welcome renderer missing');
const welcome=server.slice(welcomeStart,welcomeEnd);
assert(welcome.includes("payload.role==='supplier'"),'Commercial welcome must distinguish supplier and renter');
assert(welcome.includes('Jūsų nuomotojo paskyra sukurta')&&welcome.includes('Jūsų nuomininko paskyra sukurta'),'Both registration roles must have correct copy');
assert(!welcome.includes('dar neaktyvūs'),'Commercial welcome must not advertise inactive reservations');
assert(welcome.includes('https://rentinorbit.com/')&&welcome.includes('info@rentinorbit.com'),'Commercial welcome links missing');
assert(server.includes("if(commercialRuntime&&!listingIntakeOnly){try{enqueueTransactionalEmail({recipient:user.email,templateKey:'commercial_registration_welcome'"),'Commercial registration must enqueue welcome only in commercial mode');
assert(server.includes("dedupeKey:'commercial-registration-welcome:'+user.userId,payload:{role:safeRole}"),'Commercial welcome must carry role and stable dedupe key');
assert(db.includes("template_key IN ('password_reset','listing_intake_welcome')"),'Intake worker must not deliver commercial welcome');
console.log('PASS: Commercial registration welcome source-level regression checks.');
