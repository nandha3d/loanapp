import type { en } from '@/i18n/en';
import type { getPhase3SetupOverview } from '@/lib/nidhi/phase3Setup';

export type Phase3Copy = typeof en.nidhi;
export type Phase3OverviewData = Awaited<ReturnType<typeof getPhase3SetupOverview>>;
export type Phase3PostFn = (payload: Record<string, unknown>, onSuccess?: (data: unknown) => void) => Promise<void>;
