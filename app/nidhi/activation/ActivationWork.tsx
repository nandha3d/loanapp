'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { en } from '@/i18n/en';
import type { NidhiCustomerBlueprint } from '@/lib/nidhi/activation';
import { NIDHI_ACTIVATION_COMMAND_PATH } from '@/lib/nidhi/edition';

export default function ActivationWork({
  copy,
  branches,
  subscription,
  blueprints,
}: {
  copy: typeof en.nidhi;
  branches: Array<{ id: string; name: string; code: string }>;
  subscription: { plan: string; status: string; premiumAccountingEnabled: boolean } | null;
  blueprints: NidhiCustomerBlueprint[];
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();

  async function submit(event: FormEvent<HTMLFormElement>, build: (fd: FormData) => object) {
    event.preventDefault();
    const form = event.currentTarget;
    setPending(true);
    setNotice(undefined);
    try {
      const res = await fetch(NIDHI_ACTIVATION_COMMAND_PATH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(build(new FormData(form))),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) throw new Error(payload?.error || copy.readError);
      const data = payload?.data;
      const msg = data?.provisionCommand
        ? `${data.tenantSlug}: ${data.provisionCommand}`
        : data?.inviteCode
          ? `${copy.inviteIssuedNotice}: ${data.username} | ${data.inviteCode} (${data.invitePath})`
          : data?.plan
            ? `${data.plan} (${data.status})`
            : data?.code
              ? `${data.name} (${data.code})`
              : data?.periodKey
                ? `${data.periodKey} (${data.coaCount})`
                : copy.dividendSaved;
      setNotice({ error: false, message: msg });
      form.reset();
      router.refresh();
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.readError });
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <section className="card nidhi-policy-list" aria-labelledby="nidhi-activation-work-title">
        <div className="card-header">
          <h2 id="nidhi-activation-work-title">{copy.commercialProvisioningTitle}</h2>
        </div>
        {notice && (
          <p className={notice.error ? 'nidhi-error' : 'nidhi-status'} role="status">
            {notice.message}
          </p>
        )}
        <div className="nidhi-work-grid">
          <form
            className="nidhi-form-card"
            onSubmit={(e) =>
              submit(e, (fd) => ({
                command: 'createSandboxBranch',
                name: String(fd.get('name') ?? '').trim(),
                code: String(fd.get('code') ?? '').trim(),
              }))
            }
          >
            <h3>{copy.createBranchTitle}</h3>
            <label className="nidhi-field">
              <span>{copy.branchNameLabel}</span>
              <input name="name" className="form-control" required />
            </label>
            <label className="nidhi-field">
              <span>{copy.branchCodeLabel}</span>
              <input name="code" className="form-control" required />
            </label>
            <button type="submit" className="btn btn-primary" disabled={pending}>
              {copy.createBranchBtn}
            </button>
          </form>

          <form
            className="nidhi-form-card"
            onSubmit={(e) =>
              submit(e, (fd) => ({
                command: 'updateCommercialSubscription',
                plan: String(fd.get('plan') ?? 'pro').trim(),
                status: String(fd.get('status') ?? 'active'),
                premiumAccountingEnabled: fd.get('premiumAccountingEnabled') === 'on',
                maxBranches: Number(fd.get('maxBranches') ?? 5),
                maxAgents: Number(fd.get('maxAgents') ?? 25),
                maxActiveLoans: Number(fd.get('maxActiveLoans') ?? 5000),
                billingCycle: String(fd.get('billingCycle') ?? 'yearly'),
              }))
            }
          >
            <h3>{copy.commercialSubscriptionBtn}</h3>
            <label className="nidhi-field">
              <span>{copy.planNameLabel}</span>
              <input name="plan" className="form-control" defaultValue={subscription?.plan ?? 'pro'} required />
            </label>
            <label className="nidhi-field">
              <span>{copy.statusLabel}</span>
              <select name="status" className="form-control" defaultValue={subscription?.status ?? 'active'}>
                <option value="active">active</option>
                <option value="trial">trial</option>
                <option value="suspended">suspended</option>
              </select>
            </label>
            <label className="nidhi-field">
              <span>{copy.billingCycleLabel}</span>
              <select name="billingCycle" className="form-control" defaultValue="yearly">
                <option value="monthly">monthly</option>
                <option value="yearly">yearly</option>
              </select>
            </label>
            <label className="nidhi-field">
              <span>{copy.maxBranchesLabel}</span>
              <input name="maxBranches" type="number" min={1} className="form-control" defaultValue={5} required />
            </label>
            <label className="nidhi-field">
              <span>{copy.maxAgentsLabel}</span>
              <input name="maxAgents" type="number" min={1} className="form-control" defaultValue={25} required />
            </label>
            <label className="nidhi-field">
              <span>{copy.maxLoansLabel}</span>
              <input name="maxActiveLoans" type="number" min={1} className="form-control" defaultValue={5000} required />
            </label>
            <label className="nidhi-field">
              <span>{copy.premiumAccountingLabel}</span>
              <input name="premiumAccountingEnabled" type="checkbox" defaultChecked={subscription?.premiumAccountingEnabled ?? true} />
            </label>
            <button type="submit" className="btn btn-primary" disabled={pending}>
              {copy.commercialSubscriptionBtn}
            </button>
          </form>

          <form
            className="nidhi-form-card"
            onSubmit={(e) =>
              submit(e, (fd) => {
                const email = String(fd.get('firstAdminEmail') ?? '').trim();
                return {
                  command: 'registerCustomerBlueprint',
                  legalName: String(fd.get('legalName') ?? '').trim(),
                  tenantSlug: String(fd.get('tenantSlug') ?? '').trim(),
                  origin: String(fd.get('origin') ?? '').trim(),
                  plan: String(fd.get('plan') ?? 'enterprise').trim(),
                  branchName: String(fd.get('branchName') ?? 'Head Office').trim(),
                  branchCode: String(fd.get('branchCode') ?? 'HO').trim(),
                  firstAdminName: String(fd.get('firstAdminName') ?? '').trim(),
                  firstAdminUsername: String(fd.get('firstAdminUsername') ?? '').trim(),
                  ...(email ? { firstAdminEmail: email } : {}),
                };
              })
            }
          >
            <h3>{copy.registerBlueprintBtn}</h3>
            <label className="nidhi-field">
              <span>{copy.legalEntityNameLabel}</span>
              <input name="legalName" className="form-control" required />
            </label>
            <label className="nidhi-field">
              <span>{copy.tenantSlugLabel}</span>
              <input name="tenantSlug" className="form-control" required />
            </label>
            <label className="nidhi-field">
              <span>{copy.deploymentOriginLabel}</span>
              <input name="origin" type="url" className="form-control" defaultValue="http://127.0.0.1:3000" required />
            </label>
            <label className="nidhi-field">
              <span>{copy.planNameLabel}</span>
              <input name="plan" className="form-control" defaultValue="enterprise" required />
            </label>
            <label className="nidhi-field">
              <span>{copy.branchNameLabel}</span>
              <input name="branchName" className="form-control" defaultValue="Head Office" required />
            </label>
            <label className="nidhi-field">
              <span>{copy.branchCodeLabel}</span>
              <input name="branchCode" className="form-control" defaultValue="HO" required />
            </label>
            <label className="nidhi-field">
              <span>{copy.fullNameLabel}</span>
              <input name="firstAdminName" className="form-control" required />
            </label>
            <label className="nidhi-field">
              <span>{copy.username}</span>
              <input name="firstAdminUsername" className="form-control" required />
            </label>
            <label className="nidhi-field">
              <span>{copy.emailLabel}</span>
              <input name="firstAdminEmail" type="email" className="form-control" />
            </label>
            <button type="submit" className="btn btn-primary" disabled={pending}>
              {copy.registerBlueprintBtn}
            </button>
          </form>

          <form
            className="nidhi-form-card"
            onSubmit={(e) =>
              submit(e, (fd) => {
                const email = String(fd.get('email') ?? '').trim();
                return {
                  command: 'onboardFirstAdmin',
                  name: String(fd.get('name') ?? '').trim(),
                  username: String(fd.get('username') ?? '').trim(),
                  phone: String(fd.get('phone') ?? '').trim(),
                  ...(email ? { email } : {}),
                  branchId: String(fd.get('branchId') ?? ''),
                  grantCheckerAuthority: fd.get('grantCheckerAuthority') === 'on',
                };
              })
            }
          >
            <h3>{copy.onboardFirstAdminBtn}</h3>
            <label className="nidhi-field">
              <span>{copy.fullNameLabel}</span>
              <input name="name" className="form-control" required />
            </label>
            <label className="nidhi-field">
              <span>{copy.username}</span>
              <input name="username" className="form-control" required />
            </label>
            <label className="nidhi-field">
              <span>{copy.phoneLabel}</span>
              <input name="phone" className="form-control" required />
            </label>
            <label className="nidhi-field">
              <span>{copy.emailLabel}</span>
              <input name="email" type="email" className="form-control" />
            </label>
            <label className="nidhi-field">
              <span>{copy.branch}</span>
              <select name="branchId" className="form-control" required>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
            </label>
            <label className="nidhi-field">
              <span>{copy.grantCheckerAuthorityLabel}</span>
              <input name="grantCheckerAuthority" type="checkbox" defaultChecked />
            </label>
            <button type="submit" className="btn btn-secondary" disabled={pending}>
              {copy.onboardFirstAdminBtn}
            </button>
          </form>

          <form
            className="nidhi-form-card"
            onSubmit={(e) => submit(e, () => ({ command: 'ensureOpenPeriodAndCoa' }))}
          >
            <h3>{copy.ensureAccountingBtn}</h3>
            <button type="submit" className="btn btn-secondary" disabled={pending}>
              {copy.ensureAccountingBtn}
            </button>
          </form>
        </div>
      </section>

      {blueprints.length > 0 && (
        <section className="card nidhi-policy-list" aria-labelledby="nidhi-blueprints-title">
          <div className="card-header">
            <h2 id="nidhi-blueprints-title">{copy.customerBlueprintsTitle}</h2>
          </div>
          <div className="table-wrapper">
            <table className="nidhi-table">
              <thead>
                <tr>
                  <th scope="col">{copy.legalEntityNameLabel}</th>
                  <th scope="col">{copy.tenantSlugLabel}</th>
                  <th scope="col">{copy.planNameLabel}</th>
                  <th scope="col">{copy.username}</th>
                  <th scope="col">{copy.provisionCommandLabel}</th>
                </tr>
              </thead>
              <tbody>
                {blueprints.map((bp) => (
                  <tr key={bp.id}>
                    <td data-label={copy.legalEntityNameLabel}>{bp.legalName}</td>
                    <td data-label={copy.tenantSlugLabel}>{bp.tenantSlug} ({bp.dbName})</td>
                    <td data-label={copy.planNameLabel}>{bp.plan}</td>
                    <td data-label={copy.username}>{bp.firstAdminUsername}</td>
                    <td data-label={copy.provisionCommandLabel}>
                      <code>{bp.provisionCommand}</code>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
