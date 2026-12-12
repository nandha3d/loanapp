import { Prisma, type NidhiMemberProfile, type NidhiShareTerms } from '@prisma/client';
import { z } from 'zod';
import { startOfBusinessDayUtc } from '@/lib/businessTime';
import { lockSandboxLedger, requireNidhiSandboxDecision, runNidhiLedgerTransaction, sandboxLedgerBusinessDay } from '@/lib/accounting/nidhiLedger';
import { nidhiApprovalIntentRef, nidhiCount, nidhiEvidenceHash, nidhiMoney, nidhiReference } from '../approvalIntent';
import type { NidhiPolicyActor } from '../policyStore';
import { prepareEncryptedEvidence, readEncryptedEvidence, storeEncryptedEvidenceInTx } from '../evidenceStorage';

import { requireCurrentOnboardingKyc } from './onboardingPolicy';

type Tx = Prisma.TransactionClient;
type Actor = NidhiPolicyActor;
const termsSchema = z.object({
  policyVersionId: nidhiReference,
  nominalValue: nidhiMoney,
  minimumFdShares: nidhiCount,
  minimumRdShares: nidhiCount,
  minimumAge: nidhiCount.max(120),
  evidenceHash: nidhiEvidenceHash,
}).strict();
const memberSchema = z.object({
  customerId: nidhiReference,
  memberNumber: nidhiReference,
  legacyMemberId: z.string().trim().min(1).max(191).optional(),
  applicantType: z.literal('individual'),
  dateOfBirth: z.iso.date(),
  introducerMemberId: nidhiReference.optional(),
  evidenceHash: nidhiEvidenceHash,
}).strict();

export function shareTermsIntent(actor: Actor, terms: NidhiShareTerms) {
  return nidhiApprovalIntentRef(actor, 'approveShareTerms', terms.id, [
    terms.policyVersionId, terms.nominalValue.toFixed(2), terms.minimumFdShares,
    terms.minimumRdShares, terms.minimumAge, terms.evidenceHash, terms.makerId,
  ]);
}

export function memberAdmissionIntent(actor: Actor, member: NidhiMemberProfile, terms: NidhiShareTerms) {
  return nidhiApprovalIntentRef(actor, 'admitMember', member.id, [
    member.customerId, member.memberNumber, member.legacyMemberId, member.dateOfBirth.toISOString(),
    member.introducerMemberId, member.evidenceHash, member.makerId, terms.id,
  ]);
}

export async function requireCurrentPolicyVersion(
  tx: Tx, { tenantId, appType }: Actor, versionId?: string, asOf = new Date(),
) {
  const version = await tx.nidhiPolicyVersion.findFirst({
    where: { tenantId, appType, id: versionId, appliesFrom: { lte: asOf }, appliesUntil: { gt: asOf },
      approval: { is: { approvedAt: { lte: asOf } } } },
    select: { id: true, appliesFrom: true, appliesUntil: true },
  });
  if (!version) throw new Error('NIDHI_ACTIVE_POLICY_REQUIRED');
  return version;
}

export function proposeNidhiShareTerms(actor: Actor, input: z.input<typeof termsSchema>) {
  const { tenantId, appType, branchId, userId: makerId } = actor;
  const proposed = termsSchema.parse(input);
  const nominalValue = new Prisma.Decimal(proposed.nominalValue);
  if (!nominalValue.gt(0)) throw new Error('NIDHI_SHARE_NOMINAL_VALUE');
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    await requireCurrentPolicyVersion(tx, actor, proposed.policyVersionId);
    const where = { tenantId_appType_branchId_policyVersionId: { tenantId, appType, branchId, policyVersionId: proposed.policyVersionId } };
    const prior = await tx.nidhiShareTerms.findUnique({ where });
    if (prior) {
      if (prior.makerId !== makerId || !prior.nominalValue.eq(nominalValue) || prior.evidenceHash !== proposed.evidenceHash ||
          prior.minimumFdShares !== proposed.minimumFdShares || prior.minimumRdShares !== proposed.minimumRdShares ||
          prior.minimumAge !== proposed.minimumAge) throw new Error('NIDHI_SHARE_TERMS_CONFLICT');
      return prior;
    }
    return tx.nidhiShareTerms.create({ data: { ...proposed, tenantId, appType, branchId, makerId } });
  });
}

export function approveNidhiShareTerms(actor: Actor, id: string, decisionId: string) {
  const { tenantId, appType, branchId, userId: checkerId } = actor;
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor);
    const terms = await tx.nidhiShareTerms.findFirst({ where: { tenantId, appType, branchId, id } });
    if (!terms) throw new Error('NIDHI_SHARE_TERMS_REQUIRED');
    await requireCurrentPolicyVersion(tx, actor, terms.policyVersionId);
    const makerId = await requireNidhiSandboxDecision(tx, actor, decisionId, id, 'approveShareTerms', shareTermsIntent(actor, terms));
    if (makerId !== terms.makerId) throw new Error('NIDHI_SHARE_TERMS_MAKER');
    if (terms.approvedAt) return terms;
    return tx.nidhiShareTerms.update({
      where: { id, tenantId, appType, branchId },
      data: { checkerId, approvedAt: new Date() },
    });
  });
}

export async function currentNidhiShareTerms(tx: Tx, actor: Actor) {
  const { tenantId, appType, branchId } = actor;
  const policy = await requireCurrentPolicyVersion(tx, actor);
  const terms = await tx.nidhiShareTerms.findUnique({
    where: { tenantId_appType_branchId_policyVersionId: { tenantId, appType, branchId, policyVersionId: policy.id } },
  });
  if (!terms?.approvedAt || !terms.checkerId || terms.checkerId === terms.makerId) throw new Error('NIDHI_SHARE_TERMS_REQUIRED');
  return terms;
}

async function eligibleCustomer(tx: Tx, { tenantId, appType, branchId }: Actor, id: string) {
  const customer = await tx.customer.findFirst({
    where: { id, tenantId, appType, branchId, status: 'active', deletedAt: null },
    select: { id: true, kycStatus: true, kycVerifiedAt: true, kycVerifiedById: true },
  });
  if (!customer) throw new Error('NIDHI_CUSTOMER_NOT_FOUND');
  return customer;
}

function ageOn(birth: Date, date: Date) {
  const beforeBirthday = date.getUTCMonth() < birth.getUTCMonth() ||
    (date.getUTCMonth() === birth.getUTCMonth() && date.getUTCDate() < birth.getUTCDate());
  return date.getUTCFullYear() - birth.getUTCFullYear() - Number(beforeBirthday);
}

export function submitNidhiMembership(actor: Actor, input: z.input<typeof memberSchema>, onboardingCaseId?: string) {
  const { tenantId, appType, branchId, userId: makerId } = actor;
  const { applicantType: _individual, ...proposed } = memberSchema.parse(input);
  void _individual;
  const dateOfBirth = sandboxLedgerBusinessDay(proposed.dateOfBirth);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    await eligibleCustomer(tx, actor, proposed.customerId);
    const terms = await currentNidhiShareTerms(tx, actor);
    if (ageOn(dateOfBirth, startOfBusinessDayUtc()) < terms.minimumAge) throw new Error('NIDHI_MEMBER_AGE');
    if (proposed.introducerMemberId) await requireNidhiMember(tx, actor, proposed.introducerMemberId);
    const dupNumber = await tx.nidhiMemberProfile.findFirst({
      where: { tenantId, appType, memberNumber: proposed.memberNumber, NOT: { customerId: proposed.customerId } },
      select: { id: true },
    });
    if (dupNumber) throw new Error('NIDHI_MEMBER_NUMBER_DUPLICATE');
    const prior = await tx.nidhiMemberProfile.findFirst({ where: { tenantId, appType, branchId, customerId: proposed.customerId } });
    if (prior) {
      if (onboardingCaseId && prior.membershipStatus === 'verification_pending' && prior.makerId === makerId &&
          prior.memberNumber === proposed.memberNumber && prior.evidenceHash !== proposed.evidenceHash) {
        const tracked = await tx.nidhiOnboardingCase.findFirst({
          where: { tenantId, appType, branchId, id: onboardingCaseId, customerId: prior.customerId,
            memberId: prior.id, makerId, stage: 'KYC_COMPLETE', workflowId: null,
            revisions: { some: { snapshotDigest: proposed.evidenceHash } } },
          select: { id: true },
        });
        if (tracked) return tx.nidhiMemberProfile.update({
          where: { tenantId, appType, branchId, id: prior.id },
          data: { evidenceHash: proposed.evidenceHash, dateOfBirth, introducerMemberId: proposed.introducerMemberId ?? null },
        });
      }
      if (prior.makerId !== makerId || prior.memberNumber !== proposed.memberNumber ||
          prior.legacyMemberId !== (proposed.legacyMemberId ?? null) || prior.dateOfBirth.getTime() !== dateOfBirth.getTime() ||
          prior.introducerMemberId !== (proposed.introducerMemberId ?? null) || prior.evidenceHash !== proposed.evidenceHash) {
        throw new Error('NIDHI_MEMBER_APPLICATION_CONFLICT');
      }
      return prior;
    }
    return tx.nidhiMemberProfile.create({ data: {
      ...proposed, dateOfBirth, tenantId, appType, branchId, makerId, membershipStatus: 'verification_pending',
    } });
  });
}

export async function readNidhiMembershipAdmission(tx: Tx, actor: Actor, id: string) {
  const { tenantId, appType, branchId } = actor;
  const member = await tx.nidhiMemberProfile.findUnique({ where: { tenantId_appType_branchId_id: { tenantId, appType, branchId, id } } });
  if (member?.membershipStatus !== 'verification_pending') throw new Error('NIDHI_MEMBER_APPROVAL_STATE');
  const kyc = await eligibleCustomer(tx, actor, member.customerId);
  if (kyc.kycStatus !== 'verified' || !kyc.kycVerifiedAt || !kyc.kycVerifiedById || kyc.kycVerifiedById === member.makerId) {
    throw new Error('NIDHI_MEMBER_KYC_REQUIRED');
  }
  await requireCurrentOnboardingKyc(tx, actor, member.customerId);
  const terms = await currentNidhiShareTerms(tx, actor);
  if (ageOn(member.dateOfBirth, startOfBusinessDayUtc()) < terms.minimumAge) throw new Error('NIDHI_MEMBER_AGE');
  if (member.introducerMemberId) await requireNidhiMember(tx, actor, member.introducerMemberId);
  return { member, terms };
}

export function approveNidhiMembership(actor: Actor, id: string, decisionId: string) {
  return runNidhiLedgerTransaction((tx) => approveNidhiMembershipInTx(tx, actor, id, decisionId));
}

export async function approveNidhiMembershipInTx(tx: Tx, actor: Actor, id: string, decisionId: string, onboardingCaseId?: string) {
  const { tenantId, appType, branchId, userId: checkerId } = actor;
  await lockSandboxLedger(tx, actor);
  const onboarding = await tx.nidhiOnboardingCase.findFirst({
    where: { tenantId, appType, branchId, kind: 'ADMISSION', customerId: (await tx.nidhiMemberProfile.findFirst({
      where: { id, tenantId, appType, branchId }, select: { customerId: true },
    }))?.customerId ?? '' },
    select: { id: true, workflow: { select: { policyDecisionId: true } } },
  });
  if (onboarding && (onboarding.id !== onboardingCaseId || onboarding.workflow?.policyDecisionId !== decisionId)) {
    throw new Error('NIDHI_ONBOARDING_REVIEW_REQUIRED');
  }
  const prior = await tx.nidhiMemberProfile.findFirst({
    where: { id, tenantId, appType, branchId, membershipStatus: 'approved', checkerId, decisionId },
  });
  if (prior) return prior;
  const { member, terms } = await readNidhiMembershipAdmission(tx, actor, id);
  const dupNumber = await tx.nidhiMemberProfile.findFirst({
    where: { tenantId, appType, memberNumber: member.memberNumber, NOT: { id } },
    select: { id: true },
  });
  if (dupNumber) throw new Error('NIDHI_MEMBER_NUMBER_DUPLICATE');
  const makerId = await requireNidhiSandboxDecision(tx, actor, decisionId, id, 'admitMember', memberAdmissionIntent(actor, member, terms));
  if (makerId !== member.makerId) throw new Error('NIDHI_MEMBER_MAKER');
  const updated = await tx.nidhiMemberProfile.updateMany({
    where: { id, tenantId, appType, branchId, membershipStatus: 'verification_pending' },
    data: { membershipStatus: 'approved', checkerId, decisionId, joinedAt: new Date() },
  });
  if (updated.count !== 1) throw new Error('NIDHI_MEMBER_APPROVAL_STATE');
  return tx.nidhiMemberProfile.findUniqueOrThrow({ where: { id, tenantId, appType, branchId } });
}

export async function requireNidhiMember(tx: Tx, actor: Actor, id: string) {
  const { tenantId, appType, branchId } = actor;
  const member = await tx.nidhiMemberProfile.findFirst({
    where: { id, tenantId, appType, branchId, membershipStatus: 'approved', customer: {
      tenantId, appType, branchId, status: 'active', deletedAt: null, kycStatus: 'verified',
      kycVerifiedAt: { not: null }, kycVerifiedById: { not: null },
    } },
  });
  if (!member) throw new Error('NIDHI_APPROVED_MEMBER_REQUIRED');
  return member;
}

export async function nidhiMemberShareCount(tx: Tx, { tenantId, appType, branchId }: Actor, memberProfileId: string) {
  const scope = { tenantId, appType, branchId };
  const [totals, transfersIn, transfersOut] = await Promise.all([
    tx.nidhiShareTransaction.aggregate({
      where: { ...scope, memberProfileId, event: { ...scope, reversal: { is: null } } },
      _sum: { shareCount: true },
    }),
    tx.nidhiShareTransfer.aggregate({
      where: { ...scope, toMemberId: memberProfileId, status: 'EXECUTED' },
      _sum: { shares: true },
    }),
    tx.nidhiShareTransfer.aggregate({
      where: { ...scope, fromMemberId: memberProfileId, status: 'EXECUTED' },
      _sum: { shares: true },
    }),
  ]);
  return (totals._sum.shareCount ?? 0) + (transfersIn._sum.shares ?? 0) - (transfersOut._sum.shares ?? 0);
}

export async function requireNidhiDepositShareEligibility(tx: Tx, actor: Actor, memberId: string, kind: 'FD' | 'RD', existingObligation = false) {
  const member = await requireNidhiMember(tx, actor, memberId);
  if (!existingObligation) await requireCurrentOnboardingKyc(tx, actor, member.customerId);
  const terms = await currentNidhiShareTerms(tx, actor);
  const shares = await nidhiMemberShareCount(tx, actor, member.id);
  if (shares < (kind === 'FD' ? terms.minimumFdShares : terms.minimumRdShares)) throw new Error('NIDHI_DEPOSIT_SHARES_REQUIRED');
  return { member, shares, termsId: terms.id };
}

export async function uploadNidhiKycEvidence(
  actor: Actor,
  customerId: string,
  revision: string,
  content: Buffer,
  mimeType: string,
) {
  const cleanCustomerId = nidhiReference.parse(customerId);
  const cleanRev = z.string().trim().min(1).max(64).parse(revision);
  const prepared = await prepareEncryptedEvidence(content, mimeType, {
    scope: { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId, category: 'KYC', subjectRef: cleanCustomerId },
    uploadedById: actor.userId,
  });
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    const customer = await tx.customer.findFirst({
      where: {
        id: cleanCustomerId,
        tenantId: actor.tenantId,
        appType: actor.appType,
        branchId: actor.branchId,
        deletedAt: null,
      },
      select: { id: true },
    });
    if (!customer) throw new Error('NIDHI_CUSTOMER_NOT_FOUND');
    return storeEncryptedEvidenceInTx(
      tx,
      {
        tenantId: actor.tenantId,
        appType: actor.appType,
        branchId: actor.branchId,
        category: 'KYC',
        subjectRef: customer.id,
        revision: cleanRev,
      },
      actor.userId,
      prepared,
    );
  });
}

export function readNidhiKycEvidence(actor: Actor, customerId: string, revision: string) {
  return readEncryptedEvidence(actor, 'KYC', customerId, revision);
}
