# WP28 corrective checks, 12 December 2026

**Release status — open.** This recheck covers changes in the local working tree based on `50efd137c11446d84b6f1a1844fa9ddcc3f9b458`. That SHA identifies the parent only. No hosted changes were made. The earlier 84/86 and 23/24 pass counts remain historical. They do not certify this revision.

## Reproduction and checks

| Area | Action | Result |
| --- | --- | --- |
| Request keys | Inspect the member, share, deposit, collection, accounting and portal forms. Apply for an FD without entering a request reference. Quote and post an RD installment as separate users. | The forms generate keys internally. The checker obtains the approved key from the scoped workflow. Replaying the FD and RD posting returns the original event ID. |
| FD | Quote and apply, submit for review, race two checker requests, approve opening, return and revise funding, approve, select the bank line and fund in the UI. | One checker won the opening review. The second received 409. Opening left the account awaiting funding. A deliberately expired funding authorization was refused. The successful funding recorded one contribution. Review concurrency, return, revision and replay use API calls. |
| Approvals | Create 21 later records. Locate the older membership on page two. Return to page one and search for it. Query Returned to Me under maker and checker sessions. | Search found the older record. The maker received one returned task. The checker received none. Counts matched. The server filters and sorts before paging. It still reads the scoped result set into memory. |
| Drawers | Use Enter to open both the pending policy and recorded decision at widths 320, 390, 1024, 1440 and 1920. Close with Escape. | One dialog, one body, no additional vertical scroll owner or horizontal overflow. Focus returned to the opener. Technical decision references are collapsed for reviewers. |
| Locales | Open 11 staff screens in English, Tamil, Hindi, Telugu, Kannada and Malayalam. | Checked localized navigation labels, absence of the scanned controls and document width. These checks do not cover every translation, screen reader, error or loading state. |

## Evidence boundaries

The [assertion crosswalk](WP28_ASSERTION_CROSSWALK.csv) maps all 86 original criteria and 24 corrective rows to related checks. Each entry identifies a specific assertion or guard. A related check often covers only part of the required outcome. The final column tracks whole-criterion sign-off separately. The original registers preserve earlier results.

Local MySQL 8.4.4 ran on a dedicated loopback port. The repository migration harness applied the baseline and 26 subsequent migrations with no schema drift. WP15 through WP23 ran against separate empty copies of that migrated schema including triggers. Their 41 tests passed. The authenticated browser/API suite passed. Nidhi gates passed 70/70, the security suite and calculations 185/185 before and after. TypeScript and locale checks passed. Scoped ESLint reported 15 warnings and no errors.

## Local artifacts

- [Test totals, source digests and synthetic FD ledger linkage](wp28-recheck/results.json). The funded account had one linked contribution of ₹10,000.00. Debit and credit each equaled ₹10,000.00.
- [Recovery result](wp28-recheck/restore.json). The first final rehearsal stopped on an inconsistent source fingerprint. Three subsequent reads of each table were stable. A fresh backup restored matching fingerprints for the ledger, triggers, two encrypted artifacts, 25 requests and 10 revisions. This verifies stored bytes. Independent key recovery remains open.
- [29 screenshots](wp28-recheck/), including the [320px decision](wp28-recheck/decision-320.png), [320px policy](wp28-recheck/policy-320.png), [opening approval](wp28-recheck/s04-fd-opening-approved.png) and [funded FD](wp28-recheck/s04-fd-approved-after.png).

A final member exit test attached synthetic proof through the UI, obtained independent review and attempted exit through the checker form. A missing synthetic identity initially blocked the test before the obligation check. The corrected fixture reached `NIDHI_MEMBER_EXIT_BLOCKED_ACTIVE_DEPOSITS` and membership stayed approved. The final WP28 run used a fresh copy of the migrated schema. The broader browser suite ran before the last member exit adjustment.

## Release gates

The integration workflow now records the checkout SHA, Actions run URL, WP28 screenshots, crosswalk and recovery report together. A remote run on the committed patch is still required. Verify outstanding UI steps and negative cases individually, including the affected original release criteria. Verify the exact hosted image, migration, access, encrypted attachment recovery and application rollback under the approved deployment process. Production execution remains disabled. No external sign-off is inferred from local tests.
