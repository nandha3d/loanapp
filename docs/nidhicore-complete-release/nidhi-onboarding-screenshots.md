# Capture NidhiCore customer onboarding screens

From the repository root, run the command below with Playwright CLI 0.1.26 and a local MySQL instance available. The MySQL account needs permission to create and remove a disposable database. Set `NIDHI_SCREENSHOT_MYSQL_URL` to a loopback MySQL connection if the local repository profile is unavailable. The command uses `DATABASE_URL` from an existing environment or `.env.local` when the capture-specific variable is absent.

```powershell
npm run nidhi:onboarding-screenshots -- --output test-results/nidhi-onboarding-review
```

Use a new output directory for each run. The command creates a disposable sandbox, applies the Nidhi migrations, seeds synthetic records, and starts a loopback Next.js server. Playwright CLI runs the screen plan once with separate Maker, Checker, Teller and read-only Viewer sessions. The command removes its sandbox schema and closes its browser and server when it finishes.

Open `index.html` in the output directory to look through the captures. `manifest.json` records the PRD ID, role, route, workflow state, evidence check and PNG digest for each screen. The five phases contain 14, 18, 18, 28 and 24 contracts. A failed screen assertion records a blocker and makes the command exit with status 1. Review those entries before sharing the screenshots with a customer.

The capture fixture includes independent reviews, funded deposits, an issued certificate, an open teller shift, a savings hold and a sandbox timeout/reconciliation scenario. Release images show the sandbox decision and its actual outstanding prerequisites. Published or posted statuses come from the same services the workspace uses.

The December 17, 2026 run captured all 102 screen contracts at a 1440 × 900 English desktop viewport. The manifest records 42 Maker, 48 Checker, three Teller, and nine Viewer captures. The screenshot archive passed PNG digest and ZIP integrity checks.
