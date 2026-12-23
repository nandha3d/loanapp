$ErrorActionPreference = 'Continue'
$outDir = "qa-verification/nidhicore-full-audit/20261222-3f300b7/01-environment-and-baseline/ci"
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$envLine = (Get-Content .env.local | Select-String '^DATABASE_URL=' | Select-Object -First 1).Line
$rawUrl = $envLine -replace '^DATABASE_URL=','' -replace '^"','' -replace '"$',''
$u = [Uri]$rawUrl
$userPass = $u.UserInfo -split ':',2
$env:MYSQL_PWD = [Uri]::UnescapeDataString($userPass[1])
$mysql = "C:\ProgramData\envkit\services\mysql\8.4.4\bin\mysql.exe"
$env:NIDHI_SKIP_PRISMA_GENERATE = "1"

# Prioritize non-browser Nidhi CI suites
$suites = @(
  @{ name = "nidhi-wp29"; env = "NIDHI_WP29_TEST_DATABASE_URL" },
  @{ name = "nidhi-phase1"; env = "NIDHI_PHASE1_TEST_DATABASE_URL" },
  @{ name = "nidhi-phase2"; env = "NIDHI_PHASE2_TEST_DATABASE_URL" },
  @{ name = "nidhi-phase3"; env = "NIDHI_PHASE3_TEST_DATABASE_URL" },
  @{ name = "nidhi-phase4"; env = "NIDHI_PHASE4_TEST_DATABASE_URL" },
  @{ name = "nidhi-phase4-delta63"; env = "NIDHI_PHASE4_DELTA63_TEST_DATABASE_URL" },
  @{ name = "nidhi-sandbox"; env = "NIDHI_SANDBOX_TEST_DATABASE_URL" },
  @{ name = "nidhi-phase5"; env = "NIDHI_PHASE5_TEST_DATABASE_URL" },
  @{ name = "nidhi-wp15"; env = "NIDHI_WP15_TEST_DATABASE_URL" },
  @{ name = "nidhi-wp17"; env = "NIDHI_WP17_TEST_DATABASE_URL" },
  @{ name = "nidhi-wp18"; env = "NIDHI_WP18_TEST_DATABASE_URL" },
  @{ name = "nidhi-wp19"; env = "NIDHI_WP19_TEST_DATABASE_URL" },
  @{ name = "nidhi-wp20"; env = "NIDHI_WP20_TEST_DATABASE_URL" },
  @{ name = "nidhi-wp21"; env = "NIDHI_WP21_TEST_DATABASE_URL" },
  @{ name = "nidhi-wp22"; env = "NIDHI_WP22_TEST_DATABASE_URL" },
  @{ name = "nidhi-wp23"; env = "NIDHI_WP23_TEST_DATABASE_URL" },
  @{ name = "nidhi-deposits"; env = "NIDHI_DEPOSITS_TEST_DATABASE_URL" }
)

$summary = @()
$idx = 0
foreach ($s in $suites) {
  $idx++
  $db = "nidhi_sandbox_audit_ci_$idx"
  $url = $rawUrl -replace '/nidhi_sandbox_local', "/$db"
  & $mysql -h $u.Host -P $u.Port -u $userPass[0] -e "DROP DATABASE IF EXISTS $db; CREATE DATABASE $db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
  $env:NIDHI_LEDGER_TEST_DATABASE_URL = $url
  Set-Item -Path "Env:$($s.env)" -Value $url
  $log = "$outDir/$($s.name).log"
  $sw = [System.Diagnostics.Stopwatch]::StartNew()
  cmd /c "npm.cmd run test:ci:$($s.name)" > $log 2>&1
  $code = $LASTEXITCODE
  $sw.Stop()
  & $mysql -h $u.Host -P $u.Port -u $userPass[0] -e "DROP DATABASE IF EXISTS $db;"
  $entry = [ordered]@{
    suite = "test:ci:$($s.name)"
    exitCode = $code
    durationSec = [math]::Round($sw.Elapsed.TotalSeconds, 1)
    status = if ($code -eq 0) { "PASS" } else { "FAIL" }
    log = "01-environment-and-baseline/ci/$($s.name).log"
  }
  $summary += $entry
  $summary | ConvertTo-Json -Depth 4 | Set-Content "$outDir/ci_summary.json"
  Write-Output ("[{0}/{1}] {2} => {3} ({4}s)" -f $idx, $suites.Count, $entry.suite, $entry.status, $entry.durationSec)
}
Write-Output "CI_RUNNER_DONE"
