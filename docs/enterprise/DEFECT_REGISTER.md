# Enterprise regression register

The first run at 35a8eb3b recorded seven known-gap results and four skipped scenarios. These scenarios now run as assertions. The strict gate covers the enterprise suite. The remaining acceptance work below still applies.

| Previous result | Implemented behavior and test scope | Further validation |
| --- | --- | --- |
| MM-GAP-001 twice | Independent approval for opted-in branch cash. Concurrent approval produces one disbursement and a balanced premium journal. | Finance sign-off. Agent and hire-purchase flows retain existing rules. |
| RISK-GAP-003 | Authorized independent loss classification records provision and history. Active collection and allocation exclude written-off loans. | Review reports with finance. The receivable remains and classification makes no GL charge-off. |
| CRON-GAP-001 | Workers claim a reminder per tenant, installment and due day before sending. | Monitor provider delivery and recovery after a worker interruption. |
| PROVIDER-GAP-001 twice | Manual and scheduled NACH use simulated provider responses and reserve presentations before dispatch. | Reconcile uncertain submissions with the provider before any retry. |
| PAY-GAP-005 | Signed capture verifies tenant, order, amount and payment. Staff attribution, settlement and receipt commit together. Replays and delayed failure leave posted amounts intact. | Sandbox settlement, mismatches and operational review. Authorized staff can review scoped NACH exceptions from Loans on mobile. Verify against provider records. |
| AUTH-012 | Shared mobile business context rechecks active branch and subscription. Recovery routes remain available. | Complete route and role matrix review. |
| CUST-006 | Opt-in v1 enrollment compares normalized PAN and Aadhaar across branches within the tenant and module. | Import and editing parity, large tenant performance. |
| LOAN-001 and LOAN-014 | Package origination checks admin and agent outcomes. Rescheduling after payment returns conflict. | Browser and device acceptance. |

## Operational follow-up

- Review quarantined legacy uploads manually. Older clients without a loan version cannot detect stale schedules. Test offline replay and reassignment on devices.
- GPS pauses at 1,000 queued points. Verify permission expiry, overnight duty and recovery on devices. Individual rosters, retention approval and background delivery remain open.
- Review legacy bank custody without maker evidence. Verify partner changes beyond audited dealer and broker renames, and assignment to another staff member before broadening Auto Finance access.
- Rotate the former workflow SMTP password. Its removal leaves repository history intact.

See the [review matrix](IMPLEMENTATION_REPORT.md) for remaining acceptance work.
