import prisma from '@/lib/db';
import { getNidhiEdition } from './edition';

export type DemoEgressRecord = Readonly<{
  tenantId: string;
  channel: string;
  event: string;
  entityType: string | null;
  entityId: string | null;
  branchId: string | null;
  recordedAt: string;
}>;

const RECENT_SINK_LIMIT = 50;
const recentSuppressedEvents: DemoEgressRecord[] = [];

export function shouldSuppressLiveEgress(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(getNidhiEdition(env));
}

export function listRecentDemoEgressEvents(): ReadonlyArray<DemoEgressRecord> {
  return [...recentSuppressedEvents];
}

export function clearRecentDemoEgressEvents(): void {
  recentSuppressedEvents.length = 0;
}

/**
 * Intercepts outbound notifications/webhooks in NIDHI_CORE sandbox/hosted_demo
 * without transmitting real email/SMS/WhatsApp/push traffic or storing PII.
 */
export async function recordNidhiDemoEgressSuppressed(input: {
  tenantId: string;
  channel: string;
  event: string;
  entityType?: string | null;
  entityId?: string | null;
  branchId?: string | null;
  persistAudit?: boolean;
}): Promise<DemoEgressRecord> {
  const record: DemoEgressRecord = {
    tenantId: input.tenantId,
    channel: input.channel,
    event: input.event,
    entityType: input.entityType ?? null,
    entityId: input.entityId ?? null,
    branchId: input.branchId ?? null,
    recordedAt: new Date().toISOString(),
  };

  recentSuppressedEvents.push(record);
  if (recentSuppressedEvents.length > RECENT_SINK_LIMIT) {
    recentSuppressedEvents.shift();
  }

  if (input.persistAudit !== false) {
    await prisma.auditLog.create({
      data: {
        tenantId: input.tenantId,
        action: 'nidhi_demo_egress_suppressed',
        entityType: input.entityType ?? 'egress_sink',
        entityId: input.entityId ?? input.event,
        newValue: JSON.stringify({
          channel: input.channel,
          event: input.event,
          branchId: input.branchId ?? null,
          suppressed: true,
        }),
      },
    }).catch(() => null);
  }

  return record;
}
