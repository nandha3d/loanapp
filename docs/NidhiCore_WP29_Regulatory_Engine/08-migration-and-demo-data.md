# Safe migration and synthetic data remediation

## Confirmed baseline defect

Repair helper stores annotations in `nidhi_synthetic_fixture_repairs`; governance read model does not consume them. It detects old MCA path, not `example.invalid` directly. Optional `--tenant` creates an unsafe broad scope. Seed helper currently constructs all 13 PASS values for sample decisions. Fix code and data presentation, not just run the existing script.

## Release sequence

1. Confirm owner-approved sandbox deployment, exact tenant ID and database name/host allowlist; verify `NIDHI_CORE`, `hosted_demo`, `sandbox`, production execution disabled. Dedicated ops identity. Inspect existing image digest, deployed SHA, migration status, tenant and ledger checksums. Stop if any environment or synthetic provenance is uncertain. No real data copied into demo.
2. Add schema for immutable source/annotation/evaluation revisions or use compatible existing models. Preserve original policy and approval records including invalid hashes, transaction IDs and journal entries. Audit baseline backups with actual restore, attachment integrity and rollback rehearsal.
3. Fix repair utility before running. Require explicit tenant for dry run and apply; verify tenant is an authorized synthetic demo tenant and every mutable row has explicit synthetic provenance; never rely solely on version string or repeated-letter hash. Apply requires recorded authorization and backup ID. Do not allow unscoped database scan or repair. Separate invalid link detection from placeholder digest detection. Detect reserved example domains, known fake paths, generic portal URLs, source identity errors and corrupt content; transient network failures should be marked unavailable, not automatically rewritten.
4. Create append-only annotation keyed by original record ID + original digest + correction revision. Distinguish verified reference, source pending and fixture-derived digest. Preserve original bytes/metadata, attach actual archived document only when reviewed. Never suggest a computed synthetic digest is the original signed file. Record author, reason, approval and timestamps. Do not rewrite approved or pending immutable records; use superseding versions where appropriate. For earlier mutable rows prefer append-only corrections; no retroactive signature fabrication.
5. Read annotations in authorized `customerGovernance.ts` projection and display original vs reviewed replacement clearly. Propagate provenance fields into policy/decision detail and exports. Resolve historical data with explicit unavailable state when not recoverable. Do not use an annotation to silently change effective legal applicability of an old decision.
6. Replace all-PASS seed with deterministic synthetic facts and real evaluator. Keep old decisions labelled historical fixture (not compliant proof). Seed separate fictional scenarios: valid reviewed training case; insufficient reserve; cap exceeded; unresolved legal interpretation; pending policy; expired policy; denied nonmember loan; missing evidence; lawful reviewed servicing case. Set dates and balances coherently, do not manufacture CA/CS signatures or real declaration. Demo rule bundle review state must distinguish SIMULATION_REVIEWED from professional legal approval; cannot be promoted into live mode.
7. Verify dry-run and apply report counts, no-op second apply, original record digests and ledger totals unchanged, new active version selection correct. Test tenant isolation, unauthorized/production denial, failed repair rollback, incorrect source health, archived viewer. Deployment approval is separate from the old sandbox GO; record exact image and running revision, migration and post-deploy signed-in walkthrough.

## Proposed operator contract (implement first; not executable as-is)

```text
repair-nidhi-synthetic-fixtures --tenant=<verified synthetic tenant> --dry-run
repair-nidhi-synthetic-fixtures --tenant=<verified synthetic tenant> --apply     --approval-ref=<approved change> --backup-ref=<verified backup>
```

Do not execute these against the baseline script: its currently accepted arguments differ and safeguards are incomplete. Agent must implement and test contract, use correct ops container and verify current runbook. No blanket reset, no remote changes without approval. No modifications to existing ZoloFunds services.
