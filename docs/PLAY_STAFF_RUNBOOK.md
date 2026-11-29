# ZoloFund Play staff release runbook

Use the [release evidence](Google%20implementation/PLAY_STAFF_Release_Evidence.md)
for gate status and outstanding work. The target package is
`com.zolofund.app`. The existing web and non-Play distribution use their
normal deployment and authentication paths.

## Stage the backend

1. Record the baseline, deployed schema and client versions. Review the
   additive `20261128101500_add_play_staff_access` SQL with the DBA. It creates
   two empty tables and has no existing-row backfill. Verify a staged backup
   restore and compare generated DDL with the migration.
2. Apply the reviewed migration on staging. Production deployment currently
   uses schema push and a stale migration history. Follow the approved DBA
   procedure for production instead of running a destructive reconciliation
   from this runbook.
3. Deploy with `PLAY_STAFF_ENABLED` unset. Check health and run normal web and
   existing mobile regression using synthetic accounts. The database additions
   can stay in place during a compatible application rollback.
4. After approval, deploy the same reviewed policy version to the server and
   app. Set `PLAY_STAFF_ENABLED=true` only in the intended environment. Set
   AppSetting `play_staff_enabled=true` only for verified pilot tenants.
   Reviewers are explicitly assigned by user ID through
   `PLAY_STAFF_REVIEWER_IDS`. The reviewers must hold an active superadmin
   account in the tenant. Production and staging must use separate demo
   identities and data.
   Use a clean test emulator for an internal debug install with
   `flutter run --dart-define=PLAY_STAFF_INTERNAL=true --dart-define=PLAY_STAFF_STAGING_API=https://your-staging-host/api/v1/play`.
   The internal profile cannot generate a release variant. Use the approved
   policy on staging to validate positive access.
5. Tenant superadmins use `/admin/play-verification` (backed by
   `/api/admin/play-staff-verification/{module}` and opaque controlled evidence
   uploads at `/api/admin/play-staff-verification/evidence`) to read the current
   revision and submit evidence metadata. An independently authorised reviewer
   approves or rejects the pending revision and can suspend a verified
   revision. Approval requires a future expiry and a subset of the release
   grants. Review expiration and suspension with the tenant administrator.
   Schedule `GET /api/cron/play-session-purge` (with `CRON_SECRET`) to delete
   expired/revoked Play session rows past `PLAY_SESSION_RETENTION_DAYS` (default
   7 days). Completing a staff deletion request in `/admin/deletion-requests`
   automatically revokes active `play_staff_sessions`, `mobile_refresh_tokens`,
   and device tokens.

## Validate and sign

1. Record product, legal, security, QA and release owner approval references.
   Update the versioned capability policy after review. Regenerate Dart with
   `npm run play:policy`. Run `npm run play:policy:check` and
   `npm run play:policy:release`. The release command fails while the grant
   matrix is empty or approval evidence is absent.
2. Verify organisation and package ownership, Play App Signing continuity,
   and the expected upload certificate. Confirm version code across every
   Play track. Configure `google-play` with required reviewers and trusted-ref
   deployment restrictions. Set `PLAY_SIGNOFF_EVIDENCE`,
   `PLAY_UPLOAD_CERT_SHA256`, `LAST_PLAY_VERSION_CODE`, and the approved
   bundletool checksum `BUNDLETOOL_SHA256` in that environment. Put the four
   existing `ANDROID_KEYSTORE_*`/`ANDROID_KEY_*` credentials in the protected
   environment.
3. Dispatch *Build Android APK* on `merged-all-branches` with `play_bundle`
   and a verified higher `play_version_code`. The protected job builds the
   AAB and retains the manifest, artifact SHA-256 and validation metadata.
   Match the stored artifact hash with the AAB selected for any Console
   action. Keep the upload key out of logs, repository files and artifacts.
4. Inspect the final SDK list, permissions, transports and Play device
   compatibility. Test a clean install and upgrade across supported Android
   versions, including a real 16 KB environment. Run release-signed Firebase,
   deep-link and permission checks for any facility actually present.

## Prepare review and pilot

Use isolated synthetic tenant records and provision staff accounts for each
approved workspace, branch and role. Use sandbox integrations where
applicable. Enter disposable reviewer instructions and credentials in App
access. Protect reviewer access through the approved test-only MFA
arrangement and leave production MFA intact. Reviewer instructions must work
on a fresh install for every function in the declarations.

Review public privacy, security, terms, refund and account deletion pages
against the actual release. Exercise staff deletion from the app and public
page. In staging, track the request through identity verification, session
revocation, eligible data deletion, legal retention and notification.

Complete the organisation verification, India distribution, actual category
and financial declarations, Data safety, permission forms, contact details,
ads and content rating. Take screenshots of the actual release populated
with synthetic data. Validate the signed bundle on internal and closed
tracks, recording feedback and the pre-launch report. Track Console
requirements and review decisions with the release signoff. Only the release
owner submits or publishes after the mandatory gates pass.

## Monitor and roll back

Define staging baselines for sign-in error rate, workspace denials, API
latency, client crashes and ANRs. Assign on-call and support owners, alert
thresholds, escalation channels and an incident severity policy before
launch. Escalate any cross-scope exposure, double posting or incorrect
settlement as a release blocker. Restrict diagnostics and exclude passwords,
tokens, customer identifiers and financial record details.

For a Play incident, halt track expansion and set `PLAY_STAFF_ENABLED=false`
or remove the affected tenant's opt-in. Suspend a verification to remove one
vertical. Reconcile queued work from existing legacy distributions using
their established procedure. The Play profile has no offline writes.
Preserve financial records and use the approved accounting reversal process
for corrections. If necessary, roll back compatible backend code with the
additive tables in place. A replacement Android bundle needs a higher
version code. Re-run the gates and record owner signoff before resuming.
