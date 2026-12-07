import Link from 'next/link';
import { notFound } from 'next/navigation';
import { startOfBusinessDayUtc } from '@/lib/businessTime';
import { getDictionary } from '@/lib/i18n';
import { nidhiReference } from '@/lib/nidhi/approvalIntent';
import { getNidhiEdition, NIDHI_DIVIDEND_PATH, NIDHI_WORKSPACE_PATH } from '@/lib/nidhi/edition';
import { listNidhiDividendPaymentWork } from '@/lib/nidhi/membership/dividendPayouts';
import { nidhiPayoutBatchIntentRef } from '@/lib/nidhi/payouts/payoutEngine';
import { resolveNidhiAuthorityRole } from '@/lib/nidhi/authority';
import { getNidhiWebPolicyActor } from '@/lib/nidhi/webPolicyActor';
import NidhiNav from '../NidhiNav';
import DividendWork from './DividendWork';

export default async function NidhiDividendPage({ searchParams }: { searchParams: Promise<{ branch?: string }> }) {
  const edition = getNidhiEdition();
  if (!edition || process.env.NODE_ENV === 'production') notFound();
  const branch = nidhiReference.optional().safeParse((await searchParams).branch);
  if (!branch.success) notFound();
  const actor = await getNidhiWebPolicyActor(branch.data);
  const reviewer = actor
    ? await resolveNidhiAuthorityRole({
        tenantId: actor.tenantId,
        branchId: actor.branchId,
        userId: actor.userId,
      })
    : null;
  if (!actor || !reviewer || actor.role === 'agent') notFound();
  const [dict, work] = await Promise.all([getDictionary(edition.tenantId), listNidhiDividendPaymentWork(actor)]);
  const copy = dict.nidhi;
  const batches = work.batches.map((batch) => ({ ...batch,
    intentRef: batch.status === 'DRAFT' ? nidhiPayoutBatchIntentRef(actor, batch) : undefined,
  }));

  return (
    <main className="nidhi-workspace app-layout--microlending">
      <header className="nidhi-hero">
        <div>
          <h1>{copy.dividendPayments}</h1>
          <p>{copy.syntheticPolicy}</p>
        </div>
        <Link className="btn btn-secondary" href={`${NIDHI_WORKSPACE_PATH}?view=share-lifecycle&branch=${encodeURIComponent(actor.branchId)}`}>{copy.workspace}</Link>
      </header>
      <NidhiNav currentPath={NIDHI_DIVIDEND_PATH} reviewer={reviewer} role={actor.role} copy={copy} branchId={actor.branchId} />
      <DividendWork copy={copy} dateLabel={dict.loanDetail.date} statusLabel={dict.customerProfile.status}
        today={startOfBusinessDayUtc().toISOString().slice(0, 10)} reviewer={reviewer} branchId={actor.branchId}
        options={work.options} batches={batches} />
    </main>
  );
}
