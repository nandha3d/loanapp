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

Local validation updates the request state and audit trail. Hosted provisioning requires approved infrastructure and region, domain/TLS ownership evidence, isolated application and database resources, secret references, a durable provisioning job, secure admin invitation delivery and customer UAT acceptance. Hosted UAT and production financial execution remain blocked.

## Prepare a local synthetic demo

After validating a local request, give the operator a separate, schema-matched loopback MySQL database named `nidhi_sandbox_<customer_slug>`, replacing hyphens in the slug with underscores. The destination requires the reviewed schema with no existing tenant. The ordinary sandbox seeder is for its own engineering fixtures.

Set the following values in the operator's environment. Use credentials for the two disposable databases. Keep credentials out of the command line and the registry.

| Variable | Value |
| --- | --- |
| `NIDHI_DEMO_REGISTRY_DATABASE_URL` | Local synthetic Developer registry database |
| `NIDHI_DEMO_TARGET_DATABASE_URL` | Separate local database assigned to the validated customer slug |
| `NIDHI_CONTROL_PLANE_TENANT_ID` | Platform tenant that owns the validated request |
| `NIDHI_DEMO_TARGET_ORIGIN` | Planned loopback customer runtime origin |
| `NIDHI_DEMO_HEAD_OFFICE_NAME` | Name of the first synthetic branch |

Run `npm run nidhi:prepare-customer-demo -- <request-id>`. The request ID is visible in the detail view to the authorized Developer. The command verifies the target schema and reserves a credential-free target reference in the registry. It creates the company and first branch, stores the local subscription and sets up the synthetic chart of accounts and an open period. The request changes to **Resources prepared**. If the registry update fails after the target transaction commits, run the same command with the same inputs to finish the update. A reserved request requires the same target and origin on retry.

## Invite the first local administrator

Start EnvKit Mailpit and set `NIDHI_CUSTOMER_MAILPIT_SMTP_PORT` to its loopback SMTP port. Keep the same registry, target, origin and head-office settings used to prepare resources. Set `NIDHI_DEMO_FIRST_ADMIN_NAME`, `NIDHI_DEMO_FIRST_ADMIN_USERNAME`, `NIDHI_DEMO_FIRST_ADMIN_PHONE` and `NIDHI_DEMO_FIRST_ADMIN_EMAIL` to synthetic values. The email must end with `@synthetic.test` or `@synthetic.local`. Provide the same `AUTH_SECRET` as the target runtime through its existing secret configuration.

Run `npm run nidhi:prepare-customer-demo -- <request-id> --invite-first-admin`. This provisions one primary administrator for the prepared head office and opts its tenant into the local customer workspace. The account can administer the company and staff. Financial maker, checker and teller grants follow the separate existing role workflow.

Start the target using `DEPLOYMENT_EDITION=NIDHI_CORE`, `NIDHI_ENVIRONMENT=sandbox`, `NIDHI_CUSTOMER_WORKSPACE=local_demo`, the customer slug as `NIDHI_TENANT_ID`, its planned `NIDHI_ORIGIN` and the target database as `DATABASE_URL`. Use the reset link and separate one-time code in the synthetic inbox to set the first password, then sign in to the customer workspace. Enroll the authenticator from **Profile & Security** and sign in again with a code. The command prints a status and omits invitation credentials. Before acceptance, rerunning it with the same identity sends a fresh code. After acceptance, it reports that the password has been set.

The paired test applies the current Nidhi migrations to each of two disposable schemas. It validates a request through the Developer browser, runs the operator command, verifies the target company, head office, subscription and accounting period, and repeats the same command. It also rejects using the registry as the target and changing the target origin on a retry. See the [prepared resources capture](evidence/developer-demo-resources.png).
