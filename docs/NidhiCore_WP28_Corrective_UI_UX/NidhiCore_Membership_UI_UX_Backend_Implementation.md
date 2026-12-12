# NidhiCore Finance — Membership onboarding, KYC & member workspace

**Implementation specification | WP18 KYC / WP28 corrective closure | Revision 1.0 | 12 December 2026**

**Audience:** Product owner, frontend engineer, backend engineer, QA engineer and compliance reviewer.  
**Repository:** `nandha3d/loanapp` · `integration/nidhi-v4-customer-product`  
**Reviewed baseline:** [`5c1b3e7fc4fb4e88c3756ff5964809c55ccedc65`](https://github.com/nandha3d/loanapp/commit/5c1b3e7fc4fb4e88c3756ff5964809c55ccedc65), commit message `WP18 KYC bug update`.  
**Release scope:** Interactive synthetic sandbox only. Production activation and electronic KYC provider integrations are not authorized by this document.

> **Mandatory implementation outcome:** A Maker opens Add Member, enters details once, uploads the correct supporting evidence, submits one connected onboarding case, and can track that person's progress. An independent Checker opens that same case, reviews the exact submitted revision and its documents, and completes the authorized review stages. The system automatically prepares the next membership stage and updates the actual member record. Nobody has to remember a CIF ID, type a document number a second time, manually create a policy decision, or guess which screen comes next.

This document is the screen-by-screen build contract. It supersedes earlier *membership UI design instructions* where they conflict, but does not waive the original financial, security, WP18, WP28 or WP29 controls. All data examples are fictional. Logical new model/route/component names below are proposed; map them to the actual code before implementing. Legal document requirements and membership eligibility are governed by reviewed applicable policy, not by invented UI defaults. No live database access or browser acceptance is claimed here.

## Contents

1. [Current defects and scope](#1-current-defects-and-scope)
2. [Product model and roles](#2-product-model-and-roles)
3. [Information architecture and visual system](#3-information-architecture-and-visual-system)
4. [Screen-by-screen implementation](#4-screen-by-screen-implementation)
5. [Field and evidence specifications](#5-field-and-evidence-specifications)
6. [Per-person state machine and permissions](#6-per-person-state-machine-and-permissions)
7. [Backend, data and API contracts](#7-backend-data-and-api-contracts)
8. [Security, audit and migration](#8-security-audit-and-migration)
9. [User stories and acceptance tests](#9-user-stories-and-acceptance-tests)
10. [Development plan and release gates](#10-development-plan-and-release-gates)
11. [Agent execution instruction](#11-agent-execution-instruction)

---

## 1. Current defects and scope

### 1.1 What the current implementation actually does

The supplied local sandbox screenshots show that a Maker registered a person, entered PAN, DOB and mobile, and the Checker attempted verification. The Checker screen displayed zero KYC files and `NIDHI_KYC_EVIDENCE_REQUIRED`. The Maker upload control was below the separate candidate form. This is a correctly blocked missing-evidence operation, not a reason to disable sandbox controls. The latest branch has basic upload, format/mismatch checks and a Continue Membership control, but remains a collection of loosely connected forms.

| ID | Confirmed observation / source | Required correction |
|---|---|---|
| M01 | `CustomerMembersKycPanel.tsx:62–67,123–133`: candidate progress uses existence of any candidate; evidence count adds local uploads; duplicate progress uses a transient result; membership indicator is always pending. | Render persisted progress for **one selected case and revision**. Never infer one person's status from another. |
| M02 | `CustomerMembersKycPanel.tsx:193–201`: upload is attached to selected candidate underneath the create form. `uploadedArtifacts` is not keyed by selected customer. | Upload in that person's own document step; isolate state by case/revision, refetch persisted evidence and never silently switch to first candidate. |
| M03 | `CustomerMembersClient.tsx:494`: `onContinueMembership={() => setNewMemberOpen(true)}` discards the passed customer ID. Drawer at lines 707–729 starts an empty customer selection and requires DOB/member number again. | Route to the exact case; reuse DOB and identity, generate reference on server; no re-selection of unrelated person. |
| M04 | `CustomerMembersKycPanel.tsx:210–280`: heading says KYC verified before verification; checker types document number and expiry; Verify action can be attempted with missing files. | Review immutable Maker submission with explicit evidence preview; only valid actions enabled and reasons shown. |
| M05 | `customerMembers.ts:556–645`: checks any scoped KYC artifact exists, checks uploader is not reviewer, validates format and conditional PAN/Aadhaar match; updates customer status and audit. No exact document-to-revision binding in this function. | Require the exact current submitted evidence set, required types, integrity/scan/review checks, independent actor and atomic revision check. A file count is insufficient. |
| M06 | `membership/kycRules.ts`: generic document format fallback and supplied expiry check; Aadhaar accepts four or twelve digits; PAN can receive irrelevant expiry. | Reviewed allowlist and per-type schema; minimum necessary identity data; no expiry field for PAN; last four never proof of identity. |
| M07 | `members/route.ts:87–95`: review accepts checker-entered document type/number. | New review contract references immutable submitted document IDs and attestations, not replacement identity fields. Legacy API must not bypass this. |
| M08 | `customerMembers.ts:81–100`: unlinked active candidates limited to first 50. | Scoped server search and pagination, exact case lookup; distinguish registered people, applicants, approved and exited members. |
| M09 | `CustomerMembersClient.tsx:222–237,884–899` and members route: separate membership submit and embedded compliance drawer. | One case owns both stages and explicit linked workflow IDs; automatically prepare next authorized action; preserve independent approval and canonical admission. |
| M10 | `membership/members.ts` admission/service predicates rely on KYC status/verification metadata; examine all downstream callers for evidence-backed readiness. | Introduce shared current eligibility predicate and use it in all relevant direct APIs/financial services. Legacy unsupported verified statuses must not authorize new regulated activity. |
| M11 | Screenshot: duplicate headings, excessive empty panels, loan-related permission messages in KYC, raw error codes. | Clean role-specific workspace with one heading, concise contextual feedback and task-driven navigation. |
| M12 | Earlier HTML manual describes manual hashes and policy decisions; now stale. | Replace with actual verified screens, steps and synthetic practice data after implementation. |

### 1.2 Source files to retain and extend

Pinned source links: [KYC panel](https://github.com/nandha3d/loanapp/blob/5c1b3e7fc4fb4e88c3756ff5964809c55ccedc65/app/nidhi/app/members/CustomerMembersKycPanel.tsx), [Members client](https://github.com/nandha3d/loanapp/blob/5c1b3e7fc4fb4e88c3756ff5964809c55ccedc65/app/nidhi/app/members/CustomerMembersClient.tsx), [members API](https://github.com/nandha3d/loanapp/blob/5c1b3e7fc4fb4e88c3756ff5964809c55ccedc65/app/api/nidhi/customer/members/route.ts), [customer services](https://github.com/nandha3d/loanapp/blob/5c1b3e7fc4fb4e88c3756ff5964809c55ccedc65/lib/nidhi/customerMembers.ts), [KYC rules](https://github.com/nandha3d/loanapp/blob/5c1b3e7fc4fb4e88c3756ff5964809c55ccedc65/lib/nidhi/membership/kycRules.ts), [canonical membership services](https://github.com/nandha3d/loanapp/blob/5c1b3e7fc4fb4e88c3756ff5964809c55ccedc65/lib/nidhi/membership/members.ts), [EvidenceUploader](https://github.com/nandha3d/loanapp/blob/5c1b3e7fc4fb4e88c3756ff5964809c55ccedc65/components/nidhi/workflow/EvidenceUploader.tsx).

Extend existing encrypted evidence storage, approval orchestration, policy evaluation, branch and staff authority, i18n, nominee, share and accounting services. Do not build a second member ledger or maintain a disconnected frontend-only prototype. Inspect latest HEAD and exact schema/test scripts before coding; record changes since baseline.

### 1.3 Scope and non-goals

In scope: member directory, onboarding case, personal/contact/address, document capture and manual verification, duplicate screening, introducer where required, nominee, membership application/independent admission, member 360, initial share readiness, existing-customer continuation, corrections, periodic KYC review and exit readiness. Includes local and hosted interactive synthetic sandbox and read-only behavior. Out of scope unless separately authorized: electronic PAN/Aadhaar authentication, production KYC storage, live OTP/SMS, biometric capture, automatic legal approval, compulsory fields not backed by approved policy, changing share/deposit/loan formulas. Keep WP29 dependency states truthful.

## 2. Product model and roles

### 2.1 One person, connected records

Do not conflate a customer and a member. A customer is a registered person; a member is an independently admitted person under applicable company rules. A case is the user's working envelope across both records; it is not another financial account.

```text
Customer (one canonical person; CIF hidden behind business reference)
   └── Onboarding case (one active case for this admission)
        ├── Draft / immutable submission revisions
        ├── Submitted identity records and encrypted evidence revisions
        ├── Duplicate screening and individual resolutions
        ├── KYC review(s) and separate nominee review(s), where required
        ├── Membership application and independent authorization
        └── Canonical member profile (created once at correct stage)
              ├── Share subscriptions / allotments / certificates
              ├── Deposits, loans and collections (only as eligible)
              ├── Nominees and service requests
              └── KYC renewal, changes, exit / claims and audit timeline
```

A `customerCode` and a `memberNumber` are different generated business references. The case has a readable application reference even before admission. A reserved member number is not membership approval. A customer may have later KYC renewal/change cases; do not create a second member profile for them. A rejected or cancelled case retains history. Reopening or creating a successor case follows approved rules and reuses the customer when appropriate.

### 2.2 Role capability matrix

| Capability | Maker | Checker | Authorized executor / teller | Auditor / viewer | Admin without financial grant |
|---|---|---|---|---|---|
| View scoped directory | Yes | Yes | Scoped | Masked/read only | Scoped read only |
| Start/resume case, edit draft, upload | Yes | No | No | No | No |
| Run duplicate screen | Yes | Yes, if allowed | No | No | No |
| Resolve blocking matches | No independent resolution | Yes, independent | No | No | No |
| Submit onboarding / corrections | Yes | No | No | No | No |
| Review documents and KYC | No self-review | Yes, independently | No | Only authorized audit view | No unless explicit grant |
| Admit member | No | Yes, if authorized | Only if canonical grant permits | No | No unless explicit grant |
| Post share subscription/allotment | Request only as appropriate | Approve as appropriate | Only applicable grant | No | No unless explicit grant |
| Review KYC change/exit | Request | Independent review | Execute allowed stage | Read only | No unless explicit grant |

Actual capabilities derive from server role, financial authority, tenant, branch, app type, environment mode, business date, grant expiry and specific action. Do not infer financial authority from Super Admin. Do not allow role switching in deployed application; use separate authenticated Maker/Checker sessions. Provide clear banner and badge for both app role and financial role. Read-only mode disables every mutation at the server, not just in the UI. Company-wide duplicate search requires reviewed scope and masked projections; do not expose other-branch personal information.

## 3. Information architecture and visual system

### 3.1 Navigation and route design

Keep the existing `/nidhi/app/members` entry route and authenticated shell. Replace the general create/review panels with a case-oriented workspace. Proposed nested routes (or equivalent existing router implementation; preserve branch/language/theme and deep links):

| Route | Screen | Primary action |
|---|---|---|
| `/nidhi/app/members` | M-S01 Member workspace | Maker: Add Member; Checker: Review Applications |
| `/nidhi/app/members/onboarding/new` | M-S02 Start application | New person / Continue existing |
| `/nidhi/app/members/onboarding/[caseId]?step=...` | M-S03–M-S09 guided wizard / status | Save & continue or permitted next action |
| `/nidhi/app/members/review/[caseId]` | M-S10/11 independent review | Verify KYC / authorize membership stage |
| `/nidhi/app/members/[memberId]` | M-S12 member 360 | Contextual service actions |
| `/nidhi/app/members/[memberId]/kyc` | M-S13 review/change | Request renewal / resolve evidence gap |
| `/nidhi/app/members/[memberId]/exit` | M-S14 exit / claims | Start permitted request |

Internal IDs may be used in route parameters, never required user inputs. Verify all route targets server-side. Existing tab/deep link URLs must continue working with equivalent authorized destination. `/nidhi/app/approvals` remains unified inbox; Member Review Queue filters/link into the same tasks, never creates a second approval system.

### 3.2 Visual style — extend existing NidhiCore shell

Use existing theme tokens as authoritative. Default theme reference values: page `#F4F5F8`, surface `#FFFFFF`, sidebar `#191D23`, primary `#842B85`, text `#172536`, muted `#59697A`, border `#DDE2EA`. Success `#176B4C` on pale green, warning dark amber on pale yellow, danger dark red on pale red. Verify contrast in all themes; text/icon accompany color. Do not introduce new unrelated colors or a new UI framework.

| Element | Design target |
|---|---|
| Page header | One title, 26–30 px / semibold, short subtitle, aligned primary CTA; no repeated module headings |
| Section title | 18–20 px / semibold; body 14–16 px, labels 13–14 px |
| Layout | Existing sidebar 240–272 px desktop, main area flexible; comfortable 24 px desktop padding, 16 px tablet/mobile; no horizontal page overflow |
| Cards | 12 px radius, thin border, restrained shadow; 20–24 px internal padding; no giant empty cards |
| Forms | 2 columns on wide viewport, 1 on narrow; logical reading/tab order; required indicator plus help; 44 px target controls |
| Tables | Search/filter toolbar, readable business refs, sticky column header if appropriate, consistent 48–56 px rows; action names and status chips |
| Wizard | Desktop left stage rail (200–230 px), main form (max readable width ~760 px), right summary (280–320 px) if space allows; stacked summary on narrow viewport; sticky action footer without covering fields |
| Evidence review | Split view on wide desktop: document viewer and reviewed fields/checklist; tabs on mobile; one scroll owner per panel, accessible download |
| Empty states | Small icon, one sentence reason, one relevant next action; do not just show “No unlinked active customers” |
| Notifications | Inline field errors, one page-level outcome summary with case ref and next action; no technical error toast alone |

Use a single persistent environment indicator (“Synthetic sandbox • no real transactions”). Role badge (“Maker”, “Checker”) next to branch and business date. Do not duplicate banners. Breadcrumb `Members & KYC / Application APP-… / Documents`. Use local date formatting but ISO dates on server. Preserve existing six languages (EN, TA, HI, TE, KN, ML), accessible labels, keyboard navigation, focus restoration, screen reader announcements, sensible wrap for long translations. Test widths 320, 390, 768, 1024, 1440 and 1920. Do not hide errors/actions with CSS or horizontal clipping.

### 3.3 Reusable components (proposed)

`MemberWorkspaceHeader`, `MemberStatusMetrics`, `MemberDirectoryTable`, `OnboardingCaseList`, `OnboardingStepRail`, `CaseContextHeader`, `OnboardingWizardFooter`, `IdentityDocumentCard`, `CaseEvidenceUploader`, `DocumentReviewViewer`, `DuplicateResolutionPanel`, `OnboardingReadinessPanel`, `ReviewerChecklist`, `CaseTimeline`, `MemberProfileSummary`, `MemberServiceActions`. Extend existing NidhiCore UI primitives and EvidenceUploader. Only one case context provider per route. Query/cache key includes authenticated tenant, branch, case ID and revision. Never store unmasked identity or document bytes in localStorage/sessionStorage. Server returns exact next action and disabled reasons; frontend cannot derive permission from badge text.

---

## 4. Screen-by-screen implementation

All wireframes below are proposed build layouts, not screenshots of implemented code. Use synthetic application references; never copy user-supplied identity numbers into fixture code or screenshots.

### M-S01 — Member workspace / directory

**Purpose:** Show the right work for the logged-in role. Replace current generic panels with directory and onboarding task views.

```text
Members & KYC                                     [+ Add Member]  (Maker)
Manage member profiles, onboarding and verification
Chennai Head Office • Maker • Synthetic sandbox

┌───────────────┐ ┌───────────────┐ ┌───────────────┐ ┌──────────────┐
│ Active members│ │ Applications  │ │ KYC to review │ │ Action needed│
│       1       │ │       2       │ │       1       │ │       1      │
└───────────────┘ └───────────────┘ └───────────────┘ └──────────────┘
[Members] [Onboarding] [Review queue] [KYC renewals] [Nominees] [Exit]
[Search name, member no., application ref] [Status ▾] [Branch ▾] [Filter]
Name / Ref              Membership       KYC          Next action
Demo Member / MEM-001   Active           Verified*    [View profile]
Training Person A       Application      In review    [View status]
```

*Examples only; actual counts and states from authorized queries. Checker primary CTA is Review Applications (with eligible task count), not Add Member. A viewer sees View Members and explanatory read-only banner. For users with no actionable work, show empty-state guidance instead of creation form. Do not render Checker a card saying Maker authority required for every row; show a compact role explanation.*

- Members tab lists canonical member profiles, including approved/pending/exited filters. Onboarding tab lists cases with readable application ref, person, owner, current stage, last activity, reason and next action. Do not duplicate a case as a new customer in search results.
- Metrics are explicit disjoint definitions where intended: active members = approved canonical member profiles meeting active membership status; open applications = nonterminal onboarding cases; KYC to review = scoped actionable review tasks; action needed = returned/missing/stale cases assigned or accessible to the user. Do not sum these into total members. A customer registration alone does not increment member count. KYC completion alone does not increment approved count.
- Status and counts are authoritative server queries, paginated beyond 50 entries. Search by permitted masked fields/business refs; no full PAN/Aadhaar disclosure in list or URL. Cursor pagination, stable order, filters preserved on return. Query keys and results scoped; invalid branch selection shows no unauthorized data.
- Row actions: Draft → Continue; Awaiting KYC → View status (Maker) / Review (Checker if authorized); Returned → Correct application; KYC verified awaiting membership → Continue or review admission according to stage; Active → View profile. Blocked actions include reason and route to resolution. Never navigate to an unrelated candidate.

### M-S02 — Start or resume onboarding

**Entry:** Maker clicks Add Member. This is a dedicated page (or focused full-width workspace), not an empty drawer.

```text
Members & KYC / Add Member
Start membership onboarding
┌────────────────────────────────┐  ┌────────────────────────────────┐
│ Register a new person          │  │ Continue existing registration │
│ Capture identity and documents │  │ Find a customer without an     │
│ in a guided application.       │  │ existing eligible membership.  │
│ [Start new application]        │  │ [Find customer or application]  │
└────────────────────────────────┘  └────────────────────────────────┘
Existing open cases [search]  • Returned cases [view]
```

Start creates or resumes one server-backed draft with generated application reference; if no minimum identity exists yet, store case draft without creating a blank canonical customer. Reuse canonical customer creation when required fields first saved. Existing search shows status and case owner. Active member opens Member 360 rather than another admission. Already open draft opens exact case; do not create duplicate. Rejected/cancelled cases follow reviewed reopening rules. Double-click or retry returns same result. Empty list is not a blocker for creating a new person.

### M-S03 — Step 1: Personal details

```text
Application APP-000042       Draft                       [Save & exit]
┌──────────────────┬──────────────────────────────────┬───────────────────┐
│ 1 Personal   ●   │ Personal details                 │ Application summary│
│ 2 Contact    ○   │ Full name * [________________]   │ Applicant: —      │
│ 3 Documents  ○   │ DOB *       [dd/mm/yyyy]         │ Branch: Head Office│
│ 4 Duplicates ○   │ Applicant type [Individual ▾]   │ Stage: Draft       │
│ 5 Membership ○   │ Occupation [Select if required]  │ Missing: name, DOB│
│ 6 Review     ○   │ Gender [Optional if approved]   │                   │
└──────────────────┴──────────────────────────────────┴───────────────────┘
[Cancel / Back to list]                  [Save draft] [Save & continue →]
```

Minimum current fields name, DOB, applicant type; mobile may be collected in this step or contact step but canonical create happens once when required identity/contact ready. Do not invent mandatory gender, occupation or extra data. Only approved types selectable; ineligible applicant type blocked with business explanation. Valid calendar date; future DOB invalid, age/eligibility via approved policy. Use server draft validation; partial save allowed, final submission not. Detect unsaved changes on leaving. Header shows last successfully saved time, not “Saved” before server success.

### M-S04 — Step 2: Contact and address

Fields: mobile, email (if required or optional per policy), address lines, city, state, postal code, correspondence same-as-residential toggle. Show address proof required status from reviewed policy. India mobile format according to approved policy and canonical normalization; current backend supports 10–15 digits, changing format requires compatibility review. Do not claim phone is verified unless an actual verification process was performed. No live OTP in sandbox. For Indian postal addresses validate six-digit postal code; other addresses only where policy allows. Save to same draft and canonical customer linkage; do not create second customer. If canonical fields are reused by other editions, map carefully; do not silently overwrite approved identities from an editable draft.

### M-S05 — Step 3: Identity and KYC documents

```text
Identity & documents                             2 of 3 required items ready
Upload documents that support this person's submitted details.
┌─────────────────────────────────────────────────────────────────────┐
│ Identity / tax reference (as required by policy)         Required  │
│ Document type [PAN ▾]   Document number [masked on re-open]        │
│ PAN does not normally expire. No expiry field.                     │
│ [Choose PDF, PNG or JPEG]    File status: Awaiting upload           │
│ File preview / download / Replace while draft                      │
└─────────────────────────────────────────────────────────────────────┘
┌─────────────────────────────────────────────────────────────────────┐
│ Address proof                                            Required  │
│ [Approved type ▾] [Reference if applicable] [Choose file]          │
│ Status: Scanning / Uploaded / Needs correction                     │
└─────────────────────────────────────────────────────────────────────┘
[Add allowed supporting document]            [Back] [Save & continue]
```

The slots above are illustrative; server returns required document categories/types from approved policy. PAN alone is not presumed sufficient for KYC or address proof. Each slot owns typed metadata, evidence ID/revision, actual file and status. For uploaded document, show filename (escaped, safe), category, upload time, size, scan status and Replace before submit. Actual file selection starts upload only if case and slot identified; show progress/retry and persist server response. On refresh or reopening same case list actual stored files, not component memory. Do not count local upload twice after refresh. No arbitrary `draft-evidence` subject; subject/case/revision from authorized server mapping. No document number or expiry invented by Checker. No manual hash field. Unsupported file, wrong MIME, size limit, scanning failure, unavailable storage or missing doc returns actionable message. No verified badge on upload. After submission replacements require a new revision and invalidate affected review.

### M-S06 — Step 4: Duplicate screening

Automatically run canonical duplicate screen when required identity facts available and again before submit/activation if material facts changed. Maker can rerun, not self-clear blocking matches. Display `Not screened`, `No blocking match`, `Potential duplicate — independent review required`, `Resolved`, or `Stale` per exact revision. Candidate list with masked match reasons (name/DOB/contact/identity), match strength if canonical service supports it, branch scope rules. A match is not proof of duplicate. Provide authorized link to existing profile; no uncontrolled merge. If blocking match, allow submit for duplicate review if business design supports it; disable KYC final/admission until resolved. Checker selects match disposition + reason using canonical `resolveMemberDuplicate`; exact snapshot and candidate pair bound. A rejected duplicate closes/returns case appropriately; no second membership. Re-screen after relevant change and expire prior clearance. Persist screening result even across login/reload. Do not mark stage complete from presence of any search result.

### M-S07 — Step 5: Membership and nominee

```text
Membership details                  Applicant: Training Person A
Membership type: [applicable approved type]
Member number: System-generated at application / admission
Date of birth: [read-only from personal details]
Introducer: [Search eligible member] (only when required)
Membership terms: [View applicable version] [Acknowledge if required]
Nomination: [Add nominee] [Not provided, reason if policy allows]
Initial shares: [View approved requirements] — no payment in this step
```

Do not assume nominee mandatory for every case. If supplied, collect approved name, relation, DOB/guardian details, allocation, contact and proof if required. Use existing versioned nominee service; if a canonical member is required for nominee creation, keep proposal in case and materialize only after admission in a reviewed stage. No orphan nominee, no made-up verification. Enforce allocation totals and minor/guardian conditions under approved policy. Show required share terms and cost only from current approved terms; do not post share subscription/payment or allotment here. Capture membership acknowledgement/introducer evidence per applicable reviewed rules. Reuse DOB; a correction returns to Step 1 and invalidates dependent review. No member number text input in routine path; server allocates from approved numbering configuration with transaction/unique constraint.

### M-S08 — Step 6: Review and submit

Read-only summary of all submitted fields, document list (masked), duplicate result, membership terms, nominee proposal, required evidence and applicable compliance checks. Each group has Edit link back to its own step. Show exact current policy version and human-readable check explanation; missing/unresolved checks are not pass. Distinguish “Ready to submit for independent review” from “Eligible to admit”. Some human/duplicate reviews are pending by design; allow submission into correct review stage if all Maker-owned mandatory inputs ready. Do not require human review to be finished before sending that review task. Never allow missing mandatory inputs to be represented as valid. On click Submit for Review, atomically freeze exact revision, create linked task(s), record maker and evidence, and show confirmation. No member approval or financial event. If stale, show changes and re-evaluate; if validation fails focus first error and preserve draft. Retries return same submitted revision and task.

### M-S09 — Application status / resume

```text
Training Person A       APP-000042       Awaiting KYC review
Registered customer: CIF-...           Branch: Head Office
[View submitted details]   [View documents]   [Activity]
✓ Personal/contact complete    ✓ Documents submitted
✓ Duplicate screen complete    ○ Independent KYC review
○ Membership review            ○ Membership approved
Next: Compliance Checker reviews submitted documents.
Owner: Operations Maker     Submitted: [actual date/time]
```

The progress rail is per case and current revision from server. Distinguish submitted documents from verified documents, and submitted membership from approved. Returned case shows reason, returned fields/documents, reviewer and time; Maker edits only new draft revision. When KYC verified, automatically prepare linked membership stage if Maker already supplied and acknowledged exact membership payload. If any required business field remains, show **Continue Membership** that opens this case's Step 5 with existing data, not a generic drawer. Do not pretend approval is complete. Membership task should appear automatically when prerequisites and canonical authorization permit. If policy requires a separate Maker submission, expose it as a clear business action on this same case, not manual compliance finalization. Progress updates on refresh/revalidate and task event, never from browser-only flags. Checker cannot start a Maker application via this screen.

### M-S10 — Checker review queue and KYC review

```text
Review applications                      [KYC] [Duplicates] [Membership]
[Search applicant / application] [Branch] [Age / status]
APP-000042 | Training Person A | KYC review | Operations Maker | [Review]

Review APP-000042 · Training Person A                         Revision 2
┌─────────────────────────────────────┬─────────────────────────────────┐
│ Document: identity proof [1 of 2]    │ Submitted details (read-only)   │
│ [View PDF / image] [Download]        │ Name: ...  DOB: ...              │
│ Actual selected evidence + metadata  │ Document: PAN • masked ref      │
│ Scan state: [server value]           │ [ ] Name/DOB match evidence     │
│ Uploaded by ... at ...               │ [ ] Document type/reference match│
│                                      │ [ ] Validity checked             │
│                                      │ [ ] Address proof reviewed*      │
└─────────────────────────────────────┴─────────────────────────────────┘
Duplicate screening: [actual result]    Review remarks [____________]
[Return for correction] [Reject] [Verify KYC] (enabled only when eligible)
```

`*` checklist generated from reviewed policy and specific document slots. Do not require arbitrary boxes for unsupported facts. Opening file is not itself verification; record actual independent attestation for exact evidence revision and relevant fields. Document number is read-only masked by default, with controlled audited reveal only if legitimate role and necessity; do not add an editable second PAN/Aadhaar field. Hide expiry for PAN and show submitted expiry for applicable document types. If document inaccessible, mismatches, quarantined, expired, missing, or blocking duplicate unresolved, Verify disabled with clear reason; backend also denies. Return/reject remain available according to authority even if evidence missing; require structured reason/remarks and affected field/document. Checker sees actual Maker, not self-review or same-actor via multiple roles. Review queue lists only independent eligible tasks, plus read-only history if authorized. No duplicate task rows for same stage/revision. Successful verify message: “KYC review completed for APP-…; membership review is next” or actual next blocker. Do not state electronic PAN/Aadhaar validation; label manual evidence review.

### M-S11 — Independent membership review and admission

Show exact same case, verified KYC revision and duplicate disposition, current membership terms, eligibility and approved evidence, nominee status, applicable share requirements, and current policy decision. Include actual review history and source facts; if requirements stale, return to correct stage. No user-selected policy ID, command or evidence hash. Membership approval is distinct from KYC review (even if same eligible Checker completes both in sequence, where policy allows). `Approve membership` invokes the authorized canonical admission operation with exact workflow/revision. If distinct execution stage required, show `Ready for admission` until actual canonical completion. Do not mark active on approval-task completion alone. Confirm independent reviewer against Maker and all required actors. On success, show actual member reference, joined date and permissible next action; link member profile and initial share request if needed. No share posting or deposit opening implicitly on admission. If policy blocks new business, show reason; do not seed a new policy to force success.

### M-S12 — Member 360 workspace

```text
← Members    Training Person A     MEM-000123     [Membership active]
             [KYC verified / review required] [Branch] [Actions ▾]
Overview | Personal & contact | KYC & documents | Nominees | Shares
Deposits | Loans | Collections | Statements | Activity
┌─────────────────┬─────────────────┬────────────────┐
│ Shares held     │ Deposit balance │ Loan outstanding│
│ actual total    │ actual total    │ actual total    │
└─────────────────┴─────────────────┴────────────────┘
Action centre: [Request shares] [Open FD] [Open RD] [Apply for loan]
If ineligible: show specific prerequisite, e.g. share requirement incomplete.
Recent activity: canonical event, date, amount, status and link.
```

Every tab is scoped to this member ID and correct canonical customer ID. Profile header shows verified/returned/legacy review-required separately from membership and service eligibility. Phone/identity masked according to authority. Use existing ledger/account views and actual as-of date; empty balance displays no accounts, unknown data displays unavailable, not fictitious zero. Contextual actions deep-link exact member and branch into existing share/deposit/loan/receipt screens; destination verifies eligibility again. No automatic entitlement just because membership active. Show permitted services and why unavailable (shareholding, policy, KYC, branch, product, authority). Viewer sees read-only financial summary/allowed statements, no mutations. Member portal is separate and may access own authorized data only.

### M-S13 — Existing member maintenance / KYC renewal

Maker opens member profile → Request change / KYC renewal. Current verified snapshot remains visible, proposed values and documents in new revision; compare before/after for independent reviewer. Changes to identity or evidence mark relevant eligibility review required under approved policy; do not silently overwrite approved record or reset member number. For contact-only changes, determine review from policy; do not assume all fields require identical approvals. Expiring applicable docs show due/expired status and task. Historical verified KYC without sufficient evidence displays “Earlier verification recorded; supporting evidence needs review”, with a remediation case, not a fake verified record or deletion. Existing obligation servicing remains according to approved policy; new regulated activities fail closed when mandatory eligibility unresolved. Return/reject retain prior approved facts and review history; apply authorized new facts only after canonical commit.

### M-S14 — Nominee changes, member exit and claims

From Member 360 open existing nominee or exit flow with member context already selected. Show actual obligations, holdings, liens, deposit/loan balances, claimant proof and eligibility; separate proposed change from approval and financial settlement. Nominee revision, guardian proof and independent verification through existing service. Exit requires reviewed statutory/operational checks and outstanding obligations disposition, no premature closure or deletion. Claim workflow only where implemented and approved; do not represent unimplemented services as available. Show request state, next permitted action, settlement references and final audit. Preserve exited profiles searchable for authorized history.

### 4.15 Screen interaction and error states (all screens)

| State | Required UI behavior |
|---|---|
| Loading | Skeleton or progress, no blank screen and no duplicate submit |
| No cases | Add Member or role-appropriate empty queue message |
| No document | “Upload supporting document in this application before KYC can be reviewed.” Link to exact slot for Maker; Checker may return |
| Upload pending | Disable dependent submission, show progress and retry/abort |
| Stale revision | “This application changed in another session. Refresh to review the latest version.” Preserve draft where safe, no forced overwrite |
| Permission blocked | “You can view this case. An independent Checker must review it.” Correct action role, not loan-related message |
| Mismatch | “The submitted identity reference does not match the reviewed document. Return for correction.” No raw full number |
| Duplicate | Explain match requires review; link exact match task |
| Success | Action-specific message with reference and next stage, never generic Saved |
| Network failure | Retry safe action / check status by idempotency key, never assume posted |
| Unknown record / cross-scope | Generic unavailable/not found; no information leak |

## 5. Field and evidence specifications

### 5.1 Form field contract

`Required to submit` means for the applicable stage under the published policy; partial drafts may be saved. The initial baseline fields below reflect the current application; proposed additions must be implemented only with a reviewed data purpose and requirements. No mandatory values prefilled with fictitious data. Never require staff to enter a reference that the system already knows.

| Field / group | Maker input and validation | Checker view | Persistence / backend |
|---|---|---|---|
| Application ref | Generated, read-only | Read-only | Unique scoped case reference; stable on retry |
| Company, branch | Authorized context; no free-text IDs | Read-only | Server session and scope; reviewed transfer only |
| Full name | 2–120 chars as baseline; Unicode/local scripts; trim, preserve legal spelling | Read-only, compare to evidence | Canonical customer + immutable submitted value |
| Applicant type | Reviewed eligible values; baseline individual | Read-only | Typed policy enum; deny unsupported type |
| Date of birth | Valid ISO date, not future; actual age eligibility from policy | Read-only, compare to evidence | Canonical normalized date; one source, not duplicate entry |
| Mobile | Required per baseline, normalize according to reviewed market rules | Masked, authorized reveal if needed | Canonical phone; verification method/status distinct |
| Email | Optional unless policy requires; valid format, no live send in sandbox | Masked if necessary | Canonical optional field |
| Address, city, state, postal code | Required when specified by policy; valid lengths and postal format | Submitted address and proof comparison | Case snapshot and authorized canonical update |
| Correspondence address | Optional unless different and required | Read-only | Typed address or reviewed mapping |
| Gender/occupation | Only collect if approved data purpose; optional otherwise | Read-only | No invented defaults or unnecessary sensitive data |
| Document type | Select from approved per-policy allowlist | Read-only | Stable document type, purpose, policy version |
| Document number | Type-specific format validation, masked after save | Read-only masked; audited reveal if justified | Encrypted or appropriately protected canonical value/reference; normalized server compare |
| Expiry date | Conditional per type; hide if not applicable; calendar validation and reviewed boundary | Read-only or not applicable | ISO date; compare with actual business/evaluation date |
| Supporting file | PDF/PNG/JPEG from existing evidence mechanism, permitted size/type | Actual authorized file viewer/download | Encrypted immutable evidence with digest, slot, revision, scan result |
| Member no. | Generated by system; no normal manual entry | Read-only | Unique within existing canonical scope; immutable once issued |
| Introducer | Pick eligible member only when required | Review link and evidence | Valid scoped canonical ID, not arbitrary string |
| Membership terms | Read current terms; record required acknowledgment | Read exact accepted version | Immutable terms version and evidence/time |
| Nominee | Name, relation, DOB, allocation, guardian and proof as applicable | Read-only proposal / separate review | Case proposal then canonical nominee revision |
| Share requirement | Calculated from approved terms, not editable rate/face value | Read actual requirements | Canonical share terms; no posting here |
| Remarks | Optional Maker notes; structured return/reject and review rationale per policy | Reviewer inputs own remarks only | Audit event, no unnecessary identity numbers in notes |

### 5.2 Document-specific behavior

Do not equate format checks with identity verification. The approved KYC policy must define required purposes (identity, tax reference, address, photo or other supporting evidence), permitted alternatives, evidence quality, review validity, exceptions and applicability. The existing KYC type code is not a legal certificate; verify with WP29 review. Proposed rules below address the demonstrated format/UI defects, not an exhaustive statutory KYC list.

| Type | Input and presentation | Backend behavior |
|---|---|---|
| PAN | Uppercase normalized 10-character reference matching existing format `^[A-Z]{5}[0-9]{4}[A-Z]$`; no expiry field | Validate format and equality to the exact submitted reference, not arbitrary Checker input. Reject irrelevant expiry with a clear validation message or explicitly normalize it away under a documented policy. Preserve old value in historical evidence only. Format is not authenticity. |
| Aadhaar / masked Aadhaar reference | Use only approved legally permitted method and minimum data; current Maker UI asks last four digits | Last four may aid matching, not establish identity. No blanket full Aadhaar capture, unmasked display or stored raw number. Require reviewed lawful evidence/method; distinguish masked identity reference from verified identity. No actual UIDAI verification claim. |
| Passport | Type-specific identifier and expiry where required | Existing helper has candidate regex and required expiry. Review supported document formats; validate real date and expiry boundary using explicit evaluation date. Do not infer DOB from expiry. |
| Driving licence / voter ID / other | Only approved types; show expiry only if required by that type | Do not accept arbitrary type through generic regex fallback. Reviewed typed format/policy, evidence slots and manual verification; unsupported type returns actionable error. |
| Address proof | Approved category/type, reference and date if applicable | Validate required freshness/identity/address match using reviewed policy; PAN attachment does not automatically satisfy address proof. |
| Other supporting evidence | Explicit purpose and approved type | Bind to that requirement; no generic arbitrary attachment satisfying every check. |

For the exact screenshot scenario, if a Maker enters a PAN but no file: the case stays Draft/Documents missing (or Returned if already submitted under old flow). Checker sees `Missing supporting document` and cannot verify; no raw error alone. If the Maker supplies evidence and the Checker independently inspects it, the Checker reviews that stored PAN and no expiry field is present. If evidence is wrong, return for correction instead of changing the number. The same person then continues into membership review; no new registration. Never ask the user to upload real identity documents to synthetic sandbox.

### 5.3 Evidence state and revision binding

Every required evidence slot identifies `{caseId, revisionId, documentId, requirementKey, category, purpose, type, evidenceId, evidenceRevision, contentDigest, uploader, uploadedAt, scanResult, state}`. Actual database field names to be designed. File transport may reuse current EvidenceUploader and encrypted store; response must reflect actual server status, not a hardcoded `CLEAN` or green badge. A file with valid MIME or hash is not automatically clean or authentic. Scan pending/quarantined/unavailable cannot become verified. If no scanner/provider approved in sandbox, expose actual simulation/validation mode honestly; no claim of production malware clearance. Use approved safe synthetic test files.

Evidence may be superseded while draft; old bytes and audit retained per approved retention and legal-hold policy. After submit, document metadata, file mapping and normalized identity are immutable. Any replacement or relevant field correction creates a new revision. Reuse unchanged files only via explicit copied links and integrity/provenance verification; require fresh attestation if the reviewed payload or policy requires it. One candidate's uploaded file, count, preview, duplicate result or review must never be accepted for another candidate. Use scoped server lookups and relationship constraints, not filename, matching last four, or file count.

Independent review stores document-specific attestation (matched fields, validation status, actual evidence reference and reason). It may mark a document rejected or return the case; KYC overall becomes verified only after all applicable mandatory slots and checks meet policy. Do not infer external verification from manual review. Approved alternate/manual exceptions require documented applicability and independent evidence; no generic override.

---

## 6. Per-person state machine and permissions

### 6.1 Persisted state dimensions (do not collapse)

| Dimension | Proposed states | Source of truth |
|---|---|---|
| Onboarding case | DRAFT, SUBMITTED, DUPLICATE_REVIEW_REQUIRED, KYC_REVIEW_REQUIRED, RETURNED, KYC_COMPLETE, MEMBERSHIP_REVIEW_REQUIRED, READY_FOR_ADMISSION, ADMITTED, REJECTED, CANCELLED | Case/current revision + committed stage events |
| Evidence slot | MISSING, UPLOADING (transient), SCAN_PENDING, AVAILABLE, QUARANTINED, UNAVAILABLE, RETURNED, REVIEWED, REJECTED, SUPERSEDED | Persisted artifact + exact document review; browser uploading only transient |
| Duplicate check | NOT_RUN, NO_BLOCKING_MATCH, BLOCKING_MATCH, CLEARED, REJECTED_DUPLICATE, STALE | Persisted screening snapshot + scoped resolutions |
| KYC status | NOT_SUBMITTED, PENDING_REVIEW, VERIFIED, RETURNED, REJECTED, REVIEW_REQUIRED, EXPIRED (only applicable) | Current evidence-backed review and validity predicate; legacy status retained separately |
| Membership status | NOT_APPLIED, VERIFICATION_PENDING, APPROVED, REJECTED/CANCELLED if supported, EXIT_PENDING, EXITED | Canonical member profile and domain state; map to existing enums |
| Service eligibility | ELIGIBLE, BLOCKED, NEEDS_REVIEW, NOT_OFFERED, PERMISSION_REQUIRED | Per-service canonical current checks, not stored generic badge |

Progress is a projection, not independently mutable checkboxes. For every case return each step's status (`not_started`, `in_progress`, `complete`, `awaiting_review`, `blocked`, `returned`, `stale`) with reason and next permitted action. Do not use `candidateCustomers.length`, local `uploadedArtifacts.length`, global `dupResult` or hardcoded stage values. Compute completeness from current revision and policy. A completed evidence submission is distinct from verified evidence. A completed membership application is distinct from admitted member. Count scoped tasks, not arbitrary client data.

### 6.2 Stage transitions

```text
Maker: Start / resume case
       ↓
DRAFT (personal, contact, docs, duplicate screen, membership terms)
       ↓ Submit exact revision
SUBMITTED → DUPLICATE_REVIEW_REQUIRED (if blocking match)
       ↓ independent resolution of all blocking matches
KYC_REVIEW_REQUIRED
       ├─ Return → RETURNED → new DRAFT revision → resubmit
       ├─ Reject → REJECTED (no admission)
       └─ Verify exact documents → KYC_COMPLETE
              ↓ exact membership payload + reviewed prerequisites
          MEMBERSHIP_REVIEW_REQUIRED
              ├─ Return/reject → appropriate stage or terminal status
              └─ Authorize independent admission → READY_FOR_ADMISSION
                     ↓ canonical admission commit (same action if allowed)
                  ADMITTED
                     ↓ contextual share request / eligible services
```

| Transition | Actor | Mandatory server conditions | Atomic / durable result |
|---|---|---|---|
| Start/resume | Maker | Scope, grant, synthetic mode, no active duplicate admission case | One draft case; idempotent ref |
| Save step | Maker | Current draft version and owner/grant; validate step inputs | Revision increment/optimistic token, canonical customer linkage once ready; no approval |
| Attach/replace | Maker | Same case, slot, draft, scoped customer; valid file | Immutable file + link, scan status, old review stale if affected |
| Screen duplicates | Allowed Maker/Checker | Exact identity snapshot and scoped query | Persist run/result, match refs; no self-clear |
| Submit | Maker | Latest draft, Maker-owned completeness, document availability, policy known, no terminal duplicate rejection | Immutable submitted revision, one stage task, actor and time |
| Resolve match | Independent Checker | Exact snapshot + pair; actual reason/evidence | Resolution and next task if cleared, or returned/rejected |
| Return | Independent Checker | Exact stage/revision, authorized actor, structured reason | Current review returned, authorization invalidated, correction task |
| Reject | Independent Checker | Same as above; policy permits | Terminal disposition or appropriate canonical rejection; no financial posting |
| Verify KYC | Independent Checker | Current submitted revision, actual required evidence verified, duplicate clearance, reviewed applicable type/freshness/eligibility, independent actor | Immutable attestation and canonical KYC projection; next membership task if ready |
| Prepare membership | Server orchestration / Maker business confirmation if required | Current KYC, submitted membership terms/acknowledgment, valid policy, exact subject, no duplicate member | Canonical pending profile and explicit linked `admitMember` workflow; no approval yet |
| Admit | Authorized independent Checker/executor | Exact immutable request, current evidence and eligibility, approved policy, canonical permission, decision not stale/consumed | One canonical member admission, joined date, event and linked workflow result |
| Cancel draft | Authorized Maker | Draft/no unhandled financial effect; approved rules | Cancelled history, no deletion of approved records |
| Reopen / renewal | Authorized Maker | Existing customer/member, new case type, reviewed grounds | New linked case and version; preserve old approvals |

### 6.3 Next action by selected person

| Case situation | Maker sees | Checker sees |
|---|---|---|
| New person | Add Member | No creation permission, empty review queue |
| Personal/contact incomplete | Continue personal/contact step | Draft not in independent queue |
| No supporting file | Upload supporting document for this case | If submitted under legacy path: return for missing evidence, Verify disabled |
| Two applicants A and B | Open exact A or B; progress never shared | Task and document viewer tied to exact case |
| Blocking duplicate | See match status, submit for independent review or correct | Resolve exact match with reason |
| Submitted | View status and immutable inputs | Review required stage |
| Returned | Correct specified fields/files on successor revision | Old review read-only; wait for resubmit |
| KYC verified | Continue same membership case only if Maker action needed | Membership review task when ready |
| Membership pending | View status | Authorize exact admission if eligible |
| Active but shares insufficient | Request required shares if permitted | Review share request if assigned/authorized |
| Active, current eligibility met | View profile, contextual service actions | Review permitted independent service requests |
| Legacy verified without evidence | Start KYC evidence review; see lawful existing-service options | Review actual remediation case, not blanket pass |
| Exited / rejected | History and permitted next request | Read history; no new admission shortcut |

### 6.4 Business process and financial integrity

Membership approval does not post funds. KYC verification does not approve membership. Membership and share readiness are separate states. If initial share allotment is required by applicable reviewed policy, enforce the correct order using canonical subscription, funding, allotment and certificate operations. Do not create a financial event simply to make a green onboarding tracker. New FD/RD/loan actions must recheck membership, current KYC readiness, company eligibility, exact share/product requirements and branch authority. For already-existing obligations use the approved command-specific servicing path; don't use KYC remediation to unlawfully prevent repayment or claim processing, or treat it as a blanket exemption for new business. WP29 legal interpretation remains independently reviewed.

---

## 7. Backend, data and API contracts

### 7.1 Architectural approach

Reuse canonical `Customer`, `NidhiMemberProfile`, `NidhiEncryptedEvidence`, existing nominee and approval/workflow models, WP28 decision orchestration and audit logs. Add a minimal onboarding aggregate and immutable review revisions where existing model cannot express requirements. Do not store a second authoritative KYC/member status in a shadow system. Use one canonical projection and reconcile with case stage. Proposed names below are a logical schema, not a statement of existing Prisma tables. Developer must inspect schema and reuse equivalent entities where present. Use additive migrations on cloned MySQL, not destructive reset.

```text
Next.js member workspace → scoped case API → onboarding domain orchestrator
                                                    ├─ customer service
                                                    ├─ evidence store + scan/validation
                                                    ├─ duplicate service
                                                    ├─ independent KYC review
                                                    ├─ WP28/WP29 policy + task resolver
                                                    └─ canonical membership/nominee/share service
                                                → committed case projection and audit
```

### 7.2 Proposed data model / invariants

| Entity | Key fields | Constraints and purpose |
|---|---|---|
| `MemberOnboardingCase` | id, tenantId, appType, company/branchId, caseRef, type (ADMISSION/KYC_RENEWAL/CHANGE), customerId (nullable until created), memberId (nullable), currentRevisionId, status, makerId, assigneeId, timestamps, concurrencyVersion | Unique scoped caseRef; one active admission per canonical customer; scope stored/validated; original maker immutable |
| `OnboardingRevision` | id, caseId, revisionNo, normalized personal/contact snapshot, membership terms/intro/nominee proposal, policy version, status, payloadDigest, submittedBy/At | Unique case + revisionNo, submitted payload immutable; drafts editable via optimistic concurrency only |
| `OnboardingDocument` | id, case/revision, requirementKey, documentType, purpose, protected normalized reference, expiry, metadataDigest, status | Typed allowlist, required slot uniqueness per revision where appropriate; no plain full identity in logs |
| `OnboardingEvidenceLink` | id, case/revision/document IDs, existing encryptedEvidenceId and revision, contentDigest, linkedBy/At, status | Link must resolve same tenant/app/branch/authorized customer and intended slot; immutable submitted mapping; no arbitrary cross-case attach |
| `DuplicateScreenSnapshot` | id, case/revision, identityInputDigest, scope, evaluatedAt, result, match references, version | Persist actual match results; invalidated by relevant input changes; controlled search scope |
| `DuplicateResolution` | snapshotId, matchPair, disposition, reason/evidence, independent reviewer/time | No self-clear; unique active resolution for each current match; immutable history |
| `KycReviewRecord` | id, case/revision/customer, workflow task ID, policy version, reviewer, outcome, attested document/field refs, remarks, verifiedAt, validity/basis | Exact revision and evidence binding; independent reviewer; append-only, no overwrite; canonical customer projection tied to actual current review |
| `OnboardingStageTaskLink` | case/revision, stage, existing workflow/approval ID, canonical subject, assigned/eligible role, outcome, execution event | Unique current task for stage/revision; links exact `admitMember` request, no latest-by-subject lookup |
| `CaseEvent` | case/revision/stage, eventType, actorId, role/grant, previous/current status, time, safe reason, related refs, idempotency key | Append-only audit; no full PII/digest displayed by default; original actor not replaced by assignee |
| `MemberNumberSequence` or existing numbering configuration | scope, series, next sequence, prefix/version | Use existing canonical uniqueness; atomic allocation, no `count+1`; gaps acceptable/auditable; reserve once |

Use existing indexes and relations for all customer/member/evidence records. Add composite indexes for scoped list, case lookup, current revision, pending task, customer linkage and effective review. Enforce active-case/member uniqueness at DB/service transaction level compatible with MySQL (e.g. separate unique active-slot row or nullable unique marker maintained transactionally, not an unsupported partial-index assumption). No relation may trust a caller-supplied `tenantId` or `branchId`. Case association of existing customer must be checked in authoritative transaction. Preserve original CIF/member numbers. Avoid encrypting entire searchable payload in a way that breaks required duplicate matching; use reviewed keyed fingerprints/search mechanisms and strict authorized projections. Never commit real PII in Git or tests.

### 7.3 API design (extend existing command routes)

Prefer existing `/api/nidhi/customer/members` and `/api/nidhi/customer/workflows` conventions. Names below are proposed typed operations; not a separate public endpoint surface if command routing already supports them. Strict schema validation, no extra fields, no cache for sensitive records, CSRF/session and branch checks per existing architecture. Every mutation receives a server-issued idempotency token (or equivalent existing safe contract) and current revision token; UI does not ask user to type them.

| Operation | Request (logical) | Result | Authority and guards |
|---|---|---|---|
| `listOnboardingCases` | search, filters, cursor, pageSize | scoped rows, counts, next cursor, next actions | Scoped read; authorized branch/company only |
| `startOnboarding` | caseType, optional existingCustomerId, idempotencyKey | caseRef, caseId, revision, step projection | Maker; exact active-case reuse, no duplicate customer |
| `getOnboardingCase` | caseId | authorized case DTO, revision, steps, tasks, capabilities | Scoped read, mask fields by role |
| `saveOnboardingStep` | caseId, expectedVersion, step, typed fields | new version, completeness, next step, ref | Maker, draft only; no customer or member scope change |
| `attachOnboardingEvidence` | caseId, expectedVersion, documentId, actual file | actual evidence ref/status, revision, slot | Maker; existing evidence API extended, file/security guards |
| `replaceDraftEvidence` | caseId, expectedVersion, documentId, old ref, new upload | new link, old superseded | Maker; not approved revision; no deletion by default |
| `screenOnboardingDuplicates` | caseId, revision | persisted snapshot, masked matches, blockers | Allowed role; identity derived server-side |
| `submitOnboarding` | caseId, expectedVersion, acknowledgments, idempotencyKey | frozen revision, stage/task, next action | Maker; server validates complete submission; no money |
| `resolveOnboardingDuplicate` | caseId, revision, matchId, resolution, reason | persisted resolution and stage | Independent Checker, current snapshot |
| `reviewOnboardingKyc` | caseId, revisionId, stageTaskId, document attestations, outcome, remarks, idempotencyKey | actual review, canonical KYC state, next task | Checker; exact immutable evidence; no doc-number replacement |
| `continueMembership` | caseId, expectedVersion (if Maker action required) | canonical pending member ref/task or blocker | Maker; reuse exact customer/DOB, approved terms, current KYC |
| `authorizeMembership` | caseId, revisionId, stageTaskId, outcome, remarks, idempotencyKey | authorized/admitted/returned/blocked, event refs | Independent Checker/executor as canonical; exact decision binding |
| `returnOrRejectCaseStage` | caseId, revisionId, taskId, structured reasons | returned/rejected state, correction task | Authorized reviewer; no raw identity mutation |
| `getMemberWorkspace` | memberId, asOf | canonical profile, linked cases, authorized summaries, service eligibility | Scoped read; verify member/customer association |
| `startMemberChange` | memberId, type, idempotencyKey | linked new case | Maker, existing member, correct scope |
| `getEvidenceForReview` | caseId, revisionId, documentId, evidenceRevision | authorized actual bytes or safe viewer response | Check every download; audit, no direct storage keys |

Example response (illustrative values; use actual server results):

```json
{
  "caseRef": "APP-000042",
  "caseId": "opaque-case-id",
  "revision": {"id": "opaque-revision-id", "number": 2, "version": 7},
  "person": {"customerRef": "CIF-TRAIN-042", "name": "Training Person A", "panMasked": "******000X"},
  "membership": {"status": "NOT_APPLIED", "memberRef": null},
  "kyc": {"status": "PENDING_REVIEW", "method": "MANUAL_DOCUMENT_REVIEW"},
  "steps": [
    {"key": "personal", "status": "complete"},
    {"key": "documents", "status": "complete", "detail": "Required documents submitted"},
    {"key": "kyc_review", "status": "awaiting_review"},
    {"key": "membership", "status": "not_started"}
  ],
  "nextAction": {"key": "review_kyc", "label": "Review KYC", "allowed": false, "reason": "Independent Checker required"}
}
```

The returned DTO is role-specific, not a trusted client authority grant. `allowed` is recomputed at mutation. No internal ID/hashes required in input forms. Example IDs and masking are synthetic presentation values, not usable document numbers or real identity records.

### 7.4 Exact KYC review algorithm (mandatory)

```text
reviewKyc(authenticatedActor, caseId, revisionId, taskId, attestations, outcome):
  validate session, environment and explicit checker grant for actual scope
  begin transaction / canonical concurrency guard
  load case, current immutable submitted revision and stage task FOR UPDATE or equivalent
  assert case/revision/task/customer/branch/company/app/tenant linkage
  assert current eligible stage, expected version and independent reviewer
  if idempotency replay of identical reviewed action: return committed result
  if Return or Reject:
      validate permitted transition and reason; persist disposition and next task
      invalidate affected authorization; do not modify submitted identity
      commit and return actual status
  resolve approved document requirements and applicable rule version on reviewed dates
  load exact evidence links for each submitted required slot (not any customer KYC file)
  assert artifact ownership/scope, actual digest/integrity, allowed type, availability and scan state
  assert current document metadata and exact immutable submitted field matches
  assert current duplicate snapshot has no unresolved blocking matches
  validate required independent document attestations, applicable expiry and policy facts
  assert reviewer differs from maker / uploader / other prohibited actors
  append immutable KycReviewRecord with evidence set and exact revision digest
  update canonical current KYC projection only after valid review
  atomically advance case/task; prepare next membership stage durably when ready
  append audit event; commit; return actual persisted next action
```

Verification must reject any attempt to send different document number/type/expiry as a Checker mutation. Read metadata from stored submission; legacy `reviewMemberKyc` endpoint must route through the same exact checks, reject unbound requests or be retired for ordinary traffic. Do not allow legacy API/CLI/import to set `kycStatus='verified'` without this contract. Avoid old weak check `kycEvidence.length > 0` as the final condition. Validate approved policy and document applicability; if policy itself unresolved, show Needs review rather than Pass. If required file retrieval/scan changes between review and commit, transaction/version guard fails; no fake success. Record verification time and business date separately. Existing code expiry test uses business time; resolve reviewed boundary (including expiry date itself) and explicit date semantics; test it, do not guess.

### 7.5 Canonical membership submission and admission

- `submitMembership` currently takes customerId, manually provided number/DOB and optional evidence hash. Replace routine UI with server-owned case data and current reviewed KYC snapshot. Existing route may use payload digest fallback: do not label a digest of request fields as a signed document. Link actual approved evidence where required. Do not weaken canonical validation.
- Allocate pending profile and membership number only once when canonical creation stage is eligible. Enforce unique membership per customer and existing numbering scope. If canonical service permits application before KYC, keep it pending and not service-eligible; final admission still requires verified current KYC. Choose one consistent stage design and test it. This spec prefers preparing pending profile after successful KYC and exact Maker-approved membership submission, unless canonical architecture requires earlier creation.
- Preserve WP28 `admitMember` request and actual independent policy/authority review. `approveMembership` must use explicit linked workflowRequestId/stage/revision, not optional latest matching request by subject. Server resolves decision internally with exact binding and current policy, scope, validity, consumption state and payload. Verify applicable WP29 checks; legal uncertainties block intended new activity, not bypassed by synthetic role.
- `markWorkflowExecuted` only after real canonical domain commit and event/profile transition. If existing canonical operation and task transition cannot be in one transaction, use durable outbox/reconciliation and idempotent execution. Do not show ADMITTED until persisted profile is approved. Retry cannot create second member, second task or double posting.
- Use `requireCurrentEvidenceBackedKyc` (proposed shared predicate) in canonical admission and new-business service guards, not merely customer status string. It must resolve the current valid review, relevant evidence, scope, policy/applicability and changes requiring review. Legacy approved members with unsupported evidence become review-required for applicable new activity; retain historical membership and existing obligations. Authorize servicing according to reviewed exceptions and explicit policy.
- Initial share operations, nominee verification, deposit, loan and exit reuse their canonical services and approval contracts. No direct Prisma writes from UI/route to fake completion. Update Member 360 summaries from actual events, never from a UI stage toggle.

### 7.6 Concurrency, retries and refresh

Use version compare-and-set and DB transaction/locks on current case and customer/member uniqueness. A stale tab saving revision 2 cannot overwrite revision 3. Two independent checkers racing Verify/Return result in one committed stage transition and one stale response. A retry with same scoped idempotency key and same normalized payload returns original result; same key/different payload rejected. Prevent replay of old approved revision or evidence. Upload may be external to transaction; stage pending until stored and linked with verified integrity, clean up orphaned files via authorized retention job. Protect against time-of-check/time-of-use changes in membership and policy. Invalidate cached case/list/metrics after mutation and reload from server; if using optimistic UI, only display temporary pending, not verified/admitted. Reconnect or refresh reads committed state. Cross-session updates visible after refresh/poll/subscription if implemented; no need for staff to create new records to refresh.

### 7.7 Error mapping (server error codes retained for diagnostics only)

| Code / condition | User-facing copy | Correction |
|---|---|---|
| `NIDHI_KYC_EVIDENCE_REQUIRED` | Supporting documents are missing for this application. | Maker opens this case's document step; Checker returns if appropriate |
| `NIDHI_KYC_DOC_MISMATCH` | The submitted identity reference does not match the supporting evidence. | Return specific document for correction |
| `NIDHI_KYC_DOC_FORMAT_INVALID` | Enter a valid reference for the selected document type. | Field help, correct in Maker revision |
| `NIDHI_KYC_DOC_EXPIRED` | This document is no longer valid for the applicable review date. | Request updated evidence |
| `NIDHI_KYC_DOC_EXPIRY_REQUIRED` | Enter the expiry date for this document type. | Maker supplies applicable date |
| `NIDHI_SELF_APPROVAL_PROHIBITED` | An independent Checker must review this application. | Route to eligible independent reviewer |
| `NIDHI_MEMBER_APPROVAL_STATE` | This application is not ready for membership approval. | Show actual stage and missing prerequisite |
| `NIDHI_CUSTOMER_NOT_FOUND` / scope denial | This record is unavailable in your selected branch or access scope. | Return to authorized list; no record existence disclosure |
| Duplicate / stale / conflict (proposed codes) | A duplicate needs review / This application has changed. | Exact task / refresh latest revision |
| Policy unresolved | An applicable eligibility requirement needs review. | Authorized compliance task; no technical ID |

Map to all six locale strings. Backend responses may include safe correlation ref and structured field errors. Do not echo raw stack traces, full identity values, storage URLs or SQL. Logs restricted and redacted.

---

## 8. Security, audit and migration

### 8.1 Security requirements

- Enforce tenant, application, company, branch, subject, financial authority, grant validity and environment on every read/write/download, not UI alone. Explicit authorized company-wide scope only; never leak unrelated candidate details. Reject wrong customer/evidence IDs even if a record exists in same branch.
- Documents encrypted at rest using existing reviewed evidence mechanism, protected transport, authorized download/preview, content-type validation by bytes, size limits, safe filename, scanning/quarantine, integrity check, no unrestricted public object URLs. Avoid active content execution; use safe viewer and content disposition. Do not trust browser MIME, file extension, or client digest alone. Scan result must reflect actual configured provider or synthetic simulation status, not hardcoded clean.
- Limit collection and display to approved data purpose. Mask identity/contact in directory, task lists, logs and screenshots; no full Aadhaar unless explicitly lawful and reviewed. Restrict and audit any reveal or download. No full IDs in URL or analytics. Retention/erasure/legal hold policy approved by authorized privacy/legal owner; no arbitrary deletion of signed history.
- Never permit same actor to perform prohibited independent approvals via multiple roles, alternate API paths or uploading on another person's behalf. Bind original submitter and actual reviewer, separate assignee handover. Revoked/expired sessions and grants fail on every operation.
- Sandbox: only fictional training data, disabled real-money and real provider egress. Local and hosted interactive sandbox allow permitted synthetic mutations; hosted read-only must deny direct API changes. Never enable production just to expose Add Member. Provide approved synthetic documents as part of test fixtures, explicitly marked “TRAINING ONLY — NOT A GOVERNMENT DOCUMENT”; no realistic government document forgery or use of real identity numbers.

### 8.2 Audit trail

For each case show timeline: registration, draft revision, document upload and scan state, duplicate screening/resolution, submission, returned/rejected/verified review, membership task, approval/admission, nominee/share/service events where applicable. Store original requester, actual reviewers, current assignee, timestamps, scope, revision, action/outcome, safe reason, evidence/event refs. Do not infer missing historical actor. Advanced audit panel exposes authorized technical references/checksum and policy link read-only. Exports authorized, masked, scoped and safe against formula injection. Do not use evidence hash as proof of electronic signature.

### 8.3 Migration and legacy handling

1. Inspect schema, current remote branch, actual deployment and baseline tests. Inventory candidates, member profiles, old KYC statuses, evidence, nominee records, approval tasks and policy decisions. Scope to approved synthetic tenant for any repair. Backup and restore rehearsal; record before/after member/customer counts, journal and ledger fingerprints, document integrity and workflow counts.
2. Add new case/revision/evidence mapping tables or reuse equivalent existing data. Existing customer/member IDs, references, audit, approval history and financial ledger remain unchanged. Backfill cases only where trustworthy linkage exists. For existing unlinked candidate, create/resume a case from its actual known data, mark unknown stages as unknown/needs review; do not fabricate old submission snapshot. For existing pending membership link existing canonical record and task when verified, otherwise queue manual reconciliation. Prevent duplicate pending/member records.
3. Existing verified status without adequate evidence (including prior random-number verification) becomes `review_required` eligibility overlay with explicit reason and remediation case. Preserve original status/event and reviewer history; never silently rewrite old approval, delete customer or downgrade financial balances. If current evidence exists but exact revision cannot be proven, classify review required, not automatically compliant. Apply reviewed controls to new business while preserving lawful existing servicing.
4. Provide dry-run manifest and idempotent apply command with explicit tenant, sandbox environment, authorized change and backup reference. Never run broad update across all tenants. If ambiguity in legacy mapping, leave open for review rather than guess. Re-running migration produces no duplicates. No production data migration approved here.
5. Roll out behind existing safe feature flag only if needed. Old routes use same strengthened backend; rollback cannot restore weak KYC bypass or duplicate creation. Reconcile in-flight tasks, preserve new evidence and history; rollback app/config safely, no ledger reset. Update tutorials and seed coherent empty company / two-person test scenarios.

---

## 9. User stories and acceptance tests

All criteria below are new minimum corrective verification cases; they do not replace original 129/258, WP28 43/86 + 24 corrective tests or WP29 requirements. Use explicit ID mapping to current original register. Every result begins **Not run** until actual test assertion is recorded on a pinned commit. Screenshots are necessary for UX evidence but not sufficient for financial/security checks. Use actual browser UI with distinct authenticated sessions plus migrated MySQL/API assertions. Do not mark a story passed from static component presence.

| Story | Actor / desired outcome | Acceptance IDs |
|---|---|---|
| MEM-US-01 | Maker starts a new member from prominent action, even with zero candidates | MEM-AC-01–04 |
| MEM-US-02 | Maker enters personal/contact details once and resumes draft without loss | MEM-AC-05–08 |
| MEM-US-03 | Maker submits identity evidence in exact person's document step | MEM-AC-09–14 |
| MEM-US-04 | Maker/Checker resolve duplicate matches with recorded evidence | MEM-AC-15–18 |
| MEM-US-05 | Maker submits one connected immutable case and tracks status | MEM-AC-19–22 |
| MEM-US-06 | Checker reviews actual Maker-submitted documents and returns or verifies independently | MEM-AC-23–31 |
| MEM-US-07 | Maker/Checker continue exact verified case and complete admission once | MEM-AC-32–38 |
| MEM-US-08 | Staff view an accurate member 360 and eligible service actions | MEM-AC-39–43 |
| MEM-US-09 | Staff handle existing member KYC changes, legacy evidence and exit safely | MEM-AC-44–48 |
| MEM-US-10 | Owner receives polished accessible UX, truthful sandbox and reliable release evidence | MEM-AC-49–56 |

### 9.1 Detailed acceptance register (test cases)

| ID | Given / action | Required observable result |
|---|---|---|
| MEM-AC-01 | Empty synthetic company; Maker opens Members & KYC | One clear Add Member CTA; start case directly, no empty-candidate dead end |
| MEM-AC-02 | Checker opens same module | Review Applications CTA, no create permission; role guidance, direct create denied |
| MEM-AC-03 | Existing unlinked customer / active case | Continue exact case, same customer ref; double-click/retry one case only |
| MEM-AC-04 | Already admitted customer selected for admission | Navigate existing member; second canonical membership denied |
| MEM-AC-05 | Fill personal/contact; save, close browser, reopen | Persisted same draft and ref; no duplicate customer or field reentry |
| MEM-AC-06 | Invalid DOB/future DOB, invalid phone and required missing field | Clear inline validation; server rejects invalid submission; partial draft preserved |
| MEM-AC-07 | Ineligible applicant type under reviewed policy | Business explanation, no unsupported admission |
| MEM-AC-08 | Two sessions edit same draft | Stale version denied, no silent overwrite; refresh/resume works |
| MEM-AC-09 | Maker selects PAN | Format help; no expiry field; stored immutable identity reference after submission |
| MEM-AC-10 | Select applicable expiry document; missing/expired date | Correct conditional validation; server denies verification |
| MEM-AC-11 | Upload valid synthetic file to exact required slot | Actual persisted link, digest, status; file survives reload; no verified badge merely from upload |
| MEM-AC-12 | Wrong MIME/oversize/corrupt/quarantined file or storage failure | Clear error; no usable evidence or KYC completion |
| MEM-AC-13 | Create A and B; upload A, switch to B | B has zero corresponding files and cannot use A evidence; no stale local count; reload A correct |
| MEM-AC-14 | Attach different file type/purpose or wrong customer via direct API | Denied or unmet specific requirement; arbitrary file count cannot satisfy mandatory evidence |
| MEM-AC-15 | Run duplicates with no match | Persist result for same revision; reload remains correct |
| MEM-AC-16 | Potential blocking duplicate | Review task and no final eligibility; Maker cannot self-clear |
| MEM-AC-17 | Independent Checker resolves exact match with reason | Recorded disposition and actual next stage; duplicate rejected path not admitted |
| MEM-AC-18 | Change identity after screen; attempt old clearance | Prior snapshot stale; require re-screen, no bypass |
| MEM-AC-19 | Complete Maker-owned fields and submit | One frozen revision and one applicable review task; no membership approval/ledger event |
| MEM-AC-20 | Missing mandatory file, incomplete terms or invalid fields | Cannot submit as complete; clear specific next action; no false pass |
| MEM-AC-21 | Human review remains outstanding | Valid case can enter review stage; do not deadlock by requiring review before task exists |
| MEM-AC-22 | Reload Maker/Checker sessions | Actual same case status/task, counts reflect canonical records; no browser-only state |
| MEM-AC-23 | Screenshot reproduction: PAN/DOB/mobile but zero KYC files | Verify disabled, specific missing-doc guidance; direct verification API rejects; no verified status |
| MEM-AC-24 | Checker sees valid submitted file | Actual authorized preview/download opens correct bytes; identity/expiry read-only, no replacement input |
| MEM-AC-25 | Upload unrelated document or reference mismatch | Independent review returns/mismatch blocks; no blanket PASS from any file |
| MEM-AC-26 | Checker sends different PAN/type/expiry or forged attestations via direct API | Reject mutation of submitted identity and unbound review; canonical status unchanged |
| MEM-AC-27 | Maker or uploader attempts verify / revoked Checker / wrong branch | Denied at server; no evidence exposure, state mutation or false audit |
| MEM-AC-28 | Checker returns wrong evidence; Maker corrects | New revision and explicit reason; prior review stale; unaffected history retained |
| MEM-AC-29 | Two checkers race Verify/Return or replay action | One committed state transition, exact repeat idempotent, conflicting request denied |
| MEM-AC-30 | Valid required documents, independent review, current duplicate clearance | Actual KYC review persisted with exact evidence set and actor; canonical KYC updated; manual verification labelled honestly |
| MEM-AC-31 | No authorized electronic provider | No electronic PAN/Aadhaar authenticity claim or real provider call in sandbox |
| MEM-AC-32 | A verified, B pending; click Continue Membership on A | Exact A case/customer selected; DOB and terms reused; B not selected or altered |
| MEM-AC-33 | KYC review done and Maker membership payload complete | Linked next task prepared automatically without technical finalize or manual decision ID |
| MEM-AC-34 | Missing introducer/terms or required eligibility fact | Clear business action on same case; no fabricated approval |
| MEM-AC-35 | Independent admission authorization and canonical execution | One approved member profile, correct generated member number, joined date, explicit linked event |
| MEM-AC-36 | Expired policy, changed identity/evidence or stale task after KYC | Old decision denied; re-review as required; no member activation |
| MEM-AC-37 | Repeated or concurrent admission requests | One canonical member and one terminal event; no double count, no unauthorized financial posting |
| MEM-AC-38 | Verify membership metrics across stages | Customer/KYC alone does not increment approved members; pending profile and approved counts exact at actual stages |
| MEM-AC-39 | Open A Member 360 then B | Correct profile, own documents/nominees/accounts only; scoped data isolation |
| MEM-AC-40 | Active member with missing required shares | Actual share requirement displayed; FD/loan action blocked where applicable; direct API also denied |
| MEM-AC-41 | Authorized share subscription/funding/allotment completed | Actual shares and receipt/ledger reconcile; no posting on membership approval alone |
| MEM-AC-42 | Eligible member starts FD/RD/loan | Exact member/branch preselected in canonical screen; actual eligibility rechecked |
| MEM-AC-43 | View balances/statements; empty or unavailable source | Actual ledger totals and dates, distinct empty/unavailable, no synthetic invented balance |
| MEM-AC-44 | Historical verified customer with no adequate evidence | Review-required overlay, original audit/status history retained, applicable new-business guard blocks |
| MEM-AC-45 | Existing member updates KYC or contact | New reviewed revision per policy; same member number; no duplicate admission |
| MEM-AC-46 | Nominee proposal/update and guardian proof where applicable | Existing nominee workflow, versioned review and scope; no orphan or fake verification |
| MEM-AC-47 | Exit while obligations outstanding / approved closure route | Correct blocker or reviewed allowed settlement; no deleting member or premature release |
| MEM-AC-48 | Existing servicing under review-required KYC | Command-specific reviewed lawful servicing preserved; no blanket new-business bypass |
| MEM-AC-49 | 320–1920 px and six locales | One heading, readable layout, no clipped controls, accessible focus/keyboard/errors; no raw tech labels |
| MEM-AC-50 | Maker/Checker/Viewer and different themes | Correct role badges, actions and disabled reasons, no empty loan-related KYC panels |
| MEM-AC-51 | More than 50 candidates, search/pagination | Scoped stable results; exact case accessible without default-first selection |
| MEM-AC-52 | Direct API evidence download, cross-tenant/member scope, read-only | Denied without leakage; authorized exact artifact opens and audit records access |
| MEM-AC-53 | Local / hosted interactive synthetic / hosted read-only | Correct mutations allowed only in authorized interactive scope; all real-money/real KYC egress disabled |
| MEM-AC-54 | Migration dry run and authorized synthetic apply twice | No duplicate cases, original IDs, ledger and evidence integrity unchanged; ambiguous links flagged |
| MEM-AC-55 | Complete browser journey from new person through KYC, admission, shares, eligible FD | Separate accounts, no developer/DB intervention, no technical IDs, actual canonical events and ledger reconciled |
| MEM-AC-56 | Updated user manual, pinned CI, hosted verification and release review | Actual screen sequence and exact assertion evidence, unresolved legal/provider/production gates explicit |

### 9.2 Required browser acceptance journeys

**Journey A (happy path from empty list):** Maker Add Member → personal → contact → document upload → duplicate screening → membership/nominee terms → review → submit. Checker opens exact task → views submitted file → records per-document attestation → verifies → next membership stage → independent authorization/admission. Maker opens member profile → approved share steps as applicable → eligible FD creation and actual permitted synthetic funding. Verify no manual policy/technical reference, correct scope, one member and balanced financial journal only at actual posting.

**Journey B (reproduce user's blocker):** Create person with same approved synthetic identity format but no file; show precise missing evidence on Maker and Checker; direct API verify fails. Upload correct synthetic file in that case, no PAN expiry, review. Return incorrect file/identity, create revision, resubmit. Do not count KYC as membership approval.

**Journey C (per-person isolation):** Create Training A and B with distinct synthetic identities, different evidence and statuses. Open and switch between cases in Maker and Checker browsers, refresh and test stale tabs. A's uploaded evidence and duplicate clearance never appear in B. Continue A membership after KYC and prove B remains pending. Test cross-scope direct API and unauthorized download.

**Journey D (legacy/permissions):** Old verified-without-evidence fixture, already-approved member, rejected candidate, viewer, revoked checker, and other branch. Show truthful legacy warning and remediation, preserved history, no unauthorized new business. Test existing reviewed lawful servicing and denied read-only mutations.

**Journey E (UI review):** Actual rendered desktop Maker wizard, Checker split review, phone/tablet layout, all six locales, error/missing/empty/loading states, member directory and Member 360. Owner operates without developer explaining CIF/decision IDs. Record task success/failure, exact clicks and blockers; do not invent usability results.

### 9.3 Evidence template

For every acceptance row record ID, exact test name/assertion, scope/role, fixture reference, expected, observed, result, tested commit SHA, CI run/job, artifact path and reviewer. For mutations include canonical record IDs and actual counts before/after (safe synthetic data), evidence revision and audit actor; for financial effects include journal debit/credit totals and replay/reversal assertions. Keep test status `Not run`, `Pass`, `Fail`, `Partial`, `Pending external review`, or approved `Not applicable` with reason. Do not mark all criteria passed from broad CI result or a screenshot. Record exact unmet requirement if professional/policy prerequisite blocks demo; don't force green state.

---

## 10. Development plan and release gates

### 10.1 Work allocation

| Phase | Backend owner | UI/UX owner | Joint gate |
|---|---|---|---|
| M-A Baseline | Pin HEAD, inventory canonical customer/membership and workflow guards, schema and legacy cases | Capture existing empty drawer, two-candidate state, raw errors and current shell | Agree source/state mapping and reviewed policy requirements |
| M-B Foundation | Case/revision model, scoped APIs, idempotency, actual projections | Member workspace, case route, wizard shell, shared UI components | Empty list to resumable persisted case; exact A/B isolation |
| M-C Documents/duplicates | Evidence slot binding, scan/integrity, duplicate snapshots and decisions | Step 1–4 forms, file progress and duplicate resolution | Missing/wrong file and stale/mismatch tests |
| M-D Reviews/admission | Independent review, canonical eligibility, generated number, task orchestration | Review queue, split evidence viewer, Step 5–6, case status | Same-case KYC to real admission, no manual ID/finalization |
| M-E Member services | Nominee/change/exit adapters, legacy remediation, canonical guards | Member 360, next actions, renewal/exit and role copy | Shares/FD/loan links, safe existing obligations |
| M-F Release | Migrated DB/security/concurrency/financial regressions, backup/rollback | Six locales, responsive/accessibility, browser tests and current HTML guide | All 56 new criteria and affected prior criteria individually evidenced |

Both developers review each other's changes at stage boundaries. Reuse existing theme and routes, not a second app. No date estimate is assumed; dependencies and professional interpretations may block specific actions. Maintain one tracked defect list M01–M12 and story/test IDs. Do not implement only the progress rail and call the wizard finished.

### 10.2 CI and regression requirements

Inspect actual `package.json`, Prisma migrations and GitHub Actions in current branch. Run typecheck, lint, schema validate/generate, migration drift and fresh/cloned MySQL, existing financial calculations and Nidhi gates, canonical ledger, WP18 KYC, WP25/WP28 corrective, applicable WP29, new membership unit/integration and Chromium browser suites, production web and Docker build, all existing legacy regression. Add new assertions to hosted CI rather than local-only report. Test exact revision, no skipped required test hidden as pass. Required proof of browser flows uses real rendered buttons/forms, not direct API setup substituting for core journey. Fixture setup via approved synthetic seed permitted for prerequisites only. Never use real customer information or log secrets.

### 10.3 Deliverables and release gates

Deliver actual changed source and migrations, test suites and CI results, before/after screenshots (Maker directory, six steps, evidence review, membership review, member 360, mobile), updated acceptance register, defect closure and updated complete HTML tutorial. Proposed evidence filenames under existing release evidence folder: `MEMBERSHIP_ONBOARDING_COMPLETION.md`, `MEMBERSHIP_ONBOARDING_DEFECTS.md`, `MEMBERSHIP_ONBOARDING_BROWSER_E2E.md`, `MEMBERSHIP_ONBOARDING_ACCEPTANCE.csv`, `MEMBERSHIP_ONBOARDING_MIGRATION.md`. Update existing WP18/WP28/WP29 affected criteria and `FINAL_GO_NO_GO.md`; retain past records and exact tested SHA. No new work-package numbering required.

| Gate | Required | Status at specification creation |
|---|---|---|
| Engineering | 56 corrective cases + affected previous assertions, no critical permission/evidence defect | Not run |
| Restricted hosted preview | Explicit owner approval, exact running revision/image, isolated synthetic DB, TLS, named scoped access, read-only negative tests, truthful labels | Not verified |
| Interactive hosted sandbox | Actual permitted browser journeys, synthetic evidence, no real egress, verified migrations, backup/restore and safe rollback | Not verified |
| Production | Reviewed applicable legal/KYC policy, authorized provider if claimed, privacy/security/recovery and separate owner/professional approval | NO-GO under existing restrictions |

Do not deploy merely because a code prompt is complete. After explicit owner approval, deploy exact verified revision to existing hosted sandbox, verify migrations, runtime SHA, selected browser journeys, evidence access, no real execution and existing services unaffected. Preserve history. No unapproved database reset, VPS/DNS changes or production activation.

---

## 11. Agent execution instruction

Use this file as the implementation contract, not a high-level prompt to interpret loosely.

```text
Continue on origin/integration/nidhi-v4-customer-product from current HEAD.
Reviewed baseline: 5c1b3e7fc4fb4e88c3756ff5964809c55ccedc65.
Read this entire Membership UI/UX & Backend Implementation specification.
Implement all 14 screens, per-person state machine, exact evidence/revision
binding, independent review, canonical membership admission and 56 acceptance
cases. Reconcile with original WP18, WP28 and WP29 requirements.

Do not add another disconnected form or generic progress bar. Replace the
ordinary candidate/verification panels with a full-page guided Add Member
experience. Every screen must use the exact selected case/customer and current
revision. Fix Continue Membership so it preserves that person's identity.
Persist real progress, evidence, duplicate results, approval tasks and next
actions. Do not ask a Checker to re-enter PAN/DOB/expiry from a Maker's form.
Require applicable document evidence, show actual file review, prevent direct
API bypass, and preserve independent approvals and canonical services.

First implement source/state contracts, then screens and backend together.
Test a completely new person, two simultaneous applicants, missing evidence,
returned corrections, stale revisions, duplicate checks, unauthorized access,
legacy evidence, membership admission, applicable shares and eligible FD.
Use actual independent Maker/Checker browser sessions and migrated MySQL.
Do not seed fake PASS, invent signatures, or claim electronic KYC verification.
Do not enable production or use real customer identity records in sandbox.

Deliver actual source, migrations, all individual acceptance evidence, passing
full CI, screenshots, updated user guide and GO/NO-GO. Keep pending professional
approvals and unavailable evidence explicit. Deploy only after owner approval.
Do not finish with another plan, Markdown-only changes, or screenshots alone.
```

### Product owner's final UAT question

Can an ordinary branch Maker start with an empty member workspace, register a new person, upload the correct documents, understand any blocker, submit one case, and see the correct next action — while an independent Checker reviews that exact person's documents and authorizes admission — without knowing what CIF, SHA-256 or policy decision IDs mean? Can they repeat the process for a second person without either case affecting the other? If not, this specification has not been accepted.

**Design decisions and limitations:** Full-page wizard, new logical case aggregate, route layout, reference numbering, automatic next-stage orchestration and visual token targets are proposed product decisions. Adapt to existing schema and approved policy without weakening controls. Exact KYC mandatory document categories, legal exceptions and external provider applicability require professional review. Latest source was inspected at the pinned commit; local/hosted runtime, migration, actual financial workflows and rendered acceptance have not been independently executed. This is an implementation document, not a claim that the code is completed or legally certified.
