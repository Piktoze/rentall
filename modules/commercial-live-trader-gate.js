// Do not treat Stripe recipient readiness as marketplace trader verification.
export const LIVE_TRADER_REQUIRED='COMMERCIAL_VERIFIED_TRADER_REQUIRED';
export function assertLiveCommercialTrader(db,email){
 const approved=db.prepare(`SELECT 1 FROM app_users u JOIN marketplace_trader_profiles p ON p.user_id=u.user_id
 WHERE u.email=? COLLATE NOCASE AND u.role IN ('supplier','admin')
 AND u.marketplace_trader_status='trader' AND u.marketplace_trader_declared_at IS NOT NULL
 AND p.eu_compliance_certified=1 AND u.marketplace_trader_verified_at=p.verified_at
 AND p.verified_at>=u.marketplace_trader_declared_at AND p.verified_at>=p.submitted_at
 AND EXISTS (SELECT 1 FROM marketplace_trader_review_audit a
  WHERE a.rowid=(SELECT x.rowid FROM marketplace_trader_review_audit x WHERE x.user_id=u.user_id
                ORDER BY x.reviewed_at DESC,x.rowid DESC LIMIT 1)
   AND a.decision='approved' AND a.source_submitted_at=p.submitted_at AND a.reviewed_at=p.verified_at)`).get(String(email||'').trim());
 if(!approved)throw Object.assign(new Error('Šiam skelbimui mokėjimai dar neįjungti.'),{code:LIVE_TRADER_REQUIRED});
}
