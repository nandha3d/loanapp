'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { en } from '@/i18n/en';
import type { ReadinessCheckRow } from '@/lib/nidhi/activation';
import { NIDHI_CUSTOMER_COMPANY_API_PATH } from '@/lib/nidhi/edition';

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

export default function CustomerCompanyClient({
  copy,
  activeBranchId,
  profile,
  branches,
  readiness,
}: {
  copy: typeof en.nidhi;
  activeBranchId: string;
  profile: CompanyProfile;
  branches: BranchRow[];
  readiness: ReadinessSummary;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();

  async function postCompany(payload: Record<string, unknown>, resetForm?: HTMLFormElement) {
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
      resetForm?.reset();
      router.refresh();
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.readError });
    } finally {
      setBusy(false);
    }
  }

  function submitForm(event: FormEvent<HTMLFormElement>, build: (fd: FormData) => Record<string, unknown>, reset = false) {
    event.preventDefault();
    const form = event.currentTarget;
    void postCompany(build(new FormData(form)), reset ? form : undefined);
  }

  return (
    <div className="workspace-stack">
      <div className="workspace-alert workspace-alert--warn" role="status">
        {copy.prodDisabledBanner}
      </div>
      {notice && (
        <p className={notice.error ? 'workspace-alert workspace-alert--error' : 'workspace-alert workspace-alert--ok'} role="status">
          {notice.message}
        </p>
      )}

      <div className="workspace-grid-2">
        <section className="card workspace-panel" aria-labelledby="customer-company-profile-title">
          <div className="card-header">
            <h2 id="customer-company-profile-title">{copy.customerCompanyProfileTitle}</h2>
          </div>
          <form
            className="workspace-form-grid"
            onSubmit={(e) =>
              submitForm(e, (fd) => ({
                command: 'updateCompanyProfile',
                legalName: String(fd.get('legalName') ?? '').trim(),
                registrationNumber: String(fd.get('registrationNumber') ?? '').trim(),
                address: String(fd.get('address') ?? '').trim(),
                supportEmail: String(fd.get('supportEmail') ?? '').trim(),
                supportPhone: String(fd.get('supportPhone') ?? '').trim(),
                timezone: String(fd.get('timezone') ?? 'Asia/Kolkata').trim(),
                fiscalYearStartMonth: Number(fd.get('fiscalYearStartMonth') ?? 4),
              }))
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
        </section>

        <section className="card workspace-panel" aria-labelledby="customer-branches-title">
          <div className="card-header">
            <h2 id="customer-branches-title">{copy.createBranchTitle}</h2>
          </div>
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
                true,
              )
            }
          >
            <label className="workspace-field">
              <span>{copy.branchNameLabel}</span>
              <input name="name" className="form-control" required minLength={2} maxLength={80} />
            </label>
            <label className="workspace-field">
              <span>{copy.branchCodeLabel}</span>
              <input name="code" className="form-control" required minLength={2} maxLength={16} />
            </label>
            <div className="workspace-form-actions">
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {copy.createBranchBtn}
              </button>
            </div>
          </form>

          <div className="table-container workspace-subtable">
            <table className="table">
              <thead>
                <tr>
                  <th>{copy.branchNameLabel}</th>
                  <th>{copy.branchCodeLabel}</th>
                  <th>{copy.statusLabel}</th>
                </tr>
              </thead>
              <tbody>
                {branches.map((branch) => (
                  <tr key={branch.id}>
                    <td>{branch.name}</td>
                    <td>{branch.code ?? '-'}</td>
                    <td>
                      <span className="badge badge-approved">{branch.status === 'active' ? copy.customerStatusActive : copy.customerStatusInactive}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section className="card workspace-panel" aria-labelledby="customer-readiness-title">
        <div className="card-header">
          <h2 id="customer-readiness-title">{copy.readinessChecksTitle}</h2>
          {readiness.subscription && (
            <span className="badge badge-pending">
              {readiness.subscription.plan} &middot; {readiness.subscription.status}
            </span>
          )}
        </div>
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>{copy.checkItemLabel}</th>
                <th>{copy.statusLabel}</th>
                <th>{copy.remarksLabel}</th>
              </tr>
            </thead>
            <tbody>
              {[...readiness.checks, ...readiness.governanceGates].map((row) => (
                <tr key={row.code}>
                  <td>{row.label}</td>
                  <td>
                    <span className={`badge ${row.status === 'PASS' ? 'badge-approved' : row.status === 'PENDING' ? 'badge-pending' : 'badge-rejected'}`}>
                      {row.status}
                    </span>
                  </td>
                  <td>{row.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
