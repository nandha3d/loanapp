# NidhiCore V4 customer navigation inventory

Requirements from the customer UI brief. The dashboard entry is available through the permission-filtered registry in the local customer shell. Remaining entries become visible as their screens and capabilities are implemented.

**Partial** means a related sandbox service, screen, data source or reusable legacy interface exists. Customer route binding and acceptance remain pending. **Pending implementation** means this review found no candidate ready for the customer workflow. Production banking, statutory approval and hosted customer UAT have separate external gates.

| Group | Required feature | Status |
| --- | --- | --- |
| Dashboard | Overview | Verified locally at `/nidhi/app` |
| Dashboard | Branch performance | Pending implementation |
| Dashboard | Operational alerts | Partial |
| Members | Member directory | Partial |
| Members | New member registration | Partial |
| Members | Membership applications | Partial |
| Members | KYC verification | Partial |
| Members | Nominees | Partial |
| Members | Member documents | Pending implementation |
| Members | Member profile | Pending implementation |
| Members | Membership exit | Partial |
| Shares | Share subscription | Partial |
| Shares | Share allotment | Partial |
| Shares | Share certificates | Partial |
| Shares | Share transfer | Partial |
| Shares | Share redemption | Pending implementation |
| Shares | Share register | Partial |
| Shares | Dividend declaration | Partial |
| Shares | Dividend payments | Partial |
| Deposits | Deposit dashboard | Pending implementation |
| Deposits | Deposit product master | Partial |
| Deposits | Fixed deposit accounts | Partial |
| Deposits | Recurring deposit accounts | Partial |
| Deposits | Open fixed deposit | Partial |
| Deposits | Open recurring deposit | Partial |
| Deposits | Interest accrual | Partial |
| Deposits | Accrual corrections | Partial |
| Deposits | Periodic interest payouts | Partial |
| Deposits | Deposit statements | Pending implementation |
| Secured Lending | Loan dashboard | Pending implementation |
| Secured Lending | Loan applications | Partial |
| Secured Lending | FD-backed loans | Partial |
| Secured Lending | Gold loans | Partial |
| Secured Lending | Property loans | Partial |
| Secured Lending | Collateral management | Partial |
| Secured Lending | Loan quotations | Partial |
| Secured Lending | Loan sanctions | Partial |
| Secured Lending | Loan disbursement | Partial |
| Secured Lending | Repayment schedules | Partial |
| Secured Lending | Loan servicing | Partial |
| Secured Lending | Loan settlement | Partial |
| Secured Lending | Collateral release | Partial |
| Collections | New collection | Partial |
| Collections | Loan repayments | Partial |
| Collections | RD collections | Partial |
| Collections | Authorized deposit collections | Partial |
| Collections | Collection receipts | Partial |
| Collections | Collection history | Pending implementation |
| Collections | Collection reversals | Partial |
| Collections | Payment exceptions | Partial |
| Teller and Cash | Teller dashboard | Partial |
| Teller and Cash | Open teller session | Partial |
| Teller and Cash | Cash receipts | Partial |
| Teller and Cash | Cash disbursements | Partial |
| Teller and Cash | Cash transfers | Partial |
| Teller and Cash | Vault management | Pending implementation |
| Teller and Cash | Cheque register | Partial |
| Teller and Cash | Cheque presentation | Pending implementation |
| Teller and Cash | Cheque clearance | Partial |
| Teller and Cash | Cheque returns | Partial |
| Teller and Cash | Cash denomination counting | Partial |
| Teller and Cash | Day-end reconciliation | Partial |
| Maturity and Settlement | Maturity forecast | Partial |
| Maturity and Settlement | Upcoming maturities | Partial |
| Maturity and Settlement | Maturity settlement | Partial |
| Maturity and Settlement | Premature closure | Partial |
| Maturity and Settlement | Deposit renewal | Partial |
| Maturity and Settlement | Unclaimed deposits | Partial |
| Maturity and Settlement | Payout processing | Partial |
| Accounting | Chart of accounts | Partial |
| Accounting | Journal entries | Partial |
| Accounting | General ledger | Partial |
| Accounting | Cash book | Partial |
| Accounting | Bank book | Partial |
| Accounting | Trial balance | Partial |
| Accounting | Balance sheet | Partial |
| Accounting | Profit and loss | Partial |
| Accounting | Accounting periods | Partial |
| Accounting | Financial reconciliation | Partial |
| Banking and Tally | Bank accounts | Partial |
| Banking and Tally | Bank statement import | Partial |
| Banking and Tally | Bank reconciliation | Partial |
| Banking and Tally | Payout batches | Partial |
| Banking and Tally | Bank export | Partial |
| Banking and Tally | Payment returns | Partial |
| Banking and Tally | Tally mapping | Partial |
| Banking and Tally | Tally export | Partial |
| Banking and Tally | Export history | Partial |
| Compliance | Compliance dashboard | Partial |
| Compliance | Statutory inputs | Partial |
| Compliance | Net owned funds | Partial |
| Compliance | Deposit liability | Partial |
| Compliance | Reserve monitoring | Partial |
| Compliance | NPA classification | Partial |
| Compliance | Provisioning | Partial |
| Compliance | Statutory workpapers | Partial |
| Compliance | Compliance exceptions | Partial |
| Approvals | My pending approvals | Partial |
| Approvals | Submitted requests | Partial |
| Approvals | Maker queue | Partial |
| Approvals | Checker queue | Partial |
| Approvals | Approved requests | Pending implementation |
| Approvals | Rejected requests | Pending implementation |
| Approvals | Returned requests | Pending implementation |
| Approvals | Financial exceptions | Partial |
| Approvals | Approval history | Pending implementation |
| Reports | Membership reports | Partial |
| Reports | Share reports | Partial |
| Reports | Deposit reports | Partial |
| Reports | Loan reports | Partial |
| Reports | Collection reports | Partial |
| Reports | Teller reports | Partial |
| Reports | Maturity reports | Partial |
| Reports | Accounting reports | Partial |
| Reports | Compliance reports | Partial |
| Reports | Audit reports | Pending implementation |
| Administration | Company profile | Partial |
| Administration | Branch management | Partial |
| Administration | Staff management | Partial |
| Administration | Roles and permissions | Partial |
| Administration | Financial authority | Partial |
| Administration | Product configuration | Partial |
| Administration | Financial policy management | Partial |
| Administration | Business settings | Pending implementation |
| Administration | Notification settings | Pending implementation |
| Administration | Document templates | Pending implementation |
| Administration | Audit logs | Partial |
| Administration | Subscription and license information | Partial |
| Administration | Activation readiness | Partial |
| Member self-service | Member portal and standing instructions | Optional, requires separate scope and provider approval |

## Existing implementation anchors

- **Dashboard** — WP02 customer context and existing operational queue summaries.
- **Members** — Nidhi membership and share lifecycle services.
- **Shares** — Nidhi membership, share lifecycle and dividend services.
- **Deposits** — Nidhi deposit product, account, accrual and payout services.
- **Secured Lending** — Nidhi lending, secured-loan workbench and Developer 2 suite.
- **Collections** — Nidhi collections workbench, service and sandbox receipt flow.
- **Teller and Cash** — Nidhi teller workbench, financial ledger and teller services.
- **Maturity and Settlement** — Nidhi maturity forecast and settlement services.
- **Accounting** — Canonical sandbox ledger, period and reconciliation services; legacy accounting presentation.
- **Banking and Tally** — Nidhi bank evidence, payout and Tally services; legacy accounting register patterns.
- **Compliance** — Nidhi statutory snapshots, authoritative reports and operations workbench.
- **Approvals** — Persistent approval records and scoped sandbox queue summaries.
- **Reports** — Nidhi sandbox registers and authoritative reports; legacy analytics interface.
- **Administration** — Nidhi sandbox activation, staff and authority services; developer administration patterns.

See [V4 release status](CUSTOMER_UI_GO_NO_GO.md) for external dependencies and release gates.
