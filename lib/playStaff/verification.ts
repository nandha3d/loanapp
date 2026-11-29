import prisma from '@/lib/db';
import { z } from 'zod';
import type { ModuleKey } from '@/types/modules';
import { playCapabilities, playPolicy } from './policy';

const reference = z.string().trim().regex(/^[a-zA-Z0-9_-]{3,100}$/);
export const playVerificationInput = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('submit'), revision: z.number().int().nonnegative(),
    jurisdiction: z.string().trim().min(2).max(100), legalEntityRef: reference,
    classification: z.string().trim().min(2).max(150), evidenceRef: reference,
  }).strict(),
  z.object({
    action: z.literal('approve'), revision: z.number().int().positive(),
    decisionRef: reference, validUntil: z.iso.datetime({ offset: true }),
    capabilities: z.array(z.enum(playCapabilities)).min(1).max(playCapabilities.length),
  }).strict(),
  z.object({
    action: z.enum(['reject', 'suspend']), revision: z.number().int().positive(), decisionRef: reference,
  }).strict(),
]);

export class PlayVerificationConflict extends Error {}

export const PLAY_EVIDENCE_REF_RE = /^psv_[a-f0-9]{24}$/;

export function playEvidenceSettingKey(ref: string): string {
  if (!PLAY_EVIDENCE_REF_RE.test(ref)) {
    throw new PlayVerificationConflict('Invalid evidence reference');
  }
  return `play_evidence:${ref}`;
}

export async function changePlayVerification(
  actor: { tenantId: string; userId: string; canReview: boolean },
  appType: ModuleKey,
  input: z.infer<typeof playVerificationInput>,
) {
  return prisma.$transaction(async (tx) => {
    const scope = { tenantId: actor.tenantId, appType };
    const previous = await tx.playStaffVerification.findUnique({ where: { tenantId_appType: scope } });
    if ((previous?.revision ?? 0) !== input.revision) throw new PlayVerificationConflict();
    const now = new Date();
    let changes;
    if (input.action === 'submit') {
      changes = {
        status: 'pending', jurisdiction: input.jurisdiction, legalEntityRef: input.legalEntityRef,
        classification: input.classification, evidenceRef: input.evidenceRef,
        submittedBy: actor.userId, reviewedBy: null, reviewedAt: null, decisionRef: null,
        validUntil: null, capabilities: [],
      };
      if (!previous) await tx.playStaffVerification.create({ data: { ...scope, ...changes } });
    } else {
      if (!actor.canReview || !previous || previous.submittedBy === actor.userId ||
          (input.action === 'suspend' ? previous.status !== 'verified' : previous.status !== 'pending')) {
        throw new PlayVerificationConflict();
      }
      changes = {
        status: input.action === 'approve' ? 'verified' : input.action === 'reject' ? 'rejected' : 'suspended',
        reviewedBy: actor.userId, reviewedAt: now, decisionRef: input.decisionRef,
        validUntil: null as Date | null, capabilities: [] as string[],
      };
      if (input.action === 'approve') {
        const ceiling = playPolicy.capabilities.get(appType) ?? [];
        const validUntil = new Date(input.validUntil);
        if (validUntil <= now || input.capabilities.some((capability) => !ceiling.includes(capability))) {
          throw new PlayVerificationConflict();
        }
        changes.validUntil = validUntil;
        changes.capabilities = [...new Set(input.capabilities)];
      }
    }
    if (previous) {
      const changed = await tx.playStaffVerification.updateMany({
        where: { ...scope, revision: input.revision },
        data: { ...changes, revision: { increment: 1 } },
      });
      if (changed.count !== 1) throw new PlayVerificationConflict();
    }
    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId, userId: actor.userId, action: input.action,
        entityType: 'play_staff_verification', entityId: appType,
        oldValue: previous ? JSON.stringify({ status: previous.status, revision: previous.revision }) : null,
        newValue: JSON.stringify({
          status: changes.status, revision: input.revision + 1, validUntil: changes.validUntil,
          decisionRef: changes.decisionRef, capabilities: changes.capabilities,
        }),
      },
    });
    return {
      status: changes.status,
      revision: input.revision + 1,
      previousStatus: previous?.status ?? 'unsubmitted',
      submittedBy: 'submittedBy' in changes ? changes.submittedBy : previous?.submittedBy ?? actor.userId,
    };
  });
}
