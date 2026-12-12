# QA, acceptance and hosted release gates

Run the actual repository test commands discovered from package.json/CI. Include TypeScript clean production build, Prisma migration/schema drift, six-language parity, calculations, Nidhi gates, core migrated ledger, WP15–WP23 suites, WP28 migrated workflow tests (add if absent), Chromium rendered E2E, authorization and security, Docker app/ops images and legacy regression. Do not skip failures or claim six static WP28 assertions prove all 86 stories. Validate exact tested revision and CI artifacts.

## Required test matrix

- Roles: maker, independent checker, teller, accountant, admin without financial authority, scoped viewer, revoked user, member; same branch, another branch, another tenant, read-only and authorized interactive sandbox.
- States: draft, missing proof, quarantined, stale quote, blocked rule, returned, rejected, approval, expired/revoked authorization, ready execution, pending settlement, actual commit, retry/reversal, completed. Verify no post on quote or approval alone.
- Viewports: 320/390/1024/1440/1920; all six locales; keyboard/screen reader focus, no overlapping labels, drawer one scroll owner, no clipped actions, meaningful empty/loading/errors. Test long screenshots separately from DOM repetition.
- Financial: compare exact decimal quote, event count, journal debit=credit, account/subledger, cash and bank, period locks, reserve/cap, collateral, idempotency, concurrent settlement and reversal. Preserve original balances and prior evidence.

## Mandatory filmed/screenshot browser journeys

B28-01 candidate → KYC → admission → share allocation; B28-02 FD quote/application → independent opening approval → actual synthetic funding → certificate; B28-03 secured loan collateral → quote → sanction → authorized disbursement → repayment → closure/release; B28-04 cash opening → collection → transfer → day close; B28-05 RD instalment and settlement; B28-06 returned/rejected/expired request with corrected revision; B28-07 statutory policy proposal using real synthetic document bytes, checker review, linked decision inspection; B28-08 viewer/read-only and cross-branch denials; B28-09 accounting/report reconciliation; B28-10 remaining module/optional approved workflows. For each journey attach exact test cases mapped to original 86 IDs and corrective register; use actual UI and DB assertions, not API-only calls. Screen evidence must exclude secrets.

## Release gates

G1 Local engineering: no P0 defects, all agreed new and affected baseline tests pass on pinned revision; scope/external gates explicitly pending. G2 Hosted preview: approved deployment, isolated DB, HTTPS, named expiring accounts, read-only mutation denial, synthetic watermark and safe links, existing services unaffected, backup/restore and rollback. G3 Interactive sandbox: separately approved, all financial journeys and negative tests on hosted synthetic tenant, no live egress, exact app image SHA/migration, ledger fingerprints, safe account reset/expiry. G4 Production: NO-GO until actual CA/CS/provider/security/recovery approvals and separate authorization. Do not treat deployed page or login HTTP 200 as end-to-end acceptance. Rollback only application/config as safe; reconcile pending financial tasks and preserve history.

## Sign-off deliverables

`WP28_CORRECTIVE_COMPLETION.md`, `WP28_CORRECTIVE_DEFECT_REGISTER.md`, `WP28_BROWSER_JOURNEYS.md`, updated 86-row WP28 register + 24 new regression rows, updated original requirement matrix, tested commit and CI evidence, screenshots and updated user manual, `FINAL_GO_NO_GO.md` separated by local/preview/interactive/production, deployment runbook with exact image and migration status. External approvals not fabricated.
