# Developer customer registry

This first WP04 delivery records a prospective NidhiCore customer and validates a local demo plan. The registry stores legal company name, company registration reference, contact email, requested hostname, subscription plan and branch count. Its database and audit records belong to the platform tenant. Customer financial data and credentials stay in the customer deployment.

## Operate the registry

1. Apply the additive `20261207103000_nidhi_provisioning_requests` migration and deploy the updated central ZoloFund app.
2. Set `NIDHI_CONTROL_PLANE_TENANT_ID` to the existing platform tenant ID. Use a Developer account in that tenant with its authenticator already enrolled.
3. Open `/login/nidhi-developer` and sign in with the Developer password and authenticator code. The sign-in form opens `/admin/nidhi-customers`.
4. Save a draft using the existing active plan catalog. Select **Local synthetic demo** to validate a proposed plan that fits the current branch limit. For **Hosted UAT**, record the proposed hostname. It remains unverified and the request stays in draft.
5. To withdraw access, unset `NIDHI_CONTROL_PLANE_TENANT_ID` and restart the central deployment. Retain existing requests and audit records under the platform retention policy.

The save and validation actions recheck the Auth.js session and the Developer's current tenant, role, status and authenticator enrollment. An identical request ID and normalized payload can be retried. An existing request ID with different content or a duplicate customer slug is rejected. Each successful state change records its actor in the existing audit log.

## Test and release gates

`npm run test:ci:nidhi-provisioning` exercises the central Developer browser flow against a fresh loopback MySQL schema named `nidhi_sandbox_*`. Set `NIDHI_PROVISIONING_TEST_DATABASE_URL` to the disposable database. The runner applies the reviewed Nidhi migrations and supplies a per-run signing secret.

The local run applied 20 migrations with zero drift. Chromium checked the authenticator requirement, denial to another platform tenant, idempotent retry, conflicting slug, validation, and the hosted draft state. See the [desktop capture](evidence/developer-customer-registry.png) and the [390 px capture](evidence/developer-customer-registry-390.png).

The registry supports draft and validated states. The next provisioning stage needs approved infrastructure and region, domain/TLS ownership evidence, isolated application and database resources, secret references, a durable provisioning job, secure admin invitation delivery and customer UAT acceptance. A local validation creates no customer tenant, active subscription, user account or financial permissions. Hosted UAT and production financial execution remain blocked.
