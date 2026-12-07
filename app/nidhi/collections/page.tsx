import { notFound, redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { formatBusinessDate } from '@/lib/businessTime';
import prisma from '@/lib/db';
import { getDictionary } from '@/lib/i18n';
import { resolveNidhiAuthorityRole } from '@/lib/nidhi/authority';
import {
  getNidhiEdition,
  isNidhiStaffScope,
  NIDHI_APP_TYPE,
  NIDHI_COLLECTIONS_PATH,
  NIDHI_LOGIN_PATH,
  NIDHI_PRODUCT_NAME,
} from '@/lib/nidhi/edition';
import SignOutButton from '../SignOutButton';
import NidhiNav from '../NidhiNav';
import CollectionsWork from './CollectionsWork';

export default async function NidhiCollectionsPage() {
  const edition = getNidhiEdition();
  if (!edition) notFound();
  const session = await auth();
  const user = session?.user;
  if (!user?.id || !isNidhiStaffScope(edition, user) || !user.branchId) redirect(NIDHI_LOGIN_PATH);

  const [dict, reviewer, receipts] = await Promise.all([
    getDictionary(edition.tenantId),
    resolveNidhiAuthorityRole({ tenantId: user.tenantId, branchId: user.branchId, userId: user.id }),
    prisma.nidhiCollectionReceipt.findMany({
      where: { tenantId: user.tenantId, appType: NIDHI_APP_TYPE, branchId: user.branchId },
      orderBy: { createdAt: 'desc' },
      take: 25,
      include: { items: true },
    }),
  ]);
  const today = formatBusinessDate(new Date());

  return (
    <main className="nidhi-workspace app-layout--microlending">
      <header className="nidhi-hero">
        <div>
          <h1>{NIDHI_PRODUCT_NAME}</h1>
          <p>{dict.nidhi.collectionsWorkbench}</p>
        </div>
        <SignOutButton label={dict.nidhi.signOut} error={dict.nidhi.readError} />
      </header>
      <NidhiNav currentPath={NIDHI_COLLECTIONS_PATH} reviewer={reviewer} role={user.role} copy={dict.nidhi} branchId={user.branchId} />

      {reviewer && (
        <CollectionsWork
          reviewer={reviewer}
          branchId={user.branchId}
          today={today}
          copy={dict.nidhi}
          customerLabel={dict.loansList.customer}
          loanIdLabel={dict.loansList.loanId}
          amountLabel={dict.loansList.principal}
          receipts={receipts.map((r) => ({
            id: r.id,
            receiptRef: r.receiptRef,
            requestId: r.requestId,
            paymentMode: r.paymentMode,
            status: r.status,
            totalAmount: r.totalAmount.toFixed(2),
            collectionDate: r.collectionDate.toISOString().slice(0, 10),
          }))}
        />
      )}
    </main>
  );
}
