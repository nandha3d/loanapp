# Browser workflow verification

## V4.1 corrective verification

The corrective Chromium suite distinguishes rendered actions from authenticated API requests. On `619d0e9a`, B03 passed through the member application form, maker evidence submission, a separate checker browser, final decision recording and the member approval row. The test also verifies the persisted membership and starts from blank evidence and an unresolved rule. [Hosted run](https://github.com/nandha3d/loanapp/actions/runs/48034995729)

B13 now exercises synthetic statement upload, server preview, staging and checker confirmation in the accounting screen. The test verifies the exact debit, staged and unmatched line states, role denial, and that import creates no financial event. Use PR #32 checks and the synthetic browser artifact for the current run. [Draft and checks](https://github.com/nandha3d/loanapp/pull/32/checks)

B06 adds rendered RD quoting and checker receipt posting. The test compares the stored installment allocation with the quote and checks exact API replay. B14 adds rendered review acknowledgment and verifies the review leaves the ledger unchanged. B15 adds direct report authorization, current-register date rejection and spreadsheet formula handling.

The full rendered B01–B16 set remains open. See the [action matrix](UI_API_TRACEABILITY_MATRIX.md) and [readiness report](../NidhiCore_V4/evidence/V4_1_FINAL_CUSTOMER_READINESS.md).

## WP01 Nidhi sandbox regression

[PR #23 integration checks](https://github.com/nandha3d/loanapp/actions/runs/47789318255/job/146527335748) passed on head `a82f7c57`. The GitHub PR merge tree matched the head tree. The prescribed Chromium suite ran against newly migrated MySQL and passed its authenticated Nidhi V3 scenario. It exercised staff login, scoped reads, secured loan sanction and funding, collection and reversal, staff invitation and recovery, authority revocation, and direct authorization boundaries. These checks establish the engineering sandbox baseline.

The first local run shared port 3105 with another development server and made requests to the wrong fixture. A clean-port Windows Edge retry progressed through the financial steps and later aborted navigation during staff invitation. The GitHub Chromium result is the baseline evidence.

## Existing microlending assessment

Playwright sign-in reached the existing superadmin dashboard, developer administration and agent dashboard. Changing the branch in the rendered control set the server's branch cookie and persisted across navigation. The reports entry resolved to the analytics page. The mobile sidebar opened at 390 px. The legacy dashboard overflow and hidden agent bottom navigation are recorded with the [baseline screenshots](VISUAL_ACCEPTANCE_EVIDENCE.md).

## Customer workspace

A focused local Chromium run verified customer login, scoped branch selection, denial of direct engineering workbench routes, sidebar collapse across reload, mobile drawer controls, rendering in all six locales, and session denial after sign-out. Dashboard width matched the viewport at all seven requested sizes. It ran against the isolated migrated synthetic fixture. See the [visual captures](VISUAL_ACCEPTANCE_EVIDENCE.md).

The first combined Windows run stopped with a development server header timeout before the customer phase. A fresh migrated MySQL rerun passed the full Chromium suite with separate engineering and customer runtimes. The run applied 19 Nidhi migrations with zero drift and completed its scenario without skips. J01–J13 require further customer workflow implementation and acceptance across the operational modules.

At the final shell revision `d5dbc711`, the customer process used both engineering recovery test switches and still returned only the usual reset confirmation. The audit entry confirmed that the request reached the actual recovery handler. [Exact-head CI](https://github.com/nandha3d/loanapp/actions/runs/47800024840/attempts/2) and [post-merge CI](https://github.com/nandha3d/loanapp/actions/runs/47802532254) passed.

## Developer customer registry

The first part of J01 ran in local Chromium using two disposable MySQL schemas. A Developer with an enrolled authenticator created and validated a local synthetic draft. An identical request replay reused the row, a duplicate slug was rejected, a hosted request stayed in draft, and a Developer from another tenant could not open the registry. The test also checked the 390 px layout without horizontal overflow.

The operator command prepared the target company, branch, subscription, chart of accounts and period. The test verified the target rows, repeated the command and checked that reservation and preparation each generated one central audit event. The registry reflected the prepared state. Provisioning a hosted deployment and accepting an administrator invitation remain outside this result.
