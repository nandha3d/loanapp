import { getNidhiCustomerComplianceData, getNidhiCustomerReportDate } from '@/lib/nidhi/customerGovernance';
import { NIDHI_CUSTOMER_COMPLIANCE_PATH, NIDHI_CUSTOMER_GOVERNANCE_API_PATH } from '@/lib/nidhi/edition';
import CustomerWorkspaceFrame, {
  CustomerDeniedView,
  loadCustomerWorkspaceContext,
  type CustomerPreferences,
} from '../CustomerWorkspaceFrame';
import CustomerComplianceClient from './CustomerComplianceClient';

export default async function NidhiCustomerCompliancePage({
  searchParams,
}: {
  searchParams: Promise<CustomerPreferences & { asOf?: string | string[] }>;
}) {
  const requested = await searchParams;
  const ctx = await loadCustomerWorkspaceContext(requested);
  if (ctx.status === 'denied') {
    return <CustomerDeniedView language={ctx.language} dict={ctx.dict} />;
  }

  const { dict, language, workspace, result } = ctx;
  const label = dict.nidhi;
  const reviewer = workspace.financialAuthority.reviewer;
  const canReadEntityReport = result.staff.role === 'superadmin' && reviewer === 'checker';
  const asOf = getNidhiCustomerReportDate(requested.asOf, workspace.businessDate);
  const data = await getNidhiCustomerComplianceData(
    result.staff,
    asOf ?? workspace.businessDate,
    reviewer,
  );
  const reportParams = new URLSearchParams({ report: 'compliance', asOf: asOf ?? workspace.businessDate, branchId: workspace.activeBranch.id });

  return (
    <CustomerWorkspaceFrame ctx={ctx} title={label.customerNavCompliance} activePath={NIDHI_CUSTOMER_COMPLIANCE_PATH}>
      <CustomerComplianceClient
        copy={label}
        language={language}
        themeKey={ctx.themeKey}
        companyName={workspace.companyName}
        activeBranchName={workspace.activeBranch.name}
        activeBranchId={workspace.activeBranch.id}
        businessDate={workspace.businessDate}
        reviewerRole={reviewer}
        canReadEntityReport={canReadEntityReport}
        asOf={asOf}
        reportUrl={asOf && data.snapshot ? `${NIDHI_CUSTOMER_GOVERNANCE_API_PATH}?${reportParams}` : null}
        data={asOf || !canReadEntityReport ? data : { ...data, snapshot: null }}
      />
    </CustomerWorkspaceFrame>
  );
}
