import { z } from 'zod';
import { fail, ok } from '@/lib/api/v1-envelope';
import prisma from '@/lib/db';
import { nidhiMoney, nidhiReference } from '@/lib/nidhi/approvalIntent';
import { getNidhiCustomerTellerData } from '@/lib/nidhi/customerCollectionsTeller';
import { getNidhiCustomerWorkspace } from '@/lib/nidhi/customerWorkspace';
import { getNidhiCustomerProfile } from '@/lib/nidhi/edition';
import {
  approveNidhiCashVarianceAndCloseInTx,
  executeNidhiBusinessDayCloseInTx,
  openNidhiTellerSessionInTx,
  previewNidhiDayCloseFromServer,
  reopenNidhiBusinessDayInTx,
} from '@/lib/nidhi/teller';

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

function withNoStore(res: Response) {
  res.headers.set('Cache-Control', 'private, no-store');
  return res;
}

export async function GET(request: Request) {
  const result = await getNidhiCustomerWorkspace(request.headers.get('x-branch-id') ?? undefined);
  if (result.status === 'unavailable') return withNoStore(fail('NIDHI_ROUTE_DISABLED', 404));
  if (result.status === 'denied') return withNoStore(fail('NIDHI_SCOPE_DENIED', 403));

  return withNoStore(ok(await getNidhiCustomerTellerData(result.staff, result.workspace.businessDate)));
}

export async function POST(request: Request) {
  const profile = getNidhiCustomerProfile();
  if (!profile) return withNoStore(fail('NIDHI_ROUTE_DISABLED', 404));
  if (
    request.headers.get('origin') !== profile.origin ||
    request.headers.get('content-type')?.split(';')[0] !== 'application/json'
  ) {
    return withNoStore(fail('NIDHI_POLICY_ORIGIN_DENIED', 403));
  }

  const result = await getNidhiCustomerWorkspace(request.headers.get('x-branch-id') ?? undefined);
  if (result.status === 'unavailable') return withNoStore(fail('NIDHI_ROUTE_DISABLED', 404));
  if (result.status === 'denied') return withNoStore(fail('NIDHI_SCOPE_DENIED', 403));

  const parsed = commandSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return withNoStore(fail('NIDHI_TELLER_COMMAND_INVALID', 400));

  const role = result.workspace.financialAuthority.reviewer;
  if (!role) return withNoStore(fail('NIDHI_POLICY_AUTHORITY_DENIED', 403));
  const input = parsed.data;
  if (
    (input.command === 'executeDayClose' ||
      input.command === 'approveCashVarianceClose' ||
      input.command === 'reopenBusinessDay') &&
    role !== 'checker'
  ) {
    return withNoStore(fail('NIDHI_POLICY_AUTHORITY_DENIED', 403));
  }

  try {
    const actor = result.staff;
    if (input.command === 'openSession') {
      const session = await prisma.$transaction(
        (tx) => openNidhiTellerSessionInTx(tx, actor, input),
        { isolationLevel: 'RepeatableRead' },
      );
      return withNoStore(ok({ sessionId: session.id, status: session.status, openingBalance: session.openingBalance.toFixed(2) }));
    }
    if (input.command === 'previewDayClose') {
      return withNoStore(ok(await previewNidhiDayCloseFromServer(actor, input)));
    }
    if (input.command === 'approveCashVarianceClose') {
      const closed = await prisma.$transaction(
        (tx) => approveNidhiCashVarianceAndCloseInTx(tx, actor, input),
        { isolationLevel: 'RepeatableRead' },
      );
      return withNoStore(ok(closed));
    }
    if (input.command === 'reopenBusinessDay') {
      const reopened = await prisma.$transaction(
        (tx) => reopenNidhiBusinessDayInTx(tx, actor, input),
        { isolationLevel: 'RepeatableRead' },
      );
      return withNoStore(ok(reopened));
    }
    const closed = await prisma.$transaction(
      (tx) => executeNidhiBusinessDayCloseInTx(tx, actor, input),
      { isolationLevel: 'RepeatableRead' },
    );
    return withNoStore(ok(closed));
  } catch (err) {
    const code = err instanceof Error ? err.message : 'NIDHI_TELLER_COMMAND_FAILED';
    return withNoStore(fail(code, code.startsWith('NIDHI_') ? 400 : 500));
  }
}
