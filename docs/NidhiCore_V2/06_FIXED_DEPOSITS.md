# 06 — Fixed deposit account lifecycle

**Depends on:** 03–05. **Output:** FD opening, interest, certificates, maturity and closure.

## Implementation sequence

1. Add `DepositAccount` (FD/RD type, CIF/member, branch, product version, opening/value date, contractual maturity, original principal, ledger-derived balance, interest/payout terms, nominee/joint holder, status, legacy ID), `DepositContribution`, `DepositInterestAccrual`, `DepositInterestAdjustment`, `DepositClosure`, `DepositRenewal`, `DepositLien`. Each entry is scoped to company and appType. Use unique account numbers and immutable contract snapshots. States DRAFT -> APPROVAL_PENDING -> FUNDING_PENDING -> ACTIVE -> MATURED -> SETTLEMENT_PENDING -> CLOSED; separate rejected/cancelled unfunded state. Hold/lien is independent flag, not a replacement for status.
2. Account opening validates member and share eligibility, policy version, term/rate, deposit capacity, verified deposit application/disclosures, introduction, bank and nominee data; quote on server. Obtain approval where required. Activate only on verified funding; post deposit liability in same transaction; no phantom account balance while funds pending. Do not accept arbitrary FD instalments/top-ups: FD normally one lump sum; additional deposits become separate accounts unless legally approved product structure and signed rules. Field FD acceptance remains gated (09).
3. Generate approved deposit receipt/certificate, terms, rate, date, maturity, holder/nominee details, unique serial, branch and legal entity identity; show not government/RBI guaranteed and not insured as applicable. Use approved Rule 12 template/application fields and timelines. Distinguish deposit receipt/certificate from collection acknowledgment. Provide downloadable member statement/passbook and receipt delivery log with privacy-safe links.
4. Daily or scheduled accrual job uses product snapshot, period key and last posted date; never accrues same interval twice. Distinguish monthly payment payable and cumulative FD capitalization. Backdated authorized changes trigger compensating calculation, not mutation of posted amounts. Maturity job identifies principal and due interest, transfers to matured liability as approved, creates payout request, keeps unresolved liabilities visible. Record unclaimed maturity; never mark closed on bank file export alone.
5. Closure quote uses actual value date, already-paid interest, applicable elapsed-term approved rate table, tax and lien. Ordinary request before 3 months denied; after 3 months and up to 6 months no interest, after that use signed Rule 13 elapsed-term rate minus 2 percentage points. Boundary dates and previously paid excess interest recovery need signed examples. Death exception routes to verified nominee/survivor/legal heir and special interest rule. Validate liens and obligations, not arbitrary denial of lawful death settlement. Approve and freeze quote; revalidate before payout; if date or balances changed require requote. Pay only verified beneficiary via approved mode, post reversal/adjustments and close on confirmation. Renewal creates new account/version and explicit transfer rather than altering original contract.
6. Implement server commands and web/mobile flows: account list/detail, create/preview/approve/fund, statement, accrual history, maturity queue, closure quote/submit/approve/settle, renewal quote and lien visibility. APIs under `/api/v1/nidhi/deposits` with type filters and command endpoints, no generic balance edits.

## Acceptance scenarios

- Duplicate funding reference and repeated job cause one liability and one accrual. Concurrent deposit acceptance exceeding capacity is denied.
- Synthetic 12-month ₹100000 FD at 10.25% equal monthly simple payout: ₹10250 gross across all periods; no month duplication; exact reconciliation after final payout.
- 2-month ordinary closure blocked; 4-month request yields zero earned interest before adjustment of previously paid interest; 8-month case follows signed elapsed-rate table. Death exception verified separately. 6-month exact boundary held pending sign-off if unspecified.
- Matured account still outstanding if bank failure; retry without duplicate funds. Closure with active lien cannot bypass approved release/offset workflow. Renewal and payout cannot both consume same balance.

## Gate

Signed FD lifecycle/golden calculation/receipt fixtures and end-to-end verified accounting across create, payout, maturity and reversal. No live deposit acceptance until go-live.
