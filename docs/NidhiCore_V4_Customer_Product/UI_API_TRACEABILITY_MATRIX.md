# Customer UI and API traceability

| Requirement | Customer surface | Backend and scope | Evidence | Status |
| --- | --- | --- | --- | --- |
| WP02 local workspace admission | `/nidhi/app` | `GET /api/nidhi/customer/context` resolves the deployment profile, tenant opt-in, authenticated user, subscription and active branch through the existing Nidhi staff context. | Nidhi gate tests and the context assertions in `nidhiBrowserApi.test.ts`. | Local contract merged in PR #24. |
| WP02 branch context | Dashboard branch picker | The context accepts `x-branch-id`. The dashboard validates the branch in its URL through the same service. | Chromium verified a superadmin's branch switch. Browser API tests cover authorized and denied selections. | Dashboard branch scope verified. Transaction form invalidation remains pending. |
| WP02 financial authority display | Dashboard header | The context reads existing scoped maker, checker and teller grants. It returns dashboard admission separately from financial authority. | Authenticated browser context assertions and [dashboard capture](evidence/customer-shell/dashboard-1440.png). | Read-only local display. |
| WP03 dashboard foundation | `/nidhi/app` | Branch-scoped member and deposit counts and existing queue totals render for reviewers. The server supplies all figures. | [Responsive and scope checks](BROWSER_WORKFLOW_TEST_REPORT.md). | Verified local dashboard subset. |
| WP04–WP11 workflow screens | See the [navigation inventory](CUSTOMER_NAVIGATION_INVENTORY.md). | Future screen contracts must bind commands to authorized Nidhi services and capture data sources, permission, state transition and resulting ledger evidence. | V4 operational journey evidence remains pending. | Pending customer implementation. |

The local profile exposes the context endpoint only to authenticated staff on the opted-in synthetic deployment. An absent profile or tenant flag returns 404. Missing authorization returns 403. Responses are private and uncached. Posted financial operations retain their own authorization and approval checks.
