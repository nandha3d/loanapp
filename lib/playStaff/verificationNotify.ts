import 'server-only';
import prisma from '@/lib/db';
import { notifyUser } from '@/lib/notify/userNotify';
import type { ModuleKey } from '@/types/modules';
import { MODULE_LABELS } from '@/types/modules';

export async function notifyPlayVerificationChange(input: {
  tenantId: string;
  appType: ModuleKey;
  action: 'submit' | 'approve' | 'reject' | 'suspend';
  actorUserId: string;
  submittedBy?: string | null;
  revision: number;
  reviewerIds: readonly string[];
  decisionRef?: string | null;
}) {
  const label = MODULE_LABELS[input.appType] ?? input.appType;
  const link = '/admin/play-verification';

  try {
    if (input.action === 'submit') {
      const candidateReviewers = input.reviewerIds.filter((id) => id && id !== input.actorUserId);
      if (candidateReviewers.length === 0) return 0;

      const activeReviewers = await prisma.user.findMany({
        where: {
          tenantId: input.tenantId,
          id: { in: candidateReviewers },
          role: 'superadmin',
          status: 'active',
          deletedAt: null,
        },
        select: { id: true },
      });

      let sent = 0;
      for (const reviewer of activeReviewers) {
        sent += await notifyUser({
          tenantId: input.tenantId,
          targetUserId: reviewer.id,
          appType: input.appType,
          type: 'play_staff_verification_submitted',
          icon: 'verified_user',
          title: `Play verification pending: ${label}`,
          message: `Revision ${input.revision} submitted for independent maker-checker review.`,
          link,
          dedupeKey: `play_verify_submit:${input.tenantId}:${input.appType}:${input.revision}:${reviewer.id}`,
        });
      }
      return sent;
    }

    const superadmins = await prisma.user.findMany({
      where: {
        tenantId: input.tenantId,
        role: 'superadmin',
        status: 'active',
        deletedAt: null,
      },
      select: { id: true },
    });

    const recipients = new Set<string>(superadmins.map((u) => u.id));
    if (input.submittedBy) recipients.add(input.submittedBy);
    recipients.delete(input.actorUserId);

    const statusWord = input.action === 'approve'
      ? 'approved'
      : input.action === 'reject'
        ? 'rejected'
        : 'suspended';

    let sent = 0;
    for (const userId of recipients) {
      sent += await notifyUser({
        tenantId: input.tenantId,
        targetUserId: userId,
        appType: input.appType,
        type: `play_staff_verification_${statusWord}`,
        icon: input.action === 'approve' ? 'check_circle' : 'gpp_maybe',
        title: `Play verification ${statusWord}: ${label}`,
        message: `Revision ${input.revision} is now ${statusWord}${input.decisionRef ? ` (${input.decisionRef})` : ''}.`,
        link,
        dedupeKey: `play_verify_${statusWord}:${input.tenantId}:${input.appType}:${input.revision}:${userId}`,
      });
    }
    return sent;
  } catch (err) {
    console.error('[notifyPlayVerificationChange] failed', err);
    return 0;
  }
}
