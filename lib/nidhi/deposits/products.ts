import { Prisma, type NidhiDepositLimits, type NidhiDepositProductVersion } from '@prisma/client';
import { z } from 'zod';
import { lockSandboxLedger, requireNidhiSandboxDecision, runNidhiLedgerTransaction } from '@/lib/accounting/nidhiLedger';
import { nidhiApprovalIntentRef, nidhiEvidenceHash, nidhiMoney, nidhiReference } from '../approvalIntent';
import { requireCurrentPolicyVersion } from '../membership/members';
import type { NidhiPolicyActor } from '../policyStore';
import { calculateDepositPreview, depositCalendarDay, depositQuoteHash } from './calculation';
import { DepositDecimal, depositKind, depositMonths, depositRate, depositTerms, validateDepositTerms } from './terms';

type Tx = Prisma.TransactionClient;
type Actor = NidhiPolicyActor;
export const depositLimitsInputSchema = z.object({
  policyVersionId: nidhiReference, minimumFdMonths: depositMonths, minimumRdMonths: depositMonths,
  maximumMonths: depositMonths, maximumRate: depositRate, maximumDepositLiability: nidhiMoney,
  evidenceHash: nidhiEvidenceHash,
}).strict().refine((row) => row.maximumMonths >= row.minimumFdMonths && row.maximumMonths >= row.minimumRdMonths &&
  new DepositDecimal(row.maximumDepositLiability).gt(0));
export const depositProductVersionInputSchema = z.object({
  code: nidhiReference, kind: depositKind, versionCode: nidhiReference,
  effectiveFrom: z.iso.date(), effectiveTo: z.iso.date(), terms: depositTerms, evidenceHash: nidhiEvidenceHash,
}).strict().refine((record) => record.effectiveFrom < record.effectiveTo);

export function depositLimitsIntent(actor: Actor, limits: NidhiDepositLimits) {
  return nidhiApprovalIntentRef(actor, 'approveDepositLimits', limits.id, [
    limits.policyVersionId, limits.minimumFdMonths, limits.minimumRdMonths, limits.maximumMonths,
    limits.maximumRate.toFixed(6), limits.maximumDepositLiability.toFixed(2), limits.evidenceHash, limits.makerId,
  ]);
}

export function depositProductIntent(actor: Actor, version: NidhiDepositProductVersion, code: string, kind: string) {
  return nidhiApprovalIntentRef(actor, 'publishDepositProduct', version.id, [
    version.productId, code, kind, version.versionCode, version.limitsId, version.effectiveFrom.toISOString(),
    version.effectiveTo.toISOString(), JSON.stringify(depositTerms.parse(version.terms)), version.evidenceHash, version.makerId,
  ]);
}

export function proposeNidhiDepositLimits(actor: Actor, input: z.input<typeof depositLimitsInputSchema>) {
  const { tenantId, appType, branchId, userId: makerId } = actor;
  const data = depositLimitsInputSchema.parse(input);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    await requireCurrentPolicyVersion(tx, actor, data.policyVersionId);
    const where = { tenantId_appType_policyVersionId: { tenantId, appType, policyVersionId: data.policyVersionId } };
    const prior = await tx.nidhiDepositLimits.findUnique({ where });
    if (prior) {
      if (prior.branchId !== branchId || prior.makerId !== makerId || prior.minimumFdMonths !== data.minimumFdMonths ||
          prior.minimumRdMonths !== data.minimumRdMonths || prior.maximumMonths !== data.maximumMonths ||
          !prior.maximumRate.eq(data.maximumRate) || !prior.maximumDepositLiability.eq(data.maximumDepositLiability) ||
          prior.evidenceHash !== data.evidenceHash) throw new Error('NIDHI_DEPOSIT_LIMITS_CONFLICT');
      return prior;
    }
    return tx.nidhiDepositLimits.create({ data: { ...data, tenantId, appType, branchId, makerId } });
  });
}

export function approveNidhiDepositLimits(actor: Actor, id: string, decisionId: string) {
  const { tenantId, appType, branchId, userId: checkerId } = actor;
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor);
    const limits = await tx.nidhiDepositLimits.findFirstOrThrow({ where: { id, tenantId, appType, branchId } });
    await requireCurrentPolicyVersion(tx, actor, limits.policyVersionId);
    const makerId = await requireNidhiSandboxDecision(tx, actor, decisionId, id, 'approveDepositLimits', depositLimitsIntent(actor, limits));
    if (makerId !== limits.makerId) throw new Error('NIDHI_DEPOSIT_LIMITS_MAKER');
    if (limits.approvedAt) return limits;
    return tx.nidhiDepositLimits.update({ where: { id, tenantId, appType, branchId }, data: { checkerId, approvedAt: new Date() } });
  });
}

export async function currentNidhiDepositLimits(tx: Tx, actor: Actor) {
  const { tenantId, appType } = actor;
  const version = await requireCurrentPolicyVersion(tx, actor);
  // The signed liability ceiling applies to the whole legal entity.
  const limits = await tx.nidhiDepositLimits.findUnique({
    where: { tenantId_appType_policyVersionId: { tenantId, appType, policyVersionId: version.id } },
  });
  if (!limits?.approvedAt || !limits.checkerId || limits.checkerId === limits.makerId) throw new Error('NIDHI_DEPOSIT_LIMITS_REQUIRED');
  return limits;
}

export function proposeNidhiDepositProduct(actor: Actor, input: z.input<typeof depositProductVersionInputSchema>) {
  const { tenantId, appType, branchId, userId: makerId } = actor;
  const { code, kind, versionCode, effectiveFrom, effectiveTo, terms, evidenceHash } = depositProductVersionInputSchema.parse(input);
  const from = depositCalendarDay(effectiveFrom);
  const to = depositCalendarDay(effectiveTo);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    const limits = await currentNidhiDepositLimits(tx, actor);
    validateDepositTerms(kind, terms, limits);
    const where = { tenantId_appType_branchId_code: { tenantId, appType, branchId, code } };
    const product = await tx.nidhiDepositProduct.findUnique({ where }) ??
      await tx.nidhiDepositProduct.create({ data: { tenantId, appType, branchId, code, kind } });
    if (product.kind !== kind) throw new Error('NIDHI_DEPOSIT_KIND_CONFLICT');
    const lookup = { tenantId, appType, branchId, productId: product.id, versionCode };
    const prior = await tx.nidhiDepositProductVersion.findUnique({ where: { tenantId_appType_branchId_productId_versionCode: lookup } });
    if (prior) {
      if (prior.makerId !== makerId || prior.limitsId !== limits.id || prior.effectiveFrom.getTime() !== from.getTime() ||
          prior.effectiveTo.getTime() !== to.getTime() || prior.evidenceHash !== evidenceHash ||
          JSON.stringify(depositTerms.parse(prior.terms)) !== JSON.stringify(terms)) throw new Error('NIDHI_DEPOSIT_VERSION_CONFLICT');
      return prior;
    }
    return tx.nidhiDepositProductVersion.create({ data: {
      ...lookup, limitsId: limits.id, effectiveFrom: from, effectiveTo: to, terms: terms as Prisma.InputJsonValue, evidenceHash, makerId,
    } });
  });
}

export function approveNidhiDepositProduct(actor: Actor, id: string, decisionId: string) {
  const { tenantId, appType, branchId, userId: checkerId } = actor;
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor);
    const version = await tx.nidhiDepositProductVersion.findFirstOrThrow({
      where: { id, tenantId, appType, branchId }, include: { product: true },
    });
    const limits = await currentNidhiDepositLimits(tx, actor);
    if (version.limitsId !== limits.id) throw new Error('NIDHI_DEPOSIT_LIMITS_CHANGED');
    validateDepositTerms(depositKind.parse(version.product.kind), depositTerms.parse(version.terms), limits);
    const makerId = await requireNidhiSandboxDecision(tx, actor, decisionId, id, 'publishDepositProduct',
      depositProductIntent(actor, version, version.product.code, version.product.kind));
    if (makerId !== version.makerId) throw new Error('NIDHI_DEPOSIT_VERSION_MAKER');
    if (version.approvedAt) return version;
    const overlap = await tx.nidhiDepositProductVersion.count({
      where: { tenantId, appType, branchId, productId: version.productId, approvedAt: { not: null },
        effectiveFrom: { lt: version.effectiveTo }, effectiveTo: { gt: version.effectiveFrom } },
    });
    if (overlap) throw new Error('NIDHI_DEPOSIT_VERSION_OVERLAP');
    return tx.nidhiDepositProductVersion.update({ where: { id, tenantId, appType, branchId }, data: { checkerId, approvedAt: new Date() } });
  });
}

export async function quoteNidhiDepositInTx(
  tx: Tx, actor: Actor, productCode: string, input: Parameters<typeof calculateDepositPreview>[1],
) {
  const { tenantId, appType, branchId } = actor;
  const date = depositCalendarDay(input.openedOn);
  const limits = await currentNidhiDepositLimits(tx, actor);
  const versions = await tx.nidhiDepositProductVersion.findMany({
    where: { tenantId, appType, branchId, product: { tenantId, appType, branchId, code: productCode },
      checkerId: { not: null }, approvedAt: { lte: new Date() }, limitsId: limits.id,
      effectiveFrom: { lte: date }, effectiveTo: { gt: date } },
    include: { product: true }, take: 2,
  });
  if (versions.length !== 1) throw new Error('NIDHI_DEPOSIT_APPROVED_PRODUCT_REQUIRED');
  const [version] = versions;
  const terms = depositTerms.parse(version.terms);
  const kind = depositKind.parse(version.product.kind);
  validateDepositTerms(kind, terms, limits);
  const quote = calculateDepositPreview(terms, input);
  return { kind, terms, versionId: version.id, quote, quoteHash: depositQuoteHash(version.id, quote) };
}

export function quoteNidhiDeposit(actor: Actor, productCode: string, input: Parameters<typeof calculateDepositPreview>[1]) {
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'evaluate');
    return quoteNidhiDepositInTx(tx, actor, productCode, input);
  });
}
