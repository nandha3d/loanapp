import csv, os
from collections import Counter

out_fp = 'qa-verification/nidhicore-full-audit/20261222-3f300b7/02-requirements-traceability/MERGED_RTM.csv'
fieldnames = [
    'phase', 'epic_id', 'feature_id', 'requirement_id', 'user_story_id',
    'acceptance_criterion_id', 'priority', 'business_rule', 'expected_behavior',
    'ui_screen', 'api', 'db_entity', 'existing_test_coverage', 'prior_status',
    'audit_status', 'evidence_ref', 'defect_ref', 'source_file',
]
rows_out = []

configs = [
    ('Phase 1', 'docs/NidhiCore_Phase1_PRD_User_Stories/Phase1_Acceptance_Register.csv', 'Acceptance ID', 'User story', 'Section'),
    ('Phase 2', 'docs/NidhiCore_Phase2_PRD_User_Stories/NidhiCore_Phase2/Phase2_Acceptance_Register.csv', 'Acceptance ID', 'User story', 'Section'),
    ('Phase 3', 'docs/NidhiCore_Phase3_PRD_User_Stories/Phase3_Acceptance_Register.csv', 'Criterion ID', 'Story ID', 'Section'),
    ('Phase 4', 'docs/NidhiCore_Phase4_PRD_User_Stories/Phase4_Acceptance_Register.csv', 'Criterion ID', 'Story ID', 'Section'),
    ('Phase 5', 'docs/NidhiCore_Phase5_PRD_User_Stories/Phase5_Acceptance_Register.csv', 'Criterion ID', 'Story ID', 'Section'),
]

for phase, fp, ac_col, us_col, sec_col in configs:
    with open(fp, encoding='utf-8-sig', errors='replace') as f:
        for r in csv.DictReader(f):
            ac_id = r.get(ac_col, '').strip()
            us_id = r.get(us_col, '').strip()
            sec = r.get(sec_col, '').strip()
            build = r.get('Build') or r.get('Build SHA') or ''
            status = r.get('Status', '')
            rows_out.append({
                'phase': phase,
                'epic_id': f'P{phase[-1]}-{sec}' if sec else phase,
                'feature_id': r.get('Module', sec),
                'requirement_id': ac_id.replace('-AC', '-REQ') if '-AC' in ac_id else ac_id,
                'user_story_id': us_id,
                'acceptance_criterion_id': ac_id,
                'priority': r.get('Priority', ''),
                'business_rule': ' | '.join(
                    s for s in [r.get('Given / precondition', ''), r.get('Scenario', ''), r.get('Test action', '')] if s
                ),
                'expected_behavior': r.get('Expected result', ''),
                'ui_screen': r.get('Journey', ''),
                'api': '',
                'db_entity': '',
                'existing_test_coverage': r.get('Evidence', ''),
                'prior_status': f'{status} (build {build})',
                'audit_status': 'NOT RUN',
                'evidence_ref': '',
                'defect_ref': r.get('Defect ID') or r.get('Defect / notes') or '',
                'source_file': fp,
            })

with open(out_fp, 'w', newline='', encoding='utf-8') as f:
    w = csv.DictWriter(f, fieldnames=fieldnames)
    w.writeheader()
    w.writerows(rows_out)

prior_out = 'qa-verification/nidhicore-full-audit/20261222-3f300b7/02-requirements-traceability/PRIOR_NOT_RUN_BLOCKED_FAILED.csv'
p_rows = []


def scan_csv(fp, id_candidates, status_candidates, note_candidates):
    if not os.path.exists(fp):
        return
    with open(fp, encoding='utf-8-sig', errors='replace') as f:
        reader = csv.DictReader(f)
        cols = reader.fieldnames or []
        id_col = next((c for c in id_candidates if c in cols), cols[0] if cols else '')
        st_cols = [c for c in status_candidates if c in cols]
        note_col = next((c for c in note_candidates if c in cols), '')
        for r in reader:
            for sc in st_cols:
                val = (r.get(sc) or '').strip()
                if val and any(tok in val.upper() for tok in ['NOT RUN', 'BLOCK', 'FAIL', 'PARTIAL', 'PENDING', 'UNRESOLVED', 'NO-GO']):
                    p_rows.append({
                        'source': fp,
                        'id': r.get(id_col, ''),
                        'status_col': sc,
                        'status': val,
                        'note': (r.get(note_col, '') or '')[:300] if note_col else '',
                    })
                    break


scan_csv(
    'docs/nidhicore_policy/evidence_closure/07_Phase1_5_Acceptance_and_Regression_Register.csv',
    ['ID', 'Acceptance ID', 'Criterion ID'],
    ['Status', 'Current Status', 'Result', 'Execution Status', 'Verification Status'],
    ['Notes', 'Actual Result', 'Defect / notes'],
)
scan_csv(
    'docs/NidhiCore_Phase5_PRD_User_Stories/Phase4_Carryover_Register.csv',
    ['P4 criterion ID'],
    ['Reported Phase4 status (16 Dec 2026)'],
    ['Phase5 journey/scenario'],
)
scan_csv(
    'docs/NidhiCore_Phase5_PRD_User_Stories/Phase4_Reported_Evidence_Review.csv',
    ['P4 criterion ID'],
    ['Evidence review status'],
    ['Review note'],
)
scan_csv(
    'docs/nidhicore-complete-release/acceptance-test-results.csv',
    ['Test ID', 'Acceptance ID', 'ID'],
    ['Result', 'Status'],
    ['Notes', 'Actual result', 'Evidence'],
)

with open(prior_out, 'w', newline='', encoding='utf-8') as f:
    w = csv.DictWriter(f, fieldnames=['source', 'id', 'status_col', 'status', 'note'])
    w.writeheader()
    w.writerows(p_rows)

print('MERGED_RTM rows:', len(rows_out))
print('By phase:', dict(Counter(r['phase'] for r in rows_out)))
print('Unique stories:', len({(r['phase'], r['user_story_id']) for r in rows_out}))
print('PRIOR_NOT_RUN_BLOCKED_FAILED rows:', len(p_rows))
print('By source:', dict(Counter(os.path.basename(r['source']) for r in p_rows)))
