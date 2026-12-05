import { createHash } from 'node:crypto';
import { z } from 'zod';
import type { NidhiCommand } from './policy';
import type { NidhiPolicyActor } from './policyStore';

export const nidhiEvidenceHash = z.string().regex(/^[a-f0-9]{64}$/i).transform((hash) => hash.toLowerCase());
export const nidhiReference = z.string().trim().regex(/^[a-z0-9][a-z0-9_.-]{0,127}$/);
export const nidhiMoney = z.string().regex(/^(0|[1-9]\d{0,15})(\.\d{1,2})?$/);
export const nidhiCount = z.number().int().positive().max(2147483647);

export function nidhiApprovalIntentRef(
  { tenantId, appType, branchId }: NidhiPolicyActor,
  command: NidhiCommand,
  subjectRef: string,
  facts: readonly (string | number | null)[],
) {
  const hash = createHash('sha256').update(JSON.stringify([tenantId, appType, branchId, command, subjectRef, facts])).digest('hex');
  return `nidhi-${hash}`;
}
