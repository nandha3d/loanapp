import { notFound, redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { getDictionary } from '@/lib/i18n';
import {
  getNidhiActivationReadiness,
  listNidhiCustomerBlueprints,
} from '@/lib/nidhi/activation';
import {
  getNidhiEdition,
  isNidhiStaffScope,
  NIDHI_ACTIVATION_PATH,
  NIDHI_LOGIN_PATH,
  NIDHI_PRODUCT_NAME,
} from '@/lib/nidhi/edition';
import { resolveNidhiAuthorityRole } from '@/lib/nidhi/authority';
import NidhiNav from '../NidhiNav';
import SignOutButton from '../SignOutButton';
import ActivationWork from './ActivationWork';

export default async function NidhiActivationPage() {
  const edition = getNidhiEdition();
  if (!edition || process.env.NODE_ENV === 'production') notFound();
  const session = await auth();
  const user = session?.user;
  if (!user?.id || !isNidhiStaffScope(edition, user)) redirect(NIDHI_LOGIN_PATH);
  if (user.role !== 'superadmin') notFound();

  const [reviewer, dict, readiness, blueprints] = await Promise.all([
    resolveNidhiAuthorityRole({
      tenantId: user.tenantId,
      branchId: user.branchId,
      userId: user.id,
    }),
    getDictionary(edition.tenantId),
    getNidhiActivationReadiness(),
    listNidhiCustomerBlueprints({
      tenantId: user.tenantId,
      appType: user.appType,
      role: user.role,
      userId: user.id,
    }),
  ]);

  return (
    <main className="nidhi-workspace app-layout--microlending">
      <header className="nidhi-hero">
        <div>
          <h1>{NIDHI_PRODUCT_NAME}</h1>
          <p>{dict.nidhi.activationOnboarding}</p>
        </div>
        <SignOutButton label={dict.nidhi.signOut} error={dict.nidhi.readError} />
      </header>
      <NidhiNav
        currentPath={NIDHI_ACTIVATION_PATH}
        reviewer={reviewer}
        role={user.role}
        copy={dict.nidhi}
        branchId={user.branchId}
      />

      <p className="nidhi-status" role="status">
        {dict.nidhi.prodDisabledBanner}
      </p>

      <ActivationWork
        copy={dict.nidhi}
        branches={readiness.branches}
        subscription={readiness.subscription}
        blueprints={blueprints}
      />

      <section className="card nidhi-policy-list" aria-labelledby="nidhi-readiness-title">
        <div className="card-header">
          <h2 id="nidhi-readiness-title">{dict.nidhi.readinessChecksTitle}</h2>
        </div>
        <p className="nidhi-empty">{dict.nidhi.activationDesc}</p>
        <div className="table-wrapper">
          <table className="nidhi-table">
            <thead>
              <tr>
                <th scope="col">{dict.nidhi.checkItemLabel}</th>
                <th scope="col">{dict.nidhi.statusLabel}</th>
                <th scope="col">{dict.nidhi.correctionReason}</th>
              </tr>
            </thead>
            <tbody>
              {readiness.checks.map((item) => (
                <tr key={item.code}>
                  <td data-label={dict.nidhi.checkItemLabel}>{item.label}</td>
                  <td data-label={dict.nidhi.statusLabel}>{item.status}</td>
                  <td data-label={dict.nidhi.correctionReason}>{item.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card nidhi-policy-list" aria-labelledby="nidhi-gates-title">
        <div className="card-header">
          <h2 id="nidhi-gates-title">{dict.nidhi.governanceGatesTitle}</h2>
        </div>
        <div className="table-wrapper">
          <table className="nidhi-table">
            <thead>
              <tr>
                <th scope="col">{dict.nidhi.checkItemLabel}</th>
                <th scope="col">{dict.nidhi.statusLabel}</th>
                <th scope="col">{dict.nidhi.correctionReason}</th>
              </tr>
            </thead>
            <tbody>
              {readiness.governanceGates.map((gate) => (
                <tr key={gate.code}>
                  <td data-label={dict.nidhi.checkItemLabel}>{gate.label}</td>
                  <td data-label={dict.nidhi.statusLabel}>{gate.status}</td>
                  <td data-label={dict.nidhi.correctionReason}>{gate.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
