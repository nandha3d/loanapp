import type { en } from '@/i18n/en';
import type { getNidhiCustomerDepositsData } from '@/lib/nidhi/customerDeposits';

export type DepositsWorkspaceData = Awaited<ReturnType<typeof getNidhiCustomerDepositsData>>;
export type DepositCopy = typeof en.nidhi;

export type DepositTabId =
  | 'overview'
  | 'accounts'
  | 'applications'
  | 'rd'
  | 'payouts'
  | 'maturity'
  | 'certificates'
  | 'reports'
  | 'schemes'
  | 'savings';

export type SetupSubTabId =
  | 'readiness'
  | 'policy'
  | 'catalogue'
  | 'builder'
  | 'charts'
  | 'review';

export type DepositCommandRunner = (
  payload: Record<string, unknown>,
  options?: { successMessage?: string; silent?: boolean },
) => Promise<Record<string, unknown> | null>;

export function formatDepositInr(language: string, value: string | number | null | undefined): string {
  if (value == null || value === '') return '—';
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return String(value);
  return new Intl.NumberFormat(language, {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(num);
}

export function normalizeDepositTab(raw?: string): DepositTabId {
  switch (raw) {
    case 'accounts':
    case 'applications':
    case 'rd':
    case 'payouts':
    case 'maturity':
    case 'certificates':
    case 'reports':
    case 'schemes':
    case 'savings':
      return raw;
    default:
      return 'overview';
  }
}

export function normalizeSetupSubTab(raw?: string): SetupSubTabId {
  switch (raw) {
    case 'readiness':
    case 'policy':
    case 'catalogue':
    case 'builder':
    case 'charts':
    case 'review':
      return raw;
    default:
      return 'readiness';
  }
}
