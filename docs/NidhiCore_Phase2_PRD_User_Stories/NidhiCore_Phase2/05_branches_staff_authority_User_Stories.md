# 05. Branches & staff authority — User stories & acceptance criteria

**PRD:** [05_branches_staff_authority_PRD.md](05_branches_staff_authority_PRD.md) · **Priority:** P0 · **Status:** NOT RUN

Each story has a positive and a negative/boundary criterion. Use independent authorized sessions, migrated disposable sandbox and actual persisted data. Record actual output, tester/reviewer, build, business date, evidence and defects. For rejected writes assert protected records and journals unchanged. Where prerequisite is unavailable, record BLOCKED rather than forcing a pass.

### P2-05-US01 — Start from the registered office and plan branch expansion

**As a** Company administrator, **I want to** start from the registered office and plan branch expansion, **so that** a newly incorporated company is not prematurely authorized.

**Priority:** P0 · **Status:** NOT RUN

**P2-05-AC01A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Load a Phase 1 company with an established registered office; create a planned branch with code, address and target date.
- **Then:** Registered office is distinct from branch; planned branch has unique stable ID and cannot transact.

**P2-05-AC01B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Try duplicate normalized code or select another company as parent.
- **Then:** Validation rejects; no duplicate or foreign branch.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-05-US02 — Evaluate branch eligibility against the applicable rule version

**As a** Compliance Maker, **I want to** evaluate branch eligibility against the applicable rule version, **so that** I know which legal evidence is missing.

**Priority:** P0 · **Status:** NOT RUN

**P2-05-AC02A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Use a separate synthetic eligible-company fixture; attach audited profit years and current filing evidence; evaluate same-district branch count.
- **Then:** Result shows rule citations, actual years, counts, filing dates, evidence and next action.

**P2-05-AC02B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Use a new company with no three-year profit history or missing filings.
- **Then:** Branch remains planned/held; no fake affirmative status or activation.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-05-US03 — Manage location and permission requirements

**As a** Company secretary, **I want to** manage location and permission requirements, **so that** branch expansion is legally reviewable.

**Priority:** P0 · **Status:** NOT RUN

**P2-05-AC03A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Propose fourth branch in the registered-office district or first outside that district within same state; attach valid synthetic NDH-2/RD permission.
- **Then:** Permission requirement and approved scope are visible; exact proposed address and dates bound to decision.

**P2-05-AC03B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Attempt out-of-state branch or missing/mismatched permission.
- **Then:** Activation blocked by applicable rules; no generic permission override.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-05-US04 — Review branch activation

**As an** Independent Checker, **I want to** review branch activation, **so that** only eligible locations become operational.

**Priority:** P0 · **Status:** NOT RUN

**P2-05-AC04A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Review exact planned branch, legal evidence, effective date and limits; approve, then advance to effective business date.
- **Then:** Future approval does not activate early; active branch appears only in granted scope; audit stores maker/checker.

**P2-05-AC04B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Maker attempts activation or evidence expires before effective date.
- **Then:** Self-approval denied; stale eligibility held and reevaluated.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-05-US05 — Record branch opening notices and changes

**As a** Governance officer, **I want to** record branch opening notices and changes, **so that** post-opening obligations and address history stay traceable.

**Priority:** P0 · **Status:** NOT RUN

**P2-05-AC05A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Record actual opening date, required Registrar intimation evidence and due date; propose an address change.
- **Then:** Obligation remains pending until evidence recorded; new approved revision preserves old address and opening trace.

**P2-05-AC05B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Try backdating a notice to conceal overdue filing or changing location without fresh evaluation.
- **Then:** Overdue state remains visible; mutation rejected or held for review.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-05-US06 — Configure operation-specific branch limits

**As a** Branch manager, **I want to** configure operation-specific branch limits, **so that** staff cannot exceed approved exposure.

**Priority:** P0 · **Status:** NOT RUN

**P2-05-AC06A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Propose per-transaction and daily cumulative limits with basis, currency and effective period; independent approval; test at exactly limit.
- **Then:** Permitted operation at boundary; projected use and remaining capacity match persisted commitments and postings.

**P2-05-AC06B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Two concurrent transactions individually below but jointly above limit, or one above per-transaction cap.
- **Then:** Only permissible commitment executes; no race, split bypass or unauthorized posting.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-05-US07 — Invite named employees and scope access

**As a** Staff administrator, **I want to** invite named employees and scope access, **so that** each person receives the minimum permissions needed.

**Priority:** P0 · **Status:** NOT RUN

**P2-05-AC07A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Invite a Maker to branch A; set app role, active dates and branch assignment; accept one-time activation through sandbox-safe delivery.
- **Then:** Named staff sees branch A only; invitation status and grants audited; secrets not displayed in logs.

**P2-05-AC07B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Reuse invite, assign a privileged role without required independent approval or guess branch B ID.
- **Then:** Replay/unauthorized grant denied; foreign data not exposed.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-05-US08 — Propose independent financial authority grants

**As an** Authority administrator, **I want to** propose independent financial authority grants, **so that** UI role is not confused with financial permission.

**Priority:** P0 · **Status:** NOT RUN

**P2-05-AC08A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Propose operation-level maker/checker/executor grants with dates, scope, monetary limits and evidence; independent review.
- **Then:** Effective grant reflects exact scope; allowed actions and authority summary update.

**P2-05-AC08B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Try self-grant, expired grant or incompatible reviewer on own request.
- **Then:** Backend denies, even for superadmin; no scope expansion.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-05-US09 — Revoke and suspend staff access immediately

**As a** Security administrator, **I want to** revoke and suspend staff access immediately, **so that** former staff cannot keep operating.

**Priority:** P0 · **Status:** NOT RUN

**P2-05-AC09A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Revoke grant or suspend user while signed in; test existing browser/session and API; assign pending work properly.
- **Then:** Access token/session invalidated or authorization rechecked; old session cannot execute; work visible to valid assignee.

**P2-05-AC09B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Use cached permission, direct API or old refresh token after revocation.
- **Then:** Denied; no transaction or approval performed.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-05-US10 — Reassign pending work without changing authorship

**As a** Supervisor, **I want to** reassign pending work without changing authorship, **so that** staff handover preserves accountability.

**Priority:** P0 · **Status:** NOT RUN

**P2-05-AC10A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Reassign a pending request from departing Maker to successor using approved reason; inspect activity.
- **Then:** Original requester/reviewer immutable; separate current assignee and handover history; task appears once.

**P2-05-AC10B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Try reassigning across unauthorized branch or replacing old reviewer attribution.
- **Then:** Denied; historical record unchanged; unknown legacy actors not guessed.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-05-US11 — Suspend or close a branch through a controlled lifecycle

**As a** Governance officer, **I want to** suspend or close a branch through a controlled lifecycle, **so that** member obligations remain protected.

**Priority:** P0 · **Status:** NOT RUN

**P2-05-AC11A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Initiate closure with board plan, applicable permission/notices and account servicing plan; independently approve servicing-only transition and final closure when reconciled.
- **Then:** New origination stops; permitted repayments/service routed explicitly; closure obligations and historical reports retained.

**P2-05-AC11B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Attempt hard delete, final closure with unresolved deposits, loans, cash/vault or required notices.
- **Then:** Blocked; no orphaned records or suppressed obligations.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-05-US12 — Review organization structure and effective permissions

**As an** Auditor, **I want to** review organization structure and effective permissions, **so that** branch-specific readiness is verifiable.

**Priority:** P0 · **Status:** NOT RUN

**P2-05-AC12A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Export branch register, role/authority grants, approval history and current as-of view for permitted company.
- **Then:** Registered office, planned/active/closed branches, grant expiry and current owner visible; counts reconcile.

**P2-05-AC12B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Try viewer mutation or export foreign tenant/staff sensitive data.
- **Then:** Denied/masked according to policy; audit records scoped.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.
