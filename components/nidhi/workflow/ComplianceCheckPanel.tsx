'use client';

import Link from 'next/link';
import { StatusBadge } from '@/components/nidhi/ui';
import type { en } from '@/i18n/en';
import type { WorkflowComplianceCheck } from '@/lib/nidhi/workflowCompliance';

export default function ComplianceCheckPanel({
  copy,
  checks,
  activeBranchId,
  language,
  policyVersionCode,
}: {
  copy: typeof en.nidhi;
  checks: WorkflowComplianceCheck[];
  activeBranchId: string;
  language?: string;
  policyVersionCode?: string | null;
}) {
  if (checks.length === 0) return null;

  const badgeTone: Record<WorkflowComplianceCheck['status'], string> = {
    PASSED: 'APPROVED',
    NOT_APPLICABLE: 'APPROVED',
    NEEDS_REVIEW: 'PENDING',
    MISSING_EVIDENCE: 'PENDING',
    STALE: 'REJECTED',
    FAILED: 'REJECTED',
  };

  return (
    <div className="workspace-panel" style={{ display: 'grid', gap: '0.65rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
        <strong>{copy.wp28ComplianceTitle}</strong>
        {policyVersionCode && (
          <span className="workspace-cell-secondary">{policyVersionCode}</span>
        )}
      </div>
      <div style={{ display: 'grid', gap: '0.5rem' }}>
        {checks.map((check) => {
          const title = (copy as Record<string, unknown>)[check.titleKey] as string | undefined ?? check.expected;
          const message = (copy as Record<string, unknown>)[check.messageKey] as string | undefined ?? check.observed;
          const remediationQuery = new URLSearchParams({ branch: activeBranchId });
          if (language) remediationQuery.set('lang', language);
          return (
            <div
              key={check.checkId}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.75rem',
                padding: '0.6rem 0.75rem',
                borderRadius: '0.6rem',
                border: '1px solid var(--border, #e2e8f0)',
                background: 'var(--surface, #ffffff)',
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'grid', gap: '0.15rem', minWidth: 0, flex: '1 1 240px' }}>
                <div style={{ fontWeight: 600 }}>{title}</div>
                <div className="workspace-cell-secondary">{check.observed}</div>
                <details>
                  <summary className="workspace-cell-secondary" style={{ cursor: 'pointer', fontSize: '0.78rem' }}>
                    {copy.wp28AdvancedTechnicalSummary}
                  </summary>
                  <div className="workspace-cell-secondary" style={{ fontSize: '0.78rem', marginTop: '0.2rem', display: 'grid', gap: '0.15rem' }}>
                    <div>
                      {check.clauseCode ? `${check.clauseCode} (${check.ruleCode})` : check.ruleCode}
                      {' · '}
                      {check.citation ?? check.sourceRef}
                      {' · '}
                      {check.sourceType}
                      {check.sourceCode ? ` · ${check.sourceCode} p.${check.sourcePage ?? '1'}` : ''}
                    </div>
                    <div>{check.expected} ({check.businessDate})</div>
                    {check.formulaTrace && <code>{check.formulaTrace}</code>}
                  </div>
                </details>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <StatusBadge status={badgeTone[check.status]} label={message} />
                {check.remediationPath && check.status !== 'PASSED' && (
                  <Link
                    href={`${check.remediationPath}?${remediationQuery.toString()}`}
                    className="btn btn-secondary btn-sm"
                  >
                    {copy.wp28OpenWorkspaceBtn}
                  </Link>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
