# Open defects and verification gaps

The synthetic harness exits successfully for registered gaps and skips. They remain open.

| Evidence | Owner and required action |
| --- | --- |
| MM-GAP-001 in two suites | Finance must confirm whether direct branch-cash disbursement requires separate approval. Preserve existing semantics pending review. |
| RISK-GAP-003 | Lending must verify write-off exclusion from active collection lists. |
| CRON-GAP-001 | Operations must verify reminder idempotency across duplicate runs. |
| PROVIDER-GAP-001 in two suites | Payments needs isolated provider adapters for mandate presentation and its cron. |
| PAY-GAP-005 | Payments must resolve the posting actor for signed success notifications and retest replay. |
| AUTH-012 | Check disabled modules across all endpoints. New checks cover selected Chit and vehicle routes. |
| CUST-006 | Confirm identity duplicate policy and test approved KYC behavior. |
| LOAN-001 and LOAN-014 skipped cases | Exercise package creation through a real web session and verify editing restrictions after financial activity. |
| GPS | Tenant windows are not individual rosters. Acquisition stops on expiry without renewed permission. Legacy unowned batches stay quarantined. The queue caps at 1,000 and can discard oldest points. No historic duty labels were rewritten. Confirm retention, accuracy, alert escalation and device behavior. |
| Mail | The old workflow contained a plaintext credential. Removing it leaves history intact. Mail administrator must rotate it before rollout. |

See the [review matrix](IMPLEMENTATION_REPORT.md) for other incomplete acceptance scenarios. No live provider, production scheduler or device results are inferred from these tests.
