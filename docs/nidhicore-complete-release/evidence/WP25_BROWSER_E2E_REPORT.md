# WP25 rendered browser evidence

## Local V4.2 customer workspace

The rendered browser/API suite passed on revision `9fe913329e4a507cadff6e4eb30ea32e7752aa1c` with disposable MySQL 8.4.4, Next.js and Chromium. It covered staff login and authenticator enrollment, branch access, responsive navigation in six locales, and selected V4.2 journeys using seeded synthetic data. The canonical member loan repayment executed through the authenticated checker API session and produced a matched bank line and receipt. Run 48573062150 published 57 screenshots. [CI screenshot artifact](https://github.com/nandha3d/loanapp/actions/runs/48573062150/artifacts/16420270946).

| Covered checkpoint | Evidence |
|---|---|
| Mobile workspace, 320 px | [Dashboard](wp25-browser/dashboard-320.png) |
| B03 Membership approval | [Approved member](wp25-browser/b03-member-approved.png) |
| B06 Posted RD collection | [RD receipt](wp25-browser/b06-rd-receipt-posted.png) |
| B12 Teller close and reopening | [Reopened teller](wp25-browser/b12-teller-reopened.png) |
| B13 Synthetic bank statement import | [Imported statement](wp25-browser/b13-statement-imported.png) |
| B14 Approval review | [Acknowledged review](wp25-browser/b14-review-acknowledged.png) |

The screenshots document those checkpoints. Several WP15–WP23 workbench actions still lack rendered end-to-end coverage. All 22 modules and the complete B01–B16 journey list remain open as a release acceptance gate.

## Follow-up on staff handover and nominee proof

The authenticated Chromium and API test passed on `e184f020c5092984d0c2f6911dc8608f9422c554`. Both additive migrations applied to disposable MySQL 8.4.4 with zero Prisma drift. [CI browser job](https://github.com/nandha3d/loanapp/actions/runs/48580968688/job/149274294383) · [Screenshot artifact](https://github.com/nandha3d/loanapp/actions/runs/48580968688/artifacts/16423111728).

| Criteria | Observed result |
|---|---|
| AC-SEC-006-02 | A superadmin used the Staff drawer to reassign a pending accounting approval. The stored assignee changed and the original requester and status were preserved. The migrated WP16 suite also checked a disabled original maker, review inbox and Finance visibility, other-branch isolation, and completed history. [Staff handover confirmation](wp25-browser/wp25-staff-handover.png) |
| AC-SEC-006-01 | A superadmin revoked a signed-in maker's sessions. The same browser session then received HTTP 403 on the workspace and members APIs. |
| AC-MEM-005-01 and AC-MEM-005-02 | An authenticated maker uploaded a synthetic PNG in the nominee form. A checker retrieved the exact bytes as a private attachment and verified the revision through an independent decision. The download request for a different branch returned HTTP 404. WP16 verified that the prior revision remained, encrypted storage matched the recorded digest, and a changed file could not overwrite the revision. [Nominee Management workspace](wp25-browser/wp25-nominee-proof.png) |

## Local hosted read-only profile over HTTPS

The local smoke and CI used the hosted profile, a disposable synthetic MySQL schema and self-signed loopback HTTPS. Member access-code sign-in rendered the scoped portal with a Secure and HttpOnly cookie. CI verified HTTP 403 for service, grievance and payment mutations. A named staff invitation worked once, reuse failed, and the staff password mutation returned HTTP 403 after successful sign-in. [Member at 390 px](wp25-browser/wp25-member-read-only-390.png) · [Staff at 390 px](wp25-browser/wp25-staff-read-only-390.png).

The first expanded run stopped at its unauthenticated health request. Supplying the health token restored the test and Compose probes. The next run caught a native GET submit before hydration. A disposable synthetic code appeared in the test URL. The corrected form waits for hydration and excludes the access code from native submission. Local HTTPS rendered checks passed with these corrections. [Corrected GitHub Actions run](https://github.com/nandha3d/loanapp/actions/runs/48573062150).

## Local hosted interactive profile over HTTPS

Chromium signed in as a synthetic member over HTTPS, displayed an earlier settled loan receipt, and submitted a new ₹10.00 simulated payment request. The new request remained pending with no receipt, and the collection receipt count stayed unchanged. The health response confirmed that production execution stayed disabled. The 390 px viewport fit without horizontal overflow. [Interactive member at 390 px](wp25-browser/wp25-member-interactive-390.png).

## Public hosted environment

Public TLS, Nginx, port 3100 on the VPS, client access and ZoloFunds coexistence require owner-approved deployment and live verification. Local hosted profiles use synthetic financial data and have no live banking access. [Release gates](FINAL_GO_NO_GO.md).

## Member activity statements

The local Chromium suite passed 1/1 on `084bf704e49cd7236638aa275fbaf40e28987164` with both self-signed HTTPS demo profiles. In read-only mode the test verified that the links were absent until the tenant flag was enabled. Both profiles downloaded a watermarked loan collection CSV, checked the receipt reference against MySQL, verified private no-store caching, and matched a posted FD contribution. A request naming another member returned HTTP 404. Logout revoked download access. The interactive statement-copy request returned its reference and pending staff verification status. Migrated WP23 passed 3/3 and verified savings deposits, uncleared activity and interest credits and confirmed member and tenant isolation. [Member statement controls at 390 px](wp25-browser/wp25-member-statement-390.png).

The exact revision passed the CI browser and migrated WP23 checks. [CI browser check](https://github.com/nandha3d/loanapp/actions/runs/48710072111/job/149730834245) · [Migrated WP23 job](https://github.com/nandha3d/loanapp/actions/runs/48710072111/job/149730834043) · [CI screenshot artifact](https://github.com/nandha3d/loanapp/actions/runs/48710072111/artifacts/16486221670).
