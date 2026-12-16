# 07. Membership & share policy — User stories & acceptance criteria

**PRD:** [07_membership_share_policy_PRD.md](07_membership_share_policy_PRD.md) · **Priority:** P0 · **Status:** NOT RUN

Each story has a positive and a negative/boundary criterion. Use independent authorized sessions, migrated disposable sandbox and actual persisted data. Record actual output, tester/reviewer, build, business date, evidence and defects. For rejected writes assert protected records and journals unchanged. Where prerequisite is unavailable, record BLOCKED rather than forcing a pass.

### P2-07-US01 — Create membership and share terms from approved articles

**As a** Company administrator, **I want to** create membership and share terms from approved articles, **so that** staff use company-specific terms rather than developer defaults.

**Priority:** P0 · **Status:** NOT RUN

**P2-07-AC01A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Open Share Terms; propose age, admission requirement, product thresholds, payment/admission ordering, effective dates and AoA/board evidence.
- **Then:** Versioned draft with source and scope; statutory floor and company requirement separately visible.

**P2-07-AC01B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Enter unsupported zero admission as universal legal eligibility or omit required legal evidence.
- **Then:** Unresolved/invalid policy cannot authorize final admission.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-07-US02 — Configure lawful share denomination and qualifying requirements

**As a** Compliance Maker, **I want to** configure lawful share denomination and qualifying requirements, **so that** product thresholds respect applicable rules.

**Priority:** P0 · **Status:** NOT RUN

**P2-07-AC02A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Use synthetic ₹10 face value, FD 10 shares/₹100 threshold, RD and savings minimum 1 with company RD 10; validate.
- **Then:** Policy displays rule and company layers; calculation uses actual paid-up holdings and applicable quantity/value logic.

**P2-07-AC02B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Enter below applicable floor, issue fee >0, fractional share count or minor admission policy.
- **Then:** Publication blocked; exception only through reviewed applicable source, never generic override.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-07-US03 — Register authorized capital and share-class constraints

**As a** Finance / CS, **I want to** register authorized capital and share-class constraints, **so that** allotment cannot exceed available authorized capital.

**Priority:** P0 · **Status:** NOT RUN

**P2-07-AC03A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Attach approved capital evidence and reconcile authorized, issued, paid-up and reserved capacity using canonical register; Checker reviews.
- **Then:** Effective capital limits and headroom visible; configuration does not create a journal or shares.

**P2-07-AC03B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Propose reduction below issued capital or omit required external authority.
- **Then:** Held/rejected; no fabricated capital adjustment.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-07-US04 — Approve an exact share-policy revision

**As an** Independent Checker, **I want to** approve an exact share-policy revision, **so that** historical terms remain stable.

**Priority:** P0 · **Status:** NOT RUN

**P2-07-AC04A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Review diff, source constraints, admission sequence, existing member impact and effective date; approve.
- **Then:** Current version remains effective until scheduled successor; audit preserves prior snapshots and reviewer.

**P2-07-AC04B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Overlap effective versions or self-approve changed payload.
- **Then:** Reject/hold; no ambiguous active policy.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-07-US05 — Automatically retrieve effective terms during onboarding

**As a** Membership Maker, **I want to** automatically retrieve effective terms during onboarding, **so that** applicant sees actual requirements and cost.

**Priority:** P0 · **Status:** NOT RUN

**P2-07-AC05A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Open new applicant case on effective date; enter adult DOB; inspect admission share count, amount, nominee policy and product-specific thresholds.
- **Then:** Terms version pinned; age and shortfall computed; zero upfront shown only if approved admission arrangement supports it.

**P2-07-AC05B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Underage applicant, expired terms or missing evidence; submit via direct API.
- **Then:** Blocked with business reason; no final legal admission.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-07-US06 — Review KYC and nominee evidence independently

**As a** Membership Checker, **I want to** review KYC and nominee evidence independently, **so that** applicants do not re-enter or duplicate identity documents.

**Priority:** P0 · **Status:** NOT RUN

**P2-07-AC06A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Review exact KYC and nominee revision, reuse eligible existing evidence with separate purpose links; approve supported stages.
- **Then:** Distinct review outcomes and effective nominee visible; no invented verification or duplicate upload requirement.

**P2-07-AC06B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Use unrelated member/nominee evidence, missing required document or approve own case.
- **Then:** Denied; unresolved stage and required evidence visible.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-07-US07 — Separate application acceptance from legal admission

**As a** Membership officer, **I want to** separate application acceptance from legal admission, **so that** share payment and register requirements are respected.

**Priority:** P0 · **Status:** NOT RUN

**P2-07-AC07A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Use synthetic policy requiring one admission share at ₹10; approve application in principle, receive verified payment, independently allot and complete legal admission as authorized.
- **Then:** Application not active before required steps; register, written assent and reviewed sequence recorded; exactly one membership identity.

**P2-07-AC07B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Try activate with zero required holdings, no written assent or unposted payment.
- **Then:** Activation denied; status explains missing prerequisite; no fake financial events.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-07-US08 — Purchase additional shares for an existing member

**As a** Share subscription Maker, **I want to** purchase additional shares for an existing member, **so that** members can increase holdings through separate transactions.

**Priority:** P0 · **Status:** NOT RUN

**P2-07-AC08A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Use existing 15-share member; create new request for 10 shares at ₹10 and stage approved sandbox payment.
- **Then:** Separate application/settlement/workflow; ₹100 due; existing holdings stay 15 until allotment.

**P2-07-AC08B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Create second pending same-member request and try attach first request authorization/payment.
- **Then:** Cross-transaction use rejected; no ambiguous subject lookup.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-07-US09 — Post subscription and allot only once

**As a** Share Checker / executor, **I want to** post subscription and allot only once, **so that** the register and paid-up capital reconcile.

**Priority:** P0 · **Status:** NOT RUN

**P2-07-AC09A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Review exact receipt and allotment authorizations; post ₹100 receipt and allot 10 shares; issue authorized certificate if applicable.
- **Then:** Holdings 25; incremental capital ₹100; isolated member/fixture total ₹250; distinct serial range and balanced journals.

**P2-07-AC09B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Double-click posting/allotment/certificate, concurrent capital exhaustion or invalid settlement.
- **Then:** Idempotent/no duplicate; capital and unique serial constraints enforced.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-07-US10 — Calculate each service eligibility from actual holdings

**As a** Member service officer, **I want to** calculate each service eligibility from actual holdings, **so that** share requirements do not imply full financial readiness.

**Priority:** P0 · **Status:** NOT RUN

**P2-07-AC10A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** For 15 paid-up shares, FD threshold 10 and RD 10, verified nominee and missing active products; refresh Member 360.
- **Then:** Share checks pass, FD/RD still blocked for missing product; direct role-aware action shown.

**P2-07-AC10B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Use pending shares, cancelled certificate/holding or policy effective-date mismatch as qualifying holdings.
- **Then:** Only actual applicable register holdings qualify; server rechecks before financial execution.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-07-US11 — Control transfers, reductions and exits

**As a** Shares governance officer, **I want to** control transfers, reductions and exits, **so that** members retain required qualifying shares while obligations exist.

**Priority:** P0 · **Status:** NOT RUN

**P2-07-AC11A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Review proposed transfer or reduction against applicable Rule 8 restrictions, original holding snapshot and open deposits/loans; retain audit.
- **Then:** Only authorized permitted transfer executes; affected eligibility recalculated; old holding history retained.

**P2-07-AC11B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Attempt transfer beyond applicable restriction or reducing below required shareholding while deposit/loan exists.
- **Then:** Blocked; no unauthorized reduction; lawful servicing not indiscriminately prevented.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-07-US12 — View history, certificates and membership policy impacts

**As an** Auditor / member service officer, **I want to** view history, certificates and membership policy impacts, **so that** I can explain the actual completed journey.

**Priority:** P0 · **Status:** NOT RUN

**P2-07-AC12A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Inspect existing CERT-1, historical admission terms, later additional purchases, effective nominee and pending replacement; export scoped history.
- **Then:** Admission versus additional shares distinct; current vs pending revision clear; issued certificate shows view/print, not duplicate issue.

**P2-07-AC12B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Revise policy and try rewrite historical certificate/contract or use pending nominee as verified.
- **Then:** Historical records immutable; only new effective eligibility reevaluated; replacement requires separate authorization.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.
