-- NidhiCore Read-Only Accounting & Data Integrity Invariants
-- Target DB: nidhi_sandbox_audit_20261222 (expected tenant_id = 'nidhi-sandbox-audit')

SELECT '--- 1. ROW COUNTS ---' AS section;
SELECT 'tenants' AS tbl, COUNT(*) AS cnt FROM tenants
UNION ALL SELECT 'branches', COUNT(*) FROM branches
UNION ALL SELECT 'users', COUNT(*) FROM users
UNION ALL SELECT 'journal_entries', COUNT(*) FROM journal_entries
UNION ALL SELECT 'journal_lines', COUNT(*) FROM journal_lines
UNION ALL SELECT 'nidhi_financial_events', COUNT(*) FROM nidhi_financial_events
UNION ALL SELECT 'nidhi_ledger_outbox', COUNT(*) FROM nidhi_ledger_outbox
UNION ALL SELECT 'nidhi_deposit_accounts', COUNT(*) FROM nidhi_deposit_accounts
UNION ALL SELECT 'nidhi_secured_loans', COUNT(*) FROM nidhi_secured_loans
UNION ALL SELECT 'nidhi_teller_sessions', COUNT(*) FROM nidhi_teller_sessions
UNION ALL SELECT 'nidhi_workflow_requests', COUNT(*) FROM nidhi_workflow_requests
UNION ALL SELECT 'audit_logs', COUNT(*) FROM audit_logs;

SELECT '--- 2. GL DEBIT = CREDIT OVERALL ---' AS section;
SELECT
  COALESCE(SUM(debit), 0) AS total_debit,
  COALESCE(SUM(credit), 0) AS total_credit,
  COALESCE(SUM(debit), 0) - COALESCE(SUM(credit), 0) AS imbalance
FROM journal_lines;

SELECT '--- 3. UNBALANCED JOURNAL ENTRIES ---' AS section;
SELECT jl.entry_id, SUM(jl.debit) AS dr, SUM(jl.credit) AS cr, SUM(jl.debit) - SUM(jl.credit) AS diff
FROM journal_lines jl
GROUP BY jl.entry_id
HAVING ABS(SUM(jl.debit) - SUM(jl.credit)) > 0.001;

SELECT '--- 4. DUPLICATE JOURNAL DEDUP KEYS ---' AS section;
SELECT dedup_key, COUNT(*) AS cnt
FROM journal_entries
WHERE dedup_key IS NOT NULL
GROUP BY dedup_key
HAVING COUNT(*) > 1;

SELECT '--- 5. TENANT ISOLATION CHECK (NON-AUDIT TENANTS) ---' AS section;
SELECT 'users_wrong_tenant' AS chk, COUNT(*) AS cnt FROM users WHERE tenant_id <> 'nidhi-sandbox-audit'
UNION ALL SELECT 'branches_wrong_tenant', COUNT(*) FROM branches WHERE tenant_id <> 'nidhi-sandbox-audit'
UNION ALL SELECT 'journal_entries_wrong_tenant', COUNT(*) FROM journal_entries WHERE tenant_id <> 'nidhi-sandbox-audit'
UNION ALL SELECT 'nidhi_financial_events_wrong_tenant', COUNT(*) FROM nidhi_financial_events WHERE tenant_id <> 'nidhi-sandbox-audit'
UNION ALL SELECT 'nidhi_deposit_accounts_wrong_tenant', COUNT(*) FROM nidhi_deposit_accounts WHERE tenant_id <> 'nidhi-sandbox-audit'
UNION ALL SELECT 'nidhi_secured_loans_wrong_tenant', COUNT(*) FROM nidhi_secured_loans WHERE tenant_id <> 'nidhi-sandbox-audit'
UNION ALL SELECT 'audit_logs_wrong_tenant', COUNT(*) FROM audit_logs WHERE tenant_id IS NOT NULL AND tenant_id <> 'nidhi-sandbox-audit';

SELECT '--- 6. NULL BRANCH ON MONEY TABLES ---' AS section;
SELECT 'journal_entries_null_branch' AS chk, COUNT(*) AS cnt FROM journal_entries WHERE branch_id IS NULL
UNION ALL SELECT 'nidhi_financial_events_null_branch', COUNT(*) FROM nidhi_financial_events WHERE branch_id IS NULL
UNION ALL SELECT 'nidhi_deposit_accounts_null_branch', COUNT(*) FROM nidhi_deposit_accounts WHERE branch_id IS NULL
UNION ALL SELECT 'nidhi_secured_loans_null_branch', COUNT(*) FROM nidhi_secured_loans WHERE branch_id IS NULL
UNION ALL SELECT 'nidhi_teller_sessions_null_branch', COUNT(*) FROM nidhi_teller_sessions WHERE branch_id IS NULL;

SELECT '--- 7. DUPLICATE FINANCIAL EVENT IDEMPOTENCY KEYS ---' AS section;
SELECT tenant_id, branch_id, request_hash, COUNT(*) AS cnt
FROM nidhi_financial_events
GROUP BY tenant_id, branch_id, request_hash
HAVING COUNT(*) > 1;

SELECT '--- 8. CHECKER / SUPERADMIN OVERLAP CHECK ---' AS section;
SELECT u.username, u.role, s.value
FROM users u
LEFT JOIN app_settings s ON s.tenant_id = u.tenant_id AND s.`key` = 'nidhi_authority_grants'
WHERE u.username IN ('nidhi_superadmin','nidhi_maker','nidhi_checker','nidhi_teller');

SELECT '--- 9. IMMUTABILITY TRIGGERS INSTALLED ---' AS section;
SELECT TRIGGER_NAME, EVENT_MANIPULATION, EVENT_OBJECT_TABLE
FROM information_schema.TRIGGERS
WHERE TRIGGER_SCHEMA = 'nidhi_sandbox_audit_20261222'
ORDER BY EVENT_OBJECT_TABLE, TRIGGER_NAME;
