import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { formatBusinessDate } from '@/lib/businessTime';
import prisma from '@/lib/db';
import { getDictionary } from '@/lib/i18n';
import {
  getNidhiEdition,
  isNidhiStaffScope,
  NIDHI_APP_TYPE,
  NIDHI_COLLECTIONS_PATH,
  NIDHI_LOANS_PATH,
  NIDHI_LOGIN_PATH,
  NIDHI_OPERATIONS_PATH,
  NIDHI_POLICY_PATH,
  NIDHI_PRODUCT_NAME,
  NIDHI_WORKSPACE_PATH,
} from '@/lib/nidhi/edition';
import { sandboxPolicyReviewerRole } from '@/lib/nidhi/policyStore';
import SignOutButton from '../SignOutButton';
import CollectionsWork from './CollectionsWork';

export default async function NidhiCollectionsPage() {
  const edition = getNidhiEdition();
  if (!edition) notFound();
  const session = await auth();
  const user = session?.user;
  if (!user?.id || !isNidhiStaffScope(edition, user) || !user.branchId) redirect(NIDHI_LOGIN_PATH);

  const dict = await getDictionary(edition.tenantId);
  const reviewer = sandboxPolicyReviewerRole(user.id);
  const today = formatBusinessDate(new Date());

  const receipts = await prisma.nidhiCollectionReceipt.findMany({
    where: { tenantId: user.tenantId, appType: NIDHI_APP_TYPE, branchId: user.branchId },
    orderBy: { createdAt: 'desc' },
    take: 25,
    include: { items: true },
  });

  return (
    <main className="nidhi-workspace app-layout--microlending">
      <header className="nidhi-hero">
        <div>
          <h1>{NIDHI_PRODUCT_NAME}</h1>
          <p>{dict.nidhi.collectionsWorkbench}</p>
        </div>
        <SignOutButton label={dict.nidhi.signOut} error={dict.nidhi.readError} />
      </header>
      <nav className="nidhi-nav" aria-label={dict.nidhi.workspace}>
        <Link className="btn btn-secondary" href={NIDHI_WORKSPACE_PATH}>
          {dict.customersList.title}
        </Link>
        <Link className="btn btn-secondary" href={NIDHI_LOANS_PATH}>
          {dict.nidhi.securedLoansWorkbench}
        </Link>
        <Link className="btn btn-secondary" href={NIDHI_COLLECTIONS_PATH} aria-current="page">
          {dict.nidhi.collectionsWorkbench}
        </Link>
        <Link className="btn btn-secondary" href={NIDHI_OPERATIONS_PATH}>
          {dict.nidhi.operationsWorkbench}
        </Link>
        {reviewer && (
          <Link className="btn btn-secondary" href={NIDHI_POLICY_PATH}>
            {dict.nidhi.policyReview}
          </Link>
        )}
      </nav>

      {reviewer && (
        <CollectionsWork
          branchId={user.branchId}
          today={today}
          copy={dict.nidhi}
          customerLabel={dict.loansList.customer}
          loanIdLabel={dict.loansList.loanId}
          amountLabel={dict.loansList.principal}
        />
      )}

      <section className="card" aria-labelledby="nidhi-receipts-title">
        <div className="card-header">
          <h2 id="nidhi-receipts-title">{dict.nidhi.receiptRef}</h2>
        </div>
        <div className="table-wrapper">
          <table className="nidhi-table">
            <thead>
              <tr>
                <th scope="col">{dict.nidhi.receiptRef}</th>
                <th scope="col">{dict.nidhi.collectionRequestId}</th>
                <th scope="col">{dict.nidhi.paymentMode}</th>
                <th scope="col">{dict.loansList.principal}</th>
                <th scope="col">{dict.nidhi.opsValueDate}</th>
              </tr>
            </thead>
            <tbody>
              {receipts.map((r) => (
                <tr key={r.id}>
                  <td data-label={dict.nidhi.receiptRef}>{r.receiptRef}</td>
                  <td data-label={dict.nidhi.collectionRequestId}>{r.requestId}</td>
                  <td data-label={dict.nidhi.paymentMode}>{r.paymentMode}</td>
                  <td data-label={dict.loansList.principal}>{r.totalAmount.toFixed(2)}</td>
                  <td data-label={dict.nidhi.opsValueDate}>{r.collectionDate.toISOString().slice(0, 10)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
