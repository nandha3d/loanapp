# Screen-by-screen wireframes

These are functional text wireframes. Values are synthetic design examples; real UI reads server facts. See [interactive HTML reference](ui-prototype.html) for a local illustration. Implementation must extend existing routes/components, not ship the prototype as a live app.

## S01 — Role dashboard
```
[NidhiCore]  Chennai HO | Business date | Maker | Client demo
Welcome, Operations Maker                   [New member] [New deposit] [New loan]
[Members] [Deposits] [Outstanding loans] [Cash position]  (authorized actual values)
MY TASKS               ACTION NEEDED                   RECENT BUSINESS
Returned requests      Compliance blockers             Application reference
Ready to execute        Expiring approvals              Receipt / status
[Open my tasks]         [Resolve / contact owner]       [Inspect]
```
Maker sees own tasks, Checker sees review queue, Teller sees cash/session, Viewer sees authorized summaries. Empty/error/loading states distinct.

## S02 — Member onboarding wizard
```
Members & KYC > New member                              Draft
1 Personal details → 2 KYC → 3 Nominee → 4 Review
Name | DOB | Phone | Address | permitted applicant type
KYC document type | [Upload] | scan status | duplicate matches
Nominee details [add] (if required / allowed)
                         Eligibility: current facts + human checks
[Save draft] [Back] [Submit for review]
```
Do not imply membership activation on candidate creation. If separate KYC/nominee/admission approval stages are required, show progress and CTA for each; link same member case and automatically create next eligible task. Checker reviews document bytes and duplicate details. On actual admission show member number and next action Share subscription.

## S03 — Member 360 / share subscription
```
Member MBR-...   Active    [New deposit] [New loan] [Subscribe shares]
Profile | KYC | Nominees | Shares | Deposits | Loans | Activity
Shares: current holdings / approved terms / subscription amount
Number of shares [ ] × approved face value (read-only) = amount
Payment evidence [choose permitted source]    [Submit for approval]
```
Certificate only after actual allotment; pending payment shown separately. Member-level claims/exit use linked obligations.

## S04 — FD/RD new application
```
Deposits & Maturity > New Fixed Deposit                  Draft
Member [search name / member no.]         Scheme [approved scheme]
Amount ₹ [10,000]                       Tenure [per scheme]
Nominee / payout preference [if applicable]
QUOTE                     COMPLIANCE CHECKS
Rate / maturity / interest / version    Active membership — actual result
Expires at (server)                     Deposit capacity — actual result
                                        Supporting proof — [upload]
[Save draft] [Refresh quote] [Submit for approval]
```
RD shows instalment and schedule from canonical quote; savings shows approved product and limits, if enabled. On approved account show Funding pending; action link to S06. No decision ID. Distinct settlement/renewal screen shows original contract, liens, tax, quote and exact payout.

## S05 — New secured loan
```
Secured Lending > New loan   1 Member → 2 Security → 3 Quote → 4 Review
Member [search]   Security [Gold / Property / FD lien if offered]
[Choose existing verified collateral] or [New appraisal]
Requested amount | term | approved lending terms
Quote: eligible amount, rate, reducing-balance schedule, fees, expiry
Compliance: exposure / LTV / policy / custody / proof (actual results)
[Save draft] [Submit for sanction]
```
Gold appraisal: net/gross weights, purity, valuation basis, appraiser, packet/custody and proof; property/FD lien fields differ. Sanction is not funding. Separate disbursement task with matching settlement, permitted role and approved payload; show receipt/ledger after execution. Reschedule displays before/after and immutable version.

## S06 — Funding / collection / settlement
```
FD account or Loan or Receipt reference           Authorized stage / Funding pending
Amount due | approved amount | value date | member | branch
Payment mode [permitted modes]   [Select matching bank line / active teller session]
Allocation preview | settlement reference | available balance
[Review and post simulated transaction]  (only authorized role)
After commit: Posted • receipt reference • [View receipt] [View accounting]
```
Only show supported canonical channels. Never create money on a quote, authorization, bank import or failed payment. Show clear mismatch reason and retry; no unreviewed payload changes. Separate review of reversals, payout, clearance and transfer where required.

## S07 — Unified tasks
```
My Tasks & Approvals                 [branch] [type] [date] [search]
My Tasks | Awaiting review | Returned | Ready to execute | Completed | Exceptions
Type | Business reference | Member | Amount | Stage | Maker | Age | Next action
New FD   FD-...   Ananya    10,000    Awaiting review   ...    ...   [Review]
```
Maker sees own returns; Checker sees only eligible independent work; Teller authorized cash task. Legacy and new entries dedup by canonical linkage, no double approval. Detail deep link preserves branch and originating record.

## S08 — Checker review detail
```
Review fixed deposit    FD-...                     Awaiting review
Maker | branch | submitted time | immutable revision | quote expiry
Business summary: member, scheme, amount, interest and maturity
Checks: machine results, required human reviews, current freshness
Evidence: [Open authorized document] [record verification result]
Changed fields / prior versions / relevant financial preview
Remarks [ ]                         [Return] [Reject] [Approve stage]
```
No manual finalize after approval. Backend creates authorized next stage only if ALLOW and all review gates pass; if evidence incomplete return with reason. Authorization display states exact stage. Posted state waits for canonical event. Recheck on execution.

## S09 — Compliance administration (advanced)
```
Compliance Administration   [Current policy] [Create revision]
Overview | Policies | Evidence | Statutory inputs | Reports | Governance & Audit
Current version / dates / status / provenance / next review
[Inspect] -> read-only policy details + rule definitions + official sources
New revision: entity from context, dates, reviewed catalogue [select], [Upload signed file]
[Submit revision for independent review]
```
Policy and statutory forms no arbitrary rule strings, default fake hash or broken links. Statutory proposal shows actual source documents, approved reserve date and reconciled financial facts; CA/CS proof distinguished from synthetic training. Advanced raw identifiers remain inspectable, not input. Decision detail drawer one instance; human refs; clear unknown legacy history. See [policy repair](06-policy-and-demo-data.md).

## S10 — Cash counter / end of day
```
Teller & Day-End  Session open | business date | branch | drawer
Opening cash | receipts | payments | transfers | expected cash
[Record collection] [Cash transfer] [Count cash]
Counted amount / denomination where supported | variance | explanation
[Submit day close] -> checker review -> actual close
```
Closed periods and sessions block postings. Reopen separate approved action with audit history.

## S11 — Reports / accounting / recovery
```
Accounting & Tally   date / scope / basis     [Export permitted report]
Trial balance | P&L | Balance sheet | Cash/bank | Vouchers | Reconciliation
Account | opening | movement | closing | [Inspect entries]
Voucher: accounts, debit/credit, narration, evidence; [Submit for approval]
```
Recovery list shows arrears/NPA as-of date, follow-up, proposed actions; OTS/write-off separate reviewed financial effects. Report drill-down preserves scope/date and totals.

## S12 — Company / staff / member portal
Company setup checklist (legal status, branch, authority, approved products, policy, statutory facts, accounting periods). Branch wizard creates planned branch only; activation independently gated. Staff role/financial grant screens separate role and scope, MFA and expiry. Member portal shows own accounts only, opt-in statements and permitted requests; payment remains simulated/pending unless actual approved canonical posting. Read-only demo displays allowed read-only paths and disables mutation.
