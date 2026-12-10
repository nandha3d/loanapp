# WP17 Evidence — Shares & Exceptional Claims (`SHR`, `MEM` Exit, `FD` Claims)

**Branch:** `integration/nidhi-v4-customer-product`  
**Work Package:** WP17 (`US-MEM-007`, `US-SHR-001`..`US-SHR-005`, `US-FD-007`; `7` stories, `14` acceptance criteria)  

## Implemented Deliverables

1. **Pure Share Capital, Certificate Splitting & Deceased Claim Interest Rules (`lib/nidhi/membership/shareClaimsRules.ts`)**:
   - Added `authorizedCapitalCeilingSchema` & `evaluateAuthorizedCapitalCeiling` returning `{ allowed, remainingShares, code: 'NIDHI_AUTHORIZED_CAPITAL_EXCEEDED' }`.
   - Added `deceasedClaimSpecialRuleSchema` (`CONTRACTED_NO_PENALTY` | `ELAPSED_NO_PENALTY`) & `computeDeceasedClaimInterestRate` computing deceased deposit claim interest without premature penalty.
   - Added `planCertificateSplit` performing deterministic FIFO consumption of `ACTIVE` certificates ordered by `distinctiveFrom`, updating full certificates (`TRANSFERRED` / `TRANSMITTED` / `REDEEMED`) or splitting partial certificates (`SUPERSEDED` + transferee slice + `supersedesId` remainder) while preserving exact distinctive number ranges.

2. **Authorised Capital Ceiling & Share Subscription Cancel/Refund (`lib/nidhi/membership/shares.ts`)**:
   - Added Maker-Checker `proposeAuthorizedCapitalCeiling` / `approveAuthorizedCapitalCeiling` (`AccountingApproval` with self-approval blocked via `NIDHI_POLICY_AUTHORITY_DENIED`).
   - Enforced `getEffectiveAuthorizedSharesInTx` in both `requestNidhiShares` and `allotNidhiShares` (`NIDHI_AUTHORIZED_CAPITAL_EXCEEDED`).
   - Added `cancelOrRefundNidhiShareApplication` blocking allotted applications (`NIDHI_SHARE_APPLICATION_ALREADY_ALLOTTED`), reversing funded share subscriptions via `reverseNidhiSandboxEventInTx` (`nidhi_share_application_refunded`), cancelling unfunded applications (`nidhi_share_application_cancelled`), and blocking subsequent subscription/allotment (`NIDHI_SHARE_APPLICATION_CANCELLED`).

3. **Certificate Reconciliation, Transmission/Redemption & Deceased Exit (`lib/nidhi/membership/shareLifecycle.ts`)**:
   - Wired `applyCertificateSplitInTx` into `executeNidhiShareTransfer` so `NidhiShareCertificate` records reconcile automatically across transfers.
   - Added `executeNidhiShareTransmissionOrRedemption` supporting legal-approval-gated `TRANSMISSION` (marking certificates `TRANSMITTED` and issuing transferee certificates without deleting history) and full-holding `REDEMPTION` (enforcing zero obligations, marking certificates `REDEEMED`, and reversing allotment + subscription GL events cleanly to zero shares).
   - Extended `executeNidhiMemberExit` for verified `DECEASED_TRANSMISSION` exits requiring `claimantVerified: true`, `claimantName`, and `legalApprovalRef` (`NIDHI_MEMBER_EXIT_CLAIM_REVIEW_REQUIRED` otherwise) while keeping `VOLUNTARY_EXIT` unchanged.

4. **Deceased FD/RD Nominee Claim Settlement (`lib/nidhi/deposits/settlement.ts`)**:
   - Extended `quoteSettlementInputSchema`, `computeSettlementQuote`, `quoteNidhiSettlement`, and `executeNidhiSettlementInTx` with optional verified `DECEASED_CLAIM` inputs (`claimantName`, `claimantRelation`, `legalApprovalRef`, `specialInterestRule`) while preserving `REVIEW_REQUIRED` / `VERIFIED_CLAIMANT_REQUIRED` whenever unverified.

5. **API Routes, V4.2 UI & 6-Locale i18n (`app/api/nidhi/customer/{shares,members,deposits}/route.ts`, `lib/nidhi/customerMembers.ts`, `lib/nidhi/demoGuards.ts`, `app/nidhi/app/shares/{CustomerSharesClient,CustomerSharesGovernancePanel}.tsx`, `app/nidhi/app/deposits/CustomerDepositsClient.tsx`, `i18n/{en,ta,hi,te,kn,ml}.ts`)**:
   - Added `proposeAuthorizedCapital`, `approveAuthorizedCapital`, `cancelOrRefundShareApplication`, `executeShareTransmissionOrRedemption`, and read-safe `quoteDividend` (`NIDHI_SAFE_READ_POST_ACTIONS`).
   - Wired `CustomerSharesGovernancePanel.tsx` into `/nidhi/app/shares`, added `DECEASED_CLAIM` inputs into `/nidhi/app/deposits`, and added 14 keys across all 6 locales (`3,606` web baseline keys).

## Verification Evidence (Observed After Final Code/Test Edit)

- `npx.cmd prisma validate`: **PASS** (exit 0)
- `npm.cmd run typecheck` (`tsc --noEmit`): **PASS** (0 errors)
- `npm.cmd run i18n:check`: **PASS** (`3,606` web baseline keys complete across `ta`, `hi`, `te`, `kn`, `ml`; `1,703` mobile blocks complete)
- `npm.cmd run test:calc`: **PASS** (`185/185` passed, `0` failed)
- `npm.cmd run test:ci`: **PASS** (`6/6` `nidhi-journal`, `32/32` `nidhi-gates` including `3` new suites in `tests/nidhiWp17SharesClaims.test.ts`, and all CI checks green)
- `npm.cmd run test:ci:nidhi-wp17` (`tests/e2e-business/nidhiWp17SharesClaims.test.ts` on freshly migrated MariaDB `127.0.0.1:3307/nidhi_sandbox_wp17_shr`, 21 SQL migrations, `NIDHI_SKIP_PRISMA_GENERATE=1`): **PASS** (`5/5` — authorized capital ceiling, unfunded cancel & funded refund, cert split + dividend payout batch, transmission/redemption + deceased exit, verified deceased FD claim payout & closure)
- `npm.cmd run test:ci:nidhi-wp16` (`tests/e2e-business/nidhiWp16OrgSecMem.test.ts` on `nidhi_sandbox_wp17_wp16`): **PASS** (`4/4`)
- `npm.cmd run test:ci:nidhi-wp15` (`tests/e2e-business/nidhiWp15Ledger.test.ts` on `nidhi_sandbox_wp17_wp15`): **PASS** (`4/4`)
- `npm.cmd run test:ci:nidhi` (`tests/e2e-business/nidhiLedger.test.ts` on `nidhi_sandbox_wp17_ledger`): **PASS** (`20/20`)
- `npm.cmd run test:ci:nidhi-dev2` (`tests/e2e-business/nidhiDeveloper2.test.ts` on `nidhi_sandbox_wp17_dev2`): **PASS** (`1/1`)
- `npm.cmd run test:ci:nidhi-browser` (`tests/e2e-business/nidhiBrowserApi.test.ts` on `nidhi_sandbox_wp17_browser`): **PASS** (`1/1`)

## WP25 status

The migrated WP17 suite passed five tests covering share refunds, transmission, redemption and a deceased fixed deposit claim. The extra rendered share, nominee and deceased-claim journeys remain open. [Current defect register](WP25_FINAL_DEFECT_REGISTER.md) · [Acceptance matrix](REQUIREMENT_COMPLETION_MATRIX.md).
