# 06. Bank accounts & accounting configuration — PRD

**Phase 2 | P0 | 15 December 2026**  
**Baseline:** `ed08103a4d3b426580383de2ca8766031a3a3755` · Proposed requirements; not freshly tested.

## 1. Objective and baseline
Prepare the financial infrastructure for all later deposits, loans, shares and collections. The earlier sandbox readiness row showed Bank 2, COA 17/17 and Period open; this proves displayed configuration, not reconciliation or active teller readiness. Earlier WP20 reported migrated tests; vault/settlement and local financial assertions remain to be verified. Preserve canonical posting and existing sandbox evidence. See [original chapter](source_baseline/06_bank_accounts_and_accounting_configuration.md).

**Existing navigation:** Accounting & Tally → Bank & Tally / Combined bank debit (synthetic statements), Chart of Accounts, Vouchers & Close, Trial Balance; Teller & Day-End. **Proposed entry:** Company Setup → Financial Infrastructure, with Bank & Settlement subtab replacing misleading Combined bank debit naming. Keep route aliases and authorization for existing links.

**Dependencies:** Approved legal identity, actual allowed company/branch scope, independent finance authority, approved business date/calendar, bank ownership and opening evidence. Phase 1 reserve investments are separate from ordinary operational cash/bank accounts. Actual deposit or loan execution requires later product policy and scheme prerequisites; use approved isolated synthetic fixtures for end-to-end verification, not a bypass.

## 2. Screen-level UI/UX
| Screen | Layout and fields | Role-specific actions |
|---|---|---|
| P2-S08 — Bank account registry | Account alias, masked number, bank/branch, account type, currency, owner/company scope, ledger mapping, approval/effective status, statement reconciliation summary. Detail evidence and history. | Finance Maker Add/Propose revision; Checker review; authorized retire after obligations resolved. No secret full account in list or logs. |
| P2-S09 — COA & opening balance setup | Required mapping coverage by transaction role; account type, code, scope and mapping revision. Opening snapshot wizard: cutover date, source file, trial balance, subledger comparison, differences, review. | Propose mapping, import draft, validate, compare, submit; independent review; authorized post once. Explicit no-opening-balance option only for verified zero fixture. |
| P2-S10 — Calendar & ledger period | Fiscal year, business date, working days and holidays, period list with start/end/status, held days and closing history. | Propose calendar/period changes, independently review, authorized open/close/reopen per policy; show blocked posting dates. |
| P2-S11 — Bank statements & reconciliation | Import/stage panel with opening/closing, statement period, selected account, validation, line preview. Review drawer lists amount, direction, reference, matching candidates and evidence. Reconciliation worklist shows unmatched/confirmed/matched/consumed/exception. | Maker stage synthetic evidence; Checker confirm exact file; authorized executor match and post from linked financial workspace; no journal on import. Direct corrective links from share/FD/RD/loan case. |
| P2-S12 — Teller & vault setup | Cash drawer and vault assignments, limits, session status, opening/expected/actual counts, movement requests and pending dual custody confirmation. | Authorized teller open/record; counterpart confirm transfer; independent reviewer approve close/variance resolution. Never hide a pending movement. |
| P2-S13 — Accounting verification & day close | Trial balance debit/credit totals, branch/date filters, cash/bank reconciliation, journals/source links, period/day close checklist and exceptions. | Finance review, approved export, propose linked correction, approve/execute as authorized; close only after required checks. |

UI conventions: show rupee amounts formatted in INR, decimal inputs without currency symbol stored as strings/decimal values, validation summary with specific line and reason, masked sensitive values, distinct status for staged evidence and posted payment. The workflow header shows actual financial transaction reference, scope, date, approved amount, receipt status and exact next action. Show allowed bank and cash channels separately. If a bank statement dropdown is empty, explain no eligible confirmed credit/debit matches, and link to exact import/confirmation case rather than browser-only required-field error.

## 3. Field requirements
| Group | Required behavior |
|---|---|
| Bank registry | Legal company owner, alias, account type, verified bank/branch identifiers, masked display, protected account details, IFSC where applicable, INR, scope, account evidence, authorized signatory reference, ledger mapping, dates/status. Validate duplicates and applicable ownership. No live banking secrets stored in setup form. |
| COA / mapping | Canonical account code, name, classification (asset/liability/equity/income/expense), posting role, scope, normal balance, effective revision, existing usage. Mapping role must match ledger type; do not delete used accounts. |
| Opening balances | Source date, cutover period, per-account debit/credit, subledger/control totals for members, deposits, loans, shares and cash/bank where applicable, source references and independently reviewed differences. Unbalanced/unreconciled input cannot post. |
| Calendar / period | Fiscal year boundaries, business date, timezone, holiday/working-day records, period intervals, status, opening/close evidence and authorized reason. No conflicting open periods for same scope where canonical model prohibits. |
| Statement evidence | Bank ID, period, opening, closing, original file and checksum, line number/date/reference, debit/credit, amount, normalized transaction key, review status. CSV format `date,reference,debit,credit`; no positive debit and credit on same line; exact reconciliation. |
| Matching | Exact transaction/application ID, canonical funding reference, direction, amount, approved account/scope, value date, authorized operation, unconsumed settlement line, decision/revision. Candidate list never itself grants authorization. |
| Teller / vault | Named custodian, branch, drawer/vault, session date, opening cash/count, permitted operation and limits, transfers, denomination count if supported, close evidence, variance and review. |
| Journal / audit | Immutable financial event and journal IDs, debit/credit lines, source transaction, branch/company, business/value date, approval, settlement evidence, reversal reference, posting status. |

## 4. Workflow
```mermaid
flowchart TD
 A["Register and independently approve bank account"] --> B["Validate canonical COA and opening balances"]
 B --> C["Establish calendar, ledger period and teller controls"]
 C --> D["Stage and independently confirm evidence"]
 D --> E{"Exact transaction, authority and settlement valid?"}
 E -->|No| F["Hold with reason; reconcile or correct"]
 F --> D
 E -->|Yes| G["Authorized canonical posting; consume once"]
 G --> H["Reconcile ledgers, cash, bank and day-close"]
 H --> I["Channel readiness and handoff"]
```

## 5. Step-by-step operator workflow
| Step | Actor / action | Expected verification |
|---|---|---|
| 1 | Finance Maker checks company/branch and Bank & Tally. Propose verified house account with correct mapping and evidence. | Pending revision; masked account; no actual settlement until independently effective. |
| 2 | Checker reviews ownership, scope and mapping; approve. | Active account as of approved effective date; no journal created by configuration approval. |
| 3 | Finance inspects Chart of Accounts and required mapping roles. Propose correction if missing; independently review. | Coverage validates type and scope, not count alone. |
| 4 | For existing company import opening snapshot with subledgers and signed financial evidence; for new zero-balance fixture explicitly verify zero. Approve and post only once where required. | Balanced trial balance and control/subledger equality; no duplication of existing sandbox opening events. |
| 5 | In Vouchers & Close validate business date, period and approved calendar; request permitted changes. | Valid open period for value date, closed period protected. |
| 6 | Configure teller/vault assignments and limits for cash-enabled branches; open current session only when authorized. | Drawer balance, custodian, date, limits visible; cash blocked if no session. |
| 7 | Stage synthetic bank statement or simulate payment inside exact financial case. Verify opening/closing and line. | Draft staged evidence only. Reuse existing statement if already staged; no duplicate simulation. |
| 8 | Checker confirms evidence after inspecting exact source and required notes. | Confirmed unconsumed line; no journal yet. |
| 9 | Authorized executor opens exact transaction and confirms matching evidence and approval. Execute canonical receipt/payment. | One receipt, settlement consumed once, balanced journal, task state synchronized. |
| 10 | Finance reconciles cash, bank, subledgers and trial balance; resolve exceptions through linked corrections. | No unexplained differences, no direct balance editing. |
| 11 | Teller closes session after counts and dual custody movements resolved; finance reviews applicable day/period close. | Close evidence and history retained; later transaction blocked into closed date. |
| 12 | Return to readiness; inspect bank versus cash configuration/transaction prerequisites. | Correct role/next action; optional cash held separately if not offered. Section 07 gets canonical mappings and authorized settlement channels. |

## 6. Accounting examples and configuration requirements
These are simplified journal examples, not a replacement for canonical ledger mappings or accounting review. Configuration must not itself create financial postings.
| Authorized event | Debit | Credit | Amount (illustrative) |
|---|---|---|---:|
| Share subscription payment | Bank asset | Share application money / canonical clearing | ₹150 |
| Valid share allotment after receipt | Share application money / clearing | Paid-up share capital | ₹150 |
| FD funding, later approved fixture | Bank asset | FD liability | ₹50,000 |
| RD contribution, later approved fixture | Bank or authorized cash | RD liability | ₹1,000 |
| Deposit interest accrual, later phase | Interest expense | Interest payable or applicable deposit interest liability | ₹500 |
| Teller-to-vault transfer | Vault cash | Teller cash | ₹2,000 |

Use the actual existing posting contracts; some systems use different clearing steps or composite entries. Every event balances; bank receipt is not duplicated at allotment, and statement import is not a financial event. Reconcile share application money to unallotted funded requests and paid-up capital to actual allotments. Do not use a single generic income account for customer deposits.

### Synthetic statement fixture
```csv
date,reference,debit,credit
2026-12-15,REPLACE_WITH_EXACT_SYNTHETIC_FUNDING_REFERENCE,0.00,150.00
```
Opening balance ₹0 and closing balance ₹150 for this isolated fixture. The placeholder must be replaced by exact authorized case reference, not a fabricated production reference. Validate period and actual account; use one existing staged statement if present. The same line cannot fund another application.

## 7. Business rules
- **P2-06-BR01:** Bank ownership and mapping must be effective and scoped; mask details and never allow a personal/foreign account as a company house account without proper verified authority. Retirement does not remove old ledger/statement history.
- **P2-06-BR02:** All required chart mapping roles must resolve to the correct active ledger type and scope. Coverage is versioned against the canonical required catalogue, not a hardcoded 17. Preserve historical account mappings for old postings; new mapping is independently reviewed.
- **P2-06-BR03:** Opening import is an independently reviewed cutover, not a method to create money or reconstruct missing records by guess. Use explicit source and subledger reconciliation; protect existing postings and idempotency keys. An unbalanced opening snapshot is held.
- **P2-06-BR04:** Posting checks current authorized period, value date, business calendar, branch, authority and operation-specific controls at commit. Reopening, backdated corrections and reversals require appropriate independent workflow; do not silently rewrite journal entries.
- **P2-06-BR05:** Evidence import validates opening + credits − debits = closing for bank statement convention, line schema and duplicates. Confirmation is separate from posting. Match exact unconsumed evidence, account, transaction, amount, direction and authorized date. If split/partial settlement is supported by canonical contract, consume authorized portions with exact allocation; otherwise reject. No generic fuzzy reference match may execute.
- **P2-06-BR06:** Posting, receipt, settlement consumption and relevant workflow execution must be atomic or use recoverable canonical transaction semantics with idempotent retry. On failure no orphaned consumed line or double journal. Bank confirmation does not authorize allotment, disbursement or payout by itself.
- **P2-06-BR07:** Cash operations require active authorized session, assigned drawer, effective limits and available funds; transfers require applicable independent custody confirmation. Reconcile physical count and ledger, resolve discrepancies before close. Authorized corrections are linked immutable entries, not balance overwrite.
- **P2-06-BR08:** Separate basic configuration (account/COA/period records) from current channel capability, settlement availability and actual legal execution readiness. An approved bank account is not evidence of Rule 14 unencumbered investment or actual cash availability.

## 8. Backend and integration contract
| Logical aggregate | Canonical association / integrity |
|---|---|
| House bank revision | company/branch, protected account identity, ledger mapping, evidence, effective revision and independent review; unique within proper scope. |
| COA/mapping | canonical account ID and posting role; approved mapping revision, correct type and history; no duplicate chart. |
| Opening snapshot | cutover key, account/subledger totals, evidence, approval, posted event reference; unique authorized posting per cutover. |
| Calendar/period | company/branch scope, dates, status and revision; audit open/close/reopen. |
| Statement / lines | account, period, source digest, balances, normalized line reference/sequence, approval and status; duplicate import detection and scoped line uniqueness. |
| Settlement allocation | exact transaction/application/operation, line, amount, direction, authorization, event, consumption state. Unique consumed allocation and idempotency; canonical ledger subject may remain member ID but workflow target must be exact transaction. |
| Teller/vault session and transfer | branch/date/drawer/custodian, balances and custody events, approved limits, close/count evidence and pending movement state. |
| Journal / receipt | immutable event, source application, posting lines, date, reversal and receipt; balanced entry constraint and unique posting key. |

Proposed logical actions map to existing services: register/review bank; propose mapping; validate/review/post opening snapshot; manage period/calendar; stage/confirm statement; match and execute canonical financial command; open drawer, initiate/confirm transfer, count/reconcile/close; propose/review linked correction. Read model includes exact blockers, evidence, outstanding balance, review status and role. No second accounting engine or direct SQL balance mutation. Use transaction locks and uniqueness around consumption/financial events; simulate only on server-enforced sandbox route. Retry after timeout returns original reference. Mask bank details and protect statement downloads. Tie bank/ledger readiness to relevant branch scope and current business date; invalidate on status or mapping change.

## 9. Verification and handoff
See [06 user stories](06_bank_accounts_accounting_configuration_User_Stories.md) (13 stories, 26 criteria). Original 06-01–03 preserved. Verify debit/credit and subledger reconciliation, correct payment match, duplicate prevention, channel-specific readiness, transfer and close. Preserve existing completed ₹150 share case; do not post it again to make a test pass. Handoff: approved bank/mapping IDs, current period/calendar, cash-channel configuration and permitted staff, reconciliation evidence and unresolved exceptions. Production remains disabled.

## 10. References
- [Accounting UI](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/accounting/CustomerAccountingClient.tsx) · [Ledger controls](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/accounting/CustomerLedgerControls.tsx) · [WP20 evidence](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/docs/nidhicore-complete-release/evidence/WP20_PAY_TEL_BNK.md) — historical handbook source references, not fresh verification.
