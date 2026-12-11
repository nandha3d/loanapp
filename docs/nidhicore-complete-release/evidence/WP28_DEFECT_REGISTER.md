# WP28 Defect & Remediation Register

**Date:** 2026-12-11
**Branch:** `integration/nidhi-v4-customer-product`

| ID | Area | Finding | Resolution in WP28 | Status |
|---|---|---|---|---|
| UX-01 | Policy & Operations | Daily operations mixed with manual policy version/URL/hash entry | Embedded `ComplianceCheckPanel` + `EmbeddedComplianceSubmitter` using active policy automatically; policy admin kept in Compliance | **Resolved** |
| UX-02 | Decision Plumbing | Members, Shares, Deposits, Lending, Teller, Accounting forced manual `decisionId` copying | Added `NidhiWorkflowRequest` + `finalizeWorkflowDecision` + `resolveDecisionIdForOperation` server-side auto-resolution | **Resolved** |
| UX-03 | Technical Labels | Raw command names & `evidenceHash` inputs exposed to ordinary branch staff | Replaced with plain-language `N01..N13` localized checks (`i18n/{en,ta,hi,te,kn,ml}.ts`) and `EvidenceUploader` | **Resolved** |
| UX-04 | Regulatory URLs | `example.invalid/nidhi-rules-2014` and broken `mca.gov.in/nidhi-rules-2022` in seed/provision scripts | Replaced with `lib/nidhi/regulatorySourceCatalogue.ts` official MCA/India Code URLs | **Resolved** |
| UX-05 | Placeholder Hashes | `'a'.repeat(64)`, `'b'.repeat(64)`, `'c'.repeat(64)` and `sha256:0123...` in forms and seeds | Removed all placeholder inputs from 12 UI components; replaced seed hashes with `computeSyntheticFixtureDigest` | **Resolved** |
| UX-06 | Historical Checker | Legacy seeded decisions without checker attribution | Preserved honest `unknown/legacy` attribution in `WorkflowTimeline` & WP27 drawers without fabricating actors | **Resolved** |
| UX-07 | Unified Inbox | Fragmented review queues without unified deep-linking or return-to-maker flow | Upgraded `/nidhi/app/approvals` (`CustomerApprovalsClient.tsx`) with 6 tabs, detail drawer, timeline, and `APPROVE` / `RETURN` / `REJECT` | **Resolved** |
| ENV-01 | Local DB & CI | Local MySQL daemon inactive on Windows sandbox; Linux CI + Chromium E2E not yet triggered | Push branch to trigger `nidhi-v4-integration.yml` for migrated MySQL & Chromium verification | **Open (CI)** |
| REL-01 | Hosted Sandbox | Hosted VPS deployment (`nidhi.zolofunds.com`) gated on explicit owner approval | Deploy verified commit after CI green and explicit owner approval | **Open (Approval)** |
