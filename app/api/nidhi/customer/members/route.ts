import { getMemberAccountStatement, memberStatementInput } from '@/lib/nidhi/memberPortalStatements';
import { buildNidhiReportFilename } from '@/lib/nidhi/reportFilename';
import { buildCsvDownloadResponse, buildPdfFromCsvResponse } from '@/lib/nidhi/reportResponse';
import prisma from '@/lib/db';
import { onboardingEnabled } from '@/lib/nidhi/membership/onboardingPolicy';
import { getOnboardingResponse, postOnboardingResponse } from './onboardingHandlers';
import { z } from 'zod';
import { fail, ok } from '@/lib/api/v1-envelope';
import { nidhiEvidenceHash, nidhiReference } from '@/lib/nidhi/approvalIntent';
import {
  createNidhiCandidateCustomer,
  getNidhiCustomerMemberDetail,
  getNidhiCustomerMembersData,
  resolveMemberDuplicate,
  reviewMemberKyc,
  screenMemberDuplicates,
  submitCandidateForKycReview,
} from '@/lib/nidhi/customerMembers';
import { assertNidhiCustomerMutationAllowed, getNidhiCustomerWorkspace } from '@/lib/nidhi/customerWorkspace';
import { getNidhiCustomerProfile } from '@/lib/nidhi/edition';
import { approveNidhiMembership, readNidhiKycEvidence, submitNidhiMembership, uploadNidhiKycEvidence } from '@/lib/nidhi/membership/members';
import { nomineeProofProposalSchema, proposeNidhiNomineesWithProof, verifyNidhiNominees } from '@/lib/nidhi/membership/nominees';
import { readNomineeProof } from '@/lib/nidhi/membership/nomineeProof';
import { getMemberWorkspace } from '@/lib/nidhi/membership/memberWorkspace';
import {
  getNomineeWorkspace,
  linkExistingNomineeEvidenceSchema,
  readNomineeWorkspaceEvidence,
  reuseExistingNomineeEvidence,
  reviewNomineeRevision,
  reviewNomineeRevisionSchema,
  saveNomineeDraft,
  saveNomineeDraftSchema,
  submitNomineeRevision,
  submitNomineeRevisionSchema,
  uploadNomineeEvidence,
  uploadNomineeEvidenceMetaSchema,
} from '@/lib/nidhi/membership/nomineeWorkspace';
import { executeNidhiMemberExit } from '@/lib/nidhi/membership/shareLifecycle';
import { approvedRequestDetails, markWorkflowExecuted, resolveDecisionIdForOperation, resolveServerEvidenceHash } from '@/lib/nidhi/workflowOrchestrator';
import { NIDHI_EVIDENCE_MAX_BYTES } from '@/lib/nidhi/regulatoryDocRules';

const commandSchema = z.discriminatedUnion('command', [
  z.object({
    command: z.literal('getMemberDetail'),
    memberId: nidhiReference,
  }).strict(),
  z.object({
    command: z.literal('submitMembership'),
    customerId: nidhiReference,
    memberNumber: nidhiReference,
    legacyMemberId: z.string().trim().min(1).max(191).optional(),
    dateOfBirth: z.iso.date(),
    introducerMemberId: nidhiReference.optional(),
    evidenceHash: nidhiEvidenceHash.optional(),
    evidenceArtifactId: nidhiReference.optional(),
  }).strict(),
  z.object({
    command: z.literal('approveMembership'),
    memberId: nidhiReference,
    decisionId: nidhiReference.optional(),
    workflowRequestId: nidhiReference.optional(),
  }).strict(),
  z.object({
    command: z.literal('verifyNominees'),
    memberProfileId: nidhiReference,
    revision: nidhiReference,
    decisionId: nidhiReference.optional(),
    workflowRequestId: nidhiReference.optional(),
  }).strict(),
  z.object({
    command: z.literal('executeMemberExit'),
    memberProfileId: nidhiReference,
    requestKey: nidhiReference.optional(),
    exitType: z.enum(['VOLUNTARY_EXIT', 'DECEASED_TRANSMISSION']),
    claimantName: z.string().trim().min(2).max(191).optional(),
    claimantRelation: z.string().trim().min(2).max(64).optional(),
    legalApprovalRef: nidhiReference.optional(),
    claimantVerified: z.boolean().optional(),
    evidenceHash: nidhiEvidenceHash.optional(),
    evidenceArtifactId: nidhiReference.optional(),
    decisionId: nidhiReference.optional(),
    workflowRequestId: nidhiReference.optional(),
  }).strict(),
  z.object({
    command: z.literal('createCandidateCustomer'),
    name: z.string().trim().min(2).max(120),
    phone: z.string().trim().regex(/^[0-9]{10,15}$/),
    pan: z.string().trim().max(16).optional(),
    aadharLast4: z.string().trim().regex(/^\d{4}$/).optional(),
    dateOfBirth: z.iso.date(),
    applicantType: z.string().trim().min(2).max(40),
    address: z.string().trim().max(255).optional(),
    city: z.string().trim().max(100).optional(),
    state: z.string().trim().max(100).optional(),
    pincode: z.string().trim().max(12).optional(),
  }).strict(),
  z.object({
    command: z.literal('screenMemberDuplicates'),
    customerId: nidhiReference,
  }).strict(),
  z.object({
    command: z.literal('resolveMemberDuplicate'),
    customerId: nidhiReference,
    candidateId: nidhiReference,
    resolution: z.enum(['NOT_DUPLICATE', 'REJECT_DUPLICATE']),
    reason: z.string().trim().min(3).max(300),
  }).strict(),
  z.object({
    command: z.literal('reviewMemberKyc'),
    customerId: nidhiReference,
    documentType: z.string().trim().min(2).max(40),
    documentNumber: z.string().trim().min(4).max(40),
    expiryDate: z.iso.date().optional(),
    status: z.enum(['verified', 'returned', 'rejected']),
    remarks: z.string().trim().min(3).max(300),
  }).strict(),
  z.object({
    command: z.literal('submitCandidateForKycReview'),
    customerId: nidhiReference,
  }).strict(),
  saveNomineeDraftSchema.extend({ command: z.literal('saveNomineeDraft') }).strict(),
  linkExistingNomineeEvidenceSchema.extend({ command: z.literal('reuseExistingNomineeEvidence') }).strict(),
  submitNomineeRevisionSchema.extend({ command: z.literal('submitNomineeRevision') }).strict(),
  reviewNomineeRevisionSchema.extend({ command: z.literal('reviewNomineeRevision') }).strict(),
]);

const MAKER_COMMANDS = new Set([
  'submitMembership',
  'createCandidateCustomer',
  'submitCandidateForKycReview',
  'saveNomineeDraft',
  'reuseExistingNomineeEvidence',
  'submitNomineeRevision',
]);
const CHECKER_COMMANDS = new Set([
  'approveMembership',
  'verifyNominees',
  'executeMemberExit',
  'resolveMemberDuplicate',
  'reviewMemberKyc',
  'reviewNomineeRevision',
]);

function withNoStore(res: Response) {
  res.headers.set('Cache-Control', 'private, no-store');
  return res;
}

async function readNomineeMultipart(request: Request, contentType: string) {
  // Keep the full multipart request within the proxy's body limit.
  const limit = NIDHI_EVIDENCE_MAX_BYTES;
  if (Number(request.headers.get('content-length')) > limit) throw new Error('NIDHI_NOMINEE_PROOF_SIZE_INVALID');
  if (!request.body) throw new Error('NIDHI_NOMINEE_PROOF_REQUIRED');
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new Error('NIDHI_NOMINEE_PROOF_SIZE_INVALID');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const form = await new Response(new Uint8Array(Buffer.concat(chunks, size)), {
    headers: { 'Content-Type': contentType },
  }).formData();
  const proposals = form.getAll('proposal');
  const proofs = form.getAll('proof');
  const [proof] = proofs;
  if (!(proof instanceof File) || proofs.length !== 1) {
    throw new Error('NIDHI_NOMINEE_PROOF_REQUIRED');
  }
  const kind = form.get('kind');
  if (kind === 'kyc') {
    const customerId = nidhiReference.parse(form.get('customerId'));
    const revision = z.string().trim().min(1).max(64).parse(form.get('revision'));
    return {
      kind: 'kyc' as const,
      customerId,
      revision,
      content: Buffer.from(await proof.arrayBuffer()),
      mimeType: proof.type,
    };
  }
  if (kind === 'nomineeWorkspace') {
    const metaRaw = form.get('meta');
    if (typeof metaRaw !== 'string') throw new Error('NIDHI_NOMINEE_PROOF_REQUIRED');
    return {
      kind: 'nomineeWorkspace' as const,
      meta: uploadNomineeEvidenceMetaSchema.parse(JSON.parse(metaRaw)),
      fileName: proof.name || 'supporting-document.pdf',
      content: Buffer.from(await proof.arrayBuffer()),
      mimeType: proof.type,
    };
  }
  const [payload] = proposals;
  if (typeof payload !== 'string' || proposals.length !== 1) {
    throw new Error('NIDHI_NOMINEE_PROOF_REQUIRED');
  }
  return {
    kind: 'nominee' as const,
    proposal: nomineeProofProposalSchema.parse(JSON.parse(payload)),
    content: Buffer.from(await proof.arrayBuffer()),
    mimeType: proof.type,
  };
}

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const result = await getNidhiCustomerWorkspace(request.headers.get('x-branch-id') ?? query.get('branch') ?? undefined);
  if (result.status === 'unavailable') return withNoStore(fail('NIDHI_ROUTE_DISABLED', 404));
  if (result.status === 'denied') return withNoStore(fail('NIDHI_SCOPE_DENIED', 403));

  const params = new URL(request.url).searchParams;
  if (params.get('onboarding') === '1') return getOnboardingResponse(request, result);
  if (params.get('exitContext') === '1') {
    const memberId = nidhiReference.safeParse(params.get('memberId'));
    if (!memberId.success) return withNoStore(fail('NIDHI_MEMBER_COMMAND_INVALID', 400));
    if (!result.workspace.financialAuthority.reviewer) return withNoStore(fail('NIDHI_POLICY_AUTHORITY_DENIED', 403));
    try {
      const ws = await getMemberWorkspace(result.staff, memberId.data);
      return withNoStore(ok({
        id: ws.id,
        name: ws.name,
        memberNumber: ws.memberNumber,
        membershipStatus: ws.membershipStatus,
        netShareCount: ws.netShareCount,
        depositPrincipal: ws.totals.depositPrincipal,
        loanOutstanding: ws.totals.loanOutstanding,
        liens: ws.liens,
        exits: ws.exits.map((entry) => ({
          id: entry.id,
          requestKey: entry.requestKey,
          status: entry.status,
          createdAt: entry.createdAt.toISOString(),
        })),
      }));
    } catch (error) {
      const code = error instanceof Error ? error.message : 'NIDHI_MEMBER_NOT_FOUND';
      return withNoStore(fail(code, code === 'NIDHI_MEMBER_NOT_FOUND' ? 404 : 400));
    }
  }
  if (params.get('nomineeWorkspace') === '1') {
    const memberId = nidhiReference.safeParse(params.get('memberId'));
    if (!memberId.success) return withNoStore(fail('NIDHI_MEMBER_COMMAND_INVALID', 400));
    try {
      return withNoStore(ok(await getNomineeWorkspace(result.staff, memberId.data)));
    } catch (error) {
      const code = error instanceof Error ? error.message : 'NIDHI_NOMINEE_WORKSPACE_FAILED';
      return withNoStore(fail(code, code === 'NIDHI_MEMBER_NOT_FOUND' ? 404 : 400));
    }
  }
  if (params.get('nomineeEvidence') === '1') {
    const memberId = nidhiReference.safeParse(params.get('memberId'));
    const linkId = nidhiReference.safeParse(params.get('linkId'));
    if (!memberId.success || !linkId.success) return withNoStore(fail('NIDHI_MEMBER_COMMAND_INVALID', 400));
    if (!result.workspace.financialAuthority.reviewer) return withNoStore(fail('NIDHI_POLICY_AUTHORITY_DENIED', 403));
    try {
      const { content, mimeType, fileName } = await readNomineeWorkspaceEvidence(result.staff, memberId.data, linkId.data);
      const disp = params.get('download') === '1' ? 'attachment' : 'inline';
      const safeName = fileName.replace(/["\r\n]/g, '_');
      return withNoStore(new Response(new Uint8Array(content), {
        headers: {
          'Content-Type': mimeType,
          'Content-Disposition': `${disp}; filename="${safeName}"`,
          'X-Content-Type-Options': 'nosniff',
        },
      }));
    } catch (error) {
      const code = error instanceof Error ? error.message : 'NIDHI_EVIDENCE_READ_FAILED';
      return withNoStore(fail(code, code === 'NIDHI_EVIDENCE_NOT_FOUND' ? 404 : code.startsWith('NIDHI_POLICY') ? 403 : 400));
    }
  }
  if (params.has('statement')) {
    const memberId = nidhiReference.safeParse(params.get('memberId'));
    const statement = memberStatementInput.safeParse({ kind: params.get('statement'), accountId: params.get('accountId') });
    if (!memberId.success || !statement.success || statement.data.kind === 'savings' ||
        !(await onboardingEnabled(prisma, result.staff.tenantId))) return withNoStore(fail('NIDHI_MEMBER_STATEMENT_NOT_FOUND', 404));
    const scope = { tenantId: result.staff.tenantId, appType: result.staff.appType, branchId: result.staff.branchId };
    const format = params.get('format') === 'pdf' ? 'pdf' : 'csv';
    try {
      const csv = await getMemberAccountStatement(scope.tenantId, memberId.data, statement.data, result.workspace.mode, scope.branchId);
      const memberRow = await prisma.nidhiMemberProfile.findFirst({
        where: { ...scope, id: memberId.data },
        select: { memberNumber: true, customer: { select: { name: true } } },
      });
      const accountRef = statement.data.kind === 'deposit'
        ? (await prisma.nidhiDepositAccount.findFirst({ where: { ...scope, id: statement.data.accountId }, select: { accountNumber: true } }))?.accountNumber
        : (await prisma.loan.findFirst({ where: { ...scope, id: statement.data.accountId }, select: { loanCode: true } }))?.loanCode;
      const branchCode = result.workspace.activeBranch.code ?? result.workspace.activeBranch.name;
      const uniqueCsvName = buildNidhiReportFilename({
        reportKey: `${statement.data.kind}-statement`,
        memberRef: memberRow?.memberNumber ?? memberId.data.slice(-8),
        entityRef: accountRef ?? statement.data.accountId.slice(-8),
        branchCode,
        asOf: result.workspace.businessDate,
        ext: 'csv',
      });
      await prisma.auditLog.create({ data: {
        tenantId: scope.tenantId, userId: result.staff.userId, entityType: 'nidhi_member_profile', entityId: memberId.data,
        action: 'nidhi_member_statement_downloaded', newValue: JSON.stringify({ branchId: scope.branchId, kind: statement.data.kind, format }),
      } });
      if (format === 'pdf') {
        return buildPdfFromCsvResponse({
          csv,
          csvFilename: uniqueCsvName,
          reportTitle: `${statement.data.kind === 'deposit' ? 'Deposit' : 'Loan'} Account Statement${memberRow ? ` - ${memberRow.customer.name}` : ''}`,
          reportCode: accountRef ?? statement.data.accountId,
          companyName: result.workspace.companyName,
          branchLabel: `${result.workspace.activeBranch.name}${result.workspace.activeBranch.code ? ` (${result.workspace.activeBranch.code})` : ''}`,
          branchCode,
          asOfDate: result.workspace.businessDate,
        });
      }
      return buildCsvDownloadResponse(csv, uniqueCsvName);
    } catch (error) {
      if (error instanceof Error && error.message === 'NIDHI_MEMBER_STATEMENT_NOT_FOUND') {
        return withNoStore(fail('NIDHI_MEMBER_STATEMENT_NOT_FOUND', 404));
      }
      return withNoStore(fail('NIDHI_ONBOARDING_UNAVAILABLE', 500));
    }
  }
  if (params.get('evidenceCategory') === 'KYC') {
    const subjectRef = nidhiReference.safeParse(params.get('subjectRef'));
    const revision = z.string().trim().min(1).max(64).safeParse(params.get('revision'));
    if (!subjectRef.success || !revision.success) return withNoStore(fail('NIDHI_MEMBER_COMMAND_INVALID', 400));
    if (!result.workspace.financialAuthority.reviewer) return withNoStore(fail('NIDHI_POLICY_AUTHORITY_DENIED', 403));
    try {
      const { content, mimeType, extension } = await readNidhiKycEvidence(result.staff, subjectRef.data, revision.data);
      return withNoStore(new Response(new Uint8Array(content), {
        headers: {
          'Content-Type': mimeType,
          'Content-Disposition': `attachment; filename="kyc-evidence.${extension}"`,
          'X-Content-Type-Options': 'nosniff',
        },
      }));
    } catch (error) {
      if (error instanceof Error && error.message === 'NIDHI_EVIDENCE_NOT_FOUND') return withNoStore(fail(error.message, 404));
      if (error instanceof Error && error.message === 'NIDHI_POLICY_AUTHORITY_DENIED') return withNoStore(fail(error.message, 403));
      return withNoStore(fail('NIDHI_EVIDENCE_READ_FAILED', 500));
    }
  }
  if (params.has('proofRevision')) {
    const memberId = nidhiReference.safeParse(params.get('memberId'));
    const revision = nidhiReference.safeParse(params.get('proofRevision'));
    if (!memberId.success || !revision.success) return withNoStore(fail('NIDHI_MEMBER_COMMAND_INVALID', 400));
    if (!result.workspace.financialAuthority.reviewer) return withNoStore(fail('NIDHI_POLICY_AUTHORITY_DENIED', 403));
    try {
      const { content, mimeType, extension } = await readNomineeProof(result.staff, memberId.data, revision.data);
      return withNoStore(new Response(new Uint8Array(content), {
        headers: {
          'Content-Type': mimeType,
          'Content-Disposition': `attachment; filename="nominee-proof.${extension}"`,
          'X-Content-Type-Options': 'nosniff',
        },
      }));
    } catch (error) {
      if (error instanceof Error && error.message === 'NIDHI_NOMINEE_PROOF_NOT_FOUND') return withNoStore(fail(error.message, 404));
      if (error instanceof Error && error.message === 'NIDHI_POLICY_AUTHORITY_DENIED') return withNoStore(fail(error.message, 403));
      return withNoStore(fail('NIDHI_NOMINEE_PROOF_READ_FAILED', 500));
    }
  }
  const search = params.get('q') ?? '';
  return withNoStore(ok(await getNidhiCustomerMembersData(result.staff, search)));
}

export async function POST(request: Request) {
  const profile = getNidhiCustomerProfile();
  if (!profile) return withNoStore(fail('NIDHI_ROUTE_DISABLED', 404));
  const contentType = request.headers.get('content-type') ?? '';
  const mediaType = contentType.split(';')[0].trim();
  if (
    request.headers.get('origin') !== profile.origin ||
    (mediaType !== 'application/json' && mediaType !== 'multipart/form-data')
  ) {
    return withNoStore(fail('NIDHI_POLICY_ORIGIN_DENIED', 403));
  }

  const result = await getNidhiCustomerWorkspace(request.headers.get('x-branch-id') ?? undefined);
  if (result.status === 'unavailable') return withNoStore(fail('NIDHI_ROUTE_DISABLED', 404));
  if (result.status === 'denied') return withNoStore(fail('NIDHI_SCOPE_DENIED', 403));

  if (new URL(request.url).searchParams.get('onboarding') === '1') return postOnboardingResponse(request, result, mediaType);

  if (mediaType === 'multipart/form-data') {
    try {
      await assertNidhiCustomerMutationAllowed(result, 'proposeNominees');
    } catch {
      return withNoStore(fail('NIDHI_DEMO_READ_ONLY', 403));
    }
    if (result.workspace.financialAuthority.reviewer !== 'maker') return withNoStore(fail('NIDHI_MAKER_AUTHORITY_REQUIRED', 403));
    let upload: Awaited<ReturnType<typeof readNomineeMultipart>>;
    try {
      upload = await readNomineeMultipart(request, contentType);
    } catch (error) {
      if (error instanceof Error && error.message === 'NIDHI_NOMINEE_PROOF_SIZE_INVALID') {
        return withNoStore(fail(error.message, 413));
      }
      return withNoStore(fail('NIDHI_MEMBER_COMMAND_INVALID', 400));
    }
    try {
      if (upload.kind === 'kyc') {
        if (await onboardingEnabled(prisma, result.staff.tenantId)) return withNoStore(fail('NIDHI_ONBOARDING_REVIEW_REQUIRED', 409));
        const stored = await uploadNidhiKycEvidence(
          result.staff,
          upload.customerId,
          upload.revision,
          upload.content,
          upload.mimeType,
        );
        return withNoStore(ok({ customerId: upload.customerId, revision: upload.revision, checksumSha256: stored.checksumSha256 }));
      }
      if (upload.kind === 'nomineeWorkspace') {
        const uploaded = await uploadNomineeEvidence(result.staff, upload.meta, upload.fileName, upload.content, upload.mimeType);
        return withNoStore(ok(uploaded));
      }
      const { proposal, content, mimeType } = upload;
      const rows = await proposeNidhiNomineesWithProof(result.staff, proposal, content, mimeType);
      return withNoStore(ok({ revision: rows[0]?.revision ?? proposal.revision, count: rows.length }));
    } catch (error) {
      const code = error instanceof Error && /^NIDHI_[A-Z0-9_]+$/.test(error.message)
        ? error.message : 'NIDHI_NOMINEE_PROOF_UPLOAD_FAILED';
      if (code === 'NIDHI_NOMINEE_PROOF_SIZE_INVALID') return withNoStore(fail(code, 413));
      if (code === 'NIDHI_NOMINEE_REVISION_CONFLICT') return withNoStore(fail(code, 409));
      if (code === 'NIDHI_POLICY_AUTHORITY_DENIED' || code === 'NIDHI_LEDGER_DISABLED') return withNoStore(fail(code, 403));
      if (code === 'NIDHI_NOMINEE_PROOF_FORMAT_INVALID' || code === 'NIDHI_MEMBER_NOT_APPROVED' ||
          code === 'NIDHI_NOMINEE_DISTRIBUTION') return withNoStore(fail(code, 400));
      return withNoStore(fail('NIDHI_NOMINEE_PROOF_UPLOAD_FAILED', 500));
    }
  }
  const parsed = commandSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return withNoStore(fail('NIDHI_MEMBER_COMMAND_INVALID', 400));
  try {
    await assertNidhiCustomerMutationAllowed(result, parsed.data.command);
  } catch {
    return withNoStore(fail('NIDHI_DEMO_READ_ONLY', 403));
  }

  const reviewer = result.workspace.financialAuthority.reviewer;
  const input = parsed.data;
  if (['createCandidateCustomer', 'reviewMemberKyc', 'resolveMemberDuplicate', 'submitMembership'].includes(input.command) &&
      await onboardingEnabled(prisma, result.staff.tenantId)) return withNoStore(fail('NIDHI_ONBOARDING_REVIEW_REQUIRED', 409));
  if (MAKER_COMMANDS.has(input.command) && reviewer !== 'maker') {
    return withNoStore(fail('NIDHI_MAKER_AUTHORITY_REQUIRED', 403));
  }
  if (CHECKER_COMMANDS.has(input.command) && reviewer !== 'checker') {
    return withNoStore(fail('NIDHI_CHECKER_AUTHORITY_REQUIRED', 403));
  }

  try {
    if (input.command === 'getMemberDetail') {
      return withNoStore(ok(await getNidhiCustomerMemberDetail(result.staff, input.memberId)));
    }
    if (input.command === 'submitMembership') {
      const { command: _cmd, evidenceArtifactId, evidenceHash: rawHash, ...rest } = input;
      void _cmd;
      const evidenceHash = await resolveServerEvidenceHash(result.staff, {
        evidenceHash: rawHash,
        evidenceArtifactId,
        fallbackPayload: rest,
      });
      const created = await submitNidhiMembership(result.staff, {
        ...rest,
        evidenceHash,
        applicantType: 'individual',
      });
      return withNoStore(ok({ id: created.id, memberNumber: created.memberNumber, membershipStatus: created.membershipStatus }));
    }
    if (input.command === 'approveMembership') {
      const decisionId = await resolveDecisionIdForOperation(result.staff, {
        decisionId: input.decisionId,
        workflowRequestId: input.workflowRequestId,
        operationKind: 'admitMember',
        subjectRef: input.memberId,
      });
      const approved = await approveNidhiMembership(result.staff, input.memberId, decisionId);
      await markWorkflowExecuted(result.staff, {
        requestId: input.workflowRequestId,
        policyDecisionId: decisionId,
        operationKind: 'admitMember',
        subjectRef: input.memberId,
      });
      return withNoStore(ok({ id: approved.id, memberNumber: approved.memberNumber, membershipStatus: approved.membershipStatus }));
    }
    if (input.command === 'verifyNominees') {
      const decisionId = await resolveDecisionIdForOperation(result.staff, {
        decisionId: input.decisionId,
        workflowRequestId: input.workflowRequestId,
        operationKind: 'verifyNominees',
        subjectRef: input.memberProfileId,
      });
      const rows = await verifyNidhiNominees(result.staff, input.memberProfileId, input.revision, decisionId);
      await markWorkflowExecuted(result.staff, {
        requestId: input.workflowRequestId,
        policyDecisionId: decisionId,
        operationKind: 'verifyNominees',
        subjectRef: input.memberProfileId,
      });
      return withNoStore(ok({ revision: input.revision, verifiedCount: rows.length }));
    }
    if (input.command === 'createCandidateCustomer') {
      return withNoStore(ok(await createNidhiCandidateCustomer(result.staff, input)));
    }
    if (input.command === 'screenMemberDuplicates') {
      return withNoStore(ok(await screenMemberDuplicates(result.staff, input.customerId)));
    }
    if (input.command === 'resolveMemberDuplicate') {
      return withNoStore(ok(await resolveMemberDuplicate(result.staff, input)));
    }
    if (input.command === 'reviewMemberKyc') {
      return withNoStore(ok(await reviewMemberKyc(result.staff, input)));
    }
    if (input.command === 'submitCandidateForKycReview') {
      return withNoStore(ok(await submitCandidateForKycReview(result.staff, input.customerId)));
    }
    if (input.command === 'saveNomineeDraft') {
      const { command: _cmd, ...rest } = input;
      void _cmd;
      return withNoStore(ok(await saveNomineeDraft(result.staff, rest)));
    }
    if (input.command === 'reuseExistingNomineeEvidence') {
      const { command: _cmd, ...rest } = input;
      void _cmd;
      return withNoStore(ok(await reuseExistingNomineeEvidence(result.staff, rest)));
    }
    if (input.command === 'submitNomineeRevision') {
      const { command: _cmd, ...rest } = input;
      void _cmd;
      return withNoStore(ok(await submitNomineeRevision(result.staff, rest)));
    }
    if (input.command === 'reviewNomineeRevision') {
      const { command: _cmd, ...rest } = input;
      void _cmd;
      return withNoStore(ok(await reviewNomineeRevision(result.staff, rest)));
    }
    const { command: _cmd, evidenceArtifactId, workflowRequestId, evidenceHash: rawHash, decisionId: rawDecisionId, ...exitRest } = input;
    void _cmd;
    const decisionId = await resolveDecisionIdForOperation(result.staff, {
      decisionId: rawDecisionId,
      workflowRequestId,
      operationKind: 'exitMembership',
      subjectRef: exitRest.memberProfileId,
      expectedTarget: { requestKey: exitRest.requestKey, exitType: exitRest.exitType },
    });
    const { requestKey, evidenceHash: reviewedHash } = exitRest.requestKey
      ? { requestKey: exitRest.requestKey, evidenceHash: rawHash }
      : await approvedRequestDetails(result.staff, decisionId);
    const evidenceHash = await resolveServerEvidenceHash(result.staff, {
      evidenceHash: rawHash ?? reviewedHash,
      evidenceArtifactId,
      fallbackPayload: { ...exitRest, requestKey },
    });
    const exit = await executeNidhiMemberExit(result.staff, { ...exitRest, requestKey, evidenceHash, decisionId });
    await markWorkflowExecuted(result.staff, {
      requestId: workflowRequestId,
      policyDecisionId: decisionId,
      operationKind: 'exitMembership',
      subjectRef: exitRest.memberProfileId,
    });
    return withNoStore(ok({ id: exit.id, status: exit.status }));
  } catch (err) {
    const code = err instanceof Error ? err.message : 'NIDHI_MEMBER_COMMAND_FAILED';
    const status =
      code === 'NIDHI_SELF_APPROVAL_PROHIBITED' ||
      code === 'NIDHI_EVIDENCE_CROSS_MEMBER_DENIED' ||
      code === 'NIDHI_POLICY_AUTHORITY_DENIED'
        ? 403
        : code === 'NIDHI_NOMINEE_ALREADY_SUBMITTED' ||
            code === 'NIDHI_NOMINEE_ALREADY_VERIFIED' ||
            code === 'NIDHI_NOMINEE_REVISION_LOCKED' ||
            code === 'NIDHI_NOMINEE_REVISION_STATE'
          ? 409
          : code.startsWith('NIDHI_')
            ? 400
            : 500;
    return withNoStore(fail(code, status));
  }
}
