# NidhiCore Finance — Master Product Requirements Document

Version 1.0 · 8 December 2026 · Draft for client validation

## US-MST-001
**Product sponsor:** As a director, I want a single controlled platform for member-only financial services so that I can manage operations and verify financial position.

Acceptance criteria: all in-scope P0 workflows are accepted; only legally eligible offices operate; trial balance and subledgers reconcile at pilot close; critical security and regulatory gates pass.

## 1. Product vision and context
A new Indian Nidhi company needs a web-first, centralised platform for membership, shares, deposits, secured loans, collateral, teller, accounting, compliance and reporting. The planned multi-branch operating model must not be confused with permission to open branches now. The product supports branch configuration and simulations before authorisation. Nidhi-specific business rules apply; this is not a generic RBI-registered NBFC or bank product.

The product name is a working name. No existing code, branch, vendor contract, licensed operations, client rates or actual deployment has been verified. Prior client presentation screens used sample data. Treat all requirements as proposed until signed off.

## 2. Goals and measures
| Goal | Proposed acceptance measure |
|---|---|
| Accurate financial position | Daily reconciliation of posted control accounts and operational subledgers; zero unexplained difference at release |
| Controlled operations | No successful unauthorised transactions in negative authorization tests |
| Reliable processing | Duplicate requests, accrual reruns and callbacks create no duplicate economic effects |
| Compliance | Every applicable mandatory rule has approved evidence, effective date and tests |
| Usability | Business users complete agreed end-to-end scenarios without developer intervention |
| Growth | Approved new branch can be configured without custom code |

Baseline operational volume, response time and business outcome targets must be agreed; no fabricated performance baseline.

## 3. Personas and responsibility
Directors approve policy and monitor company results; CS/compliance validates legal eligibility; CA/accountant approves posting and calculation rules; head office administers offices and workflows; branch manager oversees local operations; membership officer handles onboarding; loan officer and appraiser assess security; cashier handles controlled receipts/payments; vault custodian manages custody; auditor has read-only scoped access; member sees own financial information; security administrator manages access without automatic financial authority.

## 4. Scope and priorities
P0 = mandatory release gate if applicable; P1 = follow-on operational rollout; P2 = future enhancement subject to change request. P0 conditional modules (e.g. savings or collateral types) only apply if offered. Build a shared accounting and regulatory foundation first. No assumption that every Nidhi scheme or optional channel launches on day one.

Excluded: public deposits, non-member lending, unsecured lending, general JLG/microfinance, chit funds, hire purchase, leasing, current accounts, credit cards, independent insurance business, unapproved field collection, direct MCA filing, and any general banking service not permitted. Optional mobile app, integrations, bilingual UI and payment gateways require client confirmation. Multi-company SaaS tenancy is future scope unless separately agreed; design isolation boundaries now.

## 5. End-to-end journeys
1. Pre-operation: configure legal identity, chart of accounts, capital and membership; obtain documented eligibility and approve production activation.
2. Member: application → identity review → membership and shares → activation → product access.
3. Deposit: approved scheme → capacity and eligibility check → cleared funds → contract/receipt → accrual → renewal or settlement.
4. Loan: application → exposure and collateral checks → sanction → agreement and custody → confirmed disbursement → repayments → closure and custody release.
5. Branch day: authorised teller opening → collections/payments → cash count → reconciliation → approved close.
6. Accounting: business events → balanced journals → subledger reconciliation → reporting → period close.
7. Compliance: approved rule versions → transaction checks → exception review → statutory datasets and evidence.

## 6. Module map

| Module | PRD | Priority |
|---|---|---|
| ORG | [Organisation & branch management](modules/01-org.md) | P0 |
| SEC | [Identity, roles & approvals](modules/02-sec.md) | P0 |
| MEM | [Membership, KYC & nominees](modules/03-mem.md) | P0 |
| SHR | [Share capital & shareholder lifecycle](modules/04-shr.md) | P0 |
| PRD | [Financial product & rate configuration](modules/05-prd.md) | P0 |
| FD | [Fixed deposits](modules/06-fd.md) | P0 |
| RD | [Recurring deposits](modules/07-rd.md) | P0 |
| SAV | [Member savings deposits](modules/08-sav.md) | P0 if offered |
| LON | [Secured loan origination & servicing](modules/09-lon.md) | P0 |
| COL | [Collateral valuation, pledge & custody](modules/10-col.md) | P0 |
| PAY | [Collections, receipts & payments](modules/11-pay.md) | P0 |
| TEL | [Cashier, vault & day closing](modules/12-tel.md) | P0 |
| GL | [General ledger & financial accounting](modules/13-gl.md) | P0 |
| INT | [Interest, schedules & tax calculations](modules/14-int.md) | P0 |
| REG | [Regulatory controls & statutory compliance](modules/15-reg.md) | P0 |
| REC | [Arrears, asset classification & recovery](modules/16-rec.md) | P0 |
| BNK | [Banking & reconciliation](modules/17-bnk.md) | P0 |
| DOC | [Documents, templates & notifications](modules/18-doc.md) | P0/P1 |
| RPT | [Reports, dashboards & exports](modules/19-rpt.md) | P0/P1 |
| PORT | [Member portal & branch employee experience](modules/20-port.md) | P1 |
| AUD | [Audit, security & privacy operations](modules/21-aud.md) | P0 |
| PLT | [Platform, integrations & operational reliability](modules/22-plt.md) | P0/P1 |

## 7. Common application and technical direction
- Centralised responsive web application with head office and branch experiences; separate member portal if approved. Native mobile application is a delivery decision, not assumed.
- Relational transactional database, server-side authorisation and fixed-precision decimal monetary types; modular application and shared accounting engine. Framework and vendor selection deferred until architecture review.
- APIs return stable error codes and correlation IDs. Mutation endpoints enforce policy and idempotency; externally settled transactions use durable pending/confirmation state and reconciliation. See [financial contracts](02-financial-contracts.md).
- Use Asia/Kolkata for business dates; store absolute event times, effective dates and value dates separately. Date-only contract fields must not drift due to UTC conversion.
- Proposed nonfunctional targets (subject to sizing and SLA): 99.9% service availability/month; p95 common interactive operations ≤2 seconds under agreed load; RPO ≤15 minutes, RTO ≤4 hours, tested restoration; accessibility target WCAG 2.2 AA. Larger reporting exports asynchronous. Encrypt transit and storage; MFA privileged roles; least privilege and audit.
- No offline financial posting by default. Use verified provider integrations only; disable unsupported channels. Retention, incident response, privacy and statutory evidence retention subject to legal approval.

## 8. Release gates
P0 regulatory evidence and branch permissions verified; approved product sheets, chart of accounts, posting and calculation rulebooks; no critical defects; all relevant acceptance criteria passed; audit/access/security tests and restore drill; member and financial reconciliation; CA/CS sign-off and UAT; approved pilot and support process.

## 9. Dependencies and outstanding decisions
See [client decision register](04-client-decisions.md), [release plan](05-release-and-uat.md), [traceability matrix](06-traceability.md). No delivery date or price is committed. Any scope change must have impact analysis, revised priority, approval and affected test updates.

## 10. Product sponsor sign-off
| Role | Approval status | Date/evidence |
|---|---|---|
| Directors | Pending | |
| Product owner | Pending | |
| CA | Pending | |
| CS/compliance | Pending | |
| Technical lead | Pending | |
| QA lead | Pending | |
