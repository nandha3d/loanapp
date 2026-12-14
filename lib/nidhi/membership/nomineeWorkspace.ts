import { createHash, randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import prisma from '@/lib/db';
import { formatBusinessDate } from '@/lib/businessTime';
import { decryptField, encryptField } from '@/lib/pii';
import {
  lockSandboxLedger,
  runNidhiLedgerTransaction,
  sandboxLedgerBusinessDay,
} from '@/lib/accounting/nidhiLedger';
import { nidhiMoney, nidhiReference } from '../approvalIntent';
import { isNidhiDemoViewerInTx } from '../authority';
import { prepareEncryptedEvidence, readEncryptedEvidence, storeEncryptedEvidenceInTx } from '../evidenceStorage';
import type { NidhiPolicyActor } from '../policyStore';
import { evaluateStatutoryComplianceInTx, persistEvaluationSnapshotInTx } from '../regulatory/evaluator';
import { reviewWorkflowRequest, submitWorkflowRequest } from '../workflowOrchestrator';
import { requireNidhiMember } from './members';
import { verifyNidhiNominees } from './nominees';
import { calculateApplicantAgeOn, loadOnboardingPolicy } from './onboardingPolicy';

type Tx = Prisma.TransactionClient;
type Actor = NidhiPolicyActor;

export const NOMINEE_EVIDENCE_PURPOSES = [
  'NOMINEE_IDENTITY_PROOF',
  'NOMINATION_DECLARATION',
  'GUARDIAN_IDENTITY_PROOF',
  'GUARDIAN_AUTHORITY_PROOF',
  'ONBOARDING_NOMINEE_EVIDENCE',
  'OTHER_SUPPORTING',
] as const;
export type NomineeEvidencePurpose = (typeof NOMINEE_EVIDENCE_PURPOSES)[number];

export const NOMINEE_PERSON_ROLES = ['NOMINEE', 'GUARDIAN', 'MEMBER'] as const;
export type NomineePersonRole = (typeof NOMINEE_PERSON_ROLES)[number];

export const NOMINEE_IDENTITY_TYPES = [
  'PAN',
  'AADHAAR_LAST4',
  'PASSPORT',
  'DRIVING_LICENSE',
  'VOTER_ID',
] as const;

export const NOMINEE_SCOPE_TYPES = ['MEMBER', 'ACCOUNT'] as const;

const nomineePersonInputSchema = z.object({
  nomineeRef: nidhiReference.optional(),
  nomineeName: z.string().trim().min(2).max(191),
  relationship: z.string().trim().min(2).max(64),
  dateOfBirth: z.iso.date(),
  contactPhone: z.string().trim().max(20).optional().default(''),
  contactEmail: z.union([z.literal(''), z.email().max(191)]).optional().default(''),
  contactAddress: z.string().trim().max(255).optional().default(''),
  identityType: z.enum(NOMINEE_IDENTITY_TYPES).optional(),
  identityRef: z.string().trim().max(40).optional().default(''),
  sharePct: nidhiMoney,
  guardianRef: nidhiReference.optional(),
  guardianName: z.string().trim().max(191).optional().default(''),
  guardianRelation: z.string().trim().max(64).optional().default(''),
  guardianDob: z.union([z.literal(''), z.iso.date()]).optional().default(''),
  guardianPhone: z.string().trim().max(20).optional().default(''),
  guardianIdentityType: z.enum(NOMINEE_IDENTITY_TYPES).optional(),
  guardianIdentityRef: z.string().trim().max(40).optional().default(''),
}).strict();

export const saveNomineeDraftSchema = z.object({
  memberProfileId: nidhiReference,
  revision: nidhiReference.optional(),
  scopeType: z.enum(NOMINEE_SCOPE_TYPES).default('MEMBER'),
  depositAccountId: nidhiReference.optional(),
  effectiveFrom: z.iso.date(),
  declarationAccepted: z.boolean().default(false),
  nominees: z.array(nomineePersonInputSchema).min(1).max(20),
}).strict();

export const linkExistingNomineeEvidenceSchema = z.object({
  memberProfileId: nidhiReference,
  revision: nidhiReference,
  evidencePurpose: z.enum(NOMINEE_EVIDENCE_PURPOSES),
  personRole: z.enum(NOMINEE_PERSON_ROLES),
  personRef: z.string().trim().min(1).max(64),
  documentType: z.string().trim().min(2).max(32),
  sourceKind: z.enum(['ENCRYPTED_EVIDENCE', 'NOMINEE_PROOF']),
  sourceId: nidhiReference,
}).strict();

export const uploadNomineeEvidenceMetaSchema = z.object({
  memberProfileId: nidhiReference,
  revision: nidhiReference,
  evidencePurpose: z.enum(NOMINEE_EVIDENCE_PURPOSES),
  personRole: z.enum(NOMINEE_PERSON_ROLES),
  personRef: z.string().trim().min(1).max(64),
  documentType: z.string().trim().min(2).max(32),
}).strict();

export const submitNomineeRevisionSchema = z.object({
  memberProfileId: nidhiReference,
  revision: nidhiReference,
  declarationAccepted: z.boolean(),
}).strict();

export const reviewNomineeRevisionSchema = z.object({
  memberProfileId: nidhiReference,
  revision: nidhiReference,
  outcome: z.enum(['verify', 'return', 'reject']),
  remarks: z.string().trim().min(8).max(500),
  workflowRequestId: nidhiReference.optional(),
}).strict();

const scopeOf = (actor: Actor) => ({
  tenantId: actor.tenantId,
  appType: actor.appType,
  branchId: actor.branchId,
});

function maskIdentity(raw: string | null | undefined): string | null {
  const val = (raw ?? '').trim();
  if (!val) return null;
  if (val.length <= 4) return '*'.repeat(val.length);
  return `${'*'.repeat(Math.max(4, val.length - 4))}${val.slice(-4)}`;
}

function purposeDescriptionText(purpose: NomineeEvidencePurpose): string {
  switch (purpose) {
    case 'NOMINEE_IDENTITY_PROOF':
      return 'Verifies the identity of the named nominee person.';
    case 'NOMINATION_DECLARATION':
      return 'Signed nomination declaration authorizing nominee registration and share allocation.';
    case 'GUARDIAN_IDENTITY_PROOF':
      return 'Verifies the identity of the appointed guardian for a minor nominee.';
    case 'GUARDIAN_AUTHORITY_PROOF':
      return 'Documents legal guardianship or parental authority for a minor nominee.';
    case 'ONBOARDING_NOMINEE_EVIDENCE':
      return 'Nomination supporting evidence captured during membership onboarding.';
    case 'OTHER_SUPPORTING':
      return 'Additional supporting document requested by policy or compliance.';
  }
}

function generateNominationRef(memberNumber: string, revNo: number): string {
  const clean = memberNumber.replace(/[^a-z0-9]/gi, '').slice(-8).toUpperCase() || 'MEM';
  return `NOM-${clean}-R${String(revNo).padStart(2, '0')}`;
}

function safeIsoDate(value: Date | null | undefined): string | null {
  return value ? value.toISOString().slice(0, 10) : null;
}

function computeNomineeDigest(
  rows: Array<{
    nomineeNumber: number;
    nomineeRef: string;
    relationship: string;
    sharePct: Prisma.Decimal;
    guardianRef: string | null;
    effectiveFrom: Date;
  }>,
  evidenceHashes: string[],
): string {
  return createHash('sha256')
    .update(JSON.stringify({
      rows: rows.map((r) => [
        r.nomineeNumber,
        r.nomineeRef,
        r.relationship,
        r.sharePct.toFixed(2),
        r.guardianRef,
        r.effectiveFrom.toISOString().slice(0, 10),
      ]),
      evidenceHashes: [...evidenceHashes].sort(),
    }))
    .digest('hex');
}

function validateMinorAndShares(
  nominees: Array<z.infer<typeof nomineePersonInputSchema>>,
  effectiveFrom: string,
  adultAge: number,
  strictForSubmission: boolean,
) {
  const today = formatBusinessDate(new Date());
  const shares = nominees.map((n) => new Prisma.Decimal(n.sharePct));
  if (shares.some((s) => !s.gt(0))) {
    throw new Error('NIDHI_NOMINEE_DISTRIBUTION');
  }
  const totalShare = shares.reduce((sum, s) => sum.plus(s), new Prisma.Decimal(0));
  if (!totalShare.eq(100)) {
    throw new Error('NIDHI_NOMINEE_DISTRIBUTION');
  }
  const evaluated = nominees.map((n, index) => {
    if (n.dateOfBirth > today) throw new Error('NIDHI_NOMINEE_DOB_INVALID');
    const ageYears = calculateApplicantAgeOn(n.dateOfBirth, effectiveFrom);
    const isMinor = ageYears < adultAge;
    if (isMinor && strictForSubmission) {
      if (!n.guardianName?.trim() || !n.guardianRelation?.trim()) {
        throw new Error('NIDHI_NOMINEE_GUARDIAN_REQUIRED');
      }
    }
    const nomineeRef = (n.nomineeRef?.trim() || `nom-${index + 1}`).toLowerCase();
    const guardianRef = isMinor ? `${nomineeRef}-guardian` : null;
    return { ...n, nomineeRef, guardianRef, isMinor, ageYears, shareDecimal: shares[index] };
  });
  if (new Set(evaluated.map((e) => e.nomineeRef)).size !== evaluated.length) {
    throw new Error('NIDHI_NOMINEE_DISTRIBUTION');
  }
  return evaluated;
}

/**
 * Automatically retrieves nominee records and supporting evidence submitted during
 * membership onboarding into canonical NidhiMemberNominee + NidhiNomineeEvidenceLink
 * + verifyNominees workflow rows, without copying encrypted bytes or fabricating verification.
 */
export async function syncOnboardingNomineesInTx(
  tx: Tx,
  actor: Actor,
  memberProfileId: string,
): Promise<{ syncedRevision: string | null }> {
  const scope = scopeOf(actor);
  const member = await tx.nidhiMemberProfile.findFirst({
    where: { ...scope, id: memberProfileId },
    select: { id: true, customerId: true, memberNumber: true, makerId: true },
  });
  if (!member) return { syncedRevision: null };

  const cases = await tx.nidhiOnboardingCase.findMany({
    where: {
      ...scope,
      OR: [{ memberId: member.id }, { customerId: member.customerId }],
      stage: { notIn: ['DRAFT', 'CANCELLED', 'REJECTED'] },
    },
    orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
    include: {
      revisions: {
        where: { submittedAt: { not: null } },
        orderBy: { number: 'desc' },
        take: 1,
        include: { documents: { include: { evidence: true } } },
      },
    },
  });

  const policy = await loadOnboardingPolicy(tx, scope);
  const adultAge = policy?.nomineeAdultAge ?? 18;

  for (const onboardingCase of cases) {
    const rev = onboardingCase.revisions[0];
    if (!rev?.submittedAt) continue;
    const rawData = (rev.data ?? {}) as {
      membership?: {
        nominees?: Array<{
          name: string;
          relation: string;
          birthDate: string;
          guardian?: string;
          sharePct: string;
          phone?: string;
          email?: string;
          address?: string;
          identityType?: string;
          identityRef?: string;
          guardianRelation?: string;
          guardianPhone?: string;
          guardianIdentityType?: string;
          guardianIdentityRef?: string;
        }>;
      };
    };
    const onboardingNominees = rawData.membership?.nominees ?? [];
    if (!onboardingNominees.length) continue;

    const nomineeRevision = `nominees-${rev.id}`.slice(0, 64);
    const existingRows = await tx.nidhiMemberNominee.findMany({
      where: { ...scope, memberProfileId: member.id, revision: nomineeRevision },
      orderBy: { nomineeNumber: 'asc' },
    });

    const nomineeDoc = rev.documents.find((d) => d.requirement === 'nominee');
    const effectiveFromStr = formatBusinessDate(rev.submittedAt);
    const effectiveFromDate = sandboxLedgerBusinessDay(effectiveFromStr);

    if (existingRows.length === 0) {
      const existingRevisions = await tx.nidhiMemberNominee.findMany({
        where: { ...scope, memberProfileId: member.id },
        select: { revisionNumber: true },
      });
      const nextRevNo = existingRevisions.reduce((max, r) => Math.max(max, r.revisionNumber), 0) + 1;
      const nominationRef = generateNominationRef(member.memberNumber, nextRevNo);
      const evidenceHash = nomineeDoc?.evidenceDigest ?? createHash('sha256').update(nomineeRevision).digest('hex');

      await tx.nidhiMemberNominee.createMany({
        data: onboardingNominees.map((nom, idx) => {
          const isMinor = calculateApplicantAgeOn(nom.birthDate, effectiveFromStr) < adultAge;
          const nomineeRef = `${nomineeRevision}-${idx + 1}`.slice(0, 64);
          return {
            ...scope,
            memberProfileId: member.id,
            revision: nomineeRevision,
            nominationRef,
            revisionNumber: nextRevNo,
            status: 'SUBMITTED',
            scopeType: 'MEMBER',
            nomineeNumber: idx + 1,
            nomineeName: nom.name,
            relationship: nom.relation,
            dateOfBirth: sandboxLedgerBusinessDay(nom.birthDate),
            contactPhone: nom.phone?.trim() || null,
            contactEmail: nom.email?.trim() || null,
            contactAddress: nom.address?.trim() || null,
            identityType: nom.identityType || null,
            identityRef: nom.identityRef?.trim() ? encryptField(nom.identityRef.trim()) : null,
            isMinor,
            sharePct: new Prisma.Decimal(nom.sharePct),
            nomineeRef,
            guardianRef: isMinor ? `${nomineeRef}-guardian`.slice(0, 64) : null,
            guardianName: isMinor ? (nom.guardian ?? null) : null,
            guardianRelation: isMinor ? (nom.guardianRelation?.trim() || null) : null,
            guardianPhone: isMinor ? (nom.guardianPhone?.trim() || null) : null,
            guardianIdentityType: isMinor ? (nom.guardianIdentityType || null) : null,
            guardianIdentityRef: isMinor && nom.guardianIdentityRef?.trim()
              ? encryptField(nom.guardianIdentityRef.trim())
              : null,
            declarationAccepted: true,
            onboardingCaseId: onboardingCase.id,
            effectiveFrom: effectiveFromDate,
            evidenceHash,
            makerId: onboardingCase.makerId,
          };
        }),
      });

      if (nomineeDoc) {
        const firstNomineeRef = `${nomineeRevision}-1`.slice(0, 64);
        await tx.nidhiNomineeEvidenceLink.upsert({
          where: {
            tenantId_appType_branchId_memberProfileId_revision_evidencePurpose_personRef: {
              ...scope,
              memberProfileId: member.id,
              revision: nomineeRevision,
              evidencePurpose: 'ONBOARDING_NOMINEE_EVIDENCE',
              personRef: firstNomineeRef,
            },
          },
          create: {
            ...scope,
            memberProfileId: member.id,
            revision: nomineeRevision,
            nominationRef,
            evidencePurpose: 'ONBOARDING_NOMINEE_EVIDENCE',
            personRole: 'NOMINEE',
            personRef: firstNomineeRef,
            documentType: nomineeDoc.documentType,
            encryptedEvidenceId: nomineeDoc.evidenceId,
            reusedFromEvidenceId: nomineeDoc.evidenceId,
            fileName: nomineeDoc.fileName,
            mimeType: nomineeDoc.evidence.mimeType,
            sizeBytes: nomineeDoc.evidence.sizeBytes,
            checksumSha256: nomineeDoc.evidenceDigest,
            scanner: nomineeDoc.scanner,
            scannedAt: nomineeDoc.scannedAt,
            uploadStatus: 'VALIDATED',
            purposeDescription: purposeDescriptionText('ONBOARDING_NOMINEE_EVIDENCE'),
            linkedById: onboardingCase.makerId,
          },
          update: {},
        });
      }

      await tx.auditLog.create({
        data: {
          tenantId: actor.tenantId,
          userId: onboardingCase.makerId,
          action: 'nidhi_nominees_synced_from_onboarding',
          entityType: 'nidhi_member_nominee',
          entityId: member.id,
          newValue: JSON.stringify({
            branchId: actor.branchId,
            onboardingCaseId: onboardingCase.id,
            revision: nomineeRevision,
            nominationRef,
            nomineeCount: onboardingNominees.length,
          }),
        },
      });
    } else {
      // Hydrate missing nomineeName/dateOfBirth/onboardingCaseId on pre-existing rows created before this schema
      for (let idx = 0; idx < existingRows.length; idx += 1) {
        const row = existingRows[idx];
        const sourceNom = onboardingNominees[idx];
        if (!sourceNom) continue;
        const patch: Prisma.NidhiMemberNomineeUpdateInput = {};
        if (!row.nomineeName) patch.nomineeName = sourceNom.name;
        if (!row.dateOfBirth && sourceNom.birthDate) {
          patch.dateOfBirth = sandboxLedgerBusinessDay(sourceNom.birthDate);
          patch.isMinor = calculateApplicantAgeOn(sourceNom.birthDate, effectiveFromStr) < adultAge;
        }
        if (!row.guardianName && sourceNom.guardian) patch.guardianName = sourceNom.guardian;
        if (!row.guardianRelation && sourceNom.guardianRelation) patch.guardianRelation = sourceNom.guardianRelation;
        if (!row.contactPhone && sourceNom.phone) patch.contactPhone = sourceNom.phone;
        if (!row.contactEmail && sourceNom.email) patch.contactEmail = sourceNom.email;
        if (!row.contactAddress && sourceNom.address) patch.contactAddress = sourceNom.address;
        if (!row.identityType && sourceNom.identityType) patch.identityType = sourceNom.identityType;
        if (!row.identityRef && sourceNom.identityRef?.trim()) patch.identityRef = encryptField(sourceNom.identityRef.trim());
        if (!row.onboardingCaseId) patch.onboardingCaseId = onboardingCase.id;
        if (!row.nominationRef) patch.nominationRef = generateNominationRef(member.memberNumber, row.revisionNumber);
        if (Object.keys(patch).length > 0) {
          await tx.nidhiMemberNominee.update({ where: { id: row.id }, data: patch });
        }
      }
      if (nomineeDoc) {
        const firstNomineeRef = existingRows[0].nomineeRef;
        await tx.nidhiNomineeEvidenceLink.upsert({
          where: {
            tenantId_appType_branchId_memberProfileId_revision_evidencePurpose_personRef: {
              ...scope,
              memberProfileId: member.id,
              revision: nomineeRevision,
              evidencePurpose: 'ONBOARDING_NOMINEE_EVIDENCE',
              personRef: firstNomineeRef,
            },
          },
          create: {
            ...scope,
            memberProfileId: member.id,
            revision: nomineeRevision,
            nominationRef: existingRows[0].nominationRef ?? generateNominationRef(member.memberNumber, existingRows[0].revisionNumber),
            evidencePurpose: 'ONBOARDING_NOMINEE_EVIDENCE',
            personRole: 'NOMINEE',
            personRef: firstNomineeRef,
            documentType: nomineeDoc.documentType,
            encryptedEvidenceId: nomineeDoc.evidenceId,
            reusedFromEvidenceId: nomineeDoc.evidenceId,
            fileName: nomineeDoc.fileName,
            mimeType: nomineeDoc.evidence.mimeType,
            sizeBytes: nomineeDoc.evidence.sizeBytes,
            checksumSha256: nomineeDoc.evidenceDigest,
            scanner: nomineeDoc.scanner,
            scannedAt: nomineeDoc.scannedAt,
            uploadStatus: 'VALIDATED',
            purposeDescription: purposeDescriptionText('ONBOARDING_NOMINEE_EVIDENCE'),
            linkedById: onboardingCase.makerId,
          },
          update: {},
        });
      }
    }

    return { syncedRevision: nomineeRevision };
  }

  return { syncedRevision: null };
}

/**
 * Ensures any synced onboarding nomination has an active verifyNominees workflow request
 * owned by the original onboarding Maker so the Checker can independently review it.
 */
export async function ensureOnboardingNomineeWorkflow(actor: Actor, memberProfileId: string) {
  const scope = scopeOf(actor);
  const { syncedRevision } = await runNidhiLedgerTransaction(async (tx) => {
    const res = await syncOnboardingNomineesInTx(tx, actor, memberProfileId);
    return res;
  });
  if (!syncedRevision) return null;

  const rows = await prisma.nidhiMemberNominee.findMany({
    where: { ...scope, memberProfileId, revision: syncedRevision },
    orderBy: { nomineeNumber: 'asc' },
  });
  if (!rows.length || rows.every((r) => r.verifiedAt)) return null;

  const existingWf = await prisma.nidhiWorkflowRequest.findFirst({
    where: {
      ...scope,
      operationKind: 'verifyNominees',
      subjectRef: memberProfileId.toLowerCase(),
      idempotencyKey: syncedRevision,
      stage: { notIn: ['CANCELLED', 'EXPIRED'] },
    },
    select: { id: true, stage: true },
  });
  if (existingWf) {
    if (!rows[0].workflowRequestId) {
      await prisma.nidhiMemberNominee.updateMany({
        where: { ...scope, memberProfileId, revision: syncedRevision },
        data: { workflowRequestId: existingWf.id },
      });
    }
    return existingWf;
  }

  const maker = await prisma.user.findFirst({
    where: { id: rows[0].makerId, tenantId: actor.tenantId, appType: actor.appType, deletedAt: null },
    select: { id: true, role: true },
  });
  const member = await prisma.nidhiMemberProfile.findFirst({
    where: { ...scope, id: memberProfileId },
    select: { memberNumber: true, customer: { select: { name: true } } },
  });
  const links = await prisma.nidhiNomineeEvidenceLink.findMany({
    where: { ...scope, memberProfileId, revision: syncedRevision, replacedAt: null },
    select: { encryptedEvidenceId: true },
  });
  if (!maker || !member) return null;

  const wf = await submitWorkflowRequest(
    { ...scope, userId: maker.id, role: maker.role },
    {
      target: { kind: 'verifyNominees', memberProfileId, revision: syncedRevision },
      businessRef: member.memberNumber,
      subjectLabel: member.customer.name,
      memberName: member.customer.name,
      evidenceArtifactIds: links.map((l) => l.encryptedEvidenceId).filter((id): id is string => Boolean(id)),
      reason: 'Nomination submitted during membership onboarding',
      idempotencyKey: syncedRevision,
    },
  );
  await prisma.nidhiMemberNominee.updateMany({
    where: { ...scope, memberProfileId, revision: syncedRevision },
    data: { workflowRequestId: wf.id },
  });
  return { id: wf.id, stage: wf.stage };
}

export async function getNomineeWorkspace(actor: Actor, memberProfileId: string) {
  const scope = scopeOf(actor);
  await ensureOnboardingNomineeWorkflow(actor, memberProfileId).catch(() => null);

  const member = await prisma.nidhiMemberProfile.findFirstOrThrow({
    where: { ...scope, id: memberProfileId, customer: { ...scope, deletedAt: null } },
    include: {
      customer: { select: { id: true, customerCode: true, name: true, kycStatus: true, phone: true } },
    },
  });

  const [
    policy,
    nomineeRows,
    evidenceLinks,
    legacyProofs,
    onboardingCases,
    workflows,
    depositAccounts,
  ] = await Promise.all([
    loadOnboardingPolicy(prisma, scope),
    prisma.nidhiMemberNominee.findMany({
      where: { ...scope, memberProfileId },
      orderBy: [{ revisionNumber: 'desc' }, { effectiveFrom: 'desc' }, { nomineeNumber: 'asc' }],
    }),
    prisma.nidhiNomineeEvidenceLink.findMany({
      where: { ...scope, memberProfileId, replacedAt: null },
      orderBy: [{ createdAt: 'asc' }],
    }),
    prisma.nidhiNomineeProof.findMany({
      where: { ...scope, memberProfileId },
      orderBy: { createdAt: 'desc' },
      select: { id: true, revision: true, mimeType: true, sizeBytes: true, checksumSha256: true, uploadedById: true, createdAt: true },
    }),
    prisma.nidhiOnboardingCase.findMany({
      where: { ...scope, OR: [{ memberId: memberProfileId }, { customerId: member.customerId }] },
      orderBy: { updatedAt: 'desc' },
      include: {
        revisions: {
          orderBy: { number: 'desc' },
          include: { documents: { include: { evidence: { select: { id: true, mimeType: true, sizeBytes: true, checksumSha256: true, createdAt: true } } } } },
        },
      },
    }),
    prisma.nidhiWorkflowRequest.findMany({
      where: { ...scope, operationKind: 'verifyNominees', subjectRef: memberProfileId.toLowerCase(), stage: { notIn: ['CANCELLED', 'EXPIRED'] } },
      orderBy: [{ revision: 'desc' }, { updatedAt: 'desc' }],
    }),
    prisma.nidhiDepositAccount.findMany({
      where: { ...scope, memberProfileId, status: { notIn: ['closed', 'cancelled', 'rejected'] } },
      select: { id: true, accountNumber: true, kind: true, status: true },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  const userIds = Array.from(new Set(
    nomineeRows.flatMap((r) => [r.makerId, r.checkerId, r.reviewedById].filter((v): v is string => Boolean(v))),
  ));
  const users = userIds.length
    ? await prisma.user.findMany({
        where: { tenantId: actor.tenantId, id: { in: userIds } },
        select: { id: true, name: true, username: true },
      })
    : [];
  const userName = new Map(users.map((u) => [u.id, u.name || u.username]));

  const adultAge = policy?.nomineeAdultAge ?? 18;
  const todayStr = formatBusinessDate(new Date());

  // Build eligible reusable evidence pool (only documents belonging to THIS member/nominee, never member's own KYC identity docs as nominee ID)
  const eligibleExistingDocuments: Array<{
    sourceKind: 'ENCRYPTED_EVIDENCE' | 'NOMINEE_PROOF';
    sourceId: string;
    label: string;
    fileName: string;
    documentType: string;
    mimeType: string;
    sizeBytes: number;
    origin: string;
    eligiblePurposes: NomineeEvidencePurpose[];
    createdAt: string;
  }> = [];

  const memberKycDocuments: Array<{
    documentId: string;
    requirement: string;
    documentType: string;
    fileName: string;
    reasonNotNomineeProof: string;
  }> = [];

  const seenSource = new Set<string>();
  for (const c of onboardingCases) {
    for (const r of c.revisions) {
      for (const doc of r.documents) {
        if (doc.requirement === 'nominee') {
          const key = `ENC:${doc.evidenceId}`;
          if (!seenSource.has(key)) {
            seenSource.add(key);
            eligibleExistingDocuments.push({
              sourceKind: 'ENCRYPTED_EVIDENCE',
              sourceId: doc.evidenceId,
              label: `${c.caseRef} (Rev ${r.number}) · ${doc.fileName}`,
              fileName: doc.fileName,
              documentType: doc.documentType,
              mimeType: doc.evidence.mimeType,
              sizeBytes: doc.evidence.sizeBytes,
              origin: `Onboarding ${c.caseRef}`,
              eligiblePurposes: ['NOMINEE_IDENTITY_PROOF', 'ONBOARDING_NOMINEE_EVIDENCE', 'OTHER_SUPPORTING'],
              createdAt: doc.evidence.createdAt.toISOString(),
            });
          }
        } else {
          memberKycDocuments.push({
            documentId: doc.id,
            requirement: doc.requirement,
            documentType: doc.documentType,
            fileName: doc.fileName,
            reasonNotNomineeProof: 'Belongs to member KYC identity/tax/address; cannot substitute for nominee proof.',
          });
        }
      }
    }
  }

  for (const proof of legacyProofs) {
    const key = `PROOF:${proof.id}`;
    if (!seenSource.has(key)) {
      seenSource.add(key);
      eligibleExistingDocuments.push({
        sourceKind: 'NOMINEE_PROOF',
        sourceId: proof.id,
        label: `Nominee Proof (${proof.revision})`,
        fileName: `nominee-proof-${proof.revision}.${proof.mimeType === 'application/pdf' ? 'pdf' : proof.mimeType === 'image/png' ? 'png' : 'jpg'}`,
        documentType: 'NOMINEE_PROOF',
        mimeType: proof.mimeType,
        sizeBytes: proof.sizeBytes,
        origin: `Nomination Revision ${proof.revision}`,
        eligiblePurposes: ['NOMINEE_IDENTITY_PROOF', 'ONBOARDING_NOMINEE_EVIDENCE', 'OTHER_SUPPORTING'],
        createdAt: proof.createdAt.toISOString(),
      });
    }
  }

  for (const link of evidenceLinks) {
    if (link.encryptedEvidenceId && !seenSource.has(`ENC:${link.encryptedEvidenceId}`)) {
      seenSource.add(`ENC:${link.encryptedEvidenceId}`);
      eligibleExistingDocuments.push({
        sourceKind: 'ENCRYPTED_EVIDENCE',
        sourceId: link.encryptedEvidenceId,
        label: `${link.fileName} (${link.evidencePurpose})`,
        fileName: link.fileName,
        documentType: link.documentType,
        mimeType: link.mimeType,
        sizeBytes: link.sizeBytes,
        origin: `Nomination ${link.nominationRef ?? link.revision}`,
        eligiblePurposes: [link.evidencePurpose as NomineeEvidencePurpose, 'OTHER_SUPPORTING'],
        createdAt: link.createdAt.toISOString(),
      });
    }
  }

  // Group nominee rows by revision
  const rowsByRevision = new Map<string, typeof nomineeRows>();
  for (const row of nomineeRows) {
    const list = rowsByRevision.get(row.revision) ?? [];
    list.push(row);
    rowsByRevision.set(row.revision, list);
  }

  const depositMap = new Map(depositAccounts.map((d) => [d.id, d]));

  const revisions = Array.from(rowsByRevision.entries()).map(([revision, rows]) => {
    const head = rows[0];
    const wf = workflows.find((w) => {
      const p = w.payloadJson as Record<string, unknown> | null;
      return w.id === head.workflowRequestId || p?.revision === revision || w.idempotencyKey === revision;
    }) ?? null;

    let derivedStatus = head.status;
    if (head.verifiedAt && derivedStatus !== 'SUPERSEDED') derivedStatus = 'VERIFIED';
    else if (wf?.stage === 'RETURNED' && derivedStatus === 'SUBMITTED') derivedStatus = 'RETURNED';
    else if (wf?.stage === 'REJECTED' && derivedStatus === 'SUBMITTED') derivedStatus = 'REJECTED';

    const revLinks = evidenceLinks.filter((l) => l.revision === revision);
    const matchingLegacyProof = legacyProofs.find((p) => p.revision === revision);
    const formattedLinks = revLinks.map((l) => ({
      id: l.id,
      evidencePurpose: l.evidencePurpose as NomineeEvidencePurpose,
      personRole: l.personRole as NomineePersonRole,
      personRef: l.personRef,
      documentType: l.documentType,
      sourceKind: (l.encryptedEvidenceId ? 'ENCRYPTED_EVIDENCE' : 'NOMINEE_PROOF') as 'ENCRYPTED_EVIDENCE' | 'NOMINEE_PROOF',
      sourceId: l.encryptedEvidenceId ?? l.nomineeProofId ?? l.id,
      reusedFromEvidenceId: l.reusedFromEvidenceId,
      fileName: l.fileName,
      mimeType: l.mimeType,
      sizeBytes: l.sizeBytes,
      scanner: l.scanner,
      scannedAt: l.scannedAt.toISOString(),
      uploadStatus: l.uploadStatus,
      purposeDescription: l.purposeDescription ?? purposeDescriptionText(l.evidencePurpose as NomineeEvidencePurpose),
      checksumSha256: l.checksumSha256,
    }));

    // Surface legacy NidhiNomineeProof if not yet wrapped in NidhiNomineeEvidenceLink
    if (matchingLegacyProof && !formattedLinks.some((l) => l.sourceKind === 'NOMINEE_PROOF' && l.sourceId === matchingLegacyProof.id)) {
      formattedLinks.push({
        id: matchingLegacyProof.id,
        evidencePurpose: 'ONBOARDING_NOMINEE_EVIDENCE',
        personRole: 'NOMINEE',
        personRef: head.nomineeRef,
        documentType: 'NOMINEE_PROOF',
        sourceKind: 'NOMINEE_PROOF',
        sourceId: matchingLegacyProof.id,
        reusedFromEvidenceId: null,
        fileName: `nominee-proof-${revision}.${matchingLegacyProof.mimeType === 'application/pdf' ? 'pdf' : matchingLegacyProof.mimeType === 'image/png' ? 'png' : 'jpg'}`,
        mimeType: matchingLegacyProof.mimeType,
        sizeBytes: matchingLegacyProof.sizeBytes,
        scanner: 'builtin',
        scannedAt: matchingLegacyProof.createdAt.toISOString(),
        uploadStatus: 'VALIDATED',
        purposeDescription: purposeDescriptionText('ONBOARDING_NOMINEE_EVIDENCE'),
        checksumSha256: matchingLegacyProof.checksumSha256,
      });
    }

    const mappedNominees = rows.map((r) => {
      const dobStr = safeIsoDate(r.dateOfBirth);
      const isMinor = dobStr ? calculateApplicantAgeOn(dobStr, todayStr) < adultAge : r.isMinor || Boolean(r.guardianRef);
      const rawId = decryptField(r.identityRef);
      const rawGuardianId = decryptField(r.guardianIdentityRef);
      return {
        id: r.id,
        nomineeNumber: r.nomineeNumber,
        nomineeRef: r.nomineeRef,
        nomineeName: r.nomineeName || r.nomineeRef,
        relationship: r.relationship,
        dateOfBirth: dobStr,
        ageYears: dobStr ? calculateApplicantAgeOn(dobStr, todayStr) : null,
        isMinor,
        contactPhone: r.contactPhone ?? '',
        contactEmail: r.contactEmail ?? '',
        contactAddress: r.contactAddress ?? '',
        identityType: r.identityType ?? '',
        maskedIdentityRef: maskIdentity(rawId),
        sharePct: r.sharePct.toFixed(2),
        guardianRef: r.guardianRef,
        guardianName: r.guardianName || r.guardianRef || '',
        guardianRelation: r.guardianRelation ?? '',
        guardianDob: safeIsoDate(r.guardianDob) ?? '',
        guardianPhone: r.guardianPhone ?? '',
        guardianIdentityType: r.guardianIdentityType ?? '',
        maskedGuardianIdentityRef: maskIdentity(rawGuardianId),
      };
    });

    const totalSharePct = mappedNominees.reduce((sum, n) => sum + Number(n.sharePct), 0);
    const deposit = head.depositAccountId ? depositMap.get(head.depositAccountId) : null;

    // Document checklist per revision
    const checklist: Array<{
      slotKey: string;
      evidencePurpose: NomineeEvidencePurpose;
      personRole: NomineePersonRole;
      personRef: string;
      personLabel: string;
      required: boolean;
      reason: string;
      satisfied: boolean;
      linkedEvidenceId: string | null;
      fileName: string | null;
      uploadStatus: string | null;
    }> = [];

    for (const nom of mappedNominees) {
      const idMatch = formattedLinks.find(
        (l) =>
          (l.evidencePurpose === 'NOMINEE_IDENTITY_PROOF' || l.evidencePurpose === 'ONBOARDING_NOMINEE_EVIDENCE') &&
          (l.personRef === nom.nomineeRef || mappedNominees.length === 1),
      );
      checklist.push({
        slotKey: `NOMINEE_IDENTITY_PROOF:${nom.nomineeRef}`,
        evidencePurpose: 'NOMINEE_IDENTITY_PROOF',
        personRole: 'NOMINEE',
        personRef: nom.nomineeRef,
        personLabel: nom.nomineeName,
        required: true,
        reason: purposeDescriptionText('NOMINEE_IDENTITY_PROOF'),
        satisfied: Boolean(idMatch && idMatch.uploadStatus === 'VALIDATED'),
        linkedEvidenceId: idMatch?.id ?? null,
        fileName: idMatch?.fileName ?? null,
        uploadStatus: idMatch?.uploadStatus ?? null,
      });

      if (nom.isMinor) {
        const gRef = nom.guardianRef || `${nom.nomineeRef}-guardian`;
        const gMatch = formattedLinks.find(
          (l) => l.evidencePurpose === 'GUARDIAN_IDENTITY_PROOF' && l.personRef === gRef,
        );
        checklist.push({
          slotKey: `GUARDIAN_IDENTITY_PROOF:${gRef}`,
          evidencePurpose: 'GUARDIAN_IDENTITY_PROOF',
          personRole: 'GUARDIAN',
          personRef: gRef,
          personLabel: nom.guardianName || `${nom.nomineeName} Guardian`,
          required: true,
          reason: purposeDescriptionText('GUARDIAN_IDENTITY_PROOF'),
          satisfied: Boolean(gMatch && gMatch.uploadStatus === 'VALIDATED'),
          linkedEvidenceId: gMatch?.id ?? null,
          fileName: gMatch?.fileName ?? null,
          uploadStatus: gMatch?.uploadStatus ?? null,
        });
      }
    }

    const declMatch = formattedLinks.find((l) => l.evidencePurpose === 'NOMINATION_DECLARATION');
    checklist.push({
      slotKey: `NOMINATION_DECLARATION:${member.id}`,
      evidencePurpose: 'NOMINATION_DECLARATION',
      personRole: 'MEMBER',
      personRef: member.id,
      personLabel: member.customer.name,
      required: true,
      reason: purposeDescriptionText('NOMINATION_DECLARATION'),
      satisfied: Boolean(declMatch && declMatch.uploadStatus === 'VALIDATED'),
      linkedEvidenceId: declMatch?.id ?? null,
      fileName: declMatch?.fileName ?? null,
      uploadStatus: declMatch?.uploadStatus ?? null,
    });

    const checksPassed = wf && Array.isArray(wf.checksJson)
      ? (wf.checksJson as Array<{ status?: string }>).filter((c) => c.status === 'PASSED').length
      : 0;
    const checksTotal = wf && Array.isArray(wf.checksJson) ? (wf.checksJson as unknown[]).length : 0;

    return {
      revision,
      nominationRef: head.nominationRef ?? generateNominationRef(member.memberNumber, head.revisionNumber),
      revisionNumber: head.revisionNumber,
      status: derivedStatus,
      scopeType: head.scopeType as 'MEMBER' | 'ACCOUNT',
      depositAccountId: head.depositAccountId,
      depositAccountLabel: deposit ? `${deposit.accountNumber} (${deposit.kind})` : null,
      effectiveFrom: head.effectiveFrom.toISOString().slice(0, 10),
      declarationAccepted: head.declarationAccepted,
      onboardingCaseId: head.onboardingCaseId,
      workflowRequestId: wf?.id ?? head.workflowRequestId ?? null,
      workflowStage: wf?.stage ?? null,
      workflowRevision: wf?.revision ?? null,
      checksPassed,
      checksTotal,
      makerId: head.makerId,
      makerName: userName.get(head.makerId) ?? 'Maker',
      checkerId: head.checkerId,
      checkerName: head.checkerId ? (userName.get(head.checkerId) ?? 'Checker') : null,
      verifiedAt: head.verifiedAt?.toISOString() ?? null,
      reviewedAt: head.reviewedAt?.toISOString() ?? null,
      reviewNotes: head.reviewNotes ?? wf?.reviewNotes ?? null,
      returnReason: head.returnReason ?? wf?.returnReason ?? null,
      supersededAt: head.supersededAt?.toISOString() ?? null,
      supersededByRevision: head.supersededByRevision ?? null,
      totalSharePct: totalSharePct.toFixed(2),
      allocationValid: Math.abs(totalSharePct - 100) < 0.001,
      nominees: mappedNominees,
      evidenceLinks: formattedLinks,
      checklist,
      evidenceHash: head.evidenceHash,
    };
  });

  const currentVerifiedRevision = revisions.find((r) => r.status === 'VERIFIED' && r.scopeType === 'MEMBER') ??
    revisions.find((r) => r.status === 'VERIFIED') ?? null;
  const activePendingRevision = revisions.find(
    (r) =>
      ['SUBMITTED', 'IN_REVIEW', 'DRAFT', 'RETURNED'].includes(r.status) &&
      (!currentVerifiedRevision ||
        r.scopeType !== currentVerifiedRevision.scopeType ||
        r.revisionNumber > currentVerifiedRevision.revisionNumber),
  ) ?? null;

  // Build diff between currentVerifiedRevision and proposed activePendingRevision
  const revisionDiff: Array<{ field: string; previous: string; proposed: string }> = [];
  if (currentVerifiedRevision && activePendingRevision && currentVerifiedRevision.revision !== activePendingRevision.revision) {
    const prevSummary = currentVerifiedRevision.nominees
      .map((n) => `${n.nomineeName} (${n.relationship}, ${n.sharePct}%${n.isMinor ? ', Minor' : ''})`)
      .join('; ');
    const nextSummary = activePendingRevision.nominees
      .map((n) => `${n.nomineeName} (${n.relationship}, ${n.sharePct}%${n.isMinor ? ', Minor' : ''})`)
      .join('; ');
    if (prevSummary !== nextSummary) {
      revisionDiff.push({ field: 'Nominees & Allocations', previous: prevSummary || 'None', proposed: nextSummary || 'None' });
    }
    if (currentVerifiedRevision.effectiveFrom !== activePendingRevision.effectiveFrom) {
      revisionDiff.push({
        field: 'Effective Date',
        previous: currentVerifiedRevision.effectiveFrom,
        proposed: activePendingRevision.effectiveFrom,
      });
    }
    if (currentVerifiedRevision.evidenceLinks.length !== activePendingRevision.evidenceLinks.length) {
      revisionDiff.push({
        field: 'Evidence Documents',
        previous: `${currentVerifiedRevision.evidenceLinks.length} linked`,
        proposed: `${activePendingRevision.evidenceLinks.length} linked`,
      });
    }
  }

  // Deferral info from onboarding if 0 nominees
  const latestCase = onboardingCases[0] ?? null;
  const latestCaseData = (latestCase?.revisions[0]?.data ?? {}) as { membership?: { nominationDeclinedReason?: string } };
  const deferralReason = latestCaseData.membership?.nominationDeclinedReason ?? null;

  const responsibleRole: 'MAKER' | 'CHECKER' | 'COMPLETED' = activePendingRevision
    ? ['SUBMITTED', 'IN_REVIEW'].includes(activePendingRevision.status)
      ? 'CHECKER'
      : 'MAKER'
    : currentVerifiedRevision
      ? 'COMPLETED'
      : 'MAKER';

  return {
    member: {
      id: member.id,
      memberNumber: member.memberNumber,
      membershipStatus: member.membershipStatus,
      customerId: member.customerId,
      customerCode: member.customer.customerCode,
      name: member.customer.name,
      kycStatus: member.customer.kycStatus,
      maskedPhone: maskIdentity(member.customer.phone),
    },
    policy: {
      nomineeAdultAge: adultAge,
      allowNominationDeferral: policy?.allowNominationDeferral ?? true,
    },
    deferralReason,
    onboardingCaseId: latestCase?.id ?? null,
    onboardingCaseRef: latestCase?.caseRef ?? null,
    responsibleRole,
    currentVerifiedRevision,
    activePendingRevision,
    revisions,
    revisionDiff,
    depositAccounts,
    eligibleExistingDocuments,
    memberKycDocuments,
  };
}

export async function saveNomineeDraft(
  actor: Actor,
  rawInput: z.input<typeof saveNomineeDraftSchema>,
) {
  const input = saveNomineeDraftSchema.parse(rawInput);
  const scope = scopeOf(actor);

  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    if (await isNidhiDemoViewerInTx(tx, actor.tenantId, actor.userId)) {
      throw new Error('NIDHI_POLICY_AUTHORITY_DENIED');
    }
    const member = await requireNidhiMember(tx, actor, input.memberProfileId);
    const policy = await loadOnboardingPolicy(tx, scope);
    const adultAge = policy?.nomineeAdultAge ?? 18;
    const effectiveFromDate = sandboxLedgerBusinessDay(input.effectiveFrom);

    if (input.scopeType === 'ACCOUNT') {
      if (!input.depositAccountId) throw new Error('NIDHI_NOMINEE_DEPOSIT_ACCOUNT_REQUIRED');
      const acct = await tx.nidhiDepositAccount.findFirst({
        where: { ...scope, id: input.depositAccountId, memberProfileId: member.id },
        select: { id: true },
      });
      if (!acct) throw new Error('NIDHI_DEPOSIT_NOT_FOUND');
    }

    const evaluated = validateMinorAndShares(input.nominees, input.effectiveFrom, adultAge, false);

    let targetRevision = input.revision;
    let existingRows: Awaited<ReturnType<typeof tx.nidhiMemberNominee.findMany>> = [];
    if (targetRevision) {
      existingRows = await tx.nidhiMemberNominee.findMany({
        where: { ...scope, memberProfileId: member.id, revision: targetRevision },
        orderBy: { nomineeNumber: 'asc' },
      });
      if (existingRows.length > 0 && !['DRAFT', 'RETURNED'].includes(existingRows[0].status)) {
        throw new Error('NIDHI_NOMINEE_REVISION_LOCKED');
      }
      if (existingRows.length > 0 && existingRows[0].status === 'RETURNED') {
        // Returned revisions remain preserved in history; edits advance to a successor DRAFT revision
        targetRevision = undefined;
        existingRows = [];
      }
    }

    const allRevs = await tx.nidhiMemberNominee.findMany({
      where: { ...scope, memberProfileId: member.id },
      select: { revisionNumber: true },
    });
    const nextRevNo = existingRows[0]?.revisionNumber ?? (allRevs.reduce((m, r) => Math.max(m, r.revisionNumber), 0) + 1);
    const revision = targetRevision ?? `nom-${member.memberNumber.replace(/[^a-z0-9]/gi, '').slice(-8).toLowerCase()}-r${nextRevNo}-${randomUUID().slice(0, 6)}`.slice(0, 64);
    const nominationRef = existingRows[0]?.nominationRef ?? generateNominationRef(member.memberNumber, nextRevNo);

    const existingLinks = await tx.nidhiNomineeEvidenceLink.findMany({
      where: { ...scope, memberProfileId: member.id, revision, replacedAt: null },
      select: { checksumSha256: true },
    });

    if (existingRows.length > 0) {
      await tx.nidhiMemberNominee.deleteMany({
        where: { ...scope, memberProfileId: member.id, revision, status: 'DRAFT' },
      });
    }

    const evidenceHash = computeNomineeDigest(
      evaluated.map((n, idx) => ({
        nomineeNumber: idx + 1,
        nomineeRef: n.nomineeRef,
        relationship: n.relationship,
        sharePct: n.shareDecimal,
        guardianRef: n.guardianRef,
        effectiveFrom: effectiveFromDate,
      })),
      existingLinks.map((l) => l.checksumSha256),
    );

    await tx.nidhiMemberNominee.createMany({
      data: evaluated.map((n, idx) => ({
        ...scope,
        memberProfileId: member.id,
        revision,
        nominationRef,
        revisionNumber: nextRevNo,
        status: 'DRAFT',
        scopeType: input.scopeType,
        depositAccountId: input.scopeType === 'ACCOUNT' ? (input.depositAccountId ?? null) : null,
        nomineeNumber: idx + 1,
        nomineeName: n.nomineeName,
        relationship: n.relationship,
        dateOfBirth: sandboxLedgerBusinessDay(n.dateOfBirth),
        contactPhone: n.contactPhone || null,
        contactEmail: n.contactEmail || null,
        contactAddress: n.contactAddress || null,
        identityType: n.identityType ?? null,
        identityRef: n.identityRef ? encryptField(n.identityRef.trim().toUpperCase()) : null,
        isMinor: n.isMinor,
        sharePct: n.shareDecimal,
        nomineeRef: n.nomineeRef,
        guardianRef: n.guardianRef,
        guardianName: n.isMinor ? (n.guardianName || null) : null,
        guardianRelation: n.isMinor ? (n.guardianRelation || null) : null,
        guardianDob: n.isMinor && n.guardianDob ? sandboxLedgerBusinessDay(n.guardianDob) : null,
        guardianPhone: n.isMinor ? (n.guardianPhone || null) : null,
        guardianIdentityType: n.isMinor ? (n.guardianIdentityType ?? null) : null,
        guardianIdentityRef: n.isMinor && n.guardianIdentityRef ? encryptField(n.guardianIdentityRef.trim().toUpperCase()) : null,
        declarationAccepted: input.declarationAccepted,
        effectiveFrom: effectiveFromDate,
        evidenceHash,
        makerId: actor.userId,
      })),
    });

    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'nidhi_nominee_draft_saved',
        entityType: 'nidhi_member_nominee',
        entityId: member.id,
        newValue: JSON.stringify({ branchId: actor.branchId, revision, nominationRef, nomineeCount: evaluated.length }),
      },
    });

    return { revision, nominationRef, revisionNumber: nextRevNo, nomineeCount: evaluated.length };
  });
}

export async function uploadNomineeEvidence(
  actor: Actor,
  rawMeta: z.input<typeof uploadNomineeEvidenceMetaSchema>,
  fileNameRaw: string,
  content: Buffer,
  mimeType: string,
) {
  const meta = uploadNomineeEvidenceMetaSchema.parse(rawMeta);
  const scope = scopeOf(actor);
  const fileName = fileNameRaw.replace(/[\u0000-\u001f\u007f/\\]/g, '_').slice(0, 150) || 'evidence.pdf';

  const prepared = await prepareEncryptedEvidence(content, mimeType, {
    scope: { ...scope, category: 'NOMINEE', subjectRef: meta.memberProfileId },
    uploadedById: actor.userId,
  });

  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    await requireNidhiMember(tx, actor, meta.memberProfileId);

    const rows = await tx.nidhiMemberNominee.findMany({
      where: { ...scope, memberProfileId: meta.memberProfileId, revision: meta.revision },
      orderBy: { nomineeNumber: 'asc' },
    });
    if (!rows.length) throw new Error('NIDHI_NOMINEE_REVISION_REQUIRED');
    if (!['DRAFT', 'SUBMITTED', 'RETURNED'].includes(rows[0].status) || rows[0].verifiedAt) {
      throw new Error('NIDHI_NOMINEE_REVISION_LOCKED');
    }

    const evRev = `nom-${meta.revision}-${meta.evidencePurpose}-${randomUUID().slice(0, 8)}`.slice(0, 64);
    const stored = await storeEncryptedEvidenceInTx(
      tx,
      { ...scope, category: 'NOMINEE', subjectRef: meta.memberProfileId, revision: evRev },
      actor.userId,
      prepared,
    );

    const link = await tx.nidhiNomineeEvidenceLink.upsert({
      where: {
        tenantId_appType_branchId_memberProfileId_revision_evidencePurpose_personRef: {
          ...scope,
          memberProfileId: meta.memberProfileId,
          revision: meta.revision,
          evidencePurpose: meta.evidencePurpose,
          personRef: meta.personRef,
        },
      },
      create: {
        ...scope,
        memberProfileId: meta.memberProfileId,
        revision: meta.revision,
        nominationRef: rows[0].nominationRef,
        evidencePurpose: meta.evidencePurpose,
        personRole: meta.personRole,
        personRef: meta.personRef,
        documentType: meta.documentType,
        encryptedEvidenceId: stored.id,
        fileName,
        mimeType: prepared.mimeType,
        sizeBytes: prepared.sizeBytes,
        checksumSha256: prepared.checksumSha256,
        scanner: prepared.scanner,
        scannedAt: new Date(prepared.scannedAt),
        uploadStatus: 'VALIDATED',
        purposeDescription: purposeDescriptionText(meta.evidencePurpose),
        linkedById: actor.userId,
      },
      update: {
        documentType: meta.documentType,
        encryptedEvidenceId: stored.id,
        nomineeProofId: null,
        reusedFromEvidenceId: null,
        fileName,
        mimeType: prepared.mimeType,
        sizeBytes: prepared.sizeBytes,
        checksumSha256: prepared.checksumSha256,
        scanner: prepared.scanner,
        scannedAt: new Date(prepared.scannedAt),
        uploadStatus: 'VALIDATED',
        linkedById: actor.userId,
        replacedAt: null,
      },
    });

    const allLinks = await tx.nidhiNomineeEvidenceLink.findMany({
      where: { ...scope, memberProfileId: meta.memberProfileId, revision: meta.revision, replacedAt: null },
      select: { checksumSha256: true },
    });
    const nextHash = computeNomineeDigest(rows, allLinks.map((l) => l.checksumSha256));
    await tx.nidhiMemberNominee.updateMany({
      where: { ...scope, memberProfileId: meta.memberProfileId, revision: meta.revision },
      data: { evidenceHash: nextHash },
    });

    return { linkId: link.id, evidenceId: stored.id, fileName: link.fileName, uploadStatus: link.uploadStatus };
  });
}

export async function reuseExistingNomineeEvidence(
  actor: Actor,
  rawInput: z.input<typeof linkExistingNomineeEvidenceSchema>,
) {
  const input = linkExistingNomineeEvidenceSchema.parse(rawInput);
  const scope = scopeOf(actor);

  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    const member = await requireNidhiMember(tx, actor, input.memberProfileId);
    const rows = await tx.nidhiMemberNominee.findMany({
      where: { ...scope, memberProfileId: member.id, revision: input.revision },
      orderBy: { nomineeNumber: 'asc' },
    });
    if (!rows.length) throw new Error('NIDHI_NOMINEE_REVISION_REQUIRED');
    if (!['DRAFT', 'SUBMITTED', 'RETURNED'].includes(rows[0].status) || rows[0].verifiedAt) {
      throw new Error('NIDHI_NOMINEE_REVISION_LOCKED');
    }

    // Verify strict ownership: document MUST belong to this exact member or their onboarding case
    const memberCases = await tx.nidhiOnboardingCase.findMany({
      where: { ...scope, OR: [{ memberId: member.id }, { customerId: member.customerId }] },
      select: { id: true },
    });
    const allowedSubjectRefs = new Set([member.id, member.customerId, ...memberCases.map((c) => c.id)]);

    let fileName = 'supporting-document.pdf';
    let mimeType = 'application/pdf';
    let sizeBytes = 0;
    let checksumSha256 = '';
    let encryptedEvidenceId: string | null = null;
    let nomineeProofId: string | null = null;

    if (input.sourceKind === 'ENCRYPTED_EVIDENCE') {
      const ev = await tx.nidhiEncryptedEvidence.findFirst({
        where: { ...scope, id: input.sourceId },
      });
      if (!ev || !allowedSubjectRefs.has(ev.subjectRef)) {
        throw new Error('NIDHI_EVIDENCE_CROSS_MEMBER_DENIED');
      }
      // Reject member's own KYC identity/tax/address documents when used as nominee identity proof
      if (input.evidencePurpose === 'NOMINEE_IDENTITY_PROOF' || input.evidencePurpose === 'GUARDIAN_IDENTITY_PROOF') {
        const onboardingDoc = await tx.nidhiOnboardingDocument.findFirst({
          where: { evidenceId: ev.id },
          select: { requirement: true, fileName: true },
        });
        if (onboardingDoc && onboardingDoc.requirement !== 'nominee') {
          throw new Error('NIDHI_MEMBER_ID_NOT_NOMINEE_PROOF');
        }
        if (onboardingDoc?.fileName) fileName = onboardingDoc.fileName;
      }
      if (fileName === 'supporting-document.pdf') {
        const ext = ev.mimeType === 'application/pdf' ? 'pdf' : ev.mimeType === 'image/png' ? 'png' : 'jpg';
        fileName = `reused-evidence-${ev.id.slice(-8)}.${ext}`;
      }
      mimeType = ev.mimeType;
      sizeBytes = ev.sizeBytes;
      checksumSha256 = ev.checksumSha256;
      encryptedEvidenceId = ev.id;
    } else {
      const proof = await tx.nidhiNomineeProof.findFirst({
        where: { ...scope, id: input.sourceId },
      });
      if (!proof || proof.memberProfileId !== member.id) {
        throw new Error('NIDHI_EVIDENCE_CROSS_MEMBER_DENIED');
      }
      const ext = proof.mimeType === 'application/pdf' ? 'pdf' : proof.mimeType === 'image/png' ? 'png' : 'jpg';
      fileName = `nominee-proof-${proof.revision}.${ext}`;
      mimeType = proof.mimeType;
      sizeBytes = proof.sizeBytes;
      checksumSha256 = proof.checksumSha256;
      nomineeProofId = proof.id;
    }

    const link = await tx.nidhiNomineeEvidenceLink.upsert({
      where: {
        tenantId_appType_branchId_memberProfileId_revision_evidencePurpose_personRef: {
          ...scope,
          memberProfileId: member.id,
          revision: input.revision,
          evidencePurpose: input.evidencePurpose,
          personRef: input.personRef,
        },
      },
      create: {
        ...scope,
        memberProfileId: member.id,
        revision: input.revision,
        nominationRef: rows[0].nominationRef,
        evidencePurpose: input.evidencePurpose,
        personRole: input.personRole,
        personRef: input.personRef,
        documentType: input.documentType,
        encryptedEvidenceId,
        nomineeProofId,
        reusedFromEvidenceId: input.sourceId,
        fileName,
        mimeType,
        sizeBytes,
        checksumSha256,
        scanner: 'reused-verified',
        scannedAt: new Date(),
        uploadStatus: 'VALIDATED',
        purposeDescription: purposeDescriptionText(input.evidencePurpose),
        linkedById: actor.userId,
      },
      update: {
        documentType: input.documentType,
        encryptedEvidenceId,
        nomineeProofId,
        reusedFromEvidenceId: input.sourceId,
        fileName,
        mimeType,
        sizeBytes,
        checksumSha256,
        uploadStatus: 'VALIDATED',
        linkedById: actor.userId,
        replacedAt: null,
      },
    });

    const allLinks = await tx.nidhiNomineeEvidenceLink.findMany({
      where: { ...scope, memberProfileId: member.id, revision: input.revision, replacedAt: null },
      select: { checksumSha256: true },
    });
    const nextHash = computeNomineeDigest(rows, allLinks.map((l) => l.checksumSha256));
    await tx.nidhiMemberNominee.updateMany({
      where: { ...scope, memberProfileId: member.id, revision: input.revision },
      data: { evidenceHash: nextHash },
    });

    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'nidhi_nominee_evidence_reused',
        entityType: 'nidhi_member_nominee',
        entityId: member.id,
        newValue: JSON.stringify({
          branchId: actor.branchId,
          revision: input.revision,
          evidencePurpose: input.evidencePurpose,
          personRef: input.personRef,
          sourceId: input.sourceId,
        }),
      },
    });

    return { linkId: link.id, fileName: link.fileName, uploadStatus: link.uploadStatus };
  });
}

export async function submitNomineeRevision(
  actor: Actor,
  rawInput: z.input<typeof submitNomineeRevisionSchema>,
) {
  const input = submitNomineeRevisionSchema.parse(rawInput);
  const scope = scopeOf(actor);

  const prep = await runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    const member = await requireNidhiMember(tx, actor, input.memberProfileId);
    const rows = await tx.nidhiMemberNominee.findMany({
      where: { ...scope, memberProfileId: member.id, revision: input.revision },
      orderBy: { nomineeNumber: 'asc' },
    });
    if (!rows.length) throw new Error('NIDHI_NOMINEE_REVISION_REQUIRED');
    if (rows[0].status === 'SUBMITTED' || rows[0].status === 'IN_REVIEW' || rows[0].verifiedAt) {
      throw new Error('NIDHI_NOMINEE_ALREADY_SUBMITTED');
    }
    if (rows[0].status !== 'DRAFT') {
      throw new Error('NIDHI_NOMINEE_REVISION_LOCKED');
    }
    if (!input.declarationAccepted) {
      throw new Error('NIDHI_NOMINATION_DECLARATION_REQUIRED');
    }

    const policy = await loadOnboardingPolicy(tx, scope);
    const adultAge = policy?.nomineeAdultAge ?? 18;
    const effectiveStr = rows[0].effectiveFrom.toISOString().slice(0, 10);

    const links = await tx.nidhiNomineeEvidenceLink.findMany({
      where: { ...scope, memberProfileId: member.id, revision: input.revision, replacedAt: null },
    });
    if (links.some((l) => l.uploadStatus !== 'VALIDATED')) {
      throw new Error('NIDHI_NOMINEE_EVIDENCE_INVALID');
    }

    const hasDeclarationDoc = links.some((l) => l.evidencePurpose === 'NOMINATION_DECLARATION');
    if (!hasDeclarationDoc) {
      throw new Error('NIDHI_NOMINATION_DECLARATION_DOCUMENT_REQUIRED');
    }

    const totalShare = rows.reduce((sum, r) => sum.plus(r.sharePct), new Prisma.Decimal(0));
    if (!totalShare.eq(100)) throw new Error('NIDHI_NOMINEE_DISTRIBUTION');

    for (const row of rows) {
      const dobStr = safeIsoDate(row.dateOfBirth);
      const isMinor = dobStr ? calculateApplicantAgeOn(dobStr, effectiveStr) < adultAge : row.isMinor;
      if (isMinor) {
        if (!row.guardianName?.trim() || !row.guardianRelation?.trim()) {
          throw new Error('NIDHI_NOMINEE_GUARDIAN_REQUIRED');
        }
        const gRef = row.guardianRef || `${row.nomineeRef}-guardian`;
        const hasGuardianDoc = links.some(
          (l) => l.evidencePurpose === 'GUARDIAN_IDENTITY_PROOF' && l.personRef === gRef,
        );
        if (!hasGuardianDoc) {
          throw new Error('NIDHI_NOMINEE_GUARDIAN_PROOF_REQUIRED');
        }
      }
      const hasNomineeDoc = links.some(
        (l) =>
          (l.evidencePurpose === 'NOMINEE_IDENTITY_PROOF' || l.evidencePurpose === 'ONBOARDING_NOMINEE_EVIDENCE') &&
          (l.personRef === row.nomineeRef || rows.length === 1),
      );
      if (!hasNomineeDoc) {
        throw new Error('NIDHI_NOMINEE_PROOF_REQUIRED');
      }
    }

    const customer = await tx.customer.findFirstOrThrow({
      where: { id: member.customerId, ...scope },
      select: { name: true },
    });

    await tx.nidhiMemberNominee.updateMany({
      where: { ...scope, memberProfileId: member.id, revision: input.revision, status: 'DRAFT' },
      data: { status: 'SUBMITTED', declarationAccepted: true },
    });

    return {
      memberNumber: member.memberNumber,
      memberName: customer.name,
      nominationRef: rows[0].nominationRef ?? input.revision,
      evidenceIds: links.map((l) => l.encryptedEvidenceId).filter((id): id is string => Boolean(id)),
    };
  });

  const wf = await submitWorkflowRequest(actor, {
    target: { kind: 'verifyNominees', memberProfileId: input.memberProfileId, revision: input.revision },
    businessRef: prep.nominationRef,
    subjectLabel: `${prep.memberNumber} · ${prep.memberName}`,
    memberName: prep.memberName,
    evidenceArtifactIds: prep.evidenceIds,
    reason: `Nomination verification for ${prep.nominationRef}`,
    idempotencyKey: `nom-wf-${input.memberProfileId}-${input.revision}`.slice(0, 128),
  });

  await prisma.nidhiMemberNominee.updateMany({
    where: { ...scope, memberProfileId: input.memberProfileId, revision: input.revision },
    data: { workflowRequestId: wf.id },
  });

  return { revision: input.revision, workflowRequestId: wf.id, stage: wf.stage };
}

export async function reviewNomineeRevision(
  actor: Actor,
  rawInput: z.input<typeof reviewNomineeRevisionSchema>,
) {
  const input = reviewNomineeRevisionSchema.parse(rawInput);
  const scope = scopeOf(actor);

  const precheck = await runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const member = await requireNidhiMember(tx, actor, input.memberProfileId);
    const rows = await tx.nidhiMemberNominee.findMany({
      where: { ...scope, memberProfileId: member.id, revision: input.revision },
      orderBy: { nomineeNumber: 'asc' },
    });
    if (!rows.length) throw new Error('NIDHI_NOMINEE_REVISION_REQUIRED');
    if (rows[0].makerId === actor.userId) throw new Error('NIDHI_SELF_APPROVAL_PROHIBITED');
    if (rows[0].verifiedAt) throw new Error('NIDHI_NOMINEE_ALREADY_VERIFIED');
    if (!['SUBMITTED', 'IN_REVIEW'].includes(rows[0].status)) {
      throw new Error('NIDHI_NOMINEE_REVISION_STATE');
    }

    const links = await tx.nidhiNomineeEvidenceLink.findMany({
      where: { ...scope, memberProfileId: member.id, revision: input.revision, replacedAt: null },
    });
    const legacyProof = await tx.nidhiNomineeProof.findFirst({
      where: { ...scope, memberProfileId: member.id, revision: input.revision },
      select: { id: true, checksumSha256: true },
    });

    if (input.outcome === 'verify') {
      if (links.length === 0 && !legacyProof) {
        throw new Error('NIDHI_NOMINEE_PROOF_REQUIRED');
      }
      if (links.some((l) => l.uploadStatus !== 'VALIDATED')) {
        throw new Error('NIDHI_NOMINEE_EVIDENCE_INVALID');
      }
      const policy = await loadOnboardingPolicy(tx, scope);
      const adultAge = policy?.nomineeAdultAge ?? 18;
      const effectiveStr = rows[0].effectiveFrom.toISOString().slice(0, 10);
      const totalShare = rows.reduce((sum, r) => sum.plus(r.sharePct), new Prisma.Decimal(0));
      if (!totalShare.eq(100)) throw new Error('NIDHI_NOMINEE_DISTRIBUTION');
      for (const r of rows) {
        const dobStr = safeIsoDate(r.dateOfBirth);
        const isMinor = dobStr ? calculateApplicantAgeOn(dobStr, effectiveStr) < adultAge : r.isMinor;
        if (isMinor && (!r.guardianName?.trim() || !r.guardianRelation?.trim())) {
          throw new Error('NIDHI_NOMINEE_GUARDIAN_REQUIRED');
        }
      }
    }

    const wf = await tx.nidhiWorkflowRequest.findFirst({
      where: {
        ...scope,
        operationKind: 'verifyNominees',
        subjectRef: member.id.toLowerCase(),
        ...(input.workflowRequestId ? { id: input.workflowRequestId } : {}),
        stage: { notIn: ['CANCELLED', 'EXPIRED'] },
      },
      orderBy: [{ revision: 'desc' }, { updatedAt: 'desc' }],
    });

    return {
      member,
      rows,
      links,
      wf: wf && (wf.id === rows[0].workflowRequestId || (wf.payloadJson as Record<string, unknown> | null)?.revision === input.revision) ? wf : null,
    };
  });

  if (input.outcome !== 'verify') {
    const action = input.outcome === 'return' ? 'RETURN' : 'REJECT';
    const nextStatus = input.outcome === 'return' ? 'RETURNED' : 'REJECTED';
    if (precheck.wf && ['SUBMITTED', 'IN_REVIEW'].includes(precheck.wf.stage)) {
      await reviewWorkflowRequest(actor, {
        requestId: precheck.wf.id,
        expectedRevision: precheck.wf.revision,
        action,
        notes: input.remarks,
      });
    }
    await runNidhiLedgerTransaction(async (tx) => {
      await lockSandboxLedger(tx, actor, 'check');
      const now = new Date();
      await tx.nidhiMemberNominee.updateMany({
        where: { ...scope, memberProfileId: input.memberProfileId, revision: input.revision },
        data: {
          status: nextStatus,
          reviewedById: actor.userId,
          reviewedAt: now,
          ...(input.outcome === 'return' ? { returnReason: input.remarks } : { reviewNotes: input.remarks }),
        },
      });
      await tx.auditLog.create({
        data: {
          tenantId: actor.tenantId,
          userId: actor.userId,
          action: input.outcome === 'return' ? 'nidhi_nominees_returned' : 'nidhi_nominees_rejected',
          entityType: 'nidhi_member_nominee',
          entityId: input.memberProfileId,
          newValue: JSON.stringify({ branchId: actor.branchId, revision: input.revision, remarks: input.remarks }),
        },
      });
      if (precheck.rows[0].onboardingCaseId) {
        const c = await tx.nidhiOnboardingCase.findFirst({
          where: { id: precheck.rows[0].onboardingCaseId, ...scope },
          include: { revisions: { orderBy: { number: 'desc' }, take: 1, select: { id: true } } },
        });
        if (c?.revisions[0]) {
          await tx.nidhiOnboardingEvent.create({
            data: {
              caseId: c.id,
              revisionId: c.revisions[0].id,
              action: input.outcome === 'return' ? 'NOMINEES_RETURNED' : 'NOMINEES_REJECTED',
              actorId: actor.userId,
              actorRole: actor.role,
              detail: { revision: input.revision, remarks: input.remarks },
            },
          });
        }
      }
    });
    return { revision: input.revision, status: nextStatus };
  }

  // outcome === 'verify': ensure workflow is approved & obtain policyDecisionId
  let wf = precheck.wf;
  if (!wf) {
    const maker = await prisma.user.findFirstOrThrow({
      where: { id: precheck.rows[0].makerId, tenantId: actor.tenantId, appType: actor.appType },
      select: { id: true, role: true },
    });
    const createdWf = await submitWorkflowRequest(
      { ...scope, userId: maker.id, role: maker.role },
      {
        target: { kind: 'verifyNominees', memberProfileId: input.memberProfileId, revision: input.revision },
        businessRef: precheck.rows[0].nominationRef ?? precheck.member.memberNumber,
        subjectLabel: precheck.member.memberNumber,
        evidenceArtifactIds: precheck.links.map((l) => l.encryptedEvidenceId).filter((id): id is string => Boolean(id)),
        reason: 'Nominee verification',
        idempotencyKey: `nom-wf-${input.memberProfileId}-${input.revision}`.slice(0, 128),
      },
    );
    wf = await prisma.nidhiWorkflowRequest.findUniqueOrThrow({ where: { id: createdWf.id } });
  }

  let decisionId = wf.policyDecisionId;
  if (['SUBMITTED', 'IN_REVIEW'].includes(wf.stage)) {
    const reviewed = await reviewWorkflowRequest(actor, {
      requestId: wf.id,
      expectedRevision: wf.revision,
      action: 'APPROVE',
      notes: input.remarks,
    });
    decisionId = reviewed.policyDecisionId;
  }
  if (!decisionId) throw new Error('NIDHI_POLICY_DECISION_REQUIRED');

  await verifyNidhiNominees(actor, input.memberProfileId, input.revision, decisionId);

  await runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const now = new Date();
    const head = precheck.rows[0];
    // Supersede any previous VERIFIED or obsolete lower revisions of the same scope without overwriting historical records
    await tx.nidhiMemberNominee.updateMany({
      where: {
        ...scope,
        memberProfileId: input.memberProfileId,
        revision: { not: input.revision },
        scopeType: head.scopeType,
        ...(head.scopeType === 'ACCOUNT' ? { depositAccountId: head.depositAccountId } : {}),
        status: { notIn: ['SUPERSEDED', 'REJECTED'] },
        OR: [
          { verifiedAt: { not: null } },
          { revisionNumber: { lt: head.revisionNumber } },
        ],
      },
      data: {
        status: 'SUPERSEDED',
        supersededAt: now,
        supersededByRevision: input.revision,
      },
    });

    await tx.nidhiMemberNominee.updateMany({
      where: { ...scope, memberProfileId: input.memberProfileId, revision: input.revision },
      data: {
        status: 'VERIFIED',
        reviewedById: actor.userId,
        reviewedAt: now,
        reviewNotes: input.remarks,
        workflowRequestId: wf!.id,
      },
    });

    const freshWf = await tx.nidhiWorkflowRequest.findUnique({ where: { id: wf!.id } });
    if (freshWf && freshWf.stage === 'AUTHORIZED') {
      const execEval = await evaluateStatutoryComplianceInTx(tx, actor, {
        command: 'verifyNominees',
        subjectRef: input.memberProfileId,
        stage: 'EXECUTE',
        targetKind: 'verifyNominees',
        targetPayload: { kind: 'verifyNominees', memberProfileId: input.memberProfileId, revision: input.revision },
        evidenceArtifactIds: precheck.links.map((l) => l.encryptedEvidenceId).filter((id): id is string => Boolean(id)),
      });
      if (execEval.overallDisposition === 'FAIL') {
        throw new Error('NIDHI_WORKFLOW_COMPLIANCE_BLOCKED');
      }
      const executed = await tx.nidhiWorkflowRequest.update({
        where: { id: freshWf.id, revision: freshWf.revision },
        data: { stage: 'EXECUTED', revision: { increment: 1 }, executionStatus: 'POSTED', executedAt: now },
      });
      await tx.nidhiWorkflowRevision.create({
        data: {
          ...scope,
          requestId: freshWf.id,
          revision: executed.revision,
          eventType: 'EXECUTED',
          actorId: actor.userId,
          actorRole: actor.role,
          payloadHash: executed.payloadHash,
          snapshotJson: { memberProfileId: input.memberProfileId, revision: input.revision },
          notes: input.remarks,
        },
      });
      await persistEvaluationSnapshotInTx(tx, {
        actor,
        evaluation: execEval,
        workflowRequestId: executed.id,
        policyDecisionId: decisionId,
        payloadHash: executed.payloadHash,
        stage: 'EXECUTE',
        subjectRef: input.memberProfileId,
        makerId: head.makerId,
        checkerId: actor.userId,
      });
    }

    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'nidhi_nominees_verified',
        entityType: 'nidhi_member_nominee',
        entityId: input.memberProfileId,
        newValue: JSON.stringify({ branchId: actor.branchId, revision: input.revision, decisionId, remarks: input.remarks }),
      },
    });

    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'nidhi_member_eligibility_reassessed',
        entityType: 'nidhi_member_profile',
        entityId: input.memberProfileId,
        newValue: JSON.stringify({ branchId: actor.branchId, trigger: 'NOMINEE_VERIFIED', revision: input.revision }),
      },
    });

    if (head.onboardingCaseId) {
      const c = await tx.nidhiOnboardingCase.findFirst({
        where: { id: head.onboardingCaseId, ...scope },
        include: { revisions: { orderBy: { number: 'desc' }, take: 1, select: { id: true } } },
      });
      if (c?.revisions[0]) {
        await tx.nidhiOnboardingEvent.create({
          data: {
            caseId: c.id,
            revisionId: c.revisions[0].id,
            action: 'NOMINEES_VERIFIED',
            actorId: actor.userId,
            actorRole: actor.role,
            detail: { revision: input.revision, remarks: input.remarks, decisionId },
          },
        });
      }
    }
  });

  return { revision: input.revision, status: 'VERIFIED' };
}

export async function readNomineeWorkspaceEvidence(
  actor: Actor,
  memberProfileId: string,
  linkId: string,
) {
  const scope = scopeOf(actor);
  const member = await prisma.nidhiMemberProfile.findFirst({
    where: { ...scope, id: memberProfileId },
    select: { id: true, customerId: true },
  });
  if (!member) throw new Error('NIDHI_MEMBER_NOT_FOUND');

  const link = await prisma.nidhiNomineeEvidenceLink.findFirst({
    where: { ...scope, id: linkId, memberProfileId },
  });
  if (!link) throw new Error('NIDHI_EVIDENCE_NOT_FOUND');

  if (link.encryptedEvidenceId) {
    const ev = await prisma.nidhiEncryptedEvidence.findFirst({
      where: { ...scope, id: link.encryptedEvidenceId },
    });
    if (!ev) throw new Error('NIDHI_EVIDENCE_NOT_FOUND');
    // Onboarding KYC category documents stored under caseId use direct AES decrypt + SHA-256 check
    if (ev.category === 'KYC' && ev.revision.startsWith('onboarding-')) {
      const plaintext = decryptField(ev.encryptedContent);
      const content = Buffer.from(plaintext ?? '', 'base64');
      if (content.length !== ev.sizeBytes || createHash('sha256').update(content).digest('hex') !== ev.checksumSha256) {
        throw new Error('NIDHI_EVIDENCE_INTEGRITY_FAILED');
      }
      await prisma.auditLog.create({
        data: {
          tenantId: actor.tenantId,
          userId: actor.userId,
          action: 'nidhi_nominee_evidence_viewed',
          entityType: 'nidhi_member_nominee',
          entityId: memberProfileId,
          newValue: JSON.stringify({ branchId: actor.branchId, linkId: link.id, revision: link.revision }),
        },
      });
      return { content, mimeType: ev.mimeType, fileName: link.fileName };
    }
    const read = await readEncryptedEvidence(actor, ev.category as 'KYC' | 'NOMINEE', ev.subjectRef, ev.revision);
    return { content: read.content, mimeType: read.mimeType, fileName: link.fileName };
  }

  if (link.nomineeProofId) {
    const proof = await prisma.nidhiNomineeProof.findFirst({
      where: { ...scope, id: link.nomineeProofId, memberProfileId },
    });
    if (!proof) throw new Error('NIDHI_EVIDENCE_NOT_FOUND');
    const content = Buffer.from(decryptField(proof.encryptedContent) ?? '', 'base64');
    if (content.length !== proof.sizeBytes || createHash('sha256').update(content).digest('hex') !== proof.checksumSha256) {
      throw new Error('NIDHI_EVIDENCE_INTEGRITY_FAILED');
    }
    return { content, mimeType: proof.mimeType, fileName: link.fileName };
  }

  throw new Error('NIDHI_EVIDENCE_NOT_FOUND');
}
