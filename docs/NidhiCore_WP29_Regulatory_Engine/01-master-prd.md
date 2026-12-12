# WP29 master product requirements

## Problem

The current demo exposes 13 internal checks as if they were statutory rules. All versions look alike; legacy source links fail; seeded decisions can show blanket PASS; and certain embedded checks verify existence rather than the actual statutory condition. A Nidhi operator cannot reliably tell what a policy means, where a requirement originates or why a decision was allowed.

## Target outcome

A maintained product-level regulatory library supplies approved, applicable legal requirements. Company management configures tighter business limits and financial products within those requirements. WP28's guided business forms automatically evaluate the applicable clauses, display understandable results and preserve independent approvals. Auditors can reproduce the decision from exact versions and stored facts.

## Scope and separation

| Layer | Owner | Editable by company? | Output |
| --- | --- | --- | --- |
| Statutory sources and clause interpretations | Product compliance team + qualified legal/CA/CS reviewers | No direct override | Reviewed versioned rules |
| Applicability | Compliance maker and independent checker | Evidence/profile only | Company-specific effective catalogue |
| Company policies | Authorized company management | Yes, within legal bounds | Versioned business limits |
| Product settings | Product maker/checker | Yes, within both constraints | Approved FD/RD/loan/savings terms |
| Transaction evaluations | Server and authorized human reviewers | No manual outcome selection | Per-clause fact/result snapshots |
| Operational/security controls | Product engineering and authorized management | Within permission policy | Separate results, not statutory claims |

Personas: product compliance curator (new narrowly scoped role to design), professional reviewer, company compliance maker/checker, branch maker, authorized financial executor, accountant/auditor, read-only demo viewer. A platform administrator is not automatically a professional reviewer or financial checker.

## Objectives and non-goals

- Correct 2014-vs-2022 confusion: one principal legal instrument with applicable amendments; company policy versions are not independent statutory regimes.
- Prove actual source identity, dates, clauses, applicability, expected/observed values and reasons.
- Preserve historical evaluations and immutable signed evidence; provide corrected annotations with provenance.
- Reuse canonical finance, ledger, approval, document storage and WP28 orchestration. Keep old records readable.
- No legal certification, direct MCA filing, automatic legal interpretation from an LLM, live banking activation, new financial products or native app development implied. Legal requirements outside currently offered products are catalogued as manual/not offered, not silently omitted or deemed passed.

## Acceptance

47 new stories and 94 acceptance tests are in the registers. Treat each as an independently asserted test; split complex clauses further when needed. Pass means a particular assertion at a pinned commit, not an entire work package Markdown report. Maintain original 129/258 and WP28 43/86 + 24 regression coverage. Do not change existing IDs or clear unresolved external gates.

## Success metrics

- 100% of applicable reviewed clauses mapped to evidence, handler or explicit human review.
- Zero raw technical inputs required in normal staff workflows.
- Zero unresolved applicable checks presented as Passed; zero invalid source links presented as verified official documents.
- Correctly differentiated historical and current results, successful source retrieval from archive, no duplicate financial posting, no cross-tenant disclosure.
- Engineering acceptance and legal/professional signoff separately recorded. Synthetic sandbox remains visibly synthetic.
