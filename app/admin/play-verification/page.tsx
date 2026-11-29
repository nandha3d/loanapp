import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import prisma from '@/lib/db';
import { getDictionary } from '@/lib/i18n';
import { ALL_MODULES, MODULE_LABELS } from '@/types/modules';
import { playPolicy } from '@/lib/playStaff/policy';
import { isPlayStaffEnabled } from '@/lib/playStaff/session';
import PlayVerificationClient, { type PlayModuleVerificationRow } from './PlayVerificationClient';

export const metadata = {
  title: 'Google Play Staff Verification — Admin',
};

export default async function PlayVerificationPage() {
  const session = await auth();
  const user = session?.user as { id?: string; tenantId?: string; role?: string } | undefined;
  if (!user?.id || !user.tenantId || user.role !== 'superadmin') {
    redirect('/admin');
  }

  const [dict, existing] = await Promise.all([
    getDictionary(user.tenantId),
    prisma.playStaffVerification.findMany({
      where: { tenantId: user.tenantId },
      select: {
        appType: true,
        status: true,
        jurisdiction: true,
        legalEntityRef: true,
        classification: true,
        evidenceRef: true,
        decisionRef: true,
        capabilities: true,
        submittedBy: true,
        reviewedAt: true,
        validUntil: true,
        revision: true,
      },
    }),
  ]);

  const reviewers = (process.env.PLAY_STAFF_REVIEWER_IDS ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
  const canReview = reviewers.includes(user.id);
  const now = new Date();

  const byModule = new Map(existing.map((row) => [row.appType, row]));
  const rows: PlayModuleVerificationRow[] = ALL_MODULES.map((appType) => {
    const rec = byModule.get(appType);
    const effectiveStatus = rec?.status === 'verified' && (!rec.validUntil || rec.validUntil <= now)
      ? 'expired'
      : rec?.status ?? 'unsubmitted';
    return {
      appType,
      label: MODULE_LABELS[appType],
      effectiveStatus,
      revision: rec?.revision ?? 0,
      jurisdiction: rec?.jurisdiction ?? 'India',
      legalEntityRef: rec?.legalEntityRef ?? '',
      classification: rec?.classification ?? '',
      evidenceRef: rec?.evidenceRef ?? '',
      decisionRef: rec?.decisionRef ?? '',
      capabilities: Array.isArray(rec?.capabilities)
        ? rec.capabilities.filter((v): v is string => typeof v === 'string')
        : [],
      submittedBy: rec?.submittedBy ?? null,
      reviewedAt: rec?.reviewedAt ? rec.reviewedAt.toISOString() : null,
      validUntil: rec?.validUntil ? rec.validUntil.toISOString() : null,
      policyCeiling: [...(playPolicy.capabilities.get(appType) ?? [])],
    };
  });

  return (
    <PlayVerificationClient
      initialRows={rows}
      currentUserId={user.id}
      canReview={canReview}
      policyVersion={playPolicy.version}
      playApiEnabled={isPlayStaffEnabled()}
      t={dict.playVerification}
    />
  );
}
