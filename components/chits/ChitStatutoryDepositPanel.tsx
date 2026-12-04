'use client';

import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import {
  recordChitStatutoryDepositAction,
  releaseChitStatutoryDepositAction,
} from '@/app/(dashboard)/[module]/chits/actions';
import { formatCurrency, formatDate } from '@/lib/utils';

export type StatutoryDepositItem = {
  id: string;
  periodNumber: number;
  depositName: string;
  depositType: string;
  bankName: string;
  bankBranch?: string | null;
  receiptOrFdrNo: string;
  registrarOffice?: string | null;
  depositAmount: number;
  depositDate: string;
  releaseRule: string;
  eligibleReleaseDate?: string | null;
  status: string;
  effectiveStatus: string;
  releasedAt?: string | null;
  releaseOrderNo?: string | null;
  releasedAmount?: number | null;
  creditedToCompanyLedger: boolean;
  notes?: string | null;
};

type Props = {
  groupId: string;
  groupName: string;
  chitValue: number;
  approvedBank?: string | null;
  registrarOffice?: string | null;
  deposits: StatutoryDepositItem[];
  currencySymbol: string;
  dict?: any;
};

const DEPOSIT_TYPE_LABELS: Record<string, string> = {
  APPROVED_BANK_FDR: 'Approved Bank FDR (Sec. 20)',
  GOVERNMENT_TREASURY: 'Government Treasury Deposit',
  POST_OFFICE_PLEDGED: 'Post Office Savings (Pledged)',
  BANK_GUARANTEE: 'Approved Bank Guarantee',
};

const RELEASE_RULE_LABELS: Record<string, string> = {
  TWO_MONTHS: '2 Months Statutory Lock-in',
  REGISTRAR_ORDER: 'Until Registrar Release Order',
  CHIT_COMPLETION: 'Until Chit Completion',
  CUSTOM_DATE: 'Custom Release Date',
};

function addTwoMonthsIso(dateStr: string): string {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  d.setMonth(d.getMonth() + 2);
  return d.toISOString().slice(0, 10);
}

export default function ChitStatutoryDepositPanel({
  groupId,
  groupName,
  chitValue,
  approvedBank,
  registrarOffice,
  deposits,
  currencySymbol,
  dict,
}: Props) {
  const router = useRouter();
  const c = dict?.chits || {};
  const todayIso = new Date().toISOString().slice(0, 10);

  const [showRecordModal, setShowRecordModal] = useState(false);
  const [releaseTarget, setReleaseTarget] = useState<StatutoryDepositItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Record form state
  const [periodNumber, setPeriodNumber] = useState('1');
  const [depositName, setDepositName] = useState(
    'Foreman Statutory Security Deposit (Registrar FDR)',
  );
  const [depositType, setDepositType] = useState('APPROVED_BANK_FDR');
  const [bankName, setBankName] = useState(approvedBank || '');
  const [bankBranch, setBankBranch] = useState('');
  const [receiptOrFdrNo, setReceiptOrFdrNo] = useState('');
  const [regOffice, setRegOffice] = useState(registrarOffice || '');
  const [depositAmount, setDepositAmount] = useState(String(chitValue || ''));
  const [depositDate, setDepositDate] = useState(todayIso);
  const [releaseRule, setReleaseRule] = useState('TWO_MONTHS');
  const [customReleaseDate, setCustomReleaseDate] = useState('');
  const [notes, setNotes] = useState('');

  // Release form state
  const [releaseOrderNo, setReleaseOrderNo] = useState('');
  const [releasedAt, setReleasedAt] = useState(todayIso);
  const [releasedAmount, setReleasedAmount] = useState('');
  const [creditToCompanyLedger, setCreditToCompanyLedger] = useState(false);
  const [forceEarlyRelease, setForceEarlyRelease] = useState(false);
  const [releaseNotes, setReleaseNotes] = useState('');

  async function handleRecordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await recordChitStatutoryDepositAction({
      chitGroupId: groupId,
      periodNumber: Number(periodNumber) || 1,
      depositName,
      depositType: depositType as any,
      bankName,
      bankBranch: bankBranch || null,
      receiptOrFdrNo,
      registrarOffice: regOffice || null,
      depositAmount: Number(depositAmount) || 0,
      depositDate,
      releaseRule: releaseRule as any,
      customReleaseDate: releaseRule === 'CUSTOM_DATE' ? customReleaseDate || null : null,
      notes: notes || null,
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error || 'Failed to record statutory deposit');
      return;
    }
    setShowRecordModal(false);
    setReceiptOrFdrNo('');
    setNotes('');
    router.refresh();
  }

  async function handleReleaseSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!releaseTarget) return;
    setBusy(true);
    setError(null);
    const res = await releaseChitStatutoryDepositAction({
      chitGroupId: groupId,
      depositId: releaseTarget.id,
      releaseOrderNo,
      releasedAt,
      releasedAmount: Number(releasedAmount) || releaseTarget.depositAmount,
      creditToCompanyLedger,
      forceEarlyRelease,
      notes: releaseNotes || null,
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error || 'Failed to release statutory deposit');
      return;
    }
    setReleaseTarget(null);
    setReleaseOrderNo('');
    setReleaseNotes('');
    router.refresh();
  }

  return (
    <div
      className="card"
      style={{
        marginTop: '14px',
        padding: '16px 18px',
        border: '1px solid var(--border)',
        background: 'var(--surface)',
        borderRadius: '14px',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          flexWrap: 'wrap',
          marginBottom: '12px',
        }}
      >
        <div>
          <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text)' }}>
            {c.statutoryDepositTitle || '1st Auction / Registrar Statutory Deposit (Off Company Ledger)'}
          </h3>
          <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            {c.statutoryDepositSubtitle ||
              'Records Section 20 / Period-1 Registrar FDR or security deposits outside company operating ledgers until released (default 2-month lock-in).'}
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => {
            setError(null);
            setShowRecordModal(true);
          }}
        >
          + {c.recordStatutoryDepositBtn || 'Record Registrar Deposit'}
        </button>
      </div>

      {deposits.length === 0 ? (
        <div
          style={{
            padding: '14px 16px',
            borderRadius: '10px',
            border: '1px dashed var(--border)',
            background: 'var(--bg)',
            fontSize: '0.85rem',
            color: 'var(--text-secondary)',
          }}
        >
          {c.noStatutoryDeposits ||
            'No Registrar statutory deposit recorded yet for this chit group.'}
        </div>
      ) : (
        <div style={{ display: 'grid', gap: '10px' }}>
          {deposits.map((dep) => {
            const isReleased = dep.effectiveStatus === 'released_withdrawn';
            const isEligible = dep.effectiveStatus === 'eligible_for_release';
            return (
              <div
                key={dep.id}
                style={{
                  padding: '12px 14px',
                  borderRadius: '10px',
                  border: '1px solid var(--border)',
                  background: 'var(--bg)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'grid', gap: '4px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: '0.9rem', color: 'var(--text)' }}>
                      {dep.depositName}
                    </strong>
                    <span className="badge badge-info" style={{ fontSize: '0.7rem' }}>
                      Cycle {dep.periodNumber} · {DEPOSIT_TYPE_LABELS[dep.depositType] || dep.depositType}
                    </span>
                    <span
                      className={`badge ${
                        isReleased
                          ? 'badge-success'
                          : isEligible
                            ? 'badge-warning'
                            : 'badge-secondary'
                      }`}
                      style={{ fontSize: '0.7rem' }}
                    >
                      {isReleased
                        ? 'Released & Withdrawn'
                        : isEligible
                          ? 'Eligible for Release'
                          : 'Pledged (Off Company Ledger)'}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                    <strong>{formatCurrency(dep.depositAmount, currencySymbol)}</strong> ·{' '}
                    {dep.bankName}
                    {dep.bankBranch ? ` (${dep.bankBranch})` : ''} · Ref: <code>{dep.receiptOrFdrNo}</code> ·{' '}
                    Deposited: {formatDate(dep.depositDate)}
                    {dep.eligibleReleaseDate
                      ? ` · Eligible Release: ${formatDate(dep.eligibleReleaseDate)}`
                      : ''}
                    {` · ${RELEASE_RULE_LABELS[dep.releaseRule] || dep.releaseRule}`}
                  </div>
                  {isReleased && (
                    <div style={{ fontSize: '0.78rem', color: 'var(--success)' }}>
                      Released on {dep.releasedAt ? formatDate(dep.releasedAt) : '—'} · Order:{' '}
                      <code>{dep.releaseOrderNo}</code> ·{' '}
                      {dep.creditedToCompanyLedger
                        ? 'Credited to Company Ledger'
                        : 'Kept outside Company Ledger'}
                    </div>
                  )}
                </div>

                {!isReleased && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setError(null);
                      setReleaseTarget(dep);
                      setReleasedAmount(String(dep.depositAmount));
                      setCreditToCompanyLedger(false);
                      setForceEarlyRelease(false);
                    }}
                  >
                    {c.releaseDepositBtn || 'Release / Withdraw'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {showRecordModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 10050,
              background: 'rgba(15, 23, 42, 0.58)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '16px',
            }}
          >
            <form
              onSubmit={handleRecordSubmit}
              style={{
                width: '100%',
                maxWidth: '560px',
                maxHeight: '90vh',
                overflowY: 'auto',
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                borderRadius: '14px',
                padding: '20px',
                boxShadow: '0 20px 50px rgba(0,0,0,0.28)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <h4 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--text)' }}>
                  Record Statutory Registrar Deposit — {groupName}
                </h4>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowRecordModal(false)}>
                  ✕
                </button>
              </div>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: 0 }}>
                Recorded strictly as a pledged statutory deposit — will <strong>not</strong> post to the company operating ledger.
              </p>

              {error && (
                <div className="alert alert-danger" style={{ marginBottom: '10px', fontSize: '0.82rem' }}>
                  {error}
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div className="form-group">
                  <label className="form-label">Auction Cycle #</label>
                  <input type="number" min={1} className="form-control" value={periodNumber} onChange={(e) => setPeriodNumber(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label className="form-label">Deposit Type</label>
                  <select className="form-control" value={depositType} onChange={(e) => setDepositType(e.target.value)}>
                    {Object.entries(DEPOSIT_TYPE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Statutory Deposit Name</label>
                <input type="text" className="form-control" value={depositName} onChange={(e) => setDepositName(e.target.value)} required />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div className="form-group">
                  <label className="form-label">Approved Bank / Treasury *</label>
                  <input type="text" className="form-control" value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="e.g. SBI / Indian Bank" required />
                </div>
                <div className="form-group">
                  <label className="form-label">Bank Branch</label>
                  <input type="text" className="form-control" value={bankBranch} onChange={(e) => setBankBranch(e.target.value)} placeholder="Optional" />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div className="form-group">
                  <label className="form-label">FDR / Receipt No. *</label>
                  <input type="text" className="form-control" value={receiptOrFdrNo} onChange={(e) => setReceiptOrFdrNo(e.target.value)} placeholder="e.g. FDR-2026-001" required />
                </div>
                <div className="form-group">
                  <label className="form-label">Registrar Office</label>
                  <input type="text" className="form-control" value={regOffice} onChange={(e) => setRegOffice(e.target.value)} placeholder="Registrar of Chits" />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div className="form-group">
                  <label className="form-label">Deposit Amount ({currencySymbol}) *</label>
                  <input type="number" step="0.01" min={1} className="form-control" value={depositAmount} onChange={(e) => setDepositAmount(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label className="form-label">Deposit Date *</label>
                  <input type="date" className="form-control" value={depositDate} onChange={(e) => setDepositDate(e.target.value)} required />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div className="form-group">
                  <label className="form-label">Release / Withdrawal Rule</label>
                  <select className="form-control" value={releaseRule} onChange={(e) => setReleaseRule(e.target.value)}>
                    {Object.entries(RELEASE_RULE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">
                    {releaseRule === 'CUSTOM_DATE' ? 'Custom Release Date' : 'Calculated Release Date'}
                  </label>
                  {releaseRule === 'CUSTOM_DATE' ? (
                    <input type="date" className="form-control" value={customReleaseDate} onChange={(e) => setCustomReleaseDate(e.target.value)} required />
                  ) : (
                    <input
                      type="text"
                      className="form-control"
                      readOnly
                      value={
                        releaseRule === 'TWO_MONTHS'
                          ? addTwoMonthsIso(depositDate)
                          : releaseRule === 'CHIT_COMPLETION'
                            ? 'At Chit Completion'
                            : 'On Registrar Sanction Order'
                      }
                    />
                  )}
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Notes</label>
                <textarea className="form-control" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '14px' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowRecordModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
                  {busy ? 'Saving...' : 'Save Statutory Deposit'}
                </button>
              </div>
            </form>
          </div>,
          document.body,
        )}

      {releaseTarget &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 10050,
              background: 'rgba(15, 23, 42, 0.58)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '16px',
            }}
          >
            <form
              onSubmit={handleReleaseSubmit}
              style={{
                width: '100%',
                maxWidth: '480px',
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                borderRadius: '14px',
                padding: '20px',
                boxShadow: '0 20px 50px rgba(0,0,0,0.28)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <h4 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--text)' }}>
                  Release Statutory Deposit ({releaseTarget.receiptOrFdrNo})
                </h4>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setReleaseTarget(null)}>
                  ✕
                </button>
              </div>

              {error && (
                <div className="alert alert-danger" style={{ marginBottom: '10px', fontSize: '0.82rem' }}>
                  {error}
                </div>
              )}

              <div className="form-group">
                <label className="form-label">Registrar Release / Sanction Order No. *</label>
                <input type="text" className="form-control" value={releaseOrderNo} onChange={(e) => setReleaseOrderNo(e.target.value)} placeholder="e.g. ROC-REL-2026-88" required />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div className="form-group">
                  <label className="form-label">Release Date *</label>
                  <input type="date" className="form-control" value={releasedAt} onChange={(e) => setReleasedAt(e.target.value)} required />
                </div>
                <div className="form-group">
                  <label className="form-label">Withdrawn Amount ({currencySymbol}) *</label>
                  <input type="number" step="0.01" min={1} className="form-control" value={releasedAmount} onChange={(e) => setReleasedAmount(e.target.value)} required />
                </div>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem', margin: '8px 0' }}>
                <input type="checkbox" checked={creditToCompanyLedger} onChange={(e) => setCreditToCompanyLedger(e.target.checked)} />
                Credit withdrawn amount into Company Operating Ledger
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem', margin: '8px 0' }}>
                <input type="checkbox" checked={forceEarlyRelease} onChange={(e) => setForceEarlyRelease(e.target.checked)} />
                Early release override (if before lock-in date with Registrar order)
              </label>

              <div className="form-group">
                <label className="form-label">Release Notes</label>
                <textarea className="form-control" rows={2} value={releaseNotes} onChange={(e) => setReleaseNotes(e.target.value)} />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '14px' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setReleaseTarget(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
                  {busy ? 'Releasing...' : 'Confirm Release'}
                </button>
              </div>
            </form>
          </div>,
          document.body,
        )}
    </div>
  );
}
