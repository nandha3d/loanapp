import { getNidhiCustomerMembersData } from '@/lib/nidhi/customerMembers';
import { NIDHI_CUSTOMER_MEMBERS_PATH } from '@/lib/nidhi/edition';
import CustomerWorkspaceFrame, {
  CustomerDeniedView,
  loadCustomerWorkspaceContext,
  type CustomerPreferences,
} from '../CustomerWorkspaceFrame';
import CustomerMembersClient from './CustomerMembersClient';

export default async function NidhiCustomerMembersPage({
  searchParams,
}: {
  searchParams: Promise<CustomerPreferences & { q?: string }>;
}) {
  const params = await searchParams;
  const ctx = await loadCustomerWorkspaceContext(params);
  if (ctx.status === 'denied') {
    return <CustomerDeniedView language={ctx.language} dict={ctx.dict} />;
  }

  const { dict, language, workspace, result } = ctx;
  const label = dict.nidhi;
  const data = await getNidhiCustomerMembersData(result.staff, params.q ?? '');

  return (
    <CustomerWorkspaceFrame ctx={ctx} title={label.customerNavMembers} activePath={NIDHI_CUSTOMER_MEMBERS_PATH}>
      <header className="workspace-dashboard-heading">
        <span className="badge badge-pending">{label.customerDemo}</span>
        <h1>{label.customerNavMembers}</h1>
        <p>{workspace.companyName} &middot; {workspace.activeBranch.name}</p>
      </header>
      <CustomerMembersClient
        copy={label}
        language={language}
        activeBranchId={workspace.activeBranch.id}
        businessDate={workspace.businessDate}
        reviewerRole={workspace.financialAuthority.reviewer}
        shareTerms={data.shareTerms}
        candidateCustomers={data.candidateCustomers}
        policyDecisions={data.policyDecisions}
        nominees={data.nominees}
        members={data.members}
      />
    </CustomerWorkspaceFrame>
  );
}
