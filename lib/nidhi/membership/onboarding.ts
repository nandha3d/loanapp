import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import prisma from '@/lib/db';
import { formatBusinessDate } from '@/lib/businessTime';
import { decryptField, encryptField } from '@/lib/pii';
import { assertCurrentNidhiLedgerMaker, lockSandboxLedger, runNidhiLedgerTransaction } from '@/lib/accounting/nidhiLedger';
import { isNidhiDemoViewerInTx } from '../authority';
import { prepareEncryptedEvidence, storeEncryptedEvidenceInTx } from '../evidenceStorage';
import { assertSandboxPolicyAuthority, type NidhiPolicyActor } from '../policyStore';
import { evaluateStatutoryComplianceInTx, persistEvaluationSnapshotInTx } from '../regulatory/evaluator';
import { canonicalJsonHash, reviewWorkflowRequest, submitWorkflowRequest } from '../workflowOrchestrator';
import { findMemberDuplicateCandidates, type DuplicateMatchCandidate } from './duplicateMatch';
import { proposeNidhiNomineesWithProof } from './nominees';
import { approveNidhiMembershipInTx, submitNidhiMembership } from './members';
import {
  onboardingDraft, reviewStages, terminalStages, type OnboardingCommand, type OnboardingDraft, type OnboardingUpload,
} from './onboardingContract';
import { documentBytes, loadOnboardingPolicy, onboardingEnabled, validateOnboardingDocument, type OnboardingPolicy } from './onboardingPolicy';

type Tx = Prisma.TransactionClient;
type Actor = NidhiPolicyActor;
type Start = Extract<OnboardingCommand, { command: 'start' }>;
type Action = Exclude<OnboardingCommand, Start>;
type Mutation = Action | (OnboardingUpload & { command: 'upload'; fileDigest: string; fileName: string });
export type OnboardingAccess = 'maker' | 'checker' | null;

const pageSize = 25;
const artifactMetadata = { select: { id: true, uploadedById: true, sizeBytes: true, mimeType: true, createdAt: true } } as const;
const scope = ({ tenantId, appType, branchId }: Actor) => ({ tenantId, appType, branchId });
const mask = (value?: string | null) => value ? '••••' + value.slice(-4) : null;
const conflict = () => new Error('NIDHI_ONBOARDING_STALE');
const notFound = () => new Error('NIDHI_ONBOARDING_NOT_FOUND');

function draft(raw: Prisma.JsonValue): OnboardingDraft {
  return onboardingDraft.parse(raw);
}

function checkIdentity(data: OnboardingDraft) {
  return !!(data.personal?.name && data.personal.name.length >= 2 && data.personal.birthDate &&
    data.personal.birthDate <= formatBusinessDate(new Date()));
}

function checkContact(data: OnboardingDraft, policy: OnboardingPolicy | null) {
  const c = data.contact;
  return !!(c?.phone && (!policy?.requireEmail || c.email) &&
    (!policy?.requireAddress || (c.address && c.city && c.region && c.postalCode)));
}

function ageOn(date: string, today: string) {
  return Number(today.slice(0, 4)) - Number(date.slice(0, 4)) - Number(today.slice(5) < date.slice(5));
}

function checkMembership(data: OnboardingDraft, policy: OnboardingPolicy | null, kind: string) {
  return kind !== 'ADMISSION' || !!(policy && data.membership?.acknowledgedTermsId === policy.termsId &&
    (!policy.requireIntroducer || data.membership.introducerId) &&
    (data.membership.nominees?.length || policy.allowNominationDeferral && data.membership.nominationDeclinedReason));
}

function validateNomination(data: OnboardingDraft, policy: OnboardingPolicy) {
  const nominees = data.membership?.nominees ?? [];
  if (!nominees.length) return;
  const today = formatBusinessDate(new Date());
  if (!policy.nomineeAdultAge || data.membership?.nominationDeclinedReason ||
      nominees.some((row) => row.birthDate > today || !new Prisma.Decimal(row.sharePct).gt(0) ||
        !!row.guardian !== (ageOn(row.birthDate, today) < policy.nomineeAdultAge!)) ||
      !nominees.reduce((sum, row) => sum.plus(row.sharePct), new Prisma.Decimal(0)).eq(100)) {
    throw new Error('NIDHI_ONBOARDING_FIELDS_REQUIRED');
  }
}

function reference() {
  return randomUUID().replaceAll('-', '').slice(0, 16).toUpperCase();
}

async function requireAccess(tx: Tx, actor: Actor, permission: 'make' | 'check') {
  await lockSandboxLedger(tx, actor, permission);
  if (!(await onboardingEnabled(tx, actor.tenantId)) || await isNidhiDemoViewerInTx(tx, actor.tenantId, actor.userId)) {
    throw new Error('NIDHI_POLICY_AUTHORITY_DENIED');
  }
}

async function load(tx: Tx, actor: Actor, id: string) {
  const application = await tx.nidhiOnboardingCase.findFirst({
    where: { ...scope(actor), id },
    include: {
      customer: { select: { id: true, customerCode: true } },
      member: { select: { id: true, memberNumber: true, membershipStatus: true, joinedAt: true } },
      workflow: { select: { id: true, revision: true, expiresAt: true, stage: true, policyDecisionId: true, checkerId: true } },
    },
  });
  if (!application) throw notFound();
  const revision = await tx.nidhiOnboardingRevision.findFirstOrThrow({
    where: { caseId: id, number: application.revisionNo, application: scope(actor) },
    include: {
      documents: { include: { evidence: artifactMetadata }, orderBy: { requirement: 'asc' } },
      screenings: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 1 },
    },
  });
  return { application, revision };
}

type Loaded = Awaited<ReturnType<typeof load>>;

function assertReader(record: Loaded, actor: Actor, access: OnboardingAccess) {
  if (!access ||
      (access === 'maker' && record.application.makerId !== actor.userId && record.application.stage === 'DRAFT') ||
      (access === 'checker' && record.application.stage === 'DRAFT')) throw notFound();
}

type EventInput = { key?: string; hash?: string; detail?: Prisma.InputJsonObject; at?: Date };
async function event(tx: Tx, actor: Actor, caseId: string, revisionId: string, action: string, input: EventInput = {}) {
  const entry = await tx.nidhiOnboardingEvent.create({ data: {
    caseId, revisionId, action, actorId: actor.userId, actorRole: actor.role,
    commandKey: input.key, commandHash: input.hash, detail: input.detail ?? {}, createdAt: input.at,
  } });
  await tx.auditLog.create({ data: {
    tenantId: actor.tenantId, userId: actor.userId, action: 'nidhi_onboarding_' + action.toLowerCase(),
    entityType: 'nidhi_onboarding_case', entityId: caseId, newValue: JSON.stringify({ eventId: entry.id, revisionId, branchId: actor.branchId }),
  } });
  return entry;
}

export async function startOnboarding(actor: Actor, input: Start) {
  return runNidhiLedgerTransaction(async (tx) => {
    await requireAccess(tx, actor, 'make');
    const scoped = scope(actor);
    const hash = canonicalJsonHash(input);
    const replay = await tx.nidhiOnboardingEvent.findFirst({
      where: { application: scoped, actorId: actor.userId, action: 'STARTED', commandKey: input.key },
      select: { caseId: true, commandHash: true },
    });
    if (replay) {
      if (replay.commandHash !== hash) throw conflict();
      return { caseId: replay.caseId };
    }

    const member = input.memberId ? await tx.nidhiMemberProfile.findFirst({
      where: { ...scoped, id: input.memberId, customer: { ...scoped, deletedAt: null } },
      select: { id: true, customerId: true, membershipStatus: true, dateOfBirth: true },
    }) : null;
    if (input.kind !== 'ADMISSION' && (!member || member.membershipStatus !== 'approved' || input.customerId)) throw notFound();
    if (input.kind === 'ADMISSION' && input.memberId) throw notFound();
    const customerId = member?.customerId ?? input.customerId;
    const customer = customerId ? await tx.customer.findFirst({
      where: { ...scoped, id: customerId, status: 'active', deletedAt: null },
      select: { id: true, name: true, phone: true, email: true, address: true, aadhaarDob: true,
        nidhiMembership: { select: { id: true, membershipStatus: true } } },
    }) : null;
    if (customerId && !customer) throw notFound();
    if (customer?.nidhiMembership && input.kind === 'ADMISSION') return { memberId: customer.nidhiMembership.id };
    if (customer) {
      const active = await tx.nidhiOnboardingCase.findFirst({
        where: { ...scoped, customerId: customer.id, OR: [{ activeCustomerId: customer.id },
          ...(input.kind === 'ADMISSION' ? [{ kind: 'ADMISSION', stage: 'REJECTED' }] : [])] },
        orderBy: { updatedAt: 'desc' }, select: { id: true, makerId: true },
      });
      if (active) {
        if (active.makerId !== actor.userId) throw new Error('NIDHI_ONBOARDING_OWNER_REQUIRED');
        return { caseId: active.id };
      }
    }
    const initial: OnboardingDraft = customer ? {
      personal: { name: customer.name, birthDate: member?.dateOfBirth.toISOString().slice(0, 10) ??
        (/^\d{4}-\d{2}-\d{2}$/.test(customer.aadhaarDob ?? '') ? customer.aadhaarDob! : ''), applicantType: 'individual' },
      contact: { phone: customer.phone, email: customer.email ?? '', address: customer.address ?? '', city: '', region: '', postalCode: '', correspondence: '' },
    } : {};
    const application = await tx.nidhiOnboardingCase.create({
      data: { ...scoped, kind: input.kind, caseRef: 'APP-' + reference(), makerId: actor.userId,
        activeCustomerId: customer?.id, customerId: customer?.id, memberId: member?.id,
        personName: customer?.name, revisions: { create: { number: 1, data: initial } } },
      include: { revisions: { select: { id: true } } },
    });
    await event(tx, actor, application.id, application.revisions[0].id, 'STARTED', { key: input.key, hash });
    return { caseId: application.id };
  });
}

async function makeLinkedCustomer(tx: Tx, actor: Actor, data: OnboardingDraft) {
  if (!checkIdentity(data) || !checkContact(data, null)) return null;
  const { name, birthDate } = data.personal!;
  const { phone, email } = data.contact!;
  return tx.customer.create({
    data: { ...scope(actor), name, phone, email: email || null, aadhaarDob: birthDate,
      customerCode: 'CIF-' + reference(), kycStatus: 'pending' },
    select: { id: true },
  });
}

function identityDigest(revision: Loaded['revision'], data: OnboardingDraft) {
  return canonicalJsonHash([data.personal, data.contact?.phone,
    revision.documents.filter((item) => !['address', 'nominee'].includes(item.requirement)).map((item) => [item.requirement, item.documentType, item.reference, item.evidenceDigest])]);
}

function exactScreening(record: Loaded, data: OnboardingDraft) {
  const screening = record.revision.screenings[0];
  return screening?.identityDigest === identityDigest(record.revision, data) ? screening : undefined;
}

function applicantIdentity(revision: Loaded['revision']) {
  return {
    pan: decryptField(revision.documents.find((item) => item.documentType === 'PAN')?.reference) ?? null,
    aadhaarLast4: decryptField(revision.documents.find((item) => item.documentType === 'AADHAAR_LAST4')?.reference) ?? null,
  };
}

async function screen(tx: Tx, actor: Actor, record: Loaded, data: OnboardingDraft) {
  if (!checkIdentity(data) || !checkContact(data, null)) throw new Error('NIDHI_ONBOARDING_FIELDS_REQUIRED');
  const closest = new Map<string, DuplicateMatchCandidate>();
  let cursor: string | undefined;
  for (;;) {
    // Search the authorized branch. Cross-branch matching requires approved company-wide access.
    const batch = await tx.customer.findMany({
      where: { ...scope(actor), deletedAt: null, status: 'active', ...(cursor ? { id: { gt: cursor } } : {}) },
      orderBy: { id: 'asc' }, take: 250,
      select: { id: true, customerCode: true, name: true, phone: true, pan: true, aadharNumber: true, aadhaarDob: true,
        nidhiMembership: { select: { memberNumber: true } } },
    });
    const matches = findMemberDuplicateCandidates({
      name: data.personal!.name, phone: data.contact!.phone, dateOfBirth: data.personal!.birthDate,
      ...applicantIdentity(record.revision),
    }, batch.map((customer) => ({
      ...customer, pan: decryptField(customer.pan), aadhaarLast4: customer.aadharNumber?.slice(-4),
      dateOfBirth: customer.aadhaarDob, memberNumber: customer.nidhiMembership?.memberNumber,
    })), record.application.customerId ?? undefined);
    for (const match of matches) closest.set(match.existingCustomerId, match);
    if (batch.length < 250) break;
    cursor = batch.at(-1)!.id;
  }
  const candidates = Array.from(closest.values()).sort((a, b) => a.existingCustomerId.localeCompare(b.existingCustomerId));
  return tx.nidhiOnboardingScreening.create({ data: {
    revisionId: record.revision.id, identityDigest: identityDigest(record.revision, data), candidates,
  } });
}

function matches(screening: { candidates: Prisma.JsonValue } | undefined) {
  return (screening?.candidates ?? []) as unknown as DuplicateMatchCandidate[];
}

async function unresolved(tx: Tx, record: Loaded, screening: NonNullable<ReturnType<typeof exactScreening>>) {
  const results = await tx.nidhiOnboardingEvent.findMany({
    where: { caseId: record.application.id, revisionId: record.revision.id, action: 'DUPLICATE_RESOLVED' },
    select: { detail: true },
  });
  const cleared = new Set(results.flatMap(({ detail }) => {
    const d = detail as Prisma.JsonObject;
    return d.screeningId === screening.id && d.outcome === 'NOT_DUPLICATE' ? [String(d.candidateId)] : [];
  }));
  return matches(screening).filter((match) => !cleared.has(match.existingCustomerId));
}

async function verifyDocuments(tx: Tx, actor: Actor, record: Loaded, policy: OnboardingPolicy) {
  const docs = record.revision.documents.filter((document) => document.requirement !== 'nominee');
  if (policy.documents.some((slot) => slot.required && !docs.some((doc) => doc.requirement === slot.key))) {
    throw new Error('NIDHI_KYC_EVIDENCE_REQUIRED');
  }
  for (const doc of docs) {
    const slot = policy.documents.find((item) => item.key === doc.requirement);
    if (!slot?.types.some((type) => type === doc.documentType)) throw new Error('NIDHI_KYC_DOC_FORMAT_INVALID');
    const artifact = await tx.nidhiEncryptedEvidence.findFirst({
      where: { ...scope(actor), id: doc.evidenceId, category: 'KYC', subjectRef: record.application.id, revision: doc.evidenceVersion },
    });
    if (!artifact) throw new Error('NIDHI_KYC_EVIDENCE_REQUIRED');
    documentBytes(scope(actor), record.application.id, doc, artifact);
    validateOnboardingDocument(doc.documentType, decryptField(doc.reference) ?? '', doc.expiresOn);
  }
}

function requireMatchingPolicy(record: Loaded, policy: OnboardingPolicy | null): asserts policy is OnboardingPolicy {
  if (!policy || record.revision.policyId !== policy.id || record.revision.policyDigest !== policy.digest ||
      record.revision.termsId !== policy.termsId) throw new Error('NIDHI_ONBOARDING_POLICY_REQUIRED');
}

async function ensureIntroducer(tx: Tx, actor: Actor, data: OnboardingDraft) {
  if (!data.membership?.introducerId) return;
  const member = await tx.nidhiMemberProfile.findFirst({
    where: { ...scope(actor), id: data.membership.introducerId, membershipStatus: 'approved',
      customer: { ...scope(actor), status: 'active', deletedAt: null, kycStatus: 'verified' } }, select: { id: true },
  });
  if (!member) throw new Error('NIDHI_ONBOARDING_FIELDS_REQUIRED');
}

async function saveDraft(tx: Tx, actor: Actor, record: Loaded, data: OnboardingDraft, input: Action) {
  if (input.command === 'savePersonal') {
    if (input.value.birthDate > formatBusinessDate(new Date())) throw new Error('NIDHI_ONBOARDING_BIRTH_DATE');
    data.personal = input.value;
  } else if (input.command === 'saveContact') data.contact = input.value;
  else if (input.command === 'saveMembership') {
    data.membership = input.value;
    await ensureIntroducer(tx, actor, data);
  }
  await tx.nidhiOnboardingRevision.update({ where: { id: record.revision.id, caseId: record.application.id, submittedAt: null }, data: { data } });
  const customer = !record.application.customerId && await makeLinkedCustomer(tx, actor, data);
  return { personName: data.personal?.name ?? '', ...(customer ? { customerId: customer.id, activeCustomerId: customer.id } : {}) };
}

async function advance(
  tx: Tx, actor: Actor, record: Loaded, input: Mutation,
  prepared?: Awaited<ReturnType<typeof prepareEncryptedEvidence>>,
): Promise<{ patch: Prisma.NidhiOnboardingCaseUncheckedUpdateInput; action: string; detail?: Prisma.InputJsonObject; at?: Date }> {
  const { application, revision } = record;
  const data = draft(revision.data);
  const isDraft = application.stage === 'DRAFT' && !revision.submittedAt;
  if (input.command === 'reopen' && application.stage === 'RETURNED') {
    const successor = await tx.nidhiOnboardingRevision.create({
      data: { caseId: application.id, number: revision.number + 1, data,
        documents: { create: revision.documents.map((doc) => ({
          requirement: doc.requirement, documentType: doc.documentType, reference: doc.reference,
          expiresOn: doc.expiresOn, evidenceId: doc.evidenceId, evidenceDigest: doc.evidenceDigest,
          evidenceVersion: doc.evidenceVersion, fileName: doc.fileName, scanner: doc.scanner, scannedAt: doc.scannedAt,
        })) } },
    });
    return { patch: { stage: 'DRAFT', revisionNo: successor.number, workflowId: null }, action: 'REOPENED' };
  }
  if (input.command === 'cancel' && ['DRAFT', 'RETURNED'].includes(application.stage) && !application.workflowId) {
    return { patch: { stage: 'CANCELLED', activeCustomerId: null }, action: 'CANCELLED' };
  }
  if (isDraft) {
    if (input.command === 'savePersonal' || input.command === 'saveContact' || input.command === 'saveMembership') {
      return { patch: await saveDraft(tx, actor, record, data, input), action: 'SAVED' };
    }
    if (input.command === 'screen') {
      const evaluated = await screen(tx, actor, record, data);
      return { patch: {}, action: 'DUPLICATE_SCREENED', detail: { screeningId: evaluated.id } };
    }
    const policy = await loadOnboardingPolicy(tx, scope(actor));
    if (!policy) throw new Error('NIDHI_ONBOARDING_POLICY_REQUIRED');
    if (input.command === 'upload' && prepared) {
      if (!application.customerId) throw new Error('NIDHI_ONBOARDING_FIELDS_REQUIRED');
      const nomination = input.requirement === 'nominee';
      if (nomination ? input.type !== 'NOMINEE_PROOF' || !!input.reference || !!input.expiresOn || !data.membership?.nominees?.length :
          !policy.documents.some((item) => item.key === input.requirement && item.types.some((type) => type === input.type))) {
        throw new Error('NIDHI_KYC_DOC_FORMAT_INVALID');
      }
      const normalized = nomination ? '' : validateOnboardingDocument(input.type, input.reference, input.expiresOn || null);
      const evidenceVersion = 'onboarding-' + input.key;
      const stored = await storeEncryptedEvidenceInTx(tx, {
        ...scope(actor), category: 'KYC', subjectRef: application.id, revision: evidenceVersion,
      }, actor.userId, prepared, true);
      const doc = {
        documentType: input.type, expiresOn: input.expiresOn || null, evidenceVersion,
        reference: encryptField(normalized), evidenceId: stored.id, evidenceDigest: stored.checksumSha256,
        fileName: input.fileName, scanner: prepared.scanner, scannedAt: new Date(prepared.scannedAt),
      };
      await tx.nidhiOnboardingDocument.upsert({
        where: { revisionId_requirement: { revisionId: revision.id, requirement: input.requirement } },
        create: { ...doc, revisionId: revision.id, requirement: input.requirement }, update: doc,
      });
      return { patch: {}, action: 'DOCUMENT_UPLOADED', detail: { evidenceId: stored.id, requirement: input.requirement } };
    }
    if (input.command === 'submit') {
      if (!application.customerId || !checkIdentity(data) || !checkContact(data, policy) ||
          !checkMembership(data, policy, application.kind)) throw new Error('NIDHI_ONBOARDING_FIELDS_REQUIRED');
      await ensureIntroducer(tx, actor, data);
      if (application.kind === 'ADMISSION' && ageOn(data.personal!.birthDate, formatBusinessDate(new Date())) < policy.minimumAge) {
        throw new Error('NIDHI_MEMBER_AGE');
      }
      validateNomination(data, policy);
      if (data.membership?.nominees?.length && !revision.documents.some((doc) => doc.requirement === 'nominee')) {
        throw new Error('NIDHI_KYC_EVIDENCE_REQUIRED');
      }
      await verifyDocuments(tx, actor, record, policy);
      const evaluated = await screen(tx, actor, record, data);
      const at = new Date();
      const snapshotDigest = canonicalJsonHash({ data, policy: policy.digest, termsId: policy.termsId,
        screeningId: evaluated.id, documents: revision.documents.map((doc) => [doc.id, doc.evidenceDigest, doc.reference, doc.expiresOn]) });
      await tx.nidhiOnboardingRevision.update({
        where: { id: revision.id, caseId: application.id, submittedAt: null },
        data: { submittedAt: at, submittedBy: actor.userId, policyId: policy.id, policyDigest: policy.digest, termsId: policy.termsId, snapshotDigest },
      });
      const stage = matches(evaluated).length ? 'DUPLICATE_REVIEW_REQUIRED' : 'KYC_REVIEW_REQUIRED';
      return { patch: { stage }, action: 'SUBMITTED', detail: { stage, screeningId: evaluated.id }, at };
    }
  }
  if (!revision.submittedAt || application.makerId === actor.userId) throw conflict();
  if ('revisionId' in input && revision.id !== input.revisionId) throw conflict();
  if (input.command === 'resolveDuplicate' && application.stage === 'DUPLICATE_REVIEW_REQUIRED') {
    const evaluated = exactScreening(record, data);
    const candidates = evaluated && await unresolved(tx, record, evaluated);
    if (evaluated?.id !== input.screeningId || !candidates?.some((row) => row.existingCustomerId === input.candidateId)) throw conflict();
    const rejected = input.outcome === 'REJECT_DUPLICATE';
    return {
      patch: rejected ? { stage: 'REJECTED', activeCustomerId: null } :
        candidates.length === 1 ? { stage: 'KYC_REVIEW_REQUIRED' } : {},
      action: 'DUPLICATE_RESOLVED', detail: { screeningId: input.screeningId, candidateId: input.candidateId, outcome: input.outcome, remarks: input.remarks },
    };
  }
  if (input.command === 'reviewKyc' && application.stage === 'KYC_REVIEW_REQUIRED' && application.customerId) {
    if (input.outcome !== 'verify') {
      if (input.affected.length === 0) throw new Error('NIDHI_ONBOARDING_FIELDS_REQUIRED');
      const returned = input.outcome === 'return';
      return { patch: returned ? { stage: 'RETURNED' } : { stage: 'REJECTED', activeCustomerId: null },
        action: returned ? 'KYC_RETURNED' : 'KYC_REJECTED', detail: { remarks: input.remarks, affected: input.affected } };
    }
    const policy = await loadOnboardingPolicy(tx, scope(actor));
    requireMatchingPolicy(record, policy);
    const evaluated = exactScreening(record, data);
    if (!evaluated || (await unresolved(tx, record, evaluated)).length) throw new Error('NIDHI_ONBOARDING_DUPLICATE_REQUIRED');
    await assertCurrentNidhiLedgerMaker(tx, actor, application.makerId);
    await verifyDocuments(tx, actor, record, policy);
    const kyc = revision.documents.filter((doc) => doc.requirement !== 'nominee');
    if (input.attestations.length !== kyc.length || kyc.some((doc) => {
      const signed = input.attestations.find((attestation) => attestation.documentId === doc.id && attestation.evidenceId === doc.evidenceId);
      return doc.evidence.uploadedById === actor.userId || !signed || (doc.reference && !signed.matchedReference) ||
        (doc.expiresOn && !signed.checkedValidity) || (doc.requirement === 'address' && !signed.matchedAddress);
    })) throw new Error('NIDHI_ONBOARDING_ATTESTATION_REQUIRED');
    const opened = await tx.nidhiOnboardingEvent.findMany({
      where: { caseId: application.id, revisionId: revision.id, actorId: actor.userId, action: 'DOCUMENT_OPENED' },
      select: { detail: true },
    });
    if (kyc.some((document) => !opened.some(({ detail }) => {
      const row = detail as Prisma.JsonObject;
      return row.documentId === document.id && row.evidenceId === document.evidenceId;
    }))) throw new Error('NIDHI_ONBOARDING_ATTESTATION_REQUIRED');
    const at = new Date();
    const contact = data.contact!;
    const identity = applicantIdentity(revision);
    await tx.customer.update({
      where: { ...scope(actor), id: application.customerId, deletedAt: null, status: 'active' },
      data: {
        kycStatus: 'verified', kycMethod: 'manual_onboarding_review', kycVerifiedAt: at, kycVerifiedById: actor.userId, kycRejectedReason: null,
        name: data.personal!.name, aadhaarDob: data.personal!.birthDate, phone: contact.phone, email: contact.email || null,
        address: [contact.address, contact.city, contact.region, contact.postalCode].filter(Boolean).join(', ') || null,
        ...(identity.pan ? { pan: encryptField(identity.pan) } : {}),
        ...(identity.aadhaarLast4 ? { aadharNumber: 'XXXX-XXXX-' + identity.aadhaarLast4 } : {}),
      },
    });
    if (application.kind !== 'ADMISSION' && application.memberId) {
      await tx.nidhiMemberProfile.update({
        where: { ...scope(actor), id: application.memberId, customerId: application.customerId, membershipStatus: 'approved' },
        data: { dateOfBirth: new Date(data.personal!.birthDate + 'T00:00:00.000Z') },
      });
    }
    return { patch: application.kind === 'ADMISSION' ? { stage: 'KYC_COMPLETE' } : { stage: 'ADMITTED', activeCustomerId: null },
      action: 'KYC_VERIFIED', detail: { remarks: input.remarks, attestations: input.attestations,
        screeningId: evaluated.id, snapshotDigest: revision.snapshotDigest }, at };
  }
  throw conflict();
}

async function mutate(actor: Actor, input: Mutation, prepared?: Awaited<ReturnType<typeof prepareEncryptedEvidence>>) {
  const permission = ['reviewKyc', 'resolveDuplicate'].includes(input.command) ? 'check' : 'make';
  return runNidhiLedgerTransaction(async (tx) => {
    await requireAccess(tx, actor, permission);
    const record = await load(tx, actor, input.caseId);
    const { application, revision } = record;
    if (permission === 'make' && application.makerId !== actor.userId) throw notFound();
    if (permission === 'check' && application.makerId === actor.userId) throw new Error('NIDHI_SELF_APPROVAL_PROHIBITED');
    const hash = canonicalJsonHash(input);
    const replay = await tx.nidhiOnboardingEvent.findFirst({
      where: { application: scope(actor), caseId: application.id, commandKey: input.key },
    });
    if (replay) {
      if (replay.commandHash !== hash || replay.actorId !== actor.userId) throw conflict();
      return { caseId: application.id, stage: application.stage };
    }
    if (application.version !== input.version) throw conflict();
    const { patch, action, detail, at } = await advance(tx, actor, record, input, prepared);
    const updated = await tx.nidhiOnboardingCase.update({
      where: { ...scope(actor), id: application.id, version: input.version },
      data: { ...patch, version: { increment: 1 } },
      select: { id: true, stage: true },
    });
    await event(tx, actor, application.id, revision.id, action, { key: input.key, hash, detail, at });
    return { caseId: updated.id, stage: updated.stage };
  });
}

export async function uploadOnboardingDocument(actor: Actor, input: OnboardingUpload, file: File) {
  // Authorize before creating any quarantine or storage record.
  await runNidhiLedgerTransaction(async (tx) => {
    await requireAccess(tx, actor, 'make');
    const { application } = await load(tx, actor, input.caseId);
    if (application.makerId !== actor.userId || application.stage !== 'DRAFT') throw notFound();
  });
  const content = Buffer.from(await file.arrayBuffer());
  const syntaxValid = file.type === 'image/png' ? content.subarray(-12, -4).equals(Buffer.from('0000000049454e44', 'hex')) :
    file.type === 'image/jpeg' ? content.subarray(-2).equals(Buffer.from('ffd9', 'hex')) :
      file.type === 'application/pdf' && content.subarray(-1024).toString('latin1').trimEnd().endsWith('%%EOF');
  if (!syntaxValid) throw new Error('NIDHI_EVIDENCE_FORMAT_INVALID');
  const fileName = file.name.replace(/[\u0000-\u001f\u007f/\\]/g, '_').slice(0, 150);
  const prepared = await prepareEncryptedEvidence(content, file.type, {
    scope: { ...scope(actor), category: 'KYC', subjectRef: input.caseId }, uploadedById: actor.userId,
  });
  return mutate(actor, { ...input, command: 'upload', fileName, fileDigest: prepared.checksumSha256 }, prepared);
}


async function prepareMembership(actor: Actor, caseId: string) {
  const prepared = await runNidhiLedgerTransaction(async (tx) => {
    await requireAccess(tx, actor, 'check');
    const current = await load(tx, actor, caseId);
    const { application: row, revision: submitted } = current;
    if (row.stage !== 'KYC_COMPLETE' || !row.customerId || !submitted.snapshotDigest) return null;
    const config = await loadOnboardingPolicy(tx, scope(actor));
    requireMatchingPolicy(current, config);
    const user = await tx.user.findFirstOrThrow({
      where: { id: row.makerId, tenantId: actor.tenantId, appType: actor.appType, deletedAt: null, status: 'active' },
      select: { id: true, role: true },
    });
    return { ...current, policy: config, maker: { ...scope(actor), userId: user.id, role: user.role } };
  });
  if (!prepared) return;
  const { application, revision, maker, policy } = prepared;
  if (!application.customerId || !revision.snapshotDigest) return;
  const data = draft(revision.data);
  const member = await submitNidhiMembership(maker, {
    customerId: application.customerId, memberNumber: (policy.memberNumberPrefix + '-' + application.caseRef.slice(4)).toLowerCase(),
    applicantType: 'individual', dateOfBirth: data.personal!.birthDate, introducerMemberId: data.membership?.introducerId,
    evidenceHash: revision.snapshotDigest,
  }, application.id);
  const key = 'onboarding-' + revision.id;
  let workflowId: string;
  try {
    const workflow = await submitWorkflowRequest(maker, {
      target: { kind: 'admitMember', memberId: member.id }, businessRef: application.caseRef,
      subjectLabel: application.personName, memberName: application.personName,
      evidenceArtifactIds: revision.documents.map((doc) => doc.evidenceId),
      reason: 'Membership enrollment and evidence review', idempotencyKey: key, onboardingCaseId: application.id,
    });
    workflowId = workflow.id;
  } catch (error) {
    const existing = await prisma.nidhiWorkflowRequest.findFirst({
      where: { ...scope(actor), idempotencyKey: key, subjectRef: member.id, makerId: maker.userId },
      select: { id: true },
    });
    if (!existing) throw error;
    workflowId = existing.id;
  }
  await runNidhiLedgerTransaction(async (tx) => {
    await requireAccess(tx, actor, 'check');
    const saved = await tx.nidhiOnboardingCase.updateMany({
      where: { ...scope(actor), id: caseId, stage: 'KYC_COMPLETE', revisionNo: revision.number },
      data: { memberId: member.id, workflowId, stage: 'MEMBERSHIP_REVIEW_REQUIRED', version: { increment: 1 } },
    });
    if (saved.count) await event(tx, actor, caseId, revision.id, 'MEMBERSHIP_SUBMITTED', { detail: { memberId: member.id, workflowId } });
  });
}

async function reviewMembership(actor: Actor, input: Extract<Action, { command: 'reviewMembership' }>) {
  const hash = canonicalJsonHash(input);
  const action = input.outcome === 'admit' ? 'APPROVE' : input.outcome === 'return' ? 'RETURN' : 'REJECT';
  const expectedStage = action === 'APPROVE' ? 'AUTHORIZED' : action === 'RETURN' ? 'RETURNED' : 'REJECTED';
  const { application, revision, replay } = await runNidhiLedgerTransaction(async (tx) => {
    await requireAccess(tx, actor, 'check');
    const loaded = await load(tx, actor, input.caseId);
    const { application: row, revision: frozen } = loaded;
    if (actor.userId === row.makerId) throw new Error('NIDHI_SELF_APPROVAL_PROHIBITED');
    const previous = await tx.nidhiOnboardingEvent.findFirst({
      where: { application: scope(actor), caseId: row.id, commandKey: input.key },
    });
    if (previous) {
      if (previous.commandHash !== hash || previous.actorId !== actor.userId) throw conflict();
      return { ...loaded, replay: true };
    }
    if (row.stage !== 'MEMBERSHIP_REVIEW_REQUIRED' || !row.memberId || row.version !== input.version ||
        frozen.id !== input.revisionId || row.workflow?.id !== input.workflowId ||
        !(row.workflow.revision === input.workflowRevision ||
          row.workflow.revision === input.workflowRevision + 1 && row.workflow.checkerId === actor.userId)) throw conflict();
    if (input.outcome === 'admit') {
      requireMatchingPolicy(loaded, await loadOnboardingPolicy(tx, scope(actor)));
    }
    return { ...loaded, replay: false };
  });
  if (replay) return { caseId: application.id, stage: application.stage };
  const workflow = application.workflow!;
  const alreadyReviewed = workflow.stage === expectedStage && workflow.checkerId === actor.userId;
  if (!alreadyReviewed) {
    if (workflow.revision !== input.workflowRevision) throw conflict();
    await reviewWorkflowRequest(actor, { requestId: input.workflowId, expectedRevision: input.workflowRevision, action, notes: input.remarks }, application.id);
  }
  return runNidhiLedgerTransaction(async (tx) => {
    await requireAccess(tx, actor, 'check');
    const current = await load(tx, actor, input.caseId);
    const row = current.application;
    const task = row.workflow;
    const previous = await tx.nidhiOnboardingEvent.findFirst({
      where: { application: scope(actor), caseId: row.id, commandKey: input.key },
    });
    if (previous?.actorId === actor.userId && previous.commandHash === hash) return { caseId: row.id, stage: row.stage };
    if (row.version !== input.version || !row.memberId || !task || task.id !== input.workflowId ||
        task.stage !== expectedStage || task.checkerId !== actor.userId || task.revision !== workflow.revision + Number(!alreadyReviewed)) throw conflict();

    let stage = expectedStage;
    if (input.outcome === 'admit') {
      requireMatchingPolicy(current, await loadOnboardingPolicy(tx, scope(actor)));
      if (!task.policyDecisionId) throw conflict();
      const evaluation = await evaluateStatutoryComplianceInTx(tx, actor, {
        command: 'admitMember', targetKind: 'admitMember', stage: 'EXECUTE', subjectRef: row.memberId,
        targetPayload: { kind: 'admitMember', memberId: row.memberId },
        evidenceArtifactIds: revision.documents.map((document) => document.evidenceId),
      });
      if (evaluation.overallDisposition !== 'ALLOW') throw new Error('NIDHI_WORKFLOW_COMPLIANCE_BLOCKED');
      const member = await approveNidhiMembershipInTx(tx, actor, row.memberId, task.policyDecisionId, row.id);
      const executed = await tx.nidhiWorkflowRequest.update({
        where: { ...scope(actor), id: task.id, revision: task.revision, stage: 'AUTHORIZED' },
        data: { stage: 'EXECUTED', revision: { increment: 1 }, executionStatus: 'POSTED', executedAt: new Date() },
      });
      await tx.nidhiWorkflowRevision.create({ data: {
        ...scope(actor), requestId: task.id, revision: executed.revision, eventType: 'EXECUTED',
        actorId: actor.userId, actorRole: actor.role, payloadHash: executed.payloadHash,
        snapshotJson: { memberId: member.id, financialEventId: null },
      } });
      await persistEvaluationSnapshotInTx(tx, {
        actor, evaluation, workflowRequestId: executed.id, policyDecisionId: task.policyDecisionId,
        payloadHash: executed.payloadHash, stage: 'EXECUTE', subjectRef: member.id,
        makerId: row.makerId, checkerId: actor.userId,
      });
      stage = 'ADMITTED';
    }
    if (stage === 'REJECTED') {
      await tx.nidhiMemberProfile.updateMany({
        where: { ...scope(actor), id: row.memberId, membershipStatus: 'verification_pending' },
        data: { membershipStatus: 'rejected' },
      });
    }
    await tx.nidhiOnboardingCase.update({
      where: { ...scope(actor), id: row.id, version: input.version },
      data: { stage, version: { increment: 1 }, ...(terminalStages.includes(stage) ? { activeCustomerId: null } : {}) },
    });
    await event(tx, actor, row.id, revision.id, 'MEMBERSHIP_' + stage, {
      key: input.key, hash, detail: { remarks: input.remarks, memberId: row.memberId, workflowId: task.id },
    });
    return { caseId: row.id, stage };
  });
}

async function prepareNominees(actor: Actor, input: Extract<Action, { command: 'prepareNominees' }>) {
  const context = await runNidhiLedgerTransaction(async (tx) => {
    await requireAccess(tx, actor, 'make');
    const { application, revision } = await load(tx, actor, input.caseId);
    if (application.makerId !== actor.userId || application.stage !== 'ADMITTED' || !application.memberId) throw notFound();
    if (application.version !== input.version) throw conflict();
    const nominees = draft(revision.data).membership?.nominees;
    const doc = revision.documents.find((document) => document.requirement === 'nominee');
    const policy = await loadOnboardingPolicy(tx, scope(actor));
    if (!nominees?.length || !doc || !revision.submittedAt || !policy?.nomineeAdultAge ||
        policy.id !== revision.policyId || policy.digest !== revision.policyDigest) throw new Error('NIDHI_ONBOARDING_POLICY_REQUIRED');
    const artifact = await tx.nidhiEncryptedEvidence.findFirstOrThrow({
      where: { ...scope(actor), subjectRef: application.id, id: doc.evidenceId },
    });
    return { application, memberId: application.memberId, revision, doc, nominees,
      effectiveFrom: formatBusinessDate(revision.submittedAt), adultAge: policy.nomineeAdultAge,
      bytes: documentBytes(scope(actor), application.id, doc, artifact), mimeType: artifact.mimeType };
  });
  const { application, memberId, revision, doc, nominees, effectiveFrom, adultAge, bytes, mimeType } = context;
  const nomineeRevision = 'nominees-' + revision.id;
  await proposeNidhiNomineesWithProof(actor, {
    memberProfileId: memberId, revision: nomineeRevision, effectiveFrom,
    nominees: nominees.map((nominee, index) => ({
      nomineeRef: nomineeRevision + '-' + (index + 1), relationship: nominee.relation, sharePct: nominee.sharePct,
      minor: ageOn(nominee.birthDate, effectiveFrom) < adultAge,
      guardianRef: nominee.guardian ? nomineeRevision + '-guardian-' + (index + 1) : undefined,
    })),
  }, bytes, mimeType);
  await submitWorkflowRequest(actor, {
    target: { kind: 'verifyNominees', memberProfileId: memberId, revision: nomineeRevision },
    businessRef: application.caseRef, subjectLabel: application.personName,
    reason: 'Nomination proposal from submitted member application', evidenceArtifactIds: [doc.evidenceId],
    idempotencyKey: nomineeRevision,
  });
  await runNidhiLedgerTransaction(async (tx) => {
    await requireAccess(tx, actor, 'make');
    const prior = await tx.nidhiOnboardingEvent.findFirst({
      where: { caseId: application.id, application: scope(actor), revisionId: revision.id, action: 'NOMINEES_SUBMITTED' },
    });
    if (!prior) await event(tx, actor, application.id, revision.id, 'NOMINEES_SUBMITTED', {
      key: input.key, hash: canonicalJsonHash(input), detail: { memberId, nomineeRevision },
    });
  });
  return { caseId: input.caseId };
}

export async function updateOnboarding(actor: Actor, input: OnboardingCommand) {
  if (input.command === 'start') return startOnboarding(actor, input);
  if (input.command === 'prepareNominees') return prepareNominees(actor, input);
  if (input.command === 'reviewMembership') return reviewMembership(actor, input);
  if (input.command === 'prepareMembership') {
    await prepareMembership(actor, input.caseId);
    return { caseId: input.caseId };
  }
  const result = await mutate(actor, input);
  if (input.command === 'reviewKyc' && result.stage === 'KYC_COMPLETE') {
    // The committed KYC event is durable. A failed policy submission can be resumed on the same case.
    try {
      await prepareMembership(actor, input.caseId);
    } catch (error) {
      const code = error instanceof Error && /^NIDHI_[A-Z0-9_]+$/.test(error.message) ? error.message : 'NIDHI_ONBOARDING_UNAVAILABLE';
      return { ...result, preparationError: code };
    }
  }
  return result;
}

export async function readOnboardingDocument(actor: Actor, access: OnboardingAccess, caseId: string, revisionId: string, documentId: string) {
  if (!access) throw notFound();
  return prisma.$transaction(async (tx) => {
    await assertSandboxPolicyAuthority(tx, actor, access === 'maker' ? 'make' : 'check');
    const record = await load(tx, actor, caseId);
    assertReader(record, actor, access);
    if (record.revision.id !== revisionId) throw notFound();
    const doc = await tx.nidhiOnboardingDocument.findFirst({
      where: { id: documentId, revisionId, revision: { application: { ...scope(actor), id: caseId } } },
      include: { evidence: true },
    });
    if (!doc) throw notFound();
    const content = documentBytes(scope(actor), caseId, doc, doc.evidence);
    await event(tx, actor, caseId, revisionId, 'DOCUMENT_OPENED', { detail: { documentId, evidenceId: doc.evidenceId } });
    return { content, mimeType: doc.evidence.mimeType, name: doc.fileName };
  });
}

export async function getOnboardingCase(actor: Actor, access: OnboardingAccess, caseId: string) {
  const record = await load(prisma, actor, caseId);
  assertReader(record, actor, access);
  const { application, revision } = record;
  const data = draft(revision.data);
  const canEdit = access === 'maker' && application.makerId === actor.userId && application.stage === 'DRAFT';
  const canReview = access === 'checker' && application.makerId !== actor.userId && reviewStages.includes(application.stage);
  const priorCustomer = application.kind !== 'ADMISSION' && application.customerId && canReview ? await prisma.customer.findFirst({
    where: { ...scope(actor), id: application.customerId, deletedAt: null },
    select: { name: true, phone: true, email: true, address: true, aadhaarDob: true },
  }) : null;
  const previous = priorCustomer ? {
    name: priorCustomer.name, phone: mask(priorCustomer.phone), email: mask(priorCustomer.email),
    address: priorCustomer.address, birthDate: priorCustomer.aadhaarDob,
  } : null;
  const policy = await loadOnboardingPolicy(prisma, scope(actor));
  const screening = exactScreening(record, data);
  const pending = screening ? await unresolved(prisma, record, screening) : [];
  const duplicateStatus = screening ? pending.length ? 'blocking' : matches(screening).length ? 'cleared' : 'clear' :
    revision.screenings.length ? 'stale' : 'unscreened';
  const documents = revision.documents.map((doc) => ({
    id: doc.id, requirement: doc.requirement, type: doc.documentType, evidenceId: doc.evidence.id,
    fileName: doc.fileName, mimeType: doc.evidence.mimeType, uploadedAt: doc.evidence.createdAt.toISOString(), size: doc.evidence.sizeBytes,
    scanner: doc.scanner, expiresOn: doc.expiresOn, maskedReference: mask(decryptField(doc.reference)),
  }));
  const documentsReady = !!policy && policy.documents.every((slot) => !slot.required || documents.some((doc) =>
    doc.requirement === slot.key && slot.types.some((type) => type === doc.type) && (!doc.expiresOn || doc.expiresOn > formatBusinessDate(new Date()))));
  const completeness = {
    personal: checkIdentity(data), contact: checkContact(data, policy), documents: documentsReady,
    duplicates: !!screening, membership: checkMembership(data, policy, application.kind),
  };
  const timeline = await prisma.nidhiOnboardingEvent.findMany({
    where: { caseId, application: scope(actor), action: { notIn: ['DOCUMENT_OPENED', 'SAVED'] } },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 30,
    select: { action: true, createdAt: true, detail: true, actorId: true },
  });
  const actors = await prisma.user.findMany({
    where: { tenantId: actor.tenantId, appType: actor.appType, id: { in: [...new Set([...timeline.map((entry) => entry.actorId), application.makerId])] } },
    select: { id: true, name: true },
  });
  const names = new Map(actors.map((person) => [person.id, person.name]));
  const { member, workflow } = application;
  const submittedPolicy = revision.submittedAt && revision.policyId ? await prisma.nidhiPolicyVersion.findFirst({
    where: { tenantId: actor.tenantId, appType: actor.appType, id: revision.policyId }, select: { versionCode: true },
  }) : null;
  return {
    id: application.id, reference: application.caseRef, stage: application.stage, kind: application.kind, version: application.version,
    customerRef: application.customer?.customerCode ?? null,
    member: member && { id: member.id, reference: member.memberNumber, status: member.membershipStatus, joinedAt: member.joinedAt?.toISOString() },
    workflow: workflow && { id: workflow.id, revision: workflow.revision,
      canResume: workflow.stage !== 'AUTHORIZED' || workflow.checkerId === actor.userId,
      expired: !!workflow.expiresAt && workflow.expiresAt <= new Date() },
    editor: canEdit,
    reviewer: canReview,
    owner: names.get(application.makerId) ?? null,
    canReopen: access === 'maker' && application.makerId === actor.userId && application.stage === 'RETURNED',
    canPrepareNominees: access === 'maker' && application.makerId === actor.userId && application.stage === 'ADMITTED' &&
      !!data.membership?.nominees?.length && !timeline.some((item) => item.action === 'NOMINEES_SUBMITTED'),
    canPrepare: access === 'checker' && application.makerId !== actor.userId && application.stage === 'KYC_COMPLETE',
    revision: { id: revision.id, number: revision.number, submittedAt: revision.submittedAt?.toISOString() ?? null },
    updatedAt: application.updatedAt.toISOString(),
    data: { ...data,
      contact: data.contact && { ...data.contact, phone: canEdit ? data.contact.phone : mask(data.contact.phone) ?? '',
        email: canEdit ? data.contact.email : mask(data.contact.email) ?? '' } },
    previous, policy, policyVersion: submittedPolicy?.versionCode ?? policy?.code,
    stalePolicy: !!revision.submittedAt && (!policy || policy.id !== revision.policyId || policy.digest !== revision.policyDigest || policy.termsId !== revision.termsId),
    screening: { id: screening?.id, status: duplicateStatus,
      candidates: pending.map(({ existingCustomerId, maskedName, maskedPhone, customerCode, memberNumber, reasons }) =>
        ({ id: existingCustomerId, maskedName, maskedPhone, customerCode, memberNumber, reasons })) },
    documents, completeness,
    submitReady: Object.values(completeness).every(Boolean) && !!policy &&
      (!data.membership?.nominees?.length || documents.some((doc) => doc.requirement === 'nominee')),
    timeline: timeline.map((entry) => ({
      action: entry.action, date: entry.createdAt.toISOString(), actor: names.get(entry.actorId) ?? null,
      remarks: (entry.detail as Prisma.JsonObject).remarks as string | undefined,
    })),
  };
}

export type OnboardingCaseView = Awaited<ReturnType<typeof getOnboardingCase>>;

export async function listOnboarding(actor: Actor, access: OnboardingAccess,
  input: { tab?: string; search?: string; cursor?: string; stage?: string }) {
  const scoped = scope(actor);
  const search = input.search?.trim().slice(0, 100);
  const review = input.tab === 'review';
  const customers = input.tab === 'start';
  const roster = input.tab === 'directory' || input.tab === 'nominees' || input.tab === 'exit';
  const visible: Prisma.NidhiOnboardingCaseWhereInput = access === 'checker' ?
    { stage: { not: 'DRAFT' }, makerId: { not: actor.userId } } : access === 'maker' ?
      { OR: [{ makerId: actor.userId }, { stage: 'ADMITTED' }] } : { stage: 'ADMITTED' };
  const caseWhere = { ...scoped, ...visible };
  const matchesCase = search ? { OR: [{ caseRef: { contains: search } }, { personName: { contains: search } },
    { customer: { customerCode: { contains: search } } }] } : {};
  const rows = !customers && !roster ? await prisma.nidhiOnboardingCase.findMany({
    where: { ...scoped, AND: [visible, matchesCase, ...(review ? [access === 'checker' ?
      { stage: { in: [...reviewStages, 'KYC_COMPLETE'] } } : { id: '' }] : []),
    ...(input.tab === 'renewals' ? [{ kind: { not: 'ADMISSION' } }] : []), ...(input.stage ? [{ stage: input.stage }] : [])],
    ...(input.cursor ? { id: { gt: input.cursor } } : {}) },
    orderBy: { id: 'asc' }, take: pageSize + 1,
    select: { id: true, caseRef: true, personName: true, stage: true, makerId: true, updatedAt: true,
      customer: { select: { customerCode: true } } },
  }) : [];
  const members = roster ? await prisma.nidhiMemberProfile.findMany({
    where: { ...scoped, customer: { ...scoped, deletedAt: null }, ...(input.cursor ? { id: { gt: input.cursor } } : {}),
      ...(input.stage ? { membershipStatus: input.stage } : {}),
      ...(search ? { OR: [{ memberNumber: { contains: search } }, { customer: { name: { contains: search } } },
        { customer: { customerCode: { contains: search } } }] } : {}) },
    orderBy: { id: 'asc' }, take: pageSize + 1,
    select: { id: true, memberNumber: true, membershipStatus: true,
      customer: { select: { name: true, customerCode: true, kycStatus: true, kycMethod: true } } },
  }) : [];
  const candidates = customers && access === 'maker' ? await prisma.customer.findMany({
    where: { ...scoped, deletedAt: null, status: 'active',
      ...(input.cursor ? { id: { gt: input.cursor } } : {}),
      ...(search ? { OR: [{ name: { contains: search } }, { customerCode: { contains: search } }] } : {}) },
    orderBy: { id: 'asc' }, take: pageSize + 1,
    select: { id: true, name: true, customerCode: true, nidhiMembership: { select: { id: true, memberNumber: true } } },
  }) : [];
  const owners = await prisma.user.findMany({
    where: { tenantId: actor.tenantId, appType: actor.appType, id: { in: rows.map((row) => row.makerId) } },
    select: { id: true, name: true },
  });
  const [active, applications, kyc, action] = await Promise.all([
    prisma.nidhiMemberProfile.count({ where: { ...scoped, membershipStatus: 'approved', customer: { ...scoped, deletedAt: null } } }),
    prisma.nidhiOnboardingCase.count({ where: { ...caseWhere, AND: [{ stage: { notIn: terminalStages } }] } }),
    access === 'checker' ? prisma.nidhiOnboardingCase.count({ where: { ...scoped, stage: 'KYC_REVIEW_REQUIRED', makerId: { not: actor.userId } } }) : 0,
    access === 'maker' ? prisma.nidhiOnboardingCase.count({ where: { ...scoped, makerId: actor.userId, stage: { in: ['DRAFT', 'RETURNED'] } } }) : 0,
  ]);
  const results = customers ? candidates : roster ? members : rows;
  return { metrics: { active, applications, kyc, action },
    rows: rows.slice(0, pageSize).map((row) => ({ ...row, owner: owners.find((person) => person.id === row.makerId)?.name ?? null })),
    members: members.slice(0, pageSize), candidates: candidates.slice(0, pageSize),
    next: results.length > pageSize ? results[pageSize - 1].id : null };
}
