# 11 — Compliance dashboard, financial reports and daily operations

**Depends on:** 02–10. **Output:** traceable management/statutory reporting and day-end controls.

## Steps

1. Extend report service/builders, not UI-computed numbers. Define report catalogue and metric dictionary: formula, business date/as-of, legal entity/branch scope, source models, policy version, inclusion/exclusion, cash/accrual basis, owner, export columns. Use posted source ledgers and signed snapshots. Company-level regulatory totals use explicit authorized service/role, never bypass branch filters for normal staff.
2. Management dashboard: members/active accounts, FD/RD principal outstanding, accrued interest payable, matured/unclaimed balances, loan outstanding principal, overdue loans, collection due vs actual by type, cash handovers, payout status, reconciliation exceptions. Do not combine loan due and RD planned contributions into one undifferentiated receivable. Show as-of timestamps, branches and pending vs posted states. Date range consistency across web/mobile.
3. Compliance snapshot: paid-up equity, member count, NOF calculation (signed CA inputs), deposit limit, current outstanding plus acceptance capacity, eligible unencumbered reserve reference date and evidence, audited loan bands/3-year profits, aggregate member exposure, class rates, collateral/LTV, branch approvals, regulatory status, Rule 20 NPA and income reversal. Each metric shows underlying source/version, exact statutory reference date and stale-data warning. Thresholds policy-driven; no static dashboard numbers. Missing evidence = review required, not green.
4. Reporting catalogue: member register, share allotment/transfer and certificates, dividend register, FD/RD ledger and deposit register, interest paid/accrued/TDS, maturity/renewal/closure, nominee and deceased settlement (restricted), daily/monthly RD collection, unpaid installments, loans outstanding/overdue, gold custody/valuation/auction, NPA/provisioning, cash handover, bank rec, GL/trial balance/P&L/balance sheet, tax and Tally export. All reports filter branch/date and paginate; secure export job, totals and source drilldown, masked KYC. Use existing reporting and accounting APIs where compliant.
5. Statutory report workbench: NDH-3 half-yearly (30 days from half-year end), NDH-1/2/4 where applicable to entity, NDH-5 for branch closure if needed, auditor Rule 22 certificate support, Companies Act register and filing inputs approved by CS. Generate signed-off supporting data and mapping to current form fields; don't claim software can automatically file or obtain regulatory approval. Add filing calendar, owner, due date, completion evidence and reviewer; actual filing remains responsible officer/professional. Any RBI report only if specific applicable provision confirmed.
6. Day end: reconcile cash collected/handover, bank pending and posted, deposit/loan subledgers vs GL, receipts sequence/gaps, approvals outstanding, interest job status. Require explanation/signoff for exceptions; locked periods cannot be altered by backdated entries without controlled correction. Escalate material compliance breach; block affected new transactions as policy dictates while preserving lawful servicing.
7. Audit exports: immutable policy decisions, financial events, maker/checker, KYC access, before/after non-financial config, timestamps, hash and export history. Audit read-only role scoped appropriately; verify statutory electronic books/audit trail requirements, retention and backup location with CA/CS. No raw personal data in general logs, no log editing by administrator.

## Acceptance scenarios

- Report totals match journal and subledgers on fixed synthetic date; cross-branch authorized consolidated equals sum of branch values (with interbranch eliminations where needed).
- 10% reserve calculated on last working day of second preceding month, using eligible instruments; stale/missing reference snapshot marked review. Deposit capacity concurrent tests from phase 02; policy breach is visible and enforced.
- NPA example signed by CA includes class ageing, provision, income reversal, recovery; loan and RD missed payments classified differently. Dividend report checks annual cap.
- NDH-3 workpaper independently checked by CS; filing status cannot be fabricated. Audit export records every approval/reversal; unauthorized actor cannot see other branch or raw KYC.

## Gate

CA/CS sign financial and regulatory report mappings; report data equivalence tests pass across web/mobile/export. Reconciliation exceptions visible and assigned; no fake green compliance status.
