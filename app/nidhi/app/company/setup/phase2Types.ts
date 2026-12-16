import type { getPhase2SetupOverview } from '@/lib/nidhi/phase2Setup';
import type { en } from '@/i18n/en';

export type Phase2OverviewData = Awaited<ReturnType<typeof getPhase2SetupOverview>>;
export type Phase2Copy = typeof en.nidhi;

export type Phase2PostFn = (
  payload: Record<string, unknown>,
  onSuccess?: (resData: unknown) => void,
) => Promise<void>;
