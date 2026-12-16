export function testCommissionEvidence({db, operatorSandbox, environment, stripeMode, runtimeMode}) {
  return (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    if (!operatorSandbox || environment !== 'test' || stripeMode !== 'test' || runtimeMode !== 'test') {
      return res.status(404).end();
    }
    if (req.appUser?.role !== 'admin' || !operatorSandbox.allowedUser(req.appUser)) {
      return res.status(403).end();
    }

    const document = db.prepare(`
      SELECT booking_id AS bookingId, number, amount_cents AS amountCents
      FROM commission_documents
      WHERE booking_id = ? AND kind = 'invoice'
        AND number GLOB 'TEST-RIO-[0-9][0-9][0-9][0-9]-[0-9][0-9][0-9][0-9][0-9][0-9]'
    `).get(req.params.bookingId);
    if (!document) return res.status(404).end();
    return res.json(document);
  };
}
