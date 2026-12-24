import { normalizeEnabledModules } from '@/lib/subscription';

export const CHIT_PLAN_PREFIX = 'chit-';

export function standaloneChitWorkspace(enabledModules: unknown) {
  const modules = [...new Set(normalizeEnabledModules(enabledModules))];
  return modules.length === 1 && modules[0] === 'chitfunds';
}

export function planCatalogScope(enabledModules: unknown) {
  return standaloneChitWorkspace(enabledModules)
    ? { OR: [{ plan: { startsWith: CHIT_PLAN_PREFIX } }, { plan: 'free' }] }
    : { NOT: { plan: { startsWith: CHIT_PLAN_PREFIX } } };
}

// Chit subscriptions start free. Paid tiers activate through the web checkout.
export function registrationPlanWhere(plan: string, modules: string[]) {
  return {
    plan,
    isActive: true,
    ...planCatalogScope(modules),
    ...(standaloneChitWorkspace(modules) ? { monthlyPrice: 0, AND: [{ plan: 'free' }] } : {}),
  };
}
