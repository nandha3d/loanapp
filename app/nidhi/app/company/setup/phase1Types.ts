import type { getPhase1SetupOverview } from '@/lib/nidhi/phase1Setup';
import type { en } from '@/i18n/en';

export type Phase1OverviewData = Awaited<ReturnType<typeof getPhase1SetupOverview>>;
export type Phase1Copy = typeof en.nidhi;

export type Phase1PostFn = (
  payload: Record<string, unknown>,
  onSuccess?: (resData: unknown) => void,
) => Promise<void>;
