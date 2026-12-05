# Gate H — Compliance Reports, Approval Centre & Director Workspace Evidence (Updated with PR #4 Integration)

**Status:** Report catalogue, Rule 14 reference-date & minimum equity/NOF compliance snapshot engine, NDH-3 workpaper mapping, server-derived approval evaluation (`evaluateNidhiApprovalFromServer`), exception centre deduplication, read-only web Operations & Compliance workbench (`/nidhi/operations` in all 6 locales), MySQL integration test coverage, and CI registration implemented on `feat/nidhi-v2-developer2`.

## Implemented & Verified Artifacts

| Requirement | Implementation | Notes |
|---|---|---|
| `11 §1–4` Rule 14 & minimum capital/NOF checks | `computeRule14ReferenceDate()`, `buildNidhiComplianceSnapshot()`, `buildNidhiComplianceSnapshotFromServer()` (`lib/nidhi/reports.ts`) | Computes last working day of 2nd preceding month; enforces minimum paid-up equity (`₹10,00,000`), minimum NOF (`₹20,00,000`), 200 members, 20x NOF cap, and 10% Rule 14 reserve from approved `NidhiPolicyVersion`; never returns fake green. |
| `11 §5` NDH-3 statutory workpaper | `buildNdh3Workpaper()` | Maps snapshot fields to NDH-3 sections; explicitly marks `WORKPAPER_ONLY_REQUIRES_CS_FILING`. |
| `18 §1–3` Server-derived approval guard | `evaluateNidhiApprovalFromServer()`, `evaluateApprovalAction()`, `buildBulkApprovalBatch()`, `buildExceptionCentreQueue()` (`lib/nidhi/approvals.ts`) | Derives `checkerId` and `checkerRole` from authenticated DB `User` and loads `ApprovalRequest` from DB; blocks self-approval, `READ_ONLY` roles, revoked roles, and payload hash drift. |
| `13` Web Operations & Compliance UI | `app/nidhi/operations/page.tsx`, `app/nidhi/page.tsx`, `i18n/{en,ta,hi,te,kn,ml}.ts` | Uses global `nidhi-workspace` / `nidhi-hero` / `card` / `nidhi-table` CSS classes; verified by `npm.cmd run i18n:check`. |
| `11` & `18` Guarded APIs & CI | `POST /api/v1/nidhi/compliance/snapshot`, `POST /api/v1/nidhi/approvals/evaluate`, `tests/nidhiGateH.test.ts`, `tests/e2e-business/nidhiDeveloper2.test.ts` | Registered in `test:nidhi-gates` (`test:ci`) and `.github/workflows/build-apk.yml`. |

## Pending Dependencies & Blockers
1. Signed CA/CS sign-off on NDH-3 field mappings, Rule 14 reserve inputs, and audited NOF reference date.
2. Integration with live Deposit/Loan ledgers once Developer 1 completes Gates B/D.
