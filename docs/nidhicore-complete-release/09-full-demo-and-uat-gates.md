# Complete interactive demo and UAT acceptance

Use this alongside `04-demo-release-test-checklist.md` (D0/D1 baseline) and all original PRD criteria. All checkboxes initially open. Demonstrate real application behavior with fictional records; screenshots alone do not establish transactions. Do not perform real transfers. For each financial test capture pre/post persisted state, independently calculated expected amount, exact journal legs, audit/approval and rejected-action no-side-effect evidence.

| Journey | Must demonstrate in hosted sandbox | Negative gate |
|---|---|---|
| B01 | Hosted provisioning, named invite, password, MFA/expiry and revocation | Other tenant and engineering routes denied |
| B02 | Company/branch/staff lifecycle and role-scoped context | Invalid branch activation, stale grants, self-approval denied |
| B03 | Member application, duplicate/KYC/nominee, approval and exit | Ineligible applicant, outstanding obligations denied |
| B04 | Shares subscription/allotment/transfer/dividend/redemption | Double allotment/payout and invalid refund denied |
| B05 | Initial deposit terms, quote, application, approval and cleared funding | Retired scheme, stale quote, ineligible funding denied |
| B06 | RD instalments, missed payment, reversal and accrual correction | Replayed or unauthorized receipt leaves no new event |
| B07 | FD/RD maturity, premature settlement, renewal and approved claims | Lien/disputed claim without approval blocked |
| B08 | Gold appraisal/pledge, custody transfer, quote and sanction | Excess LTV/double pledge/ineligible collateral denied |
| B09 | Funding, repayment, payoff and release; property and FD lien | Duplicate funding and premature collateral release denied |
| B10 | Cash/digital simulated collection, receipt, reversal and handover | Invalid bank evidence or duplicate posting denied |
| B11 | Vault/drawer movement, teller session, cheque receive/present/clear/return | Wrong role, duplicate cash movement denied |
| B12 | Denomination count, variance approval, close and reopen | Posting on closed day or unapproved variance denied |
| B13 | Synthetic bank import, reconciliation, batch payout/return/retry, Tally and ledger period | Unmatched bank line or ambiguous payout cannot settle/retry |
| B14 | Rule evidence, versioned decisions, approval inbox, all applicable statutory negative contracts | Unresolved evidence, same maker/checker and stale intent denied |
| B15 | Historical reports, member/deposit statements, trial balance, P&L and balance sheet | Later reversal must not change prior-date report; cross-branch export denied |
| B16 | Existing engineering sandbox and ordinary microlending regressions | No cross-edition data/session leakage |
| X01 | Optional savings lifecycle | Withdraw exceeding approved balance denied |
| X02 | Optional member portal/app, own statement and grievance | Other member data denied; no live payment |
| X03 | Backup restore, synthetic reset, audit and incident drill | Wrong database and live endpoints denied |

## Demo data and handover

- Seed a fictional company, one or more fictional branches (not legally active real branches), independent named maker/checker/teller/viewer accounts, KYC placeholders, shares, approved synthetic rates, FD/RD, collateral, loans, bank lines, cash and matching ledger balances. No real Aadhaar/PAN, bank numbers, contact details or external customer files. Use synthetic account identifiers. All demo documents watermarked.
- Provide guided journey order: dashboard → members → shares → deposits → gold/property/FD lien loans → collections → teller → accounting → compliance → historical reports. Show optional savings/mobile only if X01/X02 passed. Keep separate demo account roles, never share superadmin or platform Developer access. Client receives secure time-limited invitation, not password in docs.
- Verify responsive desktop/mobile, supported locales, network/error states and permissions on every visible action. Reconcile opening data and reset with operator-only access. Document unsupported workflows without pretending they are complete.

## Final release signoff (complete before sharing external access)

| Item | Evidence / decision |
|---|---|
| Exact build SHA and CI run | Pending |
| Approved scope and exclusions | Pending |
| 129 original story traceability and detailed 258 criteria | Pending |
| D0 and all applicable D1/D2 journeys | Pending |
| Independent financial calculations and reconciliation | Pending |
| Security/tenant isolation, restore and reset | Pending |
| Owner and QA approval | Pending |
| Actual HTTPS URL and issued invite | Pending — not created by this document |
| Production execution disabled | Must remain true |

Formal UAT and production require independent client/legal/accounting approval and live provider, migration and security gates. A passed interactive demo does not authorize real transactions.
