# NidhiCore Finance V2 — Indian market benchmark and execution order

Prepared 3 December 2026 | Target `vigneshsinna/loanapp` / `nidhi-care` | Supplemental specifications, not implemented code or regulatory certification.

## Source evidence and limitations

Reviewed public product pages and workflow descriptions, not authenticated live deployments, source code, calculation engines, or independent security audits. Feature mentions establish advertised availability only. No assertion of market share or vendor compliance. Original baseline is the 15-file package and customer meeting summary dated 03 December 2026. Preserve the original 00–14 files; this index supersedes their execution order only. Where a supplemental file adds detail, apply it together with its associated original file. Do not implement a second competing engine. The earlier repository snapshot is `736dcf9b79639f730866c09367fa21a56a7f8c4d` (tree); recheck current branch before changes.

| ID | Public reference | Evidence used in this plan |
|---|---|---|
| V1 | [Sigma Nidhi, Tamil Nadu](https://www.nidhisoft.in/) | Standing instructions, deposit closing balances, interest workings, daybooks, ROC outputs, shares/dividend. |
| V2 | [NidhiExpert](https://nidhiexpert.com/info) | Member documents, deposit receipts, e-mandates, statutory workpapers, user access and branch reporting. |
| V3 | [Foundly case study and demo](https://foundly.co.in/work/nidhi-banking-software) | Member profile, cashier and field agent roles, account schedules, passbooks, maturity queue. Public demo offered; no login or transactions performed for this research. |
| V4 | [Binary Computer](https://www.thebinarycomputer.com/nidhi-software/) | Separate maturity requests/approvals/payment, passbook printing, stationery and cash control screens. |
| V5 | [Arvension Nidhi ERP](https://arvension.com/solutions/nidhi-company-erp-software/) | Directors' oversight, ratios, approvals and renewal workflows. |
| V6 | [NidhiKhata](https://www.nidhikhata.in/) | Mobile agents/members, scheme administration, basic and advanced commercial packages. |
| V7 | [Nidhi Software India](https://www.nidhisoftwareindia.com/online-nidhi-software.aspx) | Breadth of deposit/loan products, financial reports and share administration. |
| V8 | [Adysoft](https://www.adysoftindia.com/nidhi-software.asp) | Cash/bank vouchers, cheque clearance, day closing, maturity forecast and approvals. |
| R1 | [Nidhi Rules with amendments, reproduced text](https://www.aubsp.com/nidhi-rules/) | Rules 6, 7, 8, 10, 12–16, 18, 20–22; confirm authoritative current text with CS. |
| R2 | [MCA advisory](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2314436&lang=1&reg=48) | Legal status and member-only operations; validate actual client documentation. |

## Market gaps and coverage mapping

| Capability | Existing baseline file | V2 action | Priority |
|---|---|---|---|
| CIF/member/share register, nomination and share transfers | 04 | 15 member workspace and document details | P0 |
| FD/RD/DRD and payout-oriented MIS | 05–07,10 | 17 lifecycle queues; MIS is FD payout variant, not new ledger | P0 |
| Loan security, gold, FD liens, same-class pricing | 08 | Keep original rules; show pending collateral and settlement in 18 | P0 |
| Cashier cash drawer, cheque clearance, interbranch cash, day close | 03,09,11 | 16 teller and EOD state machine | P0 |
| Passbooks, deposit receipts, statement printing | 04,06,09,13 | 15 document registry and print/reprint controls | P0 |
| Maturity forecast, premature/death cases, renewal queue | 06–07,10 | 17 settlement workbench | P0 |
| Agent receipts, GPS, offline, cash reconciliation | 09 | 16 teller integration, 21 tests; field deposits gated | P0 |
| Corporate bank payouts and Tally | 10 | 17 settlement, 21 test scenarios | P0 |
| Standing instructions, e-NACH, member reminders | 09–10 | 19 mandate scheduler and controls; enable only approved rails | P1 / pilot if essential |
| Director dashboard and operational reports | 11,13 | 18 unified approval inbox and forecast | P0 basic; P1 enhancements |
| Read-only member portal | 13 | 19 statement and service requests; separate release | P1 |
| Savings deposits | Explicitly out of scope in 00 | 20 separate opt-in scope | P2 |
| Physical controlled stationery | 06,09 | 15 lightweight registry; physical stock only if required | P1 |
| Deposit solicitation, sales commissions, current accounts, unrestricted loans, banking cards/wallets | 02 | Do not implement | Excluded |

## Execution order — use with original files

P0 means necessary for the proposed customer pilot, subject to legal approvals; not all P0 capabilities need to be activated in demo. P1 optional enhancement; P2 separate commercial scope. Baseline files remain normative along with repository AGENTS/ENGINEERING_REFERENCE/SESSION_MEMORY. Read 00 and this file first, then follow these gates in order. Apply 13 UI and 14 security principles from day one, not as cleanup.

| Gate | Read and implement | Evidence required |
|---|---|---|
| A | 01,02 | Edition isolation, policy and capability register, no unrelated routes/jobs |
| B | 03 | Decimal and atomic ledger, reversal and scope tests |
| C | 04 + member portion of 15 | Member 360, share register and statutory minimum eligibility |
| D | 05,06,07 + 17 domain quote/forecast portion | Deposit product snapshots, FD/RD/DRD/MIS scenarios, accrual |
| E | 08 | Permitted secured loans, collateral and lien controls |
| F | 09 + 16 | Unified receipts, branch teller, field agent handover, day-end |
| G | 10 + 17 settlement portion + remainder of 15 | Payout, maturity approval, signed PDF documents and Tally |
| H | 11 + 18 | Consolidated approval queues, reporting, forecasts and compliance |
| I | 12,13,14 + 21 | Migration, UI parity, security, E2E and production gates |
| J (optional after I or separate pilot approval) | 19 | Authorized standing instructions / member portal |
| K (separate contract) | 20 | Optional savings deposit product; no default enablement |

If an earlier gate has already been implemented, run its regression tests and assess the delta, not reimplement it. Use independent feature flags default off for optional functionality. No phase counts as complete without actual test evidence.

## Regulatory filter

Advertising of an industry feature is not authorization. Rule 6 prohibits current accounts, member-security repledging, deposit mobilization/lending incentives and public solicitation (limited private member FD circular exception). Keep these prohibited features absent, not just hidden. Legacy entity applicability, field operations under amended Rule 10, interest slabs, premature closure, tax/cash limits, savings and electronic mandates need written approvals. No public banking branding or claim of RBI-approved software. Member portal and payment links are not banking licences. A lawful existing obligation needs a controlled settlement path even when new business is blocked.

## Market demo evaluation (client workshop)

Use synthetic scenarios only. Ask each shortlisted vendor to demonstrate the same member with a share certificate, two RD accounts, one FD with payout, one secured loan, teller cash and digital receipt, failed payout, early closure, branch day close and GL/Tally reconciliation. Record screen behavior, actual outputs, exception handling and whether advertised modules are live; never copy proprietary UI/assets. Use 21 acceptance workbook scenarios as the common test script. Request current quotation, hosting/data exit terms, update costs, support SLA and security evidence separately; no vendor ranking is inferred from brochure breadth.
