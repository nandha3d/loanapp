'use client';

import { useState } from 'react';
import { ActionButton, InlineNotice, PanelCard, StatusBadge } from '@/components/nidhi/ui';
import type { en } from '@/i18n/en';
import { NIDHI_CUSTOMER_REGULATORY_API_PATH } from '@/lib/nidhi/edition';

type PolicyOption = {
  id: string;
  versionCode: string;
  legalRegime: string;
  configuredParameters: {
    lendingTerms: { collateralClass: string; maxLtvPct: string; maxTenureMonths: number; maxRateSpreadPct: string; memberExposureCap: string }[];
    depositLimits: { minimumFdMonths: number; minimumRdMonths: number; maximumMonths: number; maximumRate: string; maximumDepositLiability: string } | null;
    shareTerms: { nominalValue: string; minimumFdShares: number; minimumRdShares: number; minimumAge: number } | null;
  };
};

type ComparisonDiff = {
  leftVersionCode: string;
  rightVersionCode: string;
  leftRegimeLabel: string;
  rightRegimeLabel: string;
  regimeLabelOnlyDiff: boolean;
  statutoryParameterDiffs: Array<{ field: string; leftValue: string; rightValue: string; controlClass: string; citation: string }>;
  companyParameterDiffs: Array<{ field: string; leftValue: string; rightValue: string; controlClass: string; citation: string }>;
  unchangedClauses: Array<{ clauseCode: string; citation: string; controlClass: string }>;
};

export default function PolicyComparisonPanel({
  copy,
  activeBranchId,
  policies,
}: {
  copy: typeof en.nidhi;
  activeBranchId: string;
  policies: PolicyOption[];
}) {
  const [leftId, setLeftId] = useState(policies[0]?.id ?? '');
  const [rightId, setRightId] = useState(policies[1]?.id ?? policies[0]?.id ?? '');
  const [diff, setDiff] = useState<ComparisonDiff | null>(null);
  const [busy, setBusy] = useState(false);

  async function runCompare() {
    if (!leftId || !rightId) return;
    setBusy(true);
    try {
      const res = await fetch(NIDHI_CUSTOMER_REGULATORY_API_PATH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-branch-id': activeBranchId },
        body: JSON.stringify({ command: 'comparePolicies', leftPolicyId: leftId, rightPolicyId: rightId }),
      });
      const json = await res.json();
      if (res.ok && json.data?.comparison) {
        setDiff(json.data.comparison);
      }
    } finally {
      setBusy(false);
    }
  }

  const activePol = policies.find((p) => p.id === leftId) ?? policies[0] ?? null;

  return (
    <div className="workspace-stack" data-testid="wp29-policy-comparison">
      <PanelCard
        title={copy.wp29PolicyCompareTitle}
        subtitle={copy.wp29PolicyCompareSubtitle}
        icon="compare_arrows"
        variant="elevated"
        headerAction={<StatusBadge status="APPROVED" label={copy.wp29StatutoryFloorEnforcedLabel} />}
      >
        <div className="workspace-stack">
          <div className="workspace-form-grid">
            <label className="workspace-field">
              <span>{copy.wp29CompareLeftLabel}</span>
              <select className="form-control" value={leftId} onChange={(e) => setLeftId(e.target.value)}>
                {policies.map((p) => <option key={p.id} value={p.id}>{p.versionCode} ({p.legalRegime})</option>)}
              </select>
            </label>
            <label className="workspace-field">
              <span>{copy.wp29CompareRightLabel}</span>
              <select className="form-control" value={rightId} onChange={(e) => setRightId(e.target.value)}>
                {policies.map((p) => <option key={p.id} value={p.id}>{p.versionCode} ({p.legalRegime})</option>)}
              </select>
            </label>
            <div className="workspace-form-actions">
              <ActionButton
                variant="primary-pill"
                size="sm"
                icon="compare_arrows"
                disabled={busy || !leftId || !rightId}
                onClick={() => void runCompare()}
              >
                {copy.wp29CompareBtn}
              </ActionButton>
            </div>
          </div>

          {diff && (
            <div className="workspace-stack nidhi-section-gap-top">
              {diff.regimeLabelOnlyDiff && <InlineNotice tone="info" message={copy.wp29RegimeLabelOnlyDiffMsg} />}
              <div className="nidhi-table-scroll">
                <table className="table">
                  <thead>
                    <tr>
                      <th>{copy.wp29RuleOrControlCol}</th>
                      <th>{copy.wp29ControlClassCol}</th>
                      <th>{diff.leftVersionCode}</th>
                      <th>{diff.rightVersionCode}</th>
                      <th>{copy.wp29CitationCol}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...diff.statutoryParameterDiffs, ...diff.companyParameterDiffs].map((row) => (
                      <tr key={row.field}>
                        <td><strong>{row.field}</strong></td>
                        <td>
                          <StatusBadge
                            status={row.controlClass === 'STATUTORY_RULE' ? 'APPROVED' : 'PENDING'}
                            tone={row.controlClass === 'STATUTORY_RULE' ? 'primary' : 'info'}
                            label={row.controlClass}
                            size="sm"
                          />
                        </td>
                        <td>{row.leftValue}</td>
                        <td>{row.rightValue}</td>
                        <td>{row.citation}</td>
                      </tr>
                    ))}
                    {diff.statutoryParameterDiffs.length === 0 && diff.companyParameterDiffs.length === 0 && (
                      <tr><td colSpan={5}>{copy.wp29NoParamDiffsMsg}</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </PanelCard>

      {activePol && (
        <PanelCard
          title={`${copy.wp29LayerHierarchyTitle} (${activePol.versionCode})`}
          icon="layers"
          variant="elevated"
        >
          <div className="nidhi-table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>{copy.wp29RuleOrControlCol}</th>
                  <th>{copy.wp29ControlClassCol}</th>
                  <th>{copy.wp29StatutoryCeilingLabel}</th>
                  <th>{copy.wp29CompanyLimitLabel}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{copy.wp29HierarchyFdWindow}</td>
                  <td><StatusBadge status="APPROVED" tone="primary" label={copy.wp29HierarchyStatutoryRule} size="sm" /></td>
                  <td>6 – 60 {copy.wp29HierarchyMonthsSuffix}</td>
                  <td>
                    {activePol.configuredParameters.depositLimits
                      ? `${activePol.configuredParameters.depositLimits.minimumFdMonths} – ${activePol.configuredParameters.depositLimits.maximumMonths} ${copy.wp29HierarchyMonthsSuffix}`
                      : copy.uiUnavailableLabel}
                  </td>
                </tr>
                <tr>
                  <td>{copy.wp29HierarchyRdWindow}</td>
                  <td><StatusBadge status="APPROVED" tone="primary" label={copy.wp29HierarchyStatutoryRule} size="sm" /></td>
                  <td>12 – 60 {copy.wp29HierarchyMonthsSuffix}</td>
                  <td>
                    {activePol.configuredParameters.depositLimits
                      ? `${activePol.configuredParameters.depositLimits.minimumRdMonths} – ${activePol.configuredParameters.depositLimits.maximumMonths} ${copy.wp29HierarchyMonthsSuffix}`
                      : copy.uiUnavailableLabel}
                  </td>
                </tr>
                {activePol.configuredParameters.lendingTerms.map((lt) => (
                  <tr key={lt.collateralClass}>
                    <td>{lt.collateralClass} {copy.wp29HierarchyLendingSuffix}</td>
                    <td><StatusBadge status="PENDING" tone="info" label={copy.wp29HierarchyCompanyPolicy} size="sm" /></td>
                    <td>
                      {lt.collateralClass === 'GOLD'
                        ? '≤ 80% LTV · ≤ 12m · +7.50%'
                        : lt.collateralClass === 'PROPERTY'
                          ? '≤ 50% LTV · ≤ 84m · +7.50%'
                          : '+7.50% spread'}
                    </td>
                    <td>≤ {lt.maxLtvPct}% LTV · ≤ {lt.maxTenureMonths}m · +{lt.maxRateSpreadPct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </PanelCard>
      )}
    </div>
  );
}
