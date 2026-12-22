import { createHash } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import { NIDHI_APP_TYPE } from './edition';
import {
  buildPendingSourceRegister,
  classifyRegulatoryUrlDefect,
  COMPATIBILITY_GROUP_METADATA,
  isInvalidRegulatoryUrl,
} from './regulatorySourceCatalogue';

/**
 * Computes a real SHA-256 digest over actual serialized synthetic fixture bytes.
 * Kept out of regulatorySourceCatalogue.ts so Client Components can import the catalogue safely.
 */
export function computeSyntheticFixtureDigest(label: string, payload: unknown): string {
  return createHash('sha256')
    .update(`NIDHI_SYNTHETIC_FIXTURE:${label}:${JSON.stringify(payload)}`)
    .digest('hex');
}

const PLACEHOLDER_HEX_RE = /^([a-f0-9])\1{63}$/i;
export const NIDHI_SYNTHETIC_REPAIR_SETTING_KEY = 'nidhi_synthetic_fixture_repairs';

export type SyntheticRepairChange = {
  table: string;
  id: string;
  field: string;
  reason: string;
};

export type SyntheticRepairReport = {
  tenantId: string;
  apply: boolean;
  approvalRef: string | null;
  backupRef: string | null;
  inspected: number;
  repaired: number;
  skippedApprovedHistorical: number;
  annotationsCreated: number;
  changes: SyntheticRepairChange[];
  immutableSyntheticFindings: SyntheticRepairChange[];
};

export function isRepeatedHexPlaceholder(value: string | null | undefined): boolean {
  return Boolean(value && PLACEHOLDER_HEX_RE.test(value.trim()));
}

function hasBrokenRegulatoryUrl(sourceRegister: unknown): boolean {
  if (!Array.isArray(sourceRegister)) return false;
  return sourceRegister.some(
    (entry) =>
      entry &&
      typeof entry === 'object' &&
      typeof (entry as { url?: unknown }).url === 'string' &&
      isInvalidRegulatoryUrl(String((entry as { url: string }).url)),
  );
}

function isBlanketAll13PassDecision(evaluation: unknown, decisionRef: string): boolean {
  const evalObj = (evaluation ?? {}) as {
    status?: string;
    facts?: { rules?: Record<string, string> };
    rules?: string[];
  };
  if (decisionRef.startsWith('demo-') && evalObj.status === 'ALLOW') {
    const rules = evalObj.facts?.rules;
    if (rules && Object.keys(rules).length === 13 && Object.values(rules).every((v) => v === 'PASS')) {
      return true;
    }
  }
  return false;
}

/**
 * Safe non-destructive provenance annotation & unapproved synthetic fixture repair.
 *
 * Rules:
 * 1. Explicit `tenantId` is mandatory on both dry-run and apply (no global cross-tenant sweeps).
 * 2. Both `approvalRef` and `backupRef` are mandatory when `apply: true`.
 * 3. Production / live non-synthetic tenants are strictly refused.
 * 4. Immutable approved records (`nidhi_policy_versions`, `nidhi_policy_decisions`, approved `nidhi_statutory_inputs`,
 *    GL entries) are NEVER modified; instead, append-only `NidhiProvenanceAnnotation` records are created cleanly.
 * 5. Repeated apply runs are strictly idempotent (zero duplicate annotations).
 */
export async function repairNidhiSyntheticFixtures(options: {
  prisma: PrismaClient;
  apply: boolean;
  tenantId?: string;
  approvalRef?: string;
  backupRef?: string;
  actorId?: string;
}): Promise<SyntheticRepairReport> {
  const { prisma, apply, tenantId, approvalRef, backupRef, actorId } = options;

  if (!tenantId || !tenantId.trim()) {
    throw new Error('NIDHI_REPAIR_TENANT_REQUIRED');
  }
  const cleanTenantId = tenantId.trim();

  if (apply) {
    if (!approvalRef?.trim() || !backupRef?.trim()) {
      throw new Error('NIDHI_REPAIR_APPROVAL_AND_BACKUP_REQUIRED');
    }
  }

  // Verify synthetic/sandbox provenance before inspecting or repairing
  const [tenantProfile, appProfile, demoPolicyCount] = await Promise.all([
    prisma.tenant.findFirst({ where: { id: cleanTenantId }, select: { id: true, name: true, slug: true } }),
    prisma.nidhiCompanyApplicabilityProfile.findFirst({
      where: { tenantId: cleanTenantId, appType: NIDHI_APP_TYPE },
      orderBy: { revision: 'desc' },
      select: { isSyntheticTraining: true },
    }),
    prisma.nidhiPolicyVersion.count({
      where: {
        tenantId: cleanTenantId,
        appType: NIDHI_APP_TYPE,
        OR: [{ versionCode: { startsWith: 'DEMO-' } }, { versionCode: { startsWith: 'SANDBOX-' } }, { legalEntityRef: { contains: 'synthetic' } }],
      },
    }),
  ]);
  const looksSyntheticTenant =
    Boolean(appProfile?.isSyntheticTraining) ||
    demoPolicyCount > 0 ||
    /demo|sandbox|synth|test/i.test(cleanTenantId) ||
    /demo|sandbox|synth|test/i.test(`${tenantProfile?.name ?? ''} ${tenantProfile?.slug ?? ''}`);
  if (!looksSyntheticTenant || appProfile?.isSyntheticTraining === false) {
    throw new Error('NIDHI_REPAIR_PRODUCTION_TENANT_FORBIDDEN');
  }

  const changes: SyntheticRepairChange[] = [];
  const immutableSyntheticFindings: SyntheticRepairChange[] = [];
  let inspected = 0;
  let repaired = 0;
  let skippedApprovedHistorical = 0;
  let annotationsCreated = 0;

  const existingAnnotations = await prisma.nidhiProvenanceAnnotation.findMany({
    where: { tenantId: cleanTenantId, appType: NIDHI_APP_TYPE },
    select: { targetTable: true, targetRecordId: true, originalField: true, defectCategory: true, annotationRevision: true },
  });
  const existingKeySet = new Set(
    existingAnnotations.map((a) => `${a.targetTable}:${a.targetRecordId}:${a.originalField}:${a.defectCategory}`),
  );
  const maxRevByField = new Map<string, number>();
  for (const a of existingAnnotations) {
    const fKey = `${a.targetTable}:${a.targetRecordId}:${a.originalField}`;
    maxRevByField.set(fKey, Math.max(maxRevByField.get(fKey) ?? 0, a.annotationRevision));
  }

  // Sync legacy AppSetting mirror for backwards compatibility
  const existingSettingRow = await prisma.appSetting.findUnique({
    where: { tenantId_key: { tenantId: cleanTenantId, key: NIDHI_SYNTHETIC_REPAIR_SETTING_KEY } },
  });
  const tenantMap: Record<string, Record<string, unknown>> = (() => {
    try {
      return existingSettingRow?.value ? (JSON.parse(existingSettingRow.value) as Record<string, Record<string, unknown>>) : {};
    } catch {
      return {};
    }
  })();
  let mirrorDirty = false;

  const recordProvenanceAnnotation = async (params: {
    targetTable: string;
    targetRecordId: string;
    originalField: string;
    originalValueHash: string;
    originalReference: string;
    defectCategory: string;
    correctedReference?: string;
    correctedLabel?: string;
  }) => {
    const dedupeKey = `${params.targetTable}:${params.targetRecordId}:${params.originalField}:${params.defectCategory}`;
    if (existingKeySet.has(dedupeKey)) return false;

    changes.push({
      table: 'nidhi_provenance_annotations',
      id: params.targetRecordId,
      field: params.originalField,
      reason: `non_destructive_${params.defectCategory.toLowerCase()}`,
    });

    if (apply) {
      const fKey = `${params.targetTable}:${params.targetRecordId}:${params.originalField}`;
      const nextRev = (maxRevByField.get(fKey) ?? 0) + 1;
      await prisma.nidhiProvenanceAnnotation.create({
        data: {
          tenantId: cleanTenantId,
          appType: NIDHI_APP_TYPE,
          targetTable: params.targetTable,
          targetRecordId: params.targetRecordId,
          originalField: params.originalField,
          originalValueHash: params.originalValueHash,
          originalReference: params.originalReference.slice(0, 512),
          defectCategory: params.defectCategory,
          correctedReference: params.correctedReference?.slice(0, 512) ?? null,
          correctedLabel: params.correctedLabel?.slice(0, 191) ?? null,
          annotationRevision: nextRev,
          reason: (params.correctedLabel ?? `Non-destructive provenance annotation for ${params.defectCategory}`).slice(0, 500),
          approvalRef: approvalRef!.trim(),
          backupRef: backupRef!.trim(),
          authorId: actorId ?? 'SYSTEM_REPAIR_CLI',
        },
      });
      maxRevByField.set(fKey, nextRev);
      existingKeySet.add(dedupeKey);
      annotationsCreated += 1;
    }
    repaired += 1;
    return true;
  };

  // 1. Policy versions (append-only immutable): never mutate; annotate broken URLs & placeholder hashes
  const policies = await prisma.nidhiPolicyVersion.findMany({
    where: { tenantId: cleanTenantId, appType: NIDHI_APP_TYPE },
    include: { approval: { select: { signedEvidenceHash: true } } },
  });

  for (const policy of policies) {
    inspected += 1;
    const brokenUrl = hasBrokenRegulatoryUrl(policy.sourceRegister);
    const placeholderHash = isRepeatedHexPlaceholder(policy.evidenceHash);
    const placeholderSignedHash = isRepeatedHexPlaceholder(policy.approval?.signedEvidenceHash);
    if (!brokenUrl && !placeholderHash && !placeholderSignedHash) continue;

    if (policy.approval) skippedApprovedHistorical += 1;

    immutableSyntheticFindings.push({
      table: 'nidhi_policy_versions',
      id: policy.id,
      field: brokenUrl ? 'sourceRegister' : 'evidenceHash',
      reason: 'immutable_historical_record_preserved',
    });

    if (brokenUrl) {
      const regArr = Array.isArray(policy.sourceRegister)
        ? (policy.sourceRegister as Array<{ ruleId?: string; url?: string }>)
        : [];
      const badEntries = regArr.filter((e) => e?.url && isInvalidRegulatoryUrl(e.url));
      for (const bad of badEntries) {
        const ruleKey = typeof bad.ruleId === 'string' ? bad.ruleId.trim().toUpperCase() : '';
        const meta = ruleKey ? COMPATIBILITY_GROUP_METADATA[ruleKey] : undefined;
        const badUrl = String(bad.url);
        const defect = classifyRegulatoryUrlDefect(badUrl) ?? 'INVALID_URL_HOST';
        if (meta) {
          await recordProvenanceAnnotation({
            targetTable: 'nidhi_policy_versions',
            targetRecordId: policy.id,
            originalField: `sourceRegister.${ruleKey}`,
            originalValueHash: policy.evidenceHash,
            originalReference: badUrl,
            defectCategory: defect,
            correctedReference: meta.url,
            correctedLabel: `Supersedes broken ${ruleKey} (${meta.sourceCode}) source URL in ${policy.versionCode}`,
          });
        } else {
          await recordProvenanceAnnotation({
            targetTable: 'nidhi_policy_versions',
            targetRecordId: policy.id,
            originalField: `sourceRegister.${ruleKey || 'UNKNOWN'}`,
            originalValueHash: policy.evidenceHash,
            originalReference: badUrl,
            defectCategory: 'UNRESOLVED_SOURCE_MAPPING',
            correctedLabel: `Unresolved source mapping in ${policy.versionCode} (manual professional review required)`,
          });
        }
      }
    }
    if (placeholderHash || placeholderSignedHash) {
      await recordProvenanceAnnotation({
        targetTable: 'nidhi_policy_versions',
        targetRecordId: policy.id,
        originalField: placeholderHash ? 'evidenceHash' : 'signedEvidenceHash',
        originalValueHash: policy.evidenceHash,
        originalReference: policy.versionCode,
        defectCategory: 'REPEATED_HEX_PLACEHOLDER',
        correctedLabel: `Synthetic digest provenance for ${policy.versionCode}`,
      });
    }

    if (!tenantMap[policy.id]) {
      tenantMap[policy.id] = {
        versionCode: policy.versionCode,
        brokenUrlSuperseded: brokenUrl,
        verifiedSourceRegister: brokenUrl
          ? buildPendingSourceRegister(policy.versionCode.includes('EXPIRED') ? 'Nidhi Rules 2014 (Historical)' : 'Nidhi Rules 2014')
          : undefined,
        originalPreserved: true,
      };
      mirrorDirty = true;
    }
  }

  // 2. Policy decisions: annotate blanket synthetic all-13-PASS decisions missing snapshots
  const decisions = await prisma.nidhiPolicyDecision.findMany({
    where: { tenantId: cleanTenantId, appType: NIDHI_APP_TYPE },
    select: { id: true, decisionRef: true, command: true, evaluation: true },
  });
  const decIds = decisions.map((d) => d.id);
  const existingSnaps = decIds.length > 0
    ? await prisma.nidhiComplianceEvaluationSnapshot.findMany({
        where: { tenantId: cleanTenantId, policyDecisionId: { in: decIds } },
        select: { policyDecisionId: true },
      })
    : [];
  const snapSet = new Set(existingSnaps.map((s) => s.policyDecisionId));

  for (const dec of decisions) {
    inspected += 1;
    if (!snapSet.has(dec.id) && isBlanketAll13PassDecision(dec.evaluation, dec.decisionRef)) {
      skippedApprovedHistorical += 1;
      immutableSyntheticFindings.push({
        table: 'nidhi_policy_decisions',
        id: dec.id,
        field: 'evaluation.facts.rules',
        reason: 'blanket_all_13_pass_synthetic_decision_preserved_with_annotation',
      });
      await recordProvenanceAnnotation({
        targetTable: 'nidhi_policy_decisions',
        targetRecordId: dec.id,
        originalField: 'evaluation.facts.rules',
        originalValueHash: computeSyntheticFixtureDigest('LEGACY_DECISION', { id: dec.id, ref: dec.decisionRef }),
        originalReference: dec.decisionRef,
        defectCategory: 'BLANKET_ALL_PASS_SYNTHETIC',
        correctedLabel: `Historical pre-WP29 synthetic decision (${dec.command}) lacks clause snapshot`,
      });
    }
  }

  // 3. Unapproved mutable synthetic fixtures (approved rows remain strictly immutable)
  const statutoryInputs = await prisma.nidhiStatutoryInput.findMany({
    where: { tenantId: cleanTenantId, appType: NIDHI_APP_TYPE },
  });
  for (const stat of statutoryInputs) {
    inspected += 1;
    if (!isRepeatedHexPlaceholder(stat.evidenceHash)) continue;
    if (stat.approvedAt) {
      skippedApprovedHistorical += 1;
      await recordProvenanceAnnotation({
        targetTable: 'nidhi_statutory_inputs',
        targetRecordId: stat.id,
        originalField: 'evidenceHash',
        originalValueHash: stat.evidenceHash,
        originalReference: stat.sourceDocumentRef,
        defectCategory: 'REPEATED_HEX_PLACEHOLDER',
        correctedLabel: `Approved statutory input ${stat.sourceDocumentRef} preserved immutably`,
      });
      continue;
    }
    const nextHash = computeSyntheticFixtureDigest(stat.sourceDocumentRef || stat.id, {
      id: stat.id,
      ref: stat.sourceDocumentRef,
      nof: stat.netOwnedFunds.toFixed(2),
    });
    changes.push({
      table: 'nidhi_statutory_inputs',
      id: stat.id,
      field: 'evidenceHash',
      reason: 'replaced_repeated_letter_placeholder_hash',
    });
    if (apply) {
      await prisma.nidhiStatutoryInput.update({
        where: { id: stat.id },
        data: { evidenceHash: nextHash },
      });
    }
    repaired += 1;
  }

  const shareTermsRows = await prisma.nidhiShareTerms.findMany({
    where: { tenantId: cleanTenantId, appType: NIDHI_APP_TYPE },
  });
  for (const row of shareTermsRows) {
    inspected += 1;
    if (!isRepeatedHexPlaceholder(row.evidenceHash)) continue;
    if (row.approvedAt) {
      skippedApprovedHistorical += 1;
      continue;
    }
    const nextHash = computeSyntheticFixtureDigest('DEMO_SHARE_TERMS', {
      id: row.id,
      nominalValue: row.nominalValue.toFixed(2),
    });
    changes.push({
      table: 'nidhi_share_terms',
      id: row.id,
      field: 'evidenceHash',
      reason: 'replaced_repeated_letter_placeholder_hash',
    });
    if (apply) {
      await prisma.nidhiShareTerms.update({
        where: { id: row.id },
        data: { evidenceHash: nextHash },
      });
    }
    repaired += 1;
  }

  const limitRows = await prisma.nidhiDepositLimits.findMany({
    where: { tenantId: cleanTenantId, appType: NIDHI_APP_TYPE },
  });
  for (const row of limitRows) {
    inspected += 1;
    if (!isRepeatedHexPlaceholder(row.evidenceHash)) continue;
    if (row.approvedAt) {
      skippedApprovedHistorical += 1;
      continue;
    }
    const nextHash = computeSyntheticFixtureDigest('DEMO_DEPOSIT_LIMITS', {
      id: row.id,
      maxLiability: row.maximumDepositLiability.toFixed(2),
    });
    changes.push({
      table: 'nidhi_deposit_limits',
      id: row.id,
      field: 'evidenceHash',
      reason: 'replaced_repeated_letter_placeholder_hash',
    });
    if (apply) {
      await prisma.nidhiDepositLimits.update({
        where: { id: row.id },
        data: { evidenceHash: nextHash },
      });
    }
    repaired += 1;
  }

  if (apply && mirrorDirty) {
    const payload = JSON.stringify(tenantMap);
    await prisma.appSetting.upsert({
      where: { tenantId_key: { tenantId: cleanTenantId, key: NIDHI_SYNTHETIC_REPAIR_SETTING_KEY } },
      create: {
        tenantId: cleanTenantId,
        key: NIDHI_SYNTHETIC_REPAIR_SETTING_KEY,
        value: payload,
        group: 'compliance',
      },
      update: { value: payload },
    });
  }

  return {
    tenantId: cleanTenantId,
    apply,
    approvalRef: approvalRef?.trim() ?? null,
    backupRef: backupRef?.trim() ?? null,
    inspected,
    repaired,
    skippedApprovedHistorical,
    annotationsCreated,
    changes,
    immutableSyntheticFindings,
  };
}
