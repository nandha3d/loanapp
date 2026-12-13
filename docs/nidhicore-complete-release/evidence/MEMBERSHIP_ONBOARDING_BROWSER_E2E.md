# NidhiCore Membership Onboarding — Browser E2E & Visual Evidence Report

- **Suite Executed:** `npm.cmd run test:ci:nidhi-membership` (`tests/e2e-business/nidhiMembershipBrowser.test.mts` → `tests/e2e-business/nidhiWp28CorrectiveBrowser.test.ts` + `tests/e2e-business/nidhiMembershipJourney.ts`)
- **Database:** Fresh loopback MySQL 8.0 (`nidhi_sandbox_membership_e2e`) migrated sequentially from baseline `0c1a856961597d55fd136bc0b8cdef707f36ddd5` through `20261212130000_nidhi_membership_onboarding` (`No difference detected.`)
- **Result:** **PASS (`exit code 0`, `164.6s` total suite runtime, `0` console page errors, `0` HTTP 500 responses)**

## End-to-End Journeys Covered

1. **Journey A — Role Separation, Maker Wizard & Document Security (`MEM-AC-01..15`, `26`):**
   - Checker sees `Review Applications`, cannot see `Add Member`, and direct `POST start` returns `403`.
   - Maker starts application **A** (`Training Juniper`), saves Personal & Contact drafts, uploads magic-byte-verified PNG PAN (`TRNGP3841X`), verifies document persistence (`TRAINING ONLY - NOT A GOVERNMENT DOCUMENT.png`), and confirms case **B** (`Training Saffron`) isolation and `409` optimistic lock on stale edits.
   - Invalid PNG bytes rejected (`HTTP 400`); Checker `reviewKyc` without uploaded evidence denied (`409`); Viewer document fetch denied (`404`); cross-branch document fetch denied; injected Checker identity override (`documentNumber`) rejected (`400`); direct bypass of `/api/nidhi/customer/workflows?artifactId=...` denied (`404`).
2. **Journey B — Duplicate Screening, Invalidation & Checker Race (`MEM-AC-16..18`, `29`):**
   - Candidate matching existing active customer phone triggers blocking duplicate match (`Possible duplicate needs independent review`).
   - Editing applicant name marks screening `STALE` (`This application changed. Refresh to continue with the latest version.`), disabling continuation until Maker re-runs `Check for duplicates`.
   - Checker KYC verification blocked while duplicate unresolved; simultaneous Checker `resolveDuplicate` requests return `[200, 409]`.
3. **Journey C — Independent Checker Review, Return Loop, Admission & Profile Change (`MEM-AC-19..38`, `45`):**
   - Checker previews actual image bytes (`naturalWidth > 0`), attests required checkboxes, and verifies KYC (`KYC_COMPLETE` -> automatic canonical workflow task `MEMBERSHIP_REVIEW_REQUIRED`, `verification_pending` member profile with `0` financial ledger events).
   - Checker approves admission (`ADMITTED`, active `approved` member, single `NidhiMemberProfile`, `checkerId !== member.makerId`).
   - Checker returns case **B** requiring `affected` section + remarks -> Maker clicks **Correct application** -> Revision 2 opens cleanly while Revision 1 stays immutable in DB.
   - Profile Change (`kind: 'CHANGE'`) renders side-by-side `Previous` vs updated comparison for Checker review without altering active member record prematurely.
4. **Journey D — Member 360, Legacy Evidence Gate, Share → FD Funding & Balanced Ledger (`MEM-AC-40..44`, `48`, `55`):**
   - Admitted Member 360 enforces share prerequisite (Open FD disabled until shares allotted), flows cleanly to Share Subscription Request, compliance approval, dedicated synthetic bank statement confirmation, Share Subscription Posting, Share Allotment (`10` shares), contextual FD Application, FD Approval, FD Bank Funding (`status: 'active'`), and balanced GL (`SUM(jl.debit) == SUM(jl.credit)` with `+3` financial events).
   - Legacy customer verified without encrypted evidence (`CIF-LEGACY-01`) renders amber warning banner (`Earlier verification recorded. Supporting evidence needs review.`), disables `Share Subscription Request` / origination, and renders `No accounts` empty state cleanly.
   - Guided `view=exit` displays obligation summary for active member.
5. **Journey E — Pagination, Responsive Viewports (`320`–`1920`), 6 Locales & Migration CLI (`MEM-AC-49..51`, `54`):**
   - Seeded 52 bulk customers, verified cursor `Next page` navigation (`cursor=` param) and search filter (`Training Bulk Candidate 052`).
   - Verified zero horizontal overflow (`scrollWidth <= innerWidth`) across widths `320`, `390`, `768`, `1024`, `1440`, `1920`.
   - Verified HTTP `< 400` page renders across `ta`, `hi`, `te`, `kn`, `ml` locales.
   - Executed `scripts/migrate-nidhi-membership-onboarding.ts` dry-run (`trusted: 1, applied: 0`) followed by two consecutive `--apply` invocations (`applied: 1` then `applied: 0, existing >= 1`) confirming idempotency.

## Captured Browser Screenshots (`screenshots/membership-onboarding/`)

| Screen / Flow | Screenshot File |
|---|---|
| `M-S01` Members Directory & Metrics | [membership-00-directory.png](screenshots/membership-onboarding/membership-00-directory.png) |
| `M-S02` Add Member / Start vs Existing Candidate | [membership-01-start.png](screenshots/membership-onboarding/membership-01-start.png) |
| `M-S03` Step 1 Personal Details | [membership-02-personal.png](screenshots/membership-onboarding/membership-02-personal.png) |
| `M-S05` Step 3 Missing Required Document Gate | [membership-03-missing-document.png](screenshots/membership-onboarding/membership-03-missing-document.png) |
| `M-S05` Step 3 Persisted Uploaded Document | [membership-03-persisted-document.png](screenshots/membership-onboarding/membership-03-persisted-document.png) |
| `M-S06` Step 4 Duplicate Screening | [membership-04-screening.png](screenshots/membership-onboarding/membership-04-screening.png) |
| `M-S07` Step 5 Terms & Nominee Proof | [membership-05-terms.png](screenshots/membership-onboarding/membership-05-terms.png) |
| `M-S08` Step 6 Review & Submit | [membership-06-submit.png](screenshots/membership-onboarding/membership-06-submit.png) |
| `M-S09` Checker Duplicate Resolution Queue | [membership-09-duplicate-review.png](screenshots/membership-onboarding/membership-09-duplicate-review.png) |
| `M-S10` Checker Manual Evidence Preview & Attestation | [membership-10-checker-evidence.png](screenshots/membership-onboarding/membership-10-checker-evidence.png) |
| `M-S11` Checker Final Membership Admission | [membership-11-admission.png](screenshots/membership-onboarding/membership-11-admission.png) |
| `M-S12` Member 360 Desktop (1440px) | [membership-12-profile.png](screenshots/membership-onboarding/membership-12-profile.png) |
| `M-S12` Member 360 Mobile (390px) | [membership-12-profile-mobile.png](screenshots/membership-onboarding/membership-12-profile-mobile.png) |
| `M-S13/14` Profile Change Before/After Comparison | [membership-13-change-comparison.png](screenshots/membership-onboarding/membership-13-change-comparison.png) |
| Legacy Verified Without Evidence Review Gate | [membership-legacy-review.png](screenshots/membership-onboarding/membership-legacy-review.png) |
| Responsive Viewport 320px (`scrollWidth <= 320`) | [membership-responsive-320.png](screenshots/membership-onboarding/membership-responsive-320.png) |
| Responsive Viewport 1920px | [membership-responsive-1920.png](screenshots/membership-onboarding/membership-responsive-1920.png) |
