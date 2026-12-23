# How to Reproduce Audit Tests

- **Branch:** `integration/nidhi-v4-customer-product` @ `3f300b75bebdadf8862e38b042a2ce5ae3e19956` (+ uncommitted delta)
- **Audit DB (preserved):** `nidhi_sandbox_audit_20261222` (loopback MySQL 8.4.4, port 3307). Do NOT use `loantrack` or `nidhi_sandbox_local`.

## 1. Baseline Checks
```powershell
npm.cmd run test:calc
npm.cmd run test:nidhi-gates
npm.cmd run i18n:check
npx.cmd tsc --noEmit
npm.cmd run test:security
npm.cmd audit --omit=dev --json
```

## 2. Independent Financial Calculations
```powershell
python qa-verification/nidhicore-full-audit/20261222-3f300b7/09-financial-verification/calc/verify.py
```

## 3. Read-Only SQL Invariants
```powershell
Get-Content qa-verification/nidhicore-full-audit/20261222-3f300b7/19-database-evidence/invariants.sql -Raw | mysql -h localhost -P 3307 -u root -p nidhi_sandbox_audit_20261222
```

## 4. Playwright Regression Suite
Start dev server against `nidhi_sandbox_audit_20261222` on port 3100 with `NIDHI_PRODUCTION_FINANCIAL_EXECUTION` unset, then:
```powershell
npx.cmd playwright test -c qa-verification/nidhicore-full-audit/20261222-3f300b7/21-regression-tests/playwright.audit-run.config.ts
```
