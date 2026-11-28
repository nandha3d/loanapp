import { auth } from '@/lib/auth';
import prisma from '@/lib/db';
import { fail, ok } from '@/lib/api/v1-envelope';
import { isModuleKey } from '@/types/modules';
import { changePlayVerification, PlayVerificationConflict, playVerificationInput } from '@/lib/playStaff/verification';

type RouteParams = { params: Promise<{ module: string }> };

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
      evidenceRef: true, classification: true, jurisdiction: true, capabilities: true,
    },
  });
  const effectiveStatus = record?.status === 'verified' && (!record.validUntil || record.validUntil <= new Date())
    ? 'expired'
    : record?.status ?? 'unsubmitted';
  const response = ok({ ...record, effectiveStatus, revision: record?.revision ?? 0 });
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
  const reviewers = (process.env.PLAY_STAFF_REVIEWER_IDS ?? '').split(',').map((id) => id.trim());
  const canReview = reviewers.includes(actor.id);
  if (input.data.action !== 'submit' && !canReview) return fail('Forbidden', 403);
  try {
    return ok(await changePlayVerification({ tenantId: actor.tenantId, userId: actor.id, canReview }, module, input.data));
  } catch (error) {
    if (error instanceof PlayVerificationConflict ||
        (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002')) {
      return fail('Verification changed or action is unavailable', 409);
    }
    return fail('Verification unavailable', 503);
  }
}
