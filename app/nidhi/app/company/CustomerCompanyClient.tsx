'use client';

import Link from 'next/link';
import { useMemo, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  DashboardIllustration,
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
import type { getDepositReadiness } from '@/lib/nidhi/deposits/policyRevisions';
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

type CompanyTab = 'setup' | 'branches' | 'profile' | 'governance' | 'readiness';

export default function CustomerCompanyClient({
  copy,
  activeBranchId,
  scopeQuery,
  language = 'en',
  themeKey = 'default',
  profile,
  branches,
  readiness,
  orgGovernance,
  depositReadiness,
}: {
  copy: typeof en.nidhi;
  activeBranchId: string;
  scopeQuery?: string;
  language?: string;
  themeKey?: string;
  profile: CompanyProfile;
  branches: BranchRow[];
  readiness: ReadinessSummary;
  orgGovernance?: Awaited<ReturnType<typeof getNidhiCompanyAdminWorkspace>>['orgGovernance'];
  depositReadiness?: Awaited<ReturnType<typeof getDepositReadiness>>;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const validTabs: CompanyTab[] = ['setup', 'branches', 'profile', 'governance', 'readiness'];
  const initialTab: CompanyTab = validTabs.includes(requestedTab as CompanyTab) ? (requestedTab as CompanyTab) : 'setup';
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();
  const [activeTab, setActiveTab] = useState<CompanyTab>(initialTab);
  const [branchDrawerOpen, setBranchDrawerOpen] = useState(false);
  const [profileDrawerOpen, setProfileDrawerOpen] = useState(false);

  const setupHref = (route: string) => {
    const [base, q] = route.split('?');
    const params = new URLSearchParams(q ?? '');
    if (!params.has('branch')) params.set('branch', activeBranchId);
    if (!params.has('lang')) params.set('lang', language);
    if (!params.has('theme')) params.set('theme', themeKey);
    if (!params.has('returnTo')) {
      params.set('returnTo', `/nidhi/app/company?tab=setup&branch=${encodeURIComponent(activeBranchId)}&lang=${encodeURIComponent(language)}&theme=${encodeURIComponent(themeKey)}`);
    }
    return `${base}?${params.toString()}`;
  };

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
        as="h1"
        variant="banner"
        size="sm"
        title={copy.customerNavCompany}
        subtitle={profile.legalName}
        leading={<DashboardIllustration variant="company-pillar" size="sm" />}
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
            className="btn btn-secondary"
            data-testid="company-phase3-setup-cta"
          >
            {copy.ph3PhaseSwitch3}
          </Link>
          <Link
            href={`${NIDHI_CUSTOMER_COMPANY_SETUP_PATH}${scopeQuery ? `${scopeQuery.startsWith('?') ? scopeQuery : `?${scopeQuery}`}&phase=4` : `?branch=${encodeURIComponent(activeBranchId)}&phase=4`}`}
            className="btn btn-primary"
            data-testid="company-phase4-setup-cta"
          >
            {copy.ph4PhaseSwitch4}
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

      <MetricStrip variant="wave-compact" size="sm" items={metrics} ariaLabel={copy.customerNavCompany} />

      <SectionTabs
        ariaLabel={copy.customerNavCompany}
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'setup', label: copy.companySetupTabLabel, count: (depositReadiness?.rows.length ?? 0) + 3, icon: 'checklist' },
          { id: 'branches', label: copy.branch, count: branches.length, icon: 'domain' },
          { id: 'profile', label: copy.customerCompanyProfileTitle, icon: 'business' },
          ...(orgGovernance ? [{ id: 'governance' as const, label: copy.customerOrgGovernanceTab, icon: 'policy' }] : []),
          { id: 'readiness', label: copy.readinessChecksTitle, count: allChecks.length, icon: 'fact_check' },
        ]}
      />

      {activeTab === 'setup' && (
        <section aria-labelledby="customer-company-setup-title" className="workspace-stack">
          <h2 id="customer-company-setup-title">{copy.companySetupGuideTitle}</h2>
          {depositReadiness && (
            <div className="workspace-grid-2">
              <div className="card workspace-panel">
                <div className="card-header">
                  <strong>{copy.dep.assessSandboxTitle}</strong>
                  <StatusBadge status={depositReadiness.assessments.sandboxConfiguration.ready ? 'APPROVED' : 'PENDING'} label={depositReadiness.assessments.sandboxConfiguration.ready ? copy.dep.readyBadge : copy.dep.actionNeededBadge} />
                </div>
                <p className="workspace-cell-secondary">
                  {depositReadiness.assessments.sandboxConfiguration.isSyntheticData ? copy.dep.syntheticFixtureActiveNote : copy.dep.productionCandidateNote}
                </p>
              </div>
              <div className="card workspace-panel">
                <div className="card-header">
                  <strong>{copy.dep.assessStatutoryTitle}</strong>
                  <StatusBadge status={depositReadiness.assessments.statutoryCompliance.ready ? 'APPROVED' : 'BLOCKED'} label={depositReadiness.assessments.statutoryCompliance.ready ? copy.dep.readyBadge : copy.dep.actionNeededBadge} />
                </div>
                <p className="workspace-cell-secondary">
                  {depositReadiness.assessments.statutoryCompliance.blockingReasons.join(', ') || copy.dep.allChecksPassedNote}
                </p>
              </div>
              <div className="card workspace-panel">
                <div className="card-header">
                  <strong>{copy.dep.assessProductLabel}</strong>
                  <StatusBadge status={depositReadiness.fdReady && depositReadiness.rdReady ? 'APPROVED' : 'PENDING'} label={`FD ${depositReadiness.fdReady ? 'OK' : 'NO'} · RD ${depositReadiness.rdReady ? 'OK' : 'NO'}`} />
                </div>
                <p className="workspace-cell-secondary">
                  NOF: {depositReadiness.auditedNof ? `₹${depositReadiness.auditedNof}` : '—'} · 20x Cap: {depositReadiness.statutoryMaxDepositCap ? `₹${depositReadiness.statutoryMaxDepositCap}` : '—'}
                </p>
              </div>
              <div className="card workspace-panel">
                <div className="card-header">
                  <strong>{copy.dep.assessProductionTitle}</strong>
                  <StatusBadge status="BLOCKED" label="NO-GO" />
                </div>
                <p className="workspace-cell-secondary">
                  {depositReadiness.assessments.productionRelease.blockingReasons.slice(0, 3).join(', ')}
                </p>
              </div>
            </div>
          )}
          <div className="card workspace-panel">
            <div className="nidhi-table-scroll">
              <table className="nidhi-table">
                <thead>
                  <tr>
                    <th>{copy.dep.requirementCol}</th>
                    <th>{copy.statusLabel}</th>
                    <th>{copy.dep.responsibleCol}</th>
                    <th>{copy.dep.nextActionCol}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>
                      <div className="workspace-cell-primary">{copy.customerCompanyProfileTitle}</div>
                      <div className="workspace-cell-secondary">{profile.legalName} ({profile.registrationNumber || '-'})</div>
                    </td>
                    <td><StatusBadge status={profile.registrationNumber ? 'APPROVED' : 'PENDING'} label={profile.registrationNumber ? 'ACTIVE' : 'MISSING'} /></td>
                    <td>ADMIN</td>
                    <td><button type="button" className="btn btn-secondary btn-sm" onClick={() => setProfileDrawerOpen(true)}>{copy.customerSaveCompanyBtn}</button></td>
                  </tr>
                  <tr>
                    <td>
                      <div className="workspace-cell-primary">{copy.branch} &amp; Authority</div>
                      <div className="workspace-cell-secondary">{activeBranches}/{branches.length} branches</div>
                    </td>
                    <td><StatusBadge status={allChecks.find((c) => c.code === 'MAKER_CHECKER_AUTHORITY')?.status === 'PASS' ? 'APPROVED' : 'PENDING'} label={allChecks.find((c) => c.code === 'MAKER_CHECKER_AUTHORITY')?.status ?? 'PENDING'} /></td>
                    <td>ADMIN</td>
                    <td><Link className="btn btn-secondary btn-sm" href={setupHref('/nidhi/app/staff')}>{copy.customerNavStaff}</Link></td>
                  </tr>
                  <tr>
                    <td>
                      <div className="workspace-cell-primary">{copy.customerNavLending}</div>
                      <div className="workspace-cell-secondary">{allChecks.find((c) => c.code === 'APPROVED_LENDING_TERMS')?.detail ?? '-'}</div>
                    </td>
                    <td><StatusBadge status={allChecks.find((c) => c.code === 'APPROVED_LENDING_TERMS')?.status === 'PASS' ? 'APPROVED' : 'PENDING'} label={allChecks.find((c) => c.code === 'APPROVED_LENDING_TERMS')?.status ?? 'PENDING'} /></td>
                    <td>MAKER / CHECKER</td>
                    <td><Link className="btn btn-secondary btn-sm" href={setupHref('/nidhi/app/lending')}>{copy.customerNavLending}</Link></td>
                  </tr>
                  {depositReadiness?.rows.map((chk) => (
                    <tr key={chk.code}>
                      <td>
                        <div className="workspace-cell-primary">{(copy.dep as Record<string, string>)[chk.titleKey] ?? chk.code}</div>
                        <div className="workspace-cell-secondary">{chk.observedValue} — {chk.requiredValue}</div>
                        {chk.missingInfo && chk.missingInfo.length > 0 && (
                          <div className="workspace-cell-secondary" style={{ color: 'var(--danger)' }}>{chk.missingInfo.join(' · ')}</div>
                        )}
                      </td>
                      <td><StatusBadge status={chk.status === 'ACTIVE' ? 'APPROVED' : chk.status === 'PENDING_REVIEW' ? 'PENDING' : 'BLOCKED'} label={chk.status} /></td>
                      <td>{chk.responsibleRole}</td>
                      <td><Link className="btn btn-secondary btn-sm" href={setupHref(chk.actionRoute)}>{(copy.dep as Record<string, string>)[chk.actionLabelKey] ?? copy.dep.openActionLabel}</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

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
