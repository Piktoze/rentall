export function testCommissionEvidence({openReadOnly, operatorSandbox, environment, stripeMode,
  runtimeMode, supplierEmail, sandboxRecipient, bookingId}) {
  return (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    if (!operatorSandbox || environment !== 'test' || stripeMode !== 'test' ||
        runtimeMode !== 'test' || !supplierEmail || !sandboxRecipient ||
        req.params.bookingId !== bookingId) return res.status(404).end();
    if (req.appUser?.role !== 'admin' || !operatorSandbox.allowedUser(req.appUser)) {
      return res.status(403).end();
    }
    const reference = req.get('x-test-transfer-reference');
    if (!/^tr_[A-Za-z0-9]{6,80}$/.test(reference || '')) return res.status(400).end();
    let db;
    try {
      db = openReadOnly();
      const row = db.prepare(`
        WITH original AS (
          SELECT number, amount_cents, snapshot FROM commission_documents
          WHERE booking_id = @booking AND kind = 'invoice'
        )
        SELECT
          (SELECT count(*) = 1 FROM original) AS oneOriginal,
          EXISTS(SELECT 1 FROM original WHERE amount_cents = 1500 AND
            number GLOB 'TEST-RIO-[0-9][0-9][0-9][0-9]-[0-9][0-9][0-9][0-9][0-9][0-9]') AS testCommission,
          EXISTS(SELECT 1 FROM original d
            JOIN rental_bookings b ON b.booking_id = @booking
            JOIN rental_listings l ON l.listing_id = b.listing_id
            JOIN app_users u ON u.email = l.owner_email COLLATE NOCASE
            JOIN commercial_sct_bindings p ON p.booking_id = b.booking_id AND p.listing_id = b.listing_id
            JOIN commercial_sct_recipients r ON r.account_id = p.destination AND r.email = u.email COLLATE NOCASE
            WHERE u.email = @supplier COLLATE NOCASE AND u.role = 'supplier'
              AND p.stripe_mode = 'test' AND p.destination = @recipient
              AND CASE WHEN json_valid(d.snapshot) THEN
                json_extract(d.snapshot, '$.bookingId') = @booking AND
                json_extract(d.snapshot, '$.recipientUserId') = u.user_id ELSE 0 END) AS linked,
          EXISTS(SELECT 1 FROM commercial_sct_commands c
            WHERE c.booking_id = @booking AND c.kind = 'transfer' AND c.status = 'done'
              AND c.provider_id = @reference AND CASE WHEN json_valid(c.payload_json) THEN
                json_extract(c.payload_json, '$.destination') = @recipient AND
                json_extract(c.payload_json, '$.amount') = 8500 AND
                json_extract(c.payload_json, '$.transfer_group') = @booking ELSE 0 END) AS transferMatches
      `).get({booking: bookingId, supplier: supplierEmail, recipient: sandboxRecipient, reference});
      return res.json(Object.fromEntries(Object.entries(row).map(([key, value]) => [key, value === 1])));
    } catch {
      return res.status(503).end();
    } finally {
      db?.close();
    }
  };
}
