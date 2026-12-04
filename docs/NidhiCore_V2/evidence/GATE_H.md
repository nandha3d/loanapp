# Gate H — Compliance Reports, Statutory Workpapers, Approval Centre & Director Workspace Evidence

**Status:** Report catalogue, compliance snapshot engine (no fake-green status), NDH-3 workpaper mapping, central maker-checker approval guard, exception centre deduplication, director read-only workspace summary, guarded APIs, and unit tests implemented on `nidhi-care` on 4 December 2026.

## Implemented Artifacts

| Spec Requirement | Implementation | Notes |
|---|---|---|
| `11 §1–4` Report catalogue & separated receivables | `NIDHI_REPORT_CATALOGUE`, `buildNidhiManagementSummary()` (`lib/nidhi/reports.ts`) | Defines report basis/scope/masked fields; enforces branch vs company scope; keeps `loanOverdueAmount` separate from `rdPlannedContributionsDue`. |
| `11 §3` Compliance snapshot (NOF / Rule 11 / Rule 14) | `buildNidhiComplianceSnapshot()` | Computes 20x NOF deposit cap & 10% Rule 14 reserve in BigInt paise; marks `REVIEW_REQUIRED` whenever CA inputs are missing or reserve snapshot is stale. |
| `11 §5` NDH-3 statutory workpaper | `buildNdh3Workpaper()` | Maps snapshot fields to NDH-3 sections; explicitly marks `WORKPAPER_ONLY_REQUIRES_CS_FILING`. |
| `18 §1` Central approval & maker-checker guard | `evaluateApprovalAction()`, `buildBulkApprovalBatch()` (`lib/nidhi/approvals.ts`) | Blocks self-approval, `READ_ONLY` roles, revoked roles, post-edit payload hash drift, and repeated transitions; computes immutable bulk batch hashes. |
| `18 §2–3` Exception centre & director workspace | `buildExceptionCentreQueue()`, `buildDirectorWorkspaceSummary()` | Deduplicates exceptions by `sourceEventId`, tracks `audited` vs `unaudited` values separately, and flags missing audited inputs as `STALE_OR_INCOMPLETE`. |
| `11` & `18` Guarded APIs | `POST /api/v1/nidhi/compliance/snapshot`, `POST /api/v1/nidhi/approvals/evaluate` | Allowlisted in `lib/nidhi/edition.ts` and tenant/branch scoped. |

## Test & Verification Evidence (4 December 2026)

- `npx.cmd tsx tests/nidhiGateH.test.ts` — **3/3 passed**.

## Outstanding Gate H Blockers
1. Signed CA/CS sign-off on NDH-3 field mappings, Rule 14 reserve inputs, and audited NOF reference date.
2. Integration with live Deposit/Loan ledgers once Developer 1 completes Gates B/D.
