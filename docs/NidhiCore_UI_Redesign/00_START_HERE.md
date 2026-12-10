# NidhiCore Finance — V4.2 customer experience redesign

**Date:** 8 December 2026 | **Audience:** developers, designer, product owner, QA

## Objective
Transform the current customer staff application into coherent, efficient financial operations software. This is a UX architecture and global component refactor, not a new accounting engine or a decorative theme refresh. Retain every supported and authorized transaction, its exact backend contract, security and reconciliation behavior. Keep the original engineering sandbox separate. Exclude Apache Fineract, new Flutter work and real-money activation. Member self-service is a separate scope decision.

## Evidence and baseline
- All 14 supplied screenshots (01_login through 14_profile) inspected; they show a local synthetic demo, primarily checker/admin views, mostly empty records. They do not prove workflow failure, missing maker controls or completeness. Screenshot build SHA unknown; some visible controls are newer than the merged source.
- Repository `nandha3d/loanapp`; [V4 integration](https://github.com/nandha3d/loanapp/tree/integration/nidhi-v4-customer-product) at [ce178a05](https://github.com/nandha3d/loanapp/commit/ce178a05c2c8e510456834f2acc77daa1d645307). [CI 48022194500](https://github.com/nandha3d/loanapp/actions/runs/48022194500) failed in authenticated browser/API regression. [PR #32](https://github.com/nandha3d/loanapp/pull/32) open, head `ef3a65f09f7a653892f300723e1fab0970cb6198`, CI [48040136200](https://github.com/nandha3d/loanapp/actions/runs/48040136200) and [48040136194](https://github.com/nandha3d/loanapp/actions/runs/48040136194) failed. PR includes evidence review, report corrections, ledger controls, bank statements, accrual correction and deposit product components, overflow corrections. Do not duplicate or overwrite.
- Prior `NidhiCore_V4_1_Final_Customer_Workflow_Completion.md` included in this package as a reference. Its instruction not to redesign applies to V4.1; this V4.2 specification explicitly authorizes the presentation and workflow redesign only, retaining all financial/security requirements. Resolve PR32 and establish green baseline before dependent UX PRs. Refresh state before implementation.
- Existing architecture: `app/nidhi/app/CustomerWorkspaceFrame.tsx`, `app/nidhi/app/customer.css`, `components/layout/WorkspaceShell.tsx`, `WorkspaceFrames.tsx`, `WorkspacePreference.tsx`, `lib/nidhi/customerNavigation.ts`, `app/globals.css`, `lib/themes`, `components/nidhi/CustomerPolicyDecisionPanel.tsx`, 13 customer page routes, 12 customer API route files (incl context). Shared auth, edition gates and Nidhi domain services are normative; customer-facing UX must not invoke engineering-only endpoints to bypass scope.

## Target experience
1. Global enterprise shell and design tokens; accessible, responsive navigation, current branch/identity/business date, clear page hierarchy.
2. Standard list-first module screens with business KPIs, searchable records, contextual actions and real empty/error/loading states.
3. Detail page or drawer with financial history, evidence and available actions; multi-step flows only for complex transactions. Normal employees must never type a SHA-256 hash, internal approval ID or idempotency key.
4. One reusable maker-to-checker experience: submit an exact business intent; verify real evidence; independent review; execute the authorized command; receipt or exception. Review-only records explicitly separate from executable authority.
5. Preserve all 14 reviewed screens and improve additional existing auth/developer pages; add subviews for gaps listed in 03. New route names are proposals; use registered routes or audited nested routes, never broken links.

## How to use the package
Read 01 global UI, 02 workflows and 03 coverage first. 04–17 specify the 14 supplied screens individually. 18 covers developer/activation/recovery and cross-module missing screens. 19 covers branch plan and acceptance. 20 is a master execution prompt. Every page spec inherits the global requirements, security gates and earlier V4.1 scope. Suggested layouts are requirements for implementation, not claims that the product has been built.
