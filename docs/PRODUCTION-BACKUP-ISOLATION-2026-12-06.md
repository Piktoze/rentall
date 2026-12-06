# Production backup schedule preflight (not deployed)

Baseline: production closed preview commit eb4b55bdbcaaed294b65300b54815108c74a4b3f. Production Railway has one replica in iad and a mounted /data; staging remains read-only. The first production archive and its isolated restore are already PASS (launch register c68b97505de5ee3cf8435b29a5e336c186a2c7d4). This change does not recreate or move that archive.

## Activation checklist

- Keep payments, Connect, public domains and staging config unchanged. Apply only to the closed production service, from a reviewed deployment; never start a second writer.
- Use the existing authorized private bucket and verify List/Put/Get on the new `commercial-v1/bundles-v1/production/keys/<public-key-fingerprint>/` scope. The first archive and all staging objects remain outside this scope. Do not copy a private key, enable a new paid service, or include variable values in commit/logs.
- Keep the legacy scheduler off. Confirm the production commercial DB path and one writer. Enable the coordinated scheduler and key-generation isolation with the already verified **public** key. Explicitly keep `ENCRYPTED_BACKUP_RETENTION_ENABLED=false`, and leave run-on-start off for proof of the scheduled invocation. Keep optional R2 off unless separately provisioned and approved.
- After rollout, verify scheduler logs show the exact production-only prefix, retention disabled, six-hour interval, and single-replica health. Wait for the first scheduled upload and read-back hash check (`ok:true`, `deleted:0`, `r2Deleted:0`). Verify inventory without disclosing credentials or underlying data. Do not mark the schedule proven until the real tick succeeds. For rollback, disable only this scheduler and leave the bucket contents untouched.
- Any later retention activation is a separate change. The existing caps are 28 objects or 7 days; do not activate that cleanup until the separate prefix and recovery evidence are confirmed.

## Still open, unrelated to backup scheduler

- The frozen staging catalog rejects Stripe's POST before the existing nonfinancial webhook observer can run. Don't replay LIVE events to it or reopen staging writes. First compare each exact LIVE Workbench destination signing secret with the corresponding production candidate in memory, recording only match/no-match. A match is separate from signed LIVE delivery; never create a financial event to obtain evidence.
- Preserve the 15/85 model and leave deposits, commission numbering/issuance and legal launch declarations unchanged until the evidence for each exists. The 30% individual-activity deduction is an expense accounting method, not proof of how RentInOrbit must document its commission ([VMI duties](https://www.vmi.lt/evmi/kokios-yra-pareigos-vykdant-individuali%C4%85-veikl%C4%85-)). Independently confirm the operator disclosures, privacy retention, trader checks or documented applicability/exemption under DSA Article 29, and complaint/ADR information ([EU regulation](https://eur-lex.europa.eu/eli/reg/2022/2065)).

## Operator-side scheduled restore evidence

After the first real scheduled archive has a verified upload/read-back, run the verifier **only on the authorized Mac** with private bucket read access and the existing private key. Use Node.js 22.13+ (tested with Node.js 24 here); the verifier is not a Railway runtime component. Supply the exact object key, byte count and SHA-256 from the successful scheduler record. The tool fetches the object into a fresh private temporary directory, validates the encrypted bytes, verifies the full archive manifest, checks SQLite read-only and removes all temporary data. Only the exact-archive evidence JSON is emitted, never the key or restored contents. The previously restored bootstrap archive is not in this scheduled prefix and is not retested.

```sh
node ops/verify-encrypted-backup-restore.mjs --key "$PROOF_OBJECT_KEY" --bytes "$PROOF_BYTES" --sha256 "$PROOF_SHA256" --private-key "$LOCAL_PRIVATE_KEY"
```

This is not a change to the launch gate or a production rollout. Do not copy this record into legacy evidence paths or assert gate PASS without an explicit production consumer and a real archive. Four additional tests use a synthetic SQLite database and archive; no production backups were downloaded or restored for these tests.

## Fail-closed application gate candidate (not deployed)

The production service can opt in to encrypted evidence with `DB_BACKUP_ENCRYPTED_EVIDENCE_REQUIRED=true`. Legacy readiness remains unchanged when the switch is absent. The exact Railway target, mounted commercial DB, enabled coordinator and isolated encryption key generation are mandatory for the encrypted path. The scheduler records upload/read-back only, in a private evidence directory outside uploads; it never creates restore evidence. Place the independently generated operator-side JSON in that directory only after a real restore, via an authorized operational handoff. No encryption private key moves off the Mac.

The existing strict semantics are preserved: a fresh read-back and the independent SQLite/manifest restore must identify **the same latest archive** (object, filename, storage, bytes, SHA-256, file count), meet the minimum schema version and have valid timestamps. When the next successful upload changes the latest archive, readiness waits for its own restore; `/healthz` stays a separate basic health signal. This branch is not a decision to loosen the proof standard or to add a hosted private key. Before enabling the switch, agree how to perform repeated independent restores within the operating cadence, or explicitly review a different freshness policy. Never use a manually invented receipt, a locally generated signature, or a stale archive to make the gate green.

Validation here: four synthetic gate cases, plus syntax checks of the scheduler and server. No production config, application or payment changes.
