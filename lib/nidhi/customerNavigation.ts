import type { getDictionarySync } from '@/lib/i18n';
import { NIDHI_CUSTOMER_APP_PATH } from './edition';

export function getNidhiCustomerNavigation(
  dict: ReturnType<typeof getDictionarySync>,
  capabilities: { viewDashboard: boolean },
  scopeQuery: string,
) {
  return capabilities.viewDashboard ? [{
    label: dict.sidebar.sections.main,
    items: [{ href: NIDHI_CUSTOMER_APP_PATH + scopeQuery, label: dict.sidebar.dashboard, icon: 'dashboard' }],
  }] : [];
}
