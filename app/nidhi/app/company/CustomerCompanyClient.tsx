'use client';

import Link from 'next/link';
import { useMemo, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  DataTable,
  Drawer,
  InlineNotice,
  MetricStrip,
  PageHeader,
  SectionTabs,
  StatusBadge,
  type DataColumn,
  type MetricItem,
} from '@/components/nidhi/ui';
import type { en } from '@/i18n/en';
import type { ReadinessCheckRow } from '@/lib/nidhi/activation';
import type { getNidhiCompanyAdminWorkspace } from '@/lib/nidhi/customerAdmin';
import { NIDHI_CUSTOMER_COMPANY_API_PATH, NIDHI_CUSTOMER_COMPANY_SETUP_PATH } from '@/lib/nidhi/edition';
import CustomerOrgGovernanceTab from './CustomerOrgGovernanceTab';

type CompanyProfile = {
  legalName: string;
  registrationNumber: string;
  address: string;
  supportEmail: string;
  supportPhone: string;
  timezone: string;
  fiscalYearStartMonth: number;
};

type BranchRow = { id: string; name: string; code: string | null; status: string };

type ReadinessSummary = {
  productionExecutionDisabled: true;
  subscription: { plan: string; status: string; premiumAccountingEnabled: boolean } | null;
  checks: ReadinessCheckRow[];
  governanceGates: ReadinessCheckRow[];
};

type CompanyTab = 'branches' | 'profile' | 'governance' | 'readiness';

export default function CustomerCompanyClient({
  copy,
  activeBranchId,
  scopeQuery,
  profile,
  branches,
  readiness,
  orgGovernance,
}: {
  copy: typeof en.nidhi;
  activeBranchId: string;
  scopeQuery?: string;
  profile: CompanyProfile;
  branches: BranchRow[];
  readiness: ReadinessSummary;
  orgGovernance?: Awaited<ReturnType<typeof getNidhiCompanyAdminWorkspace>>['orgGovernance'];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();
  const [activeTab, setActiveTab] = useState<CompanyTab>('branches');
  const [branchDrawerOpen, setBranchDrawerOpen] = useState(false);
  const [profileDrawerOpen, setProfileDrawerOpen] = useState(false);

  const allChecks = useMemo(
    () => [...readiness.checks, ...readiness.governanceGates],
    [readiness.checks, readiness.governanceGates],
  );
  const passedChecks = allChecks.filter((c) => c.status === 'PASS').length;
  const activeBranches = branches.filter((b) => b.status === 'active').length;

  async function postCompany(payload: Record<string, unknown>, onSuccess?: () => void) {
    setBusy(true);
    setNotice(undefined);
    try {
      const res = await fetch(NIDHI_CUSTOMER_COMPANY_API_PATH, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-branch-id': activeBranchId,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || copy.readError);
      setNotice({ error: false, message: copy.dividendSaved });
      onSuccess?.();
      router.refresh();
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.readError });
    } finally {
      setBusy(false);
    }
  }

  function submitForm(event: FormEvent<HTMLFormElement>, build: (fd: FormData) => Record<string, unknown>, onSuccess?: () => void) {
    event.preventDefault();
    const form = event.currentTarget;
    void postCompany(build(new FormData(form)), () => {
      form.reset();
      onSuccess?.();
    });
  }

  const metrics: MetricItem[] = [
    {
      id: 'branches',
      label: copy.branch,
      value: `${activeBranches} / ${branches.length}`,
      icon: 'domain',
    },
    {
      id: 'readiness',
      label: copy.readinessChecksTitle,
      value: `${passedChecks} / ${allChecks.length}`,
      icon: 'verified',
    },
    {
      id: 'plan',
      label: copy.statusLabel,
      value: readiness.subscription ? `${readiness.subscription.plan} · ${readiness.subscription.status}` : copy.uiUnavailableLabel,
      unavailable: !readiness.subscription,
      icon: 'workspace_premium',
    },
  ];

  const branchColumns: DataColumn<BranchRow>[] = [
    { key: 'name', label: copy.branchNameLabel, sortValue: (r) => r.name, render: (r) => <span className="workspace-cell-primary">{r.name}</span> },
    { key: 'code', label: copy.branchCodeLabel, sortValue: (r) => r.code ?? '', render: (r) => <code>{r.code ?? '-'}</code> },
    {
      key: 'status',
      label: copy.statusLabel,
      render: (r) => (
        <StatusBadge
          status={r.status === 'active' ? 'ACTIVE' : 'LOCKED'}
          label={r.status === 'active' ? copy.customerStatusActive : copy.customerStatusInactive}
        />
      ),
    },
  ];

  const readinessColumns: DataColumn<ReadinessCheckRow>[] = [
    { key: 'label', label: copy.checkItemLabel, sortValue: (r) => r.label, render: (r) => <span className="workspace-cell-primary">{r.label}</span> },
    {
      key: 'status',
      label: copy.statusLabel,
      sortValue: (r) => r.status,
      render: (r) => (
        <StatusBadge
          status={r.status === 'PASS' ? 'APPROVED' : r.status === 'PENDING' ? 'PENDING' : 'REJECTED'}
          label={r.status}
        />
      ),
    },
    { key: 'detail', label: copy.remarksLabel, render: (r) => <span className="workspace-cell-secondary">{r.detail}</span> },
  ];

  return (
    <div className="workspace-stack">
      <PageHeader
        as="h2"
        title={copy.customerNavCompany}
        subtitle={profile.legalName}
        actions={<>
          <Link
            href={`${NIDHI_CUSTOMER_COMPANY_SETUP_PATH}${scopeQuery ? `${scopeQuery.startsWith('?') ? scopeQuery : `?${scopeQuery}`}` : `?branch=${encodeURIComponent(activeBranchId)}`}`}
            className="btn btn-secondary"
            data-testid="company-setup-cta"
          >
            {copy.ph1NavCompanySetup}
          </Link>
          <Link
            href={`${NIDHI_CUSTOMER_COMPANY_SETUP_PATH}${scopeQuery ? `${scopeQuery.startsWith('?') ? scopeQuery : `?${scopeQuery}`}&phase=2` : `?branch=${encodeURIComponent(activeBranchId)}&phase=2`}`}
            className="btn btn-secondary"
            data-testid="company-phase2-setup-cta"
          >
            {copy.ph2PhaseSwitch2}
          </Link>
          <Link
            href={`${NIDHI_CUSTOMER_COMPANY_SETUP_PATH}${scopeQuery ? `${scopeQuery.startsWith('?') ? scopeQuery : `?${scopeQuery}`}&phase=3` : `?branch=${encodeURIComponent(activeBranchId)}&phase=3`}`}
            className="btn btn-primary"
            data-testid="company-phase3-setup-cta"
          >
            {copy.ph3PhaseSwitch3}
          </Link>
          <button type="button" className="btn btn-secondary" onClick={() => setProfileDrawerOpen(true)}>
            {copy.customerCompanyProfileTitle}
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setBranchDrawerOpen(true)}>
            {copy.createBranchBtn}
          </button>
        </>}
      />

      <InlineNotice tone="warning" message={copy.prodDisabledBanner} />
      {notice && <InlineNotice tone={notice.error ? 'danger' : 'success'} message={notice.message} />}

      <MetricStrip items={metrics} ariaLabel={copy.customerNavCompany} />

      <SectionTabs
        ariaLabel={copy.customerNavCompany}
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'branches', label: copy.branch, count: branches.length, icon: 'domain' },
          { id: 'profile', label: copy.customerCompanyProfileTitle, icon: 'business' },
          ...(orgGovernance ? [{ id: 'governance' as const, label: copy.customerOrgGovernanceTab, icon: 'policy' }] : []),
          { id: 'readiness', label: copy.readinessChecksTitle, count: allChecks.length, icon: 'fact_check' },
        ]}
      />

      {activeTab === 'branches' && (
        <section aria-labelledby="customer-branches-title">
          <h2 id="customer-branches-title" className="sr-only">{copy.createBranchTitle}</h2>
          <DataTable
            copy={copy}
            rows={branches}
            columns={branchColumns}
            rowKey={(r) => r.id}
            caption={copy.createBranchTitle}
          />
        </section>
      )}

      {activeTab === 'profile' && (
        <section className="card workspace-panel" aria-labelledby="customer-company-profile-title">
          <div className="card-header">
            <h2 id="customer-company-profile-title">{copy.customerCompanyProfileTitle}</h2>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setProfileDrawerOpen(true)}>
              {copy.customerSaveCompanyBtn}
            </button>
          </div>
          <dl className="nidhi-kv-grid">
            <div className="nidhi-kv-item"><dt>{copy.legalEntityNameLabel}</dt><dd>{profile.legalName}</dd></div>
            <div className="nidhi-kv-item"><dt>{copy.customerRegNumberLabel}</dt><dd>{profile.registrationNumber || '-'}</dd></div>
            <div className="nidhi-kv-item"><dt>{copy.customerTimezoneLabel}</dt><dd>{profile.timezone}</dd></div>
            <div className="nidhi-kv-item"><dt>{copy.customerFiscalStartMonth}</dt><dd>{profile.fiscalYearStartMonth === 1 ? '1 (Jan - Dec)' : '4 (Apr - Mar)'}</dd></div>
            <div className="nidhi-kv-item"><dt>{copy.emailLabel}</dt><dd>{profile.supportEmail || '-'}</dd></div>
            <div className="nidhi-kv-item"><dt>{copy.phoneLabel}</dt><dd>{profile.supportPhone || '-'}</dd></div>
            <div className="nidhi-kv-item" style={{ gridColumn: '1 / -1' }}><dt>{copy.customerAddressLabel}</dt><dd>{profile.address || '-'}</dd></div>
          </dl>
        </section>
      )}

      {activeTab === 'governance' && orgGovernance && (
        <CustomerOrgGovernanceTab
          copy={copy}
          busy={busy}
          activeBranchId={activeBranchId}
          orgGovernance={orgGovernance}
          postCompany={postCompany}
        />
      )}

      {activeTab === 'readiness' && (
        <section aria-labelledby="customer-readiness-title" className="workspace-stack">
          <h2 id="customer-readiness-title" className="sr-only">{copy.readinessChecksTitle}</h2>
          <div className="workspace-row-actions">
            <a
              className="btn btn-secondary btn-sm"
              href={`/nidhi/app/deposits?branch=${encodeURIComponent(activeBranchId)}&tab=schemes&sub=readiness`}
            >
              {copy.customerNavDeposits}
            </a>
            <a
              className="btn btn-secondary btn-sm"
              href={`/nidhi/app/lending?branch=${encodeURIComponent(activeBranchId)}`}
            >
              {copy.customerNavLending}
            </a>
          </div>
          <DataTable
            copy={copy}
            rows={allChecks}
            columns={readinessColumns}
            rowKey={(r) => r.code}
            caption={copy.readinessChecksTitle}
          />
        </section>
      )}

      <Drawer
        open={branchDrawerOpen}
        onClose={() => setBranchDrawerOpen(false)}
        title={copy.createBranchTitle}
        closeLabel={copy.uiClose}
      >
        <form
          className="workspace-form-grid"
          onSubmit={(e) =>
            submitForm(
              e,
              (fd) => ({
                command: 'createBranch',
                name: String(fd.get('name') ?? '').trim(),
                code: String(fd.get('code') ?? '').trim().toUpperCase(),
              }),
              () => setBranchDrawerOpen(false),
            )
          }
        >
          <label className="workspace-field workspace-field--full">
            <span>{copy.branchNameLabel}</span>
            <input name="name" className="form-control" required minLength={2} maxLength={80} />
          </label>
          <label className="workspace-field workspace-field--full">
            <span>{copy.branchCodeLabel}</span>
            <input name="code" className="form-control" required minLength={2} maxLength={16} />
          </label>
          <div className="workspace-form-actions">
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {copy.createBranchBtn}
            </button>
          </div>
        </form>
      </Drawer>

      <Drawer
        open={profileDrawerOpen}
        onClose={() => setProfileDrawerOpen(false)}
        title={copy.customerCompanyProfileTitle}
        closeLabel={copy.uiClose}
      >
        <form
          className="workspace-form-grid"
          onSubmit={(e) =>
            submitForm(
              e,
              (fd) => ({
                command: 'updateCompanyProfile',
                legalName: String(fd.get('legalName') ?? '').trim(),
                registrationNumber: String(fd.get('registrationNumber') ?? '').trim(),
                address: String(fd.get('address') ?? '').trim(),
                supportEmail: String(fd.get('supportEmail') ?? '').trim(),
                supportPhone: String(fd.get('supportPhone') ?? '').trim(),
                timezone: String(fd.get('timezone') ?? 'Asia/Kolkata').trim(),
                fiscalYearStartMonth: Number(fd.get('fiscalYearStartMonth') ?? 4),
              }),
              () => setProfileDrawerOpen(false),
            )
          }
        >
          <label className="workspace-field workspace-field--full">
            <span>{copy.legalEntityNameLabel}</span>
            <input name="legalName" className="form-control" defaultValue={profile.legalName} required minLength={2} maxLength={120} />
          </label>
          <label className="workspace-field">
            <span>{copy.customerRegNumberLabel}</span>
            <input name="registrationNumber" className="form-control" defaultValue={profile.registrationNumber} maxLength={80} />
          </label>
          <label className="workspace-field">
            <span>{copy.customerTimezoneLabel}</span>
            <input name="timezone" className="form-control" defaultValue={profile.timezone} required maxLength={60} />
          </label>
          <label className="workspace-field">
            <span>{copy.emailLabel}</span>
            <input name="supportEmail" type="email" className="form-control" defaultValue={profile.supportEmail} />
          </label>
          <label className="workspace-field">
            <span>{copy.phoneLabel}</span>
            <input name="supportPhone" className="form-control" defaultValue={profile.supportPhone} maxLength={24} />
          </label>
          <label className="workspace-field">
            <span>{copy.customerFiscalStartMonth}</span>
            <select name="fiscalYearStartMonth" className="form-control" defaultValue={String(profile.fiscalYearStartMonth)}>
              <option value="4">4 (Apr - Mar)</option>
              <option value="1">1 (Jan - Dec)</option>
            </select>
          </label>
          <label className="workspace-field workspace-field--full">
            <span>{copy.customerAddressLabel}</span>
            <input name="address" className="form-control" defaultValue={profile.address} maxLength={240} />
          </label>
          <div className="workspace-form-actions">
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {copy.customerSaveCompanyBtn}
            </button>
          </div>
        </form>
      </Drawer>
    </div>
  );
}
