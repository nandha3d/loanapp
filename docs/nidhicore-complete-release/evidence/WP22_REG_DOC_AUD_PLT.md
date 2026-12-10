# WP22 Evidence — Regulatory, Documents, Audit & Platform (`REG`, `DOC`, `AUD`, `PLT`)

## Summary
- **Modules Covered:** `REG` (`US-REG-001..007`, 7 stories / 14 ACs), `DOC` (`US-DOC-001..005`, 5 stories / 10 ACs), `AUD` (`US-AUD-001..005`, 5 stories / 10 ACs), `PLT` (`US-PLT-001..007`, 7 stories / 14 ACs; `PLT-001-02` live VPS release/rollback drill scheduled for WP24).
- **CA/CS Policy:** Statutory calculation & calendar vectors remain tagged `pending CA/CS signature`.
- **Implementation:**
  - `lib/nidhi/regulatoryDocRules.ts`: Pure Zod schemas and rules (`companyOperatingStatusSchema`, `isNewOriginationPermitted`, `evaluateBranchEligibility`, `statutoryFilingSchema`, `complianceExceptionSchema`, `documentTemplateSchema`, `evidenceUploadSchema`, `grievanceTicketSchema`, `securityIncidentSchema`, `evaluatePrivacyDeletionEligibility`, `validateOpeningBalanceDryRun`).
  - `lib/nidhi/regulatoryGovernanceOps.ts`: Service layer (`setCompanyOperatingStatus`, `recordStatutoryFilingSrn`, `logComplianceException`, `resolveComplianceException`, `proposeDocumentTemplate`, `approveDocumentTemplate`, `registerScopedEvidenceArtifact`, `createGrievanceCase`, `evaluatePrivacyDeletionRequest`, `openSecurityIncident`, `runBusinessDateScheduledJob`, `recordBackupRestoreDrill`, `runOpeningBalanceDryRunImport`, `evaluateAccessReviewAndBundle`).
  - `app/api/nidhi/customer/governance/route.ts`: Wired 11 new Maker/Checker/Staff commands.

## Verification Results (Post-Final Edit)
- `npm.cmd run typecheck`: `0` errors
- `npm.cmd run i18n:check`: passed (`3,655` web keys across `en, ta, hi, te, kn, ml`)
- `npm.cmd run test:nidhi-gates`: `53/53` passed (including `tests/nidhiWp22RegDocAudPlt.test.ts` `3/3`)
- `npm.cmd run test:calc`: `185/185` passed
- `npm.cmd run test:ci`: `6/6` journal tests passed
- `npm.cmd run test:ci:nidhi-wp22` (fresh MariaDB `127.0.0.1:3307/nidhi_sandbox_wp22_main`, 21 migrations): `3/3` passed

## WP25 status

The migrated WP22 suite passed three tests including domain dispatch, replay and a 95-day overdue classification. Submitted backup records are unverified. The independent MySQL restore verified actual ledger and trigger recovery. Evidence storage, incident containment, negative contract coverage, monitoring and hosted recovery remain open. [Current defect register](WP25_FINAL_DEFECT_REGISTER.md) · [Acceptance matrix](REQUIREMENT_COMPLETION_MATRIX.md).
