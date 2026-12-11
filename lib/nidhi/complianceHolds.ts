import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { NIDHI_APP_TYPE } from './edition';
import type { NidhiCommand } from './policy';

export const NIDHI_COMPLIANCE_EXCEPTIONS_GROUP = 'nidhi_compliance_exceptions';

const newRegulatedActions = new Set<NidhiCommand>([
  'admitMember',
  'allotShares',
  'publishDepositProduct',
  'openDeposit',
  'acceptDeposit',
  'collectFieldDeposit',
  'renewDeposit',
  'sanctionSecuredLoan',
  'fundSecuredLoan',
  'activateImport',
]);

const exceptionState = z.object({
  appType: z.string().optional(),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  status: z.enum(['OPEN', 'RESOLVED']),
});

export async function assertNoNidhiComplianceHold(
  tx: Prisma.TransactionClient,
  scope: { tenantId: string; appType: string },
  command: NidhiCommand,
) {
  if (scope.appType !== NIDHI_APP_TYPE || !newRegulatedActions.has(command)) return;
  const entries = await tx.appSetting.findMany({
    where: { tenantId: scope.tenantId, group: NIDHI_COMPLIANCE_EXCEPTIONS_GROUP },
    select: { value: true },
  });
  for (const entry of entries) {
    let record: z.infer<typeof exceptionState>;
    try {
      record = exceptionState.parse(JSON.parse(entry.value));
    } catch {
      throw new Error('NIDHI_COMPLIANCE_EXCEPTION_DATA_INVALID');
    }
    // Earlier Nidhi exception records were tenant-wide and omitted the module.
    if (record.appType && record.appType !== scope.appType) continue;
    if (record.severity === 'CRITICAL' && record.status === 'OPEN') {
      throw new Error('NIDHI_CRITICAL_COMPLIANCE_HOLD');
    }
  }
}
