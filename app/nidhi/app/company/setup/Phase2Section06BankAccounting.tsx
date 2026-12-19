'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { DataTable, InlineNotice, StatusBadge } from '@/components/nidhi/ui';
import { NIDHI_CUSTOMER_ACCOUNTING_PATH, NIDHI_CUSTOMER_TELLER_PATH } from '@/lib/nidhi/edition';
import type { Phase2Copy, Phase2OverviewData, Phase2PostFn } from './phase2Types';

export default function Phase2Section06BankAccounting({
  copy,
  data,
  scopeQuery,
  busy,
  activeScreen,
  onSelectScreen,
  postPhase2,
}: {
  copy: Phase2Copy;
  data: Phase2OverviewData;
  scopeQuery: string;
  busy: boolean;
  activeScreen: string;
  onSelectScreen: (screen: string) => void;
  postPhase2: Phase2PostFn;
}) {
  const { actor, sec06, businessDateIso } = data;
  const canMake = !actor.isReadOnlyViewer && (actor.reviewerRole === 'maker' || actor.isAdmin);
  const canCheck = !actor.isReadOnlyViewer && actor.reviewerRole === 'checker';
  const canTeller = !actor.isReadOnlyViewer && (actor.isTeller || actor.reviewerRole === 'maker');

  const currentScreen = ['P2-S08', 'P2-S09', 'P2-S10', 'P2-S11', 'P2-S12', 'P2-S13'].includes(activeScreen)
    ? activeScreen
    : 'P2-S08';

  // P2-S08 Bank registration
  const [bankName, setBankName] = useState('State Bank of India');
  const [bankBranch, setBankBranch] = useState('Guindy Industrial');
  const [ifsc, setIfsc] = useState('SBIN0000800');
  const [acctNo, setAcctNo] = useState('300100200301');
  const [holder, setHolder] = useState(data.phase1Ref.legalEntityName || 'NidhiCore Sandbox Company');
  const assetAccounts = sec06.coaAccounts.filter((a) => a.classType === 'asset' && a.isActive);
  const preferredBankGl = assetAccounts.find((a) => a.code === '1201' || a.name.toLowerCase().includes('bank')) ?? assetAccounts[0];
  const [bankLedgerId, setBankLedgerId] = useState(preferredBankGl?.id ?? sec06.coaAccounts[0]?.id ?? '');

  // P2-S09 COA role mapping & Opening balance snapshot
  const [mapRoleKey, setMapRoleKey] = useState<string>(sec06.coaRoleCatalogue[0]?.roleKey ?? 'bank_account');
  const [mapAcctId, setMapAcctId] = useState<string>(sec06.coaAccounts[0]?.id ?? '');
  const [mapReason, setMapReason] = useState('Canonical ledger role assignment');

  const [cutoverKey, setCutoverKey] = useState(`CUTOVER-${businessDateIso}`);
  const [cutoverDate, setCutoverDate] = useState(businessDateIso);
  const [cutoverMode, setCutoverMode] = useState<'ZERO_BALANCE' | 'OPENING_BALANCES'>('ZERO_BALANCE');
  const [openNotes, setOpenNotes] = useState('Verified balanced opening snapshot');

  // P2-S10 Period
  const [periodKey, setPeriodKey] = useState(businessDateIso.slice(0, 7));
  const [periodReason, setPeriodReason] = useState('Sandbox fiscal period control');

  // P2-S11 Statement staging
  const [stmtBankId, setStmtBankId] = useState(sec06.canonicalBanks[0]?.id ?? '');
  const [stmtCsv, setStmtCsv] = useState(`date,reference,debit,credit\n${businessDateIso},share-ref-001,0.00,150.00`);
  const [stmtOpen, setStmtOpen] = useState('0.00');
  const [stmtClose, setStmtClose] = useState('150.00');

  // P2-S12 Teller
  const [tellerOpenCash, setTellerOpenCash] = useState('0.00');

  async function handleProposeBank(e: FormEvent) {
    e.preventDefault();
    const encoder = new TextEncoder();
    const digestBuf = await crypto.subtle.digest('SHA-256', encoder.encode(`${bankName}:${ifsc}:${acctNo}:${businessDateIso}`));
    const hex = Array.from(new Uint8Array(digestBuf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    await postPhase2({
      action: 'proposeHouseBank',
      ownerType: 'HOUSE_BANK',
      bankName,
      branchName: bankBranch,
      ifscCode: ifsc,
      accountNumber: acctNo,
      accountHolderName: holder,
      ownershipEvidenceHash: hex,
      ledgerAccountId: bankLedgerId || undefined,
      effectiveFrom: businessDateIso,
    });
  }

  async function handleOpeningSnapshot(e: FormEvent) {
    e.preventDefault();
    await postPhase2({
      action: 'saveOpeningSnapshot',
      cutoverKey,
      cutoverDate,
      mode: cutoverMode,
      lines: [],
      subledger: { memberShareCapital: '0.00', fdLiability: '0.00', rdLiability: '0.00', loanReceivable: '0.00', cashAndBank: '0.00' },
      submit: true,
    });
  }

  return (
    <div className="ph1-section-shell" data-testid="phase2-section-06">
      <div className="ph1-section-bar">
        <h2>{copy.ph2Sec06Title}</h2>
        <div className="ph1-subtabs" role="tablist">
          {[
            ['P2-S08', copy.ph2ScreenS08],
            ['P2-S09', copy.ph2ScreenS09],
            ['P2-S10', copy.ph2ScreenS10],
            ['P2-S11', copy.ph2ScreenS11],
            ['P2-S12', copy.ph2ScreenS12],
            ['P2-S13', copy.ph2ScreenS13],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={currentScreen === id}
              className={`ph1-subtab ${currentScreen === id ? 'is-active' : ''}`}
              onClick={() => onSelectScreen(id)}
            >
              <span className="sr-only">{`${id} `}</span>
              {label}
            </button>
          ))}
        </div>
      </div>

      {actor.isReadOnlyViewer && <InlineNotice tone="info" message={copy.ph2ReadOnlyNotice} />}

      {currentScreen === 'P2-S08' && (
        <section className="card workspace-panel" data-testid="screen-p2-s08">
          <div className="card-header">
            <h3>{copy.ph2ScreenS08}</h3>
            <Link href={`${NIDHI_CUSTOMER_ACCOUNTING_PATH}?${scopeQuery}&tab=bank`} className="btn btn-secondary btn-sm">{copy.ph2OpenCanonicalWorkspace}</Link>
          </div>
          {canMake && (
            <form className="ph1-form-grid" onSubmit={handleProposeBank}>
              <label>{copy.ph2BankNameLabel}<input className="form-control" value={bankName} onChange={(e) => setBankName(e.target.value)} required /></label>
              <label>{copy.ph2BankBranchLabel}<input className="form-control" value={bankBranch} onChange={(e) => setBankBranch(e.target.value)} required /></label>
              <label>{copy.ph2BankIfscLabel}<input className="form-control" value={ifsc} onChange={(e) => setIfsc(e.target.value)} required /></label>
              <label>{copy.ph2BankAccountNoLabel}<input className="form-control" value={acctNo} onChange={(e) => setAcctNo(e.target.value)} required /></label>
              <label>{copy.ph2BankHolderLabel}<input className="form-control" value={holder} onChange={(e) => setHolder(e.target.value)} required /></label>
              <label>{copy.ph2BankLedgerAcctLabel}
                <select className="form-control" value={bankLedgerId} onChange={(e) => setBankLedgerId(e.target.value)}>
                  {sec06.coaAccounts.map((a) => <option key={a.id} value={a.id}>{a.code} · {a.name} ({a.classType})</option>)}
                </select>
              </label>
              <button type="submit" className="btn btn-primary" disabled={busy}>{copy.ph2ProposeBankBtn}</button>
            </form>
          )}
          <DataTable
            copy={copy}
            columns={[
              { key: 'name', label: copy.ph2BankNameLabel, render: (b) => `${b.bankName} (${b.branchName})` },
              { key: 'mask', label: 'Masked Account', render: (b) => <code>{b.maskedAccountNumber}</code> },
              { key: 'ifsc', label: copy.ph2BankIfscLabel, render: (b) => b.ifscCode },
              { key: 'st', label: 'Status', render: (b) => <StatusBadge status={b.status} /> },
              { key: 'act', label: 'Review', render: (b) => canCheck && b.status === 'PENDING_APPROVAL' ? <button type="button" className="btn btn-primary btn-sm" onClick={() => postPhase2({ action: 'approveHouseBank', accountId: b.id })}>{copy.approveButton}</button> : '—' },
            ]}
            rows={sec06.proposedBanks}
            rowKey={(r) => r.id}
            emptyTitle="No proposed banks"
            emptyDescription="Propose a verified House Bank account above."
          />
        </section>
      )}

      {currentScreen === 'P2-S09' && (
        <section className="card workspace-panel" data-testid="screen-p2-s09">
          <div className="card-header"><h3>{copy.ph2ScreenS09}</h3></div>
          <div className="ph1-subpanel">
            <strong>Validated COA Role Coverage:</strong> {sec06.coaCheck.validMappedCount} / {sec06.coaCheck.totalRequired} {sec06.coaCheck.complete ? '(Complete)' : `(Missing: ${sec06.coaCheck.missingRoles.join(', ')})`}
          </div>
          {canMake && (
            <form className="ph1-form-grid" onSubmit={(e) => { e.preventDefault(); postPhase2({ action: 'proposeCoaMapping', roleKey: mapRoleKey, accountId: mapAcctId, effectiveFrom: businessDateIso, reason: mapReason }); }}>
              <label>{copy.ph2CoaRoleLabel}
                <select className="form-control" value={mapRoleKey} onChange={(e) => setMapRoleKey(e.target.value)}>
                  {sec06.coaRoleCatalogue.map((r) => <option key={r.roleKey} value={r.roleKey}>{r.roleKey} ({r.expectedClassType})</option>)}
                </select>
              </label>
              <label>{copy.ph2CoaAccountSelectLabel}
                <select className="form-control" value={mapAcctId} onChange={(e) => setMapAcctId(e.target.value)}>
                  {sec06.coaAccounts.map((a) => <option key={a.id} value={a.id}>{a.code} · {a.name} ({a.classType})</option>)}
                </select>
              </label>
              <label>Reason<input className="form-control" value={mapReason} onChange={(e) => setMapReason(e.target.value)} required /></label>
              <button type="submit" className="btn btn-primary" disabled={busy}>{copy.ph2MapCoaRoleBtn}</button>
            </form>
          )}
          <DataTable
            copy={copy}
            columns={[
              { key: 'role', label: 'Role', render: (m) => m.roleKey },
              { key: 'acct', label: 'Mapped Account', render: (m) => `${m.accountCode} · ${m.accountName} (${m.accountClassType})` },
              { key: 'st', label: 'Status', render: (m) => <StatusBadge status={m.approvalStatus} /> },
              { key: 'act', label: 'Action', render: (m) => canCheck && m.approvalStatus === 'SUBMITTED' ? <button type="button" className="btn btn-primary btn-sm" onClick={() => postPhase2({ action: 'reviewCoaMapping', mappingId: m.id, actionDecision: 'APPROVE', notes: openNotes })}>{copy.approveButton}</button> : '—' },
            ]}
            rows={sec06.coaMappings}
            rowKey={(m) => m.id}
            emptyTitle="No role mappings"
            emptyDescription="Map required canonical posting roles above."
          />

          <div className="ph1-subpanel" style={{ marginTop: 16 }}>
            <h4>Opening Balance Cutover Snapshot</h4>
            {canMake && (
              <form className="ph1-form-grid" onSubmit={handleOpeningSnapshot}>
                <label>{copy.ph2CutoverKeyLabel}<input className="form-control" value={cutoverKey} onChange={(e) => setCutoverKey(e.target.value)} required /></label>
                <label>{copy.ph2CutoverDateLabel}<input type="date" className="form-control" value={cutoverDate} onChange={(e) => setCutoverDate(e.target.value)} required /></label>
                <label>{copy.ph2CutoverModeLabel}
                  <select className="form-control" value={cutoverMode} onChange={(e) => setCutoverMode(e.target.value as 'ZERO_BALANCE' | 'OPENING_BALANCES')}>
                    <option value="ZERO_BALANCE">Verified Zero-Balance Startup</option>
                    <option value="OPENING_BALANCES">Cutover Opening Balances</option>
                  </select>
                </label>
                <button type="submit" className="btn btn-primary" disabled={busy}>{copy.ph2SubmitOpeningBtn}</button>
              </form>
            )}
            <DataTable
              copy={copy}
              columns={[
                { key: 'key', label: 'Cutover Key', render: (s) => s.cutoverKey },
                { key: 'mode', label: 'Mode', render: (s) => s.mode },
                { key: 'tot', label: 'Dr / Cr', render: (s) => `₹${s.totalDebit} / ₹${s.totalCredit}` },
                { key: 'st', label: 'Status', render: (s) => <StatusBadge status={s.approvalStatus} /> },
                { key: 'act', label: 'Review', render: (s) => canCheck && s.approvalStatus === 'SUBMITTED' ? <button type="button" className="btn btn-primary btn-sm" onClick={() => postPhase2({ action: 'reviewOpeningSnapshot', snapshotId: s.id, actionDecision: 'APPROVE', notes: openNotes })}>{copy.ph2ApproveOpeningBtn}</button> : '—' },
              ]}
              rows={sec06.openingSnapshots}
              rowKey={(s) => s.id}
              emptyTitle="No opening snapshots"
              emptyDescription="Submit verified zero-balance or balanced cutover above."
            />
          </div>
        </section>
      )}

      {currentScreen === 'P2-S10' && (
        <section className="card workspace-panel" data-testid="screen-p2-s10">
          <div className="card-header"><h3>{copy.ph2ScreenS10}</h3></div>
          {canMake && (
            <form className="ph1-form-grid" onSubmit={(e) => { e.preventDefault(); const y = periodKey.slice(0, 4); const m = Number(periodKey.slice(5, 7)); const lastDay = new Date(Date.UTC(Number(y), m, 0)).toISOString().slice(0, 10); postPhase2({ action: 'createPeriod', periodKey, periodFrom: `${periodKey}-01`, periodTo: lastDay, fiscalYear: `FY${y}-${String((Number(y) + 1) % 100).padStart(2, '0')}` }); }}>
              <label>{copy.ph2PeriodKeyLabel}<input className="form-control" value={periodKey} onChange={(e) => setPeriodKey(e.target.value)} required /></label>
              <label>Reason<input className="form-control" value={periodReason} onChange={(e) => setPeriodReason(e.target.value)} /></label>
              <button type="submit" className="btn btn-primary" disabled={busy}>{copy.ph2CreatePeriodBtn}</button>
            </form>
          )}
          <DataTable
            copy={copy}
            columns={[
              { key: 'k', label: 'Period Key', render: (p) => p.periodKey },
              { key: 'w', label: 'Window', render: (p) => `${p.periodFrom} .. ${p.periodTo}` },
              { key: 'fy', label: 'FY', render: (p) => p.fiscalYear },
              { key: 'st', label: 'Status', render: (p) => <StatusBadge status={p.status.toUpperCase()} /> },
            ]}
            rows={sec06.periods}
            rowKey={(p) => p.id}
            emptyTitle="No periods"
            emptyDescription="Create open sandbox period above."
          />
        </section>
      )}

      {currentScreen === 'P2-S11' && (
        <section className="card workspace-panel" data-testid="screen-p2-s11">
          <div className="card-header">
            <h3>{copy.ph2ScreenS11}</h3>
            <Link href={`${NIDHI_CUSTOMER_ACCOUNTING_PATH}?${scopeQuery}&tab=statements`} className="btn btn-secondary btn-sm">{copy.ph2OpenCanonicalWorkspace}</Link>
          </div>
          {canMake && sec06.canonicalBanks.length > 0 && (
            <form className="ph1-form-grid" onSubmit={(e) => { e.preventDefault(); postPhase2({ action: 'stageStatement', bankAccountId: stmtBankId || sec06.canonicalBanks[0]!.id, from: businessDateIso, to: businessDateIso, openingBalance: stmtOpen, closingBalance: stmtClose, csv: stmtCsv }); }}>
              <label>House Bank Account
                <select className="form-control" value={stmtBankId || sec06.canonicalBanks[0]!.id} onChange={(e) => setStmtBankId(e.target.value)}>
                  {sec06.canonicalBanks.map((b) => <option key={b.id} value={b.id}>{b.bankName} ({b.accountNoMasked})</option>)}
                </select>
              </label>
              <label>Opening / Closing<div className="ph1-action-row"><input className="form-control" value={stmtOpen} onChange={(e) => setStmtOpen(e.target.value)} /><input className="form-control" value={stmtClose} onChange={(e) => setStmtClose(e.target.value)} /></div></label>
              <label className="ph1-span-2">Sandbox CSV (date,reference,debit,credit)<textarea className="form-control" rows={3} value={stmtCsv} onChange={(e) => setStmtCsv(e.target.value)} /></label>
              <button type="submit" className="btn btn-primary" disabled={busy}>Stage Sandbox Statement (No Posting)</button>
            </form>
          )}
          <DataTable
            copy={copy}
            columns={[
              { key: 'acct', label: 'Bank / Lines', render: (s) => `${s.bankName} (${s.lineCount} lines)` },
              { key: 'bal', label: 'Open / Close', render: (s) => `₹${s.openingBalance} -> ₹${s.closingBalance}` },
              { key: 'st', label: 'Status', render: (s) => <StatusBadge status={s.status.toUpperCase()} /> },
              { key: 'act', label: 'Confirm', render: (s) => canCheck && s.status === 'staged' && s.fileHash ? <button type="button" className="btn btn-primary btn-sm" onClick={() => postPhase2({ action: 'confirmStatement', statementId: s.id, fileHash: s.fileHash })}>Confirm Evidence</button> : '—' },
            ]}
            rows={sec06.statements.flatMap((acc) => acc.statements.map((st) => ({ ...st, bankName: acc.name })))}
            rowKey={(r) => r.id}
            emptyTitle="No staged statements"
            emptyDescription="Stage a balanced sandbox CSV above."
          />
        </section>
      )}

      {currentScreen === 'P2-S12' && (
        <section className="card workspace-panel" data-testid="screen-p2-s12">
          <div className="card-header">
            <h3>{copy.ph2ScreenS12}</h3>
            <Link href={`${NIDHI_CUSTOMER_TELLER_PATH}?${scopeQuery}`} className="btn btn-secondary btn-sm">{copy.ph2OpenCanonicalWorkspace}</Link>
          </div>
          {canTeller && (
            <form className="ph1-form-grid" onSubmit={(e) => { e.preventDefault(); postPhase2({ action: 'openTellerSession', businessDate: businessDateIso, openingBalance: tellerOpenCash }); }}>
              <label>Opening Drawer Cash (INR)<input className="form-control" value={tellerOpenCash} onChange={(e) => setTellerOpenCash(e.target.value)} required /></label>
              <button type="submit" className="btn btn-primary" disabled={busy}>Open Teller Session ({businessDateIso})</button>
            </form>
          )}
          <DataTable
            copy={copy}
            columns={[
              { key: 'dt', label: 'Business Date', render: (s) => s.businessDate ?? '-' },
              { key: 'bal', label: 'Opening / Expected', render: (s) => `₹${s.openingBalance} / ₹${s.derivedExpectedClosing}` },
              { key: 'st', label: 'Status', render: (s) => <StatusBadge status={s.status} /> },
            ]}
            rows={sec06.teller.sessions}
            rowKey={(s) => s.id}
            emptyTitle="No teller sessions"
            emptyDescription="Cash channel stays held until a teller session is opened."
          />
        </section>
      )}

      {currentScreen === 'P2-S13' && (
        <section className="card workspace-panel" data-testid="screen-p2-s13">
          <div className="card-header"><h3>{copy.ph2ScreenS13}</h3></div>
          <div className="ph1-mini-grid">
            <div className="ph1-subpanel"><strong>Posted Trial Balance:</strong> Debits ₹{sec06.trialBalance.totalDebit} · Credits ₹{sec06.trialBalance.totalCredit}</div>
            <div className="ph1-subpanel"><strong>Bank Channel:</strong> <StatusBadge status={data.readiness.section06BankChannelReady ? 'READY' : 'HELD'} /> · <strong>Cash Channel:</strong> <StatusBadge status={data.readiness.section06CashChannelReady ? 'READY' : 'OPTIONAL_HELD'} /></div>
          </div>
        </section>
      )}
    </div>
  );
}
