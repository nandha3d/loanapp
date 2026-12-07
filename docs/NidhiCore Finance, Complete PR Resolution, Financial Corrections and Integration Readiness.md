# NidhiCore Finance — Complete PR Resolution, Financial Corrections and Integration Readiness

## 1. Objective

Complete all outstanding corrective development for NidhiCore Finance, resolve all open PR defects, synchronize feature branches with the canonical integration branch, and deliver a fully integrated, financially reconciled and tested sandbox implementation.

Do not restart the project, duplicate existing functionality, or introduce an alternative financial architecture.

The objective is not merely to achieve successful GitHub Actions results. Every implemented financial transaction must be functionally correct, traceable, reversible where applicable, independently authorized and reconciled against the common financial ledger.

## 2. Project References

- Repository: https://github.com/nandha3d/loanapp
- Canonical integration branch: `nidhi-care`
- Last reviewed integration commit: `d8c0ea04`
- Implementation references: NidhiCore V2 and V3 Markdown specification packages
- Project documentation: https://app.notion.com/p/42d663464b7781428595f5f87de93a8c
- Previous independent review: 6 December 2026

### Outstanding PRs

| PR | Branch | Scope | Last reviewed commit |
|---|---|---|---|
| #17 | `feature/nidhi-v3-secured-lending` | Secured lending | `c237b87d` |
| #18 | `feature/nidhi-unified-collections` | Unified collections | `bc1a1361` |
| #19 | `feature/nidhi-teller-day-end` | Teller, cheques and day-end | `1879a5c4` |
| #20 | `feature/nidhi-compliance-operations` | Compliance and approvals | `335f85f9` |

Additional outstanding draft:

- PR #11: `feature/nidhi-secured-lending`

Superseded branch:

- `feature/nidhi-teller-foundation`

Do not merge the superseded teller branch independently.

Always retrieve the latest remote repository state before performing any implementation. The commit references above represent the last reviewed baseline, not necessarily the current state.

## 3. Non-Negotiable Development Rules

1. Maintain one common financial ledger.
2. Reuse the existing accounting posting matrix and financial transaction engine.
3. Maintain one shared Prisma schema.
4. Coordinate all database migrations with the existing migration sequence.
5. Never modify an already applied migration.
6. Never use floating-point arithmetic for financial calculations.
7. Use exact decimal or integer paise arithmetic.
8. Maintain independent maker-checker authorization.
9. Enforce tenant, entity, branch and member isolation.
10. Implement exact transaction idempotency.
11. Use atomic database transactions for financial operations.
12. Maintain immutable financial evidence and audit history.
13. Use compensating ledger transactions instead of deleting posted financial records.
14. Preserve all existing Developer 1 functionality.
15. Maintain backward compatibility with supported existing functionality.
16. Implement all required functionality in the web application.
17. Defer further Flutter feature development.
18. Preserve existing Flutter functionality and regression compatibility.
19. Maintain all six supported languages: English, Tamil, Hindi, Telugu, Kannada and Malayalam.
20. Use global UI components and existing reusable templates.
21. Do not introduce hardcoded UI colors, components or inconsistent styling.
22. Do not introduce generic AI-generated UI patterns.
23. Use only existing design system colors, typography, spacing and component conventions.
24. Never enable production financial execution.
25. Never bypass a failing test, security control, approval requirement or reconciliation discrepancy to achieve a successful build.

## 4. Phase 1 — Repository Audit and Synchronization

Before modifying code:

- Fetch all remote branches, commits and PRs.
- Identify the current canonical `nidhi-care` commit.
- Inspect the latest heads of PRs #11 and #17–20.
- Identify ahead/behind counts and merge-base differences.
- Review all existing migrations.
- Compare shared Prisma model changes.
- Review existing financial services and posting contracts.
- Review Developer 1's merged financial implementation.
- Review NidhiCore V2 and V3 specifications against existing implementation.
- Identify any corrective work already implemented since the previous review.
- Avoid implementing functionality that already exists.

Synchronize the secured lending branch with the latest `nidhi-care` integration branch and propagate compatible changes through the stacked PRs.

Preserve Developer 1's latest settlement, dividend, payout, banking, Tally and share lifecycle functionality.

Pay particular attention to:

- `prisma/schema.prisma`
- `prisma/migrations/`
- `lib/accounting/`
- `lib/nidhi/`
- `app/api/nidhi/`
- `app/api/v1/nidhi/`
- `app/nidhi/`
- `tests/e2e-business/`
- `i18n/`
- `.github/workflows/`
- `package.json`

Do not overwrite shared files with stale feature-branch versions.

Create a requirement-to-implementation traceability matrix before declaring the work complete.

## 5. Phase 2 — PR #17: Secured Lending Corrections

### 5.1 Exact Loan Sanction Replay

Correct `sanctionNidhiSecuredLoanInTx()` in `lib/nidhi/lending.ts`.

The previously reviewed implementation returns an existing loan after checking only branch, customer and requested principal.

Replace this with complete immutable sanction intent validation.

Validate all material sanction attributes, including:

- Tenant and branch
- Member and customer
- Loan code and request identity
- Requested and approved principal
- Loan product
- Collateral category and collateral identity
- Interest rate
- Interest calculation method
- Tenure
- Repayment frequency
- Applicable policy version
- Loan-to-value calculation
- Approved fees and charges
- Sanction approval reference
- Applicable product version
- Other attributes affecting the financial obligation

An identical request must safely return the original result without duplicate records or ledger postings.

Any conflicting request must fail.

Replay must not bypass current actor authorization or the immutable approval intent.

Test concurrent sanction requests and conflicting replay attempts.

### 5.2 Secured Loan Lifecycle

Resolve the contradiction between loan repayment and collateral release.

The previous repayment implementation automatically marks a loan as closed when principal reaches zero. The collateral release implementation accepts only active or overdue loans.

Implement a consistent authoritative lifecycle covering:

- Application
- Eligibility assessment
- Collateral verification
- Maker submission
- Checker approval
- Sanction
- Collateral reservation
- Disbursement
- Active servicing
- Partial repayment
- Full financial repayment
- Pending collateral release
- Independently approved collateral release
- Final closure

Reuse existing lifecycle models and status conventions wherever possible.

A loan must not be considered financially settled merely because principal reaches zero. Confirm that all applicable interest, penalties, charges and installment obligations have been settled or validly waived.

Collateral must remain reserved until the authorized release operation succeeds.

Closure and collateral release must be atomic where required.

Implement safe replay and reversal handling for lifecycle transitions.

### 5.3 Collateral Management

Complete lifecycle verification for:

- FD-backed lending
- Gold-backed lending
- Property-backed lending

Verify collateral ownership, eligibility, valuation, approved LTV, tenure limits, member exposure, reservation status and release eligibility.

Prevent:

- Duplicate collateral pledges
- Multiple incompatible reservations
- Unauthorized release
- Release against outstanding obligations
- Release based on reversed or unconfirmed payments
- Closure with unresolved collateral reservations

Where a payment is reversed after collateral release, implement an approved exception and recovery workflow. Do not silently recreate a legal lien or collateral reservation that may no longer exist.

### 5.4 Remove Artificial Loan Closure Tests

Remove the use of direct database updates to simulate repayment completion.

The existing closure scenario manually updates loan outstanding principal and installment status before executing collateral release.

Replace this with actual business transactions:

1. Create and approve a loan.
2. Reserve collateral.
3. Disburse the loan using the common ledger.
4. Execute actual repayments.
5. Verify each installment allocation.
6. Execute the final repayment.
7. Verify all obligations.
8. Request collateral release.
9. Independently approve the release.
10. Close the loan.
11. Reconcile ledger, loan, installment and collateral balances.

Direct database operations may be used for test fixture setup, but not to bypass the business workflow being tested.

### 5.5 Secured Lending UI

Complete authenticated web workflows for:

- Loan eligibility and quotation
- Collateral selection
- Loan application
- Sanction
- Maker-checker review
- Disbursement
- Repayment history
- Outstanding obligations
- Collateral status
- Settlement and release
- Loan closure
- Exception handling

Reuse existing global components and localization infrastructure.

## 6. Phase 3 — PR #18: Unified Collections Corrections

### 6.1 Authoritative Repayment Allocation

Correct the repayment allocation logic in `lib/nidhi/collections.ts`.

Do not trust caller-supplied financial allocation values without authoritative validation.

The server must derive or validate principal, interest, charges and penalties against persisted obligations and approved allocation policies.

Handle:

- Full installment payments
- Partial installment payments
- Multiple installment payments
- Advance payments where permitted
- Overdue installments
- Interest payments
- Principal payments
- Authorized penalty payments
- Approved waivers
- Final repayment
- Payment reversals
- Previously allocated interest

Do not repeatedly allocate the original installment interest component when part of that interest has already been paid.

### 6.2 Persistent Installment Allocation Evidence

Persist sufficient transaction-level evidence to reconstruct and reverse every installment allocation.

Each allocation must be traceable to:

- Financial event
- Journal reference
- Collection receipt
- Receipt item
- Loan or deposit account
- Installment
- Allocated principal
- Allocated interest
- Allocated penalty
- Applicable fees
- Business date
- Original transaction reference
- Reversal reference, where applicable

Reuse existing models wherever possible. If an additional model is required, coordinate the migration with the shared Prisma owner.

### 6.3 Reconciliation

After every financial transaction, ensure agreement between:

- Ledger balances
- Loan outstanding principal
- Outstanding interest
- Installment balances
- Total collected amount
- Paid installment count
- Collection receipt totals
- Teller movements
- Bank evidence
- Loan lifecycle status

Reject or place the transaction into an explicit exception state when authoritative reconciliation fails.

Do not silently clamp invalid balances or ignore discrepancies.

### 6.4 Collection Coverage

Complete supported collection workflows for:

- Loan repayments
- RD installments
- Applicable FD-related receipts
- Approved fees and charges
- Cash
- Verified bank transfers
- Verified UPI
- Cheques
- Other configured payment methods

Do not treat an uncleared cheque or unverified digital payment as settled cash.

Ensure all supported collection methods consume appropriate evidence and use the common ledger.

### 6.5 Idempotency and Concurrency

Verify:

- Exact receipt replay
- Conflicting request rejection
- Concurrent submissions
- Duplicate payment evidence prevention
- Atomic multi-item collection rollback
- Same-member ownership
- Cross-member rejection
- Cross-branch rejection
- Closed business day rejection
- Reversed transaction handling

### 6.6 Collections UI

Complete the authenticated web workflow for:

- Member search
- Outstanding obligation lookup
- Account and installment selection
- Multiple collection items
- Payment method selection
- Allocation preview
- Approval and posting
- Printable receipts
- Receipt lookup and reprint
- Collection reversal
- Exception handling

## 7. Phase 4 — PR #19: Teller, Cheque and Day-End Corrections

### 7.1 Exactly-Once Bank Evidence Consumption

Correct the cheque clearance function in `lib/nidhi/teller.ts`.

The previously reviewed implementation locates an unmatched bank statement line and records its identity against the cheque without atomically consuming that evidence.

Implement a shared exactly-once evidence consumption contract.

Requirements:

- Validate bank statement ownership and scope.
- Validate the exact amount and payment direction.
- Validate relevant bank and transaction references.
- Prevent concurrent reuse.
- Atomically claim or consume the bank statement evidence.
- Link the resulting journal and financial transaction.
- Persist immutable consumption evidence.
- Ensure the same bank line cannot be used by another cheque, payout or collection outside an explicitly authorized split-payment contract.

Reuse Developer 1's bank reconciliation controls.

Do not create an independent cheque-only bank reconciliation architecture.

Add database-level constraints where necessary and test concurrent evidence consumption.

### 7.2 Cheque Lifecycle

Complete supported cheque states and transitions:

- Received
- Presented
- Pending clearance
- Cleared
- Returned
- Cancelled or expired where supported by approved policy

Every transition must have valid authorization, evidence and audit history.

Prevent illegal state transitions and duplicate financial postings.

### 7.3 Complete Cheque Return and Reversal

A returned cheque must reverse the exact original financial and operational effects.

Restore or correct:

- Outstanding principal
- Outstanding interest
- Installment allocation
- Installment received amount
- Installment status
- Paid installment count
- Loan total collected
- Collection receipt status
- Bank reconciliation status
- Ledger balances
- Loan lifecycle
- Teller movements, where applicable

Do not treat a bank cheque return as a teller cash movement unless an actual cash transaction occurred.

Preserve the original transaction and create compensating entries.

Support returns after partial repayment, full repayment and subsequent transactions.

If collateral has already been released, create an authorized recovery exception rather than silently restoring the collateral lien.

Test exact return replay, conflicting return attempts and concurrent return processing.

### 7.4 Teller Operations

Complete:

- Teller session opening
- Opening cash
- Cash receipt
- Cash disbursement
- Teller-to-vault transfer
- Vault-to-teller transfer
- Cash handover
- Teller balance
- Cash denomination counting
- Cash variance recording
- Independent variance approval
- Teller session closing
- Day-end reconciliation
- Business day locking
- Authorized reopen or correction workflows

Derive financial totals from authoritative posted transactions.

Do not allow caller-supplied balances to override ledger-derived totals.

### 7.5 Teller UI

Complete authenticated screens for all supported teller and cheque operations.

Ensure that every visible actionable control is connected to a functioning authorized API.

Do not display unsupported actions as working features.

## 8. Phase 5 — PR #20: Compliance and Operational Approval Corrections

### 8.1 Historical Deposit Liability

Correct `computeEffectiveDepositLiabilityInTx()` in `lib/nidhi/reports.ts`.

The calculation must correctly account for:

- Effective deposit contributions
- Interest accrued
- Accrual corrections
- Periodic interest already paid
- Settlements
- Premature closures
- Renewals
- Unclaimed liabilities
- Compensating reversals
- Effective business dates
- Applicable withholding and payout treatment

A transaction reversed after a historical reporting date must remain effective for that earlier reporting date.

Example:

- Deposit posted: 10 November
- Reversal posted: 5 December
- Report date: 30 November

The deposit must remain included in the 30 November historical balance.

Implement effective-dated calculations based on authoritative ledger and subledger evidence.

Never use current reversal existence alone to determine historical effectiveness.

Do not conceal negative balances by automatically replacing them with zero.

Report reconciliation differences explicitly.

### 8.2 Canonical Ledger Reconciliation

Reconcile all compliance figures against the common financial ledger and relevant subledgers.

Cover:

- Deposit liabilities
- Share capital
- Net owned funds
- Applicable deposit ratios
- Eligible reserves
- Unencumbered deposits
- Loan outstanding balances
- NPA balances
- Provisioning
- Interest payable
- Withholding liabilities
- Unclaimed deposit liabilities

Distinguish calculated operational figures from approved statutory inputs.

If approved statutory inputs disagree with ledger-derived values, display the difference and require resolution or documented authorized adjustment.

Never silently substitute one source for another.

### 8.3 Historical NPA and Provisioning

Correct compliance calculations that use current loan status, current overdue days or current outstanding balances for historical reports.

Derive historical loan exposure and delinquency as of the requested reporting date.

Use the applicable approved policy version for the effective date.

Preserve historical reporting consistency after:

- Repayments
- Reversals
- Rescheduling
- Closure
- Approved write-offs
- Recovery transactions
- Policy changes

Do not invent statutory rates, thresholds or classifications.

Use approved, versioned policies and fail closed when required policy evidence is unavailable.

### 8.4 Operational Approvals

Complete persistent maker-checker workflows covering all financial actions.

Support:

- Draft
- Submitted
- Pending review
- Approved
- Rejected
- Returned for correction
- Executed
- Failed
- Expired or cancelled where applicable

Enforce:

- Independent maker and checker
- Current role validation
- Exact approval intent binding
- Approval expiry
- Scope validation
- Single-use execution where required
- Immutable approval history
- Transaction rollback on execution failure

### 8.5 Compliance UI

Complete the operational web experience for:

- Compliance dashboards
- Reporting date selection
- Statutory input management
- Supporting evidence
- Historical reports
- Reconciliation differences
- NPA and provisioning
- Approval queues
- Exceptions
- Audit history
- Authorized report export

## 9. Phase 6 — Developer 1 Remaining Financial Functionality

Review the latest merged Developer 1 implementation.

Do not duplicate completed services.

Complete any genuinely missing engineering functionality for:

### Membership and Shares

- Share redemption
- Share cancellation where supported
- Exceptional membership exit
- Deceased member handling
- Nominee or claimant verification
- Share transmission
- Dividend entitlement
- Dividend payment
- Dividend return and reconciliation
- Applicable withholding

### Deposits

- Maturity settlement
- Premature closure
- Excess-interest recovery
- Renewal
- Paid-interest accrual correction
- Unclaimed maturity claims
- Disputed and deceased depositor claims
- Nominee settlement
- Payout retries
- Returned payouts
- Withholding and tax adjustment

### Banking and Accounting

- Customer-configurable bank export formats
- Bank statement imports
- Bank response processing
- Split settlement
- Duplicate payment evidence prevention
- Bank returns
- Bank reconciliation
- Tally export
- Tally mapping
- Duplicate import prevention
- Export totals and reconciliation
- Exception handling

Where business execution depends on customer-specific rules, CA approval, CS approval, legal approval or actual bank evidence:

- Implement the necessary configurable architecture.
- Implement sandbox workflows using clearly identified synthetic evidence.
- Provide required approval and configuration interfaces.
- Keep production execution blocked.
- Record the external dependency explicitly.

Do not fabricate statutory approvals, real customer banking formats, signed policies or successful external acceptance.

## 10. Phase 7 — Complete Web UI and Design System Audit

Audit every NidhiCore page, navigation entry and financial operation.

Ensure that:

- All implemented modules are reachable through authorized navigation.
- No existing functionality disappears during UI changes.
- Routes and API endpoints are connected.
- Role-based permissions are enforced server-side.
- Financial forms validate correctly.
- Maker-checker workflows are understandable.
- Loading, empty, error and success states are handled.
- Destructive or irreversible actions require appropriate confirmation.
- All required financial receipts and documents are printable.
- Responsive layouts work across desktop, tablet and mobile web.
- Accessibility and keyboard navigation are supported.
- Global design components are reused.
- All six languages are complete.
- No hardcoded untranslated labels exist.
- No hardcoded theme colors exist.
- No unsupported placeholders are presented as completed functionality.

Use existing application templates and design components.

Do not redesign unrelated pages or remove working features.

## 11. Phase 8 — Database and Financial Architecture Verification

Review the entire shared financial architecture.

Verify:

- One canonical ledger
- Shared posting matrix
- Consistent account mappings
- Balanced debit and credit entries
- Exact monetary precision
- Atomic posting
- Immutable journal evidence
- Exact replay
- Transaction reversal
- Accounting period controls
- Business day controls
- Tenant and branch isolation
- Referential integrity
- Unique evidence consumption
- Immutable approval evidence
- Migration compatibility

Apply all SQL migrations to a completely empty disposable MySQL database using the existing migration runner.

Run the same validation against a disposable database representing the previous supported schema and migration state.

Verify:

- All migrations apply successfully.
- Existing data is preserved.
- Prisma validation passes.
- Prisma schema drift is zero.
- Required database constraints exist.
- Required immutability triggers exist.
- No `prisma db push` shortcut replaces migration verification.
- No destructive database reset is performed against customer or shared environments.

## 12. Phase 9 — Comprehensive Automated Testing

Expand the existing test suites rather than replacing them.

### Mandatory Regression Baseline

Preserve or improve upon:

- 20/20 migrated financial ledger tests
- Developer 2 migrated MySQL integration scenario
- 185/185 existing financial calculation tests
- Existing security tests
- Existing journal tests
- Existing Nidhi gate tests
- Existing localization checks
- Existing Flutter regression tests
- Existing TypeScript checks

The existing Developer 2 integration scenario must be expanded or separated into independently identifiable test cases so that each critical workflow is explicitly verified.

### Mandatory Additional Scenarios

Implement automated tests for:

1. Exact sanction replay.
2. Conflicting sanction replay.
3. Concurrent sanction requests.
4. Full repayment through actual business transactions.
5. Partial installment interest allocation.
6. Multiple installment allocation.
7. Principal and interest reconciliation.
8. Final repayment and collateral release.
9. FD-backed collateral lifecycle.
10. Gold collateral lifecycle.
11. Property collateral lifecycle.
12. Duplicate collateral reservation rejection.
13. Concurrent collection requests.
14. Duplicate receipt replay.
15. Conflicting receipt replay.
16. Multi-item collection rollback.
17. Concurrent cheque clearance using identical bank evidence.
18. Bank evidence reuse across different financial modules.
19. Cleared cheque return.
20. Installment allocation reversal.
21. Paid installment count reversal.
22. Cheque return following full repayment.
23. Post-collateral-release recovery exception.
24. Teller cash reconciliation.
25. Cash variance approval.
26. Day-end locking.
27. Authorized day reopen.
28. Historical deposit liability before and after reversal.
29. Deposit liability after periodic interest payout.
30. Historical NPA classification.
31. Canonical ledger reconciliation.
32. Share redemption where approved.
33. Dividend payout and reversal.
34. Payout failure and retry.
35. Unauthorized maker-checker execution.
36. Expired or conflicting approval intent.
37. Cross-tenant access rejection.
38. Cross-branch access rejection.
39. Production financial execution rejection.
40. Full financial transaction rollback.

Do not weaken assertions to make tests pass.

Do not skip failing tests.

Do not use direct database state manipulation to simulate successful business transactions.

## 13. Phase 10 — Authenticated API and Browser Testing

Run actual authenticated API and browser tests using the existing Playwright or equivalent project infrastructure.

Test with separate authorized users representing:

- Maker
- Checker
- Teller
- Branch manager
- Finance user
- Compliance user
- Read-only user
- Unauthorized user

Verify complete journeys for:

- Member onboarding
- Share subscription and allotment
- FD creation
- RD creation and collection
- Deposit maturity and closure
- Secured loan sanction
- Loan disbursement
- Loan repayment
- Collateral release
- Unified collection
- Cheque clearance and return
- Teller session and day-end
- Dividend payout
- Banking and Tally export
- Compliance reporting
- Approval and exception management

Include screenshots and authenticated browser test evidence.

Direct API invocation alone does not establish complete web workflow readiness.

Run representative responsive and localization checks.

## 14. Phase 11 — Security and Production Safeguards

Verify that:

- Production financial mutation paths remain disabled.
- Sandbox credentials cannot authorize production execution.
- API authorization is enforced server-side.
- Tenant and branch scope cannot be overridden by request parameters.
- Maker-checker controls cannot be bypassed.
- Bank evidence cannot be reused.
- Financial records cannot be silently overwritten.
- Audit records cannot be manipulated by ordinary users.
- Sensitive member data is appropriately protected.
- Logs do not expose credentials, tokens or confidential member information.
- Existing authentication and session controls remain functional.
- Existing API security and edition restrictions remain intact.

Do not use actual customer funds or live banking credentials during verification.

## 15. Phase 12 — PR Resolution and Sequential Integration

Resolve the existing stacked PRs rather than opening duplicate feature implementations.

Use the following logical order:

### Step 1: PR #17

- Synchronize with latest `nidhi-care`.
- Complete secured lending corrections.
- Verify migration compatibility.
- Execute relevant and full regression tests.
- Obtain independent review.

### Step 2: PR #18

- Synchronize with the corrected PR #17.
- Complete repayment and collection corrections.
- Verify cross-module financial reconciliation.
- Obtain independent review.

### Step 3: PR #19

- Synchronize with the corrected PR #18.
- Complete teller and cheque corrections.
- Verify bank evidence consumption and reversals.
- Obtain independent review.

### Step 4: PR #20

- Synchronize with the corrected PR #19.
- Complete compliance and approval corrections.
- Verify historical and canonical ledger reconciliation.
- Obtain independent review.

Because some defects span multiple PRs, validate the complete corrected stack before recommending individual merges.

Once authorized to merge:

1. Merge PR #17 into `nidhi-care`.
2. Verify exact post-merge integration CI.
3. Synchronize and retarget PR #18 to `nidhi-care`.
4. Verify exact updated PR head CI.
5. Merge PR #18.
6. Repeat for PR #19.
7. Repeat for PR #20.
8. Run complete final integration regression.

Preserve existing integration history and follow the repository's approved merge strategy.

Never force-push `nidhi-care`.

Never merge based on stale CI results.

Never self-approve as an independent reviewer.

Do not merge PRs without explicit owner authorization.

### PR #11 and Superseded Branch

Compare PR #11 against the corrected secured lending implementation and the current integration branch.

Preserve any genuinely unique and required changes.

If fully superseded, recommend closure with documented evidence.

Do not merge the earlier teller foundation separately.

## 16. Phase 13 — Documentation and Evidence

Update repository documentation to reflect the actual implementation.

Maintain:

- NidhiCore V2/V3 specifications
- Engineering reference
- Session memory
- Database migration documentation
- Financial posting contracts
- API contracts
- Module architecture
- Business workflows
- Maker-checker flows
- Test evidence
- Known limitations
- Release blockers

Create or update the following evidence documents under an appropriate existing NidhiCore evidence directory:

- `V3_COMPLETE_PR_RESOLUTION.md`
- `REQUIREMENT_TRACEABILITY_MATRIX.md`
- `FINANCIAL_RECONCILIATION_REPORT.md`
- `MIGRATION_VALIDATION_REPORT.md`
- `AUTHENTICATED_API_TEST_REPORT.md`
- `BROWSER_UAT_EVIDENCE.md`
- `SECURITY_VALIDATION_REPORT.md`
- `PR_MERGE_READINESS.md`
- `CUSTOMER_ACCEPTANCE_DEPENDENCIES.md`
- `FINAL_GO_NO_GO.md`

Where authorized, update the existing Notion project documentation and its 13 dedicated subpages.

Preserve existing architecture and workflow diagrams. Update them to reflect corrected implementation rather than creating duplicate documentation structures.

## 17. Phase 14 — Final Completion Report

Provide a consolidated report containing:

### Repository Status

- Current integration commit
- All corrected branch names
- Exact PR head commits
- Ahead/behind status
- PR mergeability
- Independent review status
- Exact GitHub Actions run links

### Defect Resolution

For every identified defect, provide:

- Original issue
- Root cause
- Implementation correction
- Changed file paths
- Relevant test cases
- Test results
- Remaining limitations

### Module Status

Classify each module using only the following statuses:

- Complete and verified
- Implemented in sandbox
- Partially implemented
- Blocked by external approval
- Not implemented
- Not verified

Do not classify a module as complete merely because its models, API routes or UI screens exist.

### Financial Test Evidence

Provide:

- Total migrations applied
- Prisma drift result
- Ledger tests passed and failed
- Financial calculation tests passed and failed
- Developer 2 workflow tests passed and failed
- Security tests passed and failed
- API tests passed and failed
- Browser tests passed and failed
- Localization result
- TypeScript result
- Build result
- Reconciliation differences

Attach exact commit references and reproducible commands.

### Final PR Decision

Provide a separate GO or NO-GO decision for each PR.

Any unresolved critical financial defect, missing migration verification, failing regression, reconciliation difference, unauthorized execution path or stale CI result must result in NO-GO.

## 18. Definition of Done

The corrective development is complete only when:

- All identified PR defects are resolved.
- All corrected branches are synchronized.
- All critical financial lifecycles execute through actual business transactions.
- Loan repayment and collateral release work end to end.
- Collection allocations reconcile with the ledger.
- Cheque evidence is consumed exactly once.
- Cheque reversals restore all applicable financial and operational effects.
- Historical compliance figures are accurate and reproducible.
- All applicable shared ledger balances reconcile.
- All migrations apply with zero Prisma drift.
- All required automated tests pass.
- Authenticated API and web workflows are verified.
- Existing Developer 1 functionality remains intact.
- All six languages remain supported.
- Global UI standards are maintained.
- Independent review and current CI evidence are available.
- Remaining customer-specific dependencies are clearly documented.
- Production financial execution remains disabled.

## 19. Final Execution Instruction

Execute the corrective implementation, not just an analysis or a proposed plan.

Work through all phases using the existing repository architecture. Make focused, reviewable commits to the appropriate feature branches. Update the existing PRs and provide exact test evidence.

Do not stop after correcting the first issue.

Continue until all engineering-resolvable defects have been addressed, all required tests have been executed, and each outstanding PR has an evidence-based merge recommendation.

Where an external customer, statutory, banking, CA, CS or legal decision is genuinely required, record it as an explicit dependency and keep the affected production operation disabled.

Do not claim that the application is production-ready while these dependencies remain unresolved.

The expected deliverable is a financially correct, reconciled, secure, fully tested, web-operational NidhiCore Finance sandbox, with independently reviewable PRs ready for authorized sequential integration.