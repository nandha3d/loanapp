# Developer 2 service and migration handoff

Contract snapshot is PR #8 implementation commit `237033b5cd643fa3a84830a2c0e92c42b1d1e724`. PRs #4–#8 are open. The source references describe the reviewed stack. Activation requires the separate client, CA, CS and legal approvals.

## Shared service contracts

Resolve `NidhiPolicyActor` from authenticated tenant, app type, active branch, user and current role. Internal services use the current appointment and branch grant. HTTP input supplies identifiers and request data. Authoritative amounts, dates, balances, policy facts and ledger mappings come from scoped server sources.

| Workflow | Authoritative entry points and invariants |
|---|---|
| Membership | `lib/nidhi/membership/members.ts` owns `requireNidhiMember(tx, actor, memberProfileId)`, `submitNidhiMembership` and `approveNidhiMembership`. Use the existing `Customer` ID for CIF and `NidhiMemberProfile.id` for the member. Current verified KYC, membership approval and nominee verification are distinct. `nominees.ts` stores effective-dated, separately verified revisions. |
| Shares and deposit eligibility | `currentNidhiShareTerms(tx, actor)` resolves independently approved terms. `nidhiMemberShareCount` projects shares from posted, unreversed register events. `requireNidhiDepositShareEligibility(tx, actor, memberId, 'FD' or 'RD')` returns the member, current share count and terms ID. Lending must apply its separately approved share rule. `shares.ts` owns subscription and issuance. Bank receipt credits pending subscription, and allotment moves the same amount into equity and writes the certificate range and register. |
| Effective deposit product | `lib/nidhi/deposits/products.ts` owns `currentNidhiDepositLimits`, `quoteNidhiDepositInTx(tx, actor, productCode, input)`, and the maker/checker functions for limits and product publication. Quote input is an India calendar opening date, tenure months and decimal principal or contribution string. The result contains kind, immutable version ID, canonical terms, quote and quote hash. One effective approved version must match in the actor's branch. The sandbox returns gross projection with unresolved tax and net fields unset. |
| FD and RD accounts | `lib/nidhi/deposits/accounts.ts` owns `applyNidhiDepositAccount`, `approveNidhiDepositAccount`, `scopedDepositAccount(tx, actor, id)`, `contractedDepositQuote(account)` and `fundNidhiFixedDeposit`. Use the contracted quote for existing obligations and the current product quote for new accounts. The account starts at `approval_pending`, enters `funding_pending` after independent approval, and becomes `active` on the first valid posted receipt. FD funding requires matched bank evidence. Principal is the sum of unreversed contribution events. |
| Recurring contributions | `lib/nidhi/deposits/recurring.ts` owns `quoteNidhiRecurringReceipt(actor, input)` and `postNidhiRecurringReceipt(actor, matrix, input, decisionId)`. Input is `{ accountId, requestKey, valueDate, amount, mode: 'BRANCH_CASH' }`. The quote returns the posting draft and ordered installment allocations. Intent binds date, mode, amount and allocation. The posting transaction rechecks availability, eligibility, scope, capacity and the exact decision. Finance allocations, contribution and ledger event commit together. Card, bank and field RD settlement require separately approved adapters. |
| Accrual and corrections | `lib/nidhi/deposits/accrual.ts` owns `quoteNidhiDepositAccrual` and `postNidhiDepositAccrual` using original terms and posted value dates. Reuse `postNidhiSandboxEventInTx`, `reverseNidhiSandboxEventInTx`, `nidhiPostingIntentRef` and `nidhiReversalIntentRef` in `lib/accounting/nidhiLedger.ts`. A maker records the exact intent in the policy store. The checker revalidates that intent and current authority inside the transaction. The ledger owns journal, bank evidence, cash and outbox entries. Use the event ID for downstream deduplication. |

The public Nidhi routes in this snapshot are scoped reads for members, deposits and RD schedules. The posting wrappers open their own transaction. For unified collections, agree on a caller-owned `InTx` contract that reuses the same allocation and validation before composing contribution, teller and shared ledger writes. Nested service transactions can break atomicity.

## Review and migration sequence

The three prior PR #4 conversations were resolved. Its reviewed commit `ca484176` passed eight migrated ledger tests and reported zero schema drift. The stacked commit `237033b5` passed 13 tests and all seven additive migrations. The Vercel preview check still reports a failure separately from GitHub Actions. Independent approval must come from an authorized reviewer other than the PR author.

| PR | Current base at review | Planned integration order |
|---|---|---|
| #4 | `nidhi-care` | Foundation |
| #5 | `feature/nidhi-financial-foundation` | Membership and shares |
| #6 | `feature/nidhi-members-shares` | Deposit master |
| #7 | `feature/nidhi-deposit-master` | Fixed deposits |
| #8 | `feature/nidhi-fixed-deposits` | Recurring deposits |

After the previous PR lands, retarget only the next PR to the updated `nidhi-care`. Preserve merged ancestry and leave the parent branch available until its child is retargeted. Verify the new base diff, independent review and PR checks. Wait for the `Nidhi integration checks` run on that exact merge SHA before proceeding.

Developer 1 remains the primary owner of `prisma/schema.prisma` and migrations. Keep `20261203170000_nidhi_policy_governance`, `20261204110000_nidhi_financial_ledger`, `20261204120000_nidhi_outbox_claims`, `20261204130000_nidhi_members_shares`, `20261204140000_nidhi_deposit_products`, `20261204150000_nidhi_deposit_accounts` and `20261204160000_nidhi_recurring_installments` in order. Once the stack lands, synchronize `feat/nidhi-v2-developer2` from the integrated branch. Reuse the current member, share, deposit, contribution and ledger relations. Preserve the reviewed `sourceRegister` array and coordinate a separately typed, effective-dated parameter record for Developer 2. Agree on the next migration owner and filename before adding DDL. Run the migration and trigger check on disposable MySQL before merge.

## Findings and release dependencies

- On freshly migrated EnvKit MySQL, the original stack permitted a ₹100 subscription reversal after allotment while keeping 10 eligible shares and leaving a negative ₹100 pending-subscription balance. Return of paid-in funds must reject while the dependent allotment remains in effect. Share cancellation and exit still need an independently reviewed check of all active obligations.
- The original stack accepted a second ₹100 receipt dated before an already posted RD cutoff. The existing accrual remained ₹0.06. The recomputed value for the corrected ₹200 balance is ₹0.11. Reject the receipt pending a compensating accrual workflow. A reversed accrual also retains its original account-and-cutoff identity, which the later correction contract must address.
- The later settlement work requires signed maturity and early closure examples, lien and beneficiary contracts, tax and account mappings, a client bank format and duplicate-safe acceptance in the customer's Tally sandbox. Reuse `lib/accounting/tallyExport.ts` for approved posted entries. Keep maturity forecasts, obligations, attempts and bank confirmation distinct. A failed or unknown bank response leaves the liability outstanding.
- Share transfers, exit and dividends require complete obligation checks, signed share rules, board and CS evidence, tax handling and separate authorization. Staff transaction screens use the existing web templates, theme variables and all six locales. Defer additional Flutter functionality until the web workflows are complete.
