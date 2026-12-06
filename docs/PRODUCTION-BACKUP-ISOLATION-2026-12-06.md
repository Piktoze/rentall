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
