# Baseline source audit and corrective defects

The reviewed revision is `50efd137c11446d84b6f1a1844fa9ddcc3f9b458`. Hosted CI 48939073801 passed 11 executed jobs (two mobile packaging jobs skipped). Committed WP28 report records 84/86 acceptance passes and 23/24 corrective passes, with hosted verification pending; latest deployed SHA not independently verified. The following observations are based on source inspection and the supplied screenshots, not a complete penetration test or legal review.

| Defect | Observed at baseline | Required resolution |
| --- | --- | --- |
| WP29-D01 | `policy.ts` commandRules is a fixed map; internal groups are not legal citations. | Keep N01–N13 compatibility taxonomy; expand to approved applicable leaf rules. |
| WP29-D02 | `regulatorySourceCatalogue.ts` builds the same list for any regimeLabel; generic MCA portal URLs. N09 points to Rule 15(3) rather than collateral clause 15(4). | Exact legal source revisions and clause-level references. Rule 15(3) is audited deposit basis; 15(4) security; 20(6)(d) jewel LTV. |
| WP29-D03 | `workflowCompliance.ts` N04/N07 check input existence, not numeric adequacy; N05 checks product count; N10 checks tenure/nonnegative rate. | Use exact request and authoritative financial calculations. Audit stricter downstream checks before reusing; no divergent duplicates. |
| WP29-D04 | N01 defaults to SANDBOX_ACTIVE; N03 checks terms existence; N08 uses branch exposure and selected terms; N09 has positive fallback without verified collateral facts. | Fail closed for required facts, authoritative company/branch scope and approved applicability. Distinguish synthetic simulation. |
| WP29-D05 | N11 active branch/teller and N12 open period are operational checks, not whole statutory requirements. | Separate rule classes and add real statutory assessments. |
| WP29-D06 | `seed-nidhi-hosted-demo.ts` lines 510–555 creates all 13 rules as PASS; old decisions remain. | Seed scenario facts, evaluate actual applicable checks, mark legacy synthetic facts honestly. |
| WP29-D07 | `CustomerComplianceClient.tsx` renders ALL_RULE_IDS on each policy; decision detail falls back to PASS when overall ALLOW and no explicit stored outcomes. | Render configured clauses and recorded applicable outcomes; no inferred PASS. |
| WP29-D08 | `syntheticFixtureRepair.ts` detects old MCA path but not example.invalid; writes annotations to appSetting. | Detect placeholder domains/paths and unavailable docs; create audited corrections. |
| WP29-D09 | `customerGovernance.ts` reads original sourceRegister and drops title/statuteRef/reviewStatus; no repair annotation read in inspected function. | Typed projection of original + corrected provenance and review state; immutable originals unchanged. |
| WP29-D10 | Repair script allows omitted --tenant; helper has broad tenant filter and updates unapproved placeholder-hash rows. | Require explicit verified synthetic tenant and database sandbox guard; per-record synthetic provenance, backup, dry-run, audit, authorization. |
| WP29-D11 | Repeated-letter hashes, invalid legacy source URLs and checker None shown in hosted screenshots. | Do not invent signatures or actor. Show demo/legacy unavailable, evidence attribution and verified replacement references. |
| WP29-D12 | `policyStore.ts` checks required groups and sourceRegister coverage but source inclusion/ALLOW is not proof of correct legal predicate. | Bind exact reviewed rule revisions, handler/parameter digests and independent evidence; verify at canonical execution. |

## Source navigation

- [lib/nidhi/policy.ts](https://github.com/nandha3d/loanapp/blob/50efd137c11446d84b6f1a1844fa9ddcc3f9b458/lib/nidhi/policy.ts)
- [lib/nidhi/regulatorySourceCatalogue.ts](https://github.com/nandha3d/loanapp/blob/50efd137c11446d84b6f1a1844fa9ddcc3f9b458/lib/nidhi/regulatorySourceCatalogue.ts)
- [lib/nidhi/workflowCompliance.ts](https://github.com/nandha3d/loanapp/blob/50efd137c11446d84b6f1a1844fa9ddcc3f9b458/lib/nidhi/workflowCompliance.ts)
- [lib/nidhi/policyStore.ts](https://github.com/nandha3d/loanapp/blob/50efd137c11446d84b6f1a1844fa9ddcc3f9b458/lib/nidhi/policyStore.ts)
- [lib/nidhi/customerPolicyDecision.ts](https://github.com/nandha3d/loanapp/blob/50efd137c11446d84b6f1a1844fa9ddcc3f9b458/lib/nidhi/customerPolicyDecision.ts)
- [lib/nidhi/customerGovernance.ts](https://github.com/nandha3d/loanapp/blob/50efd137c11446d84b6f1a1844fa9ddcc3f9b458/lib/nidhi/customerGovernance.ts)
- [lib/nidhi/workflowOrchestrator.ts](https://github.com/nandha3d/loanapp/blob/50efd137c11446d84b6f1a1844fa9ddcc3f9b458/lib/nidhi/workflowOrchestrator.ts)
- [lib/nidhi/syntheticFixtureRepair.ts](https://github.com/nandha3d/loanapp/blob/50efd137c11446d84b6f1a1844fa9ddcc3f9b458/lib/nidhi/syntheticFixtureRepair.ts)
- [scripts/repair-nidhi-synthetic-fixtures.ts](https://github.com/nandha3d/loanapp/blob/50efd137c11446d84b6f1a1844fa9ddcc3f9b458/scripts/repair-nidhi-synthetic-fixtures.ts)
- [scripts/seed-nidhi-hosted-demo.ts](https://github.com/nandha3d/loanapp/blob/50efd137c11446d84b6f1a1844fa9ddcc3f9b458/scripts/seed-nidhi-hosted-demo.ts)
- [app/nidhi/app/compliance/CustomerComplianceClient.tsx](https://github.com/nandha3d/loanapp/blob/50efd137c11446d84b6f1a1844fa9ddcc3f9b458/app/nidhi/app/compliance/CustomerComplianceClient.tsx)
- [docs/nidhicore-complete-release/evidence/WP28_CORRECTIVE_COMPLETION.md](https://github.com/nandha3d/loanapp/blob/50efd137c11446d84b6f1a1844fa9ddcc3f9b458/docs/nidhicore-complete-release/evidence/WP28_CORRECTIVE_COMPLETION.md)
- [docs/nidhicore-complete-release/evidence/FINAL_GO_NO_GO.md](https://github.com/nandha3d/loanapp/blob/50efd137c11446d84b6f1a1844fa9ddcc3f9b458/docs/nidhicore-complete-release/evidence/FINAL_GO_NO_GO.md)

## Investigation before coding

Trace canonical deposit/lending/accounting domain checks, statutory snapshots, `branchAuthority.ts`, approval and financial execution guards. The findings concern inspected embedded and presentation paths. Some domain services may already enforce stricter conditions; reuse them and prove parity rather than asserting all backend controls are absent. Inventory every API/import/job command and prove which canonical check guards it.
