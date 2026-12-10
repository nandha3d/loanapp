# Developer execution plan — client sandbox release

**Base:** `d63679d7783c584ee67fd0490bbf566d096d817c` on `integration/nidhi-v4-customer-product`. Proposed new feature branch: `feature/nidhi-hosted-client-demo`. Do not create or merge it without owner approval. Keep `nidhi-care`, ZoloFund and local EnvKit behavior unchanged. Review the latest remote SHA before starting.

## Release scope and schedule

The immediate requirement is secure client login, not completion of all 129 PRD stories. D0 is a read-only, synthetic, hosted preview. D1 adds selected simulated workflows after separate proof. Production execution remains disabled in both.

**Planning estimate only (two developers, hosting/domain available, no major security defects):** D0 approximately 3–5 working days; allow 1–2 weeks if cloud provisioning, mail delivery, isolation or authentication needs additional work. D1 approximately another 3–5 working days if existing workflows pass; otherwise re-estimate per failing journey. No guaranteed release date. Start with a guided local demo in the meantime. Developer capacity and actual infrastructure have not been confirmed.

| Phase | Developer 1 — backend/infra | Developer 2 — customer UI/QA | Exit evidence |
|---|---|---|---|
| 1 | Define approved hosted profile, explicit DB/origin/tenant gate; assess route/auth contracts | Review navigation and read permissions, mock up banner and disabled actions | Contract reviewed and isolation threat model |
| 2 | Implement hosted-only provisioning and synthetic seed; identity invite/revoke lifecycle | Viewer login, role-filtered shell, reports watermark and friendly errors | Dedicated environment with verified seed and least privilege |
| 3 | Deploy exact build via approved private HTTPS ingress; block all live egress; monitor/recover | Browser smoke, mobile, locales, scope and direct API denial tests | D0 release checklist passes |
| 4 | Support approved sandbox command allowlist, amount limits and ledger assertions | Selected interactive maker/checker/teller journeys | D1 gate passes separately |

## Work packages with acceptance

| ID | Owner | Work | Acceptance / PRD linkage |
|---|---|---|---|
| DEMO-WP01 | Dev 1 | Hosted edition and runtime boundary | DEMO-001; exact host and tenant/DB validation; local and ZoloFund regressions |
| DEMO-WP02 | Dev 1 | Hosted provisioning and deployment | DEMO-002; approved draft transition, idempotent job, dedicated DB and runtime |
| DEMO-WP03 | Dev 1 | Identity and permission lifecycle | DEMO-003/006; personal invite, expiry, MFA, revocation, server-side viewer deny |
| DEMO-WP04 | Dev 2 | Customer preview UI | DEMO-004; branding, module allowlist, responsive layout, no engineering screens |
| DEMO-WP05 | Both | Seed and reset workflow | DEMO-005; fictional data, ledger reconciliation, operator-only reset |
| DEMO-WP06 | Both | Hosted validation and sign-off | DEMO-008; D0 gates, exact SHA CI and HTTPS tests, owner approval |
| DEMO-WP07 | Both | Interactive demo (separate release) | DEMO-007; D1 gates, isolated maker/checker/teller with no live integrations |

## Repository anchors (existing files, not an exhaustive change list)

- `lib/nidhi/edition.ts`: current loopback and dev/test profile. Add explicit hosted profile and tests, do not loosen local checks.
- `lib/nidhi/demoBootstrap.ts`, `scripts/prepare-nidhi-customer-demo.ts`, `lib/nidhi/localInvitationDelivery.ts`: local-only contract; preserve existing synthetic operator flow. Design hosted counterpart rather than repurpose local Mailpit.
- `docs/NidhiCore_V4_Customer_Product/WP04_DEVELOPER_PROVISIONING.md`: current registry and proposed hosted requirements; update after implementation.
- `app/nidhi/app`, `lib/nidhi/customerNavigation.ts`, `app/api/nidhi/customer`: client shell and existing services. Trace every route, API and Server Action to permission policy.
- `lib/nidhi/customerPolicyDecision.ts`: preserve independent approval and immutable evidence. Never add prospect override of financial policy.
- `.github/workflows/nidhi-v4-integration.yml`, `package.json`, `tests/e2e-business/nidhiBrowserApi.test.ts`: regression CI and additional hosted test jobs. Add exact deployment smoke and isolation evidence.
- `docs/NidhiCore_V4_Customer_Product/CUSTOMER_UI_GO_NO_GO.md`: reconcile historical merge/CI statuses, add hosted-preview decision separately from formal UAT and live execution.

## Deferred backlog — not D0 blockers if hidden/read-only

Do not mark these complete based on UI or CI alone. Link the existing module PRD IDs and B journeys when implementing.

| Remaining work | Related PRD | Source evidence |
|---|---|---|
| All 31 negative policy contracts and objective rule-source catalogue | REG, SEC, ORG | V4.1 F01 |
| Historical overdue, NPA and collateral classification; full deposit statements and report reconciliation | RPT, REC, FD, RD | V4.1 F02 |
| Complete rendered generic review and execution | SEC, AUD | V4.1 F03 |
| Vault/drawer posting legs, agent handover, share redemption | TEL, PAY, SHR | V4.1 F04 |
| Initial scheme creation UI, deceased/disputed claims | PRD, MEM, FD | B05/B07 |
| Complete lending/collateral origination and release journey | LON, COL | B08–B09 |
| Signed P&L/balance-sheet mappings and wider accounting verification | GL, INT | B13–B15 |
| All required B01–B16 rendered lifecycle and independent ledger assertions | All applicable | V4.1 F05 |
| Formal hosting/UAT, live bank/Tally, security/recovery and legal signoff | PLT, REG, BNK | release status |
| Optional savings and member self-service | SAV, PORT | separate product scope |

## Definition of done

Every PR contains requirements IDs, updated tests, screenshots without secrets, scoped API negative tests, configuration and rollback instructions, and exact SHA evidence. No real customer data or payment credentials in any environment. No bypass of sandbox-only gates. Owner and QA approval required before external link or credentials are sent. No direct changes to financial production capability in this work package.
