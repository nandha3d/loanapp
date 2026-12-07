# WP05 — Customer Authentication, Staff Administration, Financial Authority & Company Admin (`feature/nidhi-v4-staff-experience`)

## Branch & Parent Baseline
- **Feature branch:** `feature/nidhi-v4-staff-experience`
- **Target integration branch:** `integration/nidhi-v4-customer-product`
- **Parent SHA:** `249abc80c42da4db0b7fc349d04d08c32cfcfaa5` (PR #25 merged)
- **Schema / migrations added:** None (0 schema changes; 19 existing Nidhi migrations preserved untouched)

## Implemented Routes, APIs & Services
1. **Edition, Capabilities & Navigation Contracts**:
   - `lib/nidhi/edition.ts`: Added `/nidhi/app/staff`, `/nidhi/app/company`, `/nidhi/app/profile` and `/api/nidhi/customer/staff`, `/api/nidhi/customer/company`, `/api/nidhi/customer/profile` gated by `getNidhiCustomerProfile()` (fail-closed `404` outside active local customer demo).
   - `lib/nidhi/customerWorkspace.ts`: Expanded capabilities to `{ viewDashboard: true, manageProfile: true, adminStaff: role === 'superadmin', adminCompany: role === 'superadmin' }`, keeping `productionFinancialExecution: false`.
   - `lib/nidhi/customerNavigation.ts`: Grouped permission-filtered navigation (`Main` -> Dashboard; `Management` -> Staff & Authority, Company & Branches for Superadmin only; `Account` -> Profile & Security).
2. **Hardened Services**:
   - `lib/nidhi/staffAdmin.ts`: Enforced `NIDHI_LAST_SUPERADMIN_FORBIDDEN` on role demotion and status deactivation; atomic session revocation (`revokeAllSessionsForUser` + `nidhi_session_revoked_at:<userId>`) on suspension, role/branch change, and explicit `revokeNidhiStaffSessions`; added `listNidhiStaffAuditLogs`.
   - `lib/nidhi/authority.ts`: Enforced `NIDHI_SELF_GRANT_FORBIDDEN` in `grantNidhiFinancialAuthority` alongside existing `NIDHI_AUTHORITY_DUAL_ROLE_CONFLICT` (Maker/Checker separation of duties).
   - `lib/nidhi/customerAdmin.ts`: Added `getNidhiCompanyAdminWorkspace`, `updateNidhiCompanyProfile` (audit-logged `nidhi_company_profile_updated`), `getNidhiOwnProfile`, `changeOwnNidhiPassword` (bcrypt verification, atomic session revocation, `nidhi_password_changed` audit), and `revokeOwnOtherSessions`.
3. **Customer APIs**:
   - `app/api/nidhi/customer/staff/route.ts`: Superadmin-only, same-origin + JSON guarded; strips `inviteCode` and `invitePath` from `inviteStaff`/`reissueInvite` responses; requires explicit branch IDs for financial authority grants.
   - `app/api/nidhi/customer/company/route.ts`: Superadmin-only company legal profile & branch provisioning (`createSandboxBranch`) + readiness gates.
   - `app/api/nidhi/customer/profile/route.ts`: Authenticated staff own-profile, password change, and session revocation.
4. **Shared UI Shell & 6-Locale Pages (`en`, `ta`, `hi`, `te`, `kn`, `ml`)**:
   - `app/nidhi/app/CustomerWorkspaceFrame.tsx` + `app/nidhi/app/page.tsx`: Extracted shared theme/shell/branch/language/theme-selector frame using CSS theme variables (`app/nidhi/app/customer.css`).
   - `app/nidhi/app/staff/{page.tsx,CustomerStaffClient.tsx}`: Search/role/status filtered directory, Invite Staff form, Financial Authority Grants form & table, inline role/branch/status/invite/session controls, and Audit Log table.
   - `app/nidhi/app/company/{page.tsx,CustomerCompanyClient.tsx}`: Legal company profile form, branches list & creation form, and Readiness & P1 Governance checklist showing production execution disabled.
   - `app/nidhi/app/profile/{page.tsx,CustomerProfileClient.tsx}`: Staff identity, branch/authority summary, password change form, and revoke-all-sessions control.

## Verified Security & Acceptance Coverage
- `npm run typecheck`: Pass (0 errors)
- `npm run i18n:check`: Pass (`en` 3150 keys complete across `ta`, `hi`, `te`, `kn`, `ml`; mobile 1703 blocks complete)
- `npm run play:policy:check`: Pass
- `npm run test:ci`: Pass (`test:calc-run` 185/185, `tests/nidhiGateA.test.ts` WP05 route/proxy fail-closed checks, `test:nidhi-gates`, `test:nidhi-journal`, `test:security`, `test:money-core`, `test:routing-core`)
- `npm run test:calc`: Pass (185/185)
- `npm run test:ci:nidhi`: Pass (19 Nidhi migrations, 0 Prisma drift, `20/20` ledger tests)
- `npm run test:ci:nidhi-dev2`: Pass (19 Nidhi migrations, 0 Prisma drift, `1/1` Dev2 scenario)
- `npm run test:ci:nidhi-browser`: Pass (19 Nidhi migrations, 0 Prisma drift, `1/1` Playwright + API E2E; `tests/e2e-business/nidhiBrowserApi.test.ts` verified non-superadmin `403` denial, self-service password change + stale session `403`, zero invite code leakage, `NIDHI_SELF_GRANT_FORBIDDEN`, `NIDHI_LAST_SUPERADMIN_FORBIDDEN`, grant/revoke/suspend lifecycle, company profile update with `productionFinancialExecution === false`, wrong-password rejection, and zero horizontal overflow at `1440px` and `390px` across `/nidhi/app/{staff,company,profile}`)

## Visual Evidence
- `docs/NidhiCore_V4/evidence/wp05-staff-experience/staff-1440.png`
- `docs/NidhiCore_V4/evidence/wp05-staff-experience/staff-390.png`
- `docs/NidhiCore_V4/evidence/wp05-staff-experience/company-1440.png`
- `docs/NidhiCore_V4/evidence/wp05-staff-experience/company-390.png`
- `docs/NidhiCore_V4/evidence/wp05-staff-experience/profile-1440.png`
- `docs/NidhiCore_V4/evidence/wp05-staff-experience/profile-390.png`

## Open Blockers & Release Status
- **MFA enrollment/TOTP UI & external SMTP delivery verification**: Existing `User` TOTP secret verification works at login (`lib/auth.ts`), while customer-facing TOTP enrollment UI and hosted SMTP/provider delivery remain gated on WP04/WP13 hosted UAT infrastructure.
- **Production:** **NO-GO**. Customer admin/auth readiness does not activate real-money financial execution or satisfy signed CA/CS/legal, banking/Tally, security, migration, and UAT sign-off gates (`13_TEST_RELEASE_AND_ACCEPTANCE.md`).
