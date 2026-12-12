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
  searchParams: Promise<CustomerPreferences & { tab?: string; q?: string; page?: string }>;
}) {
  const params = await searchParams;
  const ctx = await loadCustomerWorkspaceContext(params);
  const search = typeof params.q === 'string' ? params.q : '';
  const tab = typeof params.tab === 'string' ? params.tab : 'ALL';
  if (ctx.status === 'denied') {
    return <CustomerDeniedView language={ctx.language} dict={ctx.dict} />;
  }

  const { dict, language, workspace, result } = ctx;
  const label = dict.nidhi;
  const reviewer = workspace.financialAuthority.reviewer;
  const unifiedInbox = await getUnifiedApprovalsInbox(result.staff, {
    reviewer, labels: label, search, tab, page: Number(params.page),
  });
  const legacyIds = unifiedInbox.items.filter((item) => item.source === 'APPROVAL_REQUEST').map((item) => item.id);
  const data = await getNidhiCustomerApprovalsData(result.staff, reviewer, legacyIds);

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
        tab={tab}
        search={search}
      />
    </CustomerWorkspaceFrame>
  );
}
