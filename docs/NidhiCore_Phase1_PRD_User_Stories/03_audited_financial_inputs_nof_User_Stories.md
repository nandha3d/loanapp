# 03. Audited financial inputs & NOF — User stories & acceptance criteria

**PRD:** [03_audited_financial_inputs_nof_PRD.md](03_audited_financial_inputs_nof_PRD.md) · **Priority:** P0

Each story has two individually testable acceptance criteria. All criteria are proposed and **NOT RUN**. Use independent staff sessions, a migrated disposable sandbox and evidence from the exact build.

### P1-03-US01 — Capture audited statement period and evidence

**As a** Finance officer, **I want to** capture audited statement period and evidence, **so that** the origin of each value is known.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-03-AC01A — Positive:** Given an authorized actor and required sandbox prerequisites, when: Enter statement period, reviewer and supporting document. Then: Revision links exact source and effective window.
- **P1-03-AC01B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Missing signed evidence or fabricated audit date prevents verified status.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

### P1-03-US02 — Record all NOF components

**As a** Maker, **I want to** record all NOF components, **so that** losses and intangible assets are not ignored.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-03-AC02A — Positive:** Given an authorized actor and required sandbox prerequisites, when: Enter ₹15 lakh equity, ₹30 lakh free reserves, zero evidenced deductions. Then: Server derives ₹45 lakh NOF; inputs and formula version visible.
- **P1-03-AC02B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Change deductions to ₹2 lakh and ₹1 lakh; NOF becomes ₹42 lakh; client cannot override.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

### P1-03-US03 — Reconcile NOF between profile and statutory inputs

**As a** Finance officer, **I want to** reconcile NOF between profile and statutory inputs, **so that** no contradictory approved values drive deposits.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-03-AC03A — Positive:** Given an authorized actor and required sandbox prerequisites, when: Compare profile and statutory inputs for identical source period. Then: Matched revision linked to both consumers.
- **P1-03-AC03B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Mismatching NOF creates reconciliation blocker; no false readiness.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

### P1-03-US04 — Calculate company-wide deposit capacity

**As a** Finance officer, **I want to** calculate company-wide deposit capacity, **so that** all branches share the same statutory limit.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-03-AC04A — Positive:** Given an authorized actor and required sandbox prerequisites, when: Use illustrative ₹45 lakh NOF and applicable 20× multiplier, current liability ₹50 lakh. Then: Ceiling ₹9 crore and statutory headroom ₹8.5 crore before tighter limits.
- **P1-03-AC04B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Negative NOF or liability over limit blocks new deposit capacity; no unsigned override.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

### P1-03-US05 — Record NPA and provision inputs

**As a** Finance officer, **I want to** record NPA and provision inputs, **so that** financial compliance sees reviewed facts.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-03-AC05A — Positive:** Given an authorized actor and required sandbox prerequisites, when: Enter dated NPA and provision evidence with source references. Then: Snapshot retains exact values and provenance.
- **P1-03-AC05B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Unknown NPA cannot silently become zero; invalid negative amount rejected.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

### P1-03-US06 — Approve exact financial revision

**As a** Checker, **I want to** approve exact financial revision, **so that** calculations and evidence are independently reviewed.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-03-AC06A — Positive:** Given an authorized actor and required sandbox prerequisites, when: Open pending input, compare source and derived numbers, approve with notes. Then: Reviewer and revision persisted; result recomputed.
- **P1-03-AC06B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Self-approval, changed data or invalid document integrity rejected.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

### P1-03-US07 — Select valid financial revision as of a date

**As a** Compliance officer, **I want to** select valid financial revision as of a date, **so that** old or future data cannot unlock origination.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-03-AC07A — Positive:** Given an authorized actor and required sandbox prerequisites, when: Approve successive nonoverlapping revisions and request two as-of dates. Then: Correct approved snapshot selected for each date.
- **P1-03-AC07B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Expired/ambiguous revision returns hold; historical record not overwritten.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

### P1-03-US08 — Record unavailable audited history

**As a** New-company administrator, **I want to** record unavailable audited history, **so that** I can continue lawful setup without fabricating accounts.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-03-AC08A — Positive:** Given an authorized actor and required sandbox prerequisites, when: Select audited history unavailable and enter reason/evidence if available. Then: Draft proceeds with explicit professional-review dependency; production blocked.
- **P1-03-AC08B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Synthetic or unsupported alternative cannot certify production.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

