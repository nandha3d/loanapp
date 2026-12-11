#!/usr/bin/env bash
# Run on the hosted demo VPS. All writes target a new, private Docker network.
set -euo pipefail
umask 077

: "${1:?Specify the previous Nidhi app image ID or tag}"
fixture="$(dirname "$(realpath "$0")")/nidhi-recovery-attachment.ts"
test -f "$fixture"
live_app=nidhicore-demo-app-1
live_db=nidhicore-demo-db-1
ops_image=nidhicore-demo-ops:latest
source_schema=nidhi_sandbox_rehearsal_source
target_schema=nidhi_sandbox_rehearsal_restore
app_image=$(docker inspect --format '{{.Image}}' "$live_app")
db_image=$(docker inspect --format '{{.Image}}' "$live_db")
rollback_image=$(docker image inspect --format '{{.Id}}' "$1")
test "$rollback_image" != "$app_image"
test "$(docker inspect --format '{{.Config.Image}}' "$live_app")" = nidhicore-demo-app
test "$(docker exec "$live_db" printenv MYSQL_DATABASE)" = nidhi_sandbox_hosted
docker image inspect "$ops_image" >/dev/null

run="nidhi-rehearsal-$(openssl rand -hex 6)"
db="$run-db"
app="$run-app"
work=$(mktemp -d)
cleanup() {
  docker rm -fv "$app" "$db" >/dev/null 2>&1 || true
  docker network rm "$run" >/dev/null 2>&1 || true
  rm -f -- "$work"/*
  rmdir -- "$work"
}
trap cleanup EXIT

erp_before=$(curl -fsS -o /dev/null -w '%{http_code}' https://app.zolofunds.com/login)
docker network create --internal "$run" >/dev/null
openssl rand -hex 32 >"$work/archive.key"
password=$(openssl rand -hex 24)
printf 'MYSQL_ROOT_PASSWORD=%s\nMYSQL_ROOT_HOST=%%\n' "$password" >"$work/mysql.env"
docker run -d --name "$db" --network "$run" --env-file "$work/mysql.env" "$db_image" >/dev/null
for _ in {1..60}; do
  if docker exec "$db" mysqladmin ping --protocol=tcp --silent >/dev/null 2>&1; then break; fi
  sleep 2
done
sql() {
  docker exec -i "$db" sh -c 'export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"; exec mysql -uroot --batch --skip-column-names --binary-mode "$@"' sh "$@"
}
dump() {
  docker exec "$1" sh -c 'export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"; exec mysqldump -uroot --single-transaction --quick --hex-blob --no-tablespaces --set-gtid-purged=OFF "$1"' sh "$2"
}
sql -e "CREATE DATABASE $source_schema; CREATE DATABASE $target_schema;"
dump "$live_db" nidhi_sandbox_hosted | sql "$source_schema"
test "$(sql "$source_schema" -e 'SELECT COUNT(*) > 0 FROM nidhi_financial_events;')" = 1
test "$(sql "$source_schema" -e 'SELECT COUNT(*) >= 2 FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA = DATABASE();')" = 1
docker inspect --format '{{range .Config.Env}}{{println .}}{{end}}' "$live_app" |
  grep -E '^(DEPLOYMENT_EDITION|NIDHI_ENVIRONMENT|NIDHI_CUSTOMER_WORKSPACE|NIDHI_TENANT_ID|NIDHI_HOSTED_ORIGIN|NIDHI_ORIGIN|AUTH_SECRET|NEXTAUTH_SECRET|AUTH_URL|NEXTAUTH_URL|AUTH_TRUST_HOST|MOBILE_JWT_SECRET|PII_ENCRYPTION_KEY|NIDHI_HEALTH_TOKEN|NIDHI_SANDBOX_LEDGER_MATRIX_SHA256)=' >"$work/app.env"

run_fixture() {
  docker run --rm --network "$run" --env-file "$work/app.env" \
    -e "DATABASE_URL=mysql://root:$password@$db:3306/$1" -e "NIDHI_HOSTED_DB_HOST_ALLOWLIST=$db" \
    -e NIDHI_DEMO_MODE=interactive \
    -v "$fixture:/app/scripts/nidhi-recovery-attachment.ts:ro" "$ops_image" \
    ./node_modules/.bin/tsx scripts/nidhi-recovery-attachment.ts "$2"
}
run_fixture "$source_schema" seed >&2

fingerprint() {
  local table
  for table in nidhi_financial_events journal_entries journal_lines bank_statement_lines nidhi_collection_receipts nidhi_collection_receipt_items nidhi_encrypted_evidence nidhi_nominee_proofs; do
    printf '%s\n' "$table"
    sql "$1" -e "SELECT * FROM $table ORDER BY id;"
  done
  sql "$1" -e "SELECT TRIGGER_NAME, EVENT_MANIPULATION, EVENT_OBJECT_TABLE, ACTION_TIMING, ACTION_STATEMENT FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA = DATABASE() ORDER BY TRIGGER_NAME;"
}
start_app() {
  docker run -d --name "$app" --network "$run" --env-file "$work/app.env" \
    -e "DATABASE_URL=mysql://root:$password@$db:3306/$target_schema" -e "NIDHI_HOSTED_DB_HOST_ALLOWLIST=$db" \
    -e NIDHI_DEMO_MODE=read_only -e HOSTNAME=0.0.0.0 "$1" >/dev/null
}
wait_app() {
  local attempt
  for attempt in {1..60}; do
    if docker exec "$app" node -e '
      (async () => {
        const origin = "http://127.0.0.1:3000";
        const health = await fetch(origin + "/api/health", { headers: { "x-nidhi-health-token": process.env.NIDHI_HEALTH_TOKEN } });
        const data = await health.json();
        if (!health.ok || data.db !== "connected" || data.demoMode !== "read_only" || !data.productionExecutionDisabled) process.exit(1);
        const http = require("node:http");
        const { host } = new URL(process.env.NIDHI_HOSTED_ORIGIN);
        for (const path of ["/nidhi/login", "/nidhi/member/login"]) {
          const status = await new Promise((resolve, reject) => {
            http.get({ hostname: "127.0.0.1", port: 3000, path,
              headers: { Host: host, "X-Forwarded-Host": host, "X-Forwarded-Proto": "https" } },
              (response) => { response.resume(); resolve(response.statusCode); }).on("error", reject);
          });
          if (status !== 200) process.exit(1);
        }
      })().catch(() => process.exit(1));'; then return; fi
    sleep 2
  done
  return 1
}
marker() {
  sql "$source_schema" -e "INSERT INTO app_settings (id, tenant_id, \`key\`, value, \`group\`, created_at, updated_at)
    SELECT UUID(), id, '$1', '1', 'nidhi_restore_drill', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3) FROM tenants;"
}

snapshot_utc=$(date -u +%FT%TZ)
marker recovery_last_durable
durable_ms=$(date +%s%3N)
dump "$db" "$source_schema" |
  gzip |
  openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -pass "file:$work/archive.key" -out "$work/backup.sql.gz.enc"
(cd "$work" && sha256sum backup.sql.gz.enc >backup.sha256 && sha256sum -c --status backup.sha256)
source_hash=$(fingerprint "$source_schema" | sha256sum | cut -d' ' -f1)
marker recovery_after_snapshot
loss_ms=$(date +%s%3N)
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass "file:$work/archive.key" -in "$work/backup.sql.gz.enc" |
  gzip -dc | sql "$target_schema"
restored_hash=$(fingerprint "$target_schema" | sha256sum | cut -d' ' -f1)
test "$restored_hash" = "$source_hash"
test "$(sql "$target_schema" -e "SELECT COUNT(*) FROM app_settings WHERE \`key\` = 'recovery_last_durable';")" = 1
test "$(sql "$target_schema" -e "SELECT COUNT(*) FROM app_settings WHERE \`key\` = 'recovery_after_snapshot';")" = 0
start_app "$app_image"
wait_app
attachment_hash=$(run_fixture "$target_schema" verify | tail -n1)
[[ "$attachment_hash" =~ ^[0-9a-f]{64}$ ]]
recovered_ms=$(date +%s%3N)
docker rm -f "$app" >/dev/null
start_app "$rollback_image"
wait_app
test "$(fingerprint "$target_schema" | sha256sum | cut -d' ' -f1)" = "$source_hash"
test "$(curl -fsS -o /dev/null -w '%{http_code}' https://app.zolofunds.com/login)" = "$erp_before"
test "$(docker inspect --format '{{.Image}}' "$live_app")" = "$app_image"
printf '%s\n' "snapshotUtc=$snapshot_utc" "rpoMs=$((loss_ms-durable_ms))" "rtoMs=$((recovered_ms-loss_ms))" \
  "backupSha256=$(cut -d' ' -f1 "$work/backup.sha256")" \
  "sourceLedgerAndEvidenceSha256=$source_hash" "restoredLedgerAndEvidenceSha256=$restored_hash" \
  "attachmentSha256=$attachment_hash" "hostedAppImage=$app_image" "rollbackAppImage=$rollback_image" \
  "erpStatusBeforeAndAfter=$erp_before" 'status=VERIFIED_ISOLATED_HOSTED_REHEARSAL'
