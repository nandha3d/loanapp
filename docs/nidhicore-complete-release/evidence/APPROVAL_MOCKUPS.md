# NidhiCore release approval mockups

**Unsigned synthetic examples for reviewer use.** Complete the sign-off fields using the actual legal entity, product versions, deployment and provider. Keep signed documents in the restricted evidence store and record their references in the acceptance register.

## AC-GL-001-02 · Posting matrix review

Section 128 of the Companies Act requires accrual-based double-entry books, including transactions at branches. The account selection, recognition dates, contra accounts and reconciliation controls below are proposed review inputs. [Companies Act, 2013, §128](https://www.indiacode.nic.in/bitstream/123456789/2114/5/A2013-18.pdf#page=85)

The current synthetic matrix is `nidhi-sandbox-v1`, SHA-256 `47e8d0f8eda715a65f79aa74dc34c60a1e73ed484e1cc0f3f653e1505bf663d5`. Its sample loan repayment journal uses branch cash and the synthetic digital flow links the statement separately. Review the proposed digital bank account treatment below against the actual ledger and select the mapping to approve. [Matrix configuration](../../../lib/nidhi/activation.ts#L46) · [Posting rules](../../../lib/accounting/nidhiPostingPlan.ts#L16)

| Synthetic event | Debit | Credit | Evidence to reconcile |
|---|---|---|---|
| FD funding, ₹100,000 | Bank ₹100,000 | FD principal payable ₹100,000 | Member, contract, approved matrix version and matched statement line |
| FD interest accrual, ₹8,021.92 | Deposit interest expense ₹8,021.92 | Deposit interest payable ₹8,021.92 | Approved terms, accrual date and calculation trace |
| Loan repayment, ₹1,000 | Bank ₹1,000 | Loan principal receivable ₹900 and loan interest ₹100 | Exact approved allocation, matched bank credit, receipt and instalment entries |
| Return of the ₹1,000 loan repayment | Original principal and interest accounts at the original amounts | Bank ₹1,000 | Independent reversal approval, original receipt and matched bank debit |

Reviewer checks every posting family against the configured chart and the approved accounting policy. Verify that an absent mapping blocks posting and that product activation requires approval of the exact mapping version.

Approval record fields: legal entity/CIN, product and effective date, mapping version and SHA-256, accounting account IDs, exceptions, CA name and registration number, signature, date and evidence reference. **Status: awaiting CA approval.**

## AC-INT-001-01 · Interest method review

Review deposit terms against Rule 13 and loan terms against Rule 16, including the reducing-balance basis, rate ceiling and class disclosure. Apply the effective amendments and current RBI reference that the reviewer determines apply to the entity. [Official Gazette reproduction of the Nidhi Rules, 2014](https://thc.nic.in/Central%20Governmental%20Rules/Nidhi%20Rules%2C2014.pdf#page=7) · [MCA Gazette notice for the 2022 amendment](https://www.mca.gov.in/bin/dms/getdocument?mds=LTZyclKMNK0LX6JwM%252BaPeA%253D%253D&type=open#page=6)

| Synthetic calculation | Inputs and convention | Expected result |
|---|---|---|
| FD simple interest | ₹100,000 × 8% × 366 ÷ 365, 1 Jan 2024 through 1 Jan 2025, final rounding to paise | ₹8,021.92 |
| FD quarterly compounding | Same principal and annual rate. Apply Actual/365 over 91, 91, 92 and 92 days on each successive balance | ₹8,266.48 |
| FD month-end maturity | One month from 31 Jan, preserve month-end in the contract | 29 Feb 2024 and 28 Feb 2025 |
| Loan reducing balance | ₹100,000, seven monthly installments, 14.75% annual fixture rate. Initial interest is opening balance × 14.75 ÷ 1,200, rounded half-up to paise. | ₹1,229.17 first interest component. Final principal ₹0.00. |

The rates and day-count convention above are test inputs. The CA must review applicable caps, compounding and payout timing, value dates, rounding points and mode, RD installment and maturity examples, loan principal and interest schedules, early closure and effective-dated revisions. Check the worked output against the exact policy version. [Executable worked FD examples](../../../tests/nidhiWp15GlInt.test.ts#L48)

Approval record fields: legal entity/CIN, reviewed product and formula versions, effective dates and rate sources, trace hashes, exceptions, CA name and registration number, signature, date and evidence reference. **Status: awaiting CA approval.**

## AC-PORT-004-01 and AC-PORT-004-02 · Provider and legal review

Identify the approved channel, provider, merchant entity, contract and applicable settlement, dispute and refund responsibilities. Legal and the provider must confirm applicability and the terms of the actual integration. [RBI Master Direction on Payment Aggregators](https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=12896)

| Provider UAT case | Required business result |
|---|---|
| Missing or invalid approval, unmatched member/account or amount | Reject initiation. Preserve the existing balance and receipt register. |
| Declined, timed out or unknown | Treat explicit failure and pending reconciliation as distinct states. Issue no receipt. Reconcile unknown status before allowing a retry. |
| Confirmed settlement and duplicate delivery | Bind provider event and independent matched bank line to the original intent. Issue one receipt and journal. |
| Confirmed return or reversal | Match the bank debit to the approved reversal. Append one compensating journal and retain the original reference. |

Approval record fields: provider and environment, legal signatory, merchant scope, integration version, approved channels, evidence IDs for each case, signatories, dates and conditions. **Status: awaiting provider selection, legal approval and witnessed provider UAT.**

## AC-PLT-005-02 · Recovery objectives review

Example targets for discussion are RPO of 15 minutes and RTO of 60 minutes. Select targets based on the business impact, backup cadence and staffing. RPO measures tolerated data loss. RTO measures tolerated elapsed time to restore verified service. [NIST SP 800-34 Rev. 1](https://csrc.nist.gov/pubs/sp/800/34/r1/upd1/final)

The hosted synthetic rehearsal measured RPO of 2.372 seconds and RTO of 18.082 seconds. Review backup frequency, off-host retention and key recovery before committing to service-wide targets. [Hosted recovery rehearsal](HOSTED_RECOVERY_REHEARSAL.md)

Approval record fields: business owner, infrastructure owner, approved RPO and RTO, covered environments, backup frequency and retention, alert recipient, encryption key custody, drill result references, exceptions and due dates, signatures and approval date. **Status: awaiting owner and infrastructure approval.**
