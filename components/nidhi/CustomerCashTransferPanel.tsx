'use client';

import { useMemo, useState, type FormEvent } from 'react';
import {
  ActionButton,
  DataTable,
  InlineNotice,
  ModalDialog,
  PanelCard,
  StatusBadge,
  type DataColumn,
} from '@/components/nidhi/ui';
import type { en } from '@/i18n/en';
import type { VaultDrawerTransferRecord } from '@/lib/nidhi/tellerCustodyOps';

type TransferStatusFilter = 'ALL' | VaultDrawerTransferRecord['status'];

type StaffOption = { id: string; name?: string; username: string };

type Props = {
  copy: typeof en.nidhi;
  reviewerRole: 'maker' | 'checker' | null;
  currentUserId?: string;
  ready: boolean;
  busy?: boolean;
  businessDate: string;
  transfers: VaultDrawerTransferRecord[];
  staffUsers: StaffOption[];
  createOpen?: boolean;
  onCreateOpenChange?: (open: boolean) => void;
  runTellerCommand: (payload: Record<string, unknown>, successMsg: string) => Promise<boolean>;
};

export default function CustomerCashTransferPanel({
  copy,
  reviewerRole,
  currentUserId,
  ready,
  busy = false,
  businessDate,
  transfers,
  staffUsers,
  createOpen,
  onCreateOpenChange,
  runTellerCommand,
}: Props) {
  const [internalCreateOpen, setInternalCreateOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<TransferStatusFilter>('ALL');
  const [rejectTarget, setRejectTarget] = useState<VaultDrawerTransferRecord | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const isControlled = typeof createOpen === 'boolean' && typeof onCreateOpenChange === 'function';
  const showCreateModal = isControlled ? createOpen : internalCreateOpen;
  const setShowCreateModal = (next: boolean) => {
    setFormError(null);
    if (isControlled) onCreateOpenChange(next);
    else setInternalCreateOpen(next);
  };

  const defaultFromId = useMemo(() => {
    if (currentUserId && staffUsers.some((u) => u.id === currentUserId)) return currentUserId;
    return staffUsers[0]?.id ?? '';
  }, [currentUserId, staffUsers]);

  const defaultToId = useMemo(
    () => staffUsers.find((u) => u.id !== defaultFromId)?.id ?? staffUsers[1]?.id ?? '',
    [staffUsers, defaultFromId],
  );

  const staffMap = useMemo(
    () => new Map(staffUsers.map((u) => [u.id, u.name ? `${u.name} (${u.username})` : u.username])),
    [staffUsers],
  );

  const filterCounts = useMemo(() => ({
    ALL: transfers.length,
    PENDING_ACCEPTANCE: transfers.filter((t) => t.status === 'PENDING_ACCEPTANCE').length,
    ACCEPTED: transfers.filter((t) => t.status === 'ACCEPTED').length,
    REJECTED: transfers.filter((t) => t.status === 'REJECTED').length,
    RETURNED_ACKNOWLEDGED: transfers.filter((t) => t.status === 'RETURNED_ACKNOWLEDGED').length,
  }), [transfers]);

  const filteredTransfers = useMemo(
    () => (statusFilter === 'ALL' ? transfers : transfers.filter((t) => t.status === statusFilter)),
    [transfers, statusFilter],
  );

  function directionLabel(direction: VaultDrawerTransferRecord['direction']) {
    return direction === 'VAULT_TO_DRAWER' ? copy.tellerVaultToDrawer : copy.tellerDrawerToVault;
  }

  async function handlePropose(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    const fd = new FormData(e.currentTarget);
    const fromHolderId = String(fd.get('fromHolderId') ?? '').trim();
    const toHolderId = String(fd.get('toHolderId') ?? '').trim();
    if (!fromHolderId || !toHolderId || fromHolderId === toHolderId) {
      setFormError(copy.tellerSameHolderError);
      return;
    }
    const ok = await runTellerCommand(
      {
        command: 'proposeCashTransfer',
        transferRef: String(fd.get('transferRef') ?? '').trim(),
        direction: String(fd.get('direction') ?? 'VAULT_TO_DRAWER'),
        fromHolderId,
        toHolderId,
        amount: String(fd.get('amount') ?? '').trim(),
        businessDate: String(fd.get('businessDate') ?? businessDate),
        notes: String(fd.get('notes') ?? '').trim(),
      },
      copy.tellerTransferProposedMsg,
    );
    if (ok) setShowCreateModal(false);
  }

  async function handleRejectSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!rejectTarget) return;
    const trimmed = rejectReason.trim();
    if (trimmed.length < 3) return;
    const ok = await runTellerCommand(
      {
        command: 'actCashTransfer',
        transferRef: rejectTarget.transferRef,
        decision: 'REJECT',
        reason: trimmed,
      },
      copy.tellerTransferRejectedMsg,
    );
    if (ok) {
      setRejectTarget(null);
      setRejectReason('');
    }
  }

  const columns: DataColumn<VaultDrawerTransferRecord>[] = [
    {
      key: 'transferRef',
      label: copy.transferRefLabel,
      sortValue: (tr) => tr.transferRef,
      render: (tr) => (
        <div className="nidhi-teller-row-main">
          <strong>{tr.transferRef}</strong>
          <span className="nidhi-teller-row-sub">{tr.businessDate}</span>
        </div>
      ),
    },
    {
      key: 'direction',
      label: copy.tellerDirectionLabel,
      sortValue: (tr) => tr.direction,
      render: (tr) => (
        <div className="nidhi-teller-row-main">
          <span>{directionLabel(tr.direction)}</span>
          <span className="nidhi-teller-row-sub">
            {staffMap.get(tr.fromHolderId) ?? tr.fromHolderId} &rarr; {staffMap.get(tr.toHolderId) ?? tr.toHolderId}
          </span>
        </div>
      ),
    },
    {
      key: 'amount',
      label: copy.tellerAmountLabel,
      align: 'right',
      sortValue: (tr) => Number(tr.amount),
      render: (tr) => <strong>{tr.amount}</strong>,
    },
    {
      key: 'status',
      label: copy.statusLabel,
      sortValue: (tr) => tr.status,
      render: (tr) => (
        <div className="nidhi-teller-row-main">
          <StatusBadge status={tr.status} size="sm" />
          {tr.rejectionReason && (
            <span className="nidhi-teller-row-sub">{tr.rejectionReason}</span>
          )}
        </div>
      ),
    },
    {
      key: 'actions',
      label: copy.uiActions,
      render: (tr) => (
        <div className="nidhi-teller-table-actions">
          {reviewerRole === 'checker' && tr.status === 'PENDING_ACCEPTANCE' && (
            <>
              <ActionButton
                variant="primary-pill"
                size="sm"
                icon="check_circle"
                disabled={!ready || busy}
                onClick={() =>
                  void runTellerCommand(
                    { command: 'actCashTransfer', transferRef: tr.transferRef, decision: 'ACCEPT' },
                    copy.tellerTransferAcceptedMsg,
                  )
                }
              >
                {copy.acceptTransferAction}
              </ActionButton>
              <ActionButton
                variant="outline-pill"
                size="sm"
                tone="danger"
                icon="cancel"
                disabled={!ready || busy}
                onClick={() => {
                  setRejectTarget(tr);
                  setRejectReason('');
                }}
              >
                {copy.rejectTransferAction}
              </ActionButton>
            </>
          )}
          {reviewerRole === 'maker' && tr.status === 'REJECTED' && (
            <ActionButton
              variant="secondary"
              size="sm"
              icon="assignment_turned_in"
              disabled={!ready || busy}
              onClick={() =>
                void runTellerCommand(
                  { command: 'actCashTransfer', transferRef: tr.transferRef, decision: 'ACKNOWLEDGE_RETURN' },
                  copy.tellerTransferReturnedMsg,
                )
              }
            >
              {copy.acknowledgeReturnAction}
            </ActionButton>
          )}
        </div>
      ),
    },
  ];

  const filterItems: { id: TransferStatusFilter; label: string; count: number }[] = [
    { id: 'ALL', label: copy.tellerFilterAll, count: filterCounts.ALL },
    { id: 'PENDING_ACCEPTANCE', label: copy.tellerFilterPending, count: filterCounts.PENDING_ACCEPTANCE },
    { id: 'ACCEPTED', label: copy.tellerFilterAccepted, count: filterCounts.ACCEPTED },
    { id: 'REJECTED', label: copy.tellerFilterRejected, count: filterCounts.REJECTED },
    { id: 'RETURNED_ACKNOWLEDGED', label: copy.tellerFilterReturned, count: filterCounts.RETURNED_ACKNOWLEDGED },
  ];

  return (
    <>
      <PanelCard
        id="customer-cash-transfers-title"
        title={copy.cashTransferTitle}
        icon="swap_horiz"
        iconTone="primary"
        variant="elevated"
        size="md"
        headerAction={
          !isControlled && reviewerRole === 'maker' && staffUsers.length >= 2 ? (
            <ActionButton
              variant="primary-pill"
              size="sm"
              icon="add"
              disabled={!ready || busy}
              onClick={() => setShowCreateModal(true)}
            >
              {copy.tellerNewTransferBtn}
            </ActionButton>
          ) : undefined
        }
      >
        {reviewerRole === 'maker' && staffUsers.length < 2 && (
          <InlineNotice tone="info" message={copy.tellerNeedTwoStaffNote} />
        )}
        <DataTable
          copy={copy}
          rows={filteredTransfers}
          columns={columns}
          rowKey={(tr) => tr.transferRef}
          caption={copy.cashTransferTitle}
          emptyTitle={copy.uiNoRecords}
          toolbar={
            <div className="nidhi-p4-filter-pills" role="group" aria-label={copy.cashTransferTitle}>
              {filterItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`nidhi-p4-filter-pill${statusFilter === item.id ? ' is-active' : ''}`}
                  onClick={() => setStatusFilter(item.id)}
                >
                  <span>{item.label}</span>
                  <span>({item.count})</span>
                </button>
              ))}
            </div>
          }
        />
      </PanelCard>

      <ModalDialog
        open={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title={copy.tellerNewTransferBtn}
        subtitle={copy.cashTransferTitle}
        icon="swap_horiz"
        size="md"
        closeLabel={copy.uiClose}
        footer={
          <>
            <ActionButton variant="secondary" size="sm" onClick={() => setShowCreateModal(false)}>
              {copy.uiCancel}
            </ActionButton>
            <ActionButton
              type="submit"
              form="teller-propose-transfer-form"
              variant="primary-pill"
              size="sm"
              icon="send"
              disabled={!ready || busy}
            >
              {copy.tellerNewTransferBtn}
            </ActionButton>
          </>
        }
      >
        <form id="teller-propose-transfer-form" className="nidhi-compact-form-grid nidhi-compact-form-grid--2" onSubmit={handlePropose}>
          {formError && (
            <div className="nidhi-field-span-all">
              <InlineNotice tone="danger" message={formError} onDismiss={() => setFormError(null)} dismissLabel={copy.uiClose} />
            </div>
          )}
          <label className="workspace-field">
            <span>{copy.transferRefLabel}</span>
            <input
              name="transferRef"
              className="form-control"
              required
              minLength={2}
              maxLength={128}
              placeholder={copy.tellerTransferRefPlaceholder}
            />
          </label>
          <label className="workspace-field">
            <span>{copy.tellerDirectionLabel}</span>
            <select name="direction" className="form-control" defaultValue="VAULT_TO_DRAWER">
              <option value="VAULT_TO_DRAWER">{copy.tellerVaultToDrawer}</option>
              <option value="DRAWER_TO_VAULT">{copy.tellerDrawerToVault}</option>
            </select>
          </label>
          <label className="workspace-field">
            <span>{copy.tellerFromHolderLabel}</span>
            <select name="fromHolderId" className="form-control" required defaultValue={defaultFromId}>
              {staffUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name ? `${u.name} (${u.username})` : u.username}
                </option>
              ))}
            </select>
          </label>
          <label className="workspace-field">
            <span>{copy.tellerToHolderLabel}</span>
            <select name="toHolderId" className="form-control" required defaultValue={defaultToId}>
              {staffUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name ? `${u.name} (${u.username})` : u.username}
                </option>
              ))}
            </select>
          </label>
          <label className="workspace-field">
            <span>{copy.tellerAmountLabel}</span>
            <input name="amount" className="form-control" inputMode="decimal" required placeholder="0.00" />
          </label>
          <label className="workspace-field">
            <span>{copy.opsValueDate}</span>
            <input name="businessDate" type="date" className="form-control" required defaultValue={businessDate} />
          </label>
          <label className="workspace-field nidhi-field-span-all">
            <span>{copy.tellerNotesLabel}</span>
            <input
              name="notes"
              className="form-control"
              required
              minLength={3}
              maxLength={255}
              placeholder={copy.tellerTransferNotesPlaceholder}
            />
          </label>
        </form>
      </ModalDialog>

      <ModalDialog
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title={copy.rejectTransferAction}
        subtitle={rejectTarget ? `${rejectTarget.transferRef} · ${rejectTarget.amount}` : undefined}
        icon="cancel"
        size="sm"
        closeLabel={copy.uiClose}
        footer={
          <>
            <ActionButton variant="secondary" size="sm" onClick={() => setRejectTarget(null)}>
              {copy.uiCancel}
            </ActionButton>
            <ActionButton
              type="submit"
              form="teller-reject-transfer-form"
              variant="primary-pill"
              size="sm"
              tone="danger"
              disabled={!ready || busy || rejectReason.trim().length < 3}
            >
              {copy.rejectTransferAction}
            </ActionButton>
          </>
        }
      >
        <form id="teller-reject-transfer-form" className="workspace-stack" onSubmit={handleRejectSubmit}>
          <label className="workspace-field">
            <span>{copy.tellerRejectReasonLabel}</span>
            <input
              name="rejectReason"
              className="form-control"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              required
              minLength={3}
              maxLength={255}
              placeholder={copy.tellerRejectReasonPlaceholder}
            />
          </label>
        </form>
      </ModalDialog>
    </>
  );
}
