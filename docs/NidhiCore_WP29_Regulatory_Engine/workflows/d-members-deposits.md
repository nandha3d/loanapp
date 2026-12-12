# WP29-D — Members, shares and deposits

## Purpose

Compute exact member/share/NOF/deposit facts with canonical services and financial controls.

Inspect baseline paths: `workflowCompliance.ts; member/share/deposit APIs and services; reports; ledger` (some are service areas rather than exact filenames). Reuse existing code where it satisfies exact acceptance. Read [shared architecture](../05-engine-data-api-contract.md), [source review](../03-official-sources-and-legal-review.md), [UI spec](../07-compliance-ui-ux.md) and [QA gates](../10-qa-and-release-gates.md). All legal citations below are candidate review targets.

## User stories and acceptance criteria

### WP29-US-D-01 — Member eligibility and KYC

**Requirement:** `WP29-FR-D-01` · **Legacy group:** N02 · **Candidate citation:** Rules 6(f),(h), 8(1)–(3), 12(3)–(4) · **Impacted modules:** MEM SEC DOC REG

As a Membership maker, I want member eligibility and KYC to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Check actual legal identity, age, eligible member type and required introduction/identity/address evidence; distinguish candidate and approved member.

- [ ] `WP29-AC-D-01-01` — Eligible adult candidate with independently verified documents is admitted.
- [ ] `WP29-AC-D-01-02` — Body corporate, trust, minor membership or missing/stale required proof is denied or held.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-D-02 — Member threshold and guardian exception

**Requirement:** `WP29-FR-D-02` · **Legacy group:** N02 · **Candidate citation:** Rules 8(2)–(3) · **Impacted modules:** MEM FD RD SAV REG

As a Compliance officer, I want member threshold and guardian exception to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Evaluate membership count on relevant date and lawful minor deposit through eligible guardian; review exceptions explicitly.

- [ ] `WP29-AC-D-02-01` — Verified guardian/member relationship and reviewed exception follows approved deposit path.
- [ ] `WP29-AC-D-02-02` — Exit below applicable threshold or minor loan/member application is blocked; no fabricated count.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-D-03 — Shares and deposit holdings

**Requirement:** `WP29-FR-D-03` · **Legacy group:** N03 · **Candidate citation:** Rule 7(1)–(3) · **Impacted modules:** SHR MEM FD RD SAV

As a Share officer, I want shares and deposit holdings to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Enforce fully paid equity share denomination, issue-charge restriction and deposit-kind-specific minimum holdings; respect reviewed legacy exception.

- [ ] `WP29-AC-D-03-01` — FD holder meets approved minimum holdings and RD/savings holder meets their distinct minimum.
- [ ] `WP29-AC-D-03-02` — Zero/insufficient paid holdings, prohibited issuance fee or unauthorized exception blocks action.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-D-04 — Share transfer while obligations exist

**Requirement:** `WP29-FR-D-04` · **Legacy group:** N03 · **Candidate citation:** Rule 8(4) · **Impacted modules:** SHR LON FD RD SAV

As a Share checker, I want share transfer while obligations exist to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Derive baseline shareholding at each relevant obligation inception and cumulative transfers; maintain minimum shares.

- [ ] `WP29-AC-D-04-01` — Transfer within reviewed cumulative limit retains required holdings and historical basis.
- [ ] `WP29-AC-D-04-02` — Multiple small transfers exceeding limit or resulting in below-minimum holdings fail atomically.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-D-05 — Audited NOF and capacity

**Requirement:** `WP29-FR-D-05` · **Legacy group:** N04 · **Candidate citation:** Rules 3(1)(d), 9, 11(1)–(4) · **Impacted modules:** GL REG FD RD SAV PAY

As a Accountant, I want audited NOF and capacity to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Compute and reconcile audited NOF components and company-wide deposit liabilities, including proposed acceptance/renewal under reviewed treatment.

- [ ] `WP29-AC-D-05-01` — Audited NOF 45 lakh, statutory cap 9 crore, lower company cap 5 crore; projected 50.10 lakh fits both.
- [ ] `WP29-AC-D-05-02` — Over-cap by one paisa, stale audited data or two concurrent deposits racing remaining capacity cannot both succeed.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-D-06 — Minimum capital and NOF

**Requirement:** `WP29-FR-D-06` · **Legacy group:** N04 · **Candidate citation:** Rules 4(1), 9; 2022 transitions · **Impacted modules:** ORG GL REG

As a Compliance checker, I want minimum capital and NOF to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Check applicable effective capital/NOF floors and transitional dates, with audited evidence and approved amendments.

- [ ] `WP29-AC-D-06-01` — Reviewed 2022+ fixture meets applicable 10 lakh capital and 20 lakh NOF floors.
- [ ] `WP29-AC-D-06-02` — Below floor, missing evidence or wrong cohort remains blocked; no hardcoded generic legacy allowance.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-D-07 — FD and RD product tenure

**Requirement:** `WP29-FR-D-07` · **Legacy group:** N05 · **Candidate citation:** Rule 13(1)–(3) · **Impacted modules:** PRD FD RD INT

As a Product maker, I want fD and RD product tenure to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Evaluate selected product version and requested dates, including reviewed mortgage-linked RD exception.

- [ ] `WP29-AC-D-07-01` — FD 6/60 months and ordinary RD 12/60 months pass tenure bounds under reviewed rule.
- [ ] `WP29-AC-D-07-02` — FD 5/61 or RD 11/61 months fails unless a specific applicable exception is verified.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-D-08 — Savings interest eligibility

**Requirement:** `WP29-FR-D-08` · **Legacy group:** N05 · **Candidate citation:** Rule 13(4) · **Impacted modules:** SAV INT PRD

As a Product maker, I want savings interest eligibility to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Apply interest-qualifying balance ceiling and reviewed nationalised-bank rate benchmark; do not confuse interest ceiling with absolute account-balance prohibition.

- [ ] `WP29-AC-D-08-01` — Balance 120000 yields at most 100000 interest-eligible basis under reviewed convention.
- [ ] `WP29-AC-D-08-02` — Interest on excess balance or above benchmark plus approved statutory spread is rejected.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-D-09 — FD/RD rate ceiling

**Requirement:** `WP29-FR-D-09` · **Legacy group:** N05 · **Candidate citation:** Rule 13(5); referenced RBI directions · **Impacted modules:** FD RD PRD INT REG

As a Product checker, I want fD/RD rate ceiling to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Resolve reviewed external NBFC public deposit interest ceiling version by effective date; validate exact scheme and renewal.

- [ ] `WP29-AC-D-09-01` — Reviewed rate source and selected rate at ceiling pass.
- [ ] `WP29-AC-D-09-02` — Rate 0.01 percentage point above ceiling, missing benchmark or future draft fails/holds.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-D-10 — Premature closure and death claims

**Requirement:** `WP29-FR-D-10` · **Legacy group:** N06 · **Candidate citation:** Rule 13(6)(a)–(c) and proviso · **Impacted modules:** FD RD INT DOC GL

As a Deposit checker, I want premature closure and death claims to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Calculate elapsed term, lawful interest treatment, prior payouts and separate verified death/survivor/nominee/legal heir route.

- [ ] `WP29-AC-D-10-01` — Approved closure example shows elapsed months, eligible rate and reconciled settlement.
- [ ] `WP29-AC-D-10-02` — Early ordinary closure is blocked; death exception without proof or mismatched beneficiary is not applied.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-D-11 — Historical reserve adequacy

**Requirement:** `WP29-FR-D-11` · **Legacy group:** N07 · **Candidate citation:** Rule 14 and proviso · **Impacted modules:** REG GL BNK FD RD SAV

As a Accountant, I want historical reserve adequacy to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Resolve last working day of second preceding month, historical outstanding deposit balance and currently eligible unencumbered instruments; calculate required amount and reviewed exception expiry.

- [ ] `WP29-AC-D-11-01` — Reference deposits 50 lakh, required 5 lakh, eligible 3 lakh produces shortfall 2 lakh; 5 lakh meets equality.
- [ ] `WP29-AC-D-11-02` — Missing calendar or history, pledged instrument, wrong institution or expired withdrawal approval cannot pass.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-D-12 — Deposit disclosures and evidence

**Requirement:** `WP29-FR-D-12` · **Legacy group:** N13 · **Candidate citation:** Rule 12(1)–(4) · **Impacted modules:** DOC MEM FD RD SAV

As a Deposit maker, I want deposit disclosures and evidence to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Generate versioned deposit application and required statements from approved financial sources; obtain and preserve depositor acknowledgement and introduction.

- [ ] `WP29-AC-D-12-01` — Rendered application includes all reviewed field clauses and signed/attested acknowledgement.
- [ ] `WP29-AC-D-12-02` — Missing required field, invalid identity/address evidence or altered file after review blocks acceptance.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

## Exit conditions

All agreed engineering assertions pass, exact source/applicability gaps remain visible, canonical financial and security regressions pass, and no production execution is enabled. Update requirement register and release report.
