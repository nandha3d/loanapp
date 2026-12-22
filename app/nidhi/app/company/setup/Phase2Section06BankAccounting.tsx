'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { ActionButton, DataTable, InlineNotice, ModalDialog, StatusBadge } from '@/components/nidhi/ui';
import { NIDHI_CUSTOMER_ACCOUNTING_PATH, NIDHI_CUSTOMER_TELLER_PATH } from '@/lib/nidhi/edition';
import type { Phase2Copy, Phase2OverviewData, Phase2PostFn } from './phase2Types';

function withScope(base: string, scopeQuery: string, extra?: Record<string, string>): string {
  const params = new URLSearchParams(scopeQuery ? scopeQuery.replace(/^\?/, '') : '');
  if (extra) {
    for (const [k, v] of Object.entries(extra)) params.set(k, v);
  }
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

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

  // Dialog open states
  const [bankDialogOpen, setBankDialogOpen] = useState(false);
  const [coaDialogOpen, setCoaDialogOpen] = useState(false);
  const [openSnapDialogOpen, setOpenSnapDialogOpen] = useState(false);
  const [periodDialogOpen, setPeriodDialogOpen] = useState(false);
  const [stmtDialogOpen, setStmtDialogOpen] = useState(false);
  const [tellerDialogOpen, setTellerDialogOpen] = useState(false);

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
  const [openNotes] = useState('Verified balanced opening snapshot');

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
    await postPhase2(
      {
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
      },
      () => setBankDialogOpen(false),
    );
  }

  async function handleOpeningSnapshot(e: FormEvent) {
    e.preventDefault();
    await postPhase2(
      {
        action: 'saveOpeningSnapshot',
        cutoverKey,
        cutoverDate,
        mode: cutoverMode,
        lines: [],
        subledger: { memberShareCapital: '0.00', fdLiability: '0.00', rdLiability: '0.00', loanReceivable: '0.00', cashAndBank: '0.00' },
        submit: true,
      },
      () => setOpenSnapDialogOpen(false),
    );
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
            <div className="ph1-action-row">
              {canMake && (
                <ActionButton type="button" variant="primary-pill" size="sm" icon="add" disabled={busy} onClick={() => setBankDialogOpen(true)}>
                  {copy.ph2ProposeBankBtn}
                </ActionButton>
              )}
              <Link href={withScope(NIDHI_CUSTOMER_ACCOUNTING_PATH, scopeQuery, { tab: 'bank' })} className="btn btn-secondary btn-sm">{copy.ph2OpenCanonicalWorkspace}</Link>
            </div>
          </div>
          <DataTable
            copy={copy}
            columns={[
              { key: 'name', label: copy.ph2BankNameLabel, render: (b) => `${b.bankName} (${b.branchName})` },
              { key: 'mask', label: 'Masked Account', render: (b) => <code>{b.maskedAccountNumber}</code> },
              { key: 'ifsc', label: copy.ph2BankIfscLabel, render: (b) => b.ifscCode },
              { key: 'st', label: 'Status', render: (b) => <StatusBadge status={b.status} /> },
              {
                key: 'act',
                label: copy.customerActionsCol,
                render: (b) => (
                  <div className="ph1-action-row">
                    {canMake && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={busy}
                        onClick={() => {
                          setBankName(b.bankName);
                          setBankBranch(b.branchName);
                          setIfsc(b.ifscCode);
                          setHolder(b.accountHolderName);
                          setBankDialogOpen(true);
                        }}
                      >
                        {copy.uiReviseAction}
                      </button>
                    )}
                    {canCheck && b.status === 'PENDING_APPROVAL' && (
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => postPhase2({ action: 'approveHouseBank', accountId: b.id })}>{copy.approveButton}</button>
                    )}
                    {!canMake && !(canCheck && b.status === 'PENDING_APPROVAL') && '—'}
                  </div>
                ),
              },
            ]}
            rows={sec06.proposedBanks}
            rowKey={(r) => r.id}
            emptyTitle="No proposed banks"
            emptyDescription="Propose a verified House Bank account using the button above."
          />
        </section>
      )}

      {currentScreen === 'P2-S09' && (
        <section className="card workspace-panel" data-testid="screen-p2-s09">
          <div className="card-header">
            <h3>{copy.ph2ScreenS09}</h3>
            {canMake && (
              <div className="ph1-action-row">
                <ActionButton type="button" variant="primary-pill" size="sm" icon="add" disabled={busy} onClick={() => setCoaDialogOpen(true)}>
                  {copy.ph2MapCoaRoleBtn}
                </ActionButton>
                <ActionButton type="button" variant="outline-pill" size="sm" icon="add" disabled={busy} onClick={() => setOpenSnapDialogOpen(true)}>
                  {copy.ph2SubmitOpeningBtn}
                </ActionButton>
              </div>
            )}
          </div>
          <div className="ph1-subpanel">
            <strong>Validated COA Role Coverage:</strong> {sec06.coaCheck.validMappedCount} / {sec06.coaCheck.totalRequired} {sec06.coaCheck.complete ? '(Complete)' : `(Missing: ${sec06.coaCheck.missingRoles.join(', ')})`}
          </div>
          <DataTable
            copy={copy}
            columns={[
              { key: 'role', label: 'Role', render: (m) => m.roleKey },
              { key: 'acct', label: 'Mapped Account', render: (m) => `${m.accountCode} · ${m.accountName} (${m.accountClassType})` },
              { key: 'st', label: 'Status', render: (m) => <StatusBadge status={m.approvalStatus} /> },
              {
                key: 'act',
                label: copy.customerActionsCol,
                render: (m) => (
                  <div className="ph1-action-row">
                    {canMake && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={busy}
                        onClick={() => {
                          setMapRoleKey(m.roleKey);
                          setMapAcctId(m.accountId);
                          setCoaDialogOpen(true);
                        }}
                      >
                        {copy.uiEditAction}
                      </button>
                    )}
                    {canCheck && m.approvalStatus === 'SUBMITTED' && (
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => postPhase2({ action: 'reviewCoaMapping', mappingId: m.id, actionDecision: 'APPROVE', notes: openNotes })}>{copy.approveButton}</button>
                    )}
                    {!canMake && !(canCheck && m.approvalStatus === 'SUBMITTED') && '—'}
                  </div>
                ),
              },
            ]}
            rows={sec06.coaMappings}
            rowKey={(m) => m.id}
            emptyTitle="No role mappings"
            emptyDescription="Map required canonical posting roles using the button above."
          />

          <div className="ph1-subpanel nidhi-section-gap-top">
            <h4>Opening Balance Cutover Snapshot</h4>
            <DataTable
              copy={copy}
              columns={[
                { key: 'key', label: 'Cutover Key', render: (s) => s.cutoverKey },
                { key: 'mode', label: 'Mode', render: (s) => s.mode },
                { key: 'tot', label: 'Dr / Cr', render: (s) => `₹${s.totalDebit} / ₹${s.totalCredit}` },
                { key: 'st', label: 'Status', render: (s) => <StatusBadge status={s.approvalStatus} /> },
                {
                  key: 'act',
                  label: copy.customerActionsCol,
                  render: (s) => (
                    <div className="ph1-action-row">
                      {canMake && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={busy}
                          onClick={() => {
                            setCutoverKey(s.cutoverKey);
                            setCutoverDate(s.cutoverDate ?? businessDateIso);
                            setCutoverMode(s.mode as 'ZERO_BALANCE' | 'OPENING_BALANCES');
                            setOpenSnapDialogOpen(true);
                          }}
                        >
                          {copy.uiReviseAction}
                        </button>
                      )}
                      {canCheck && s.approvalStatus === 'SUBMITTED' && (
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => postPhase2({ action: 'reviewOpeningSnapshot', snapshotId: s.id, actionDecision: 'APPROVE', notes: openNotes })}>{copy.ph2ApproveOpeningBtn}</button>
                      )}
                      {!canMake && !(canCheck && s.approvalStatus === 'SUBMITTED') && '—'}
                    </div>
                  ),
                },
              ]}
              rows={sec06.openingSnapshots}
              rowKey={(s) => s.id}
              emptyTitle="No opening snapshots"
              emptyDescription="Submit verified zero-balance or balanced cutover using the button above."
            />
          </div>
        </section>
      )}

      {currentScreen === 'P2-S10' && (
        <section className="card workspace-panel" data-testid="screen-p2-s10">
          <div className="card-header">
            <h3>{copy.ph2ScreenS10}</h3>
            {canMake && (
              <ActionButton type="button" variant="primary-pill" size="sm" icon="add" disabled={busy} onClick={() => setPeriodDialogOpen(true)}>
                {copy.ph2CreatePeriodBtn}
              </ActionButton>
            )}
          </div>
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
            emptyDescription="Create open sandbox period using the button above."
          />
        </section>
      )}

      {currentScreen === 'P2-S11' && (
        <section className="card workspace-panel" data-testid="screen-p2-s11">
          <div className="card-header">
            <h3>{copy.ph2ScreenS11}</h3>
            <div className="ph1-action-row">
              {canMake && sec06.canonicalBanks.length > 0 && (
                <ActionButton type="button" variant="primary-pill" size="sm" icon="add" disabled={busy} onClick={() => setStmtDialogOpen(true)}>
                  Stage Statement
                </ActionButton>
              )}
              <Link href={withScope(NIDHI_CUSTOMER_ACCOUNTING_PATH, scopeQuery, { tab: 'statements' })} className="btn btn-secondary btn-sm">{copy.ph2OpenCanonicalWorkspace}</Link>
            </div>
          </div>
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
            emptyDescription="Stage a balanced sandbox CSV using the button above."
          />
        </section>
      )}

      {currentScreen === 'P2-S12' && (
        <section className="card workspace-panel" data-testid="screen-p2-s12">
          <div className="card-header">
            <h3>{copy.ph2ScreenS12}</h3>
            <div className="ph1-action-row">
              {canTeller && (
                <ActionButton type="button" variant="primary-pill" size="sm" icon="add" disabled={busy} onClick={() => setTellerDialogOpen(true)}>
                  Open Teller Session
                </ActionButton>
              )}
              <Link href={withScope(NIDHI_CUSTOMER_TELLER_PATH, scopeQuery)} className="btn btn-secondary btn-sm">{copy.ph2OpenCanonicalWorkspace}</Link>
            </div>
          </div>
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

      {/* House Bank Modal */}
      <ModalDialog
        open={bankDialogOpen}
        onClose={() => setBankDialogOpen(false)}
        variant="standard"
        size="md"
        icon="account_balance"
        title={copy.ph2ProposeBankBtn}
        closeLabel={copy.uiCancelBtn}
        footer={(
          <div className="nidhi-setup-wizard-nav">
            <ActionButton type="button" variant="ghost" size="sm" onClick={() => setBankDialogOpen(false)}>{copy.uiCancelBtn}</ActionButton>
            <ActionButton type="submit" form="p2-bank-form" variant="primary-pill" size="sm" icon="send" disabled={busy}>{copy.ph2ProposeBankBtn}</ActionButton>
          </div>
        )}
      >
        <form id="p2-bank-form" className="nidhi-compact-form-grid nidhi-compact-form-grid--2" onSubmit={handleProposeBank}>
          <label className="workspace-field"><span>{copy.ph2BankNameLabel}</span><input className="form-control" value={bankName} onChange={(e) => setBankName(e.target.value)} required /></label>
          <label className="workspace-field"><span>{copy.ph2BankBranchLabel}</span><input className="form-control" value={bankBranch} onChange={(e) => setBankBranch(e.target.value)} required /></label>
          <label className="workspace-field"><span>{copy.ph2BankIfscLabel}</span><input className="form-control" value={ifsc} onChange={(e) => setIfsc(e.target.value)} required /></label>
          <label className="workspace-field"><span>{copy.ph2BankAccountNoLabel}</span><input className="form-control" value={acctNo} onChange={(e) => setAcctNo(e.target.value)} required /></label>
          <label className="workspace-field"><span>{copy.ph2BankHolderLabel}</span><input className="form-control" value={holder} onChange={(e) => setHolder(e.target.value)} required /></label>
          <label className="workspace-field"><span>{copy.ph2BankLedgerAcctLabel}</span>
            <select className="form-control" value={bankLedgerId} onChange={(e) => setBankLedgerId(e.target.value)}>
              {sec06.coaAccounts.map((a) => <option key={a.id} value={a.id}>{a.code} · {a.name} ({a.classType})</option>)}
            </select>
          </label>
        </form>
      </ModalDialog>

      {/* COA Role Mapping Modal */}
      <ModalDialog
        open={coaDialogOpen}
        onClose={() => setCoaDialogOpen(false)}
        variant="standard"
        size="md"
        icon="account_tree"
        title={copy.ph2MapCoaRoleBtn}
        closeLabel={copy.uiCancelBtn}
        footer={(
          <div className="nidhi-setup-wizard-nav">
            <ActionButton type="button" variant="ghost" size="sm" onClick={() => setCoaDialogOpen(false)}>{copy.uiCancelBtn}</ActionButton>
            <ActionButton type="submit" form="p2-coa-form" variant="primary-pill" size="sm" icon="save" disabled={busy}>{copy.ph2MapCoaRoleBtn}</ActionButton>
          </div>
        )}
      >
        <form
          id="p2-coa-form"
          className="nidhi-compact-form-grid nidhi-compact-form-grid--2"
          onSubmit={(e) => {
            e.preventDefault();
            void postPhase2(
              { action: 'proposeCoaMapping', roleKey: mapRoleKey, accountId: mapAcctId, effectiveFrom: businessDateIso, reason: mapReason },
              () => setCoaDialogOpen(false),
            );
          }}
        >
          <label className="workspace-field"><span>{copy.ph2CoaRoleLabel}</span>
            <select className="form-control" value={mapRoleKey} onChange={(e) => setMapRoleKey(e.target.value)}>
              {sec06.coaRoleCatalogue.map((r) => <option key={r.roleKey} value={r.roleKey}>{r.roleKey} ({r.expectedClassType})</option>)}
            </select>
          </label>
          <label className="workspace-field"><span>{copy.ph2CoaAccountSelectLabel}</span>
            <select className="form-control" value={mapAcctId} onChange={(e) => setMapAcctId(e.target.value)}>
              {sec06.coaAccounts.map((a) => <option key={a.id} value={a.id}>{a.code} · {a.name} ({a.classType})</option>)}
            </select>
          </label>
          <label className="workspace-field nidhi-field-span-all"><span>Reason</span><input className="form-control" value={mapReason} onChange={(e) => setMapReason(e.target.value)} required /></label>
        </form>
      </ModalDialog>

      {/* Opening Snapshot Modal */}
      <ModalDialog
        open={openSnapDialogOpen}
        onClose={() => setOpenSnapDialogOpen(false)}
        variant="standard"
        size="md"
        icon="playlist_add_check"
        title={copy.ph2SubmitOpeningBtn}
        closeLabel={copy.uiCancelBtn}
        footer={(
          <div className="nidhi-setup-wizard-nav">
            <ActionButton type="button" variant="ghost" size="sm" onClick={() => setOpenSnapDialogOpen(false)}>{copy.uiCancelBtn}</ActionButton>
            <ActionButton type="submit" form="p2-open-snap-form" variant="primary-pill" size="sm" icon="send" disabled={busy}>{copy.ph2SubmitOpeningBtn}</ActionButton>
          </div>
        )}
      >
        <form id="p2-open-snap-form" className="nidhi-compact-form-grid nidhi-compact-form-grid--2" onSubmit={handleOpeningSnapshot}>
          <label className="workspace-field"><span>{copy.ph2CutoverKeyLabel}</span><input className="form-control" value={cutoverKey} onChange={(e) => setCutoverKey(e.target.value)} required /></label>
          <label className="workspace-field"><span>{copy.ph2CutoverDateLabel}</span><input type="date" className="form-control" value={cutoverDate} onChange={(e) => setCutoverDate(e.target.value)} required /></label>
          <label className="workspace-field nidhi-field-span-all"><span>{copy.ph2CutoverModeLabel}</span>
            <select className="form-control" value={cutoverMode} onChange={(e) => setCutoverMode(e.target.value as 'ZERO_BALANCE' | 'OPENING_BALANCES')}>
              <option value="ZERO_BALANCE">Verified Zero-Balance Startup</option>
              <option value="OPENING_BALANCES">Cutover Opening Balances</option>
            </select>
          </label>
        </form>
      </ModalDialog>

      {/* Create Period Modal */}
      <ModalDialog
        open={periodDialogOpen}
        onClose={() => setPeriodDialogOpen(false)}
        variant="standard"
        size="md"
        icon="calendar_month"
        title={copy.ph2CreatePeriodBtn}
        closeLabel={copy.uiCancelBtn}
        footer={(
          <div className="nidhi-setup-wizard-nav">
            <ActionButton type="button" variant="ghost" size="sm" onClick={() => setPeriodDialogOpen(false)}>{copy.uiCancelBtn}</ActionButton>
            <ActionButton type="submit" form="p2-period-form" variant="primary-pill" size="sm" icon="add" disabled={busy}>{copy.ph2CreatePeriodBtn}</ActionButton>
          </div>
        )}
      >
        <form
          id="p2-period-form"
          className="nidhi-compact-form-grid nidhi-compact-form-grid--2"
          onSubmit={(e) => {
            e.preventDefault();
            const y = periodKey.slice(0, 4);
            const m = Number(periodKey.slice(5, 7));
            const lastDay = new Date(Date.UTC(Number(y), m, 0)).toISOString().slice(0, 10);
            void postPhase2(
              { action: 'createPeriod', periodKey, periodFrom: `${periodKey}-01`, periodTo: lastDay, fiscalYear: `FY${y}-${String((Number(y) + 1) % 100).padStart(2, '0')}` },
              () => setPeriodDialogOpen(false),
            );
          }}
        >
          <label className="workspace-field"><span>{copy.ph2PeriodKeyLabel}</span><input className="form-control" value={periodKey} onChange={(e) => setPeriodKey(e.target.value)} required /></label>
          <label className="workspace-field"><span>Reason</span><input className="form-control" value={periodReason} onChange={(e) => setPeriodReason(e.target.value)} /></label>
        </form>
      </ModalDialog>

      {/* Stage Statement Modal */}
      <ModalDialog
        open={stmtDialogOpen}
        onClose={() => setStmtDialogOpen(false)}
        variant="standard"
        size="md"
        icon="upload_file"
        title="Stage Sandbox Statement (No Posting)"
        closeLabel={copy.uiCancelBtn}
        footer={(
          <div className="nidhi-setup-wizard-nav">
            <ActionButton type="button" variant="ghost" size="sm" onClick={() => setStmtDialogOpen(false)}>{copy.uiCancelBtn}</ActionButton>
            <ActionButton type="submit" form="p2-stmt-form" variant="primary-pill" size="sm" icon="upload" disabled={busy}>Stage Statement</ActionButton>
          </div>
        )}
      >
        <form
          id="p2-stmt-form"
          className="nidhi-compact-form-grid nidhi-compact-form-grid--2"
          onSubmit={(e) => {
            e.preventDefault();
            void postPhase2(
              {
                action: 'stageStatement',
                bankAccountId: stmtBankId || sec06.canonicalBanks[0]!.id,
                from: businessDateIso,
                to: businessDateIso,
                openingBalance: stmtOpen,
                closingBalance: stmtClose,
                csv: stmtCsv,
              },
              () => setStmtDialogOpen(false),
            );
          }}
        >
          <label className="workspace-field nidhi-field-span-all"><span>House Bank Account</span>
            <select className="form-control" value={stmtBankId || sec06.canonicalBanks[0]?.id || ''} onChange={(e) => setStmtBankId(e.target.value)}>
              {sec06.canonicalBanks.map((b) => <option key={b.id} value={b.id}>{b.bankName} ({b.accountNoMasked})</option>)}
            </select>
          </label>
          <label className="workspace-field"><span>Opening Balance</span><input className="form-control" value={stmtOpen} onChange={(e) => setStmtOpen(e.target.value)} /></label>
          <label className="workspace-field"><span>Closing Balance</span><input className="form-control" value={stmtClose} onChange={(e) => setStmtClose(e.target.value)} /></label>
          <label className="workspace-field nidhi-field-span-all"><span>Sandbox CSV (date,reference,debit,credit)</span><textarea className="form-control" rows={3} value={stmtCsv} onChange={(e) => setStmtCsv(e.target.value)} /></label>
        </form>
      </ModalDialog>

      {/* Open Teller Session Modal */}
      <ModalDialog
        open={tellerDialogOpen}
        onClose={() => setTellerDialogOpen(false)}
        variant="standard"
        size="sm"
        icon="point_of_sale"
        title={`Open Teller Session (${businessDateIso})`}
        closeLabel={copy.uiCancelBtn}
        footer={(
          <div className="nidhi-setup-wizard-nav">
            <ActionButton type="button" variant="ghost" size="sm" onClick={() => setTellerDialogOpen(false)}>{copy.uiCancelBtn}</ActionButton>
            <ActionButton type="submit" form="p2-teller-form" variant="primary-pill" size="sm" icon="play_arrow" disabled={busy}>Open Teller Session</ActionButton>
          </div>
        )}
      >
        <form
          id="p2-teller-form"
          className="nidhi-compact-form-grid"
          onSubmit={(e) => {
            e.preventDefault();
            void postPhase2(
              { action: 'openTellerSession', businessDate: businessDateIso, openingBalance: tellerOpenCash },
              () => setTellerDialogOpen(false),
            );
          }}
        >
          <label className="workspace-field"><span>Opening Drawer Cash (INR)</span><input className="form-control" value={tellerOpenCash} onChange={(e) => setTellerOpenCash(e.target.value)} required /></label>
        </form>
      </ModalDialog>
    </div>
  );
}
