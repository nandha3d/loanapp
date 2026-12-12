import { createHash } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import { NIDHI_APP_TYPE } from './edition';
import { buildVerifiedSourceRegister } from './regulatorySourceCatalogue';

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
const BROKEN_MCA_URL_RE = /mca\.gov\.in\/nidhi-rules/i;
export const NIDHI_SYNTHETIC_REPAIR_SETTING_KEY = 'nidhi_synthetic_fixture_repairs';

export type SyntheticRepairChange = {
  table: string;
  id: string;
  field: string;
  reason: string;
};

export type SyntheticRepairReport = {
  apply: boolean;
  inspected: number;
  repaired: number;
  skippedApprovedHistorical: number;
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
      BROKEN_MCA_URL_RE.test(String((entry as { url: string }).url)),
  );
}

/**
 * Repairs unapproved mutable synthetic fixtures (statutory inputs, share terms, deposit limits, lending terms)
 * and records non-destructive provenance annotations for append-only synthetic policy versions,
 * while strictly leaving all approved historical records untouched.
 */
export async function repairNidhiSyntheticFixtures(options: {
  prisma: PrismaClient;
  apply: boolean;
  tenantId?: string;
}): Promise<SyntheticRepairReport> {
  const { prisma, apply, tenantId } = options;
  const changes: SyntheticRepairChange[] = [];
  const immutableSyntheticFindings: SyntheticRepairChange[] = [];
  let inspected = 0;
  let repaired = 0;
  let skippedApprovedHistorical = 0;

  const tenantFilter = tenantId ? { tenantId } : {};

  // Load existing non-destructive annotations per tenant to ensure strict idempotency
  const existingSettingRows = await prisma.appSetting.findMany({
    where: { key: NIDHI_SYNTHETIC_REPAIR_SETTING_KEY, ...tenantFilter },
  });
  const annotationsByTenant = new Map<string, Record<string, Record<string, unknown>>>();
  const dirtyTenants = new Set<string>();
  for (const row of existingSettingRows) {
    try {
      annotationsByTenant.set(row.tenantId, JSON.parse(row.value) as Record<string, Record<string, unknown>>);
    } catch {
      annotationsByTenant.set(row.tenantId, {});
    }
  }

  // 1. Policy versions (append-only by DB trigger): never mutate table; annotate synthetic provenance non-destructively
  const policies = await prisma.nidhiPolicyVersion.findMany({
    where: { appType: NIDHI_APP_TYPE, ...tenantFilter },
    include: { approval: { select: { tenantId: true, appType: true, versionId: true, signedEvidenceHash: true } } },
  });

  for (const policy of policies) {
    inspected += 1;
    const isSyntheticPolicy =
      policy.versionCode.startsWith('DEMO-POL-') || policy.legalEntityRef.includes('synthetic');
    const isApproved = Boolean(policy.approval);
    const brokenUrl = hasBrokenRegulatoryUrl(policy.sourceRegister);
    const placeholderHash = isRepeatedHexPlaceholder(policy.evidenceHash);
    const placeholderSignedHash = isRepeatedHexPlaceholder(policy.approval?.signedEvidenceHash);

    if (!brokenUrl && !placeholderHash && !placeholderSignedHash) continue;

    if (isApproved) {
      skippedApprovedHistorical += 1;
    }

    immutableSyntheticFindings.push({
      table: 'nidhi_policy_versions',
      id: policy.id,
      field: brokenUrl ? 'sourceRegister' : 'evidenceHash',
      reason: isApproved
        ? 'immutable_approved_historical_record_preserved'
        : 'immutable_policy_version_table_preserved',
    });

    if (isSyntheticPolicy) {
      const tenantMap = annotationsByTenant.get(policy.tenantId) ?? {};
      if (!tenantMap[policy.id]) {
        changes.push({
          table: 'app_settings:nidhi_synthetic_fixture_repairs',
          id: policy.id,
          field: brokenUrl ? 'sourceRegisterAnnotation' : 'evidenceProvenanceAnnotation',
          reason: 'annotated_immutable_synthetic_fixture_non_destructively',
        });
        tenantMap[policy.id] = {
          versionCode: policy.versionCode,
          brokenUrlSuperseded: brokenUrl,
          verifiedSourceRegister: brokenUrl
            ? buildVerifiedSourceRegister(
                policy.versionCode.includes('EXPIRED') ? 'Nidhi Rules 2014 (Historical)' : 'Nidhi Rules 2014',
              )
            : undefined,
          canonicalFixtureDigest: placeholderHash
            ? computeSyntheticFixtureDigest(policy.versionCode, {
                versionCode: policy.versionCode,
                legalEntityRef: policy.legalEntityRef,
              })
            : undefined,
          originalPreserved: true,
        };
        annotationsByTenant.set(policy.tenantId, tenantMap);
        dirtyTenants.add(policy.tenantId);
        repaired += 1;
      }
    }
  }

  if (apply) {
    for (const dirtyTenantId of dirtyTenants) {
      const payload = JSON.stringify(annotationsByTenant.get(dirtyTenantId) ?? {});
      await prisma.appSetting.upsert({
        where: { tenantId_key: { tenantId: dirtyTenantId, key: NIDHI_SYNTHETIC_REPAIR_SETTING_KEY } },
        create: {
          tenantId: dirtyTenantId,
          key: NIDHI_SYNTHETIC_REPAIR_SETTING_KEY,
          value: payload,
          group: 'compliance',
        },
        update: { value: payload },
      });
    }
  }

  // 2. Statutory CA/CS inputs (trigger blocks updates ONLY after approvedAt is set)
  const statutoryInputs = await prisma.nidhiStatutoryInput.findMany({
    where: { appType: NIDHI_APP_TYPE, ...tenantFilter },
  });

  for (const stat of statutoryInputs) {
    inspected += 1;
    if (!isRepeatedHexPlaceholder(stat.evidenceHash)) continue;
    if (stat.approvedAt) {
      skippedApprovedHistorical += 1;
      immutableSyntheticFindings.push({
        table: 'nidhi_statutory_inputs',
        id: stat.id,
        field: 'evidenceHash',
        reason: 'immutable_approved_historical_record_preserved',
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

  // 3. Unapproved mutable share terms & deposit limits & lending policy terms
  const shareTermsRows = await prisma.nidhiShareTerms.findMany({
    where: { appType: NIDHI_APP_TYPE, ...tenantFilter },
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
    where: { appType: NIDHI_APP_TYPE, ...tenantFilter },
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

  return {
    apply,
    inspected,
    repaired,
    skippedApprovedHistorical,
    changes,
    immutableSyntheticFindings,
  };
}
