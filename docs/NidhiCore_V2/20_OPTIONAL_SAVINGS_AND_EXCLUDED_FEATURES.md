# 20 — Optional member savings product and prohibited/out-of-scope feature register

Separate commercial and regulatory approval. P2. Prior customer scope explicitly excludes savings/current accounts. Market observation V1,V2,V3,V5,V6: member savings often advertised, but that does not make it mandatory. Do not implement until client requests and signs approved policy.

## Savings design if approved

1. Verify Rule 13(4): maximum savings balance qualifying for interest ₹1 lakh at any point, rate no more than two percentage points above savings-bank rate of nationalised banks. This is interest-eligible balance, not automatically a legal maximum account balance. CS/CA must specify benchmark bank/rate source, effective dates, daily interest base/credit frequency, treatment above cap, aggregate/account interpretation, tax, cash and withdrawal restrictions. Rule 7 minimum shareholding exception for savings/RD must be checked for client status. No invented standard-bank interest rate.
2. Add savings product family only after approved architecture decision; reuse deposit liability ledger, CIF, teller, bank reconciliation, document and rule services. Avoid repurposing FD maturity or RD schedule. Account lifecycle open/active/restricted/closure with deposits, withdrawals, interest and claims; no overdraft or negative balance. Approval for withdrawals based on signed policy, no peer transfer or checking account. Account quote checks member, share, deposit capacity, funds and restrictions; transaction lock prevents concurrent withdrawals over available amount. Ledger posts Dr cash/bank Cr savings on verified deposit; reverse on approved withdrawal. Interest uses separate eligible balance and signed versioned benchmark.
3. Provide statement/passbook and approved account documents, daily balances, interest accrual/credit, exception reports, reconciliation and branch scope. Include savings liabilities in applicable NOF/deposit capacity and reserve computation. Member portal read-only unless authorized; no card, ATM or payment account claims.
4. Acceptance: balances ₹99,999, ₹100,000, ₹100,001 use approved interest eligibility; benchmark rate update and prior accrual; concurrent withdrawal, inactive member, deceased case, insufficient funds, duplicate receipt and interest job. No effect on FD/RD or prior reports when flag disabled.

## Explicit exclusions

- Current accounts, unrestricted unsecured loans, deposits from non-members, public solicitation and brokerage/incentives for mobilizing deposits or granting loans; prohibited in ordinary Nidhi regime (Rule 6/15). Do not clone advertised competitor modules. Disable member asset repledge and borrowing for on-lending; require verified legal basis for any exception, never admin override.
- General payment wallets, ATM/debit cards, direct NEFT/IMPS/UPI network issuance, recharge/bill pay and SFB/CBS licensing not customer scope. Bank-specific payout integration and authorized collections remain distinct.
- Separate chit fund, vehicle hire purchase and other products excluded. Rosca stays separate.
- Payroll, full HR, physical stationery logistics beyond approved serial register, locker business, bureau integrations, advanced analytics not necessary for pilot. Locker provision has special legal restrictions; if ever requested, separate legal/product spec.

Gate: separate signed scope, statutory and product approval, migration/accounting impact review, test evidence. This document is not permission to turn on savings or any excluded functionality.
