'use client';

import { useMemo, useState, useEffect } from 'react';
import QRCode from 'qrcode';
import { formatCurrency, formatDate, formatDateTime, formatTime, getBadgeClass, calcPercentage } from '@/lib/utils';
import { markInstalmentPaid, markLoanCollection, requestCollectionEdit, correctInstalmentPaymentAction, waiveLoanPenalty, settleLoanPenalty, requestPenaltyWaiver, closeLoan, renewLoan, precloseLoanAdmin, getForeclosureQuote, recordGoldServicing, recordBankRepledge, partPayPrincipal, fullCloseLoan } from './actions';
import { createSelfPayLinkAction } from '../../collection/runActions';
import Link from '@/components/layout/DashboardLink';
import { useRouter } from 'next/navigation';
import { calculateCreditScore } from '@/lib/creditScore';
import { getCreditScoreGaugePresentation } from '@/lib/creditScoreGauge';
import NachPanel from './NachPanel';
import LoanPrecloseRequest from './LoanPrecloseRequest';
import Modal from '@/components/Modal';
import PenaltyResolutionModal, { penaltyOutcomeText, type PenaltyOutcome, type PenaltyResolution } from './PenaltyResolutionModal';
import LoanTimeline from './LoanTimeline';
import { useDashboardPath } from '@/components/layout/useDashboardPath';
import { useRegisterBreadcrumbLabel } from '@/components/layout/BreadcrumbLabelContext';
import type { ExtendedScheduleResult } from '@/lib/restructure';
import { formatBusinessDate } from '@/lib/businessTime';

const CreditScoreGauge = ({ score, grade }: { score: number, grade: string }) => {
  const gauge = getCreditScoreGaugePresentation(score, grade);

  return (
    <div style={{ textAlign: 'center', width: '120px' }}>
      <div style={{ position: 'relative', height: '65px', overflow: 'hidden', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end' }}>
        <svg viewBox="0 0 100 55" role="img" aria-label={gauge.ariaLabel} style={{ width: '110px' }}>
          <path d="M 10 50 A 40 40 0 0 1 90 50" fill="none" stroke="#F1F5F9" strokeWidth="10" strokeLinecap="round" />
          <path d="M 10 50 A 40 40 0 0 1 30 15.3" fill="none" stroke="#EF4444" strokeWidth="10" />
          <path d="M 30 15.3 A 40 40 0 0 1 50 10" fill="none" stroke="#F59E0B" strokeWidth="10" />
          <path d="M 50 10 A 40 40 0 0 1 70 15.3" fill="none" stroke="#EAB308" strokeWidth="10" />
          <path d="M 70 15.3 A 40 40 0 0 1 90 50" fill="none" stroke="#16A34A" strokeWidth="10" />
          <g style={{ transform: `rotate(${gauge.rotation}deg)`, transformOrigin: '50px 50px', transition: 'all 1s cubic-bezier(0.34, 1.56, 0.64, 1)' }}>
            <circle cx="50" cy="10" r="5" fill="#FFF" stroke={gauge.color} strokeWidth="2" />
          </g>
        </svg>
        <div style={{ position: 'absolute', bottom: '2px', fontSize: '1.6rem', fontWeight: 900, color: 'var(--text)', letterSpacing: '-0.5px' }}>{score}</div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '.55rem', color: 'var(--text-light)', marginTop: '-8px', padding: '0 8px', fontWeight: 700, width: '110px', margin: '0 auto' }}>
        <span>300</span>
        <span>850</span>
      </div>
      <div style={{ fontSize: '.68rem', fontWeight: 800, color: gauge.color, textTransform: 'uppercase', letterSpacing: '0.5px', marginTop: '2px' }}>{grade}</div>
    </div>
  );
};

// Gold pledge servicing panel — outstanding, interest due, redemption + actions.
// Schedule "Time": shown only when money is on the row. An edited payment
// shows its edit time (MONEY-34); the date is added when it was not the due day.
function receivedStamp(row: { receivedAmount?: unknown; receivedAt?: string | Date | null; correctedAt?: string | Date | null; dueDate: string | Date }): string | null {
  if (!(Number(row.receivedAmount) > 0)) return null;
  const at = row.correctedAt ?? row.receivedAt;
  if (!at) return null;
  return formatDate(at) === formatDate(row.dueDate) ? formatTime(at) : formatDateTime(at);
}

function GoldServicingPanel({ data, loanId, currencySymbol, d }: { data: any; loanId: string; currencySymbol: string; d: any }) {
  const [interestAmt, setInterestAmt] = useState<number>(Math.round(Number(data?.interestDue) || Number(data?.monthlyInterest) || 0));
  const [partAmt, setPartAmt] = useState<number>(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [repledgeOpen, setRepledgeOpen] = useState(false);
  const fmt = (n: number) => formatCurrency(Number(n) || 0, currencySymbol); // DEC-03
  const closed = data?.status === 'closed';

  const run = async (action: 'interest' | 'part' | 'redeem' | 'takeover', amount: number) => {
    if (busy) return;
    if ((action === 'interest' || action === 'part') && (!amount || amount <= 0)) return;
    if (action === 'redeem' && !window.confirm(`Redeem this pledge for ${fmt(data?.redemptionAmount)}? This closes the loan and releases the ornaments.`)) return;
    setBusy(action);
    const res = await recordGoldServicing(loanId, action, amount);
    setBusy(null);
    if (res && 'error' in res && res.error) { alert(res.error); return; }
    window.location.reload();
  };

  return (
    <div className="card" style={{ borderTop: '3px solid var(--primary)', marginBottom: 16 }}>
      <div className="card-header"><h3>🏅 {d.goldPledgeServicing}</h3>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <a href={`/api/loans/${loanId}/gold-receipt`} target="_blank" rel="noreferrer" style={{ fontSize: '.82rem', color: 'var(--primary)', fontWeight: 600, textDecoration: 'none' }}>🧾 {d.receiptWord}</a>
          {closed && <span className="badge" style={{ background: 'var(--success-bg,#dcfce7)', color: 'var(--success)' }}>{d.redeemed}</span>}
        </div>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, padding: '4px 0 14px' }}>
        <div><div style={{ fontSize: '.75rem', color: 'var(--text-secondary)' }}>{d.outstanding}</div><b>{fmt(data?.outstandingPrincipal)}</b></div>
        <div><div style={{ fontSize: '.75rem', color: 'var(--text-secondary)' }}>{d.monthlyInterest}</div><b>{fmt(data?.monthlyInterest)}</b></div>
        <div><div style={{ fontSize: '.75rem', color: 'var(--text-secondary)' }}>{d.interestDueLabel} ({data?.monthsDue})</div><b>{fmt(data?.interestDue)}</b></div>
        <div><div style={{ fontSize: '.75rem', color: 'var(--text-secondary)' }}>{d.redemption}</div><b>{fmt(data?.redemptionAmount)}</b></div>
      </div>
      {!closed && data?.canManage !== false && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end' }}>
          <div className="form-group" style={{ flex: '0 1 160px' }}>
            <label className="form-label">{d.payInterest}</label>
            <input type="number" className="form-control" value={interestAmt} onChange={e => setInterestAmt(Number(e.target.value))} />
          </div>
          <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => run('interest', interestAmt)}>{busy === 'interest' ? '…' : d.payInterest}</button>
          <div className="form-group" style={{ flex: '0 1 160px' }}>
            <label className="form-label">{d.partPaymentLabel}</label>
            <input type="number" className="form-control" value={partAmt || ''} onChange={e => setPartAmt(Number(e.target.value))} placeholder="0" />
          </div>
          <button type="button" className="btn btn-ghost" disabled={!!busy} onClick={() => run('part', partAmt)}>{busy === 'part' ? '…' : d.partPayBtn}</button>
          <button type="button" className="btn btn-ghost" style={{ color: 'var(--danger)', borderColor: 'var(--danger)' }} disabled={!!busy || data?.canRelease === false} onClick={() => run('redeem', Number(data?.redemptionAmount) || 0)}>{busy === 'redeem' ? '…' : d.redeemClose}</button>
          <button type="button" className="btn btn-ghost" disabled={!!busy || data?.canRelease === false} onClick={() => { if (window.confirm(d.takeoverConfirm)) run('takeover', 0); }}>{busy === 'takeover' ? '…' : d.takeOver}</button>
          <button type="button" className="btn btn-ghost" disabled={data?.custodyEnabled && !data?.canRepledge} onClick={() => setRepledgeOpen(o => !o)}>🏦 {d.bankRepledge}</button>
        </div>
      )}
      {data?.bankCustody?.map((row: any) => (
        <form key={row.id} style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginTop: 12 }}
          onSubmit={async e => {
            e.preventDefault();
            if (busy || !row.canReturn) return;
            const referenceNo = String(new FormData(e.currentTarget).get('referenceNo') || '').trim();
            if (!referenceNo) return;
            setBusy(row.id);
            const result = await recordBankRepledge(loanId, { action: 'bank_return', repledgeId: row.id, referenceNo });
            setBusy(null);
            if (result.error) { alert(result.error); return; }
            window.location.reload();
          }}>
          <span>{d.bankHold} · {row.bankName} · {row.referenceNo} · {fmt(row.amountGivenByBank)}</span>
          {row.canReturn && <>
            <input className="form-control" style={{ flex: '1 1 180px' }} name="referenceNo" required maxLength={190}
              placeholder={d.bankEvidence} aria-label={d.bankEvidence} />
            <button className="btn btn-primary" type="submit" disabled={!!busy}>{d.bankReturn}</button>
          </>}
        </form>
      ))}
      {!closed && repledgeOpen && <RepledgePanel loanId={loanId} fmt={fmt} d={d} />}
      {Array.isArray(data?.payments) && data.payments.length > 0 && (
        <div style={{ marginTop: 14 }}>
          <div style={{ fontSize: '.75rem', color: 'var(--text-secondary)', marginBottom: 4 }}>{d.historyWord}</div>
          {data.payments.slice(0, 6).map((p: any) => (
            <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '.85rem', padding: '3px 0', borderTop: '1px solid var(--border)' }}>
              <span>{p.paymentType} · {new Date(p.paymentDate).toLocaleDateString('en-IN')}</span>
              <span>{fmt(p.amount)} · {p.paymentMode}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// Bank repledge form — record re-pledging the gold to a bank for liquidity.
function RepledgePanel({ loanId, fmt, d }: { loanId: string; fmt: (n: number) => string; d: any }) {
  const [f, setF] = useState<any>({ bankName: '', bankDate: new Date().toISOString().slice(0, 10), referenceNo: '', amountGivenByBank: '', interestRate: '', processingFee: '', staffName: '' });
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState(false);
  const set = (k: string, v: string) => { setF((p: any) => ({ ...p, [k]: v })); setOk(false); };
  const save = async () => {
    if (!f.bankName.trim() || busy) return;
    setBusy(true);
    const res = await recordBankRepledge(loanId, {
      bankName: f.bankName, bankDate: f.bankDate, referenceNo: f.referenceNo || null,
      amountGivenByBank: Number(f.amountGivenByBank) || 0,
      interestRate: f.interestRate ? Number(f.interestRate) : null,
      processingFee: Number(f.processingFee) || 0, staffName: f.staffName || null,
    });
    setBusy(false);
    if (res && 'error' in res && res.error) { alert(res.error); return; }
    setOk(true);
    window.location.reload();
  };
  const inp = (k: string, ph: string, type = 'text') => (
    <input type={type} className="form-control" value={f[k]} onChange={e => set(k, e.target.value)} placeholder={ph} style={{ flex: '1 1 130px' }} />
  );
  return (
    <div style={{ marginTop: 12, padding: 12, border: '1px solid var(--border)', borderRadius: 10, background: 'var(--bg,#fafafa)' }}>
      <div style={{ fontWeight: 600, marginBottom: 8 }}>🏦 {d.bankRepledge}</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {inp('bankName', d.bankNameRequired)}
        {inp('bankDate', '', 'date')}
        {inp('referenceNo', d.referenceNo)}
        {inp('amountGivenByBank', d.amountByBank, 'number')}
        {inp('interestRate', d.interestPct, 'number')}
        {inp('processingFee', d.processingFee, 'number')}
        {inp('staffName', d.staffWord)}
      </div>
      <div style={{ marginTop: 10, display: 'flex', gap: 12, alignItems: 'center' }}>
        <button type="button" className="btn btn-primary" disabled={busy || !f.bankName.trim()} onClick={save}>{busy ? d.savingWord : d.saveRepledge}</button>
        {ok && <span style={{ color: 'var(--success)', fontSize: '.85rem' }}>✓ {d.recordedOk}</span>}
      </div>
    </div>
  );
}

export default function LoanDetailClient({
  loan,
  currencySymbol,
  dict,
  userRole,
  userId,
  receiptPdfEnabled = false,
  upiId = '',
  payeeName = 'ZoloFund',
  goldServicing = null,
  agentPrecloseEnabled = false,
  precloseRequest = null,
  foreclosureEnabled = false,
}: {
  loan: any;
  currencySymbol: string;
  dict: any;
  userRole: string;
  userId?: string;
  receiptPdfEnabled?: boolean;
  upiId?: string;
  payeeName?: string;
  goldServicing?: any;
  agentPrecloseEnabled?: boolean;
  precloseRequest?: { status: string; reviewNotes: string | null } | null;
  foreclosureEnabled?: boolean;
}) {
  const d = dict.loanDetail;
  const router = useRouter();
  const dashboardPath = useDashboardPath();
  useRegisterBreadcrumbLabel(loan.loanCode, loan.customer?.name ? `${loan.loanCode} — ${loan.customer.name}` : loan.loanCode);
  const isAdmin = userRole === 'admin' || userRole === 'superadmin' || userRole === 'developer';
  const totalCollected = Number(loan.totalCollected || 0);
  const outstanding = Number(loan.metrics?.totalOutstanding ?? 0);
  
  const [viewMode, setViewMode] = useState<'actual' | 'distributed' | 'recent_first'>('actual');
  const [restructureToggle, setShowRestructuredRates] = useState(false);
  const [highlightedInstalmentNo, setHighlightedInstalmentNo] = useState<number | null>(null);

  const scrollToInstalment = (instalmentNo: number) => {
    setHighlightedInstalmentNo(instalmentNo);
    setTimeout(() => {
      const el = document.getElementById(`inst-row-${instalmentNo}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 50);
    // Clear highlight after 2.5 seconds
    setTimeout(() => {
      setHighlightedInstalmentNo(null);
    }, 2500);
  };



  const displayInstalments = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0); // Start of today (don't mark missed until tomorrow)

    const toDateStr = (dateInput: Date | string) => {
      const d = new Date(dateInput);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      return `${yyyy}-${mm}-${dd}`;
    };

    const todayStr = toDateStr(today);

    if (viewMode === 'actual') {
      return loan.instalments.map((inst: any) => {
        // Past the term the server sends the date ledger (EXT-1): cash filled
        // oldest-due-first, so the rows show the dues actually still unpaid.
        if (inst.ledgerStatus) {
          return { ...inst, receivedAmount: inst.ledgerReceivedAmount, status: inst.ledgerStatus };
        }
        const dueDate = new Date(inst.dueDate);
        dueDate.setHours(0, 0, 0, 0);
        const isPaid = Number(inst.receivedAmount) >= Number(inst.dueAmount);
        const isPartial = Number(inst.receivedAmount) > 0 && Number(inst.receivedAmount) < Number(inst.dueAmount);
        
        let dynamicStatus = inst.status;
        if (inst.status !== 'paid' && inst.status !== 'partial' && inst.status !== 'waived') {
          if (isPaid) {
            dynamicStatus = 'paid';
          } else if (isPartial) {
            dynamicStatus = 'partial';
          } else if (dueDate < today) {
            dynamicStatus = 'missed';
          } else if (toDateStr(dueDate) === todayStr) {
            dynamicStatus = 'due today';
          }
        }
        return { ...inst, status: dynamicStatus };
      });
    }
    
    const dist = JSON.parse(JSON.stringify(loan.instalments));
    let remaining = totalCollected;

    if (viewMode === 'distributed') {
      // DEC-03 (B): The server computes the distributed waterfall view
      // (lib/repayments.ts distributeScheduleView). Web renders server figures
      // directly and never recalculates or redistributes cash locally.
      if (loan.distributedInstalments && loan.distributedInstalments.length > 0) {
        return loan.distributedInstalments;
      }
      for (const inst of dist) {
        const due = Number(inst.dueAmount);
        if (remaining >= due) {
          inst.receivedAmount = due;
          inst.status = 'paid';
          remaining -= due;
        } else if (remaining > 0) {
          inst.receivedAmount = remaining;
          inst.status = 'partial';
          remaining = 0;
        } else {
          inst.receivedAmount = 0;
          const dueDate = new Date(inst.dueDate);
          dueDate.setHours(0, 0, 0, 0);
          inst.status = inst.status === 'waived'
            ? 'waived'
            : (dueDate < today ? 'missed' : (toDateStr(dueDate) === todayStr ? 'due today' : 'upcoming'));
        }
      }
      return dist;
    }
    return dist;
  }, [loan.instalments, loan.distributedInstalments, viewMode, totalCollected]);

  // LD-02: every figure below is computed once on the server (GET /api/v1/loans/[id]
  // metrics, restructure, extendedSchedule) — the page renders, never recomputes.
  const metrics = loan.metrics ?? {};
  const dynamicRemainingCount = Number(metrics.remainingExtended ?? 0);
  // DEFAULT "extend days" projection from the server (EXT-1).
  // JSON from the API: Date fields arrive as ISO strings; every consumer below
  // goes through new Date()/formatDate.
  const extended: ExtendedScheduleResult = loan.extendedSchedule ?? {
    outstanding: 0, remainingPayments: 0, finalPartial: 0, projectedDates: [], projectedEndDate: new Date(),
    extraPeriods: 0, extendedRows: [], scheduleFinished: false, ledger: null,
  };
  // The restructured rate is for the tenure only — once the last scheduled due
  // is behind today the loan runs on extended days at the normal rate (EXT-1).
  const showRestructuredRates = restructureToggle && !extended.scheduleFinished;

  // Projected rows BEYOND the original schedule's last date — appended
  // to the schedule in extend mode so the extra days are visible.
  const projectedExtraRows = useMemo(() => {
    // DEC-03 (B): in the Distributed view the server lays extended-day cash
    // on the original rows first, so the days show only what is left (EXT-1).
    if (viewMode === 'distributed' && loan.distributedExtendedRows?.length > 0) {
      return loan.distributedExtendedRows as ExtendedScheduleResult['extendedRows'];
    }
    if (extended.extendedRows && extended.extendedRows.length > 0) {
      return extended.extendedRows;
    }
    if (extended.extraPeriods <= 0) return [];
    const per = Number(loan.perInstalment) || 0;
    const startNo = loan.totalInstalments + 1;
    const dates = extended.projectedDates.slice(-extended.extraPeriods);
    return dates.map((date, idx) => ({
      no: startNo + idx,
      date,
      amount: idx === dates.length - 1 && extended.finalPartial > 0 ? extended.finalPartial : per,
      receivedAmount: 0,
      status: 'projected' as const,
      receivedAt: null,
      collectionEntryId: null,
      paymentMode: null,
      editInstalmentId: null,
    }));
  }, [extended, loan.perInstalment, loan.totalInstalments, loan.distributedExtendedRows, viewMode]);

  const dynamicPaidCount = Number(metrics.paidPeriod ?? 0);
  const pct = loan.totalInstalments > 0 ? Math.round((dynamicPaidCount / loan.totalInstalments) * 100) : 0;
  // Restructure (keep tenure, higher rate): server restructure.* figures.
  const restructureRemainingCount = Number(loan.restructure?.remainingPeriods ?? 0);
  const adjustedInstallment = Number(loan.restructure?.restructuredRate ?? 0);
  const missedCount = Number(metrics.missedCount ?? 0);

  const serverSummary = (loan as any).penaltySummary;
  const recordedPenalty = serverSummary?.recorded ?? loan.penalties.reduce((sum: number, p: any) => sum + Number(p.grossPenalty), 0);
  const potentialPenalty = serverSummary?.potential ?? (missedCount * Number(loan.penaltyRate));
  const totalPenalty = serverSummary?.gross ?? Math.max(recordedPenalty, potentialPenalty);

  const settledPenalty = serverSummary?.settled ?? loan.penalties.reduce((sum: number, p: any) => sum + Number(p.settledAmount), 0);
  const waivedPenalty = serverSummary?.waived ?? loan.penalties.reduce((sum: number, p: any) => sum + Number(p.waivedAmount), 0);
  const netPenalty = serverSummary?.netDue ?? (totalPenalty - settledPenalty - waivedPenalty);

  const [paymentModal, setPaymentModal] = useState<any>(null);
  const [penaltyModal, setPenaltyModal] = useState<any>(null);
  const [closeModal, setCloseModal] = useState(false);
  const [renewModal, setRenewModal] = useState(false);
  const [precloseModal, setPrecloseModal] = useState(false);
  const [chequeReturned, setChequeReturned] = useState(false);
  const [foreclosureCalc, setForeclosureCalc] = useState<any>(null);
  const [foreclosureDiscount, setForeclosureDiscount] = useState<number>(0);
  // DEC-01: penalty popup before submit, outcome popup after.
  const [penaltyPopup, setPenaltyPopup] = useState(false);
  const [penaltyOutcome, setPenaltyOutcome] = useState<PenaltyOutcome | null>(null);
  const [foreclosureLoading, setForeclosureLoading] = useState<boolean>(false);
  const [loading, setLoading] = useState(false);

  // ── Interest-Only servicing ────────────────────────────────────────────────
  // These loans carry interest-only instalments with the principal as a bullet, so
  // the principal is settled through its own endpoint rather than the schedule.
  const isInterestOnlyLoan = loan.deductionType === 'interest_only';
  const monthlyRatePercent = Number(loan.interestRate ?? 0);
  const outstandingPrincipal = Math.max(
    0,
    loan.outstandingPrincipal == null ? Number(loan.principal) : Number(loan.outstandingPrincipal),
  );
  const monthlyInterest = Math.round(outstandingPrincipal * (monthlyRatePercent / 100));
  const interestCollected = Number(loan.totalCollected || 0);
  // Only dues that have already come around are payable on exit — an upcoming
  // month's interest hasn't been earned. Read from loan.instalments rather than
  // displayInstalments: the latter is a view-mode projection that reassigns
  // received amounts, so the closure figure would move when the user toggles
  // Actual/Distributed. This mirrors summarizeInterestOnlyLoan (lib/interestOnly.ts)
  // exactly, so what's shown here is what the API will collect.
  const interestDueNow = loan.instalments
    .filter((i: any) => i.status === 'missed' || i.status === 'partial')
    .reduce((sum: number, i: any) => sum + Math.max(0, Number(i.dueAmount) - Number(i.receivedAmount)), 0);
  const totalDueToClose = outstandingPrincipal + interestDueNow;

  const [partPrincipalModal, setPartPrincipalModal] = useState(false);
  const [fullClosureModal, setFullClosureModal] = useState(false);

  const [payAmount, setPayAmount] = useState(0);
  const [payMode, setPayMode] = useState('cash');
  const [payRemarks, setPayRemarks] = useState('');
  const [payReason, setPayReason] = useState('');
  const [qrCodeUrl, setQrCodeUrl] = useState('');

  // Loan-wide collect popup (same UX as the collection page): two preset cards
  // (today's due / total due), editable amount, recorded on the date row.
  const [collectOpen, setCollectOpen] = useState(false);
  const [collectAmount, setCollectAmount] = useState(0);
  const [collectCard, setCollectCard] = useState<'today' | 'total'>('today');
  const [collectMode, setCollectMode] = useState('cash');
  const [collectRemarks, setCollectRemarks] = useState('');
  const [collectDate, setCollectDate] = useState<string | null>(null);

  const todayISO = formatBusinessDate(new Date());
  // Today's due across this loan = outstanding on the instalment dated today.
  const todayDueForLoan = useMemo(() => {
    const rawToday = loan.instalments.reduce((sum: number, inst: any) => {
      const due = formatBusinessDate(new Date(inst.dueDate));
      if (due !== todayISO) return sum;
      return sum + Math.max(0, Number(inst.dueAmount) - Number(inst.receivedAmount || 0));
    }, 0);
    // If loan is active with outstanding balance but tenure is reached (no row dated today),
    // today's due remains the normal instalment amount (or remaining outstanding if less).
    if (rawToday === 0 && outstanding > 0 && loan.status !== 'closed') {
      return Math.min(Number(loan.perInstalment), outstanding);
    }
    return rawToday;
  }, [loan.instalments, todayISO, outstanding, loan.status, loan.perInstalment]);

  // "Total Due" = everything payable UP TO today (previous overdue + today's
  // due) — NOT the full loan outstanding, which includes instalments not yet
  // due. The amount field stays editable for an early full settlement.
  const dueTillTodayForLoan = useMemo(() => {
    return loan.instalments.reduce((sum: number, inst: any) => {
      const due = formatBusinessDate(new Date(inst.dueDate));
      if (due > todayISO) return sum; // future instalment — not due yet
      return sum + Math.max(0, Number(inst.dueAmount) - Number(inst.receivedAmount || 0));
    }, 0);
  }, [loan.instalments, todayISO]);

  const openCollectModal = (overrideAmt?: number, targetDate?: Date | string) => {
    const defaultAmt = (typeof overrideAmt === 'number' && overrideAmt > 0)
      ? overrideAmt
      : (todayDueForLoan > 0 ? todayDueForLoan : (dueTillTodayForLoan > 0 ? dueTillTodayForLoan : (Number(loan.perInstalment) || 0)));
    setCollectCard(todayDueForLoan > 0 ? 'today' : 'total');
    setCollectAmount(defaultAmt);
    setCollectMode('cash');
    setCollectRemarks('');
    setCollectDate(targetDate ? formatBusinessDate(new Date(targetDate)) : null);
    setCollectOpen(true);
  };

  const handleCollect = async () => {
    if (collectAmount <= 0) return;
    setLoading(true);
    const fd = new FormData();
    fd.set('loanId', loan.id);
    fd.set('amount', String(collectAmount));
    fd.set('paymentMode', collectMode);
    fd.set('remarks', collectRemarks);
    if (collectDate) {
      fd.set('collectionDate', collectDate);
    }
    try {
      const result = await markLoanCollection(fd);
      setLoading(false);
      if (result.success) {
        setCollectOpen(false);
        router.refresh();
      } else {
        alert(result.error || d.failedToRecordPayment);
      }
    } catch (err: any) {
      setLoading(false);
      alert(err?.message || d.failedToRecordPayment);
    }
  };

  useEffect(() => {
    // Build a UPI intent QR against the TENANT's own VPA (no hardcoded payee).
    // If the tenant hasn't configured a UPI ID, show no QR rather than a QR
    // that pays the wrong account.
    if (payMode === 'upi' && payAmount > 0 && upiId) {
      const params = new URLSearchParams({ pa: upiId, pn: payeeName, am: String(payAmount), cu: 'INR' });
      params.set('tn', `Loan ${loan.loanCode}`);
      const upiUri = `upi://pay?${params.toString()}`;
      QRCode.toDataURL(upiUri, { width: 180, margin: 1 }, (err, url) => {
        if (!err) setQrCodeUrl(url);
      });
    } else {
      setQrCodeUrl('');
    }
  }, [payMode, payAmount, upiId, payeeName, loan.loanCode]);

  const [penAction, setPenAction] = useState<'waive' | 'settle' | 'request_waive'>('settle');
  const [penAmount, setPenAmount] = useState(0);
  const [penPaymentMode, setPenPaymentMode] = useState('cash');
  const [penNotes, setPenNotes] = useState('');

  // mCollect-B: generate + share a borrower self-pay link for an instalment.
  const [payLinkBusyId, setPayLinkBusyId] = useState<string | null>(null);
  const [payLinkModal, setPayLinkModal] = useState<{ url: string; amount: number; instNo: number } | null>(null);
  const [payLinkCopied, setPayLinkCopied] = useState(false);

  const sendPayLink = async (inst: any) => {
    setPayLinkBusyId(inst.id);
    try {
      const res = await createSelfPayLinkAction(inst.id);
      if (res.success && res.link) {
        let url = res.link.payUrl as string;
        if (url.startsWith('/')) url = window.location.origin + url;
        setPayLinkCopied(false);
        setPayLinkModal({ url, amount: res.link.amount, instNo: inst.instalmentNo });
      } else {
        alert(res.error || d.couldNotCreatePaymentLink);
      }
    } finally {
      setPayLinkBusyId(null);
    }
  };

  const openPaymentModal = (shown: any) => {
    // Corrections act on the amount actually posted on the row, never on a
    // display view (ledger / distributed) of it.
    const inst = (loan.instalments || []).find((i: any) => i.id === shown.id) ?? shown;
    const isPaid = Number(inst.receivedAmount) > 0;
    let defaultAmount = Number(inst.dueAmount);
    if (!isPaid && showRestructuredRates) {
      defaultAmount = adjustedInstallment;
    }
    setPayAmount(isPaid ? Number(inst.receivedAmount) : defaultAmount);
    setPayMode(inst.paymentMode || 'cash');
    setPayRemarks(inst.remarks || '');
    setPayReason('');
    setPaymentModal(inst);
  };

  const handleSubmitPayment = async () => {
    if (!paymentModal || payAmount < 0) return;
    setLoading(true);
    try {
      const fd = new FormData();
      fd.set('instalmentId', paymentModal.id);
      if (loan?.appType) fd.set('appType', loan.appType);
      if (loan?.loanCode) fd.set('loanCode', loan.loanCode);
      
      const isPaid = Number(paymentModal.receivedAmount) > 0;
      const isEditRequest = isPaid && !isAdmin;

      if (isEditRequest) {
        fd.set('requestedAmount', String(payAmount));
        fd.set('reason', payReason);
        const result = await requestCollectionEdit(fd);
        if (result?.success) {
          setPaymentModal(null);
          alert('Edit request submitted successfully.');
        } else {
          alert(result?.error || d.failedToSubmitRequest);
        }
      } else if (isPaid && isAdmin) {
        fd.set('correctedAmount', String(payAmount));
        fd.set('paymentMode', payMode);
        fd.set('remarks', payRemarks);
        const result = await correctInstalmentPaymentAction(fd);
        if (result?.success) {
          setPaymentModal(null);
          router.refresh();
        } else {
          alert(result?.error || d.failedToRecordPayment);
        }
      } else {
        fd.set('receivedAmount', String(payAmount));
        fd.set('paymentMode', payMode);
        fd.set('remarks', payRemarks);
        const result = await markInstalmentPaid(fd);
        if (result?.success) {
          setPaymentModal(null);
          router.refresh();
        } else {
          alert(result?.error || d.failedToRecordPayment);
        }
      }
    } catch (err: any) {
      alert(err?.message || 'A network error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const openPenaltyModal = (penalty: any, action: 'waive' | 'settle' | 'request_waive') => {
    setPenAction(action);
    const gross = Number(penalty.grossPenalty);
    const settled = Number(penalty.settledAmount || 0);
    const waived = Number(penalty.waivedAmount || 0);
    setPenAmount(gross - settled - waived);
    setPenNotes('');
    setPenaltyModal(penalty);
  };

  const handleSubmitPenalty = async () => {
    if (!penaltyModal) return;
    if (penAction === 'request_waive' && !penNotes.trim()) {
      alert('Reason is required for waiver request');
      return;
    }
    setLoading(true);
    const fd = new FormData();
    fd.set('penaltyId', penaltyModal.id);
    fd.set('loanId', loan.id);
    fd.set('grossPenalty', String(penaltyModal.grossPenalty));
    fd.set('notes', penNotes);

    let result;
    if (penAction === 'request_waive') {
      fd.set('waivedAmount', String(penAmount));
      result = await requestPenaltyWaiver(fd);
    } else if (penAction === 'waive') {
      fd.set('waivedAmount', String(penAmount));
      result = await waiveLoanPenalty(fd);
    } else {
      fd.set('settledAmount', String(penAmount));
      fd.set('paymentMode', penPaymentMode);
      result = await settleLoanPenalty(fd);
    }
    setLoading(false);
    if (result.success) {
      setPenaltyModal(null);
      if (penAction === 'request_waive') {
        alert('Penalty waiver request submitted for review');
      }
      router.refresh();
    } else {
      alert(result.error || d.failedToProcessPenalty);
    }
  };

  const handleCloseLoan = async () => {
    const activeChequesCount = loan.customer?.securityCheques?.filter(
      (c: any) => c.status === 'active'
    ).length ?? 0;
    if (activeChequesCount > 0 && !chequeReturned) {
      alert(d.pleaseConfirmCheque);
      return;
    }
    setLoading(true);
    const fd = new FormData();
    fd.set('loanId', loan.id);
    fd.set('markChequesReturned', chequeReturned ? '1' : '0');
    const result = await closeLoan(fd);
    setLoading(false);
    if (result.success) {
      setCloseModal(false);
      router.refresh();
    } else {
      alert(result.error || d.failedToCloseLoan);
    }
  };

  const handleRenewLoan = async () => {
    setLoading(true);
    const fd = new FormData();
    fd.set('loanId', loan.id);
    const result = await renewLoan(fd);
    setLoading(false);
    if (result.success && (result as any).newLoanId) {
      setRenewModal(false);
      router.push(dashboardPath(`/loans/${(result as any).newLoanId}`));
    } else {
      alert((result as any).error || d.failedToRenewLoan);
    }
  };

  const handlePartPayPrincipal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (payAmount <= 0 || payAmount >= outstandingPrincipal) {
      alert(`A part-payment must be between 0 and the outstanding principal of ${formatCurrency(outstandingPrincipal, currencySymbol)}. Use Full Closure to settle the loan.`);
      return;
    }
    setLoading(true);
    const fd = new FormData();
    fd.set('loanId', loan.id);
    fd.set('amount', String(payAmount));
    fd.set('paymentMode', payMode);
    fd.set('remarks', payRemarks);

    const result = await partPayPrincipal(fd);
    setLoading(false);
    if (result.success) {
      setPartPrincipalModal(false);
      router.refresh();
    } else {
      alert((result as any).error || d.failedToRecordPartPayment);
    }
  };

  const handleFullClosure = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const fd = new FormData();
    fd.set('loanId', loan.id);
    // The API recomputes and always collects the full amount; this is sent for the
    // audit trail only.
    fd.set('amount', String(totalDueToClose));
    fd.set('paymentMode', payMode);
    fd.set('remarks', payRemarks);

    const result = await fullCloseLoan(fd);
    setLoading(false);
    if (result.success) {
      setFullClosureModal(false);
      router.refresh();
    } else {
      alert((result as any).error || d.failedToCloseLoan);
    }
  };

  const handleOpenPreclose = async () => {
    setForeclosureLoading(true);
    setPrecloseModal(true);
    setForeclosureDiscount(0);
    setChequeReturned(false);
    setPayMode('cash');
    setPayRemarks('Preclosure Full Settlement');
    try {
      // DEC-01: one server quote (v1), same as mobile.
      const json = await getForeclosureQuote(loan.id, 0);
      if (json.success && json.data) {
        setForeclosureCalc(json.data);
        setPayAmount(json.data.totalSettlementAmount);
      } else {
        setForeclosureCalc(null);
        setPayAmount(outstanding);
      }
    } catch (err) {
      console.error('Failed to calculate foreclosure preview', err);
      setForeclosureCalc(null);
      setPayAmount(outstanding);
    } finally {
      setForeclosureLoading(false);
    }
  };

  const handleDiscountChange = async (val: number) => {
    setForeclosureDiscount(val);
    try {
      const json = await getForeclosureQuote(loan.id, val);
      if (json.success && json.data) {
        setForeclosureCalc(json.data);
        setPayAmount(json.data.totalSettlementAmount);
      }
    } catch (err) {
      console.error('Failed to update discount', err);
    }
  };

  const handlePrecloseLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    const minRequired = foreclosureCalc ? foreclosureCalc.totalSettlementAmount : outstanding;
    if (payAmount < minRequired) {
      alert(dict.precloseRequest.belowSettlement.replace('{required}', formatCurrency(minRequired, currencySymbol)));
      return;
    }
    if (Number(foreclosureCalc?.penaltyDue ?? 0) > 0) {
      setPenaltyPopup(true);
      return;
    }
    await submitPreclose(null);
  };

  const submitPreclose = async (resolution: PenaltyResolution | null) => {
    setPenaltyPopup(false);
    setLoading(true);
    const fd = new FormData();
    fd.set('loanId', loan.id);
    fd.set('amount', String(payAmount));
    fd.set('discount', String(foreclosureDiscount || 0));
    fd.set('paymentMode', payMode);
    fd.set('remarks', payRemarks);
    fd.set('markChequesReturned', chequeReturned ? '1' : '0');
    if (resolution) fd.set('penaltyResolution', JSON.stringify(resolution));

    const result = await precloseLoanAdmin(fd);
    setLoading(false);
    if (result.success) {
      setPrecloseModal(false);
      if ((result as any).penaltyOutcome) setPenaltyOutcome((result as any).penaltyOutcome);
      router.refresh();
    } else {
      alert((result as any).error || d.failedToPrecloseLoan);
    }
  };

  const { score: creditScore, grade: creditGrade } = calculateCreditScore(loan.customer.loans || []);

  // Server arrears (metrics.overdueAmount = calculateDynamicOverdueAmount, LD-01).
  const duesPending = Number(loan.metrics?.overdueAmount ?? 0);

  const duesPendingBox = duesPending > 0 && (
    <div style={{ 
      background: 'rgba(239, 68, 68, 0.08)', 
      border: '1px solid rgba(239, 68, 68, 0.16)', 
      borderRadius: 'var(--radius-sm)', 
      padding: '16px', 
      marginBottom: '16px' 
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <span style={{ fontSize: '.75rem', color: 'var(--danger)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>{d.duesPendingOverdue}</span>
          <div style={{ fontSize: '1.6rem', fontWeight: 900, color: 'var(--danger)', marginTop: '2px', lineHeight: 1.1 }}>
            {formatCurrency(duesPending, currencySymbol)}
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <span style={{ fontSize: '.75rem', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>{d.totalOutstandingLabel}</span>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text)', marginTop: '2px', lineHeight: 1.1 }}>
            {formatCurrency(outstanding, currencySymbol)}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {goldServicing && <GoldServicingPanel data={goldServicing} loanId={loan.id} currencySymbol={currencySymbol} d={{ ...d, ...dict.enterprise }} />}
      <style>{`
        .loan-top-card { display: flex; flex-direction: column; gap: 16px; }
        .loan-top-header { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; border-bottom: 1px solid var(--border); padding-bottom: 12px; margin-bottom: 4px; }
        .loan-main-row { display: flex; gap: 24px; align-items: center; justify-content: space-between; }
        .avatar-col { flex: 0 0 140px; display: flex; flex-direction: column; align-items: center; gap: 10px; padding-right: 32px; border-right: 1px solid var(--border); }
        .meta-col { flex: 1; display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px 24px; padding: 0 10px; }
        .heatmap-col { flex: 2.2; min-width: 0; padding: 0 20px; border-left: 1px solid var(--border); border-right: 1px solid var(--border); }
        .stats-col { flex: 0 0 auto; display: flex; gap: 24px; align-items: center; padding-left: 20px; }
        .cm-label { font-size: .78rem; color: var(--text-light); text-transform: uppercase; letter-spacing: .5px; line-height: 1.2; }
        .cm-value { font-size: 1.05rem; font-weight: 700; margin-top: 3px; white-space: nowrap; }
        .heatmap-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; border-bottom: 1px solid #F1F5F9; padding-bottom: 8px; }
        .heatmap-legend { display: flex; gap: 10px; fontSize: .68rem; color: var(--text-secondary); fontWeight: 600; }
        .calendar-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 2px; }
        .heatmap-cell {
          position: relative;
          cursor: pointer;
          transition: transform 0.15s ease, filter 0.15s ease;
        }
        .heatmap-cell:hover {
          transform: scale(1.25);
          filter: brightness(1.15);
          z-index: 10;
        }
        .heatmap-cell .tooltip-content {
          visibility: hidden;
          opacity: 0;
          width: 190px;
          background-color: #1E293B;
          color: #fff;
          text-align: left;
          border-radius: 6px;
          padding: 8px 10px;
          position: absolute;
          bottom: 130%;
          left: 50%;
          margin-left: -95px;
          box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.2), 0 4px 6px -2px rgba(0, 0, 0, 0.1);
          transition: opacity 0.15s ease, visibility 0.15s ease;
          z-index: 100;
          font-size: 0.72rem;
          line-height: 1.4;
          pointer-events: none;
          border: 1px solid #334155;
        }
        .heatmap-cell .tooltip-content::after {
          content: "";
          position: absolute;
          top: 100%;
          left: 50%;
          margin-left: -5px;
          border-width: 5px;
          border-style: solid;
          border-color: #1E293B transparent transparent transparent;
        }
        .heatmap-cell:hover .tooltip-content {
          visibility: visible;
          opacity: 1;
        }
        .highlight-row {
          background-color: rgba(26, 115, 232, 0.15) !important;
          transition: background-color 0.3s ease;
        }
        @media (max-width: 1400px) { .meta-col { grid-template-columns: repeat(2, 1fr); } }
        @media (max-width: 1200px) { .loan-main-row { flex-wrap: wrap; } .heatmap-col { border: none; flex: 1 1 100%; order: 3; margin-top: 16px; padding: 16px 0; border-top: 1px solid var(--border); } .stats-col { order: 2; } }
        @media (max-width: 768px) { .meta-col { grid-template-columns: repeat(2, 1fr); } .avatar-col { border: none; padding-right: 0; width: 100%; margin-bottom: 16px; } .stats-col { width: 100%; justify-content: center; } }
      `}</style>

      <div style={{ marginBottom: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Link href="/loans" className="btn btn-ghost btn-sm">
          <span className="material-icons-outlined" style={{ fontSize: '16px' }}>arrow_back</span>
          {d.backToLoans}
        </Link>
        {receiptPdfEnabled && (
          <a
            href={`/api/loans/${loan.id}/statement`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-secondary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', textDecoration: 'none' }}
          >
            <span className="material-icons-outlined" style={{ fontSize: '18px' }}>download</span>
            Download Statement
          </a>
        )}
      </div>
      
      <div className="card" style={{ marginBottom: '16px', padding: '12px 16px' }}>
        <div className="loan-top-card">
          <div className="loan-top-header">
            <h2 style={{ fontSize: '1.1rem', margin: 0, fontWeight: 800, color: 'var(--primary)' }}>
              {loan.loanCode} 
              <span style={{ color: 'var(--text-light)', fontWeight: 400, marginLeft: '8px' }}>
                [{loan.customer.customerCode}]
              </span>
              <span style={{ color: 'var(--text)', fontWeight: 700, marginLeft: '8px' }}>
                {loan.customer.name}
              </span>
            </h2>
            <span className={getBadgeClass(loan.status)} style={{ textTransform: 'capitalize', fontSize: '.7rem', padding: '3px 10px', borderRadius: '4px' }}>{loan.status}</span>
            <span style={{ fontSize: '.7rem', color: 'var(--text-light)', marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span className="material-icons-outlined" style={{ fontSize: '16px' }}>calendar_today</span>
              <span style={{ textTransform: 'capitalize' }}>{loan.frequency} {d.schedule}</span>
            </span>
            <div style={{ marginLeft: '16px', display: 'flex', background: '#F1F5F9', borderRadius: '6px', padding: '2px' }}>
              <button 
                type="button"
                onClick={() => setViewMode('actual')}
                style={{ padding: '4px 10px', fontSize: '.7rem', fontWeight: 600, border: 'none', background: viewMode === 'actual' ? '#fff' : 'transparent', color: viewMode === 'actual' ? 'var(--primary)' : 'var(--text-secondary)', borderRadius: '4px', cursor: 'pointer', boxShadow: viewMode === 'actual' ? '0 1px 2px rgba(0,0,0,0.05)' : 'none', transition: 'all 0.2s' }}
              >{d.actual}</button>
              <button 
                type="button"
                onClick={() => setViewMode('distributed')}
                style={{ padding: '4px 10px', fontSize: '.7rem', fontWeight: 600, border: 'none', background: viewMode === 'distributed' ? '#fff' : 'transparent', color: viewMode === 'distributed' ? 'var(--primary)' : 'var(--text-secondary)', borderRadius: '4px', cursor: 'pointer', boxShadow: viewMode === 'distributed' ? '0 1px 2px rgba(0,0,0,0.05)' : 'none', transition: 'all 0.2s' }}
              >{d.distributed}</button>
            </div>
          </div>
 
          <div className="loan-main-row">
            <div className="avatar-col">
              <div style={{ width: '140px', height: '140px', borderRadius: '16px', overflow: 'hidden', border: '2px solid var(--border)', background: '#F8FAFC', marginBottom: '4px' }}>
                {loan.customer.profilePhoto ? (
                  <img src={loan.customer.profilePhoto} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-light)' }}>
                    <span className="material-icons" style={{ fontSize: '48px' }}>person</span>
                  </div>
                )}
              </div>
            </div>
 
            <div className="meta-col">
              <div><div className="cm-label">{d.principal}</div><div className="cm-value">{formatCurrency(loan.principal, currencySymbol)}</div></div>
              <div><div className="cm-label">{d.repayable}</div><div className="cm-value" style={{ color: 'var(--primary)' }}>{formatCurrency(Number(loan.totalPayable), currencySymbol)}</div></div>
              <div><div className="cm-label">{d.disbursed}</div><div className="cm-value">{formatCurrency(loan.disbursed, currencySymbol)}</div></div>
              <div><div className="cm-label">{d.frequency}</div><div className="cm-value" style={{ textTransform: 'capitalize' }}>{loan.frequency}</div></div>
              <div><div className="cm-label">{d.tenure}</div><div className="cm-value">{loan.tenure} {loan.frequency === 'daily' ? d.daysSuffix : loan.frequency === 'weekly' ? d.weeksSuffix : d.monthsSuffix}</div></div>
              <div><div className="cm-label">{d.startDate}</div><div className="cm-value">{formatDate(loan.startDate)}</div>{loan.startedAt && <div style={{ fontSize: '.65rem', color: 'var(--text-secondary)', marginTop: '2px' }}>{formatDateTime(loan.startedAt)}</div>}</div>
              <div><div className="cm-label">{d.perInst}</div><div className="cm-value">{formatCurrency(loan.perInstalment, currencySymbol)}</div></div>
              <div><div className="cm-label">{d.collected}</div><div className="cm-value" style={{ color: 'var(--success)' }}>{formatCurrency(totalCollected, currencySymbol)}</div></div>
              <div><div className="cm-label">{d.outstanding}</div><div className="cm-value" style={{ color: outstanding > 0 ? 'var(--danger)' : 'var(--success)' }}>{formatCurrency(outstanding, currencySymbol)}</div></div>
              
              <div>
                <div className="cm-label">{d.paidPeriod}</div>
                <div className="cm-value" style={{ color: 'var(--success)' }}>
                  {dynamicPaidCount} {loan.frequency === 'daily' ? d.daysSuffix : loan.frequency === 'weekly' ? d.weeksSuffix : d.monthsSuffix}
                </div>
              </div>
              <div>
                <div className="cm-label">{d.remainingActual}</div>
                <div className="cm-value" style={{ color: 'var(--danger)' }}>
                  {Number(metrics.remainingActual ?? 0)} {loan.frequency === 'daily' ? d.daysSuffix : loan.frequency === 'weekly' ? d.weeksSuffix : d.monthsSuffix}
                </div>
              </div>
              <div>
                <div className="cm-label">{d.remainingExtended}</div>
                <div className="cm-value" style={{ color: 'var(--danger)' }}>
                  {dynamicRemainingCount} {loan.frequency === 'daily' ? d.daysSuffix : loan.frequency === 'weekly' ? d.weeksSuffix : d.monthsSuffix}
                </div>
              </div>

              {outstanding > 0 && (
                showRestructuredRates ? (
                  // RESTRUCTURE (toggle on): keep the original tenure, raise the rate
                  // so the backlog clears by the original end date. Unchanged.
                  <div style={{ gridColumn: 'span 4', borderTop: '1px dashed var(--border)', paddingTop: '12px', marginTop: '4px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <span style={{ fontSize: '.72rem', fontWeight: 700, color: 'var(--text-secondary)' }}>💡 {d.finishingRateOption}</span>
                      <p style={{ fontSize: '.68rem', color: 'var(--text-light)', margin: '2px 0 0' }}>
                        {restructureRemainingCount > 0
                          ? `Outstanding balance spread across the remaining ${restructureRemainingCount} ${loan.frequency === 'daily' ? 'days' : loan.frequency === 'weekly' ? 'weeks' : 'months'} to finish on time:`
                          : 'Outstanding balance (overdue past end date):'}
                      </p>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span style={{ fontSize: '.9rem', fontWeight: 800, color: 'var(--primary)' }}>
                        {formatCurrency(adjustedInstallment, currencySymbol)}
                      </span>
                      <span style={{ fontSize: '.68rem', color: 'var(--text-light)' }}> / {loan.frequency === 'daily' ? 'Day' : loan.frequency === 'weekly' ? 'Week' : 'Month'}</span>
                    </div>
                  </div>
                ) : (
                  // DEFAULT — extend the term at the normal rate; finish slides out.
                  // Same flex layout as the restructure panel so the ₹/Day on the
                  // right keeps its position (no wrap / no shift).
                  <div style={{ gridColumn: 'span 4', borderTop: '1px dashed var(--border)', paddingTop: '12px', marginTop: '4px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ minWidth: 0, paddingRight: '12px' }}>
                      <span style={{ fontSize: '.72rem', fontWeight: 700, color: 'var(--text-secondary)' }}>📅 {d.extendedPlanNormalRate}</span>
                      <p style={{ fontSize: '.68rem', color: 'var(--text-light)', margin: '2px 0 0' }}>
                        {extended.remainingPayments} more {loan.frequency === 'daily' ? 'days' : loan.frequency === 'weekly' ? 'weeks' : loan.frequency === 'monthly' ? 'months' : 'periods'} at {formatCurrency(loan.perInstalment, currencySymbol)}
                        {extended.extraPeriods > 0 ? ` · +${extended.extraPeriods} beyond the original term` : ''}
                        {' · '}finishes <strong style={{ color: 'var(--text-secondary)' }}>{formatDate(extended.projectedEndDate)}</strong>
                      </p>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <span style={{ fontSize: '.9rem', fontWeight: 800, color: 'var(--primary)' }}>
                        {formatCurrency(loan.perInstalment, currencySymbol)}
                      </span>
                      <span style={{ fontSize: '.68rem', color: 'var(--text-light)' }}> / {loan.frequency === 'daily' ? 'Day' : loan.frequency === 'weekly' ? 'Week' : 'Month'}</span>
                    </div>
                  </div>
                )
              )}
            </div>
 
            <div className="heatmap-col">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', borderBottom: '1px solid #F1F5F9', paddingBottom: '4px' }}>
                <span style={{ fontSize: '.75rem', fontWeight: 700, color: 'var(--text-secondary)' }}>📊 {d.calendarTracker}</span>
                <span style={{ fontSize: '.65rem', color: 'var(--text-light)' }}>{d.hoverInfoClickScroll}</span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', padding: '8px 0' }}>
                {displayInstalments.map((inst: any) => {
                  let bg = '#E2E8F0';
                  if (inst.status === 'paid') bg = '#16A34A';
                  else if (inst.status === 'partial') bg = '#F59E0B';
                  else if (inst.status === 'missed') bg = '#EF4444';
                  return (
                    <div 
                      key={inst.id} 
                      className="heatmap-cell"
                      onClick={() => scrollToInstalment(inst.instalmentNo)}
                      style={{ width: '18px', height: '18px', borderRadius: '3px', backgroundColor: bg }}
                    >
                      <div className="tooltip-content">
                        <div style={{ fontWeight: 800, marginBottom: '2px', borderBottom: '1px solid #475569', paddingBottom: '2px', fontSize: '.75rem' }}>
                          Instalment #{inst.instalmentNo}
                        </div>
                        <div>{d.dueLabel}: <strong>{formatDate(inst.dueDate)}</strong></div>
                        <div>{d.expectedLabel}: <strong>{formatCurrency(inst.dueAmount, currencySymbol)}</strong></div>
                        <div>{d.collectedTooltip}: <strong>{formatCurrency(inst.receivedAmount || 0, currencySymbol)}</strong></div>
                        <div style={{ textTransform: 'capitalize', marginTop: '2px', fontWeight: 700, color: inst.status === 'paid' ? '#4ADE80' : inst.status === 'partial' ? '#FBBF24' : '#F87171' }}>
                          Status: {inst.status}
                        </div>
                        <div style={{ fontSize: '.58rem', color: '#94A3B8', marginTop: '4px', textAlign: 'center', fontStyle: 'italic' }}>
                          {d.clickScrollHighlight}
                        </div>
                      </div>
                    </div>
                  );
                })}
                {/* Extended days (extend mode) — projected term beyond the original. */}
                {!showRestructuredRates && projectedExtraRows.map((r) => {
                  // EXT-1: an extended day takes its row's status once it has
                  // elapsed or been collected; only future days stay projected.
                  const isProjected = r.status === 'projected';
                  let bg = '#E2E8F0';
                  if (r.status === 'paid') bg = '#16A34A';
                  else if (r.status === 'partial') bg = '#F59E0B';
                  else if (r.status === 'missed') bg = '#EF4444';
                  return (
                    <div
                      key={`cal-proj-${r.no}`}
                      className="heatmap-cell"
                      style={isProjected
                        ? { width: '18px', height: '18px', borderRadius: '3px', backgroundColor: '#C7D2FE', border: '1px dashed #6366F1' }
                        : { width: '18px', height: '18px', borderRadius: '3px', backgroundColor: bg }}
                    >
                      <div className="tooltip-content">
                        <div style={{ fontWeight: 800, marginBottom: '2px', borderBottom: '1px solid #475569', paddingBottom: '2px', fontSize: '.75rem' }}>
                          #{r.no}{isProjected ? ' (Projected)' : ''}
                        </div>
                        <div>{d.dueLabel}: <strong>{formatDate(r.date)}</strong></div>
                        <div>{d.amountLabel2}: <strong>{formatCurrency(r.amount, currencySymbol)}</strong></div>
                        {!isProjected && (
                          <div>{d.collectedTooltip}: <strong>{formatCurrency(r.receivedAmount || 0, currencySymbol)}</strong></div>
                        )}
                        {isProjected ? (
                          <div style={{ marginTop: '2px', fontWeight: 700, color: '#A5B4FC' }}>{d.extendedDay}</div>
                        ) : (
                          <div style={{ textTransform: 'capitalize', marginTop: '2px', fontWeight: 700, color: r.status === 'paid' ? '#4ADE80' : r.status === 'partial' ? '#FBBF24' : '#F87171' }}>
                            Status: {r.status}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="stats-col" style={{ display: 'flex', flexDirection: 'column', gap: '16px', alignItems: 'center' }}>
              <div style={{ display: 'flex', gap: '20px', alignItems: 'center', justifyContent: 'center' }}>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ position: 'relative', width: '56px', height: '56px', margin: '0 auto' }}>
                    <svg viewBox="0 0 36 36" style={{ width: '56px', height: '56px', transform: 'rotate(-90deg)' }}>
                      <circle cx="18" cy="18" r="15.9" fill="none" stroke="#F1F5F9" strokeWidth="4" />
                      <circle cx="18" cy="18" r="15.9" fill="none" stroke="var(--primary)" strokeWidth="4" strokeDasharray={`${pct}, 100`} strokeLinecap="round" />
                    </svg>
                    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '.75rem', fontWeight: 800 }}>{pct}%</div>
                  </div>
                  <div style={{ fontSize: '.55rem', color: 'var(--text-secondary)', marginTop: '4px', fontWeight: 700, textTransform: 'uppercase' }}>{dynamicPaidCount}/{loan.totalInstalments} {d.paid}</div>
                </div>
              </div>
              <CreditScoreGauge score={creditScore} grade={creditGrade} />
            </div>
          </div>
        </div>
      </div>

      <div className="grid-60-40">
        <div className="card">
          <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <h3>📅 {d.paymentSchedule}</h3>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              {outstanding > 0 && !extended.scheduleFinished && (
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '.72rem', color: 'var(--text-secondary)', cursor: 'pointer', userSelect: 'none' }} title={d.restructureHint}>
                  <input
                    type="checkbox"
                    checked={showRestructuredRates}
                    onChange={(e) => setShowRestructuredRates(e.target.checked)}
                    style={{ width: '13px', height: '13px', cursor: 'pointer' }}
                  />
                  <strong>{d.showRestructuredRate}</strong>
                  <span style={{ fontSize: '.64rem', color: 'var(--text-light)' }}>({showRestructuredRates ? 'keep tenure, higher rate' : 'default: extend term'})</span>
                </label>
              )}
              {loan.status !== 'closed' && outstanding > 0 && (
                <button className="btn btn-primary btn-sm" onClick={() => openCollectModal()} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <span className="material-icons-outlined" style={{ fontSize: '16px' }}>payments</span>
                  {d.recordPayment}
                </button>
              )}
            </div>
          </div>
          <div className="table-wrapper schedule-table-wrap" style={{ maxHeight: '500px', overflowY: 'auto' }}>
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>{d.date}</th>
                  <th>{d.time}</th>
                  <th>{d.due}</th>
                  <th>{d.received}</th>
                  <th>{d.status}</th>
                  <th>{d.action}</th>
                </tr>
              </thead>
              <tbody>
                 {displayInstalments.map((inst: any) => {
                  const collectedTime = receivedStamp(inst);
                  const isPaid = Number(inst.receivedAmount) > 0;
                  const isHighlighted = highlightedInstalmentNo === inst.instalmentNo;
                  // Overdue = past-due and not fully paid. These rows are shown
                  // dull red and read-only (no per-row Pay) — collection happens
                  // via the single "Record Payment" popup, which records on
                  // the collection-date row. Admin keeps an Edit to correct a date.
                  const isOverdue = inst.status === 'missed';
                  return (
                    <tr
                      key={inst.id}
                      id={`inst-row-${inst.instalmentNo}`}
                      className={isHighlighted ? 'highlight-row' : ''}
                      style={{
                        opacity: inst.status === 'paid' && !isHighlighted ? 0.6 : 1,
                        background: isOverdue && !isHighlighted ? 'rgba(239,68,68,0.06)' : undefined,
                        color: isOverdue ? '#b91c1c' : undefined,
                      }}
                    >
                      <td>{inst.instalmentNo}</td>
                      <td>{formatDate(inst.dueDate)}</td>
                      <td style={{ fontSize: '.78rem', color: 'var(--text-secondary)' }}>{collectedTime || '—'}</td>
                      <td>
                        {showRestructuredRates && Number(inst.receivedAmount) < Number(inst.dueAmount) && new Date(inst.dueDate) >= new Date(new Date().setHours(0,0,0,0)) ? (
                          <div style={{ display: 'flex', flexDirection: 'column' }}>
                            <span style={{ color: 'var(--primary)', fontWeight: 800 }}>
                              {formatCurrency(Number(inst.restructuredAmount ?? inst.dueAmount), currencySymbol)}
                            </span>
                            {/* Only strike through the original when restructuring actually
                                changed the figure (i.e. there were missed dues to catch up). */}
                            {Math.abs(Number(inst.restructuredAmount ?? inst.dueAmount) - Number(inst.dueAmount)) >= 0.01 && (
                              <span style={{ fontSize: '.58rem', color: 'var(--text-light)', textDecoration: 'line-through' }}>
                                {formatCurrency(inst.dueAmount, currencySymbol)}
                              </span>
                            )}
                          </div>
                        ) : (
                          formatCurrency(inst.dueAmount, currencySymbol)
                        )}
                      </td>
                      <td>{isPaid ? formatCurrency(inst.receivedAmount, currencySymbol) : '—'}</td>
                      <td><span className={getBadgeClass(inst.status)} style={{textTransform:'capitalize'}}>{inst.status}</span></td>
                      <td>
                        <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                          {loan.status !== 'closed' && isPaid && (
                            // Paid → edit/correct this specific instalment.
                            <button className="btn btn-ghost btn-sm" onClick={() => openPaymentModal(inst)} style={{ padding: '6px 10px' }}>
                              <span className="material-icons-outlined" style={{ fontSize: '14px' }}>
                                {isAdmin ? 'edit' : 'history_edu'}
                              </span>{' '}
                              {isAdmin ? d.edit : 'Request'}
                            </button>
                          )}
                          {loan.status !== 'closed' && !isPaid && isOverdue && isAdmin && (
                            // Overdue → dull red row, no Pay. Admin-only Edit to
                            // manually correct this date if ever needed.
                            <button className="btn btn-ghost btn-sm" onClick={() => openPaymentModal(inst)} style={{ padding: '6px 10px', color: '#b91c1c' }}>
                              <span className="material-icons-outlined" style={{ fontSize: '14px' }}>edit</span>{' '}
                              {d.edit}
                            </button>
                          )}
                          {loan.status !== 'closed' && !isPaid && !isOverdue && (
                            // Today / upcoming → collect via the loan-wide popup.
                            <>
                              <button className="btn btn-primary btn-sm" onClick={() => openCollectModal()} style={{ padding: '8px 12px', minHeight: '36px' }}>
                                <span className="material-icons-outlined" style={{ fontSize: '14px' }}>payments</span>{' '}
                                {d.pay}
                              </button>
                              <button
                                className="btn btn-ghost btn-sm"
                                onClick={() => sendPayLink(inst)}
                                disabled={payLinkBusyId === inst.id}
                                title={d.generateSelfPayTitle}
                                style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                              >
                                <span className="material-icons-outlined" style={{ fontSize: '16px' }}>qr_code_2</span>
                                {payLinkBusyId === inst.id ? '…' : 'Pay link'}
                              </button>
                            </>
                          )}
                          {receiptPdfEnabled && inst.collectionEntry?.id && (
                            <a
                              href={`/api/receipts/${inst.collectionEntry.id}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn btn-ghost btn-sm"
                              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', textDecoration: 'none' }}
                              title={d.downloadReceiptTitle}
                            >
                              <span className="material-icons-outlined" style={{ fontSize: '16px' }}>receipt_long</span>
                              Receipt
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {/* Projected / Extended extra days (extend mode only) — the term sliding out
                    past the original schedule. If elapsed or due today, actionable like normal days. */}
                {!showRestructuredRates && projectedExtraRows.map((r) => {
                  const isPaid = r.status === 'paid';
                  const isMissed = r.status === 'missed';
                  const isDueToday = r.status === 'due today';
                  const isProjected = r.status === 'projected';
                  const rowBg = isPaid
                    ? 'rgba(16,185,129,0.06)'
                    : isMissed
                    ? 'rgba(239,68,68,0.06)'
                    : isDueToday
                    ? 'rgba(245,158,11,0.06)'
                    : 'rgba(99,102,241,0.05)';

                  return (
                    <tr key={`proj-${r.no}`} style={{ background: rowBg }}>
                      <td style={{ fontWeight: 600 }}>#{r.no}</td>
                      <td>{formatDate(r.date)}</td>
                      <td style={{ fontSize: '.78rem', color: 'var(--text-secondary)' }}>
                        {receivedStamp({ ...r, dueDate: r.date }) || '—'}
                      </td>
                      <td style={{ fontWeight: 600 }}>{formatCurrency(r.amount, currencySymbol)}</td>
                      <td style={{ color: isPaid ? 'var(--success)' : 'inherit', fontWeight: isPaid ? 600 : 'normal' }}>
                        {Number(r.receivedAmount) > 0 ? formatCurrency(r.receivedAmount, currencySymbol) : '—'}
                      </td>
                      <td>
                        {isProjected ? (
                          <span className="badge" style={{ background: 'rgba(99,102,241,0.12)', color: '#6366F1' }}>
                            {d.projected}
                          </span>
                        ) : (
                          <span className={getBadgeClass(r.status)} style={{ textTransform: 'capitalize' }}>
                            {r.status}
                          </span>
                        )}
                      </td>
                      <td>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                          {loan.status !== 'closed' && (isDueToday || isMissed) && (
                            <button
                              className="btn btn-primary btn-sm"
                              onClick={() => openCollectModal(r.amount, r.date)}
                              style={{ padding: '6px 12px', minHeight: '32px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                            >
                              <span className="material-icons-outlined" style={{ fontSize: '15px' }}>payments</span>
                              {d.pay}
                            </button>
                          )}
                          {loan.status !== 'closed' && r.editInstalmentId && Number(r.receivedAmount) > 0 && (
                            // Same correction as a tenure row: this day's payment is the
                            // only cash on its instalment (EXT-1), so editing that row
                            // edits exactly this payment.
                            <button className="btn btn-ghost btn-sm" onClick={() => openPaymentModal({ id: r.editInstalmentId })} style={{ padding: '6px 10px' }}>
                              <span className="material-icons-outlined" style={{ fontSize: '14px' }}>
                                {isAdmin ? 'edit' : 'history_edu'}
                              </span>{' '}
                              {isAdmin ? d.edit : 'Request'}
                            </button>
                          )}
                          {receiptPdfEnabled && r.collectionEntryId && (
                            <a
                              href={`/api/receipts/${r.collectionEntryId}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn btn-ghost btn-sm"
                              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', textDecoration: 'none' }}
                              title={d.downloadReceiptTitle}
                            >
                              <span className="material-icons-outlined" style={{ fontSize: '16px' }}>receipt_long</span>
                              Receipt
                            </a>
                          )}
                          {isProjected && '—'}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Compact mobile schedule — one tight row per instalment instead of
              the table reflowing into a giant card per row. */}
          <div className="schedule-mobile">
            {displayInstalments.map((inst: any) => {
              const isPaid = Number(inst.receivedAmount) > 0;
              const isOverdue = inst.status === 'missed';
              const collectedTime = receivedStamp(inst);
              const accent = inst.status === 'paid' ? 'var(--success)' : isOverdue ? 'var(--danger)' : 'var(--primary)';
              return (
                <div
                  key={inst.id}
                  id={`inst-row-m-${inst.instalmentNo}`}
                  className="sched-row"
                  style={{ borderLeft: `3px solid ${accent}`, opacity: inst.status === 'paid' ? 0.75 : 1 }}
                >
                  <div className="sched-main">
                    <span className="sched-no">#{inst.instalmentNo}</span>
                    <span className="sched-date">{formatDate(inst.dueDate)}</span>
                    {showRestructuredRates && Number(inst.receivedAmount) < Number(inst.dueAmount) && new Date(inst.dueDate) >= new Date(new Date().setHours(0, 0, 0, 0)) ? (
                      <span className="sched-amt" style={{ display: 'inline-flex', alignItems: 'baseline', gap: 5 }}>
                        <span style={{ color: 'var(--primary)', fontWeight: 800 }}>{formatCurrency(adjustedInstallment, currencySymbol)}</span>
                        {Math.abs(adjustedInstallment - Number(inst.dueAmount)) >= 0.01 && (
                          <span style={{ fontSize: '.62rem', color: 'var(--text-light)', textDecoration: 'line-through' }}>{formatCurrency(inst.dueAmount, currencySymbol)}</span>
                        )}
                      </span>
                    ) : (
                      <span className="sched-amt">{formatCurrency(inst.dueAmount, currencySymbol)}</span>
                    )}
                    <span className={getBadgeClass(inst.status)} style={{ textTransform: 'capitalize', marginLeft: 'auto' }}>{inst.status}</span>
                  </div>
                  <div className="sched-sub">
                    <span style={{ color: 'var(--text-light)' }}>
                      {isPaid ? `${d.received}: ${formatCurrency(inst.receivedAmount, currencySymbol)}${collectedTime ? ` · ${collectedTime}` : ''}` : ''}
                    </span>
                    {loan.status !== 'closed' && (
                      isPaid ? (
                        <button className="btn btn-ghost btn-sm" onClick={() => openPaymentModal(inst)} style={{ minHeight: 36 }}>
                          <span className="material-icons-outlined" style={{ fontSize: 14 }}>{isAdmin ? 'edit' : 'history_edu'}</span> {isAdmin ? d.edit : 'Request'}
                        </button>
                      ) : isOverdue ? (
                        isAdmin ? (
                          <button className="btn btn-ghost btn-sm" onClick={() => openPaymentModal(inst)} style={{ minHeight: 36, color: '#b91c1c' }}>
                            <span className="material-icons-outlined" style={{ fontSize: 14 }}>edit</span> {d.edit}
                          </button>
                        ) : null
                      ) : (
                        <button className="btn btn-primary btn-sm" onClick={() => openCollectModal()} style={{ minHeight: 36 }}>
                          <span className="material-icons-outlined" style={{ fontSize: 14 }}>payments</span> {d.pay}
                        </button>
                      )
                    )}
                  </div>
                </div>
              );
            })}
            {!showRestructuredRates && projectedExtraRows.map((r) => {
              const isPaid = r.status === 'paid';
              const isMissed = r.status === 'missed';
              const isDueToday = r.status === 'due today';
              const isProjected = r.status === 'projected';
              const collectedTime = receivedStamp({ ...r, dueDate: r.date });
              const accent = isPaid ? 'var(--success)' : isMissed ? 'var(--danger)' : isDueToday ? 'var(--warning, #f59e0b)' : '#6366F1';
              const bg = isPaid
                ? 'rgba(16,185,129,0.05)'
                : isMissed
                ? 'rgba(239,68,68,0.05)'
                : isDueToday
                ? 'rgba(245,158,11,0.05)'
                : 'rgba(99,102,241,0.05)';

              return (
                <div
                  key={`proj-m-${r.no}`}
                  className="sched-row"
                  style={{ borderLeft: `3px solid ${accent}`, background: bg }}
                >
                  <div className="sched-main">
                    <span className="sched-no">#{r.no}</span>
                    <span className="sched-date">{formatDate(r.date)}</span>
                    <span className="sched-amt">{formatCurrency(r.amount, currencySymbol)}</span>
                    {isProjected ? (
                      <span className="badge" style={{ background: 'rgba(99,102,241,0.12)', color: '#6366F1', marginLeft: 'auto' }}>
                        {d.projected}
                      </span>
                    ) : (
                      <span className={getBadgeClass(r.status)} style={{ textTransform: 'capitalize', marginLeft: 'auto' }}>
                        {r.status}
                      </span>
                    )}
                  </div>
                  <div className="sched-sub">
                    <span style={{ color: 'var(--text-light)' }}>
                      {isPaid ? `${d.received}: ${formatCurrency(r.receivedAmount, currencySymbol)}${collectedTime ? ` · ${collectedTime}` : ''}` : ''}
                    </span>
                    {loan.status !== 'closed' && (isDueToday || isMissed) && (
                      <button
                        className="btn btn-primary btn-sm"
                        onClick={() => openCollectModal(r.amount, r.date)}
                        style={{ minHeight: 36 }}
                      >
                        <span className="material-icons-outlined" style={{ fontSize: 14 }}>payments</span> {d.pay}
                      </button>
                    )}
                    {loan.status !== 'closed' && r.editInstalmentId && Number(r.receivedAmount) > 0 && (
                      <button className="btn btn-ghost btn-sm" onClick={() => openPaymentModal({ id: r.editInstalmentId })} style={{ minHeight: 36 }}>
                        <span className="material-icons-outlined" style={{ fontSize: 14 }}>{isAdmin ? 'edit' : 'history_edu'}</span> {isAdmin ? d.edit : 'Request'}
                      </button>
                    )}
                    {receiptPdfEnabled && r.collectionEntryId && (
                      <a
                        href={`/api/receipts/${r.collectionEntryId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-ghost btn-sm"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', textDecoration: 'none', marginLeft: 'auto' }}
                      >
                        <span className="material-icons-outlined" style={{ fontSize: '14px' }}>receipt_long</span>
                        Receipt
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div>
          {/* Overdue Summary Card */}
          <div className="card" style={{ marginBottom: '16px', padding: '14px' }}>
            <div className="card-header" style={{ marginBottom: '12px' }}>
              <h3 style={{ fontSize: '.9rem', display: 'flex', alignItems: 'center', gap: '6px', margin: 0 }}>
                <span className="material-icons-outlined" style={{ fontSize: '18px', color: 'var(--danger)' }}>report_problem</span>
                Overdues
              </h3>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div style={{ background: 'var(--bg)', padding: '10px', borderRadius: 'var(--radius-sm)' }}>
                <span style={{ fontSize: '.72rem', color: 'var(--text-light)', textTransform: 'uppercase', letterSpacing: '.3px' }}>{d.missedDays}</span>
                <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--danger)', marginTop: '2px' }}>
                  {missedCount}
                </div>
              </div>
              <div style={{ background: 'var(--bg)', padding: '10px', borderRadius: 'var(--radius-sm)' }}>
                <span style={{ fontSize: '.72rem', color: 'var(--text-light)', textTransform: 'uppercase', letterSpacing: '.3px' }}>{d.overdueAmountLabel}</span>
                <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--danger)', marginTop: '2px' }}>
                  {formatCurrency(duesPending, currencySymbol)}
                </div>
              </div>
            </div>
          </div>

          {/* Penalty Summary Card */}
          <div className="card" style={{ marginBottom: '20px', padding: '14px' }}>
            <div className="card-header" style={{ marginBottom: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: '.9rem', display: 'flex', alignItems: 'center', gap: '6px', margin: 0 }}>
                <span className="material-icons-outlined" style={{ fontSize: '18px', color: 'var(--primary)' }}>gavel</span>
                {d.penaltySummary}
              </h3>
              <Link href={`/penalties?q=${encodeURIComponent(loan.loanCode)}`} className="btn btn-ghost btn-xs" style={{ padding: '2px 6px', fontSize: '.7rem', height: 'auto', minHeight: 'auto' }}>
                <span className="material-icons-outlined" style={{ fontSize: '12px', marginRight: '3px' }}>open_in_new</span>
                View
              </Link>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px', marginBottom: '4px' }}>
              <div style={{ background: 'var(--bg)', padding: '8px', borderRadius: 'var(--radius-sm)', textAlign: 'center' }}>
                <span style={{ fontSize: '.65rem', color: 'var(--text-light)', textTransform: 'uppercase' }}>{d.totalWord}</span>
                <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--danger)', marginTop: '2px' }}>
                  {formatCurrency(totalPenalty, currencySymbol)}
                </div>
              </div>
              <div style={{ background: 'var(--bg)', padding: '8px', borderRadius: 'var(--radius-sm)', textAlign: 'center' }}>
                <span style={{ fontSize: '.65rem', color: 'var(--text-light)', textTransform: 'uppercase' }}>{d.settledWaived}</span>
                <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--success)', marginTop: '2px' }}>
                  {formatCurrency(settledPenalty + waivedPenalty, currencySymbol)}
                </div>
              </div>
              <div style={{ background: 'var(--bg)', padding: '8px', borderRadius: 'var(--radius-sm)', textAlign: 'center' }}>
                <span style={{ fontSize: '.65rem', color: 'var(--text-light)', textTransform: 'uppercase' }}>{d.netDue}</span>
                <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--primary-dark)', marginTop: '2px' }}>
                  {formatCurrency(netPenalty, currencySymbol)}
                </div>
              </div>
            </div>
            {netPenalty > 0 && (
              <div style={{ marginTop: '12px', display: 'flex', gap: '6px' }}>
                {!isAdmin ? (
                  <button className="btn btn-ghost btn-xs" style={{ flex: 1, border: '1px solid var(--border)', padding: '6px 8px', fontSize: '.75rem', minHeight: 'auto' }} onClick={() => openPenaltyModal({ id: 'new', grossPenalty: netPenalty }, 'request_waive')}>{d.requestPenaltyWaiver || 'Request Waiver'}</button>
                ) : (
                  <button className="btn btn-ghost btn-xs" style={{ flex: 1, border: '1px solid var(--border)', padding: '6px 8px', fontSize: '.75rem', minHeight: 'auto' }} onClick={() => openPenaltyModal({ id: 'new', grossPenalty: netPenalty }, 'waive')}>{d.waisePenalty}</button>
                )}
                <button className="btn btn-ghost btn-xs" style={{ flex: 1, border: '1px solid var(--border)', padding: '6px 8px', fontSize: '.75rem', minHeight: 'auto' }} onClick={() => openPenaltyModal({ id: 'new', grossPenalty: netPenalty }, 'settle')}>{d.settlePenalty}</button>
              </div>
            )}
          </div>

          {isInterestOnlyLoan && (
            <div className="card" style={{ marginBottom: '20px' }}>
              <div className="card-header">
                <h3>🔁 {d.interestOnly}</h3>
              </div>
              <div style={{ padding: '0 16px 16px', display: 'grid', gap: '10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
                  <span style={{ color: 'var(--text-secondary)', fontSize: '.85rem' }}>{d.outstandingPrincipal}</span>
                  <strong style={{ color: 'var(--primary-dark)' }}>{formatCurrency(outstandingPrincipal, currencySymbol)}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
                  <span style={{ color: 'var(--text-secondary)', fontSize: '.85rem' }}>{d.monthlyInterest}</span>
                  <strong>{formatCurrency(monthlyInterest, currencySymbol)}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
                  <span style={{ color: 'var(--text-secondary)', fontSize: '.85rem' }}>{d.monthlyInterestRate}</span>
                  <strong>{monthlyRatePercent}% ({monthlyRatePercent * 12}% {d.aprEquivalent})</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
                  <span style={{ color: 'var(--text-secondary)', fontSize: '.85rem' }}>{d.interestCollected}</span>
                  <strong>{formatCurrency(interestCollected, currencySymbol)}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', borderTop: '1px solid var(--border)', paddingTop: '10px' }}>
                  <span style={{ color: 'var(--text-secondary)', fontSize: '.85rem' }}>{d.totalDueToClose}</span>
                  <strong style={{ color: 'var(--danger)' }}>{formatCurrency(totalDueToClose, currencySymbol)}</strong>
                </div>
              </div>
            </div>
          )}

          {loan.status !== 'closed' && (
            <div className="card" style={{ marginBottom: '20px' }}>
              <div className="card-header">
                <h3>{isAdmin ? `🔧 ${d.adminActions}` : '⚙️ Actions'}</h3>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '8px' }}>
                <Link href={`/loans/${loan.loanCode}/edit`} className="btn btn-ghost" style={{ justifyContent: 'center', border: '1px solid var(--border)' }}>
                  {isAdmin ? d.editLoan : 'Request Loan Edit'}
                </Link>
                {agentPrecloseEnabled && (
                  <LoanPrecloseRequest loanId={loan.id} currencySymbol={currencySymbol} dict={dict} request={precloseRequest} />
                )}
                {isAdmin && (
                  <>
                    {isInterestOnlyLoan ? (
                      /* Preclose is hidden here: it allocates a lump sum against one
                         INSTALMENT, which on this model would land the principal on an
                         interest row. Full Closure settles the bullet properly. */
                      <>
                        <button className="btn btn-secondary" onClick={() => {
                          setPayAmount(0);
                          setPayMode('cash');
                          setPayRemarks('Principal part-payment');
                          setPartPrincipalModal(true);
                        }}>{d.principalPartPayment}</button>
                        <button className="btn btn-warning" style={{ background: '#F59E0B', color: '#fff', border: 'none' }} onClick={() => {
                          setPayMode('cash');
                          setPayRemarks('Full closure — principal settled');
                          setFullClosureModal(true);
                        }}>{d.fullClosure}</button>
                      </>
                    ) : (
                      foreclosureEnabled ? (
                        <button className="btn btn-warning" style={{ background: '#F59E0B', color: '#fff', border: 'none' }} onClick={handleOpenPreclose}>
                          {d.precloseAndSettle}
                        </button>
                      ) : (
                        <button
                          className="btn btn-secondary"
                          style={{ opacity: 0.6, cursor: 'not-allowed', background: 'var(--border)', color: 'var(--text-secondary)' }}
                          disabled
                          title={d.precloseAddonRequired || 'Requires Preclose & Early Settlement add-on'}
                        >
                          <span className="material-icons-outlined" style={{ fontSize: '14px', verticalAlign: 'middle', marginRight: '4px' }}>lock</span>
                          {d.precloseAndSettle}
                        </button>
                      )
                    )}
                    <button className="btn btn-danger" onClick={() => setCloseModal(true)}>{d.closeLoan}</button>
                    <button className="btn btn-secondary" onClick={() => setRenewModal(true)}>{d.renewLoan}</button>
                  </>
                )}
              </div>
            </div>
          )}

          <div className="card">
            <div className="card-header"><h3>📄 Collateral Details ({loan.loanType})</h3></div>
            <div style={{ padding: '0 16px 16px' }}>
              {(() => {
                let col: any = {};
                try {
                  if (loan.collateralDetails) col = JSON.parse(loan.collateralDetails);
                } catch(e) { console.error('collateralDetails parse error', e); }

                if (loan.loanType === 'gold') {
                  return (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', fontSize: '.85rem' }}>
                      <div><strong style={{ color: 'var(--text-secondary)' }}>{d.weight}:</strong><br />{col.grams || '—'} g</div>
                      <div><strong style={{ color: 'var(--text-secondary)' }}>{d.purity}:</strong><br />{col.carat || '—'}</div>
                      <div style={{ gridColumn: '1 / -1' }}><strong style={{ color: 'var(--text-secondary)' }}>{d.items}:</strong><br />{col.items || '—'}</div>
                    </div>
                  );
                }
                
                if (loan.loanType === 'property') {
                  return (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', fontSize: '.85rem' }}>
                      <div><strong style={{ color: 'var(--text-secondary)' }}>{d.typeLabel}:</strong><br /><span style={{ textTransform: 'capitalize' }}>{col.type || '—'}</span></div>
                      <div><strong style={{ color: 'var(--text-secondary)' }}>{d.estValue}:</strong><br />{formatCurrency(col.value || 0, currencySymbol)}</div>
                      <div style={{ gridColumn: '1 / -1' }}><strong style={{ color: 'var(--text-secondary)' }}>{d.addressLabel}:</strong><br />{col.address || '—'}</div>
                    </div>
                  );
                }

                // Default to Cheque (shows both legacy relational cheques and new JSON format)
                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {col.bankName && (
                      <div style={{ fontSize: '.85rem' }}>
                        <div><strong style={{ color: 'var(--text-secondary)' }}>{d.bankLabel}:</strong> {col.bankName}</div>
                        <div><strong style={{ color: 'var(--text-secondary)' }}>{d.chequeNoLabel}:</strong> {col.chequeNumber}</div>
                        <div><strong style={{ color: 'var(--text-secondary)' }}>{d.amountLabel2}:</strong> {formatCurrency(col.chequeAmount || 0, currencySymbol)}</div>
                      </div>
                    )}
                    {loan.customer?.securityCheques?.map((ch: any) => (
                      <div key={ch.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderTop: '1px solid var(--border)', fontSize: '.82rem' }}>
                        <span>{ch.bankName} — {ch.chequeNumber}</span>
                        <span className={getBadgeClass(ch.status)}>{ch.status}</span>
                      </div>
                    ))}
                    {!col.bankName && (!loan.customer?.securityCheques || loan.customer.securityCheques.length === 0) && (
                      <p style={{ fontSize: '.8rem', color: 'var(--text-light)', margin: 0 }}>{d.noCollateralRecorded}</p>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>

          {['active', 'overdue'].includes(loan.status) && (
            <NachPanel
              loanId={loan.id}
              customerId={loan.customerId ?? loan.customer?.id}
              customerName={loan.customer?.name}
              customerPhone={loan.customer?.phone}
              customerEmail={loan.customer?.email ?? undefined}
              defaultMaxAmount={Number(loan.perInstalment) || undefined}
              currencySymbol={currencySymbol}
              isAdmin={isAdmin}
            />
          )}

          <LoanTimeline loanId={loan.id} currencySymbol={currencySymbol} />
        </div>
      </div>

      {/* Loan-wide collect popup — same UX as the collection page. Pick a preset
          (today's due / total due), edit if needed; the server records it on
          the collection-date row for Actual. */}
      {collectOpen && (
        <div className="modal-overlay show" onClick={(e) => { if (e.target === e.currentTarget) setCollectOpen(false); }}>
          <div className="modal">
            <div className="modal-header">
              <h3>💰 {d.recordPayment}</h3>
              <button className="modal-close material-icons-outlined" onClick={() => setCollectOpen(false)}>close</button>
            </div>
            <div className="modal-body">
              <div style={{ background: 'var(--bg)', borderRadius: 'var(--radius-sm)', padding: '14px', marginBottom: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '.9rem' }}>
                  <span><strong>{loan.customer.name}</strong></span>
                  <span style={{ color: 'var(--text-secondary)' }}>{loan.loanCode}</span>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '12px', marginBottom: '14px' }}>
                <button
                  type="button"
                  onClick={() => { setCollectCard('today'); setCollectAmount(todayDueForLoan); }}
                  style={{
                    flex: 1, textAlign: 'left', cursor: 'pointer',
                    background: collectCard === 'today' ? 'rgba(245,158,11,0.08)' : 'var(--bg)',
                    border: `2px solid ${collectCard === 'today' ? 'var(--primary)' : 'var(--border)'}`,
                    borderRadius: 'var(--radius-sm)', padding: '12px 14px',
                  }}
                >
                  <div style={{ fontSize: '.72rem', fontWeight: 600, color: collectCard === 'today' ? 'var(--primary)' : 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.4px' }}>{d.todaysDue}</div>
                  <div style={{ fontSize: '1.3rem', fontWeight: 800, marginTop: '4px' }}>{formatCurrency(todayDueForLoan, currencySymbol)}</div>
                </button>
                <button
                  type="button"
                  onClick={() => { setCollectCard('total'); setCollectAmount(dueTillTodayForLoan); }}
                  style={{
                    flex: 1, textAlign: 'left', cursor: 'pointer',
                    background: collectCard === 'total' ? 'rgba(239,68,68,0.08)' : 'var(--bg)',
                    border: `2px solid ${collectCard === 'total' ? 'var(--danger)' : 'var(--border)'}`,
                    borderRadius: 'var(--radius-sm)', padding: '12px 14px',
                  }}
                >
                  <div style={{ fontSize: '.72rem', fontWeight: 600, color: collectCard === 'total' ? 'var(--danger)' : 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.4px' }}>{d.totalDueLabel}</div>
                  <div style={{ fontSize: '1.3rem', fontWeight: 800, marginTop: '4px' }}>{formatCurrency(dueTillTodayForLoan, currencySymbol)}</div>
                  {dueTillTodayForLoan > todayDueForLoan && (
                    <div style={{ fontSize: '.66rem', color: 'var(--text-secondary)', marginTop: '2px' }}>{d.includesPreviousOverdue}</div>
                  )}
                </button>
              </div>

              <div className="form-group">
                <label className="form-label">{d.receivedAmount} ({currencySymbol}) *</label>
                <input type="number" className="form-control" style={{ fontSize: '1.1rem', padding: '12px' }} value={collectAmount} onChange={(e) => setCollectAmount(Number(e.target.value))} min={0} required />
              </div>
              <div className="form-group">
                <label className="form-label">{d.paymentMode}</label>
                <select className="form-control" style={{ fontSize: '1rem', padding: '12px' }} value={collectMode} onChange={(e) => setCollectMode(e.target.value)}>
                  <option value="cash">{d.cash}</option>
                  <option value="upi">{d.upi}</option>
                  <option value="cheque">{d.cheque}</option>
                  <option value="bank_transfer">{d.bankTransfer}</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">{d.remarksOptional}</label>
                <input type="text" className="form-control" style={{ fontSize: '1rem', padding: '12px' }} value={collectRemarks} onChange={(e) => setCollectRemarks(e.target.value)} placeholder={d.notesPlaceholder} />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setCollectOpen(false)}>{d.cancel}</button>
              <button className="btn btn-primary" onClick={handleCollect} disabled={loading || collectAmount <= 0}>
                <span className="material-icons-outlined" style={{ fontSize: '18px' }}>check</span>
                {loading ? d.submitting : d.submitPayment}
              </button>
            </div>
          </div>
        </div>
      )}

      {paymentModal && (() => {
        return (
          <div className="modal-overlay show" onClick={(e) => { if (e.target === e.currentTarget) setPaymentModal(null); }}>
            <div className="modal">
              <div className="modal-header">
                <h3>💰 {Number(paymentModal.receivedAmount) > 0 ? (isAdmin ? 'Edit Payment' : 'Request Edit') : d.submit}</h3>
                <button className="modal-close material-icons-outlined" onClick={() => setPaymentModal(null)}>close</button>
              </div>
              <div className="modal-body">
                {duesPendingBox}

                <div style={{ background: 'var(--bg)', borderRadius: 'var(--radius-sm)', padding: '14px', marginBottom: '16px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '.9rem' }}>
                    <span><strong>{loan.customer.name}</strong></span>
                    <span style={{ color: 'var(--text-secondary)' }}>Instalment #{paymentModal.instalmentNo}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '.82rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                    <span>{d.dueDateLabel}: {formatDate(paymentModal.dueDate)}</span>
                    <span>{Number(paymentModal.receivedAmount) > 0 ? 'Previously Paid' : d.amountLabel}: <strong>{formatCurrency(Number(paymentModal.receivedAmount) > 0 ? paymentModal.receivedAmount : paymentModal.dueAmount, currencySymbol)}</strong></span>
                  </div>
                </div>

              {Number(paymentModal.receivedAmount) > 0 && !isAdmin ? (
                <div className="form-group">
                  <label className="form-label">Correct Amount ({currencySymbol}) *</label>
                  <input type="number" className="form-control" style={{ fontSize: '1.1rem', padding: '12px' }} value={payAmount} onChange={(e) => setPayAmount(Number(e.target.value))} min={0} required />
                  <div style={{ marginTop: '12px' }}>
                    <label className="form-label">{d.reasonForChange} *</label>
                    <textarea className="form-control" value={payReason} onChange={(e) => setPayReason(e.target.value)} placeholder={d.explainChange} required rows={3} />
                  </div>
                </div>
              ) : (
                <>
                  <div className="form-group">
                    <label className="form-label">{Number(paymentModal.receivedAmount) > 0 ? 'Corrected Total' : d.receivedAmount} ({currencySymbol}) *</label>
                    <input type="number" className="form-control" style={{ fontSize: '1.1rem', padding: '12px' }} value={payAmount} onChange={(e) => setPayAmount(Number(e.target.value))} min={0} required />
                  </div>
                  <div className="form-group">
                    <label className="form-label">{d.paymentMode}</label>
                    <select className="form-control" style={{ fontSize: '1rem', padding: '12px' }} value={payMode} onChange={(e) => setPayMode(e.target.value)}>
                      <option value="cash">{d.cash}</option>
                      <option value="upi">{d.upi}</option>
                      <option value="cheque">{d.cheque}</option>
                      <option value="bank_transfer">{d.bankTransfer}</option>
                    </select>
                  </div>
                  {payMode === 'upi' && qrCodeUrl && (
                    <div style={{ textAlign: 'center', margin: '16px 0', padding: '16px', background: '#fff', border: '1px dashed var(--border)', borderRadius: '8px' }}>
                      <p style={{ fontSize: '.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '8px', marginTop: 0 }}>Scan to Pay via UPI{upiId ? ` · ${upiId}` : ''}</p>
                      <img src={qrCodeUrl} alt={d.upiQrAlt} style={{ display: 'block', margin: '0 auto', width: '150px', height: '150px' }} />
                    </div>
                  )}
                  {payMode === 'upi' && !upiId && (
                    <p style={{ fontSize: '.78rem', color: 'var(--danger, #dc2626)', margin: '12px 0', textAlign: 'center' }}>
                      {d.noUpiConfigured}
                    </p>
                  )}
                  <div className="form-group">
                    <label className="form-label">{d.remarksOptional}</label>
                    <input type="text" className="form-control" style={{ fontSize: '1rem', padding: '12px' }} value={payRemarks} onChange={(e) => setPayRemarks(e.target.value)} placeholder={d.notesPlaceholder} />
                  </div>
                </>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setPaymentModal(null)}>{d.cancel}</button>
              <button className="btn btn-primary" onClick={handleSubmitPayment} disabled={loading || payAmount < 0 || (Number(paymentModal.receivedAmount) > 0 && !isAdmin && !payReason.trim())}>
                <span className="material-icons-outlined" style={{ fontSize: '18px' }}>check</span>
                {loading ? (Number(paymentModal.receivedAmount) > 0 && !isAdmin ? 'Sending...' : d.submitting) : (Number(paymentModal.receivedAmount) > 0 ? (isAdmin ? 'Update Payment' : 'Send Request') : d.submitPayment)}
              </button>
            </div>
          </div>
        </div>
      );
      })()}

      {/* Penalty Modal */}
      {penaltyModal && (
        <div className="modal-overlay show" onClick={(e) => { if (e.target === e.currentTarget) setPenaltyModal(null); }}>
          <div className="modal">
            <div className="modal-header">
              <h3>⚖️ {penAction === 'request_waive' ? (d.requestPenaltyWaiver || 'Request Penalty Waiver') : (penAction === 'waive' ? d.waisePenalty : d.settlePenalty)}</h3>
              <button className="modal-close material-icons-outlined" onClick={() => setPenaltyModal(null)}>close</button>
            </div>
            <div className="modal-body">
              {duesPendingBox}

              <div style={{ background: 'var(--bg)', borderRadius: 'var(--radius-sm)', padding: '14px', marginBottom: '16px' }}>
                <p style={{ fontSize: '.85rem' }}><strong>{loan.customer.name}</strong> — {loan.loanCode}</p>
                <p style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--danger)', marginTop: '6px' }}>
                  Gross Penalty: {formatCurrency(penaltyModal.grossPenalty, currencySymbol)}
                </p>
              </div>
              <div className="form-group">
                <label className="form-label">{penAction === 'request_waive' ? 'Waiver Amount' : (penAction === 'waive' ? 'Waive' : 'Settlement')} Amount ({currencySymbol})</label>
                <input type="number" className="form-control" value={penAmount} onChange={(e) => setPenAmount(Number(e.target.value))} min={0} />
              </div>
              {penAction === 'settle' && (
                <div className="form-group">
                  <label className="form-label">{d.paymentMode}</label>
                  <select className="form-control" value={penPaymentMode} onChange={(e) => setPenPaymentMode(e.target.value)}>
                    <option value="cash">{d.cash}</option>
                    <option value="upi">{d.upi}</option>
                    <option value="bank_transfer">{d.bankTransfer}</option>
                    <option value="cheque">{d.cheque}</option>
                  </select>
                </div>
              )}
              <div className="form-group">
                <label className="form-label">{penAction === 'request_waive' ? `${d.notes || 'Reason'} *` : d.notes}</label>
                <input type="text" className="form-control" value={penNotes} onChange={(e) => setPenNotes(e.target.value)} placeholder={penAction === 'request_waive' ? 'Reason for waiver request' : d.addNotes} />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setPenaltyModal(null)}>{d.cancel}</button>
              <button className="btn btn-primary" onClick={handleSubmitPenalty} disabled={loading || (penAction === 'request_waive' && !penNotes.trim())}>
                <span className="material-icons-outlined" style={{ fontSize: '16px' }}>check</span>
                {loading ? 'Processing...' : (penAction === 'request_waive' ? 'Submit Request' : 'Confirm')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Interest-Only: principal part-payment. Reduces the outstanding principal,
          which re-prices every still-upcoming monthly interest due. */}
      {partPrincipalModal && (
        <div className="modal-overlay show" onClick={(e) => { if (e.target === e.currentTarget) setPartPrincipalModal(false); }}>
          <div className="modal">
            <div className="modal-header">
              <h3>💵 {d.principalPartPayment}</h3>
              <button className="modal-close material-icons-outlined" onClick={() => setPartPrincipalModal(false)}>close</button>
            </div>
            <div className="modal-body">
              <div style={{ background: 'var(--bg-alt)', borderRadius: 'var(--radius-sm)', padding: '16px', marginBottom: '16px', border: '1px solid var(--border)' }}>
                <p style={{ fontSize: '.85rem', color: 'var(--text-secondary)' }}>
                  {d.outstandingPrincipalIs} <strong>{formatCurrency(outstandingPrincipal, currencySymbol)}</strong>{' '}
                  {d.atRatePerMonth} {monthlyRatePercent}% / {d.perMonthSuffix}{' '}
                  (<strong>{formatCurrency(monthlyInterest, currencySymbol)}</strong> {d.perMonthSuffix}).{' '}
                  {d.partPaymentRepricesDues}
                </p>
              </div>

              <div className="form-group">
                <label className="form-label">Amount ({currencySymbol})</label>
                <input type="number" className="form-control" style={{ fontSize: '1.1rem', padding: '12px' }} value={payAmount} onChange={(e) => setPayAmount(Number(e.target.value))} min={0} max={outstandingPrincipal} />
                {payAmount > 0 && payAmount < outstandingPrincipal && (
                  <div style={{ marginTop: '8px', fontSize: '.85rem', color: 'var(--primary-dark)', fontWeight: 600 }}>
                    New principal {formatCurrency(outstandingPrincipal - payAmount, currencySymbol)} → {formatCurrency(Math.round((outstandingPrincipal - payAmount) * (monthlyRatePercent / 100)), currencySymbol)} / month
                  </div>
                )}
              </div>
              <div className="form-group">
                <label className="form-label">{d.paymentMode}</label>
                <select className="form-control" style={{ fontSize: '1rem', padding: '12px' }} value={payMode} onChange={(e) => setPayMode(e.target.value)}>
                  <option value="cash">{d.cash}</option>
                  <option value="upi">{d.upi}</option>
                  <option value="cheque">{d.cheque}</option>
                  <option value="bank_transfer">{d.bankTransfer}</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">{d.remarksReference}</label>
                <input type="text" className="form-control" style={{ fontSize: '1rem', padding: '12px' }} value={payRemarks} onChange={(e) => setPayRemarks(e.target.value)} />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setPartPrincipalModal(false)}>{d.cancel}</button>
              <button className="btn btn-primary" onClick={handlePartPayPrincipal} disabled={loading || payAmount <= 0 || payAmount >= outstandingPrincipal}>
                {loading ? 'Processing...' : 'Record Part Payment'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Interest-Only: full closure — collects the principal bullet plus any
          interest already due, then closes the loan. */}
      {fullClosureModal && (
        <div className="modal-overlay show" onClick={(e) => { if (e.target === e.currentTarget) setFullClosureModal(false); }}>
          <div className="modal">
            <div className="modal-header">
              <h3>🏁 {d.fullClosure}</h3>
              <button className="modal-close material-icons-outlined" onClick={() => setFullClosureModal(false)}>close</button>
            </div>
            <div className="modal-body">
              <div style={{ background: '#FFFBEB', borderRadius: 'var(--radius-sm)', padding: '16px', marginBottom: '16px', border: '1px solid #FCD34D' }}>
                <p style={{ fontSize: '.9rem', fontWeight: 600, color: '#92400E' }}>{d.collectFullPrincipalClose}</p>
                <p style={{ fontSize: '.82rem', color: '#B45309', marginTop: '6px' }}>
                  {d.closureCollects} <strong>{formatCurrency(totalDueToClose, currencySymbol)}</strong> {d.closureOutstandingPrincipalOf}{' '}
                  {formatCurrency(outstandingPrincipal, currencySymbol)}
                  {interestDueNow > 0 && <> {d.plusWord} {formatCurrency(interestDueNow, currencySymbol)} {d.closurePlusInterestDue}</>}.
                  {d.closureRemainingWaived} <strong>{d.closedUpper}</strong>.
                </p>
              </div>

              <div className="form-group">
                <label className="form-label">{d.totalDueToClose} ({currencySymbol})</label>
                <input type="number" className="form-control" style={{ fontSize: '1.1rem', padding: '12px' }} value={totalDueToClose} disabled />
              </div>
              <div className="form-group">
                <label className="form-label">{d.paymentMode}</label>
                <select className="form-control" style={{ fontSize: '1rem', padding: '12px' }} value={payMode} onChange={(e) => setPayMode(e.target.value)}>
                  <option value="cash">{d.cash}</option>
                  <option value="upi">{d.upi}</option>
                  <option value="cheque">{d.cheque}</option>
                  <option value="bank_transfer">{d.bankTransfer}</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">{d.remarksReference}</label>
                <input type="text" className="form-control" style={{ fontSize: '1rem', padding: '12px' }} value={payRemarks} onChange={(e) => setPayRemarks(e.target.value)} />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setFullClosureModal(false)}>{d.cancel}</button>
              <button className="btn btn-warning" style={{ background: '#F59E0B', color: '#fff', border: 'none' }} onClick={handleFullClosure} disabled={loading || totalDueToClose <= 0}>
                <span className="material-icons-outlined" style={{ fontSize: '16px' }}>done_all</span>
                {loading ? 'Processing...' : 'Collect & Close'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Preclose Loan Modal */}
      {precloseModal && (
        <div className="modal-overlay show" onClick={(e) => { if (e.target === e.currentTarget && !loading) setPrecloseModal(false); }}>
          <div className="modal" style={{ maxWidth: '540px', width: '100%' }}>
            <div className="modal-header">
              <h3>⚡ {d.precloseAndEarlySettlement || d.preclose}</h3>
              <button className="modal-close material-icons-outlined" onClick={() => setPrecloseModal(false)} disabled={loading}>close</button>
            </div>
            <div className="modal-body">
              {duesPendingBox}

              <div style={{ background: '#FFFBEB', borderRadius: 'var(--radius-sm)', padding: '12px 14px', marginBottom: '14px', border: '1px solid #FCD34D' }}>
                <p style={{ fontSize: '.88rem', fontWeight: 600, color: '#92400E', margin: 0 }}>{d.preclosureFullSettlement}</p>
                <p style={{ fontSize: '.8rem', color: '#B45309', marginTop: '4px', margin: 0 }}>
                  {d.preclosureDescStart} <strong>{formatCurrency(payAmount, currencySymbol)}</strong>{d.preclosureDescEnd} <strong>{d.closedUpper}</strong>.
                </p>
              </div>

              {foreclosureLoading ? (
                <div style={{ textAlign: 'center', padding: '24px', color: 'var(--text-secondary)' }}>
                  Calculating settlement...
                </div>
              ) : (
                <>
                  {foreclosureCalc && (
                    <div style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', overflow: 'hidden', marginBottom: '14px' }}>
                      {foreclosureCalc.lineItems?.map((item: any, i: number) => (
                        <div
                          key={i}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '7px 12px',
                            borderBottom: i < foreclosureCalc.lineItems.length - 1 ? '1px solid var(--border)' : 'none',
                            background: item.highlight ? 'rgba(245, 158, 11, 0.08)' : 'transparent',
                            fontWeight: item.highlight ? 600 : 400,
                            fontSize: '.82rem',
                          }}
                        >
                          <span style={{ color: item.highlight ? 'var(--text)' : 'var(--text-secondary)' }}>{item.label}</span>
                          <span
                            style={{
                              fontWeight: item.highlight ? 700 : 500,
                              color: item.amount < 0 ? 'var(--success, #059669)' : item.highlight ? '#D97706' : 'var(--text)',
                            }}
                          >
                            {item.amount < 0 ? '− ' : ''}{formatCurrency(Math.abs(item.amount), currencySymbol)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="form-group" style={{ marginBottom: '12px' }}>
                    <label className="form-label" style={{ fontSize: '.82rem', fontWeight: 600 }}>
                      {d.settlementDiscount || 'Settlement Discount / Rebate'} ({currencySymbol}) — optional
                    </label>
                    <input
                      type="number"
                      className="form-control"
                      style={{ fontSize: '.95rem', padding: '10px' }}
                      value={foreclosureDiscount || ''}
                      min={0}
                      max={foreclosureCalc ? foreclosureCalc.principalOutstanding : outstanding}
                      placeholder="0"
                      onChange={(e) => handleDiscountChange(Number(e.target.value) || 0)}
                    />
                    <span style={{ fontSize: '.72rem', color: 'var(--text-secondary)', marginTop: '2px', display: 'block' }}>
                      Reduces final settlement total by waiving accrued penalties or discounting balance.
                    </span>
                  </div>

                  <div className="form-group" style={{ marginBottom: '12px' }}>
                    <label className="form-label" style={{ fontSize: '.82rem', fontWeight: 600 }}>
                      {d.settlementAmount || 'Total Settlement Amount'} ({currencySymbol})
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      style={{ fontSize: '1.1rem', fontWeight: 700, padding: '10px', color: '#D97706', background: 'var(--bg)' }}
                      value={formatCurrency(payAmount, currencySymbol)}
                      disabled
                    />
                  </div>

                  <div className="form-group" style={{ marginBottom: '12px' }}>
                    <label className="form-label" style={{ fontSize: '.82rem', fontWeight: 600 }}>{d.paymentMode}</label>
                    <select className="form-control" style={{ fontSize: '.95rem', padding: '10px' }} value={payMode} onChange={(e) => setPayMode(e.target.value)}>
                      <option value="cash">{d.cash}</option>
                      <option value="upi">{d.upi}</option>
                      <option value="cheque">{d.cheque}</option>
                      <option value="bank_transfer">{d.bankTransfer}</option>
                    </select>
                  </div>

                  <div className="form-group" style={{ marginBottom: '12px' }}>
                    <label className="form-label" style={{ fontSize: '.82rem', fontWeight: 600 }}>{d.remarksReference}</label>
                    <input type="text" className="form-control" style={{ fontSize: '.95rem', padding: '10px' }} value={payRemarks} onChange={(e) => setPayRemarks(e.target.value)} />
                  </div>

                  {loan.customer?.securityCheques?.some((c: any) => c.status === 'active') && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                      <input
                        type="checkbox"
                        id="preclose-cheque-returned"
                        checked={chequeReturned}
                        onChange={(e) => setChequeReturned(e.target.checked)}
                      />
                      <label htmlFor="preclose-cheque-returned" style={{ fontSize: '.82rem', cursor: 'pointer' }}>
                        {d.securityChequesReturned || 'Confirm security cheques have been returned to customer'}
                      </label>
                    </div>
                  )}
                </>
              )}
            </div>
            <div className="modal-footer" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <button className="btn btn-secondary" onClick={() => setPrecloseModal(false)} disabled={loading}>{d.cancel}</button>
              <div style={{ display: 'flex', gap: '8px' }}>
                <a
                  href={`/api/loans/${loan.id}/settlement-letter?discount=${foreclosureDiscount || 0}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary"
                  style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                >
                  <span className="material-icons-outlined" style={{ fontSize: '15px' }}>picture_as_pdf</span>
                  {d.previewLetter || 'Preview Letter'}
                </a>
                <button className="btn btn-warning" style={{ background: '#F59E0B', color: '#fff', border: 'none' }} onClick={handlePrecloseLoan} disabled={loading || foreclosureLoading}>
                  <span className="material-icons-outlined" style={{ fontSize: '16px' }}>done_all</span>
                  {loading ? 'Processing...' : 'Settle & Close'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <PenaltyResolutionModal
        isOpen={penaltyPopup}
        penaltyDue={Number(foreclosureCalc?.penaltyDue ?? 0)}
        missedDays={Number(foreclosureCalc?.penaltyMissedDays ?? 0)}
        currencySymbol={currencySymbol}
        dict={dict}
        onCancel={() => setPenaltyPopup(false)}
        onConfirm={(r) => submitPreclose(r)}
      />
      {penaltyOutcome && (
        <Modal isOpen onClose={() => setPenaltyOutcome(null)} title={dict.precloseRequest.outcomeTitle}>
          <p>{penaltyOutcomeText(penaltyOutcome, dict, (n) => formatCurrency(n, currencySymbol))}</p>
          <div className="modal-footer">
            <button type="button" className="btn btn-primary" onClick={() => setPenaltyOutcome(null)}>{dict.precloseRequest.continue}</button>
          </div>
        </Modal>
      )}

      {/* Close Loan Modal */}
      {closeModal && (
        <div className="modal-overlay show" onClick={(e) => { if (e.target === e.currentTarget) setCloseModal(false); }}>
          <div className="modal">
            <div className="modal-header">
              <h3>🔒 {d.closeLoan}</h3>
              <button className="modal-close material-icons-outlined" onClick={() => setCloseModal(false)}>close</button>
            </div>
            <div className="modal-body">
              {duesPendingBox}

              <div style={{ background: '#FEF2F2', borderRadius: 'var(--radius-sm)', padding: '16px', marginBottom: '16px' }}>
                <p style={{ fontSize: '.9rem', fontWeight: 600, color: '#991B1B' }}>{d.confirmCloseQuestion}</p>
                <p style={{ fontSize: '.82rem', color: '#B91C1C', marginTop: '6px' }}>
                  This will permanently mark <strong>{loan.loanCode}</strong> as closed. 
                  {loan.paidCount < loan.totalInstalments && (
                    <span> {loan.totalInstalments - loan.paidCount} instalments are still unpaid.</span>
                  )}
                </p>
              </div>

              {/* Security cheque return checklist */}
              {(() => {
                const activeChqs = (loan.customer?.securityCheques ?? []).filter((c: any) => c.status === 'active');
                if (activeChqs.length === 0) return null;
                return (
                  <div style={{ background: '#FFFBEB', border: '1px solid #FCD34D', borderRadius: 'var(--radius-sm)', padding: '14px' }}>
                    <p style={{ fontSize: '.88rem', fontWeight: 600, color: '#92400E', marginBottom: '10px' }}>
                      ⚠️ {activeChqs.length} security cheque{activeChqs.length > 1 ? 's' : ''} on file — please return to borrower
                    </p>
                    <ul style={{ fontSize: '.82rem', color: '#78350F', marginBottom: '12px', paddingLeft: '18px' }}>
                      {activeChqs.map((c: any) => (
                        <li key={c.id}>{c.bankName} — #{c.chequeNumber}</li>
                      ))}
                    </ul>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '.85rem' }}>
                      <input
                        type="checkbox"
                        checked={chequeReturned}
                        onChange={(e) => setChequeReturned(e.target.checked)}
                      />
                      {d.confirmChequesReturned}
                    </label>
                  </div>
                );
              })()}
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setCloseModal(false)}>{d.cancel}</button>
              <button className="btn btn-danger" onClick={handleCloseLoan} disabled={loading}>
                <span className="material-icons-outlined" style={{ fontSize: '16px' }}>lock</span>
                {loading ? 'Closing...' : 'Close Loan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Renew Loan Modal */}
      {renewModal && (
        <div className="modal-overlay show" onClick={(e) => { if (e.target === e.currentTarget) setRenewModal(false); }}>
          <div className="modal">
            <div className="modal-header">
              <h3>🔄 {d.renewLoan}</h3>
              <button className="modal-close material-icons-outlined" onClick={() => setRenewModal(false)}>close</button>
            </div>
            <div className="modal-body">
              {duesPendingBox}

              <div style={{ background: '#EFF6FF', borderRadius: 'var(--radius-sm)', padding: '16px', marginBottom: '12px' }}>
                <p style={{ fontSize: '.9rem', fontWeight: 600, color: '#1E40AF' }}>{d.renewQuestion} <strong>{loan.loanCode}</strong>?</p>
                <p style={{ fontSize: '.82rem', color: '#1D4ED8', marginTop: '6px' }}>
                  {d.renewLoanDesc}{' '}
                  ({loan.frequency}, {loan.tenure} {d.instalmentsStarting}){' '}
                  {d.oldLoanPreserved}
                </p>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setRenewModal(false)}>{d.cancel}</button>
              <button className="btn btn-primary" onClick={handleRenewLoan} disabled={loading}>
                <span className="material-icons-outlined" style={{ fontSize: '16px' }}>autorenew</span>
                {loading ? 'Renewing...' : 'Renew Loan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {payLinkModal && (
        <div className="modal-overlay show" onClick={(e) => { if (e.target === e.currentTarget) setPayLinkModal(null); }}>
          <div className="modal">
            <div className="modal-header">
              <h3>📲 {d.selfPayLink}</h3>
              <button className="modal-close material-icons-outlined" onClick={() => setPayLinkModal(null)}>close</button>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: '.9rem', marginBottom: '10px' }}>
                Instalment #{payLinkModal.instNo} · <strong>{formatCurrency(payLinkModal.amount, currencySymbol)}</strong>
              </p>
              <input
                readOnly
                value={payLinkModal.url}
                onFocus={(e) => e.currentTarget.select()}
                style={{ width: '100%', padding: '10px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: '.82rem', marginBottom: '10px' }}
              />
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => { navigator.clipboard.writeText(payLinkModal.url); setPayLinkCopied(true); }}
                >
                  <span className="material-icons-outlined" style={{ fontSize: '16px' }}>content_copy</span>
                  {payLinkCopied ? 'Copied' : 'Copy'}
                </button>
                {loan.customer?.phone && (
                  <a
                    className="btn btn-primary btn-sm"
                    href={`https://wa.me/${String(loan.customer.phone).replace(/\D/g, '').replace(/^(\d{10})$/, '91$1')}?text=${encodeURIComponent(`Pay ${formatCurrency(payLinkModal.amount, currencySymbol)} for loan ${loan.loanCode}: ${payLinkModal.url}`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', textDecoration: 'none' }}
                  >
                    <span className="material-icons-outlined" style={{ fontSize: '16px' }}>chat</span>
                    WhatsApp
                  </a>
                )}
                <a className="btn btn-ghost btn-sm" href={payLinkModal.url} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'none' }}>
                  Open
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
