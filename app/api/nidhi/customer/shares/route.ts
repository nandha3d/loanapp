import { z } from 'zod';
import { fail, ok } from '@/lib/api/v1-envelope';
import prisma from '@/lib/db';
import { buildSandboxLedgerMatrixSummary } from '@/lib/nidhi/activation';
import { nidhiCount, nidhiEvidenceHash, nidhiMoney, nidhiReference } from '@/lib/nidhi/approvalIntent';
import { getNidhiCustomerSharesData } from '@/lib/nidhi/customerMembers';
import { assertNidhiCustomerMutationAllowed, getNidhiCustomerWorkspace } from '@/lib/nidhi/customerWorkspace';
import { getNidhiCustomerProfile, NIDHI_APP_TYPE } from '@/lib/nidhi/edition';
import { createNidhiDividendPayoutBatch } from '@/lib/nidhi/membership/dividendPayouts';
import { approveNidhiShareTerms, proposeNidhiShareTerms } from '@/lib/nidhi/membership/members';
import { authorizedCapitalCeilingSchema } from '@/lib/nidhi/membership/shareClaimsRules';
import {
  declareNidhiDividend,
  executeNidhiShareTransfer,
  executeNidhiShareTransmissionOrRedemption,
  issueOrReprintNidhiShareCertificate,
  quoteNidhiDividend,
} from '@/lib/nidhi/membership/shareLifecycle';
import {
  allotNidhiShares,
  approveAuthorizedCapitalCeiling,
  cancelOrRefundNidhiShareApplication,
  postNidhiShareSubscription,
  proposeAuthorizedCapitalCeiling,
  requestNidhiShares,
} from '@/lib/nidhi/membership/shares';

const commandSchema = z.discriminatedUnion('command', [
  z.object({
    command: z.literal('proposeShareTerms'),
    policyVersionId: nidhiReference,
    nominalValue: nidhiMoney,
    minimumFdShares: nidhiCount,
    minimumRdShares: nidhiCount,
    minimumAge: nidhiCount.max(120),
    evidenceHash: nidhiEvidenceHash,
  }).strict(),
  z.object({
    command: z.literal('approveShareTerms'),
    termsId: nidhiReference,
    decisionId: nidhiReference,
  }).strict(),
  z.object({
    command: z.literal('requestShares'),
    memberId: nidhiReference,
    shareCount: nidhiCount,
    idempotencyKey: nidhiReference,
  }).strict(),
  z.object({
    command: z.literal('postShareSubscription'),
    applicationId: nidhiReference,
    businessDate: z.iso.date(),
    decisionId: nidhiReference,
    settlementLineId: nidhiReference,
  }).strict(),
  z.object({
    command: z.literal('allotShares'),
    applicationId: nidhiReference,
    businessDate: z.iso.date(),
    resolutionHash: nidhiEvidenceHash,
    decisionId: nidhiReference,
  }).strict(),
  z.object({
    command: z.literal('issueShareCertificate'),
    allotmentId: nidhiReference,
    serialNumber: nidhiReference,
    templateVersion: nidhiReference,
    supersedesId: nidhiReference.optional(),
  }).strict(),
  z.object({
    command: z.literal('executeShareTransfer'),
    requestKey: nidhiReference,
    fromMemberId: nidhiReference,
    toMemberId: nidhiReference,
    shares: nidhiCount,
    reason: z.string().trim().min(2).max(255),
    decisionId: nidhiReference,
  }).strict(),
  z.object({
    command: z.literal('declareDividend'),
    fyCode: z.string().regex(/^FY\d{4}-\d{2}$/),
    resolutionRef: nidhiReference,
    recordDate: z.iso.date(),
    businessDate: z.iso.date(),
    distributableProfit: nidhiMoney,
    dividendRatePct: z.string().regex(/^(0|[1-9]\d{0,2})(\.\d{1,6})?$/),
    statutoryCapPct: z.string().regex(/^(0|[1-9]\d{0,2})(\.\d{1,6})?$/),
    faceValue: nidhiMoney,
    evidenceHash: nidhiEvidenceHash,
    termsDecisionId: nidhiReference,
    decisionId: nidhiReference,
  }).strict(),
  z.object({
    command: z.literal('prepareDividendBatch'),
    declarationId: nidhiReference,
    memberProfileId: nidhiReference,
    batchKey: nidhiReference,
    businessDate: z.iso.date(),
    taxAmount: nidhiMoney,
    evidenceHash: nidhiEvidenceHash,
  }).strict(),
  z.object({
    command: z.literal('proposeAuthorizedCapital'),
    ...authorizedCapitalCeilingSchema.shape,
  }).strict(),
  z.object({
    command: z.literal('approveAuthorizedCapital'),
    approvalId: nidhiReference,
  }).strict(),
  z.object({
    command: z.literal('cancelOrRefundShareApplication'),
    applicationId: nidhiReference,
    businessDate: z.iso.date(),
    reason: z.string().trim().min(3).max(255),
    evidenceHash: nidhiEvidenceHash,
    decisionId: nidhiReference.optional(),
    settlementLineId: nidhiReference.optional(),
  }).strict(),
  z.object({
    command: z.literal('executeShareTransmissionOrRedemption'),
    mode: z.enum(['TRANSMISSION', 'REDEMPTION']),
    memberProfileId: nidhiReference,
    toMemberId: nidhiReference.optional(),
    shares: nidhiCount,
    requestKey: nidhiReference,
    businessDate: z.iso.date(),
    evidenceHash: nidhiEvidenceHash,
    legalApprovalRef: nidhiReference,
    reason: z.string().trim().min(3).max(255),
    decisionId: nidhiReference.optional(),
    settlementLineId: nidhiReference.optional(),
    allotmentDecisionId: nidhiReference.optional(),
    subscriptionDecisionId: nidhiReference.optional(),
  }).strict(),
  z.object({
    command: z.literal('quoteDividend'),
    fyCode: z.string().regex(/^FY\d{4}-\d{2}$/),
    resolutionRef: nidhiReference,
    recordDate: z.iso.date(),
    businessDate: z.iso.date(),
    distributableProfit: nidhiMoney,
    dividendRatePct: z.string().regex(/^(0|[1-9]\d{0,2})(\.\d{1,6})?$/),
    statutoryCapPct: z.string().regex(/^(0|[1-9]\d{0,2})(\.\d{1,6})?$/),
    faceValue: nidhiMoney,
    evidenceHash: nidhiEvidenceHash,
  }).strict(),
]);

const READ_COMMANDS = new Set(['quoteDividend']);
const MAKER_COMMANDS = new Set([
  'proposeShareTerms',
  'requestShares',
  'prepareDividendBatch',
  'proposeAuthorizedCapital',
]);

function withNoStore(res: Response) {
  res.headers.set('Cache-Control', 'private, no-store');
  return res;
}

export async function GET(request: Request) {
  const result = await getNidhiCustomerWorkspace(request.headers.get('x-branch-id') ?? undefined);
  if (result.status === 'unavailable') return withNoStore(fail('NIDHI_ROUTE_DISABLED', 404));
  if (result.status === 'denied') return withNoStore(fail('NIDHI_SCOPE_DENIED', 403));

  const certificateId = new URL(request.url).searchParams.get('certificateId');
  if (certificateId) {
    const id = nidhiReference.safeParse(certificateId);
    if (!id.success) return withNoStore(fail('NIDHI_SHARE_COMMAND_INVALID', 400));
    const cert = await prisma.nidhiShareCertificate.findFirst({
      where: {
        id: id.data,
        tenantId: result.staff.tenantId,
        appType: NIDHI_APP_TYPE,
        branchId: result.staff.branchId,
      },
    });
    if (!cert) return withNoStore(fail('NIDHI_SHARE_CERTIFICATE_NOT_FOUND', 404));
    const member = await prisma.nidhiMemberProfile.findFirst({
      where: {
        id: cert.memberProfileId,
        tenantId: result.staff.tenantId,
        appType: NIDHI_APP_TYPE,
        branchId: result.staff.branchId,
      },
      select: {
        memberNumber: true,
        customer: { select: { name: true, customerCode: true } },
      },
    });
    return withNoStore(ok({
      id: cert.id,
      serialNumber: cert.serialNumber,
      distinctiveFrom: cert.distinctiveFrom,
      distinctiveTo: cert.distinctiveTo,
      shareCount: cert.shareCount,
      templateVersion: cert.templateVersion,
      artifactHash: cert.artifactHash,
      status: cert.status,
      issuedAt: cert.issuedAt.toISOString().slice(0, 10),
      memberNumber: member?.memberNumber ?? '-',
      memberName: member?.customer.name ?? '-',
      customerCode: member?.customer.customerCode ?? '-',
    }));
  }

  return withNoStore(ok(await getNidhiCustomerSharesData(result.staff)));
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
  if (!parsed.success) return withNoStore(fail('NIDHI_SHARE_COMMAND_INVALID', 400));
  try {
    await assertNidhiCustomerMutationAllowed(result, parsed.data.command);
  } catch {
    return withNoStore(fail('NIDHI_DEMO_READ_ONLY', 403));
  }

  const input = parsed.data;
  const reviewer = result.workspace.financialAuthority.reviewer;
  if (!READ_COMMANDS.has(input.command)) {
    const expectedRole =
      MAKER_COMMANDS.has(input.command) ||
      (input.command === 'cancelOrRefundShareApplication' && !input.decisionId && !input.settlementLineId)
        ? 'maker'
        : 'checker';
    if (reviewer !== expectedRole) {
      return withNoStore(fail(expectedRole === 'maker' ? 'NIDHI_MAKER_AUTHORITY_REQUIRED' : 'NIDHI_CHECKER_AUTHORITY_REQUIRED', 403));
    }
  }

  try {
    const actor = result.staff;
    const { matrix } = buildSandboxLedgerMatrixSummary();

    if (input.command === 'proposeShareTerms') {
      const { command: _cmd, ...rest } = input;
      void _cmd;
      const terms = await proposeNidhiShareTerms(actor, rest);
      return withNoStore(ok({ id: terms.id, nominalValue: terms.nominalValue.toFixed(2) }));
    }
    if (input.command === 'approveShareTerms') {
      const terms = await approveNidhiShareTerms(actor, input.termsId, input.decisionId);
      return withNoStore(ok({ id: terms.id, approvedAt: terms.approvedAt }));
    }
    if (input.command === 'requestShares') {
      const { command: _cmd, ...rest } = input;
      void _cmd;
      const app = await requestNidhiShares(actor, rest);
      return withNoStore(ok({
        id: app.id,
        shareCount: app.shareCount,
        totalAmount: app.totalAmount.toFixed(2),
      }));
    }
    if (input.command === 'postShareSubscription') {
      const event = await postNidhiShareSubscription(
        actor,
        matrix,
        input.applicationId,
        input.businessDate,
        input.decisionId,
        input.settlementLineId,
      );
      return withNoStore(ok({ eventId: event.id }));
    }
    if (input.command === 'allotShares') {
      const allotment = await allotNidhiShares(
        actor,
        matrix,
        input.applicationId,
        input.businessDate,
        input.resolutionHash,
        input.decisionId,
      );
      return withNoStore(ok({
        id: allotment.id,
        certificateNo: allotment.certificateNo,
        range: `${allotment.distinctiveFrom}-${allotment.distinctiveTo}`,
      }));
    }
    if (input.command === 'issueShareCertificate') {
      const { command: _cmd, ...rest } = input;
      void _cmd;
      const cert = await issueOrReprintNidhiShareCertificate(actor, rest);
      return withNoStore(ok({ id: cert.id, serialNumber: cert.serialNumber, status: cert.status }));
    }
    if (input.command === 'executeShareTransfer') {
      const { command: _cmd, ...rest } = input;
      void _cmd;
      const transfer = await executeNidhiShareTransfer(actor, rest);
      return withNoStore(ok({ id: transfer.id, status: transfer.status }));
    }
    if (input.command === 'declareDividend') {
      const { command: _cmd, ...rest } = input;
      void _cmd;
      const decl = await declareNidhiDividend(actor, matrix, rest);
      return withNoStore(ok({ id: decl.id, status: decl.status, totalGross: decl.totalGross.toFixed(2) }));
    }
    if (input.command === 'quoteDividend') {
      const { command: _cmd, ...rest } = input;
      void _cmd;
      return withNoStore(ok(await quoteNidhiDividend(actor, rest)));
    }
    if (input.command === 'proposeAuthorizedCapital') {
      const { command: _cmd, ...rest } = input;
      void _cmd;
      return withNoStore(ok(await proposeAuthorizedCapitalCeiling(actor, rest)));
    }
    if (input.command === 'approveAuthorizedCapital') {
      return withNoStore(ok(await approveAuthorizedCapitalCeiling(actor, input.approvalId)));
    }
    if (input.command === 'cancelOrRefundShareApplication') {
      const { command: _cmd, ...rest } = input;
      void _cmd;
      return withNoStore(ok(await cancelOrRefundNidhiShareApplication(actor, matrix, rest)));
    }
    if (input.command === 'executeShareTransmissionOrRedemption') {
      const { command: _cmd, ...rest } = input;
      void _cmd;
      return withNoStore(ok(await executeNidhiShareTransmissionOrRedemption(actor, matrix, rest)));
    }
    const { command: _cmd, ...rest } = input;
    void _cmd;
    const batch = await createNidhiDividendPayoutBatch(actor, rest);
    return withNoStore(ok({ id: batch.id, batchKey: batch.batchKey, status: batch.status }));
  } catch (err) {
    const code = err instanceof Error ? err.message : 'NIDHI_SHARE_COMMAND_FAILED';
    return withNoStore(fail(code, code.startsWith('NIDHI_') ? 400 : 500));
  }
}
