# 07. Membership & share policy — PRD

**Phase 2 | P0 | 15 December 2026**  
**Baseline:** `ed08103a4d3b426580383de2ca8766031a3a3755` · Proposed requirements; not freshly tested.

## 1. Objective and baseline
Configure legally reviewed admission, share capital and product-specific eligibility once for the company. The member journey must retrieve the applicable terms without re-entry and explain the difference between approval in principle, actual legal admission, share subscription, payment and allotment. Existing screenshots showed Training Member A active, 15 shares at ₹10, ₹150 and CERT-1, one verified nominee and a separate pending-status display. FD/RD were blocked by missing schemes later. The earlier handbook notes WP17 reported tests but no independent local journal verification. Preserve the working member and share case. See [original chapter](source_baseline/07_membership_and_share_policy.md).

**Existing navigation:** Shares & Dividends → Share Terms / Capital & Claims; Members & KYC → onboarding / Member 360. **Proposed:** Company Setup → Membership & Share Policy, linked to these canonical editors. Company configuration is distinct from daily individual member operations; this PRD specifies integration and acceptance, not a wholesale rebuild of member wizard.

**Dependencies:** Phase 1 reviewed legal entity and applicable regulatory bundle, Articles of Association (AoA), board/authorized policy evidence, approved capital information, Phase 2 effective staff grants, bank/cash and ledger mappings for actual share transactions. Product-specific deposit/lending configuration belongs to later phases.

## 2. Target screens
| Screen | Layout and behavior | Actions / authority |
|---|---|---|
| P2-S14 — Membership & share policy | Effective policy card: age/admission, face value, FD/RD/savings thresholds, payment sequence, nomination and KYC requirements; statutory vs company columns, source links and effective date. Wizard: identity/admission, share thresholds, evidence/eligibility, preview. | Maker Propose revision, save draft, compare; Checker inspect; authorized view history. No direct editing of approved terms. |
| P2-S15 — Capital and share classes | Authorized/issued/paid-up/reserved capacity, nominal value, class register, effective legal evidence, capital headroom; company-wide figures with branch breakdown where relevant. | Finance/CS propose legal capital revision; independent review; actual legal authorization required; no automatic share posting. |
| P2-S16 — Policy review/version comparison | Submitted read-only diff, statutory evaluation, source evidence, impact on pending cases and active accounts, effective dates, notes. | Independent Checker approve/return/reject. Scheduled successor does not silently activate early; prior versions accessible. |
| P2-S17 — Member onboarding integration | Existing per-member wizard retrieves effective terms; age, KYC, duplicate and nominee evidence, written assent, admission share requirement and shortfall; clear role-specific next stage. | Maker collects once and submits; Checker independently reviews exact revision; return correction; authorized admission step after applicable prerequisites. |
| P2-S18 — Member 360 & share transaction integration | Actual qualifying holdings, admission vs additional shares, pending/funded/allotted requests, certificate view and service-specific eligibility. Dedicated purchase case with payment evidence, allotment progress and next owner. | Maker purchase; authorized independent review/payment/allotment; view/download issued certificate; direct corrective action for blocked product. |

UI example for the existing synthetic member: show **15 allotted shares**, admission requirement (from the actual historical policy), additional shares purchased, FD share check passed, RD share check passed, verified nominee count and actual product availability. Do not show “all services unlocked” if products or statutory controls are absent. An approved nominee and a pending replacement must be shown separately. Admission stages that were not required must remain clearly not applicable, even if additional shares were purchased later.

## 3. Customizable policy and field requirements
| Group | Field / validation |
|---|---|
| Policy identity | Company, unique version, scope, effective interval, applicable source bundle, AoA/board reference, reason, prior revision. Company-wide baseline; any allowed branch-specific stricter rule must remain within applicable law. |
| Member eligibility | Applicable natural-person eligibility and minimum age; valid DOB on relevant business date; required identity/address evidence; duplicate resolution; written consent and register admission requirements. Minor membership not allowed under ordinary Rule 8; do not confuse permitted guardian deposit scenarios with minor membership. |
| Admission terms | Explicit approved admission share quantity/value requirement, payment required before final admission if applicable, legally reviewed order of written assent, application approval, payment, allotment and register entry; approver authority; introducer where approved. No default zero implying legal sufficiency. |
| Share terms | Equity class, face value (exact decimal), fully paid-up treatment, permitted integer quantities, statutory issue fee prohibition, admission/FD/RD/savings thresholds, calculation basis and eligible holding definition. Display statutory minimum independently from company minimum. |
| Product thresholds | Applicable qualifying quantity/value alternatives and stricter company requirements where legally permitted. FD, RD and savings separate; lending rules evaluated separately. Do not use a single global minimum. |
| Capital | Authorized class/nominal capital, issued, paid-up, reserved pending commitments, headroom; external capital evidence and effective revision. Distinguish synthetic sample from company financial statements. |
| Nomination and KYC | Applicable required types, approved evidence reuse rules, minor nominee/guardian handling, allocation rules, independent review and effective/pending revision. Defer only where permitted; reason required. |
| Share payment | Approved bank/teller channel, amount, currency, funding reference, evidence, receipt and authorized posting state. Quantity × approved nominal price in basic fixture; any other lawful pricing arrangement requires explicitly approved supported policy, not UI override. |
| Allotment / certificate | Exact application ID, settlement, authorized decision, register/folio, distinctive share numbers, class and paid-up value, issue date, certificate ID/status, authorized template/signatures where applicable. No fabricated signatures; demo watermark. |
| History / transfer | Original and new holdings, applicable loan/deposit exposure snapshot, transfer restrictions and effective dates; separate authorized correction/reissue/transfer/exit workflow. |

## 4. Statutory vs company settings — illustrative training profile
| Parameter | Ordinary statutory orientation (confirm applicable version) | Proposed synthetic company setting |
|---|---|---|
| Face value | Rule 7(1): at least ₹10 and fully paid up, subject to applicable legacy exception | ₹10 |
| Share issue charge | Rule 7(2): no issue service charge | ₹0 |
| FD qualifying shares | Rule 7(3): ten equity shares or ₹100 equivalent, as applicable | 10 at ₹10 |
| RD / savings | Rule 7(3) proviso: at least one ₹10 equity share | RD 10, savings 1; stronger RD example requires legal/company review |
| Minimum admission shares | No universal ten-share admission rule inferred from deposit-holder threshold; legal admission under Companies Act and AoA | 1 at ₹10 in separate approved test fixture; existing zero-admission sandbox terms reviewed separately |
| Age | Rule 8 prohibits minor membership; body corporate/trust admission also restricted | 18 or applicable higher reviewed age |
| Transfer | Rule 8(4) restricts transfer during subsisting loan/deposit and requires retention of qualifying minimum | Evaluate each proposed transfer against original applicable holding and current obligations |

The configured threshold must reflect the legal quantity/value alternative, not always force ten shares regardless of denomination. At ₹10 face value, 15 actual qualifying shares satisfy a 10-share FD/RD threshold; after additional valid 10-share purchase total is 25. Product eligibility depends on more than shares. Written agreement and member-register entry matter for ordinary membership admission under Companies Act section 2(55); exact admission sequence and any shareholding condition must be CS-reviewed for the company. Never declare zero shares sufficient for final legal membership merely because a form displays ₹0 upfront. Do not import the illustrative terms as defaults for every client.

## 5. Workflow
```mermaid
flowchart TD
 A["Propose membership, share and capital terms"] --> B["Validate applicable law, AoA, authority and capital"]
 B --> C{"Independent policy approval supported?"}
 C -->|No| R["Return for correction or unresolved hold"]
 R --> A
 C -->|Yes| D["Publish effective version; preserve history"]
 D --> E["Member onboarding reads approved terms"]
 E --> F{"Required admission steps satisfied?"}
 F -->|No| G["Complete evidence, payment and authorized allotment as applicable"]
 G --> F
 F -->|Yes| H["Complete legally reviewed admission and member register"]
 H --> I["Additional share purchases through exact independent cases"]
 I --> J["Reconcile register, capital, certificate and service eligibility"]
```

## 6. Step-by-step operator workflow
| Step | Role / action | Expected verification |
|---|---|---|
| 1 | Maker opens Share Terms; checks existing approved version, source and effective dates. | Existing terms remain current until new effective version. Synthetic seeded terms labeled. |
| 2 | Finance/CS reviews capital and AoA/board evidence; proposes authorized capital revision if required. | Capacity reconciled to register and approved legal evidence; no new shares or journal on policy save. |
| 3 | Maker configures admission age/requirements, face value, product thresholds, payment sequence, KYC/nomination and dates. | Live preview shows statutory/company distinction, required payment/shortfall and exact blockers; save draft. |
| 4 | Maker submits; Checker reviews version diff, evidence, legal constraints and pending-case impact. Approve or return. | Immutable approval; future version only effective when eligible. |
| 5 | Open a new test applicant in Member onboarding; verify terms automatically loaded. Use valid synthetic documents, duplicate screening, written assent and nominee details. | One applicant case; exact evidence and policy version pinned; underage/unsupported applicant blocked. |
| 6 | Checker reviews KYC and nominee evidence; independently approves application/admission stages as applicable. | Separate decisions and real effective nominee; no duplicate upload required where same evidence legitimately satisfies purpose. |
| 7 | If applicable admission shares are required, open linked subscription case before final legal activation in reviewed sequence; record authorized payment, allot and register. | Admission remains incomplete until required steps satisfied; no fictitious payment or automatic allotment. |
| 8 | Inspect existing active Training Member A with 15 shares. Create separate additional purchase for 10 in a disposable copy or controlled synthetic fixture; do not repeat existing ₹150 event. | New independent application ₹100; prior 15 holdings unchanged until valid allotment. |
| 9 | Checker/executor reviews exact payment and allotment authorization, settles and posts once, issues certificate if authorized. | 25 holdings, ₹100 incremental capital, unique serials, no duplicate certificate; journals and register reconcile. |
| 10 | Open Member 360; compare admission terms, current holdings, nominees, FD/RD/savings/loan eligibility. | Share check passes where applicable; missing product/other conditions remain explicit. |
| 11 | Test revision and prohibited transfer in separate fixture; inspect historical member and certificates. | Prior accepted terms remain readable; actual current eligibility reevaluated; transfer blocked if violates applicable restrictions. |
| 12 | Auditor returns to setup; confirm policy effective and capital controls; handoff to Phase 3. | Approved canonical refs, evidence and real readiness; no claim of full product availability. |

## 7. Business rules
- **P2-07-BR01:** Effective company terms cannot weaken applicable statutory floor. Resolve cohort/exception by Phase 1 rule evaluation and reviewed source, not developer defaults. Reject overlapping effective versions and invalid dates; historical approvals immutable.
- **P2-07-BR02:** Minor membership and disallowed entity types blocked under ordinary rules. Calculate age from DOB on approved relevant business date; don't rely on client age. Separate permitted guardian/nominee situations from member eligibility. KYC and duplicate controls enforce current exact evidence.
- **P2-07-BR03:** Application acceptance, legal admission and account eligibility are distinct. Require actual applicable written assent/register entry, approved company admission requirements and legally reviewed order; no invented membership/share records. Where shares are required before activation, use authorized applicant-linked subscription and canonical register operation, avoiding circular dependency (member-only API must not force premature activation). If this sequence is not supported, explicitly hold until reviewed implementation exists.
- **P2-07-BR04:** Fully paid qualifying shares come from canonical register and actual allotment, not application count, payment staging or certificate count. Calculate shortfall using effective applicable policy and actual denomination; no blanket 10-share minimum across all products. No charge for issue contrary to applicable Rule 7. Separate historical admission requirement and new purchase.
- **P2-07-BR05:** Capital checks company-wide authorized class headroom, reservations and actual issue/allotment with exact arithmetic. Use transactional lock and unique serial range allocation. A policy approval or capital evidence change cannot directly credit share capital; only authorized canonical allotment/payment events do.
- **P2-07-BR06:** Link workflow, evidence, settlement and approval to exact application ID and operation. Canonical accounting subject may be member ID; do not confuse that with transaction target. Multiple purchases for same member are separate, and one authorization/payment cannot fund another. Safe retries, recover partial stages and preserve audit.
- **P2-07-BR07:** Issued certificate is immutable; display View/Download/Print rather than duplicate Issue. Authorized replacement/cancellation/reissue distinct, with legal/template requirements and no fake signatures. Sandbox watermark and technical hashes in audit details.
- **P2-07-BR08:** Independently reviewed nominee and KYC outcomes separate from admission approval. Reuse evidence only if same correct subject, purpose and revision requirements satisfied; maintain purpose links. Existing effective verified nomination stays until replacement legally effective. No pending revision counted as verified.
- **P2-07-BR09:** Service eligibility separate for FD/RD/savings/loan; share and nominee checks, active approved product, legal/financial and staff checks as applicable. Reevaluate after effective policy, holdings, KYC, nomination or product changes; recheck at server execution. Preserve accepted historical contracts; apply current law for new operations.
- **P2-07-BR10:** Share transfer, reduction, redemption or exit must enforce applicable restrictions, member register and obligations. Rule 8(4) ordinary transfer restriction uses original shareholding at loan/deposit origination and retention of required minimum; evaluate applicable combined obligations rather than letting sequential transfers circumvent. Do not automatically force liquidation or change existing contracts on policy revision.

## 8. Backend and integration contract
| Logical aggregate | Required fields and links |
|---|---|
| Membership/share policy revision | company scope, source bundle/evaluation, AoA evidence, admission terms, class/nominal, product-specific quantity/value rule, nomination/KYC references, effective interval, reviewer and version. |
| Capital revision/register | company and class, authorized amount, effective legal source, issued/paid-up and reservations derived from canonical register/events; independent approval. |
| Onboarding case | applicant/customer ID, exact version of policy and evidence, KYC/nominee review IDs, written assent, admission status, member register reference; no duplicate customer/member. |
| Share application | unique transaction ID, applicant/member ID, quantity/price, amount, approval and payment/allotment workflow IDs, policy revision and target payload. Separate from canonical ledger subject. |
| Share settlement/allotment | exact application, confirmed payment allocation, event and journal, register lot and serial range, approved effective date; unique posting keys and capital locks. |
| Certificate | exact allotment/register lot, certificate ID, template/version, issue authority, status and protected artifact reference; unique active issuance for applicable lot. |
| Eligibility projection | exact member, actual qualifying holdings, effective term, nominee/KYC status, product and legal checks, blocker/owner/action, date/version. |

Reuse canonical membership/onboarding, shares, nominee, workflow/evidence and accounting services; map proposed logical actions (propose/review terms, evaluate admission, approve application, authorized payment/allotment, register admission, issue certificate, evaluate eligibility) onto actual routes. No parallel member/share register or shadow financial ledger. Transaction-level associations enforced in backend, not selection dropdown. Concurrent purchase/reservation tests must assert headroom and unique serials. Ensure proper applicant authorization for required pre-admission share sequence; do not bypass active-member gate indiscriminately. Review impact when policy changes between submission and execution; re-evaluate and require renewed consent/review if necessary. Track original approved policy, current legal requirements and any required corrective action separately.

## 9. Verification and exit
See [07 user stories](07_membership_share_policy_User_Stories.md) (12 stories, 24 criteria). Original 07-01–03 mapped. Handoff: current effective approved admission/share terms and source, capital controls, exact member eligibility interface and actual approved channels. Preserve existing member, nominee, 15 shares and CERT-1 where present; test 10 additional shares in a copy. No guarantee of deposit opening until later policies, scheme and execution prerequisites are met. Production NO-GO.

## 10. References
- [Shares UI](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/shares/CustomerSharesClient.tsx) · [Share governance](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/shares/CustomerSharesGovernancePanel.tsx) · [Integrated lifecycle evidence](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/docs/nidhicore-complete-release/evidence/INTEGRATED_LIFECYCLE_CORRECTIONS_REPORT.md) — earlier handbook references, no new code audit.
- [Nidhi Rules 7 and 8](https://www.aubsp.com/nidhi-rules/) · [Companies Act section 2(55)](https://ca2013.com/section-255-member/) · [section 88](https://ca2013.com/register-of-members-etc/). Legal orientation; archive official source and review applicable version/AoA before publishing policy.
