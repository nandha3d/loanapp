@echo off
setlocal enabledelayedexpansion

REM ============================================================================
REM NidhiCore Finance ??? Isolated Sandbox VPS Deploy Script (nidhi.zolofunds.com)
REM Target: Hostinger VPS 187.127.177.121 (/opt/nidhicore-demo)
REM Compose project: nidhicore-demo (127.0.0.1:3100 behind host Nginx)
REM ============================================================================

if "%VPS_HOST%"=="" set "VPS_HOST=root@187.127.177.121"
if "%BRANCH%"=="" set "BRANCH=integration/nidhi-v4-customer-product"
if "%REMOTE_DIR%"=="" set "REMOTE_DIR=/opt/nidhicore-demo"

echo [1/4] Pushing %BRANCH% to origin...
git push origin %BRANCH%
if errorlevel 1 (
  echo ERROR: git push failed.
  exit /b 1
)

echo [2/4] Pulling latest %BRANCH% and building Docker images on %VPS_HOST%...
ssh -o BatchMode=yes -o ConnectTimeout=15 -o ServerAliveInterval=30 -o ServerAliveCountMax=20 %VPS_HOST% "set -e; cd %REMOTE_DIR%; git fetch origin %BRANCH%; git checkout %BRANCH%; git reset --hard origin/%BRANCH%; docker compose --project-name nidhicore-demo --env-file .env.hosted-demo -f docker-compose.vps-nginx.yml --profile ops build app ops"
if errorlevel 1 (
  echo ERROR: Remote build failed.
  exit /b 1
)

echo [3/4] Starting DB, seeding synthetic demo dataset, and restarting app...
ssh -o BatchMode=yes -o ConnectTimeout=15 -o ServerAliveInterval=30 -o ServerAliveCountMax=20 %VPS_HOST% "set -e; cd %REMOTE_DIR%; dc() { docker compose --project-name nidhicore-demo --env-file .env.hosted-demo -f docker-compose.vps-nginx.yml \"$@\"; }; dc up -d --wait db; dc --profile ops run --rm -T -e NIDHI_DEMO_MODE=interactive ops npm run nidhi:seed-hosted-demo; dc up -d --wait app"
if errorlevel 1 (
  echo ERROR: Remote seed or app startup failed.
  exit /b 1
)

echo [4/4] Verifying health and public HTTPS endpoint...
ssh -o BatchMode=yes -o ConnectTimeout=15 %VPS_HOST% "set -e; cd %REMOTE_DIR%; dc() { docker compose --project-name nidhicore-demo --env-file .env.hosted-demo -f docker-compose.vps-nginx.yml \"$@\"; }; dc exec -T app node -e 'fetch(\"http://127.0.0.1:3000/api/health\",{headers:{\"x-nidhi-health-token\":process.env.NIDHI_HEALTH_TOKEN}}).then(async r=>{if(!r.ok)process.exit(1);console.log(await r.json())})'; curl -s -o /dev/null -w 'HTTPS_LOGIN_HTTP_CODE=%%{http_code}\n' https://nidhi.zolofunds.com/nidhi/login"
if errorlevel 1 (
  echo ERROR: Health verification failed.
  exit /b 1
)

echo Deploy complete: https://nidhi.zolofunds.com
endlocal

