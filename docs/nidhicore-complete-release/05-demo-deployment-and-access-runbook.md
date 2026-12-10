# Demo deployment and access runbook

Internal only. **No credentials in this file.** The existing branch supports local demo only. Hosted steps below are a proposed operational process, not runnable commands until DEMO-WP01–06 are implemented and signed off.

## A. Existing local demo — currently available

Follow [WP04 Developer provisioning](https://github.com/nandha3d/loanapp/blob/d63679d7783c584ee67fd0490bbf566d096d817c/docs/NidhiCore_V4_Customer_Product/WP04_DEVELOPER_PROVISIONING.md).

1. Use a local synthetic Developer registry and the platform tenant with enrolled authenticator. Apply reviewed schema and set `NIDHI_CONTROL_PLANE_TENANT_ID` in existing secure config. Log in via `/login/nidhi-developer` and open `/admin/nidhi-customers`.
2. Create and validate **Local synthetic demo** request with a fictional company and approved existing plan. Hosted request remains draft. Use separate schema-matched empty loopback MySQL target `nidhi_sandbox_<slug>` (hyphens replaced by underscores), never registry DB or production DB.
3. Set the operator environment using secret storage. Variables: `NIDHI_DEMO_REGISTRY_DATABASE_URL`, `NIDHI_DEMO_TARGET_DATABASE_URL`, `NIDHI_CONTROL_PLANE_TENANT_ID`, `NIDHI_DEMO_TARGET_ORIGIN`, `NIDHI_DEMO_HEAD_OFFICE_NAME`. The origin must be loopback. Keep the exact target binding on retry.
4. Run `npm run nidhi:prepare-customer-demo -- <request-id>` after verifying the destination. The command reserves resources, creates synthetic company/head office/subscription/chart/open period and records prepared state.
5. Start local Mailpit; set `NIDHI_CUSTOMER_MAILPIT_SMTP_PORT`, synthetic `NIDHI_DEMO_FIRST_ADMIN_NAME`, `NIDHI_DEMO_FIRST_ADMIN_USERNAME`, `NIDHI_DEMO_FIRST_ADMIN_PHONE`, `NIDHI_DEMO_FIRST_ADMIN_EMAIL` (synthetic.test or synthetic.local), and same `AUTH_SECRET` as target through secret configuration. Run `npm run nidhi:prepare-customer-demo -- <request-id> --invite-first-admin`. Invitation delivery is local only.
6. Start existing local runtime with `DEPLOYMENT_EDITION=NIDHI_CORE`, `NIDHI_ENVIRONMENT=sandbox`, `NIDHI_CUSTOMER_WORKSPACE=local_demo`, `NIDHI_TENANT_ID`, `NIDHI_ORIGIN`, `DATABASE_URL`, and appropriate existing auth configuration. Use development/test as required by current code. Accept local one-time invitation in Mailpit, set password, login and enroll MFA in Profile & Security. Local bootstrap creates primary admin, not client viewer. Grant separate financial roles through existing workflow where needed.
7. For immediate sales demo use an operator-guided screen share with synthetic data. Do not publish a local development server, Mailpit, MySQL, admin login or engineering credentials. Use a supported pre-populated synthetic fixture or reviewed seed plan; bootstrap alone does not prove a populated portfolio.

## B. Proposed hosted client preview — after implementation

1. Obtain owner's approval for candidate SHA and D0 scope. Reserve a private HTTPS hostname and approved region; validate domain and TLS. Create separate cloud project/network, dedicated synthetic DB, runtime service account, secrets, backups, logging and access boundary.
2. Approve hosted provisioning request with domain, synthetic tenant, expiry and target binding. Run newly reviewed hosted job. Validate migrations and fixture reconciliation. Do not use existing local-only bootstrap against hosted infrastructure or change loopback rules globally.
3. Configure approved hosted profile using the implemented contract (proposed name `hosted_demo`; not supported today). Preserve `NIDHI_ENVIRONMENT=sandbox`, `productionExecutionDisabled: true`. Production-optimized Node runtime is allowed only if explicit hosted profile checks pass; production financial capability remains disabled.
4. Deploy approved build, disable all transaction-related external integrations, use mock adapters/sinks, deny live provider network egress and verify tests. Restrict registry and engineering routes. Run D0 checklist against actual host and approve release.
5. Issue separate named client viewer account per prospect, scope to synthetic tenant, default read-only. Suggested validity seven days, adjustable by owner. Deliver a time-limited one-time activation link through approved identity-only delivery; never send platform admin credentials or shared passwords. Enforce password setup and appropriate MFA. Log grant metadata, not secret contents.
6. Verify user can sign in to `/nidhi/login` and lands on `/nidhi/app`; test allowed and disallowed actions using actual role. Send client guide only after gates passed. Revoke access on expiry, on request or after demo; invalidate sessions. Retain required audit records and destroy synthetic environment according to policy.

## C. Synthetic seed plan (proposed)

Use fictional company “NidhiCore Demo Company”, two fictional offices for display, 15–30 fictional members, approved synthetic share terms, FD/RD schemes, deposits at various lifecycle stages, gold/property/FD-lien loan examples, collection history, sample pending approvals and journal/period data. Generate values through canonical sandbox workflows or verified fixtures; record business date, seed version and checksums. Sample figures are not production commitments. Do not insert real Aadhaar/PAN, bank accounts, uploaded KYC or actual client records. Clearly mark all outputs DEMO / NOT FOR FINANCIAL USE. A separate admin may seed fictional users; prospects cannot access those credentials.

## D. Access register (metadata only)

| Field | Operator fills |
|---|---|
| Prospect/company alias | |
| Demo tenant reference | |
| HTTPS login URL | |
| Named username | |
| Role | Demo viewer (proposed) |
| Issued by / approved by | |
| Issue date / expiry | |
| Secure invitation delivery reference | |
| MFA and access check | |
| Revocation date and reason | |

Do not store passwords, recovery codes, TOTP seeds, API keys, invitation links or reset tokens in this register. The username must belong to a real provisioned demo account, not an invented credential. Contact data for invitation delivery should be minimized and kept outside synthetic member records.

## E. Emergency rollback and suspension

Suspend ingress and disable new invitations; revoke existing demo sessions and tokens. Preserve logs without secrets and record release SHA and incident. Restore only the affected synthetic target from approved snapshot or roll back app artifact and config together. Do not reset any real database. Verify isolation, seed reconciliation and D0 gates again before reopening. Any possibility of real data exposure or payment execution is an immediate no-go and escalation to security/owner.
