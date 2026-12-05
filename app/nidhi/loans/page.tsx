import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import prisma from '@/lib/db';
import { getDictionary } from '@/lib/i18n';
import {
  getNidhiEdition,
  isNidhiStaffScope,
  NIDHI_APP_TYPE,
  NIDHI_LOANS_PATH,
  NIDHI_LOGIN_PATH,
  NIDHI_OPERATIONS_PATH,
  NIDHI_POLICY_PATH,
  NIDHI_PRODUCT_NAME,
  NIDHI_WORKSPACE_PATH,
} from '@/lib/nidhi/edition';
import { classifyNidhiLoanNpa } from '@/lib/nidhi/lending';
import { sandboxPolicyReviewerRole } from '@/lib/nidhi/policyStore';
import SignOutButton from '../SignOutButton';

export default async function NidhiSecuredLoansPage() {
  const edition = getNidhiEdition();
  if (!edition) notFound();
  const session = await auth();
  const user = session?.user;
  if (!user?.id || !isNidhiStaffScope(edition, user) || !user.branchId) redirect(NIDHI_LOGIN_PATH);

  const dict = await getDictionary(edition.tenantId);
  const loans = await prisma.loan.findMany({
    where: {
      tenantId: user.tenantId,
      appType: NIDHI_APP_TYPE,
      branchId: user.branchId,
      isSecured: true,
      deletedAt: null,
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
    include: { customer: { select: { name: true, customerCode: true } } },
  });

  return (
    <main className="nidhi-workspace app-layout--microlending">
      <header className="nidhi-hero">
        <div>
          <h1>{NIDHI_PRODUCT_NAME}</h1>
          <p>{dict.nidhi.securedLoansWorkbench}</p>
        </div>
        <SignOutButton label={dict.nidhi.signOut} error={dict.nidhi.readError} />
      </header>
      <nav className="nidhi-nav" aria-label={dict.nidhi.workspace}>
        <Link className="btn btn-secondary" href={NIDHI_WORKSPACE_PATH}>
          {dict.customersList.title}
        </Link>
        <Link className="btn btn-secondary" href={NIDHI_LOANS_PATH} aria-current="page">
          {dict.nidhi.securedLoansWorkbench}
        </Link>
        <Link className="btn btn-secondary" href={NIDHI_OPERATIONS_PATH}>
          {dict.nidhi.operationsWorkbench}
        </Link>
        {sandboxPolicyReviewerRole(user.id) && (
          <Link className="btn btn-secondary" href={NIDHI_POLICY_PATH}>
            {dict.nidhi.policyReview}
          </Link>
        )}
      </nav>

      <section className="card" aria-labelledby="nidhi-secured-loans-title">
        <div className="card-header">
          <h2 id="nidhi-secured-loans-title">{dict.nidhi.securedLoansWorkbench}</h2>
        </div>
        <div className="table-wrapper">
          <table className="nidhi-table">
            <thead>
              <tr>
                <th scope="col">{dict.loansList.loanId}</th>
                <th scope="col">{dict.loansList.customer}</th>
                <th scope="col">{dict.nidhi.collateralClass}</th>
                <th scope="col">{dict.loansList.principal}</th>
                <th scope="col">{dict.nidhi.outstandingPrincipal}</th>
                <th scope="col">{dict.nidhi.npaBucket}</th>
              </tr>
            </thead>
            <tbody>
              {loans.map((loan) => {
                const outstanding = (loan.outstandingPrincipal ?? loan.principal).toFixed(2);
                const npa = classifyNidhiLoanNpa({
                  daysOverdue: loan.npaDaysOverdue,
                  outstandingPrincipal: outstanding,
                  isSecured: loan.isSecured,
                });
                return (
                  <tr key={loan.id}>
                    <td data-label={dict.loansList.loanId}>{loan.loanCode}</td>
                    <td data-label={dict.loansList.customer}>{loan.customer.name}</td>
                    <td data-label={dict.nidhi.collateralClass}>{loan.loanType}</td>
                    <td data-label={dict.loansList.principal}>{loan.principal.toFixed(2)}</td>
                    <td data-label={dict.nidhi.outstandingPrincipal}>{outstanding}</td>
                    <td data-label={dict.nidhi.npaBucket}>{npa.bucket}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!loans.length && <p className="nidhi-empty" role="status">{dict.loansList.noLoans}</p>}
      </section>
    </main>
  );
}
