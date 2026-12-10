# WP19 Evidence — Secured Lending & Collateral Custody (`LON` & `COL`)

## Summary
- **Modules Covered:** `LON` (`US-LON-001..007`, 7 stories / 14 ACs) and `COL` (`US-COL-001..007`, 7 stories / 14 ACs)
- **Implementation:**
  - `lib/nidhi/lendingLifecycleRules.ts`: Pure Zod schemas (`goldAppraisalSchema`, `propertyCollateralSchema`, `collateralDisposalSchema`, `nidhiUpperRef`) and precision-34 `MoneyDecimal` helpers (`computeGoldAppraisedValue`, `computeForeclosureQuote`, `allocateDisposalProceeds`).
  - `lib/nidhi/collateralCustody.ts`: Complete pre-sanction appraisal & custody engine (`intakeGoldOrSilverAppraisal`, `intakePropertyCollateral`, `acceptCollateralDualCustody`, `moveCollateralPacket`, `reportCustodyDiscrepancy`, `revalueCollateral`, `proposeCollateralRelease`, `approveCollateralRelease`, `proposeCollateralDisposal`, `approveCollateralDisposal`, `listCollateralCustodyRecords`) with `NIDHI_PACKET_BARCODE_DUPLICATE`, `NIDHI_PROPERTY_ENCUMBRANCE_NOT_CLEAR`, `NIDHI_DUPLICATE_COLLATERAL_PLEDGE`, `NIDHI_COLLATERAL_MOVEMENT_BLOCKED`, `NIDHI_COLLATERAL_ALREADY_RELEASED`, `NIDHI_DISPOSAL_WAITING_PERIOD_ACTIVE`, and LTV breach review records.
  - `lib/nidhi/lending.ts`: Added unsettled-cheque check (`NIDHI_LOAN_UNSETTLED_CHEQUES_REMAIN`) to `settleNidhiSecuredLoanInTx`, plus `quoteLoanForeclosure`, `executeLoanForeclosureQuote`, `generateLoanClosureCertificate`, `proposeLoanWriteOff`, and `approveLoanWriteOff`.
  - `lib/nidhi/customerLending.ts` & `app/api/nidhi/customer/lending/route.ts`: Exposed `collateralCustody` and `pendingLifecycleApprovals`, wired all 15 new maker/checker/quote commands, and permitted `quoteForeclosure` / `getClosureCertificate` in `lib/nidhi/demoGuards.ts`.
  - `components/nidhi/CustomerCollateralCustodyPanel.tsx` & `app/nidhi/app/lending/CustomerLendingClient.tsx`: Added the `Collateral & Custody` tab (`custody`), collateral intake selection in `quoteForm`, and 6-locale strings in `i18n/{en,ta,hi,te,kn,ml}.ts`.

## Verification Results (Post-Final Edit)
- `npm.cmd run typecheck`: `0` errors
- `npm.cmd run i18n:check`: passed (`3,635` web keys across `en, ta, hi, te, kn, ml`)
- `npm.cmd run test:nidhi-gates`: `41/41` passed (including `tests/nidhiWp19LonCol.test.ts` pure unit suite `4/4`)
- `npm.cmd run test:calc`: `185/185` passed
- `npm.cmd run test:ci`: `6/6` journal tests passed
- `npm.cmd run test:ci:nidhi-wp19` (fresh MariaDB `127.0.0.1:3307/nidhi_sandbox_wp19_main`, 21 migrations): `4/4` passed (`COL-001/002/004/005`, `COL-003`, `LON-005/006/007 & COL-006/007`)
- Regression (`127.0.0.1:3307`): `test:ci:nidhi-wp18` passed, `test:ci:nidhi` `20/20` passed, `test:ci:nidhi-browser` `1/1` passed

## WP25 status

The migrated WP19 suite passed four tests for lending and custody controls. The closure certificate customer lookup is scoped by tenant, module and branch. Rendered custody, revaluation, foreclosure, disposal and release still need direct evidence. [Current defect register](WP25_FINAL_DEFECT_REGISTER.md) · [Acceptance matrix](REQUIREMENT_COMPLETION_MATRIX.md).
