# Google Play Store Submission Pack — ZoloFund Unified Staff Build

> **Applies strictly to:** Unified Staff Play Build (`PLAY_RELEASE=true`, `com.zolofund.app`)  
> **Do NOT use `docs/PLAY_STORE_SUBMISSION.md`** (that file describes the legacy v1 micro-lending APK with GPS/camera/voice/offline writes, all excluded here).  
> **Gate status:** Complete **G0–G4** before populating Play Console forms or uploading any AAB.

---

## 1. Store Listing (Generate Screenshots Strictly From Signed AAB + Synthetic Data)

| Field | Value |
|---|---|
| **App Title (≤30 chars)** | `ZoloFund – Finance ERP` |
| **Short Description (≤80 chars)** | `Finance operations for staff at approved organisations` |
| **Category / Tags** | `Business` · `Productivity` |
| **Countries (v1)** | `India` |
| **Contact Email** | `support@zolofunds.com` |
| **Website** | `https://zolofunds.com` |
| **Privacy Policy URL** | `https://zolofunds.com/privacy` |

### Full Description Template (Include Only G0-Approved Modules)

```text
ZoloFund – Finance ERP is a read-only business operations companion for authorised staff of verified organisations using Zolo Funds.

Strictly for internal staff use:
• Does NOT offer, arrange, advertise, or disburse personal loans to consumers
• Does NOT provide borrower login, public signup, credit bureau/KYC checks, or billing checkout
• Access is restricted to active staff provisioned by an approved organisation administrator

Included Read-Only Operations (list only G0-approved modules):
• Organisation sign-in (with TOTP 2FA where configured)
• Branch and approved module workspace switching
• Bounded read-only review of approved portfolio, schedule, and recorded payment views
• Multi-language support (English, Tamil, Hindi, Telugu, Kannada, Malayalam) and dark mode

Privacy & Security:
• Zero location, camera, microphone, contacts, SMS, call-log, or media/storage permissions
• Short-lived memory-only staff sessions; TLS encryption in transit
• Privacy Policy: https://zolofunds.com/privacy
• Account Deletion: https://zolofunds.com/delete-account
```

### Visual Assets Checklist (5.1)
- [ ] High-res icon: `512 × 512 px` PNG
- [ ] Feature graphic: `1024 × 500 px` PNG/JPEG
- [ ] Phone screenshots (`1080 × 1920+`, minimum 4, captured from the signed `PLAY_RELEASE=true` AAB with synthetic data):
  1. Organisation Sign-In screen
  2. Workspace / Branch Selector screen
  3. Approved Module Read-Only View
  4. Profile / Privacy / Delete-Account screen

---

## 2. App Content Declarations (5.2)

- **Privacy Policy:** `https://zolofunds.com/privacy`
- **Ads:** `No`
- **Target Audience:** `18 and over only`
- **Content Rating (IARC):** `Utility, Productivity, Communication or Other` → `Everyone / 3+` (answer `No` to violence, gambling, user-generated content, location sharing)
- **News / Government / Health:** `No` / `No` / `No`
- **Financial Features Declaration:**
  - Declare strictly per **G0.1** legal classification (B2B staff-only servicing software; **NOT** "Personal loans").
  - Keep on hand for Google Play verification: Udyam Certificate `UDYAM-TN-07-0135439`, business address proof (`155, Animazon, Narayana Valasu, Nasiyanur Road, Erode - 638011, Tamil Nadu`), and `https://zolofunds.com/terms`.
- **Data Safety (Verify 1:1 Against G2.4 Signed-AAB Traffic Capture):**
  - Data encrypted in transit: `Yes`
  - Account deletion URL: `https://zolofunds.com/delete-account`
  - Only declare data types actually observed in signed-AAB payloads (staff login credentials / TOTP sent to `https://app.zolofunds.com/api/v1/play`; read-only organisation/portfolio display). **Do not** declare location, photos, contacts, microphone, KYC IDs, or push tokens unless verified present in the final AAB.
- **Permissions:** Manifest contains only `INTERNET` and `ACCESS_NETWORK_STATE` (no sensitive runtime permission forms required).

---

## 3. Reviewer Demo Tenant & App Access Instructions (5.3)

1. Provision a dedicated synthetic demo tenant (never production data) with `play_staff_enabled = true` and verified module records in `/admin/play-verification`.
2. Create disposable reviewer accounts covering every approved workspace/branch and one restricted-role account (e.g., `agent` on `chitfunds` or unassigned branch).
3. Enter in Play Console **App Content → App Access**:
   - Synthetic Organisation ID: `<SYNTHETIC_TENANT_SLUG>`
   - Staff credentials + approved test-only MFA code arrangement (do not weaken production MFA)
   - Steps to test:
     1. Sign in with the synthetic Organisation ID and reviewer credentials.
     2. Switch between approved workspaces and branches.
     3. Open sample read-only records in each approved module.
     4. Sign in with the restricted-role account to verify neutral unavailable / access boundaries.
     5. Open **Profile → Privacy → Request account deletion** to verify the deletion workflow.

---

## 4. Operations, Alerting & Kill-Switch Runbook (G6.2)

### Alert Thresholds (Staging Baseline Required Before Launch)
- **Sign-in error rate** (`/api/v1/play/auth/login` 401/429/5xx): alert on sustained spike above baseline
- **Workspace / scope denials** (`/api/v1/play/workspaces`, `/api/v1/play/portfolio` 403): alert on spike
- **API p95 latency**: alert if > staging baseline + 50%
- **Android crashes & ANRs**: Play Console Android Vitals below bad-behavior threshold
- **Telemetry hygiene**: Never log `Authorization` headers, `play_staff_*` tokens, passwords, TOTP codes, or customer PII.

### Emergency Kill Switches & Rollback
1. **Global instant disable:** `PLAY_STAFF_ENABLED=false` (immediately blocks all `/api/v1/play/*` session usage).
2. **Tenant opt-out:** Set `AppSetting` `play_staff_enabled=false` for the affected tenant.
3. **Single-module suspension:** Suspend the module via `/admin/play-verification` (`POST /api/admin/play-staff-verification/{module}` with `action: "suspend"`).
4. **Session purge maintenance:** Schedule `GET /api/cron/play-session-purge` with `Authorization: Bearer $CRON_SECRET` daily (retains `PLAY_SESSION_RETENTION_DAYS`, default 7 days).
5. **Release blockers (immediate halt):** Cross-tenant/cross-branch/cross-module data exposure, unexpected PII leak, or unauthorized write path.
