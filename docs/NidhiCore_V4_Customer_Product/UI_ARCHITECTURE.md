# NidhiCore customer workspace architecture

## Edition and route contract

The customer workspace uses `/nidhi/app` for the dashboard and dedicated descendant routes for operations. The existing `/nidhi` workbench keeps its routes, navigation and login behavior. Both use the Nidhi deployment edition and the internal `microlending` partition. NIDHI-1 and NIDHI-2 keep the local sandbox bound to a single tenant with one active branch per request.

| Surface | Admission | Responsibility |
| --- | --- | --- |
| ZoloFund microlending | Existing ZoloFund authentication, tenant and module guards | Legacy lending and administration |
| Nidhi engineering sandbox | Existing Nidhi loopback profile and sandbox route checks | Workbenches, test evidence and synthetic transactions |
| Nidhi customer workspace on a local sandbox | Explicit deployment opt-in, tenant feature opt-in, current Nidhi staff session and authorized branch | Customer workflows using isolated synthetic data |
| Hosted UAT | Dedicated HTTPS configuration, approved infrastructure and isolated services | Pilot workflows with restricted synthetic or approved masked data |
| Production | Dedicated customer deployment and explicit operation-specific approval | Commercial access and separately authorized financial capabilities |

The local opt-in is additive and defaults off under STABLE-2. Hosted UAT and production use separate deployment profiles. Hosting, TLS, trusted proxies, secret delivery, private file storage and recovery remain subject to WP02, WP04 and WP13 acceptance.

## Local access contract

Enable the tenant flag with `npm run nidhi:provision-sandbox -- --customer-workspace` against a disposable Nidhi database. Set `NIDHI_CUSTOMER_WORKSPACE=local_demo` for the local development server. Stop the demo or remove that environment variable and restart to disable the customer endpoint. The existing Nidhi edition still controls tenant, database and origin. The local demo is for engineering and product review with synthetic data.

| Route | Method | Effect |
| --- | --- | --- |
| `/api/nidhi/customer/context` | GET, HEAD | Returns the selected authorized branch and customer workspace capability snapshot. An absent profile or tenant opt-in returns 404. Invalid or absent staff scope returns 403. |
| `/nidhi/app` | GET, HEAD | WP03 customer dashboard and shared application shell. Local demo login selects this landing route. |
| `/nidhi` and existing workbench routes | Existing methods | Retained in the loopback engineering workspace. The customer runtime rejects these paths and their command APIs. |

The endpoint accepts the existing `x-branch-id` selector. The authenticated home branch is used when there is no selection. The response includes company name, selected branch, India business date, staff role, financial authority, and effective capabilities. This version requires an active synthetic subscription for the microlending module. It exposes `viewDashboard` as the admission capability for the future dashboard and reports production execution disabled. It performs no financial operation or profile mutation. Its response is private and uncached.

## Workspace context

Server code resolves current staff identity, tenant, module and branch before querying operational data. Use the existing Nidhi session-to-context validation and authority service. A branch supplied by a URL, client selection or cookie is a request to select that branch. Bind the resulting context to queries on the server and reject unauthorized branches. Business date comes from the server's India calendar helper. SCOPE-15 applies regardless of profile or role.

The shell receives company identity, authorized branch context, language, theme, and capabilities for the current user. Navigation consults one route registry and shows entries whose required capabilities the server reports as available. Every route and command independently checks admission and permissions. Staff administration and financial maker, checker and teller authority stay separate.

The initial dashboard shows current approved members, active fixed and recurring deposit accounts, and the existing branch operational queue counts for authorized reviewers. Staff without financial review authority see the selected branch and their role with an unavailable summary state. The branch, language and approved theme selections travel in the current workspace URL. The branch authorization is evaluated on each request. The desktop collapse preference is local to the browser.

## Component and data boundaries

Reuse LoanApp layout, theme, page and control patterns using the [component assessment](SHARED_COMPONENT_REUSE_MATRIX.md). The edition adapter supplies the menu and branch behavior. Existing routes retain their normal layouts and authorization under STABLE-1.

Operational pages consume scoped server DTOs. Dashboard totals and chart series use authoritative service results under STABLE-8. Use an explicit unavailable state where a required data source is missing. Financial actions use existing issuance, approvals, evidence matching, posting and compensating reversal services. Keep commands and draft identifiers on the server or bind them to the appropriate server-issued action intent. Rendering a quote, a permission or a review result confers no posting authority.

## Review sequence

1. Verify WP01 on the merged baseline and initialize the V4 integration branch.
2. Review WP02 admission, route manifest, scope and capability contracts.
3. Build WP03 shell and dashboard against those contracts and verify legacy and sandbox parity.
4. Deliver the operational modules in dependency order with exact-head CI and evidence for each journey.
