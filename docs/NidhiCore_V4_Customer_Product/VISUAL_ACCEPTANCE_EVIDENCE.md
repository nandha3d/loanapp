# Existing microlending UI evidence

Captured with Playwright against the running ZoloFund edition at `9dfc3193`, using a disposable local MySQL database and synthetic staff accounts. These captures establish the design and behavior that V4 should preserve or adapt.

| Screen or interaction | Viewport | Evidence |
| --- | --- | --- |
| Regular login, before credentials are entered | 1440 × 900 | [Login](evidence/microlending-baseline/login-1440.png) |
| Superadmin dashboard with navigation and branch picker | 1440 × 900 | [Dashboard](evidence/microlending-baseline/dashboard-1440.png) |
| Customer list and registration after switching to Second Branch | 1440 × 900 | [List](evidence/microlending-baseline/customers-1440.png) and [form](evidence/microlending-baseline/customers-new-1440.png) |
| Loan register | 1440 × 900 | [Loans](evidence/microlending-baseline/loans-1440.png) |
| Accounting | 1440 × 900 | [Accounting](evidence/microlending-baseline/accounting-1440.png) |
| Reports entry redirects to Reports & Analytics | 1440 × 900 | [Reports](evidence/microlending-baseline/reports-1440.png) |
| Approvals | 1440 × 900 | [Approvals](evidence/microlending-baseline/approvals-1440.png) |
| Developer administration and master user management | 1440 × 900 | [Developer administration](evidence/microlending-baseline/developer-admin-1440.png) |
| Superadmin dashboard and opened navigation drawer | 390 × 844 | [Dashboard](evidence/microlending-baseline/dashboard-390.png) and [drawer](evidence/microlending-baseline/drawer-390.png) |
| Field agent dashboard | 390 × 844 | [Agent dashboard](evidence/microlending-baseline/agent-dashboard-390.png) |

The branch picker updated the server's active branch cookie. Subsequent pages displayed the selected branch. The mobile menu opened the existing sidebar. Desktop pages matched the tested viewport width. At 390 px the legacy superadmin dashboard document measured 481 px wide. The field agent dashboard fit the viewport, but the mobile navigation landmark was hidden despite being present in the DOM. The V4 shell needs its own overflow and navigation verification against the acceptance viewport matrix.

This audit covers selected legacy surfaces and interactions. V4 financial execution, record details, errors, role coverage and six-language screenshots need evidence from the customer workspace itself.

## Customer dashboard foundation

The [desktop dashboard](evidence/customer-shell/dashboard-1440.png), [390 px dashboard](evidence/customer-shell/dashboard-390.png), [320 px dashboard](evidence/customer-shell/dashboard-320.png) and [320 px drawer](evidence/customer-shell/drawer-320.png) show the running customer runtime with synthetic branch data. The [responsive report](RESPONSIVE_VALIDATION_REPORT.md) and [localization report](LOCALIZATION_VALIDATION_REPORT.md) link the complete captured viewport and locale sets for this dashboard.
