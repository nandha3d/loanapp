# 04 — Embedded compliance and evidence contract

## Principle

A check must be based on authoritative current facts, approved rules and a specific operation. Automation eliminates manual copying, not independent human verification. N01–N13 are internal software identifiers, not statutory citations. Verify exact `CUSTOMER_POLICY_TARGET_RULES` / `commandRules` for each target at implementation time; do not apply all 13 indiscriminately. The examples below identify inputs, not an approved legal interpretation.

| Internal rule | System-derived checks (examples) | Human or external evidence where required |
|---|---|---|
| N01 Company eligibility | Operating status, approved policy, compliance holds | Declaration/eligibility evidence, authorized effective date |
| N02 Membership | Candidate type, status, age from DOB, duplicate results | KYC authenticity, identity/eligibility review |
| N03 Shares | Approved share terms, paid/allotted holdings, member match | Resolution, subscription evidence, exceptional claims |
| N04 Capital/deposit limits | Approved statutory inputs, current liabilities, proposed exposure | CA-reviewed financial facts, signed applicable policy |
| N05 Deposit terms | Effective product version, tenure/rate/amount range, quote | Approved product terms and exception evidence |
| N06 Withdrawal/closure | Account status, maturity, lien, liabilities, prior settlement | Claimant documents, legal authority and exceptions |
| N07 Reserve | Approved reserve reference date, historical balances, reserve metric | Reviewed reserve evidence and working-day confirmation |
| N08 Loan exposure | Existing member exposure, configured caps, product limits | Eligibility evidence, legally approved exceptions if allowed |
| N09 Collateral | Registered ownership relation, valuation amount, LTV, custody status | Actual appraisal, title and custody verification |
| N10 Loan pricing | Approved term/rate, pricing constraints, quote version | Approved policy basis; CA validation where necessary |
| N11 Branch/collection | Active branch, grant scope/expiry, limits, teller session | Required branch permission and approved authority exception |
| N12 Dividends/reporting | Approved period, posting state, computed entitlements | Resolution, CA/CS and filing evidence |
| N13 Documents/disclosures | Required evidence present, digest, scan status, consent version | Truth, completeness, signature and acknowledgement verification |

## Check result schema (proposed)

`checkId`, `ruleCode`, `titleKey`, `status`, `severity`, `sourceType`, `sourceRef`, `sourceRevision`, `observedAt`, `businessDate`, `expected`, `observed`, `evidenceIds`, `reviewRequired`, `messageKey`, `remediationRoute`, `policyVersionId`, `validUntil`. Distinguish machine-derived, human-reviewed, external approval and not-applicable facts. Missing data returns REVIEW_REQUIRED or BLOCKED; client cannot set computed outcomes. A hard statutory denial cannot be overridden by a generic reviewer. Existing-obligation servicing rules are retained, not converted into blanket denial.

## Evaluation stages

1. On draft preview, resolve approved product/terms/policy versions, authority, scope and current facts. Preview is not authorization.
2. On submit, canonicalize normalized payload and recompute. Bind to tenant/app/branch/subject/action, business date, amount, currency, quote/hash, source revisions, required rule outcomes and evidence digest. Store immutable request revision.
3. Independently verify required human evidence. Machine-derived checks are read-only in review UI. A checker cannot approve their own request or edit original facts. A correction returns to maker.
4. Before authorization and before execution, reload relevant facts, permissions and approval validity. If facts change or expiry passes, invalidate affected authorization and request review. Use server time and business date consistently.
5. Execute only through existing domain/posting services. Record decision(s) and consumption with audit linkage. Maintain distinct approval vs ledger decisions where required by current implementation (e.g. loan funding). A successful check is not a posting.

## Evidence workflow

Server generates unique evidence reference and SHA-256 over received original bytes; store encrypted object and integrity metadata, scan before release, scope download, no public URLs. Reuse approved evidence only when exact scope/version/purpose and expiry remain valid. Canonical structured facts use deterministic serialization and separately labelled digest; do not call it a signed document. Human reviewer records outcome, notes and identity; external signature or CA/CS approval cannot be derived from a hash. Do not trust arbitrary client hashes, repeated-letter placeholders or client-provided PASS outcomes. Keep raw technical evidence in advanced inspection and exports with authorization. Retain prior revisions and legal holds. Sandbox evidence and files must be visibly synthetic.

## Regulatory and financial checks

Use existing `branchAuthority`, `complianceHolds`, product limits, `policyStore`, `customerPolicyDecision` and ledger guards. No policy interval overlap. Do not silently override missing/expired limits. Confirm approved unconfigured-branch policy and explicit exceptions. Do not seed fictitious facts to bypass membership threshold, capital, reserve, loan exposure or operating status. A non-compliant demo can show blocked onboarding and lawful servicing; any separate compliant synthetic fixture must actually reconcile to its fabricated ledger and documented training rules, and remain isolated. Keep production execution disabled.
