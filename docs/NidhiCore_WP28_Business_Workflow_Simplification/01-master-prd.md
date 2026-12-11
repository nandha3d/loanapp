# 01 — Master product requirements

## Problem and goal

In the deployed Maker workflow, staff encounter regulatory source URLs, manual SHA-256 values, internal rule and command identifiers, separate evidence verification and decision-ID selection. The user cannot explain the process to an ordinary operator or client. WP27 improved inspection, but not everyday business execution. WP28 must remove avoidable technical steps without removing financial controls.

## Personas

| Persona | Business objective | Boundary |
|---|---|---|
| Maker | Create requests, review facts, attach documents | Cannot approve own request or post without authority |
| Checker | Independently review, verify, approve/return/reject | Cannot silently change maker payload or waive hard rules |
| Teller | Receive/pay simulated cash, open and close sessions | Scoped authority and matching evidence required |
| Accountant | Reconcile, review statements and vouchers | Separate approval for controlled postings |
| Managing director/admin | Configure company and access, review authorized summaries | Superadmin is not automatically a financial reviewer |
| Compliance officer | Maintain policy versions and statutory evidence | Actual independent reviewer grant required for approvals |
| Client viewer | Explore synthetic records | No business mutations or sensitive exports unless explicitly allowed |
| Member | View own accounts, permitted service requests | No staff permissions or cross-member access |

## Product requirements

1. Ordinary business forms use member names/numbers, product names, account references, amounts and dates; internal IDs stay in links and advanced details.
2. A shared workflow panel shows required checks, source facts, missing evidence and next action. Checks are not presumed passed because a field is filled.
3. System derives canonical evidence references, SHA-256, request keys and policy-decision IDs server-side. Users enter business information and upload evidence; external sign-off remains genuine.
4. Single submission creates or links the correct domain draft and pending review request. Do not create unrelated duplicate approval rows.
5. Unified Approvals & Exceptions provides task ownership, scope, search, return/reject/approve and a timeline. Deep links return to the originating workspace.
6. Approval authorizes a specific stage, not all future stages. Opening, sanction, funding, repayment, reversal, settlement, renewal and release may need separate authorizations.
7. Distinguish check result, approval status, transaction status and posting status in all screens. Do not label a quote or approval as money received.
8. Existing compliance, governance and WP27 detail screens remain available to authorized users as advanced views. The policy register is not a daily data-entry requirement.
9. Every step supports six existing locales and responsive layouts; errors explain how to recover; preserve current navigation/theme.
10. All agreed module paths must be exercised through rendered UI and canonical backend. No API-only implementation labelled complete.

## Scope and release

Core: membership/KYC/nominees, shares, FD/RD, secured loans/collateral, collections, teller/vault/banking, accounting, configuration/compliance and approvals. Include savings, recovery, reports, documents, member portal and security/platform workflow consistency where already in agreed scope. Native mobile and live connectors remain subject to separate scope and acceptance. No new pricing or legal interpretation is approved by this document.

## Outcomes (proposed targets)

- Zero mandatory manual hash, raw database ID or decision ID entry for ordinary supported workflows; advanced details may display identifiers.
- All routine submissions visible in an authorized review queue with human-readable references and next action.
- No self approval, stale authorization, cross-tenant access or duplicate ledger effects in negative tests.
- A trained maker/checker can complete membership → shares → FD and secured loan → repayment → day close using only the UI, without a developer or database edits.
- All required prior regression and new WP28 acceptance tests pass on a pinned application revision.

Measure actual clicks, elapsed time and task completion in UAT; do not claim performance superiority without data. Preserve previous release's explicit external approvals and native-app gaps.
