# NidhiCore Finance — Isolated Sandbox Deployment Runbook

## Target Environment
- **Hostinger VPS ID:** `1731573` (`srv1731573.hstgr.cloud`)
- **Public IPv4:** `187.127.177.121`
- **OS Template:** Ubuntu 24.04 (`KVM 1`, `4 GB RAM`, `51.2 GB Disk`)
- **Branch:** `integration/nidhi-v4-customer-product` (`Dockerfile`, `docker-compose.hosted-demo.yml`, `deploy/Caddyfile.hosted-demo`)

## Sandbox Isolation & Security Controls (Mandatory)
- `NIDHI_EDITION=nidhi`
- `NIDHI_RUNTIME_MODE=sandbox`
- `NIDHI_HOST_PROFILE=hosted_demo`
- `NIDHI_DB_ALLOWLIST=nidhi_sandbox_`
- `NIDHI_CUSTOMER_UI_ENABLED=true`
- `productionExecutionDisabled: true` (real-money adapters, external bank payouts, and `/api/cron/*` remain fail-closed)

## Deployment Steps (Run on VPS After Explicit Approval)
1. Clone `https://github.com/nandha3d/loanapp.git` (`integration/nidhi-v4-customer-product`) to `/opt/nidhicore-demo`.
2. Generate high-entropy secrets in `/opt/nidhicore-demo/.env.hosted-demo` (`AUTH_SECRET`, `NIDHI_SANDBOX_TOKEN_SECRET`, `NIDHI_HEALTH_TOKEN`, MariaDB root/app password, `NIDHI_ALLOWED_HOST`, `NIDHI_ALLOWED_ORIGIN`).
3. Build & start containers:
   `docker compose -f docker-compose.hosted-demo.yml --env-file .env.hosted-demo up -d --build`
4. Apply the 21 additive Prisma migrations on the isolated `nidhi_sandbox_hosted` schema and seed deterministic demo data:
   `docker compose -f docker-compose.hosted-demo.yml exec app npm run nidhi:seed-hosted-demo -- --reset`
5. Generate individual expiring client invite links / demo credentials:
   `docker compose -f docker-compose.hosted-demo.yml exec app npm run nidhi:invite-hosted-demo`
6. Verify `/api/health` (with `x-nidhi-health-token`), `/nidhi/login`, `/nidhi/app`, `/nidhi/member/login`, and confirm fail-closed `404`/`403` on non-Nidhi/engineering routes.

## Rollback Procedure
1. Tag previous image before every deploy (`docker tag nidhicore-demo:latest nidhicore-demo:rollback`).
2. Take pre-deploy MariaDB dump (`mysqldump nidhi_sandbox_hosted > backup-predeploy.sql`).
3. On regression: `docker compose -f docker-compose.hosted-demo.yml stop app`, re-tag `rollback`, restore SQL dump if needed, and restart `app`.
