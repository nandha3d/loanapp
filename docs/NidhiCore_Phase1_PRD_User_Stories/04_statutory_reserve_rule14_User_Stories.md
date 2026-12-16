# 04. Statutory reserve verification (Rule 14) — User stories & acceptance criteria

**PRD:** [04_statutory_reserve_rule14_PRD.md](04_statutory_reserve_rule14_PRD.md) · **Priority:** P0

Each story has two individually testable acceptance criteria. All criteria are proposed and **NOT RUN**. Use independent staff sessions, a migrated disposable sandbox and evidence from the exact build.

### P1-04-US01 — Derive the reference date

**As a** Finance officer, **I want to** derive the reference date, **so that** the reserve uses the correct statutory period.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-04-AC01A — Positive:** Given an authorized actor and required sandbox prerequisites, when: For 15 Dec 2026 load approved October 2026 calendar with defined last working day. Then: Derived date matches approved calendar and shows rationale.
- **P1-04-AC01B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Missing calendar or manual inconsistent date returns unresolved.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

### P1-04-US02 — Reconcile outstanding deposits company-wide

**As a** Finance officer, **I want to** reconcile outstanding deposits company-wide, **so that** reserve calculation covers every branch.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-04-AC02A — Positive:** Given an authorized actor and required sandbox prerequisites, when: Load reference-date balances for two branches totaling ₹50 lakh. Then: Snapshot totals ₹50 lakh without duplicates, with ledger trace.
- **P1-04-AC02B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Missing branch or incomplete historical ledger prevents a zero/pass result.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

### P1-04-US03 — Identify eligible unencumbered investments

**As a** Finance officer, **I want to** identify eligible unencumbered investments, **so that** only qualifying reserves count.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-04-AC03A — Positive:** Given an authorized actor and required sandbox prerequisites, when: Link ₹6 lakh of supported company-owned eligible investments. Then: Eligible total ₹6 lakh; source and ownership shown.
- **P1-04-AC03B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Pledged, expired, duplicate or unsupported investment excluded/held.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

### P1-04-US04 — Review exact reserve evidence

**As a** Checker, **I want to** review exact reserve evidence, **so that** approved inputs reflect truthful financial position.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-04-AC04A — Positive:** Given an authorized actor and required sandbox prerequisites, when: Review reference date, ledger and investments; approve with notes. Then: Independent approval recorded without overriding evaluated outcome.
- **P1-04-AC04B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Self-approval or evidence tampering rejected.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

### P1-04-US05 — Calculate required reserve and surplus

**As a** Compliance officer, **I want to** calculate required reserve and surplus, **so that** I know whether the requirement is satisfied.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-04-AC05A — Positive:** Given an authorized actor and required sandbox prerequisites, when: Evaluate ₹50 lakh at illustrative applicable 10% and eligible ₹6 lakh. Then: Required ₹5 lakh, surplus ₹1 lakh, pass only if other evidence valid.
- **P1-04-AC05B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Eligible ₹3 lakh produces ₹2 lakh shortfall despite approved inputs.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

### P1-04-US06 — Correct missing or insufficient reserve evidence

**As a** Finance officer, **I want to** correct missing or insufficient reserve evidence, **so that** the hold has a clear resolution path.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-04-AC06A — Positive:** Given an authorized actor and required sandbox prerequisites, when: From shortfall view open corrective action; submit new supported revision. Then: Prior shortfall preserved; new calculation shown after review.
- **P1-04-AC06B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Changing a display flag or generic exception cannot clear shortfall.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

### P1-04-US07 — Re-evaluate across dates and policy revisions

**As a** Compliance officer, **I want to** re-evaluate across dates and policy revisions, **so that** stale evidence cannot keep readiness green.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-04-AC07A — Positive:** Given an authorized actor and required sandbox prerequisites, when: Advance business date or change approved calendar/ledger source. Then: New evaluated reference and evidence validity reflected.
- **P1-04-AC07B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Old approved reference date cannot satisfy current requirement without applicability.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

### P1-04-US08 — See reserve readiness in setup and execution

**As a** Operator, **I want to** see reserve readiness in setup and execution, **so that** affected actions cannot bypass the dashboard hold.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-04-AC08A — Positive:** Given an authorized actor and required sandbox prerequisites, when: Refresh setup, inspect reserve reason and try affected new origination in sandbox. Then: Both UI and canonical gate reflect same rule result; servicing handled separately.
- **P1-04-AC08B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Direct API attempt with shortfall/missing evidence cannot bypass applicable execution restriction.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

