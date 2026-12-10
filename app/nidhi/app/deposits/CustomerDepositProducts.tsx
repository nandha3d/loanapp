'use client';

import { useState } from 'react';
import CustomerPolicyDecisionPanel from '@/components/nidhi/CustomerPolicyDecisionPanel';
import type { en } from '@/i18n/en';
import type { getNidhiCustomerDepositsData } from '@/lib/nidhi/customerDeposits';

type Data = Awaited<ReturnType<typeof getNidhiCustomerDepositsData>>;
type MasterData = Pick<
  Data,
  'limits' | 'productVersions' | 'activePolicyVersionId' | 'retiredDepositVersionIds' | 'loanSchemes' | 'pendingGovernance'
> & {
  policyDecisions: Pick<Data['policyDecisions'][number], 'id' | 'command' | 'subjectRef' | 'status' | 'consumed' | 'evaluatedAt'>[];
};

export default function CustomerDepositProducts({
  copy, data, branchId, reviewer, busy, send,
}: {
  copy: typeof en.nidhi;
  data: MasterData;
  branchId: string;
  reviewer: 'maker' | 'checker';
  busy: boolean;
  send: (payload: Record<string, unknown>) => Promise<void>;
}) {
  const [templateId, setTemplateId] = useState('');
  const template = data.productVersions.find((version) => version.id === templateId && version.approved);
  const currentLimits = data.limits.find((limit) => limit.policyVersionId === data.activePolicyVersionId);
  const approvedTemplates = data.productVersions.filter((version) => version.approved);
  const records = [
    ...data.limits.map((limit) => ({
      ...limit,
      label: copy.customerDepositLimits,
      command: 'approveDepositLimits',
      summary: `${limit.minimumFdMonths} / ${limit.minimumRdMonths} / ${limit.maximumMonths} · ${limit.maximumRate}%`,
      terms: limit.maximumDepositLiability,
      rules: ['N01', 'N04', 'N05', 'N07'],
      target: { limitsId: limit.id },
    })),
    ...data.productVersions.map((version) => ({
      ...version,
      label: `${version.code} · ${version.versionCode}`,
      command: 'publishDepositProduct',
      summary: `${version.effectiveFrom} · ${version.effectiveTo}`,
      terms: version.rateBands.map((band) => `${band.minMonths}–${band.maxMonths} / ${band.minAmount}–${band.maxAmount} · ${band.annualRate}%`).join(' · '),
      rules: ['N01', 'N05', 'N06', 'N13'],
      target: { versionId: version.id },
    })),
  ];
  return (
    <section className="card workspace-panel" aria-labelledby="customer-deposit-products-title">
      <div className="card-header"><h2 id="customer-deposit-products-title">{copy.customerDepositProducts}</h2></div>
      {reviewer === 'maker' && data.activePolicyVersionId && !currentLimits && (
        <form className="workspace-form-grid" onSubmit={(event) => {
          event.preventDefault();
          const fields = new FormData(event.currentTarget);
          void send({ command: 'proposeDepositLimits', limits: {
            policyVersionId: data.activePolicyVersionId,
            minimumFdMonths: Number(fields.get('minimumFdMonths')),
            minimumRdMonths: Number(fields.get('minimumRdMonths')),
            maximumMonths: Number(fields.get('maximumMonths')),
            maximumRate: String(fields.get('maximumRate')),
            maximumDepositLiability: String(fields.get('maximumDepositLiability')),
            evidenceHash: String(fields.get('evidenceHash')),
          } });
        }}>
          <label className="workspace-field"><span>{copy.customerMinFdMonths}</span>
            <input name="minimumFdMonths" type="number" className="form-control" min={1} required /></label>
          <label className="workspace-field"><span>{copy.customerMinRdMonths}</span>
            <input name="minimumRdMonths" type="number" className="form-control" min={1} required /></label>
          <label className="workspace-field"><span>{copy.customerMaxDepositMonths}</span>
            <input name="maximumMonths" type="number" className="form-control" min={1} required /></label>
          <label className="workspace-field"><span>{copy.customerMaxDepositRate}</span>
            <input name="maximumRate" className="form-control" inputMode="decimal" required /></label>
          <label className="workspace-field"><span>{copy.customerMaxDepositLiability}</span>
            <input name="maximumDepositLiability" className="form-control" inputMode="decimal" required /></label>
          <label className="workspace-field"><span>{copy.fileChecksum}</span>
            <input name="evidenceHash" className="form-control" pattern="[a-fA-F0-9]{64}" required /></label>
          <div className="workspace-form-actions">
            <button type="submit" className="btn btn-primary" disabled={busy}>{copy.customerProposeDepositLimits}</button>
          </div>
        </form>
      )}
      {reviewer === 'maker' && currentLimits?.approved && (
        <div className="workspace-stack">
          <form className="workspace-form-grid" onSubmit={(event) => {
            event.preventDefault();
            const fields = new FormData(event.currentTarget);
            const kind = String(fields.get('kind') ?? 'FD') as 'FD' | 'RD';
            void send({
              command: 'proposeDepositProduct',
              version: {
                code: String(fields.get('code') ?? '').trim(),
                kind,
                versionCode: String(fields.get('versionCode') ?? '').trim(),
                effectiveFrom: String(fields.get('effectiveFrom') ?? ''),
                effectiveTo: String(fields.get('effectiveTo') ?? ''),
                evidenceHash: String(fields.get('evidenceHash') ?? '').trim(),
                terms: {
                  currency: 'INR',
                  minimumMonths: Number(fields.get('minMonths') ?? 12),
                  maximumMonths: Number(fields.get('maxMonths') ?? 60),
                  minimumAmount: String(fields.get('minAmount') ?? '1000.00').trim(),
                  maximumAmount: String(fields.get('maxAmount') ?? '500000.00').trim(),
                  rateBands: [{
                    minMonths: Number(fields.get('minMonths') ?? 12),
                    maxMonths: Number(fields.get('maxMonths') ?? 60),
                    minAmount: String(fields.get('minAmount') ?? '1000.00').trim(),
                    maxAmount: String(fields.get('maxAmount') ?? '500000.00').trim(),
                    annualRate: String(fields.get('annualRate') ?? '8.50').trim(),
                  }],
                  calculation: String(fields.get('calculation') ?? 'SIMPLE_ACTUAL_365'),
                  rounding: 'HALF_UP',
                  contributionFrequency: kind === 'FD' ? 'LUMP_SUM' : 'MONTHLY',
                  firstContribution: 'OPENING',
                  payoutFrequency: 'MATURITY',
                  monthEnd: 'CLAMP',
                  calendar: { version: 'cal-1', holidays: [], nonWorkingWeekdays: [], maturityShift: 'NONE', contributionHolidays: 'INCLUDE' },
                  partialContributions: false,
                  earlyContributions: false,
                  lateContributions: false,
                  closurePolicyRef: 'cls-1',
                  taxPolicyRef: 'tax-1',
                  disclosureVersionRef: 'disc-1',
                },
              },
            });
          }}>
            <label className="workspace-field"><span>{copy.customerDepositProductLabel}</span>
              <input name="code" className="form-control" required /></label>
            <label className="workspace-field"><span>{copy.customerTraceKindLabel}</span>
              <select name="kind" className="form-control" defaultValue="FD">
                <option value="FD">FD</option>
                <option value="RD">RD</option>
              </select></label>
            <label className="workspace-field"><span>{copy.customerWithholdingPolicyCode}</span>
              <input name="versionCode" className="form-control" defaultValue="v1" required /></label>
            <label className="workspace-field"><span>{copy.customerDepositBandRate}</span>
              <input name="annualRate" className="form-control" defaultValue="8.50" required /></label>
            <label className="workspace-field"><span>{copy.customerMinFdMonths}</span>
              <input name="minMonths" type="number" min={1} className="form-control" defaultValue={12} required /></label>
            <label className="workspace-field"><span>{copy.customerMaxDepositMonths}</span>
              <input name="maxMonths" type="number" min={1} className="form-control" defaultValue={60} required /></label>
            <label className="workspace-field"><span>{copy.customerPostedPrincipalLabel} (Min)</span>
              <input name="minAmount" className="form-control" defaultValue="1000.00" required /></label>
            <label className="workspace-field"><span>{copy.customerPostedPrincipalLabel} (Max)</span>
              <input name="maxAmount" className="form-control" defaultValue="500000.00" required /></label>
            <label className="workspace-field"><span>{copy.customerPeriodFromLabel}</span>
              <input name="effectiveFrom" type="date" className="form-control" required /></label>
            <label className="workspace-field"><span>{copy.customerPeriodToLabel}</span>
              <input name="effectiveTo" type="date" className="form-control" required /></label>
            <label className="workspace-field"><span>{copy.customerCalcTraceTab}</span>
              <select name="calculation" className="form-control" defaultValue="SIMPLE_ACTUAL_365">
                <option value="SIMPLE_ACTUAL_365">SIMPLE_ACTUAL_365</option>
                <option value="COMPOUND_QUARTERLY_ACTUAL_365">COMPOUND_QUARTERLY_ACTUAL_365</option>
                <option value="SIMPLE_EQUAL_MONTHS">SIMPLE_EQUAL_MONTHS</option>
              </select></label>
            <label className="workspace-field"><span>{copy.fileChecksum}</span>
              <input name="evidenceHash" className="form-control" pattern="[a-fA-F0-9]{64}" required /></label>
            <div className="workspace-form-actions">
              <button type="submit" className="btn btn-primary" disabled={busy}>{copy.customerCreateDepositSchemeBtn}</button>
            </div>
          </form>

          {approvedTemplates.length > 0 && (
        <form className="workspace-form-grid" onSubmit={(event) => {
          event.preventDefault();
          if (!template) return;
          const fields = new FormData(event.currentTarget);
          void send({
            command: 'draftProductFromVersion', sourceVersionId: template.id,
            code: String(fields.get('code')), versionCode: String(fields.get('versionCode')),
            effectiveFrom: String(fields.get('effectiveFrom')), effectiveTo: String(fields.get('effectiveTo')),
            rates: fields.getAll('rate'), evidenceHash: String(fields.get('evidenceHash')),
          });
        }}>
          <label className="workspace-field workspace-field--full"><span>{copy.customerDepositProductTemplate}</span>
            <select name="template" className="form-control" value={templateId} onChange={(event) => setTemplateId(event.target.value)} required>
              <option value="">{copy.customerNone}</option>
              {approvedTemplates.map((version) => (
                <option key={version.id} value={version.id}>{version.code} · {version.versionCode}</option>
              ))}
            </select>
          </label>
          {template && (
            <>
              <label className="workspace-field"><span>{copy.customerDepositProductLabel}</span>
                <input name="code" className="form-control" required /></label>
              <label className="workspace-field"><span>{copy.customerWithholdingPolicyCode}</span>
                <input name="versionCode" className="form-control" required /></label>
              <label className="workspace-field"><span>{copy.customerPeriodFromLabel}</span>
                <input name="effectiveFrom" type="date" className="form-control" required /></label>
              <label className="workspace-field"><span>{copy.customerPeriodToLabel}</span>
                <input name="effectiveTo" type="date" className="form-control" required /></label>
              {template.rateBands.map((band, index) => (
                <label key={`${template.id}:${index}`} className="workspace-field">
                  <span>{copy.customerDepositBandRate} · {band.minMonths}–{band.maxMonths} · {band.minAmount}–{band.maxAmount}</span>
                  <input name="rate" className="form-control" inputMode="decimal" defaultValue={band.annualRate} required />
                </label>
              ))}
              <label className="workspace-field"><span>{copy.fileChecksum}</span>
                <input name="evidenceHash" className="form-control" pattern="[a-fA-F0-9]{64}" required /></label>
              <div className="workspace-form-actions">
                <button type="submit" className="btn btn-primary" disabled={busy}>{copy.customerProposeDepositProduct}</button>
              </div>
            </>
          )}
        </form>
          )}
        </div>
      )}
      <div className="workspace-subtable">
        {records.map((record) => (
          <details key={record.id}>
            <summary>{record.label} · {record.approved ? copy.policyApproved : copy.policyPending}</summary>
            <dl className="workspace-kv-list">
              <div><dt>{copy.customerDepositTerms}</dt><dd>{record.summary}</dd></div>
              <div><dt>{copy.customerDepositBandRate}</dt><dd>{record.terms}</dd></div>
              <div><dt>{copy.fileChecksum}</dt><dd><code>{record.evidenceHash}</code></dd></div>
            </dl>
            {!record.approved && reviewer === 'maker' && (
              <CustomerPolicyDecisionPanel
                copy={copy} activeBranchId={branchId} reviewerRole={reviewer} title={copy.customerPolicyDecisionSection}
                targetKind={record.command} rules={record.rules} buildTarget={() => record.target}
              />
            )}
            {!record.approved && reviewer === 'checker' && (
              <form className="workspace-inline-form" onSubmit={(event) => {
                event.preventDefault();
                const decisionId = String(new FormData(event.currentTarget).get('decisionId') ?? '');
                void send({ command: record.command, ...record.target, decisionId });
              }}>
                <select name="decisionId" className="form-control" aria-label={copy.customerDecisionIdLabel} required defaultValue="">
                  <option value="">{copy.customerNone}</option>
                  {data.policyDecisions.filter((decision) => decision.command === record.command &&
                    decision.subjectRef === record.id && decision.status === 'ALLOW' && !decision.consumed)
                    .map((decision) => <option key={decision.id} value={decision.id}>{decision.evaluatedAt.slice(0, 16)}</option>)}
                </select>
                <button type="submit" className="btn btn-primary" disabled={busy}>{copy.approveButton}</button>
              </form>
            )}
          </details>
        ))}
      </div>
      {approvedTemplates.length > 0 && reviewer === 'maker' && (
        <form
          className="workspace-form-grid"
          onSubmit={(event) => {
            event.preventDefault();
            const fd = new FormData(event.currentTarget);
            void send({
              command: 'proposeDepositProductRetirement',
              versionId: String(fd.get('versionId') ?? ''),
              effectiveFrom: String(fd.get('effectiveFrom') ?? ''),
              reason: String(fd.get('reason') ?? '').trim(),
              evidenceHash: String(fd.get('evidenceHash') ?? '').trim(),
            });
          }}
        >
          <label className="workspace-field">
            <span>{copy.customerDepositProductTemplate}</span>
            <select name="versionId" className="form-control" required defaultValue={approvedTemplates[0]?.id ?? ''}>
              {approvedTemplates.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.code} · {v.versionCode}{data.retiredDepositVersionIds.includes(v.id) ? ' (RETIRED)' : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="workspace-field">
            <span>{copy.customerEffectiveFromLabel}</span>
            <input name="effectiveFrom" type="date" className="form-control" required />
          </label>
          <label className="workspace-field">
            <span>{copy.customerVoucherReasonLabel}</span>
            <input name="reason" className="form-control" minLength={3} required />
          </label>
          <label className="workspace-field">
            <span>{copy.fileChecksum}</span>
            <input name="evidenceHash" className="form-control" pattern="[a-fA-F0-9]{64}" required />
          </label>
          <div className="workspace-form-actions">
            <button type="submit" className="btn btn-secondary" disabled={busy}>{copy.customerRetireProductBtn}</button>
          </div>
        </form>
      )}

      {reviewer === 'checker' && data.pendingGovernance.filter((g) => g.entityType === 'nidhi_deposit_product_retire').length > 0 && (
        <form
          className="workspace-inline-form"
          onSubmit={(event) => {
            event.preventDefault();
            const fd = new FormData(event.currentTarget);
            void send({ command: 'approveDepositProductRetirement', approvalId: String(fd.get('approvalId') ?? '') });
          }}
        >
          <select name="approvalId" className="form-control" required>
            {data.pendingGovernance
              .filter((g) => g.entityType === 'nidhi_deposit_product_retire')
              .map((g) => <option key={g.id} value={g.id}>{g.entityId}</option>)}
          </select>
          <button type="submit" className="btn btn-primary" disabled={busy}>{copy.customerRetireProductBtn}</button>
        </form>
      )}

      <div className="workspace-subtable">
        <h3>{copy.customerLoanSchemesTitle} ({data.loanSchemes.length})</h3>
        {reviewer === 'maker' && (
          <form
            className="workspace-form-grid"
            onSubmit={(event) => {
              event.preventDefault();
              const fd = new FormData(event.currentTarget);
              void send({
                command: 'proposeLoanScheme',
                scheme: {
                  code: String(fd.get('code') ?? '').trim(),
                  versionCode: String(fd.get('versionCode') ?? 'v1').trim(),
                  securityType: String(fd.get('securityType') ?? 'GOLD_ORNAMENTS'),
                  calculationRule: 'REDUCING_BALANCE',
                  annualRatePct: String(fd.get('annualRatePct') ?? '14.50').trim(),
                  maxLtvPct: String(fd.get('maxLtvPct') ?? '75.00').trim(),
                  minTenureMonths: Number(fd.get('minTenureMonths') ?? 3),
                  maxTenureMonths: Number(fd.get('maxTenureMonths') ?? 12),
                  effectiveFrom: String(fd.get('effectiveFrom') ?? ''),
                  effectiveTo: String(fd.get('effectiveTo') ?? ''),
                  evidenceHash: String(fd.get('evidenceHash') ?? '').trim(),
                },
              });
            }}
          >
            <label className="workspace-field"><span>{copy.customerDepositProductLabel}</span>
              <input name="code" className="form-control" required /></label>
            <label className="workspace-field"><span>{copy.customerWithholdingPolicyCode}</span>
              <input name="versionCode" className="form-control" defaultValue="v1" required /></label>
            <label className="workspace-field"><span>{copy.customerTraceKindLabel}</span>
              <select name="securityType" className="form-control" defaultValue="GOLD_ORNAMENTS">
                <option value="GOLD_ORNAMENTS">GOLD_ORNAMENTS</option>
                <option value="PROPERTY_MORTGAGE">PROPERTY_MORTGAGE</option>
                <option value="FD_LIEN">FD_LIEN</option>
                <option value="GOVT_SECURITIES">GOVT_SECURITIES</option>
              </select></label>
            <label className="workspace-field"><span>{copy.customerDepositBandRate}</span>
              <input name="annualRatePct" className="form-control" defaultValue="14.50" required /></label>
            <label className="workspace-field"><span>Max LTV (%)</span>
              <input name="maxLtvPct" className="form-control" defaultValue="75.00" required /></label>
            <label className="workspace-field"><span>{copy.tenureMonths} (Min/Max)</span>
              <input name="minTenureMonths" type="number" min={1} defaultValue={3} className="form-control" required /></label>
            <label className="workspace-field"><span>{copy.tenureMonths} (Max)</span>
              <input name="maxTenureMonths" type="number" min={1} defaultValue={12} className="form-control" required /></label>
            <label className="workspace-field"><span>{copy.customerPeriodFromLabel}</span>
              <input name="effectiveFrom" type="date" className="form-control" required /></label>
            <label className="workspace-field"><span>{copy.customerPeriodToLabel}</span>
              <input name="effectiveTo" type="date" className="form-control" required /></label>
            <label className="workspace-field"><span>{copy.fileChecksum}</span>
              <input name="evidenceHash" className="form-control" pattern="[a-fA-F0-9]{64}" required /></label>
            <div className="workspace-form-actions">
              <button type="submit" className="btn btn-secondary" disabled={busy}>{copy.customerProposeLoanSchemeBtn}</button>
            </div>
          </form>
        )}
        {reviewer === 'checker' && data.pendingGovernance.filter((g) => g.entityType === 'nidhi_loan_scheme').length > 0 && (
          <form
            className="workspace-inline-form"
            onSubmit={(event) => {
              event.preventDefault();
              const fd = new FormData(event.currentTarget);
              void send({ command: 'approveLoanScheme', approvalId: String(fd.get('approvalId') ?? '') });
            }}
          >
            <select name="approvalId" className="form-control" required>
              {data.pendingGovernance
                .filter((g) => g.entityType === 'nidhi_loan_scheme')
                .map((g) => <option key={g.id} value={g.id}>{g.entityId}</option>)}
            </select>
            <button type="submit" className="btn btn-primary" disabled={busy}>{copy.approveButton}</button>
          </form>
        )}
      </div>
    </section>
  );
}
