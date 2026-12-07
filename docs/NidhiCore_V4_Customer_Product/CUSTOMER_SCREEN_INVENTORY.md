# NidhiCore V4 customer screen inventory

This inventory covers the customer shell under review. The [navigation inventory](CUSTOMER_NAVIGATION_INVENTORY.md) tracks the remaining operational screens and their prerequisites.

| Route | Purpose | Shared components | Permission | Backend and service | Status and limitations |
| --- | --- | --- | --- | --- | --- |
| `/nidhi/login` | Staff sign-in for the selected Nidhi runtime | Existing Nidhi login form, Auth.js credentials and TOTP | Public sign-in. A successful session requires an active scoped user. | `POST /api/auth/callback/credentials` | Reused entry point. The local demo lands on `/nidhi/app`. Engineering sandbox login lands on `/nidhi`. |
| `/nidhi/app` | Branch dashboard, authorized navigation, context selectors and sign-out | Shared sidebar and topbar frames, workspace preference controls, tenant theme provider and dictionary | Active scoped Nidhi staff on an opted-in local demo | Server reads use the same workspace access contract as `GET /api/nidhi/customer/context`, plus scoped dashboard reads and operational queue counts. | Dashboard foundation. Branch portfolio counts and existing queues are available to reviewers. Charts, some financial measures and transaction workflows remain pending. |
| `/nidhi/forgot-password`, `/nidhi/reset-password` | Existing staff credential recovery | Existing Nidhi recovery forms | Public request and scoped, single-use reset authorization | `POST /api/nidhi/auth/password-reset` and Nidhi recovery service | Reused login recovery routes. Customer delivery provider and identity lifecycle work are pending WP05. |
| `/nidhi/app?branch=…` | Explicit branch selection or denied view | Workspace preference and page status | Active branch ownership or assignment and microlending access | Nidhi staff context revalidates the active branch for every request. | Unauthorized selection displays a localized denial. The context API denies the request with HTTP 403. |

The local customer runtime uses an allowlist that excludes engineering workbench routes and command APIs. The dedicated engineering sandbox continues to serve those routes through its existing configuration.
