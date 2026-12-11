# NidhiCore Finance hosted demo runbook

The target is Hostinger VPS 1731573 and `https://nidhi.zolofunds.com`. Obtain explicit owner approval before changing the VPS, its Nginx configuration or DNS. Apply only to a release commit that passes [the release gates](FINAL_GO_NO_GO.md).

## Prepare a side-by-side deployment

- Check that loopback port 3100 is free and record the health of the existing ZoloFunds site, Nginx configuration and database. Use checkout directory `/opt/nidhicore-demo`, Compose project `nidhicore-demo` and a dedicated MySQL volume. The `db` service has no host port. The `app` service binds `127.0.0.1:3100`.
- Protect `.env.hosted-demo` with owner-only permissions. Set `NIDHI_TENANT_ID`, `NIDHI_HOSTED_ORIGIN=https://nidhi.zolofunds.com`, `NIDHI_DEMO_MODE=read_only`, `NIDHI_DB_NAME=nidhi_sandbox_hosted`, `NIDHI_DB_USER`, `NIDHI_DB_PASSWORD`, `NIDHI_DB_ROOT_PASSWORD`, `AUTH_SECRET`, `MOBILE_JWT_SECRET`, `PII_ENCRYPTION_KEY` and `NIDHI_HEALTH_TOKEN`. Set `NIDHI_SANDBOX_LEDGER_MATRIX_SHA256` to the independently reviewed synthetic matrix digest before seeding. Generate independent secrets and use URL-safe characters for the database password because Compose inserts it into `DATABASE_URL`. Compose supplies the sandbox edition, exact origin aliases and database host allowlist.
- Check out the approved release SHA. The bootstrap verifies the pinned baseline SHA-256, applies the 23 Nidhi SQL migrations and checks Prisma drift and ledger triggers. The full legacy `prisma migrate deploy` chain failed on pristine MySQL 8.4.4 at `20260926000000_scope_premium_gl_journals`. The dedicated bootstrap requires an empty Nidhi schema. Existing schema upgrades need a reviewed migration sequence and a verified backup. Preserve the document encryption key in the deployment's secret store and test nominee proof retrieval during recovery.

```bash
cd /opt/nidhicore-demo
umask 077
mkdir -p .ops
git show 0c1a856961597d55fd136bc0b8cdef707f36ddd5:prisma/schema.prisma > .ops/nidhi-baseline.prisma
set -a
. ./.env.hosted-demo
set +a
dc() { docker compose --project-name nidhicore-demo --env-file .env.hosted-demo -f docker-compose.vps-nginx.yml "$@"; }
dc --profile ops build app ops
dc up -d --wait db
dc --profile ops run --rm -T \
  -v "$PWD/.ops/nidhi-baseline.prisma:/nidhi-baseline.prisma:ro" ops \
  ./node_modules/.bin/tsx scripts/bootstrap-nidhi-hosted-schema.ts \
  --baseline=/nidhi-baseline.prisma --confirm-tenant="$NIDHI_TENANT_ID"

# Seed synthetic fixtures before the app starts. This setting affects only the ops process.
dc --profile ops run --rm -T -e NIDHI_DEMO_MODE=interactive ops npm run nidhi:seed-hosted-demo
dc up -d --wait app
dc exec -T app node -e 'fetch("http://127.0.0.1:3000/api/health",{headers:{"x-nidhi-health-token":process.env.NIDHI_HEALTH_TOKEN}}).then(async r=>{if(!r.ok)process.exit(1);console.log(await r.json())})'
```

For a destructive refresh of a disposable demo, stop only the Nidhi app and validate an independent backup. The seed reset requires `--reset --confirm-tenant="$NIDHI_TENANT_ID"`. It refuses mismatched confirmation and schemas with additional tenants. Keep the existing ZoloFunds project and its volumes out of these commands.

## Verify Nginx, HTTPS and access

After owner approval, add only [the Nidhi vhost](../../../deploy/nginx.nidhi.zolofunds.com.conf), validate with `nginx -t` and configure a publicly trusted certificate for the Nidhi hostname. Redirect HTTP to HTTPS. Preserve the existing sites and verify that ZoloFunds stays healthy after reload.

- Verify the public TLS certificate, HTTPS redirect, read-only profile and `productionExecutionDisabled: true` health response using the private health token. Confirm anonymous access cannot inspect health or staff data. Check `/nidhi/login`, `/nidhi/member/login` and denied engineering, posting, cron and webhook routes.
- Perform signed-in staff and member read-only checks and record denied mutation responses. Issue named access using [the credentials guide](DEMO_CREDENTIALS_GUIDE.md).
- Member account activity downloads default off. For an approved synthetic statement scenario, set the tenant's `nidhi_member_statement_download_enabled` feature setting to `1`. Verify that each download uses the demo watermark, only includes activity for the session's own account, and is unavailable after logout.
- Enable interactive mode only after written acceptance for the synthetic sandbox. Keep live financial execution disabled. The separate member loan collection flag stays off until the simulated channel is accepted.
- On 11 December 2026 the workspace owner confirmed `interactive` for the hosted synthetic demo. Staff and member sign-in returned HTTPS 200 and the running application reported `NIDHI_DEMO_MODE=interactive`. This decision applies to the current synthetic client handover.

## Maintained antivirus

Provision the optional `antivirus` profile on a host with sufficient memory for signature loading and reloads. Set `NIDHI_CLAMD_HOST=clamd` and `NIDHI_CLAMD_REQUIRED=1` in the app environment. On first provisioning run `dc --profile antivirus run --rm --no-deps clamd freshclam --stdout` to refresh the bundled definitions before the daemon enforces the signature age limit. Start the service with `dc --profile antivirus up -d clamd` and wait for readiness before recreating the app. The Compose service keeps the ClamAV socket on the private Docker network and persists the signature database. [ClamAV container deployment guide](https://docs.clamav.net/manual/Installing/Docker.html)

Before using real documents, exercise a clean synthetic upload, a harmless EICAR test file and an unavailable-scanner case. Verify rejected files have no evidence row and that valid bytes still download for a scoped reviewer. Monitor signature age and daemon health. Keep the scanner's unauthenticated TCP listener private. [ClamD protocol and connection security](https://docs.clamav.net/manual/Usage/ClamdProtocol.html)

On 11 December 2026 the application client accepted clean synthetic bytes and received `Eicar-Test-Signature` from ClamAV 1.5.5, definitions 28208, in a disposable Docker network on the VPS. The local required-scanner tests rejected absent, incomplete and unavailable responses. The scanner profile is pending deployment to the hosted app.

## Recovery and rollback

Record the last approved image digest and compatible configuration. Quiesce the Nidhi app before the backup. Encrypt the backup and verify its SHA-256. Restore into a disposable schema and compare the independent ledger and trigger fingerprints. See [the defect register](WP25_FINAL_DEFECT_REGISTER.md) for the local drill.

On rollback, stop only the Nidhi app. Restore into a fresh isolated schema if data rollback is required. Verify ledger totals, checksums, access and read-only HTTPS before switching the app to the validated backup. Record actual RPO and RTO, cutover times and proof that ZoloFunds stayed healthy.

For an isolated rehearsal using the hosted synthetic snapshot, run `bash scripts/rehearse-nidhi-hosted-restore.sh <previous-image>` with the fixture script beside it. It creates a private disposable MySQL instance and application containers. It encrypts the rehearsal archive, verifies the source and restored fingerprints, retrieves a synthetic encrypted attachment using the scoped application service and starts the previous app image against the recovered database. Record the emitted evidence and compare it with signed recovery targets when available.
