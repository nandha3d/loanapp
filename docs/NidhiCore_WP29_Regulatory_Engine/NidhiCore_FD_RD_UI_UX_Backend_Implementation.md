# NidhiCore Finance — FD & RD Product Configuration, Origination and Servicing

**Implementation contract | Deposit module corrective specification | 14 December 2026**

Target: `origin/integration/nidhi-v4-customer-product`. Reviewed remote baseline: `9b7819478d422f2257d50d1c1dcd558e31383e97`. This is an implementation requirement, not a claim that the following features are already deployed. Preserve the existing membership onboarding, Member 360, shares, WP28 and WP29 contracts. Treat the companion HTML as a visual reference, not an independent financial application.

## 1. Product objective and release boundaries

Make FD/RD operations usable by Nidhi company employees without exposing engineering references or requiring them to construct compliance workflows manually. A company administrator defines approved deposit policy and reusable, versioned schemes; staff subsequently select an eligible member and a published scheme, quote, apply, receive actual or synthetic settlement evidence, obtain independent authorization, activate the account, and service it through maturity/closure. All navigation is member- and account-specific. A deposit account is not a scheme. A quote is not an account. Approval is not a payment or activation.

Deliver two integrated workspaces: **Company setup / Deposit schemes** (configuration) and **Deposits & Maturity** (day-to-day operations). Keep the existing canonical deposit, workflow, banking, ledger and regulatory engines. The UI should not directly write balances, invent approvals, or calculate authoritative interest in the browser. Savings and lending remain separate products; their integration points are in scope, but rewriting those engines is not.

Production remains NO-GO pending legal/CA/CS review, actual payment integration and all existing release gates. Use only fictional identity documents and synthetic monetary events in local/hosted interactive sandbox. Read-only sandbox remains non-mutating. The source workbook contains personal identity details: do not copy those records into test fixtures, screenshots, logs, sample imports or source control. All examples here are anonymized.

## 2. Source workbook: what the client actually does

Source: supplied `TRIAL SHEET.xlsx`, all four worksheets (`Deposit`, `RECURRING`, `loans`, `share holder`). Cell references below are to the original workbook. Percentage cells are stored as decimal fractions in Excel; e.g. 0.1025 means 10.25%, not 0.1025%. The workbook has stored values and a few SUM formulas, not a complete contractual interest engine. The dates are primarily text, not reliable machine dates until parsed. No source person identifiers are needed in this design.

### 2.1 Deposit sheet — monthly interest and changes in principal

| Source cells | Observed data | Required software capability |
|---|---|---|
| Deposit!A6:D8 | Two placements of ₹1,95,500 and ₹18,900 at 10.25%; total ₹2,14,400 | One member can hold multiple independent FD contracts; member portfolio totals calculated from individual accounts |
| Deposit!A12:D16 | Three placements ₹13,50,000, ₹5,00,000 and ₹4,00,000; total ₹22,50,000; only first row has explicit rate | Additional placements, account-level terms, no silent carry-forward of missing rate; aggregate only in portfolio view |
| Deposit!A19:D25 | ₹6,50,000 opening/placement, ₹50,000 additional, two ₹1,00,000 refunds, closing balance ₹5,00,000 | Event-based history, distinguish deposits from repayments, principal reconciliation and reviewed migration; do not edit an FD balance in place |
| Deposit!A28:B30 | Interest chart labelled Monthly Interst, 10.25% | Configurable payout frequency, explicit annual rate and interest method; confirm rate meaning |
| Deposit!A33:B38 | Pre Closure Interest: 1–3 months 2.55%; 3–6 months 5.10%; 6–9 months 7.65%; 9–12 months 8.25% | Versioned elapsed-tenure closure table, legally validated lock-in/penalty, accrued/paid-interest adjustment, quote and authorization |

**Open questions and exceptions:** The wording “Monthly Interst” might mean an annual 10.25% rate paid monthly, not 10.25% per month. Do not assume. The term, maturity, rate basis, frequency, tax, exact boundary treatment and closure method are not stated. The additional entry in the third group is dated 17 January 2026, earlier than the 3 April 2026 entry; confirm chronology. The refunds are in column D, normally a rate column. The arithmetic reconciles to ₹5,00,000, but this does not identify lawful partial withdrawals vs separate account closures/refunds. Never model a mutable FD as a savings balance. If separate contracts were used, represent them separately; if a legally supported part closure is documented, implement controlled settlement with remaining-contract terms and reserve effects, otherwise block it. Missing rates remain unresolved. The pre-closure chart cannot be adopted as a production rule merely because it is in Excel.

### 2.2 RECURRING sheet — maturity chart and account register

Columns A:J contain identity, RD number, opening date, due amount, payment mode, maturity date, rate and maturity amount. Customer identity belongs in Members & KYC, not duplicated as raw identifiers in the RD register. RD number is an independent account reference; bank transfer and cash are observed payment modes, not proof of payment. Map payment methods to existing bank reconciliation and teller authorization.

The published-looking chart (RECURRING!C18:F32) is a set of **quoted maturity amounts**, not a formula. Transcribe all 13 rows into a draft maturity-table import for comparison. Values below are source values; no customer information is reproduced.

| Monthly due (₹) | 1 year — 9% | 2 years — 10% | 3 years — 11% |
|---:|---:|---:|---:|
| 100 | 1,260 | 2,664 | 4,274 |
| 200 | 2,520 | 5,328 | 8,548 |
| 300 | 3,780 | 7,992 | 12,822 |
| 400 | 5,040 | 10,656 | 17,096 |
| 500 | 6,300 | 13,320 | 21,370 |
| 1,000 | 12,600 | 26,640 | 42,740 |
| 1,500 | 18,900 | 39,960 | 64,110 |
| 2,000 | 25,200 | 53,280 | 85,480 |
| 3,000 | 37,800 | 79,920 | 128,220 |
| 5,000 | 63,000 | 1,33,200 | 2,13,700 |
| 10,000 | 1,26,000 | 2,66,400 | 4,27,400 |
| 15,000 | 1,89,000 | 3,99,600 | 6,41,100 |
| 20,000 | 2,52,000 | 5,32,800 | 8,54,800 |

The chart has consistent multipliers 12.60, 26.64 and 42.74 times monthly due, respectively. For a ₹1,000 monthly instalment, contributions are ₹12,000, ₹24,000 and ₹36,000; chart implied gross interest is ₹600, ₹2,640 and ₹6,740. Do not infer the calculation algorithm, actual annual yield or installment timing from these numbers. Simple equal-month interest with first contribution on opening, for example, gives ₹12,585, ₹26,500 and ₹42,105 for those terms, not the chart figures. Existing actual/365 will also depend on dates. Show source and server-calculated results side by side and require an approved explanation for each difference. Do not choose a formula purely to force the totals to match.

Account rows 4, 6 and 8 reconcile with the chart (monthly ₹15,000 for 12 months -> ₹1,89,000; ₹2,000 for 12 months -> ₹25,200; ₹10,000 for 36 months -> ₹4,27,400). **Row 10 is inconsistent:** monthly due ₹50,000 for 36 months and maturity ₹2,13,700. Even contributions alone would total ₹18,00,000, and the chart's proportional value would be ₹21,37,000 (extrapolation, not an offered scheme). The stated maturity equals the ₹5,000 chart row. Do not automatically correct either amount; mark the row needs reconciliation and obtain the original deposit contract. Two source identity number strings appear shorter than normal Aadhaar length; do not pad or correct them; migration is quarantined until verified.

### 2.3 Other worksheets and integration requirements

| Sheet and range | Observation | FD/RD integration |
|---|---|---|
| loans!A3:G38 | Multiple disbursements, principal payments, interest-only receipts, rate buckets 14.75%, 15.25%, 16%, 18% | Separate loan scheme workspace. FD pledge/lien and permitted set-off must be linked to canonical lending and outstanding loan records. Review lending rates against the applicable Nidhi pricing rule; never derive approved rates from this workbook. |
| share holder!A1:J7 | Shares, amounts and member/nominee information; amount column ambiguous (10 shares/₹10, 100 shares/₹100) | Use canonical allotted, fully paid qualifying holdings and approved nominal value, not spreadsheet count/amount assumptions. Confirm share amounts with original register. |

The workbook is evidence of client requirements, not proof of regulatory approval. FD minimum/maximum term, amount limits, compounding, payout dates, early/late RD receipts, penalties, grace, taxes, death claims, renewal instructions, document templates, payment source, approval evidence and NOF are not specified. They must be configured or recorded as unresolved.

## 3. Existing implementation review and required gap closures

Remote code reviewed at the pinned baseline:

- `app/nidhi/app/deposits/CustomerDepositProducts.tsx`: proposes deposit limits; creates a single rate band; hardcodes MATURITY payout, OPENING first contribution, frequency, no partial/early/late receipts, calendar and placeholder closure/tax/disclosure references. Loan scheme form appears in deposit product screen. Version field uses a misleading withholding-policy label and RD term label may say FD. This is not sufficient for the workbook.
- `lib/nidhi/deposits/terms.ts`: supports 1–64 non-overlapping complete amount/tenure rate bands, three calculation methods, various payout frequencies, monthly/daily RD, calendars, partial/early/late flags, optional premature closure config and synthetic-only withholding. Important actual limitation: RD validation currently permits SIMPLE_ACTUAL_365 only and MATURITY payout; do not offer equal-month or compounding RD until the engine and tests support it. FD permits lump-sum opening only; top-ups cannot be silently enabled.
- `lib/nidhi/deposits/products.ts`: validates approved policy and regulatory bounds, ties company limits to one policy version (conflicts with edits), branch-scoped product codes/versions, rejects overlapping approved date windows, current quote must match exactly one valid version; existing quote hash generated server side. Need a safe versioning/supersession model rather than weakening overlap checks.
- `lib/nidhi/deposits/calculation.ts`: canonical quote and dated contributions; review payout and accrual engine before extending. `app/api/nidhi/customer/deposits/route.ts` already has receipt, settlement, renewal, reversal and correction commands; reuse them. `CustomerDepositsClient.tsx` has member context, quote/apply, approval/funding actions, RD receipts and settlement controls, but dispersed forms/technical actions rather than a connected account journey.
- `lib/nidhi/membership/memberWorkspace.ts`: approved product check uses branch scope, approval, effective period, current policy and retirement. The user sees correct blocker but no actionable setup path. The product checks and actual quote/application checks must use the same eligibility service.

Source links: https://github.com/nandha3d/loanapp/blob/9b7819478d422f2257d50d1c1dcd558e31383e97/app/nidhi/app/deposits/CustomerDepositProducts.tsx ; https://github.com/nandha3d/loanapp/blob/9b7819478d422f2257d50d1c1dcd558e31383e97/lib/nidhi/deposits/terms.ts ; https://github.com/nandha3d/loanapp/blob/9b7819478d422f2257d50d1c1dcd558e31383e97/lib/nidhi/deposits/products.ts ; https://github.com/nandha3d/loanapp/blob/9b7819478d422f2257d50d1c1dcd558e31383e97/app/api/nidhi/customer/deposits/route.ts . Local unpushed changes are not verified. Rebase this contract against current source and preserve subsequent fixes.

## 4. Regulatory guardrails versus configurable commercial rules

Maintain four distinct layers: reviewed WP29 statutory clause versions; company deposit policy (within statute); published scheme version (within company policy); immutable account contract (selected scheme + terms and actual schedule). Operational overrides are authorized separately and cannot weaken law or retrospectively modify contractual rates.

Legal reference baseline (reviewed research, not legal certification): principal Nidhi Rules 2014 with applicable amendments. Rule 7 governs qualifying shares; Rule 11 controls company-wide deposit liability against audited NOF (normally 20 times NOF); Rule 12 deposit application/disclosures; Rule 13 FD/RD terms, rate ceiling and premature closure; Rule 14 statutory unencumbered reserve. Ordinary FD range 6–60 months; RD 12–60 months, with special mortgage-linked RD provision requiring separate applicability review. Rule 13 references the RBI NBFC public-deposit rate ceiling (RBI FAQ currently describes 12.5% p.a.); do not apply all NBFC public-deposit rules wholesale to a Nidhi. Rate ceilings must be dated verified inputs, not permanent constants. For ordinary voluntary early closure, Rule 13(6) prohibits repayment within first three months, no interest up to six months for eligible early repayment, and subsequent premature rate reduction of two percentage points relative to the relevant elapsed-period rate. Death/eligible claimant provision differs. Exact boundaries, amendments, alternative provisions, tax and partial withdrawal treatment need professional sign-off. **Do not publish the source 1–3 or 3–6 month positive-interest chart as a lawful ordinary closure schedule.** A fixed 8% company cap and max 24-month term from the screenshot are configurable, stricter settings, not statutory defaults. They conflict with the workbook's 10.25% FD and 36-month/11% RD.

References (checked via public search 14 Dec 2026; full official PDF retrieval was not completed, so WP29 must archive and review exact clauses):
- Nidhi Rules principal text: https://thc.nic.in/Central%20Governmental%20Rules/Nidhi%20Rules%2C2014.pdf ; amended reference for cross-check: https://www.legitquest.com/act/nidhi-rules-2014/9BBB
- Gazette 2024 amendment: https://egazette.gov.in/WriteReadData/2024/255487.pdf
- RBI FAQ rate ceiling: https://www.rbi.org.in/scripts/FAQView.aspx?Id=92 ; RBI directions: https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=12958
- Use WP29 verified regulatory library for activation; a URL or company checkbox is not legal approval. All official source bytes, dates and citations must be verified before release.

## 5. Navigation and roles

**Company & Branches → Settings → Deposit Policy & Schemes** (authorized Maker/Checker/admin); shortcut from Deposits & Maturity → Schemes & Settings. One canonical configuration record, not duplicates. Lending schemes move to Secured Lending settings, with a cross-link only. Daily operational tabs: Overview | Accounts (FD / RD filters) | Applications | RD Collections | Interest Payouts | Maturity & Closure | Certificates | Reports. Schemes & Settings is a management link. Existing route URLs remain compatible and redirect to correct contextual view. Member 360 opens exact member and FD or RD, not arbitrary first product.

| Authority | Permitted actions (subject to branch, amount and grants) |
|---|---|
| Maker | Create/propose policy/schemes when granted; create quote, draft, submit applications; initiate collection/settlement/renewal workflows; view next actions |
| Checker | Independent review, approve/return/reject assigned authorized proposals; execute only granted operations; review exact evidence; no changing Maker payload |
| Teller | Authorized cash acceptance/receipt, shift/day-end, payment confirmation within configured limits; no policy approval |
| Finance / CA / CS reviewer | Assigned statutory inputs, reconciliations, sign-off or approvals according to grants; not implied by job title |
| Superadmin | Administration and scoped governance; does not bypass independent financial authority |
| Viewer / member portal | Scoped read-only, masked documents and statements; no mutations |

A single task inbox for operational actions; show company-wide vs my actionable count separately. No manual decision IDs, request keys, funding references, hashes, technical rule codes in normal operations. Exact technical info remains in audit detail. All permissions enforced server-side; hiding a button is not sufficient.

## 6. UI design system and screen contract

Use existing NidhiCore branding and components. Proposed design tokens: surface #FFFFFF, canvas #F4F5F8, primary #76267C, text #172437, secondary #526276, border #DCE2EA, success #176B46, warning #925600, danger #B42318. Use existing theme token equivalents, not hardcoded colors that break other themes. Sidebar 240–264 px expanded, content max 1500 px with 24–32 px padding; 16 px cards, 12 px radius, 8 px spacing grid, 14 px body, 24–28 px page heading, 18 px subheading, minimum 44 px interactive targets. Desktop grid 12 columns; 2–3 KPI cards per row at smaller widths; collapse wizard summary to one column on mobile. No horizontal page overflow, only bounded scroll for wide rate matrices with sticky first column. One heading and one sandbox banner, no duplicate panels. Indian currency and date formats, rate labels “% p.a.”, amounts/right-aligned, counts as integer. Screen reader labels, keyboard focus, accessible status text, contrast WCAG AA, localized strings across existing languages. Do not rely on color alone.

All pages have loading skeleton, empty state, permissions explanation, actionable errors, stale data warning and confirmation states. All financial actions include review of member/account, amount, date and irreversible consequences. Disable conflicting actions during mutation, show progress and safe retry. Every success returns server-confirmed stage and next action; no generic “Saved” without context.

### D-S01 — Deposit overview (Maker/Checker/Teller)

```
Deposits & Maturity                    [Open FD] [Open RD]
Head Office · Business date · Maker                  [Schemes & settings]
┌ Active FD ─────┐ ┌ Active RD ─────┐ ┌ Deposit liability ─┐
│ count / ₹      │ │ count / ₹      │ │ actual / approved │
└───────────────┘ └────────────────┘ └────────────────────┘
[Applications awaiting review] [RD dues today] [Maturity next 30d]
Tabs: Accounts | Applications | RD Collections | Interest | Maturity | Certificates
Needs attention: FD product not configured      [Configure FD scheme]
Account no. | Member | Product | Principal | Next due/maturity | Status | View
```

KPI definitions distinguish posted principal, accrued interest, due interest, liability metric used by compliance, committed/reserved capacity, active account counts, pending applications and payments. All use scoped canonical data and business date. No empty loan scheme form. Open FD/RD is disabled only if action not permitted; authorized staff receive Configure / Review product shortcut rather than dead end. Show separate FD/RD readiness cards with specific missing items.

### D-S02 — Company deposit readiness

Checklist: reviewed statutory applicability; approved effective policy; signed audited NOF; statutory reserve/reference date; company and branch limits; share requirements; active eligible bank/teller and ledger mapping; approved tax/closure/disclosure policies; FD/RD products independently published. Display optional modules separately. Each row: Current status, observed value, required value, source/effective date, responsible role, direct action. If missing financial inputs, direct to Compliance & Reports → Statutory Inputs. Link existing pending tasks rather than create duplicates. Do not mark ready if inputs missing; enable other permitted modules independently. Status reasons: Missing, Draft, Pending review, Approved future, Active, Expired, Retired, Needs reconciliation, Blocked by law. Readiness is not automatic legal certification.

### D-S03 — Deposit policy / limits editor

```
Deposit policy                       Draft v2     [View current v1]
Legal boundary                Company proposed limits
FD 6–60 months (reviewed)     Min [ 6 ] Max [60]
RD 12–60 months              Min [12 ] Max [60]
Rate ceiling (dated source)   Company max annual rate [     ] %
Audited NOF  ₹...             Company deposit cap [         ] ₹
Statutory cap ₹...            Branch allocations [Manage]
Posted liability ₹...         Available headroom ₹... (as of ...)
Reserve required / actual     [View calculation and evidence]
[Save draft] [Validate] [Submit for independent review]
```

All proposed caps may be stricter than statutory constraints; no default from raw Excel. Rate input visually suffix `%` outside editable field, accept numeric 8 or 10.25; normalizer may accept 8% explicitly and display parsed result; backend currently expects decimal percentage string without `%`. Do not parse Excel 0.1025 as 0.1025% when percentage format is known. Money uses decimal strings with two places; UI safely parses separators, never converts blanks to 0. Liability shows statutory max vs company cap vs branch allocation vs posted usage vs reserved exposure. Illustrative math only: if independently reviewed audited NOF ₹25 lakh and applicable multiplier 20, statutory cap ₹5 crore; company may choose lower cap ₹4 crore. Do not insert those values into live policy. NOF is not share capital alone. Require actual approved inputs. Branch caps and reservations must reconcile company wide without double counting. Show source clause and missing data. Compare revisions, impacted products, pending quotes and existing contracts. Allow safe new version of company limits with effective dates instead of editing approved one. If migration needs policy change, preserve previous contract snapshots and reconcile publication windows. Checker sees before/after, legal and financial constraints, notes and approve/return/reject; no silent edit.

### D-S04 — Scheme catalogue

```
Deposit Schemes                      [+ Create FD] [+ Create RD]
[All] [FD] [RD]    [Active] [Pending] [Draft] [Retired]    Search
Name / code   Type  Version  Tenure    Rate (p.a.)   Payout    Status
Monthly income FD   FD  v1  ...         10.25%*       Monthly   Draft
Recurring 12M       RD  v1  12 months    9%*         Maturity  Draft
[View] [Clone as draft] [Propose revision] [Compare] [Retire]
* Workbook-derived candidate rates, NOT approved.
```

Cards/rows include scheme name/code, branches, current effective date range, contributions, calculation method, min/max amount, approved policy version, owners, statuses. Filters for availability, branch, type, rate, terms. No empty state requiring manual product IDs. Maker uses “Create from scratch” or “Import company scheme table”; templates never self-approve. Checker review deep link targets exact product revision. Retirement affects new applications only; retain historical accounts and authorized servicing. Publish future version with explicit effective-from and supersession; do not overwrite approved terms or allow overlapping valid windows. If end date entered as inclusive through date, persist exclusive next day deliberately and display both semantics; current engine uses half-open interval.

### D-S05 — Scheme builder (FD/RD conditional steps)

Full-page wizard: **1 Basics → 2 Amount & tenure → 3 Rates & calculation → 4 Payments & calendar → 5 Closure & maturity → 6 Eligibility & documents → 7 Preview & submit**. Sticky right summary on desktop: selected type, name, rate range, validation errors, effective date, sample calculation; responsive mobile. Every step persisted on exact draft ID/revision; Save Draft, Back, Save & Continue; no financial effect. Any change to submitted revision invalidates old approval. Branch selector uses authorized scope and company policy; no global publish without explicit grants.

Field requirements (all configurable within reviewed bounds and supported capabilities):

| Step | Field | FD | RD | Validation / behavior |
|---|---|---|---|---|
| Basics | Name, unique code, description, language display name | Yes | Yes | Stable code; duplicate branch scope blocked; display labels distinct from references |
| Basics | Version, effective start/end, selling branches, active company limits | Yes | Yes | Server version, start < end, exact policy and limits version, no active overlap |
| Amount | Principal min/max, permitted increments | Lump sum | Per instalment min/max, increments | Decimal positive; no overflow; min ≤ max; distinguish contracted contribution total |
| Amount | Tenure allowed values | Range or discrete | Range or discrete | 6–60 / 12–60 ordinary reviewed statutory baseline; tighter company bounds; special RD separate |
| Rates | Amount × tenure grid | Yes | Yes | Deterministic matching, min/max inclusive; precise paise edges, integer months; gap/overlap diagnostics |
| Rates | Annual rate, calculation engine and version | Simple actual/365, simple equal months, quarterly compound (where supported) | Current simple actual/365; new methods only after verified extension | Preview effective yield and schedule; no arbitrary executable formulas; show method explanations |
| Rates | Day count, rounding precision/mode/timing | Yes | Yes | Allow only tested combinations; persisted contractual snapshot |
| Payments | Payout frequency | Maturity, monthly, quarterly, annual if supported | Maturity currently | Distinguish cumulative vs non-cumulative; prevent double-counting distributed interest |
| Payments | Contribution frequency/start | Opening lump sum | Monthly/daily only if supported; opening/next due | Explain count, due-date generation, month-end, business holidays |
| Payments | Partial/early/late, grace, allocation, arrears | Not allowed on standard FD | Policy-controlled, engine support required | Do not expose unsupported toggles as functional; no fabricated delinquency interest |
| Payments | Payment modes | Bank/teller cash according to grants | Same | Separate sandbox simulation, actual statement evidence, teller day-open prerequisites |
| Calendar | Business calendar, day-of-month/end, holiday handling | Yes | Yes | Versioned; dates deterministic; quote shows schedule and maturity; no hidden time-zone shift |
| Closure | Lock-in, no-interest window, elapsed-rate schedule, penalty reduction, recovery of paid interest | Yes | Yes | Verified legal rule engine; special claims and lawful part closure separately authorized |
| Closure | Maturity instructions, auto-renew opt-in, overdue and unclaimed treatment | Yes | Yes | Fresh renewal quote and authorization, no silent rollover; payout destination reviewed |
| Eligibility | Member/share/KYC/nomination, joint/survivor options, member/branch caps | Yes | Yes | Explicit applicable policy, no lower statutory minima; product-specific nomination where required |
| Evidence | Approved closure, tax, disclosure, certificate, account-opening and statement templates | Yes | Yes | Select actual versioned approved records, no `cls-1`/`tax-1`/`disc-1` placeholders |
| Preview | Test cases, rate grid validation, payment schedule, statutory check, comparative maturity chart | Yes | Yes | Server quote only; draft not selectable for real member financial execution |

**Example rate matrix interaction:** add row, duplicate row, paste CSV, sort by months/amount, validate, highlight gaps and overlaps. For source RD, create three candidate discrete terms 12/24/36 months with 9/10/11% p.a. The current engine requires full coverage across continuous months; implement explicit allowed-tenure set or create three separate product codes, not fake rates for unoffered 13–23 months. Product builder should support both fixed tenures and ranges. Rate band endpoints have exact paise coverage; do not round away overlap. Branch assignment may be central policy + per-branch product materialization with immutable association and role review. Cross-branch sharing never weakens branch-specific capacity.

### D-S06 — Maturity chart / Excel import and reconciliation

Inside Scheme Builder → Preview, provide “Import maturity chart” and “Generate from calculation”. Map header row and columns (tenure and annual rate), rows to contribution values; parse ₹, commas, `/−`, percent-formatted cells and Indian grouping; distinguish blanks from zero. Import only scheme tables, not customer identity rows by default. Show before committing: imported rows, candidate mapping, duplicate keys, validation errors, amounts, derived interest, expected engine maturity and variance, origin sheet/cell, effective period, reviewer status. Uploaded workbook stored securely under tenant access if authorized; hash recorded server side, raw identity columns redacted from preview and never sent to external analytics. Import is staged, not production product publication.

Example compare grid:

| Instalment | Term | Rate | Workbook maturity | Engine maturity | Difference | Status |
|---:|---:|---:|---:|---:|---:|---|
| ₹1,000 | 12m | 9% | ₹12,600 | Actual server quote | computed | Review required until reconciled |
| ₹1,000 | 24m | 10% | ₹26,640 | Actual server quote | computed | Review required |
| ₹1,000 | 36m | 11% | ₹42,740 | Actual server quote | computed | Review required |

**Default:** chart is expected-output test data, not a maturity override. If client contract genuinely defines a table-based maturity method, design a separate explicitly named, versioned and approved calculation mode with exact cash-flow schedule, nominal/effective rate verification, valid row lookup, tax/accrual/closure treatment, behavior on missing/late contributions, and independently reviewed reconciliation. Reject unlisted values unless interpolation/scaling is explicitly approved, tested and lawful. Never silently use a multiplier to promise a maturity amount or import 39 cells as financial truth. Record calculation method and approvals in contract. Support export of engine-generated chart and printable marketing schedule with draft watermark before publication.

### D-S07 — Scheme and policy approval workspace

Reviewer opens exact pending item, sees Maker identity, immutable version, branch, before/after, limits/cap, full rate grid, sample FD/RD cash flows, closure terms, verified sources/evidence, financial impact and blocking issues. Buttons Return for Correction / Reject / Approve & Publish (or approve scheduled version) only when authorized. Review notes and actual evidence required. A product is not published by generic compliance authorization alone; execute canonical publish with exact payload and state. Upon success update catalogue and readiness; if previously authorized but not executed display “Authorized — publish scheme” to exact role. No extra manual submission if orchestration already exists. A future product cannot be selected for today's opening. No notification of success before commit.

### D-S08 — Member 360 deposit entry

One card per service. Show actual membership active, KYC current, shares actual/required, verified nomination status as of date, product availability, company eligibility and actor grant. Each blocker has responsible role and route: absent product → Create scheme for authorized Maker; draft → Resume draft; submitted → Review task for Checker; approved future → show date; expired/retired → revision; missing nominee → exact nomination revision; insufficient shares → purchase shortfall; cap or reserve → compliance/finance workspace. Staff without configuration authority see who must act, no privileged button. Refresh on focus and after mutations; eligibility is calculated at quote and again at execution. Preserve member, branch, product category and return link in safe routing; resolve server-side. No generic “financial services unlocked” when blocked. Distinguish verified effective nomination from pending replacement. Do not force duplicate nomination upload.

### D-S09 — Open FD / Open RD wizard (Maker)

```
Open Fixed Deposit                                  Application draft
Member: Training Member A    15 shares    KYC ✓    Nominee ✓
1 Member   2 Select scheme   3 Terms   4 Nomination & payout   5 Review
┌ Selected FD scheme ──────────────────┐  ┌ Quote summary ──────────┐
│ Principal ₹ [ 50,000 ]                │  │ Principal       ₹50,000 │
│ Tenure [12 months ▼]                  │  │ Annual rate      10.25% │
│ Opening date [14 Dec 2026]           │  │ Payout          Monthly  │
│ Payout option [as allowed by scheme] │  │ Interest schedule [View] │
│ Payment source [Bank transfer ▼]     │  │ Maturity principal ...  │
└───────────────────────────────────────┘  └─────────────────────────┘
[Back] [Save draft] [Calculate / Save & continue]
```

Stage 1: select eligible member with search by number/name/mobile suffix, or preserve exact Member 360 context; show joint holder(s) only where supported by applicable rules and verify every holder's eligibility. Stage 2: list only eligible, active approved scheme versions for chosen type and branch; filter on tenure, payout and rate. Stage 3: principal / RD monthly contribution, approved tenure, start/business date, contribution frequency if allowed, expected payment mode. Rate derived server-side (no editable override); any discretionary rate offer requires separate approved product/exception that satisfies law, never plain input. RD quote shows first due, due count, total scheduled contributions, schedule, projected interest and maturity conditional on on-time payments. FD quote shows principal, rate, calculation, payout schedule, cumulative or periodic interest, gross/net expected values, maturity date and principal due. Stage 4: verified effective nomination, payout beneficiary/account validation and instructions; use existing records, request account-specific nomination where needed; capture explicit acceptance of product disclosures, term acknowledgement and approved document/evidence. Stage 5: complete read-only review, warnings, quote version and expiry, submit. If terms/member/nominee/business date change, force re-quote and new acknowledgement; no client-modified quote. Application status and draft record survive refresh, browser close, language change. No activation or journal posting until actual authorized funding. Do not allow duplicate member account submissions on retry, but permit intentionally separate accounts for the same member.

### D-S10 — Application detail and Checker approval

One transaction workspace per application, reachable from approvals inbox and member profile. Header: member, draft/application reference, product/version, amount, term, business date and state. Timeline: Draft → Submitted → Independent opening review → Authorized/open pending funding → Payment/first contribution → Active. Use exact canonical status mapping, not hardcoded progress. Separate application approval, account contract creation and activation; if engine requires payment before activation, say so. Reviewer compares snapshot, quote, nomination, shares, approval evidence, applicable caps and pending payment. Independent decisions recorded separately. Buttons: Return / Reject / Approve Opening / Confirm payment or next authorized action, as supported; only one prominent permitted next action. Pending evidence shows how to supply it; Maker sees “Waiting for Checker; no action required” and exact task. If blocked due to capacity, re-evaluate and report actual reason; do not bypass using a different product. Preserve current request/assignee/reviewer history. Checker cannot edit Maker fields. If returned, new revision with preserved evidence and recalculated eligibility. On successful review, if payment remains missing, automatically open payment task rather than asking Maker to manually create compliance request.

### D-S11 — Payment, settlement and activation

Maker selects payment method supported by scheme and current grant; capture received date, transaction reference, expected amount, payment evidence. Sandbox-only “Simulate bank payment” creates a synthetic staged statement bound to the exact application/account, amount and date; no real payment claim; no duplicate lines on retry. Checker reviews same statement with opening/closing balance, exact credit line, date/reference, unconsumed status and reconciliation; confirmation and posting may be presented as combined action only if both separate authorization and execution requirements are enforced. Existing confirmed line can be selected/reused for retry only for same intent; never across accounts. For cash, route through open teller shift and approved receipt; no fake bank entry; cash amount, identity and statutory tax/cash constraints reviewed as applicable. RD first contribution may use authorized teller/canonical collection service rather than `fundFixedDeposit`; inspect actual engine contracts. Provide “Waiting for bank confirmation”, “Receipt authorized”, “Payment posted”, “Activation pending” statuses; funds received but unposted remain visible. Wrong amount, credit/debit direction, account, stale authorization, closed accounting date or duplicate evidence blocks posting. Approval alone never fabricates cash/bank funds. Preserve distinct opening and funding decisions; enforce transaction binding, atomic stage commits and resumable partial completion. On activation show account number, receipt, certificate/passbook, maturity and next action. Existing financial posting engine must own actual activation, not UI flag.

### D-S12 — FD Account 360

```
FD-000042 · Training Member A                  Active
Principal ₹50,000 | Rate 10.25% p.a. | Maturity 14 Dec 2027*
[Overview] [Interest schedule] [Transactions] [Certificate] [Nomination] [Audit]
Amount funded    Accrued interest    Interest paid    Principal remaining
Next payout ...   Maturity instructions ...   Lien status ...
[View certificate] [Request premature closure] [Renew at maturity]
```

* Illustrative start/term; actual maturity from engine calendar. Display contract version, calculation method, value date, funding and settlement records, pending tasks, accrued vs paid interest, tax withheld if applicable, remaining principal and maturity settlement quote. Account transactions derived from canonical ledger, not stored UI totals. Read-only signed contract; edits are authorized amendments/corrections only if lawful; never reprice existing accounts on new product. Multiple FD accounts per member shown separately; Member 360 aggregates without conflating rate or maturity. Pledge/lien status links to exact loan and prevents unauthorized closure. Periodic payout view shows due date, gross, tax, net, status, evidence and receipt. Maturity interest only counted once. User can print/download professional documents, with sandbox watermark and no visible technical hash by default. Support signed disclosure/evidence versions and receipt verification.

### D-S13 — RD Account 360 and instalment collection

```
RD-000015 · Training Member A                     Active
Monthly due ₹1,000 | Tenure 24 months | Rate 10% p.a.
Scheduled contribution ₹24,000 | Paid ₹... | Overdue ₹... | Next due ...
[Overview] [Instalment schedule] [Receipts] [Maturity forecast] [Documents]
No. Due date      Expected    Paid    Outstanding    Status
 1  14 Dec 2026   ₹1,000      ₹1,000  ₹0             Paid
 2  14 Jan 2027   ₹1,000      ₹0      ₹1,000         Upcoming
[Collect instalment] [View receipt] [Request closure]
```

Display per-instalment due, received allocation, remaining, payment value date, grace days, waived/returned status only when supported, and all receipt IDs. Show contractual projected maturity conditional on schedule versus actual earned interest/updated forecast based on real postings; clearly label estimate. Collection entry takes account, amount, payment date/mode and evidence, allocates to exact due rows according to approved policy, previews affected rows and interest effects, submits for required authorization. Prevent paying same due twice unless policy permits advance receipts; partial, early, late and missed payments must follow exact scheme settings and canonical ledger allocation. For unsupported combinations block clearly. Teller queue: today, overdue, upcoming, search account/member, collection mode, branch, reconciliation and receipt. Bulk collection upload requires dry-run, duplicate/reference checks and individual atomic posting, with success/failure results; no silent bulk approval. Account timeline updates after each receipt; show next due and payment history. Avoid hardcoded `paid instalments × amount` for irregular cases; use allocation sums. RD maturity certificate/passbook uses exact contract and receipts, not workbook chart copied into account.

### D-S14 — Interest accrual and payout centre

Separate scheduled interest from actual accrual and payment. Filter due today, overdue, paid, corrections, FD monthly/quarterly/annual/maturity. Scheduler or authorized day-end creates idempotent accruals for valid account dates; same date/period cannot accrue twice; canonical ledger and calculation trace record principal, eligible days, rate, day count, rounding, tax and version. Payout review shows accrued and payable interest, already paid, current gross/net, tax treatment, settlement evidence and date. A completed payment requires actual authorized settlement, not just schedule due. Use existing interest payout services; if not supported for selected FD payout method, keep product draft and show missing capability. Accrual correction uses original events, approved reversal/adjustment, reason and recalculation; no overwriting financial history. For RD, interest accumulates according to actual contribution timing and contract; no assumed receipt for missed contribution. Accounting and reporting must reconcile.

### D-S15 — Maturity, premature closure, renewal and claims

Maturity dashboard: date ranges, branch, type, amount due, payout status, unclaimed, lien, notice and next task. Open exact account → quote settlement. For normal maturity: principal/contributions, accrued gross, prior periodic payouts, tax, adjustments, outstanding amount, payable and evidence. Closure reason: normal maturity, voluntary premature, deceased/authorized claim, permitted special case. Show elapsed days/months, contractual original rate, applicable elapsed-rate source, lock-in, statutory penalty/no-interest rule, actual accrued/paid interest recovery, deductions, tax and net payout. No early payment before legal permission. Reject non-lawful table rows rather than silently reducing/making up rates. Death claim follows authorized survivor/nominee/legal heir procedure and reviewed exception, never a checkbox bypass. Lien/pledge release, court hold, unknown payout or pending settlement blocks payout until resolved. Confirm exact debit evidence and destination before closure; keep account “Payout pending” until confirmed. Renewal is a distinct linked contract with fresh quote and policy/nominee/eligibility check, effective version, principal-only or principal+interest election where lawful, renewed amount vs paid-out amount; no duplicated liability on rollover. Unclaimed maturity tracked separately and serviced with appropriate claimant evidence and ledger. Partial refunds/withdrawals: require legally approved contract and engine support; otherwise handle separate deposits or full closure/refund, not ad hoc negative contribution. Closing/cancelling account must never discard accrued liability or an outstanding payment; use controlled reversal/refund flows.

### D-S16 — Certificates, passbooks and statements

Professional FD receipt/certificate and RD passbook/contract summary; company logo/name, CIN/registered office as required, branch, member and account number, product/version (business label), contractual principal/contribution, term, annual rate, payout frequency, issue/maturity date, maturity projection, nominee/joint/survivor details to extent authorized, approved disclosures including non-insurance/non-guarantee where applicable, authorization, secure verification reference. Tax statement/interest certificate and receipt show actual posted amounts. Required signatures must be genuine approved authorities; no fabricated signatures. Sandbox watermark DEMO / NOT FOR FINANCIAL USE. View/Download/Print only after active issued record; idempotent issuance and explicit authorized replacement/reissue/cancellation with history. Do not show issue button again for active certificate. Hide full identity numbers and technical hashes from standard print; authorized expandable audit only. Reconcile document snapshot with account and version; certificate rendered bytes checksum persisted, not hash of unrelated string.

### D-S17 — Reports, imports and operations

FD register, RD register, member portfolio, receipts by mode, RD arrears ageing, upcoming maturity, paid/unpaid interest, premature closure, renewal linkage, unclaimed amounts, bank reconciliation, product version usage, branch/company liability and statutory reserve, calculation trace, ledger mapping. As-of report from posted events, state whether current-only or historical, not relabel current data as history. Export CSV/PDF under permission and audit, masked identities, no real data in sandbox. Company-wide caps use company aggregation, not one branch view. Import legacy account register and historical events via staging with original identifiers, source date/amount/rate, explicit reviewed opening liability/interest and supporting statements. Cross-match members, shares, nominees; never auto-create verified identity or approve missing documents. Dry-run reconciliation, duplicate detection and exception queue, approved migration transaction and audit mapping. No reset of demonstrated 15-share transaction or member history.

### D-S18 — Setup completion / operational handoff

After publishing both products, show “FD available” / “RD available” as actual scoped status with branch and dates; next action “Return to Training Member A → Open FD” preserving original context. On activation show account number, receipt and subsequent tasks. Report exact role/assignee and outstanding action in both Maker and Checker workspaces. On return/rejection show reason and permissible action. Avoid duplicate headings and both legacy + new compliance panels. Detailed technical governance may remain accessible under authorized audit only; no competing form on normal workflow.

## 7. State machine and authoritative action contract

State names here are proposed presentation/domain states; map explicitly to actual persisted statuses and existing canonical operation commands, do not introduce a parallel financial engine. Separate application, settlement, contract, certificate, policy and task state dimensions; do not overload `approved` to mean paid/active. State transitions and next actions are server-owned. An operation may be implemented as a transaction or durable multi-stage orchestration with per-stage idempotency and verified recovery.

| Entity | Lifecycle and terminal paths |
|---|---|
| Company limit revision | Draft → Submitted → Authorized → Effective / Scheduled → Superseded; Returned → new revision; Rejected |
| Scheme version | Draft → Submitted → Authorized → Published (Future/Active/Expired) → Retired/Superseded; return/reject history |
| Deposit application | Draft → Submitted → Opening review → Authorized → Opened pending funding → Activated; Return/Reject/Cancel only with appropriate controls |
| Settlement evidence | None → Staged → Independently confirmed → Reserved → Consumed/Posted; rejected/voided only via authorized action; unknown outcomes reconcile |
| FD account | Pending funding → Active → Matured/Closure requested → Settlement authorized → Payout pending → Closed/Renewed/Unclaimed (derive from canonical records) |
| RD account | Pending first contribution → Active → Matured/Closure requested → Settlement → Closed/Renewed/Unclaimed; due/overdue is separate schedule state |
| RD receipt | Draft → Submitted/authorized → Posted → Reversed via linked correction, never delete |
| Certificate | Not issued → Issued/Active → superseded/cancelled via authorized workflow |

NextAction object (example proposed projection, not existing endpoint):

```json
{
  "entityType": "depositApplication",
  "entityId": "app-synthetic-001",
  "revision": 2,
  "branchId": "branch-synthetic",
  "state": "OPENED_PENDING_FUNDING",
  "paymentState": "STAGED",
  "actorAuthority": "checker",
  "responsibleRole": "checker",
  "nextAction": {"code": "CONFIRM_AND_POST_PAYMENT", "allowed": true},
  "blockers": [],
  "workflowRequestId": "workflow-synthetic-001",
  "asOf": "2026-12-14"
}
```

For unauthorized actor return action unavailable, reason and target task (without leaking unauthorized records). Do not trust client action flags. A role label is not a grant. All inbox deep links resolve workflowRequestId → exact subject account/application/version/operation; validate tenant, branch, revision, immutable payload and authority; never infer from member ID alone or first item. A member may hold multiple FD/RD accounts and same amount simultaneously; each has independent quote, application, receipt, settlement, posting, certificate and schedule. Workflow v1/v2 supersession must be explicit, preserve history, no duplicate live tasks. Pending counters and action states derive from exact same projection. Retry after partial approval resumes authorized action, never creates duplicate request.

## 8. Backend implementation contract

### 8.1 Persistence and migration

Prefer additive migration on existing Prisma/MySQL models: `NidhiDepositLimits`, `NidhiDepositProduct`, `NidhiDepositProductVersion`, `NidhiDepositAccount`, existing contribution/settlement/approval/ledger records. Confirm actual schema before implementation. Proposed logical entities below may be mapped to existing records; do not duplicate truth.

| Entity / extension | Required data and invariant |
|---|---|
| Deposit policy revision | tenant/appType/company, policy version, revision number, effective window, audited input reference, rate ceiling snapshot, company max liability, FD/RD permitted tenure, branch allocations, maker/checker, approval/evidence and supersession |
| Scheme draft/version | stable product id/code, kind, branch scope, version, immutable terms JSON with schemaVersion, allowed tenure set or range, rate bands, calculation engineVersion, calendar, payout/contribution, policy refs, applicability dates, source provenance and review state |
| Scheme chart import | import batch, source file checksum, sheet/cell, amount/term/rate/expected maturity, computed value/variance, exception, approval status; no raw identity required |
| Application/contract snapshot | exact member(s), product/version, limits/policy, quote hash, canonical rate and method, schedule hash, agreement evidence, nomination snapshot, revision, accepted terms/date and account reference |
| Schedule and allocation | immutable contractual due items (index/date/amount); actual posted allocations separate; preserve revision/corrections, remaining amount computed from valid receipts and reversals |
| Settlement intent | exact application/account, operation, expected amount/direction/currency, bank/teller, business date, reference, evidence/line, authorized reviewer, consumption, unique posting key and state |
| Interest accrual/payout | account + period/date + operation identity, gross/accrued/paid/withheld, canonical event ids, calculation trace and correction linkage |
| Maturity/closure/renewal | settlement quote and immutable contract, applicable reason/rule, elapsed time, prior interest, gross/net, destination, payout evidence and renewal linkage |
| Document record | account, document purpose/version, template snapshot, issued bytes checksum, issue/reissue status, authorization and controlled storage |

Money decimal fixed precision (paise posted; higher internal precision), never float; rate percentage decimal string with explicit unit; time use business-date plus audited UTC timestamps; effective intervals half-open, display through-date consistently. Unique constraints scoped to tenant/appType/branch as appropriate, immutable product/contract links, unique live workflow for exact entity+operation+revision, unique consumption/posting key, no duplicate schedule index or active cert unless authorized multi-certificate scheme. Index account/member/date/status and product/branch/effective dates; paginate registers and task lists. Company policy revisions must permit nonoverlapping changes within same legal regime: existing unique tenant/appType/policyVersionId needs migration or version model with canonical current selector and concurrent publication lock. Keep old versions valid for servicing contracts, do not force them through today's product publication selector. If a new statutory rule affects existing contracts, use reviewed applicability and authorized adjustment, not silent repricing.

Migration phases: schema additions/backfill from demonstrable historical relationships, report orphan/ambiguous rows, dry-run counts and financial reconciliation, independent approval, transactional batches, rollback/restore test. Do not assign historical approver based on guess or backfill evidence with fabricated data. Existing sandbox active member and 15 allotted shares/certificate/nomination remain unchanged. Drafts and old requests recover without resetting DB. Store workbook-derived rates and chart as candidate drafts only, and generate fictional fixtures with no source identities.

### 8.2 APIs / service boundaries

Use existing `/api/nidhi/customer/deposits` command architecture; names marked proposed can be implemented as new command discriminants or typed wrappers of canonical services. Existing command names must be verified against actual branch. Every command validates authenticated tenant, app type, actor, branch, role/grants, allowed state, version and request payload. GET data scoped, sensitive fields masked, no raw tokens/hashes in business UI. Request body decimal strings and ISO dates, not browser-computed authoritative totals.

| UI intent | Canonical existing / proposed service |
|---|---|
| Get readiness, scheme availability and member eligibility | Proposed `getDepositReadiness`, `listDepositSchemes`, shared eligibility projection used by Member 360 and quote |
| Save/edit policy draft, submit, approve | Extend `proposeDepositLimits`, `approveDepositLimits` and canonical workflow orchestration, with revision draft support |
| Save/edit product draft and preview | Extend `proposeDepositProduct`, `draftProductFromVersion`; proposed draft preview service calls `calculateDepositPreview` only, no financial effect |
| Import rate/maturity chart | Proposed staged `previewSchemeImport`, `validateSchemeImport`, `saveSchemeDraftFromImport` |
| Publish/retire | Existing `publishDepositProduct`, retirement proposals/approval; atomic non-overlap/supersession |
| Quote/apply | Existing `quoteDeposit`, `applyDeposit`; bind quote to selected product version, member and branch context, revision and accepted evidence |
| Opening approval | `approveDeposit` / existing openDeposit workflow; map actual approval commands without duplicate task |
| Payment and first funding | `fundFixedDeposit`, `postRdReceipt`, canonical bank/teller settlement services; proposed combined review/execute wrapper only if safe |
| RD collection preview/post | `quoteRdReceipt`, `postRdReceipt`, `reverseDepositContribution` |
| Accrual/payout | Existing canonical accrual and interest payout services, `quoteAccrualCorrection`, `executeAccrualCorrection` |
| Maturity/closure/renewal | `listMaturities`, `quoteSettlement`, `executeSettlement`, `settleMaturityPayout`, `renewDeposit`, `settleUnclaimedMaturity` |
| Account/certificate/statement | Canonical read APIs and issuance service; add exact account projection and approved template output if missing |

Use server `nextAction` in response, canonical event/receipt refs when posted, explicit `blockedReason` with field/required action. For example quote request includes memberId, productCode/version id or resolved code, principal or installment amount, tenure months, opening date, requested frequency/option when allowed, exact branch and current application revision. Server returns version, quote id/hash, rate, expected cash flows, eligibility checks, expiry, warnings and calculation trace. Apply must reject mismatched member/product, amount, term, expired quote, changed effective policy or stale revision; server recomputes and binds exact quote + agreement. Do not allow raw `decisionId` to bypass workflow intent check. Use idempotency key persisted with payload hash and scope; conflicting payload same key rejected. UI never generates trusted evidence hashes or marks flags passed. Concurrency: lock company capacity and relevant account/settlement rows deterministically, enforce reservations and consumption inside canonical transaction, recheck current law/eligibility at execution. If distributed banking operation is unknown, hold and reconcile rather than retry as new transfer. Use outbox for notifications/doc generation if needed; idempotent consumers; successful database commit not dependent on UI refresh.

### 8.3 Calculation and configuration rules

Keep existing decimal engine, expand only supported and verified methods. Explicitly separate rate basis (annual percentage points) from payout frequency. Simple actual/365 uses sum of eligible principal cash flows × annual fraction × elapsed actual days / 365 (subject to approved day convention); equal months uses eligible amount × annual fraction × months/12; compound quarterly uses approved quarterly periods and stub treatment in canonical implementation, not a guessed exponent for odd days. Contract records method + version, rate band, calendar, rounding stage, contribution schedule and payout schedule. For FD periodic interest, principal remains separate and interest paid is not added to maturity principal; if cumulative, interest accrues/compounds only per contract. Example **conditional on simple equal-month calculation and 10.25% annual paid monthly**: ₹1,00,000 × 0.1025 / 12 = ₹854.166… gross monthly; total gross ₹10,250 over 12 months with residual rounding reconciliation, principal ₹1,00,000 at maturity; cumulative simple equivalent ₹1,10,250 if all interest retained and no tax. Actual/365 February and 31-day months differ; display actual payout dates and amount. Do not call ₹10,250 the maturity interest again if already distributed. For RD, build schedule first, sum interest per dated installment using approved maturity date; contributions are never assumed posted for actual accrual. Compare contractual schedule projection vs actual receipt-based interest. Do not implement spreadsheet-multiplier as implicit rate formula. Rate change on scheme revision only affects newly contracted accounts subject to law. Test leap day, month end, holidays, 12/24/36 terms, last paise, daily vs monthly, payout boundaries, first due opening vs next due, early/late/partial, cancellation and reversal. Validate any new method for effective yield and closure/interest accrual consistency, including rate-cap implications. No production tax assumptions based on sandbox `SYNTHETIC_NO_WITHHOLDING`; implement reviewed tax/withholding policy and applicable thresholds/status with actual financial-year aggregation before production.

### 8.4 Financial integrity and ledger contract

Use existing chart of accounts and ledger event types; below are conceptual double-entry examples, not new account codes. Every event balances and is uniquely linked to exact contract/settlement. Account opening/quote/approval does not create funded deposit liability; when actual funds received and posted, debit bank/cash or approved clearing, credit appropriate FD/RD principal liability (or approved unapplied funds until allocated). Accrue interest debit interest expense, credit interest payable/accrued liability; payout debit payable, credit bank/cash and tax payable if applicable; maturity reclassify to matured/unclaimed payable where accounting policy requires then settle once; renewal transfer appropriate liability and separately pay remainder, with no double counting. Reversals/corrections reference original balanced event, not overwrite. Bank/teller evidence and receipt balance reconcile; account schedule and principal aggregate exactly match posted entries. Statutory deposit-liability computation and capacity reservations use reviewed definitions, not just principal card. Company-wide acceptance cap/NOF, reserve and branch allocations checked before new liability and at each applicable RD receipt/renewal, with concurrency; reserve reference date and working-day data from WP29. Never mark reserve compliant if inputs unknown. If missing/invalid current policy affects servicing of an existing contract, route to authorized lawful servicing/claims path; do not erase liability or strand repayment solely because new business is blocked. Handle blocked new business distinctly from lawful repayment. Lien, repayment claim, loan netting require reviewed canonical authorization.

### 8.5 Security, evidence and observability

Tenant/appType/branch/actor scoped queries and writes; no IDOR via URL or import. Financial role and business role separate; reviewer cannot approve own submission, even if superadmin. Preserve maker/checker and evidence revision. Encrypt files, scan/type/size validate, authorize preview/download, redact logs and sensitive export, server checksums, immutable provenance, no unrelated evidence reuse. Validate upload purpose/owner/revision; attach existing eligible evidence where appropriate instead of upload twice. Rate/amount/date validation on API and UI, structured errors translated into business text with route and responsible role. Examples: `NIDHI_DEPOSIT_APPROVED_PRODUCT_REQUIRED` → “No active FD scheme in Head Office. Configure or publish one”; `NIDHI_DEPOSIT_RATE_BAND_INCOMPLETE` → highlight missing range; `NIDHI_DEPOSIT_TERMS_UNSUPPORTED` → identify unsupported RD method; `NIDHI_DEPOSIT_LIMITS_CHANGED` → refresh and review current limits; `NIDHI_DEPOSIT_VERSION_OVERLAP` → show conflicting dates; payment missing → link exact statement task. Audit event includes actor, scope, business time, original revision, reason, intent and outcome. Monitor orphan tasks, failed post retries, balance mismatches, stuck settlements, unauthorized requests and drift between UI projection and ledger. No PII in telemetry. Test interactive and read-only sandbox separately. Production guard unchanged.

## 9. User stories and acceptance criteria

All criteria are mandatory unless explicitly marked external gate. For every ID record exact commit, environment, test name, data fixture, assertion output and screenshot where visual; status PASS / FAIL / BLOCKED / NOT RUN (never count documentation as implementation). Preserve previous WP acceptance IDs and add mapping. The 20 stories below contain 60 individually numbered tests.

| Story ID | User story | Acceptance criteria |
|---|---|---|
| DEP-US01 | As a company administrator, I can see what setup is missing before offering deposits. | DEP-AC001: Empty tenant shows actual missing policy, limits, products, bank and ledger prerequisites; DEP-AC002: FD and RD readiness independent, with exact role-specific action; DEP-AC003: read-only users see no mutation or unauthorized config details. |
| DEP-US02 | As a Maker, I can propose versioned company limits. | DEP-AC004: numeric 8 or explicitly normalized 8% stored as 8.000000 percent; blanks not zero; DEP-AC005: cap above reviewed statutory NOF-derived limit and invalid term/rate rejected server side; DEP-AC006: approved limit revision remains immutable and future successor activates on exact effective date. |
| DEP-US03 | As a Checker, I can review and publish company limits. | DEP-AC007: own proposal rejected, even admin; DEP-AC008: changed financial inputs invalidate stale authorization; DEP-AC009: approval updates scoped readiness and audit, with returned/rejected revisions preserved. |
| DEP-US04 | As a Maker, I can create FD schemes with custom rates and payouts. | DEP-AC010: draft monthly-interest FD 10.25% supports 12-month term only when approved bounds permit; DEP-AC011: single or multi-band amount/tenure grid catches missing/overlapping paise boundaries; DEP-AC012: all approved configuration fields persisted after refresh, no hardcoded placeholder refs. |
| DEP-US05 | As a Maker, I can create RD products reflecting company maturity plans. | DEP-AC013: 12/24/36-month candidates with 9/10/11% configured independently or discrete terms; DEP-AC014: unsupported RD computation/payout cannot be published even by direct API; DEP-AC015: contribution timing and due-date calendar preview matches actual generated schedule. |
| DEP-US06 | As a product manager, I can reconcile the Excel maturity chart. | DEP-AC016: all 39 chart cells import with correct currency and percentage units, source locations, no personal data; DEP-AC017: engine variances visible and unresolved chart method prevents table-based publication; DEP-AC018: account row 10 mismatch and missing FD rates/refund chronology flagged, never silently fixed. |
| DEP-US07 | As a Checker, I can independently approve/publish a scheme version. | DEP-AC019: exact branch, version and approval payload match; DEP-AC020: future/expired/retired/overlapping versions cannot be quoted for new accounts; DEP-AC021: revised scheme does not change historical account terms, rate or maturity. |
| DEP-US08 | As a Maker, I can open a deposit from an eligible member profile. | DEP-AC022: existing 15-share member and verified nominee preserved, exact FD/RD preselected; DEP-AC023: missing, draft, pending, future, expired and retired product have distinct blockers/actions; DEP-AC024: publication causes eligibility re-evaluation without redoing KYC/shares. |
| DEP-US09 | As a Maker, I can produce a server-calculated quote and submit it. | DEP-AC025: FD periodic payout vs cumulative quote itemizes principal, interest and maturity without double count; DEP-AC026: RD quote shows actual schedule, due count, projected maturity and first contribution; DEP-AC027: changed member/amount/term/version/expired quote rejected; draft resumed without creating duplicate. |
| DEP-US10 | As a Checker, I can review a specific application and authorize the next stage. | DEP-AC028: approval inbox deep link resolves exact application, including two same-member same-amount drafts; DEP-AC029: approval does not record funds or activate account prematurely; DEP-AC030: return/reject/re-submit creates audited revision, no orphan live task. |
| DEP-US11 | As an authorized payment reviewer, I can settle actual or synthetic receipts. | DEP-AC031: staged synthetic bank line bound to correct account and expected amount, one confirmation/post; DEP-AC032: wrong amount, direction, bank, tenant, cross-account/reused evidence rejected; DEP-AC033: retry after partial completion posts exactly once; actual cash requires authorized teller and receipt. |
| DEP-US12 | As a member operations employee, I can inspect an FD contract and its schedule. | DEP-AC034: two FDs for one member appear separately and aggregate accurately; DEP-AC035: periodic payout due, accrued, paid and maturity principal reconcile; DEP-AC036: certificate/receipt uses exact contract and correct sandbox watermark; duplicate issue blocked. |
| DEP-US13 | As a Teller/Maker, I can collect RD instalments. | DEP-AC037: first contribution and later payment posted against exact schedule, receipt and next due updated; DEP-AC038: early/late/partial blocked or allocated exactly according to approved policy; DEP-AC039: missed installment changes actual forecast without fake receipts, reversal restores correct allocation. |
| DEP-US14 | As finance staff, I can accrue and pay interest accurately. | DEP-AC040: leap-year, month-end, rounding and approved method golden tests pass; DEP-AC041: repeated daily accrual and payment retry cannot double count; DEP-AC042: correction uses linked reversal/adjustment, gross/net and ledger reconcile. |
| DEP-US15 | As a Maker, I can request a lawful premature settlement. | DEP-AC043: ordinary 1–3 month early repayment and source-positive interest before six months blocked according to reviewed applicable law; DEP-AC044: eligible elapsed-rate/penalty, prior paid interest and net closure quote match canonical rules; DEP-AC045: pledged deposit, unauthorized partial refund and unsupported claimant case blocked with correct task. |
| DEP-US16 | As an authorized reviewer, I can close or renew a mature account. | DEP-AC046: normal maturity paid only on confirmed exact debit; unknown payout held for reconciliation; DEP-AC047: renewal creates linked new contract with fresh terms, no duplicate liability; DEP-AC048: death/unclaimed claim requires exact verified claimant and separate lawful authority. |
| DEP-US17 | As a finance reviewer, I can reconcile liabilities and cap usage. | DEP-AC049: concurrent branch acceptance cannot exceed company cap and reservations; DEP-AC050: reserve and audited NOF missing/expired inputs never reported as pass; DEP-AC051: principal, paid/accrued interest, cash/bank/teller, trial balance and statutory reports reconcile after close. |
| DEP-US18 | As migration staff, I can import verified historical data safely. | DEP-AC052: dry run maps historical contracts without raw identity leakage in logs; DEP-AC053: unresolved rates/maturity/refunds block migration or explicitly isolated exceptions; DEP-AC054: migrated MySQL DB retains previous shares, nominees, approvals and posted journals, tested restore. |
| DEP-US19 | As an operational employee, I can use a clear and consistent UI. | DEP-AC055: every screen has single heading, primary action, contextual empty/blocked/waiting state and no contradictory legacy controls; DEP-AC056: 360/768/1024/1440px layouts and keyboard/screen reader navigation pass; DEP-AC057: localized messages/labels, no raw IDs in normal flows, no document leakage or horizontal page overflow. |
| DEP-US20 | As the product owner, I can verify release evidence. | DEP-AC058: complete Maker/Checker FD and RD browser journeys on migrated data; DEP-AC059: unauthorized/cross-tenant/cross-branch/direct API, stale state, read-only sandbox and production-disabled assertions; DEP-AC060: exact commit CI, per-criterion evidence, revised tutorial, migration/rollback and unresolved external gates recorded. |

## 10. Mandatory end-to-end test scripts

Run on disposable migrated MySQL test clone with fictional fixtures, then owner-authorized hosted interactive sandbox. Do not alter a user's existing transaction or reset shared sandbox to pass. For the previously demonstrated member use a safe read-only verification of existing 15 shares and nomination, then an authorized continuation on test clone. Capture Maker and Checker screenshots at each step, exact event identifiers redacted in client-facing materials, journal and UI state, not just screenshots of a green badge. Browser test uses rendered forms rather than hidden API setup for the business path (setup fixtures documented separately).

**J1 — Empty-company setup and FD.** Approved synthetic legal profile and audited inputs fixture with enough capacity → readiness shows no products → Maker proposes limits, Checker independently approves → Maker drafts 12m FD with configurable monthly interest and rate within limits → validate server quote and closure policy → publish → Member 360 now enables FD → quote ₹50,000 (fixture) → apply/independent opening approval → simulate exact incoming bank credit → confirm/post/activate → account number and certificate → monthly interest accrual and payout → normal maturity in time-controlled test business calendar → confirm payout → closed. Assert principal, paid interest, ledger, no duplicate postings. Use a 10.25% p.a. sample only when fixture policy allows, do not change actual client's rate cap to make test pass.

**J2 — RD.** Create separate 12m/24m/36m candidate schemes or validated discrete grid; source chart import 39 values; review method variance, publish only approved canonical calculation terms; open ₹1,000 monthly/24m fixture, show expected 24 due rows if opening timing so defines, first payment and next due → receipt, overdue case, supported partial/late case or explicit rejection → correction/reversal → maturity forecast and settlement. Validate contributions/interest using independent approved golden values, not arbitrary chart match. If table-based contract method remains unapproved, mark that mode blocked and use clearly differentiated canonical sandbox scheme for J2.

**J3 — Multiple accounts.** Same member two FDs with same principal and different dates/terms, plus RD. Submit and approve separately; attempt use of A's workflow/settlement for B fails; deep links correct; independent certificates and schedules; second branch unauthorized cannot read or mutate. Include same-amount concurrent receipt retry.

**J4 — Configuration revisions.** 8% cap and 24m max reject workbook candidate 10.25%, 36m/11%; propose legal reviewed synthetic successor within cap, compare/approve, publish future window, quote before and after effective date; old contracts unchanged. Retire product while preserving servicing. Missing CA/CS approved data remains blocked.

**J5 — Exceptions and recovery.** Simulate stale quote, returned application, missing nominee, pending nomination replacement, insufficient shares, missing bank evidence, failed posting after confirmation, wrong settlement, closed day, company cap race, lien closure, death claim missing proof, premature table conflict, duplicate certificate and unsupported RD mode. Verify one correct recovery action, no orphan tasks, no double posting, legal repayment not silently stranded.

**J6 — Legacy import and reporting.** Import anonymized schema fixtures for source Deposit group (650000+50000−100000−100000=500000; chronology unresolved) and RD row 10 anomaly. Dry-run exceptions, reconcile before migration, no fabricated account history; approved migrated opening balances only. Restore backup; compare original membership/share and all financial events. Verify audit CSV and balances as of dates.

## 11. Development sequence and exit gates

| Package | Scope | Exit criteria / dependencies |
|---|---|---|
| DEP-A (P0) | Shared readiness, statutory/company policy config and versioning | S01–03, US01–03, server role and cap tests; legal data dependencies flagged |
| DEP-B (P0) | Scheme catalogue/builder/approval, import, reviewed calculation support | S04–07, US04–07; product drafts and published valid version; unsupported modes disabled |
| DEP-C (P0) | Member context, origination, payment and approval projection | S08–11, US08–11; two distinct accounts and one exact funding journey |
| DEP-D (P0) | FD/RD account workspaces and receipts, accrual/payout | S12–14, US12–14; actual canonical schedule, posting and receipt assertions |
| DEP-E (P0) | Maturity/closure/renewal, documents and reports | S15–18, US15–17; settlement, lien/claim and ledger checks |
| DEP-F (P0) | Migration, responsive UX, security, tests and tutorial | US18–20; all regression and new evidence, release decision |

Do not have two agents implement competing schema/ledger services; agree contracts and migration ordering before parallel UI work. Deliver code, additive migrations, calculation method/fixture report, schema/API crosswalk, updated product and closure configuration tutorial, all 18 screen states screenshots, CI run, 60 criterion matrix, legacy reconciliation report, and GO/NO-GO with blockers. No final production GO until all external approvals and security/financial gates. Client sandbox release only after owner approval, deployed SHA verification and restore/rollback evidence; no real customer docs or funds. Optional visual prototype is a reference only; do not treat it as tested application.

## 12. Questions requiring written client decisions

1. Is 10.25% annual paid monthly? What are FD terms and amount bands, payout dates, calculation method/day count, rounding and tax policy? Provide original deposit certificate and board-approved scheme.
2. Are additions separate FDs or legally permitted top-ups? Were refunds separate closures or partial withdrawals? Clarify 17 January date, missing rates and original ledger evidence.
3. How is pre-closure chart interpreted (annual rate, effective return or penalty)? Confirm intervals and law-compliant approved alternative; do not carry over conflicting bands.
4. Provide official RD 12/24/36-month schedule, method/compounding, first due date, due day, holiday behavior, default/late/partial rules, tax and actual receipt effects. Confirm ₹50,000 vs ₹5,000 discrepancy and correct maturity using contract.
5. Which deposit products and branches are allowed, audited NOF, current liability and reserve, board-approved company/branch ceilings, effective dates, authorized roles, bank/teller settlement and day-end rules?
6. Confirm qualifying share terms, nomination/joint/survivor requirements, renewal, claims, lien, certificate and disclosure templates. Confirm share register amount meaning and actual member identities from secure original records (not this spec).
7. Confirm loan pricing buckets, elapsed-date basis and secured deposit loan treatment separately in lending scope. Do not configure lending in FD/RD wizard.

## 13. Short execution instruction for developer agent

Read this entire specification, the existing Membership UI/UX & Backend Implementation specification, WP28 and WP29 requirements and the latest source before modifying code. Implement DEP-A through DEP-F using the 18 screen contracts, 20 user stories and 60 acceptance criteria. Redesign deposit setup and FD/RD operations together, with actual canonical backend persistence and independent approval; do not hardcode workbook values or add only UI panels. Import the anonymized source scheme chart into a reviewed draft; do not import personal data or publish unverified closure/rate terms. Build exact account-level lifecycle, payment settlement, schedule, certificate and servicing workflows. Preserve existing member and share records and canonical accounting. Run migrated DB and actual rendered Maker/Checker browser journeys J1–J6; produce requirement-specific evidence, screenshots, passing CI, updated tutorial and release blockers. Production stays disabled. Do not finish with another prompt, assessment or Markdown-only commit.
