import { z } from 'zod';
import { fail, ok } from '@/lib/api/v1-envelope';
import { evaluateNidhiApprovalFromServer } from '@/lib/nidhi/approvals';
import { nidhiEvidenceHash, nidhiMoney, nidhiReference } from '@/lib/nidhi/approvalIntent';
import {
  getNidhiCustomerApprovalsData,
  getNidhiCustomerComplianceData,
  getNidhiCustomerReportDate,
} from '@/lib/nidhi/customerGovernance';
import { recordCustomerPolicyDecision } from '@/lib/nidhi/customerPolicyDecision';
import { generateNidhiCustomerReportCsv } from '@/lib/nidhi/customerReports';
import { getNidhiCustomerWorkspace } from '@/lib/nidhi/customerWorkspace';
import { getNidhiCustomerProfile } from '@/lib/nidhi/edition';
import { approveSandboxPolicyVersion, proposeSandboxPolicyVersion } from '@/lib/nidhi/policyStore';
import { approveNidhiStatutoryInput, proposeNidhiStatutoryInput } from '@/lib/nidhi/reports';

const commandSchema = z.discriminatedUnion('command', [
  z.object({
    command: z.literal('proposePolicyVersion'),
    versionCode: nidhiReference,
    legalEntityRef: nidhiReference,
    legalRegime: nidhiReference,
    evidenceHash: nidhiEvidenceHash,
    appliesFrom: z.iso.date(),
    appliesUntil: z.iso.date(),
    sourceRegister: z.array(
      z.object({
        ruleId: z.string().regex(/^N(?:0[1-9]|1[0-3])$/),
        url: z.string().url().refine((value) => value.startsWith('https://')),
        section: z.string().trim().min(1).max(191),
      }).strict(),
    ).min(1),
  }).strict(),
  z.object({
    command: z.literal('approvePolicyVersion'),
    versionId: nidhiReference,
    signedHash: nidhiEvidenceHash,
  }).strict(),
  z.object({
    command: z.literal('recordPolicyDecision'),
    evidenceRef: nidhiReference,
    existingObligation: z.boolean().optional(),
    validHours: z.number().int().min(1).max(72).optional(),
    ruleOutcomes: z.record(z.string(), z.enum(['PASS', 'FAIL', 'UNRESOLVED'])),
    target: z.record(z.string(), z.unknown()),
  }).strict(),
  z.object({
    command: z.literal('evaluateApproval'),
    approvalRequestId: nidhiReference,
    action: z.enum(['APPROVE', 'REJECT']),
  }).strict(),
  z.object({
    command: z.literal('proposeStatutoryInput'),
    asOfDate: z.iso.date(),
    effectiveFrom: z.iso.date(),
    effectiveTo: z.iso.date(),
    paidUpEquityShareCapital: nidhiMoney,
    netOwnedFunds: nidhiMoney,
    eligibleUnencumberedReserve: nidhiMoney,
    approvedReserveReferenceDate: z.iso.date(),
    npaGrossAmount: nidhiMoney,
    npaProvisionHeld: nidhiMoney,
    evidenceHash: nidhiEvidenceHash,
    sourceDocumentRef: z.string().trim().min(2).max(191),
    caReviewerId: nidhiReference,
    csReviewerId: nidhiReference.optional(),
  }).strict(),
  z.object({
    command: z.literal('approveStatutoryInput'),
    statutoryInputId: nidhiReference,
    evidenceHash: nidhiEvidenceHash,
  }).strict(),
]);

function withNoStore(res: Response) {
  res.headers.set('Cache-Control', 'private, no-store');
  return res;
}

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const reportCode = query.get('report');
  const result = await getNidhiCustomerWorkspace(
    request.headers.get('x-branch-id') ?? (reportCode ? query.get('branchId') : null) ?? undefined,
  );
  if (result.status === 'unavailable') return withNoStore(fail('NIDHI_ROUTE_DISABLED', 404));
  if (result.status === 'denied') return withNoStore(fail('NIDHI_SCOPE_DENIED', 403));
  const asOf = getNidhiCustomerReportDate(query.get('asOf'), result.workspace.businessDate);
  if (!asOf) return withNoStore(fail('NIDHI_GOVERNANCE_DATE_INVALID', 400));
  const reviewer = result.workspace.financialAuthority.reviewer;

  if (reportCode) {
    try {
      const { filename, csv } = await generateNidhiCustomerReportCsv(result.staff, reportCode, asOf, reviewer);
      return withNoStore(new Response(csv, {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="${filename}"`,
          'X-Content-Type-Options': 'nosniff',
        },
      }));
    } catch (err) {
      const code = err instanceof Error ? err.message : 'NIDHI_COMPLIANCE_REPORT_UNAVAILABLE';
      return withNoStore(fail(code, code === 'NIDHI_POLICY_CHECKER_REQUIRED' ? 403 : 409));
    }
  }

  const [approvals, compliance] = await Promise.all([
    getNidhiCustomerApprovalsData(result.staff),
    getNidhiCustomerComplianceData(result.staff, asOf, reviewer),
  ]);
  return withNoStore(ok({ approvals, compliance }));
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
  if (!parsed.success) return withNoStore(fail('NIDHI_GOVERNANCE_COMMAND_INVALID', 400));

  const reviewer = result.workspace.financialAuthority.reviewer;
  try {
    const input = parsed.data;
    if (input.command === 'proposePolicyVersion') {
      if (reviewer !== 'maker') return withNoStore(fail('NIDHI_POLICY_MAKER_REQUIRED', 403));
      const version = await proposeSandboxPolicyVersion(result.staff, {
        versionCode: input.versionCode,
        legalEntityRef: input.legalEntityRef,
        legalRegime: input.legalRegime,
        evidenceHash: input.evidenceHash,
        appliesFrom: new Date(`${input.appliesFrom}T00:00:00.000Z`),
        appliesUntil: new Date(`${input.appliesUntil}T23:59:59.000Z`),
        sourceRegister: input.sourceRegister,
      });
      return withNoStore(ok({ id: version.id, versionCode: version.versionCode }));
    }
    if (input.command === 'approvePolicyVersion') {
      if (reviewer !== 'checker') return withNoStore(fail('NIDHI_POLICY_CHECKER_REQUIRED', 403));
      const approval = await approveSandboxPolicyVersion(result.staff, input.versionId, input.signedHash);
      return withNoStore(ok({ versionId: approval.versionId, approvedAt: approval.approvedAt }));
    }
    if (input.command === 'recordPolicyDecision') {
      if (reviewer !== 'maker') return withNoStore(fail('NIDHI_POLICY_MAKER_REQUIRED', 403));
      const saved = await recordCustomerPolicyDecision(result.staff, {
        evidenceRef: input.evidenceRef,
        existingObligation: input.existingObligation,
        validHours: input.validHours,
        ruleOutcomes: input.ruleOutcomes,
        target: input.target,
      });
      return withNoStore(ok(saved));
    }
    if (input.command === 'evaluateApproval') {
      if (reviewer !== 'checker') return withNoStore(fail('NIDHI_POLICY_CHECKER_REQUIRED', 403));
      const decision = await evaluateNidhiApprovalFromServer(result.staff, {
        approvalRequestId: input.approvalRequestId,
        action: input.action,
      });
      return withNoStore(ok(decision));
    }
    if (input.command === 'proposeStatutoryInput') {
      if (reviewer !== 'maker') return withNoStore(fail('NIDHI_POLICY_MAKER_REQUIRED', 403));
      const { command: _cmd, ...rest } = input;
      void _cmd;
      const created = await proposeNidhiStatutoryInput(result.staff, rest);
      return withNoStore(ok({ id: created.id, asOfDate: created.asOfDate.toISOString().slice(0, 10) }));
    }
    if (reviewer !== 'checker') return withNoStore(fail('NIDHI_POLICY_CHECKER_REQUIRED', 403));
    const approved = await approveNidhiStatutoryInput(result.staff, input.statutoryInputId, input.evidenceHash);
    return withNoStore(ok({ id: approved.id, approvedAt: approved.approvedAt }));
  } catch (err) {
    const code = err instanceof Error ? err.message : 'NIDHI_GOVERNANCE_COMMAND_FAILED';
    return withNoStore(fail(code, code.startsWith('NIDHI_') ? 400 : 500));
  }
}
