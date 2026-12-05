# NidhiCore V3 — remaining operational implementation

Prepared 5 December 2026. Repository `nandha3d/loanapp`. This is a delta implementation pack for the existing V2 files 02–21, not a replacement for the baseline or evidence of completed code. Follow AGENTS.md, ENGINEERING_REFERENCE.md and SESSION_MEMORY.md. Recheck current HEAD, PR status and service signatures before editing.

## Verified starting point

- PRs #4–8 merged sequentially. `nidhi-care` = `e8fb24d59b537cb997f8df8dcb45b6eb676d3dd1`; exact integration run 47505081559 passed.
- Developer 1 PR #9 `feature/nidhi-maturity-mis` = `b08b4cc8`: read-only `listNidhiMaturities` in `lib/nidhi/deposits/maturities.ts`; CI 47507052264 passed. It does not reconstruct historical state, paid interest, withholding, liens or unsettled obligations. No settlement writes.
- Developer 2 PR #10 `feat/nidhi-v2-dev2-review` = `ca2ecaf2`: merges the integrated #4–8 stack with the prior safeguards; integration CI 47505685161 passed. No financial write routes or new migration.
- Developer 2 PR #11 `feature/nidhi-secured-lending` = `13bdc233`: stacked on #10, authoritative scoped member and funded FD evidence, not approved collateral or lending terms. CI 47506744816 passed. The quote still throws `NIDHI_LENDING_TERMS_AND_COLLATERAL_APPROVAL_REQUIRED`.
- All three new PRs are open drafts. Vercel failure on current integration and three heads; project evidence excludes it from integration gate, not from deployment readiness. Repository-wide lint remains failing, some live HTTP tests skipped. Local evidence reports up to 15 migrated ledger tests, seven SQL migrations, zero Prisma drift. No independent execution of these tests by the author of this pack.
- Review evidence says both engineering reviews were conducted by the agent under the author account with owner authorization. Do not describe that as independent human approval. Financial maker/checker is a separate mandatory control.

## Execute in this order

| Step | Owner | Branch / starting point | File |
|---|---|---|---|
| 0 | Both | #9 and #10 independent reviews, then #11 retarget; latest nidhi-care | Shared/01_INTEGRATION_CONTRACTS.md |
| A1 | Dev 1 | feature/nidhi-accrual-corrections | Developer_1/02_ACCRUAL_CORRECTIONS.md |
| A2 | Dev 1 | feature/nidhi-maturity-mis or follow-up from merged #9 | Developer_1/03_SETTLEMENT_CLOSURE_RENEWAL.md |
| A3 | Dev 1 | feature/nidhi-interest-payouts | Developer_1/04_PAYOUTS_WITHHOLDING.md |
| A4 | Dev 1 | feature/nidhi-accounting-banking | Developer_1/05_BANK_EXPORT_RECONCILIATION_TALLY.md |
| A5 | Dev 1 | feature/nidhi-share-lifecycle | Developer_1/06_SHARE_LIFECYCLE.md |
| B1 | Dev 2 | feature/nidhi-secured-lending or follow-up from merged #11 | Developer_2/07_SECURED_LOAN_EXECUTION.md |
| B2 | Dev 2 | feature/nidhi-teller-foundation | Developer_2/08_TELLER_CHEQUE_DAY_END.md (session and cash contracts first) |
| B3 | Dev 2 | feature/nidhi-unified-collections | Developer_2/09_UNIFIED_COLLECTIONS.md |
| B4 | Dev 2 | feature/nidhi-teller-day-end | Developer_2/08_TELLER_CHEQUE_DAY_END.md (complete reconciliation) |
| B5 | Dev 2 | feature/nidhi-compliance-operations | Developer_2/10_COMPLIANCE_APPROVALS.md |
| C | Both | feature/nidhi-operational-sandbox (only if needed for joint acceptance) | Shared/11_WEB_WORKFLOWS_AND_RELEASE.md |

Parallel A1/B1 after base synchronization. Agree the FD lien and settlement-lock contract before either A2 or B1 changes the account lifecycle. A2 can produce quotes and obligations independently of bank transfer execution; A3/A4 provide settlement and confirmation. B2 teller cash contract precedes B3 receipt posting, then B4 completes day close. B5 reporting can prepare source mappings early but cannot claim authoritative results until actual ledgers and signed facts exist. A5 depends on B1 lien/exposure and A2 unsettled obligations for exit/transfer rules; do not invent missing facts. A1 and A2 may be separate PRs, do not duplicate PR #9. Never start a stale branch or reimplement completed modules. Suggested branch names are proposals, not created branches.

## Non-negotiable

All production financial execution remains disabled. Existing sandbox identity/loopback constraints and route allowlist stay intact. Build real persistent synthetic sandbox workflows only through explicitly approved sandbox command surfaces. Do not expand production capabilities, relax guards for Vercel, or expose unrestricted write APIs. Signed client/CA/CS/legal evidence is required for live rules, including eligibility, closure, rate/rounding, tax, cash/field operations and reporting. A synthetic PASS is not live legal approval.

Developer 1 alone owns shared Prisma schema and migration sequencing; Dev 2 proposes model changes, constraints and tests in a contract handoff. Use existing ledger, approval, member/deposit and accounting services. No competing books, duplicate member/deposit tables or generic balance setter. Decimal/paise exact arithmetic, server-only financial calculations, scoped authoritative data, current maker-checker and immutable intent; all financial writes use caller-owned transaction and approved ledger. No external bank/message network inside DB transaction. Reversal is compensating, not delete/edit. Preserve existing protections and tests. Full web-first operations with existing templates, global components, theme tokens, all six locales; defer additional Flutter except preserving existing parity regressions. Mandatory field agent mobile capability before real field rollout, separate from sandbox milestone.

## Repository references

- https://github.com/nandha3d/loanapp/pull/9
- https://github.com/nandha3d/loanapp/pull/10
- https://github.com/nandha3d/loanapp/pull/11
- https://github.com/nandha3d/loanapp/blob/b08b4cc8/docs/NidhiCore_V2/evidence/GATE_D_MATURITY.md
- https://github.com/nandha3d/loanapp/blob/13bdc233/docs/NidhiCore_V2/evidence/GATE_E.md
- https://github.com/nandha3d/loanapp/blob/ca2ecaf2/docs/NidhiCore_V2/evidence/DEV2_REVIEW_20261204.md
- https://github.com/nandha3d/loanapp/blob/e8fb24d5/docs/NidhiCore_V2/evidence/DEVELOPER_2_HANDOFF.md
- Existing V2 02,03,04,06–12,15–18,21 are normative scope references subject to repo rules and signed statutory decisions. This pack makes no new regulatory certification or claim of current tax rates.
