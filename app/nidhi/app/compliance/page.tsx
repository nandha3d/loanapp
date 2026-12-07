import { getNidhiCustomerComplianceData } from '@/lib/nidhi/customerGovernance';
import { NIDHI_CUSTOMER_COMPLIANCE_PATH } from '@/lib/nidhi/edition';
import CustomerWorkspaceFrame, {
  CustomerDeniedView,
  loadCustomerWorkspaceContext,
  type CustomerPreferences,
} from '../CustomerWorkspaceFrame';
import CustomerComplianceClient from './CustomerComplianceClient';

export default async function NidhiCustomerCompliancePage({
  searchParams,
}: {
  searchParams: Promise<CustomerPreferences>;
}) {
  const ctx = await loadCustomerWorkspaceContext(await searchParams);
  if (ctx.status === 'denied') {
    return <CustomerDeniedView language={ctx.language} dict={ctx.dict} />;
  }

  const { dict, language, workspace, result } = ctx;
  const label = dict.nidhi;
  const data = await getNidhiCustomerComplianceData(
    result.staff,
    workspace.businessDate,
    workspace.financialAuthority.reviewer,
  );

  return (
    <CustomerWorkspaceFrame ctx={ctx} title={label.customerNavCompliance} activePath={NIDHI_CUSTOMER_COMPLIANCE_PATH}>
      <header className="workspace-dashboard-heading">
        <span className="badge badge-pending">{label.customerDemo}</span>
        <h1>{label.customerNavCompliance}</h1>
        <p>{workspace.companyName} &middot; {workspace.activeBranch.name}</p>
      </header>
      <CustomerComplianceClient
        copy={label}
        language={language}
        activeBranchId={workspace.activeBranch.id}
        businessDate={workspace.businessDate}
        reviewerRole={workspace.financialAuthority.reviewer}
        data={data}
      />
    </CustomerWorkspaceFrame>
  );
}
