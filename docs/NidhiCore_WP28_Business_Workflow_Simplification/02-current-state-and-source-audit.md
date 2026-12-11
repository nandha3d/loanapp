# 02 — Current state and source audit

Reviewed remote head `6f4977ec4362dc23e121de8775459c4ae0f863b3`. WP27 feature commit `f834fad622ed92c3dee5cb6e49bf15179ba520a5`. This is a targeted read-only source review, not an exhaustive runtime audit. Screenshots are user-provided hosted evidence. Current deployment SHA must be verified independently by the implementation agent.

| Finding | Evidence | Required outcome |
|---|---|---|
| UX-01 Policy review mixes daily operations and advanced setup | User screenshot (Maker); manual policy version, source URL, hash fields | Separate advanced administration; use existing active policy automatically |
| UX-02 Manual decision plumbing remains | Membership, deposits, lending components explicitly pass decision IDs | Derive and link within governed orchestration |
| UX-03 Internal command names and references | User screenshot decision register; some subject labels improved in WP27 | Business labels and safe deep links across all modules |
| UX-04 Invalid regulatory URLs | User screenshots show MCA error for `/nidhi-rules-2022` and `example.invalid` DNS error | Verified source register, explicit synthetic labels, no fabricated statutory reference |
| UX-05 Placeholder evidence | User screenshots show repeated-letter hashes | Real digests of actual synthetic fixture bytes; retain historic placeholders labelled unverified |
| UX-06 Checker history missing in historical seeded decision | Screenshot shows `Approved by (Checker): None` | Show unknown/legacy provenance; never invent a checker |
| UX-07 Drawer appears repetitive in supplied long screenshot | May be capture stitching or rendering defect; reproduce in real browser | One detail section per record; correct scrolling/focus |
| UX-08 Compliance facts need actionable review | Earlier checker screenshot showed missing inputs and 2 members; later Maker screen shows 2 statutory records | Verify current database, not stale assumptions; show real causes and remediation |
| UX-09 WP27 review confirmation | WP27 report describes UI checkbox gate | Verify server-side revision/evidence binding; not checkbox-only approval |

## Source anchors

| File | Existing behavior to reuse / verify |
|---|---|
| [customerPolicyDecision.ts](https://github.com/nandha3d/loanapp/blob/6f4977ec4362dc23e121de8775459c4ae0f863b3/lib/nidhi/customerPolicyDecision.ts) | `CUSTOMER_POLICY_TARGET_RULES`, target resolution, submission, checker verification, final decision, scope and expiry. Current maker-owned final recording must be preserved or explicitly refactored with equivalent attribution. |
| [policyStore.ts](https://github.com/nandha3d/loanapp/blob/6f4977ec4362dc23e121de8775459c4ae0f863b3/lib/nidhi/policyStore.ts) | `assertSandboxPolicyAuthority`, propose/approve/reject policy, overlap prevention, decision evaluation. |
| [governance route](https://github.com/nandha3d/loanapp/blob/6f4977ec4362dc23e121de8775459c4ae0f863b3/app/api/nidhi/customer/governance/route.ts) | Existing command handlers; do not bypass authorization in new orchestration. |
| [Members UI](https://github.com/nandha3d/loanapp/blob/6f4977ec4362dc23e121de8775459c4ae0f863b3/app/nidhi/app/members/CustomerMembersClient.tsx) | `submitMembership`, `approveMembership`, nominee flow. |
| [Deposits UI](https://github.com/nandha3d/loanapp/blob/6f4977ec4362dc23e121de8775459c4ae0f863b3/app/nidhi/app/deposits/CustomerDepositsClient.tsx) | Quote/application/approval/funding/RD receipt and settlement commands. |
| [Lending UI](https://github.com/nandha3d/loanapp/blob/6f4977ec4362dc23e121de8775459c4ae0f863b3/app/nidhi/app/lending/CustomerLendingClient.tsx) | Quote, sanction, funding, reschedule, settlement. |
| [WP27 report](https://github.com/nandha3d/loanapp/blob/6f4977ec4362dc23e121de8775459c4ae0f863b3/docs/nidhicore-complete-release/evidence/WP27_COMPLIANCE_UX_COMPLETION.md) | Reported drawers, exports, warnings and synthetic fixtures; local checks reported, Linux/hosted gates noted pending in report. |

Additional existing anchors from earlier reviews to recheck at implementation head: `lib/nidhi/authority.ts`, `branchAuthority.ts`, `complianceHolds.ts`, `customerGovernance.ts`, `evidenceStorage.ts`, `lib/accounting/nidhiLedger.ts`, `lib/nidhi/reports.ts`, customer collections, teller, staff and accounting routes. Use the exact current contracts, not guesses.
