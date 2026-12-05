import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { getDictionary } from '@/lib/i18n';
import {
  getNidhiEdition,
  isNidhiStaffScope,
  NIDHI_LOGIN_PATH,
  NIDHI_OPERATIONS_PATH,
  NIDHI_POLICY_PATH,
  NIDHI_PRODUCT_NAME,
  NIDHI_WORKSPACE_PATH,
} from '@/lib/nidhi/edition';
import { sandboxPolicyReviewerRole } from '@/lib/nidhi/policyStore';
import { getNidhiWebPolicyActor } from '@/lib/nidhi/webPolicyActor';
import { buildNidhiComplianceSnapshotFromServer, NIDHI_REPORT_CATALOGUE } from '@/lib/nidhi/reports';
import SignOutButton from '../SignOutButton';

export default async function NidhiOperationsPage() {
  const edition = getNidhiEdition();
  if (!edition) notFound();
  const session = await auth();
  const user = session?.user;
  if (!user?.id || !isNidhiStaffScope(edition, user) || !user.branchId) redirect(NIDHI_LOGIN_PATH);

  const dict = await getDictionary(edition.tenantId);
  const actor = await getNidhiWebPolicyActor();
  if (!actor || actor.role !== 'superadmin' || sandboxPolicyReviewerRole(actor.userId) !== 'checker') notFound();
  const asOfDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const snapshot = await buildNidhiComplianceSnapshotFromServer(
    { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId },
    asOfDate,
  );

  return (
    <main className="nidhi-workspace app-layout--microlending">
      <header className="nidhi-hero">
        <div>
          <h1>{NIDHI_PRODUCT_NAME}</h1>
          <p>{dict.nidhi.operationsWorkbench}</p>
        </div>
        <SignOutButton label={dict.nidhi.signOut} error={dict.nidhi.readError} />
      </header>
      <nav className="nidhi-nav" aria-label={dict.nidhi.workspace}>
        <Link className="btn btn-secondary" href={NIDHI_WORKSPACE_PATH}>
          {dict.customersList.title}
        </Link>
        <Link className="btn btn-secondary" href={`${NIDHI_WORKSPACE_PATH}?view=loans`}>
          {dict.loansList.title}
        </Link>
        <Link className="btn btn-secondary" href={NIDHI_OPERATIONS_PATH} aria-current="page">
          {dict.nidhi.operationsWorkbench}
        </Link>
        {sandboxPolicyReviewerRole(user.id) && (
          <Link className="btn btn-secondary" href={NIDHI_POLICY_PATH}>
            {dict.nidhi.policyReview}
          </Link>
        )}
      </nav>

      <section className="card" aria-labelledby="nidhi-compliance-title">
        <div className="card-header">
          <h2 id="nidhi-compliance-title">{dict.nidhi.complianceSnapshot}</h2>
        </div>
        <div className="table-wrapper">
          <table className="nidhi-table">
            <thead>
              <tr>
                <th scope="col">{dict.nidhi.complianceStatus}</th>
                <th scope="col">{dict.nidhi.rule14ReferenceDate}</th>
                <th scope="col">{dict.nidhi.depositCap}</th>
                <th scope="col">{dict.nidhi.requiredReserve}</th>
                <th scope="col">{dict.nidhi.reviewReasons}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td data-label={dict.nidhi.complianceStatus}>{snapshot.overallStatus}</td>
                <td data-label={dict.nidhi.rule14ReferenceDate}>{snapshot.expectedRule14ReferenceDate}</td>
                <td data-label={dict.nidhi.depositCap}>{snapshot.dataAvailable ? snapshot.metrics.depositCap : dict.nidhi.policyPending}</td>
                <td data-label={dict.nidhi.requiredReserve}>{snapshot.reserveEvidenceAvailable ? snapshot.metrics.requiredRule14Reserve : dict.nidhi.policyPending}</td>
                <td data-label={dict.nidhi.reviewReasons}>
                  {snapshot.reviewReasons.length ? snapshot.reviewReasons.join(', ') : 'NONE'}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="card" aria-labelledby="nidhi-reports-title">
        <div className="card-header">
          <h2 id="nidhi-reports-title">{dict.nidhi.reportCatalogue}</h2>
        </div>
        <div className="table-wrapper">
          <table className="nidhi-table">
            <thead>
              <tr>
                <th scope="col">{dict.nidhi.reportCode}</th>
                <th scope="col">{dict.nidhi.reportBasis}</th>
                <th scope="col">{dict.nidhi.reportScope}</th>
                <th scope="col">{dict.nidhi.reportSignoff}</th>
              </tr>
            </thead>
            <tbody>
              {NIDHI_REPORT_CATALOGUE.map((report) => (
                <tr key={report.code}>
                  <td data-label={dict.nidhi.reportCode}>{report.code}</td>
                  <td data-label={dict.nidhi.reportBasis}>{report.basis}</td>
                  <td data-label={dict.nidhi.reportScope}>{report.scope}</td>
                  <td data-label={dict.nidhi.reportSignoff}>
                    {report.requiresCaCsSignoff ? dict.nidhi.policyPending : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
