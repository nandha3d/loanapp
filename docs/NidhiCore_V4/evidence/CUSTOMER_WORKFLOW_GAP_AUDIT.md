# NidhiCore V4 customer workflow audit

The audit started at `334b9f33` on `integration/nidhi-v4-customer-product`. The owner confirmed that customer UAT is local in EnvKit. Hosted deployment and production financial execution are deferred.

## Integration ancestry

The integration branch contains the merged changes from PRs #24, #25 and #27, including the exact tips of all seven WP05–WP11 feature branches. PR #23 supplies the shared `nidhi-care` baseline. PR #26 was still open at the audit baseline and required synchronization with the combined browser suite. [Baseline V4 checks](https://github.com/nandha3d/loanapp/actions/runs/47822652898) passed on `334b9f33`.

## Customer workflow coverage

| Area | Implemented at the audit baseline | Remaining completion evidence |
| --- | --- | --- |
| Provisioning | Local workspace deployment profile and tenant gate | Developer registry and isolated target setup are in [PR #26](https://github.com/nandha3d/loanapp/pull/26). Verify the first administrator invitation, authenticator enrollment and access to the prepared customer instance. |
| Staff and company | Staff register, authority management, company profile, branch creation and password changes | Exercise delivery and acceptance of a customer staff invitation. Add customer authenticator enrollment and recovery. |
| Members and shares | Membership and KYC application, approval API, share request and registers | Add customer-side membership approval, member detail and nominee management. Verify share receipt, allotment, certificate, transfers and dividend handling in customer routes. |
| FD and RD | Deposit quote, application, account and settlement registers | Add customer approvals, funding, contribution/reversal, maturity settlement, renewal and payout actions. Verify posting and balances using the application. |
| Secured lending | Loan quote, loan register and checker funding UI | Expose terms review, sanctioning, settlement and collateral release in the customer workflow. Verify maker/checker independence on those actions. |
| Collection and teller | Collection quote, printable receipt view, teller session and day-close preview | Add collection posting, verified digital confirmation, reversal, cheque transitions, and actual teller closing and reopening controls. |
| Accounting and banking | Trial balance, period and payout registers, Tally manifest creation | Offer actual payout and Tally artifacts. Verify payout preparation through reconciliation, returns, and historical accounting reports. |
| Governance and reporting | Approval and exception register, statutory inputs and compliance view | Provide transaction review actions, report generation and downloadable as-of output. The existing report catalogue lists available report types. |

The reviewed integration browser run proves page rendering and scoped API reads for the customer modules. Existing engineering sandbox tests separately exercise several ledger transactions. Each remaining customer journey requires an authorized browser action and its resulting persisted state before the release branch merge.
