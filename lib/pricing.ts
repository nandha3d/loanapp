export type VerticalBaseCatalogItem = {
  id: string;
  module: string;
  displayName: string;
  description: string | null;
  monthlyPrice: number;
  isActive: boolean;
  sortOrder: number;
};

export const STANDARD_VERTICAL_BASES: VerticalBaseCatalogItem[] = [
  {
    id: '',
    module: 'microlending',
    displayName: 'Micro Lending',
    description: 'Manage micro loans, daily collections, routes, and agents',
    monthlyPrice: 0,
    isActive: true,
    sortOrder: 0,
  },
];

export function withStandardVerticalBases<T extends VerticalBaseCatalogItem>(modules: T[]) {
  const allowedModules = modules.filter((item) => item.module === 'microlending');
  const moduleKeys = new Set(allowedModules.map((item) => item.module));
  const missingModules = STANDARD_VERTICAL_BASES.filter((item) => !moduleKeys.has(item.module));
  return [...allowedModules, ...missingModules].sort((a, b) => a.sortOrder - b.sortOrder);
}

export function normalizeSelectedModules(selectedModules: unknown): string[] {
  if (!Array.isArray(selectedModules)) return ['microlending'];

  const modules = selectedModules
    .map((module) => String(module).trim())
    .filter((module) => module === 'microlending');

  return modules.length > 0 ? Array.from(new Set(modules)) : ['microlending'];
}

export function calculateVerticalSubscriptionPricing(
  planMonthlyPrice: number,
  selectedModules: string[],
  addonsPrice = 0
) {
  const verticalCount = Math.max(selectedModules.length, 1);
  const basePlanPrice = planMonthlyPrice;
  const modulesPrice = planMonthlyPrice * Math.max(verticalCount - 1, 0);
  const totalMonthlyPrice = basePlanPrice + modulesPrice + addonsPrice;

  return {
    basePlanPrice,
    modulesPrice,
    addonsPrice,
    totalMonthlyPrice,
    verticalCount,
  };
}

/**
 * Whole-percent saving of paying a plan yearly versus twelve monthly payments.
 * Computed here (server side) so clients only render the figure; 0 when the
 * yearly price is not actually cheaper.
 */
export function yearlySavingsPercent(monthlyPrice: number, yearlyPrice: number): number {
  const twelveMonths = monthlyPrice * 12;
  if (!(monthlyPrice > 0) || !(yearlyPrice > 0) || yearlyPrice >= twelveMonths) return 0;
  return Math.round(((twelveMonths - yearlyPrice) / twelveMonths) * 100);
}

export function addonKeysFromSubscriptionFlags(flags: {
  whatsappSmsEnabled?: boolean;
  bureauEnabled?: boolean;
  kycEnabled?: boolean;
  gpsTrackingEnabled?: boolean;
  premiumAccountingEnabled?: boolean;
  npaEnabled?: boolean;
  [flag: string]: unknown;
}) {
  const selectedAddons: string[] = [];
  if (flags.whatsappSmsEnabled) selectedAddons.push('whatsapp_sms');
  if (flags.bureauEnabled) selectedAddons.push('bureau');
  if (flags.kycEnabled) selectedAddons.push('kyc');
  if (flags.gpsTrackingEnabled) selectedAddons.push('gps_tracking');
  if (flags.premiumAccountingEnabled) selectedAddons.push('premium_accounting');
  if (flags.npaEnabled) selectedAddons.push('npa');
  return selectedAddons;
}
