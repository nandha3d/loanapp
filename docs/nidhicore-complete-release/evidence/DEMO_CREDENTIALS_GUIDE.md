# NidhiCore Finance — Client Demo Access & Role Matrix

All demo accounts operate exclusively inside the isolated `hosted_demo` synthetic sandbox (`nidhi_sandbox_*`). No real-money execution or live customer PII is permitted.

## Provisioning Individual Credentials (Zero Plaintext Secrets in Git)
Run on the deployed sandbox container:
```bash
npm run nidhi:seed-hosted-demo -- --reset
npm run nidhi:invite-hosted-demo
```

## Synthetic Demo Roles
| Role | Route | Authority | Intended Demo Flow |
|---|---|---|---|
| Superadmin Checker | `/nidhi/login` -> `/nidhi/app` | `checker` (`BR-HO`, `BR-WEST`) | Approve policies, terms, sanctions, disbursements, FD/RD/share actions, day close, reconciliations, OTS/write-off |
| Branch Admin Maker | `/nidhi/login` -> `/nidhi/app` | `maker` (`BR-HO`) | Intake members, KYC, gold/property appraisal, share apps, deposit quotes, collections, teller receipts |
| Demo Read-Only Auditor | `/nidhi/login` -> `/nidhi/app` | `read_only_viewer` | Inspect registers, watermarked CSV exports, quotes (`NIDHI_SAFE_READ_POST_ACTIONS`), all writes denied (`403`) |
| Member Self-Service (`PORT`) | `/nidhi/member/login` -> `/nidhi/member` | Scoped Member | View own deposits/savings/loans, submit service requests, sandbox payments & grievances |
