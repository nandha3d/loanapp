# Browser workflow verification

## WP01 Nidhi sandbox regression

[PR #23 integration checks](https://github.com/nandha3d/loanapp/actions/runs/47789318255/job/146527335748) passed on head `a82f7c57`. The GitHub PR merge tree matched the head tree. The prescribed Chromium suite ran against newly migrated MySQL and passed its authenticated Nidhi V3 scenario. It exercised staff login, scoped reads, secured loan sanction and funding, collection and reversal, staff invitation and recovery, authority revocation, and direct authorization boundaries. These checks establish the engineering sandbox baseline.

The first local run shared port 3105 with another development server and made requests to the wrong fixture. A clean-port Windows Edge retry progressed through the financial steps and later aborted navigation during staff invitation. The GitHub Chromium result is the baseline evidence.

## Existing microlending assessment

Playwright sign-in reached the existing superadmin dashboard, developer administration and agent dashboard. Changing the branch in the rendered control set the server's branch cookie and persisted across navigation. The reports entry resolved to the analytics page. The mobile sidebar opened at 390 px. The legacy dashboard overflow and hidden agent bottom navigation are recorded with the [baseline screenshots](VISUAL_ACCEPTANCE_EVIDENCE.md).

## Customer workspace

A focused local Chromium run verified customer login, scoped branch selection, denial of direct engineering workbench routes, sidebar collapse across reload, mobile drawer controls, rendering in all six locales, and session denial after sign-out. Dashboard width matched the viewport at all seven requested sizes. It ran against the isolated migrated synthetic fixture. See the [visual captures](VISUAL_ACCEPTANCE_EVIDENCE.md).

The first combined Windows run stopped with a development server header timeout before the customer phase. A fresh migrated MySQL rerun passed the full Chromium suite with separate engineering and customer runtimes. The run applied 19 Nidhi migrations with zero drift and completed its scenario without skips. J01–J13 require further customer workflow implementation and acceptance across the operational modules.
