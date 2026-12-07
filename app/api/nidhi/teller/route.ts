import { z } from 'zod';
import { fail, ok } from '@/lib/api/v1-envelope';
import prisma from '@/lib/db';
import { nidhiMoney, nidhiReference } from '@/lib/nidhi/approvalIntent';
import { resolveNidhiAuthorityRole } from '@/lib/nidhi/authority';
import { getNidhiEdition } from '@/lib/nidhi/edition';
import {
  approveNidhiCashVarianceAndCloseInTx,
  executeNidhiBusinessDayCloseInTx,
  openNidhiTellerSessionInTx,
  previewNidhiDayCloseFromServer,
  reopenNidhiBusinessDayInTx,
} from '@/lib/nidhi/teller';
import { getNidhiWebPolicyActor } from '@/lib/nidhi/webPolicyActor';

const countSchema = z.object({
  denomination: z.number().int().positive(),
  pieceCount: z.number().int().nonnegative(),
}).strict();

const commandSchema = z.discriminatedUnion('command', [
  z.object({
    command: z.literal('openSession'),
    businessDate: z.iso.date(),
    openingBalance: nidhiMoney.optional(),
  }).strict(),
  z.object({
    command: z.literal('previewDayClose'),
    businessDate: z.iso.date(),
    counts: z.array(countSchema).min(1),
  }).strict(),
  z.object({
    command: z.literal('executeDayClose'),
    businessDate: z.iso.date(),
    closeDecisionId: nidhiReference,
    counts: z.array(countSchema).min(1),
    remarks: z.string().trim().max(255).optional(),
  }).strict(),
  z.object({
    command: z.literal('approveCashVarianceClose'),
    businessDate: z.iso.date(),
    closeDecisionId: nidhiReference,
    counts: z.array(countSchema).min(1),
    remarks: z.string().trim().min(1).max(255),
  }).strict(),
  z.object({
    command: z.literal('reopenBusinessDay'),
    businessDate: z.iso.date(),
    reopenDecisionId: nidhiReference,
    reason: z.string().trim().min(1).max(255),
  }).strict(),
]);

export async function POST(request: Request) {
  const edition = getNidhiEdition();
  if (!edition || process.env.NODE_ENV === 'production') return fail('NIDHI_ROUTE_DISABLED', 404);
  if (request.headers.get('origin') !== edition.origin || request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
    return fail('NIDHI_POLICY_ORIGIN_DENIED', 403);
  }
  const branch = nidhiReference.safeParse(request.headers.get('x-branch-id'));
  if (!branch.success) return fail('NIDHI_POLICY_AUTHORITY_DENIED', 403);
  const actor = await getNidhiWebPolicyActor(branch.data);
  if (!actor) return fail('NIDHI_POLICY_AUTHORITY_DENIED', 403);

  const parsed = commandSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail('NIDHI_TELLER_COMMAND_INVALID', 400);

  const input = parsed.data;
  const role = await resolveNidhiAuthorityRole({
    tenantId: actor.tenantId,
    branchId: actor.branchId,
    userId: actor.userId,
  });
  if (!role) return fail('NIDHI_POLICY_AUTHORITY_DENIED', 403);
  if (
    (input.command === 'executeDayClose' ||
      input.command === 'approveCashVarianceClose' ||
      input.command === 'reopenBusinessDay') &&
    role !== 'checker'
  ) {
    return fail('NIDHI_POLICY_AUTHORITY_DENIED', 403);
  }

  try {
    if (input.command === 'openSession') {
      const session = await prisma.$transaction(
        (tx) => openNidhiTellerSessionInTx(tx, actor, input),
        { isolationLevel: 'RepeatableRead' },
      );
      return ok({ sessionId: session.id, status: session.status, openingBalance: session.openingBalance.toFixed(2) });
    }
    if (input.command === 'previewDayClose') {
      const preview = await previewNidhiDayCloseFromServer(actor, input);
      return ok(preview);
    }
    if (input.command === 'approveCashVarianceClose') {
      const result = await prisma.$transaction(
        (tx) => approveNidhiCashVarianceAndCloseInTx(tx, actor, input),
        { isolationLevel: 'RepeatableRead' },
      );
      return ok(result);
    }
    if (input.command === 'reopenBusinessDay') {
      const result = await prisma.$transaction(
        (tx) => reopenNidhiBusinessDayInTx(tx, actor, input),
        { isolationLevel: 'RepeatableRead' },
      );
      return ok(result);
    }
    const result = await prisma.$transaction(
      (tx) => executeNidhiBusinessDayCloseInTx(tx, actor, input),
      { isolationLevel: 'RepeatableRead' },
    );
    return ok(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'NIDHI_TELLER_COMMAND_FAILED';
    return fail(message, message.startsWith('NIDHI_') ? 400 : 500);
  }
}
