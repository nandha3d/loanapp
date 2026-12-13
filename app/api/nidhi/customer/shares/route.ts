import { z } from 'zod';
import { fail, ok } from '@/lib/api/v1-envelope';
import prisma from '@/lib/db';
import { buildSandboxLedgerMatrixSummary } from '@/lib/nidhi/activation';
import { nidhiCount, nidhiEvidenceHash, nidhiMoney, nidhiReference } from '@/lib/nidhi/approvalIntent';
import { getNidhiCustomerSharesData } from '@/lib/nidhi/customerMembers';
import { assertNidhiCustomerMutationAllowed, getNidhiCustomerWorkspace } from '@/lib/nidhi/customerWorkspace';
import { approvedRequestKey, markWorkflowExecuted, resolveDecisionIdForOperation, resolveServerEvidenceHash, reviewWorkflowRequest, submitWorkflowRequest } from '@/lib/nidhi/workflowOrchestrator';
import { getNidhiCustomerProfile, NIDHI_APP_TYPE } from '@/lib/nidhi/edition';
import { confirmNidhiSyntheticStatement, previewNidhiSyntheticStatement, stageNidhiSyntheticStatement } from '@/lib/nidhi/banking/syntheticStatements';
import { formatBusinessDate } from '@/lib/businessTime';
import { shareSubscriptionReference } from '@/lib/nidhi/membership/shares';
import { createNidhiDividendPayoutBatch } from '@/lib/nidhi/membership/dividendPayouts';
import { approveNidhiShareTerms, proposeNidhiShareTerms, returnNidhiShareTerms, SHARE_PAYMENT_CONDITIONS } from '@/lib/nidhi/membership/members';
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
    minimumAdmissionShares: z.number().int().min(0).max(100000).optional(),
    minimumFdShares: nidhiCount,
    minimumRdShares: nidhiCount,
    minimumSavingsShares: nidhiCount.optional(),
    minimumAge: nidhiCount.max(120),
    sharePaymentCondition: z.enum(SHARE_PAYMENT_CONDITIONS).optional(),
    effectiveFrom: z.iso.date().optional(),
    changeSummary: z.string().trim().max(300).optional(),
    supersedesId: nidhiReference.optional(),
    isSyntheticTraining: z.boolean().optional(),
    evidenceHash: nidhiEvidenceHash.optional(),
    evidenceArtifactId: nidhiReference.optional(),
  }).strict(),
  z.object({
    command: z.literal('approveShareTerms'),
    termsId: nidhiReference,
    decisionId: nidhiReference.optional(),
    workflowRequestId: nidhiReference.optional(),
  }).strict(),
  z.object({
    command: z.literal('returnShareTerms'),
    termsId: nidhiReference,
    remarks: z.string().trim().min(8).max(300),
  }).strict(),
  z.object({
    command: z.literal('requestShares'),
    memberId: nidhiReference,
    shareCount: nidhiCount,
    idempotencyKey: nidhiReference,
    autoSubmitWorkflow: z.boolean().optional(),
    businessDate: z.iso.date().optional(),
  }).strict(),
  z.object({
    command: z.literal('submitShareCompliance'),
    applicationId: nidhiReference,
    phase: z.enum(['subscription', 'allotment']),
    businessDate: z.iso.date(),
    evidenceArtifactId: nidhiReference.optional(),
  }).strict(),
  z.object({
    command: z.literal('recordSyntheticSharePayment'),
    applicationId: nidhiReference,
    bankAccountId: nidhiReference.optional(),
    businessDate: z.iso.date(),
    receiptNote: z.string().trim().max(255).optional(),
  }).strict(),
  z.object({
    command: z.literal('confirmAndPostShareSubscription'),
    applicationId: nidhiReference,
    businessDate: z.iso.date(),
    settlementLineId: nidhiReference.optional(),
    statementId: nidhiReference.optional(),
    fileHash: nidhiEvidenceHash.optional(),
    workflowRequestId: nidhiReference.optional(),
    decisionId: nidhiReference.optional(),
    approveWorkflow: z.boolean().optional(),
    notes: z.string().trim().max(300).optional(),
  }).strict(),
  z.object({
    command: z.literal('approveAndAllotShares'),
    applicationId: nidhiReference,
    businessDate: z.iso.date(),
    workflowRequestId: nidhiReference.optional(),
    decisionId: nidhiReference.optional(),
    approveWorkflow: z.boolean().optional(),
    autoIssueCertificate: z.boolean().optional(),
    notes: z.string().trim().max(300).optional(),
  }).strict(),
  z.object({
    command: z.literal('postShareSubscription'),
    applicationId: nidhiReference,
    businessDate: z.iso.date(),
    decisionId: nidhiReference.optional(),
    workflowRequestId: nidhiReference.optional(),
    settlementLineId: nidhiReference,
  }).strict(),
  z.object({
    command: z.literal('allotShares'),
    applicationId: nidhiReference,
    businessDate: z.iso.date(),
    resolutionHash: nidhiEvidenceHash.optional(),
    evidenceArtifactId: nidhiReference.optional(),
    decisionId: nidhiReference.optional(),
    workflowRequestId: nidhiReference.optional(),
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
    requestKey: nidhiReference.optional(),
    fromMemberId: nidhiReference,
    toMemberId: nidhiReference,
    shares: nidhiCount,
    reason: z.string().trim().min(2).max(255),
    decisionId: nidhiReference.optional(),
    workflowRequestId: nidhiReference.optional(),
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
    evidenceHash: nidhiEvidenceHash.optional(),
    evidenceArtifactId: nidhiReference.optional(),
    termsDecisionId: nidhiReference.optional(),
    decisionId: nidhiReference.optional(),
    workflowRequestId: nidhiReference.optional(),
  }).strict(),
  z.object({
    command: z.literal('prepareDividendBatch'),
    declarationId: nidhiReference,
    memberProfileId: nidhiReference,
    batchKey: nidhiReference,
    businessDate: z.iso.date(),
    taxAmount: nidhiMoney,
    evidenceHash: nidhiEvidenceHash.optional(),
    evidenceArtifactId: nidhiReference.optional(),
  }).strict(),
  z.object({
    command: z.literal('proposeAuthorizedCapital'),
    ...authorizedCapitalCeilingSchema.shape,
    evidenceHash: nidhiEvidenceHash.optional(),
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
    evidenceHash: nidhiEvidenceHash.optional(),
    evidenceArtifactId: nidhiReference.optional(),
    decisionId: nidhiReference.optional(),
    workflowRequestId: nidhiReference.optional(),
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
    evidenceHash: nidhiEvidenceHash.optional(),
    evidenceArtifactId: nidhiReference.optional(),
    legalApprovalRef: nidhiReference,
    reason: z.string().trim().min(3).max(255),
    decisionId: nidhiReference.optional(),
    workflowRequestId: nidhiReference.optional(),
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
    evidenceHash: nidhiEvidenceHash.optional(),
  }).strict(),
]);

const READ_COMMANDS = new Set(['quoteDividend']);
const MAKER_COMMANDS = new Set([
  'proposeShareTerms',
  'requestShares',
  'submitShareCompliance',
  'recordSyntheticSharePayment',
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
      const { command: _cmd, evidenceArtifactId, evidenceHash: rawHash, ...rest } = input;
      void _cmd;
      const evidenceHash = await resolveServerEvidenceHash(actor, { evidenceHash: rawHash, evidenceArtifactId, fallbackPayload: rest });
      const terms = await proposeNidhiShareTerms(actor, { ...rest, evidenceHash });
      return withNoStore(ok({ id: terms.id, revisionNumber: terms.revisionNumber, nominalValue: terms.nominalValue.toFixed(2) }));
    }
    if (input.command === 'returnShareTerms') {
      const returned = await returnNidhiShareTerms(actor, input.termsId, input.remarks);
      return withNoStore(ok({ id: returned.id, returnedAt: returned.returnedAt }));
    }
    if (input.command === 'approveShareTerms') {
      const decisionId = await resolveDecisionIdForOperation(actor, {
        decisionId: input.decisionId,
        workflowRequestId: input.workflowRequestId,
        operationKind: 'approveShareTerms',
        subjectRef: input.termsId,
      });
      const terms = await approveNidhiShareTerms(actor, input.termsId, decisionId);
      await markWorkflowExecuted(actor, {
        requestId: input.workflowRequestId,
        policyDecisionId: decisionId,
        operationKind: 'approveShareTerms',
        subjectRef: input.termsId,
      });
      return withNoStore(ok({ id: terms.id, approvedAt: terms.approvedAt }));
    }
    if (input.command === 'requestShares') {
      const app = await requestNidhiShares(actor, {
        memberId: input.memberId,
        shareCount: input.shareCount,
        idempotencyKey: input.idempotencyKey,
      });
      let workflow: { id: string; stage: string } | null = null;
      if (input.autoSubmitWorkflow) {
        const memberRow = await prisma.nidhiMemberProfile.findFirst({
          where: { id: app.memberProfileId, tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, branchId: actor.branchId },
          select: { memberNumber: true, customer: { select: { name: true } } },
        });
        const businessDate = input.businessDate ?? formatBusinessDate(new Date());
        const wf = await submitWorkflowRequest(actor, {
          target: { kind: 'shareSubscription', applicationId: app.id, businessDate },
          businessRef: memberRow?.memberNumber ?? app.memberProfileId,
          subjectLabel: `${memberRow?.customer.name ?? app.memberProfileId} · ${app.shareCount} shares`,
          memberName: memberRow?.customer.name,
          amount: app.totalAmount.toFixed(2),
          reason: `Share purchase request for ${app.shareCount} equity shares`,
          idempotencyKey: `share-sub-${app.id}-${businessDate}`,
        });
        workflow = { id: wf.id, stage: wf.stage };
      }
      return withNoStore(ok({
        id: app.id,
        shareCount: app.shareCount,
        totalAmount: app.totalAmount.toFixed(2),
        workflow,
      }));
    }
    if (input.command === 'submitShareCompliance') {
      const app = await prisma.nidhiShareApplication.findFirst({
        where: { id: input.applicationId, tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, branchId: actor.branchId },
        select: {
          id: true,
          shareCount: true,
          totalAmount: true,
          subscriptionEventId: true,
          allotment: { select: { id: true } },
          memberProfile: { select: { memberNumber: true, customer: { select: { name: true } } } },
        },
      });
      if (!app) return withNoStore(fail('NIDHI_SHARE_APPLICATION_NOT_FOUND', 404));
      if (input.phase === 'allotment' && !app.subscriptionEventId) {
        return withNoStore(fail('NIDHI_SHARE_SUBSCRIPTION_REQUIRED', 400));
      }
      if (app.allotment) {
        return withNoStore(fail('NIDHI_SHARE_ALREADY_ALLOTTED', 409));
      }
      const target =
        input.phase === 'subscription'
          ? { kind: 'shareSubscription' as const, applicationId: app.id, businessDate: input.businessDate }
          : { kind: 'shareAllotment' as const, applicationId: app.id, businessDate: input.businessDate };
      const wf = await submitWorkflowRequest(actor, {
        target,
        businessRef: app.memberProfile.memberNumber,
        subjectLabel: `${app.memberProfile.customer.name} · ${app.shareCount} shares`,
        memberName: app.memberProfile.customer.name,
        amount: app.totalAmount.toFixed(2),
        reason: input.phase === 'subscription'
          ? `Share subscription compliance review (${app.shareCount} shares)`
          : `Share allotment & register entry compliance review (${app.shareCount} shares)`,
        evidenceArtifactIds: input.evidenceArtifactId ? [input.evidenceArtifactId] : undefined,
        idempotencyKey: `share-${input.phase}-${app.id}-${input.businessDate}`,
      });
      return withNoStore(ok({ workflowId: wf.id, stage: wf.stage }));
    }
    if (input.command === 'recordSyntheticSharePayment') {
      if (profile.environment !== 'sandbox' || process.env.NODE_ENV === 'production') {
        return withNoStore(fail('NIDHI_PRODUCTION_EXECUTION_DISABLED', 403));
      }
      const scope = { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, branchId: actor.branchId };
      const app = await prisma.nidhiShareApplication.findFirst({
        where: { id: input.applicationId, ...scope },
        select: { id: true, totalAmount: true, subscriptionEventId: true },
      });
      if (!app) return withNoStore(fail('NIDHI_SHARE_APPLICATION_NOT_FOUND', 404));
      if (app.subscriptionEventId) return withNoStore(fail('NIDHI_SHARE_ALREADY_FUNDED', 409));

      const fundingRef = shareSubscriptionReference(app.id);
      const dupLine = await prisma.bankStatementLine.findFirst({
        where: {
          reference: fundingRef,
          statement: { bankAccount: scope },
        },
        select: { id: true, status: true },
      });
      if (dupLine) return withNoStore(fail('NIDHI_SHARE_PAYMENT_DUPLICATE', 409));

      const day = input.businessDate;
      const dayUtc = new Date(`${day}T00:00:00.000Z`);
      let bankAccount = input.bankAccountId
        ? await prisma.bankAccount.findFirst({ where: { id: input.bankAccountId, ...scope, isActive: true }, select: { id: true, name: true } })
        : await prisma.bankAccount.findFirst({ where: { ...scope, isActive: true }, orderBy: { createdAt: 'asc' }, select: { id: true, name: true } });

      if (bankAccount) {
        const overlapping = await prisma.bankStatement.findFirst({
          where: { bankAccountId: bankAccount.id, statementFrom: { lte: dayUtc }, statementTo: { gte: dayUtc } },
          select: { id: true },
        });
        if (overlapping) bankAccount = null;
      }
      if (!bankAccount) {
        const bankCoa = await prisma.account.findFirst({
          where: { tenantId: actor.tenantId, code: '1201', deletedAt: null },
          select: { id: true },
        });
        if (!bankCoa) return withNoStore(fail('NIDHI_BANK_ACCOUNT_NOT_FOUND', 400));
        const suffix = app.id.slice(-8).toUpperCase();
        bankAccount = await prisma.bankAccount.create({
          data: {
            ...scope,
            name: `Sandbox Share Clearing ${suffix}`,
            bankName: 'Sandbox Clearing Bank',
            accountNo: `9912${suffix}`.slice(0, 40),
            ledgerAccountId: bankCoa.id,
            openingBalance: '0.00',
            openingAsOf: dayUtc,
          },
          select: { id: true, name: true },
        });
      }

      const amount = app.totalAmount.toFixed(2);
      const statementInput = {
        bankAccountId: bankAccount.id,
        from: day,
        to: day,
        openingBalance: '0.00',
        closingBalance: amount,
        csv: `date,reference,debit,credit\n${day},${fundingRef},0.00,${amount}`,
      };
      const preview = await previewNidhiSyntheticStatement(actor, statementInput);
      const staged = await stageNidhiSyntheticStatement(actor, statementInput, preview.fileHash);
      await prisma.auditLog.create({
        data: {
          tenantId: actor.tenantId,
          userId: actor.userId,
          action: 'nidhi_synthetic_share_payment_recorded',
          entityType: 'nidhi_share_application',
          entityId: app.id,
          newValue: JSON.stringify({
            statementId: staged.id,
            bankAccountId: bankAccount.id,
            reference: fundingRef,
            amount,
            note: input.receiptNote ?? 'Synthetic sandbox payment simulated',
          }),
        },
      });
      return withNoStore(ok({ statementId: staged.id, fileHash: staged.fileHash, amount, bankAccountName: bankAccount.name }));
    }
    if (input.command === 'confirmAndPostShareSubscription') {
      const scope = { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, branchId: actor.branchId };
      const app = await prisma.nidhiShareApplication.findFirst({
        where: { id: input.applicationId, ...scope },
        select: { id: true, totalAmount: true, subscriptionEventId: true },
      });
      if (!app) return withNoStore(fail('NIDHI_SHARE_APPLICATION_NOT_FOUND', 404));
      if (app.subscriptionEventId) return withNoStore(fail('NIDHI_SHARE_ALREADY_FUNDED', 409));

      const wf = input.workflowRequestId
        ? await prisma.nidhiWorkflowRequest.findFirst({ where: { id: input.workflowRequestId, ...scope } })
        : await prisma.nidhiWorkflowRequest.findFirst({
            where: { ...scope, operationKind: 'shareSubscription', subjectRef: app.id, stage: { notIn: ['CANCELLED', 'EXPIRED'] } },
            orderBy: [{ revision: 'desc' }, { updatedAt: 'desc' }],
          });
      if (input.approveWorkflow && wf && ['SUBMITTED', 'IN_REVIEW'].includes(wf.stage)) {
        await reviewWorkflowRequest(actor, {
          requestId: wf.id,
          expectedRevision: wf.revision,
          action: 'APPROVE',
          notes: input.notes?.trim() && input.notes.trim().length >= 8
            ? input.notes.trim()
            : 'Reviewed share subscription compliance and bank payment evidence.',
        });
      }
      if (input.statementId && input.fileHash) {
        if (profile.environment !== 'sandbox' || process.env.NODE_ENV === 'production') {
          return withNoStore(fail('NIDHI_PRODUCTION_EXECUTION_DISABLED', 403));
        }
        await confirmNidhiSyntheticStatement(actor, input.statementId, input.fileHash);
      }

      const fundingRef = shareSubscriptionReference(app.id);
      const expectedAmt = app.totalAmount.toFixed(2);
      const matchedLine = input.settlementLineId
        ? await prisma.bankStatementLine.findFirst({
            where: { id: input.settlementLineId, statement: { bankAccount: scope, status: 'imported' } },
            select: { id: true, reference: true, credit: true, debit: true, status: true, matchedJournalLineId: true },
          })
        : await prisma.bankStatementLine.findFirst({
            where: {
              reference: fundingRef,
              credit: { gt: 0 },
              status: 'unmatched',
              matchedJournalLineId: null,
              statement: { bankAccount: scope, status: 'imported' },
            },
            select: { id: true, reference: true, credit: true, debit: true, status: true, matchedJournalLineId: true },
          });

      if (!matchedLine || !matchedLine.credit.gt(0) || matchedLine.debit.gt(0) || matchedLine.status !== 'unmatched' || matchedLine.matchedJournalLineId) {
        return withNoStore(fail('NIDHI_SHARE_PAYMENT_REQUIRED', 400));
      }
      if (matchedLine.credit.toFixed(2) !== expectedAmt) {
        return withNoStore(fail('NIDHI_BANK_AMOUNT_MISMATCH', 400));
      }

      const resolvedWfId = input.workflowRequestId ?? wf?.id;
      const decisionId = await resolveDecisionIdForOperation(actor, {
        decisionId: input.decisionId,
        workflowRequestId: resolvedWfId,
        operationKind: 'shareSubscription',
        expectedTarget: { applicationId: app.id },
      });
      const event = await postNidhiShareSubscription(actor, matrix, app.id, input.businessDate, decisionId, matchedLine.id);
      await markWorkflowExecuted(actor, {
        requestId: resolvedWfId,
        policyDecisionId: decisionId,
        operationKind: 'shareSubscription',
        subjectRef: app.id,
        financialEventId: event.id,
      });
      return withNoStore(ok({ eventId: event.id, nextAction: 'SUBMIT_ALLOTMENT' }));
    }
    if (input.command === 'approveAndAllotShares') {
      const scope = { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, branchId: actor.branchId };
      const wf = input.workflowRequestId
        ? await prisma.nidhiWorkflowRequest.findFirst({ where: { id: input.workflowRequestId, ...scope } })
        : await prisma.nidhiWorkflowRequest.findFirst({
            where: { ...scope, operationKind: 'shareAllotment', subjectRef: input.applicationId, stage: { notIn: ['CANCELLED', 'EXPIRED'] } },
            orderBy: [{ revision: 'desc' }, { updatedAt: 'desc' }],
          });
      if (input.approveWorkflow && wf && ['SUBMITTED', 'IN_REVIEW'].includes(wf.stage)) {
        await reviewWorkflowRequest(actor, {
          requestId: wf.id,
          expectedRevision: wf.revision,
          action: 'APPROVE',
          notes: input.notes?.trim() && input.notes.trim().length >= 8
            ? input.notes.trim()
            : 'Verified settled payment and approved share allotment.',
        });
      }
      const resolvedWfId = input.workflowRequestId ?? wf?.id;
      const resolutionHash = await resolveServerEvidenceHash(actor, {
        fallbackPayload: { applicationId: input.applicationId, businessDate: input.businessDate },
      });
      const decisionId = await resolveDecisionIdForOperation(actor, {
        decisionId: input.decisionId,
        workflowRequestId: resolvedWfId,
        operationKind: 'shareAllotment',
        expectedTarget: { applicationId: input.applicationId },
      });
      const allotment = await allotNidhiShares(actor, matrix, input.applicationId, input.businessDate, resolutionHash, decisionId);
      await markWorkflowExecuted(actor, {
        requestId: resolvedWfId,
        policyDecisionId: decisionId,
        operationKind: 'shareAllotment',
        subjectRef: input.applicationId,
      });
      let certificateSerial: string | null = null;
      if (input.autoIssueCertificate !== false) {
        const existingCert = await prisma.nidhiShareCertificate.findFirst({
          where: { ...scope, allotmentId: allotment.id, status: 'ACTIVE' },
          select: { serialNumber: true },
        });
        if (existingCert) {
          certificateSerial = existingCert.serialNumber;
        } else {
          const cert = await issueOrReprintNidhiShareCertificate(actor, {
            allotmentId: allotment.id,
            serialNumber: `CERT-${allotment.certificateNo}`,
            templateVersion: 'v1',
          });
          certificateSerial = cert.serialNumber;
        }
      }
      return withNoStore(ok({
        id: allotment.id,
        certificateNo: allotment.certificateNo,
        certificateSerial,
        range: `${allotment.distinctiveFrom}-${allotment.distinctiveTo}`,
      }));
    }
    if (input.command === 'postShareSubscription') {
      const decisionId = await resolveDecisionIdForOperation(actor, {
        decisionId: input.decisionId,
        workflowRequestId: input.workflowRequestId,
        operationKind: 'shareSubscription',
        expectedTarget: { applicationId: input.applicationId },
      });
      const event = await postNidhiShareSubscription(
        actor,
        matrix,
        input.applicationId,
        input.businessDate,
        decisionId,
        input.settlementLineId,
      );
      await markWorkflowExecuted(actor, {
        requestId: input.workflowRequestId,
        policyDecisionId: decisionId,
        operationKind: 'shareSubscription',
        subjectRef: input.applicationId,
        financialEventId: event.id,
      });
      return withNoStore(ok({ eventId: event.id }));
    }
    if (input.command === 'allotShares') {
      const resolutionHash = await resolveServerEvidenceHash(actor, {
        evidenceHash: input.resolutionHash,
        evidenceArtifactId: input.evidenceArtifactId,
        fallbackPayload: { applicationId: input.applicationId, businessDate: input.businessDate },
      });
      const decisionId = await resolveDecisionIdForOperation(actor, {
        decisionId: input.decisionId,
        workflowRequestId: input.workflowRequestId,
        operationKind: 'shareAllotment',
        expectedTarget: { applicationId: input.applicationId },
      });
      const allotment = await allotNidhiShares(
        actor,
        matrix,
        input.applicationId,
        input.businessDate,
        resolutionHash,
        decisionId,
      );
      await markWorkflowExecuted(actor, {
        requestId: input.workflowRequestId,
        policyDecisionId: decisionId,
        operationKind: 'shareAllotment',
        subjectRef: input.applicationId,
      });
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
      const { command: _cmd, decisionId: rawDecisionId, workflowRequestId, ...rest } = input;
      void _cmd;
      const decisionId = await resolveDecisionIdForOperation(actor, {
        decisionId: rawDecisionId,
        workflowRequestId,
        operationKind: 'transferShares',
        subjectRef: rest.fromMemberId,
        expectedTarget: { requestKey: rest.requestKey, toMemberId: rest.toMemberId, shares: rest.shares },
      });
      const requestKey = await approvedRequestKey(actor, decisionId, rest.requestKey);
      const transfer = await executeNidhiShareTransfer(actor, { ...rest, requestKey, decisionId });
      await markWorkflowExecuted(actor, {
        requestId: workflowRequestId,
        policyDecisionId: decisionId,
        operationKind: 'transferShares',
        subjectRef: rest.fromMemberId,
      });
      return withNoStore(ok({ id: transfer.id, status: transfer.status }));
    }
    if (input.command === 'declareDividend') {
      const { command: _cmd, evidenceArtifactId, evidenceHash: rawHash, termsDecisionId: rawTermsDec, decisionId: rawDec, workflowRequestId, ...rest } = input;
      void _cmd;
      const evidenceHash = await resolveServerEvidenceHash(actor, { evidenceHash: rawHash, evidenceArtifactId, fallbackPayload: rest });
      const decisionId = await resolveDecisionIdForOperation(actor, {
        decisionId: rawDec,
        workflowRequestId,
        operationKind: 'declareDividend',
        subjectRef: rest.resolutionRef,
      });
      const termsDecisionId = rawTermsDec?.trim() || decisionId;
      const decl = await declareNidhiDividend(actor, matrix, { ...rest, evidenceHash, termsDecisionId, decisionId });
      await markWorkflowExecuted(actor, {
        requestId: workflowRequestId,
        policyDecisionId: decisionId,
        operationKind: 'declareDividend',
        subjectRef: rest.resolutionRef,
      });
      return withNoStore(ok({ id: decl.id, status: decl.status, totalGross: decl.totalGross.toFixed(2) }));
    }
    if (input.command === 'quoteDividend') {
      const { command: _cmd, evidenceHash: rawHash, ...rest } = input;
      void _cmd;
      const evidenceHash = await resolveServerEvidenceHash(actor, { evidenceHash: rawHash, fallbackPayload: rest });
      return withNoStore(ok(await quoteNidhiDividend(actor, { ...rest, evidenceHash })));
    }
    if (input.command === 'proposeAuthorizedCapital') {
      const { command: _cmd, evidenceHash: rawHash, ...rest } = input;
      void _cmd;
      const evidenceHash = await resolveServerEvidenceHash(actor, { evidenceHash: rawHash, fallbackPayload: rest });
      return withNoStore(ok(await proposeAuthorizedCapitalCeiling(actor, { ...rest, evidenceHash })));
    }
    if (input.command === 'approveAuthorizedCapital') {
      return withNoStore(ok(await approveAuthorizedCapitalCeiling(actor, input.approvalId)));
    }
    if (input.command === 'cancelOrRefundShareApplication') {
      const { command: _cmd, evidenceArtifactId, evidenceHash: rawHash, ...rest } = input;
      void _cmd;
      const evidenceHash = await resolveServerEvidenceHash(actor, { evidenceHash: rawHash, evidenceArtifactId, fallbackPayload: rest });
      return withNoStore(ok(await cancelOrRefundNidhiShareApplication(actor, matrix, { ...rest, evidenceHash })));
    }
    if (input.command === 'executeShareTransmissionOrRedemption') {
      const { command: _cmd, evidenceArtifactId, evidenceHash: rawHash, ...rest } = input;
      void _cmd;
      const evidenceHash = await resolveServerEvidenceHash(actor, { evidenceHash: rawHash, evidenceArtifactId, fallbackPayload: rest });
      return withNoStore(ok(await executeNidhiShareTransmissionOrRedemption(actor, matrix, { ...rest, evidenceHash })));
    }
    const { command: _cmd, evidenceArtifactId, evidenceHash: rawHash, ...rest } = input;
    void _cmd;
    const evidenceHash = await resolveServerEvidenceHash(actor, { evidenceHash: rawHash, evidenceArtifactId, fallbackPayload: rest });
    const batch = await createNidhiDividendPayoutBatch(actor, { ...rest, evidenceHash });
    return withNoStore(ok({ id: batch.id, batchKey: batch.batchKey, status: batch.status }));
  } catch (err) {
    const code = err instanceof Error ? err.message : 'NIDHI_SHARE_COMMAND_FAILED';
    return withNoStore(fail(code, code.startsWith('NIDHI_') ? 400 : 500));
  }
}
