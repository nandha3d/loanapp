import { auth } from '@/lib/auth';
import prisma from '@/lib/db';
import { fail, ok } from '@/lib/api/v1-envelope';
import { isModuleKey } from '@/types/modules';
import { playPolicy } from '@/lib/playStaff/policy';
import { changePlayVerification, PlayVerificationConflict, playVerificationInput } from '@/lib/playStaff/verification';
import { notifyPlayVerificationChange } from '@/lib/playStaff/verificationNotify';

type RouteParams = { params: Promise<{ module: string }> };

function configuredReviewerIds(): string[] {
  return (process.env.PLAY_STAFF_REVIEWER_IDS ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
}

async function getVerificationActor() {
  const session = await auth();
  const user = session?.user as { id?: string; tenantId?: string } | undefined;
  if (!user?.id || !user.tenantId) return null;
  return prisma.user.findFirst({
    where: {
      id: user.id, tenantId: user.tenantId, role: 'superadmin', status: 'active', deletedAt: null,
      tenant: { status: 'active', deletedAt: null },
    },
    select: { id: true, tenantId: true },
  });
}

export async function GET(_request: Request, { params }: RouteParams) {
  const actor = await getVerificationActor();
  if (!actor) return fail('Forbidden', 403);
  const { module } = await params;
  if (!isModuleKey(module)) return fail('Module not found', 404);
  const record = await prisma.playStaffVerification.findUnique({
    where: { tenantId_appType: { tenantId: actor.tenantId, appType: module } },
    select: {
      status: true, revision: true, reviewedAt: true, validUntil: true, decisionRef: true,
      evidenceRef: true, classification: true, jurisdiction: true, legalEntityRef: true,
      capabilities: true, submittedBy: true,
    },
  });
  const effectiveStatus = record?.status === 'verified' && (!record.validUntil || record.validUntil <= new Date())
    ? 'expired'
    : record?.status ?? 'unsubmitted';
  const reviewers = configuredReviewerIds();
  const response = ok({
    ...record,
    effectiveStatus,
    revision: record?.revision ?? 0,
    canReview: reviewers.includes(actor.id),
    policyCeiling: playPolicy.capabilities.get(module) ?? [],
  });
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}

export async function POST(request: Request, { params }: RouteParams) {
  const origin = request.headers.get('origin');
  const expectedHost = request.headers.get('host');
  if (!origin || !expectedHost || !URL.canParse(origin) || new URL(origin).host !== expectedHost) {
    return fail('Forbidden', 403);
  }

  const actor = await getVerificationActor();
  if (!actor) return fail('Forbidden', 403);
  const { module } = await params;
  if (!isModuleKey(module)) return fail('Module not found', 404);
  const input = playVerificationInput.safeParse(await request.json().catch(() => null));
  if (!input.success) return fail('Invalid verification request', 400);
  const reviewers = configuredReviewerIds();
  const canReview = reviewers.includes(actor.id);
  if (input.data.action !== 'submit' && !canReview) return fail('Forbidden', 403);
  try {
    const result = await changePlayVerification(
      { tenantId: actor.tenantId, userId: actor.id, canReview },
      module,
      input.data,
    );
    await notifyPlayVerificationChange({
      tenantId: actor.tenantId,
      appType: module,
      action: input.data.action,
      actorUserId: actor.id,
      submittedBy: result.submittedBy,
      revision: result.revision,
      reviewerIds: reviewers,
      decisionRef: 'decisionRef' in input.data ? input.data.decisionRef : null,
    });
    return ok({ status: result.status, revision: result.revision });
  } catch (error) {
    if (error instanceof PlayVerificationConflict ||
        (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002')) {
      return fail('Verification changed or action is unavailable', 409);
    }
    return fail('Verification unavailable', 503);
  }
}
