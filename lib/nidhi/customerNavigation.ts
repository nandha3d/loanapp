import type { getDictionarySync } from '@/lib/i18n';
import {
  NIDHI_CUSTOMER_APP_PATH,
  NIDHI_CUSTOMER_COMPANY_PATH,
  NIDHI_CUSTOMER_PROFILE_PATH,
  NIDHI_CUSTOMER_STAFF_PATH,
} from './edition';

export type NidhiCustomerCapabilities = {
  viewDashboard: boolean;
  manageProfile: boolean;
  adminStaff: boolean;
  adminCompany: boolean;
};

export function getNidhiCustomerNavigation(
  dict: ReturnType<typeof getDictionarySync>,
  capabilities: NidhiCustomerCapabilities,
  scopeQuery: string,
) {
  const sections = [];
  if (capabilities.viewDashboard) {
    sections.push({
      label: dict.sidebar.sections.main,
      items: [{ href: NIDHI_CUSTOMER_APP_PATH + scopeQuery, label: dict.sidebar.dashboard, icon: 'dashboard' }],
    });
  }
  const managementItems = [];
  if (capabilities.adminStaff) {
    managementItems.push({ href: NIDHI_CUSTOMER_STAFF_PATH + scopeQuery, label: dict.nidhi.customerNavStaff, icon: 'badge' });
  }
  if (capabilities.adminCompany) {
    managementItems.push({ href: NIDHI_CUSTOMER_COMPANY_PATH + scopeQuery, label: dict.nidhi.customerNavCompany, icon: 'domain' });
  }
  if (managementItems.length > 0) {
    sections.push({
      label: dict.sidebar.sections.management,
      items: managementItems,
    });
  }
  if (capabilities.manageProfile) {
    sections.push({
      label: dict.sidebar.sections.account,
      items: [{ href: NIDHI_CUSTOMER_PROFILE_PATH + scopeQuery, label: dict.nidhi.customerNavProfile, icon: 'manage_accounts' }],
    });
  }
  return sections;
}
