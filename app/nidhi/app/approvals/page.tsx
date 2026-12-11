import { getNidhiCustomerApprovalsData } from '@/lib/nidhi/customerGovernance';
import { NIDHI_CUSTOMER_APPROVALS_PATH } from '@/lib/nidhi/edition';
import { getUnifiedApprovalsInbox } from '@/lib/nidhi/workflowOrchestrator';
import CustomerWorkspaceFrame, {
  CustomerDeniedView,
  loadCustomerWorkspaceContext,
  type CustomerPreferences,
} from '../CustomerWorkspaceFrame';
import CustomerApprovalsClient from './CustomerApprovalsClient';

export default async function NidhiCustomerApprovalsPage({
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
  const [data, unifiedInbox] = await Promise.all([
    getNidhiCustomerApprovalsData(result.staff, workspace.financialAuthority.reviewer),
    getUnifiedApprovalsInbox(result.staff),
  ]);

  return (
    <CustomerWorkspaceFrame ctx={ctx} title={label.customerNavApprovals} activePath={NIDHI_CUSTOMER_APPROVALS_PATH}>
      <header className="workspace-dashboard-heading">
        <span className="badge badge-pending">{label.customerDemo}</span>
        <h1>{label.customerNavApprovals}</h1>
        <p>{workspace.companyName} &middot; {workspace.activeBranch.name}</p>
      </header>
      <CustomerApprovalsClient
        copy={label}
        language={language}
        activeBranchId={workspace.activeBranch.id}
        reviewerRole={workspace.financialAuthority.reviewer}
        data={data}
        unifiedInbox={unifiedInbox}
      />
    </CustomerWorkspaceFrame>
  );
}
