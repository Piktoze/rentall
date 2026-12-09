import {createHash} from 'node:crypto';

const digest=value=>createHash('sha256').update(value).digest('hex');

// Protected deployment logs only. No account identifiers, credentials, payloads or writes.
export function inspectPasswordRecovery(db,target,eligible,now=Date.now()){
 if(!/^[a-f0-9]{64}$/.test(target??''))return null;
 const table=name=>Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name));
 const user=db.prepare('SELECT user_id,email,role FROM app_users').iterate();
 let account=null;
 for(const row of user){
  if(digest(row.email.trim().toLowerCase())===target){account=row;break;}
 }
 const request=table('password_reset_requests')?db.prepare('SELECT window_ms,requests FROM password_reset_requests WHERE email_hash=?').get(target):null;
 if(!account)return {accountFound:false,throttled:Boolean(request&&request.window_ms>now-3600000&&request.requests>=3),requestRecorded:Boolean(request)};
 const token=table('password_reset_tokens')?db.prepare('SELECT token_hash,expires_ms FROM password_reset_tokens WHERE user_id=?').get(account.user_id):null;
 const outbox=db.prepare(`SELECT o.status,o.attempts,o.created_at,d.outbox_id IS NOT NULL AS claimed,
  r.outbox_id IS NOT NULL AS providerAccepted FROM email_outbox o
  LEFT JOIN email_delivery_attempts d ON d.outbox_id=o.id
  LEFT JOIN email_delivery_receipts r ON r.outbox_id=o.id
  WHERE o.recipient=? COLLATE NOCASE AND o.template_key='password_reset' ORDER BY o.id DESC LIMIT 1`).get(account.email);
 return {accountFound:true,role:account.role,eligible:Boolean(eligible(account)),requestRecorded:Boolean(request),
  throttled:Boolean(request&&request.window_ms>now-3600000&&request.requests>=3),
  activeToken:Boolean(token&&token.expires_ms>now),linkedStripe:table('stripe_connections')&&Boolean(db.prepare('SELECT 1 FROM stripe_connections WHERE user_id=?').get(account.user_id)),
  recentOutbox:outbox?{status:outbox.status,attempts:outbox.attempts,claimed:Boolean(outbox.claimed),providerAccepted:Boolean(outbox.providerAccepted),
   recent:now-Date.parse(outbox.created_at.replace(' ','T')+'Z')<3600000}:null};
}
