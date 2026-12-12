import { createHash } from 'node:crypto';
import { parseArgs } from 'node:util';
import prisma from '@/lib/db';
import { getNidhiEdition, NIDHI_APP_TYPE } from '@/lib/nidhi/edition';
import { startOnboarding } from '@/lib/nidhi/membership/onboarding';

async function main() {
  const { values } = parseArgs({ options: {
    tenant: { type: 'string' }, branch: { type: 'string' }, maker: { type: 'string' },
    apply: { type: 'boolean', default: false }, 'change-ref': { type: 'string' }, 'backup-ref': { type: 'string' },
  } });
  const edition = getNidhiEdition();
  if (!edition || process.env.NODE_ENV === 'production' || process.env.NIDHI_CUSTOMER_WORKSPACE !== 'local_demo' ||
      !values.tenant || values.tenant !== edition.tenantId ||
      !values.branch || !values.maker || !/^synthetic[-_]/.test(edition.tenantId)) {
    throw new Error('Specify the exact synthetic tenant, branch and Maker on a local sandbox clone.');
  }
  if (values.apply && (!values['change-ref'] || !values['backup-ref'])) {
    throw new Error('Apply requires the authorized change and verified backup references.');
  }
  const tenantId = edition.tenantId;
  const appType = NIDHI_APP_TYPE;
  const branchId = values.branch;
  const scoped = { tenantId, appType, branchId };
  const maker = await prisma.user.findFirstOrThrow({
    where: { ...scoped, id: values.maker, status: 'active', deletedAt: null }, select: { id: true, role: true },
  });
  const report = { examined: 0, trusted: 0, applied: 0, existing: 0, pendingMemberReconciliation: 0, legacyEvidenceReview: 0, ownerNeedsReview: 0 };
  let cursor: string | undefined;
  for (;;) {
    const rows = await prisma.customer.findMany({
      where: { ...scoped, deletedAt: null, status: 'active', ...(cursor ? { id: { gt: cursor } } : {}) },
      orderBy: { id: 'asc' }, take: 100,
      select: { id: true, kycStatus: true, kycMethod: true, nidhiMembership: { select: { membershipStatus: true } } },
    });
    if (!rows.length) break;
    for (const row of rows) {
      report.examined++;
      if (row.kycStatus === 'verified' && row.kycMethod !== 'manual_onboarding_review') report.legacyEvidenceReview++;
      if (row.nidhiMembership) {
        if (row.nidhiMembership.membershipStatus === 'verification_pending') report.pendingMemberReconciliation++;
        continue;
      }
      const already = await prisma.nidhiOnboardingCase.findFirst({
        where: { ...scoped, customerId: row.id }, select: { id: true },
      });
      if (already) {
        report.existing++;
        continue;
      }
      const sources = await prisma.auditLog.findMany({
        where: { tenantId, entityId: row.id, entityType: 'customer', action: 'nidhi_candidate_customer_created' },
        select: { userId: true, newValue: true }, take: 2,
      });
      if (sources.length !== 1 || sources[0].userId !== maker.id ||
          (JSON.parse(sources[0].newValue || '{}') as { branchId?: string }).branchId !== branchId) {
        report.ownerNeedsReview++;
        continue;
      }
      report.trusted++;
      if (!values.apply) continue;
      const id = createHash('sha256').update(JSON.stringify([tenantId, branchId, row.id])).digest('hex');
      const key = [id.slice(0, 8), id.slice(8, 12), '4' + id.slice(13, 16), '8' + id.slice(17, 20), id.slice(20, 32)].join('-');
      await startOnboarding({ ...scoped, userId: maker.id, role: maker.role }, {
        command: 'start', key, kind: 'ADMISSION', customerId: row.id,
      });
      report.applied++;
    }
    cursor = rows.at(-1)!.id;
  }
  console.log(JSON.stringify({ mode: values.apply ? 'apply' : 'dry-run', tenantId, branchId, ...report }, null, 2));
}

main().catch((error: unknown) => {
  const message = error instanceof Error && (error.message.startsWith('Specify ') || error.message.startsWith('Apply ')) ?
    error.message : 'Membership migration manifest failed. Check the authorized sandbox configuration and local database.';
  console.error(message);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
