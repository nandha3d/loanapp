import { notFound, redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { getDictionary } from '@/lib/i18n';
import { nidhiReference } from '@/lib/nidhi/approvalIntent';
import { readNidhiSecuredApplicationEvidence } from '@/lib/nidhi/lending';
import {
  getNidhiEdition,
  isNidhiStaffScope,
  NIDHI_LOGIN_PATH,
  NIDHI_OPERATIONS_PATH,
  NIDHI_PRODUCT_NAME,
} from '@/lib/nidhi/edition';
import { resolveNidhiAuthorityRole } from '@/lib/nidhi/authority';
import { getNidhiWebPolicyActor } from '@/lib/nidhi/webPolicyActor';
import { getNidhiOperationalQueueCounts } from '@/lib/nidhi/approvals';
import { buildAuthoritativeEntityComplianceSnapshot, NIDHI_REPORT_CATALOGUE } from '@/lib/nidhi/reports';
import SignOutButton from '../SignOutButton';
import NidhiNav from '../NidhiNav';

type Search = { memberNumber?: string | string[]; fdAccount?: string | string[] };

export default async function NidhiOperationsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const edition = getNidhiEdition();
  if (!edition) notFound();
  const session = await auth();
  const user = session?.user;
  if (!user?.id || !isNidhiStaffScope(edition, user) || !user.branchId) redirect(NIDHI_LOGIN_PATH);

  const dict = await getDictionary(edition.tenantId);
  const actor = await getNidhiWebPolicyActor();
  const reviewer = actor
    ? await resolveNidhiAuthorityRole({
        tenantId: actor.tenantId,
        branchId: actor.branchId,
        userId: actor.userId,
      })
    : null;
  if (!actor || !reviewer) notFound();
  const isComplianceChecker = actor.role === 'superadmin' && reviewer === 'checker';
  const { memberNumber, fdAccount } = await searchParams;
  const memberValue = typeof memberNumber === 'string' ? memberNumber.trim() : '';
  const depositValue = typeof fdAccount === 'string' ? fdAccount.trim() : '';
  let evidence: Awaited<ReturnType<typeof readNidhiSecuredApplicationEvidence>> | null = null;
  let evidenceMessage = '';
  if (memberNumber !== undefined || fdAccount !== undefined) {
    const member = nidhiReference.safeParse(memberValue);
    const deposit = nidhiReference.optional().safeParse(depositValue || undefined);
    if (!member.success) evidenceMessage = dict.nidhi.securedMemberMissing;
    else if (!deposit.success) evidenceMessage = dict.nidhi.securedDepositMissing;
    else {
      try {
        evidence = await readNidhiSecuredApplicationEvidence(actor, {
          member: { memberNumber: member.data },
          deposit: deposit.data ? { accountNumber: deposit.data } : undefined,
        });
      } catch (error) {
        const code = error instanceof Error ? error.message : '';
        evidenceMessage = code === 'NIDHI_APPROVED_MEMBER_REQUIRED' ? dict.nidhi.securedMemberMissing
          : code === 'NIDHI_FD_EVIDENCE_REQUIRED' ? dict.nidhi.securedDepositMissing : dict.nidhi.readError;
      }
    }
  }
  const asOfDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const [snapshot, queueCounts] = await Promise.all([
    isComplianceChecker ? buildAuthoritativeEntityComplianceSnapshot(actor, asOfDate) : Promise.resolve(null),
    getNidhiOperationalQueueCounts({ tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId }),
  ]);

  return (
    <main className="nidhi-workspace app-layout--microlending">
      <header className="nidhi-hero">
        <div>
          <h1>{NIDHI_PRODUCT_NAME}</h1>
          <p>{dict.nidhi.operationsWorkbench}</p>
        </div>
        <SignOutButton label={dict.nidhi.signOut} error={dict.nidhi.readError} />
      </header>
      <NidhiNav currentPath={NIDHI_OPERATIONS_PATH} reviewer={reviewer} role={actor.role} copy={dict.nidhi} branchId={actor.branchId} />

      <section className="card" aria-labelledby="nidhi-ops-queue-title">
        <div className="card-header">
          <h2 id="nidhi-ops-queue-title">{dict.nidhi.opsQueueSummary}</h2>
        </div>
        <div className="nidhi-summary-grid">
          <div className="nidhi-summary-tile">
            <span>{dict.nidhi.pendingApprovalsCount}</span>
            <strong>{queueCounts.pendingApprovals}</strong>
          </div>
          <div className="nidhi-summary-tile">
            <span>{dict.nidhi.heldLedgerDaysCount}</span>
            <strong>{queueCounts.heldLedgerDays}</strong>
          </div>
          <div className="nidhi-summary-tile">
            <span>{dict.nidhi.unknownPayoutAttemptsCount}</span>
            <strong>{queueCounts.unknownPayoutAttempts}</strong>
          </div>
          <div className="nidhi-summary-tile">
            <span>{dict.nidhi.reviewSettlementsCount}</span>
            <strong>{queueCounts.reviewSettlements}</strong>
          </div>
          <div className="nidhi-summary-tile">
            <span>{dict.nidhi.tellerExceptionsCount}</span>
            <strong>{queueCounts.tellerExceptions}</strong>
          </div>
        </div>
      </section>

      <section className="card" aria-labelledby="nidhi-secured-evidence-title">
        <div className="card-header">
          <h2 id="nidhi-secured-evidence-title">{dict.nidhi.securedEvidence}</h2>
        </div>
        <form className="nidhi-filter" method="get" action={NIDHI_OPERATIONS_PATH}>
          <label>
            {dict.nidhi.memberNumber}
            <input className="form-control" name="memberNumber" defaultValue={memberValue} maxLength={128} required />
          </label>
          <label>
            {dict.nidhi.securedFdOptional}
            <input className="form-control" name="fdAccount" defaultValue={depositValue} maxLength={128} />
          </label>
          <button type="submit" className="btn btn-primary">{dict.nidhi.securedVerify}</button>
        </form>
        {evidenceMessage && <p className="nidhi-error" role="alert">{evidenceMessage}</p>}
        {evidence && <div className="table-wrapper">
          <table className="nidhi-table">
            <thead><tr>
              <th scope="col">{dict.nidhi.memberNumber}</th>
              {evidence.deposit && <>
                <th scope="col">{dict.nidhi.fixedDeposit}</th>
                <th scope="col">{dict.loansList.principal}</th>
                <th scope="col">{dict.nidhi.maturityDate}</th>
              </>}
              <th scope="col">{dict.customerProfile.status}</th>
            </tr></thead>
            <tbody><tr>
              <td data-label={dict.nidhi.memberNumber}>{evidence.memberNumber}</td>
              {evidence.deposit && <>
                <td data-label={dict.nidhi.fixedDeposit}>{evidence.deposit.accountNumber}</td>
                <td data-label={dict.loansList.principal}>₹{evidence.deposit.postedPrincipal}</td>
                <td data-label={dict.nidhi.maturityDate}>{evidence.deposit.maturityDate}</td>
              </>}
              <td data-label={dict.customerProfile.status}>{dict.nidhi.policyPending}</td>
            </tr></tbody>
          </table>
        </div>}
        <p className="nidhi-empty">{dict.nidhi.securedApprovalRequired}</p>
      </section>

      <section className="card" aria-labelledby="nidhi-compliance-title">
        <div className="card-header">
          <h2 id="nidhi-compliance-title">{dict.nidhi.complianceSnapshot}</h2>
        </div>
        {snapshot ? (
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
        ) : (
          <p className="nidhi-empty">{dict.nidhi.complianceCheckerRequired}</p>
        )}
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
