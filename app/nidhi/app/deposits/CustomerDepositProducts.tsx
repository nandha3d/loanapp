'use client';

import { useState } from 'react';
import CustomerPolicyDecisionPanel from '@/components/nidhi/CustomerPolicyDecisionPanel';
import type { en } from '@/i18n/en';
import type { getNidhiCustomerDepositsData } from '@/lib/nidhi/customerDeposits';

type Data = Awaited<ReturnType<typeof getNidhiCustomerDepositsData>>;
type MasterData = Pick<Data, 'limits' | 'productVersions' | 'activePolicyVersionId'> & {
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
        approvedTemplates.length === 0 ? <p className="workspace-muted">{copy.customerDepositTemplateRequired}</p> :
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
    </section>
  );
}
