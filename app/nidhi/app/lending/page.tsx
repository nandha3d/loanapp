import { getNidhiCustomerLendingData } from '@/lib/nidhi/customerLending';
import { NIDHI_CUSTOMER_LENDING_PATH } from '@/lib/nidhi/edition';
import CustomerWorkspaceFrame, {
  CustomerDeniedView,
  loadCustomerWorkspaceContext,
  type CustomerPreferences,
} from '../CustomerWorkspaceFrame';
import CustomerLendingClient from './CustomerLendingClient';

export default async function NidhiCustomerLendingPage({
  searchParams,
}: {
  searchParams: Promise<CustomerPreferences & { member?: string; kind?: string }>;
}) {
  const params = await searchParams;
  const ctx = await loadCustomerWorkspaceContext(params);
  if (ctx.status === 'denied') {
    return <CustomerDeniedView language={ctx.language} dict={ctx.dict} />;
  }

  const { dict, language, workspace, result } = ctx;
  const label = dict.nidhi;
  const data = await getNidhiCustomerLendingData(result.staff);

  const selected = params.member && workspace.financialAuthority.reviewer === 'maker'
    ? data.approvedMembers.find((row) => row.id === params.member)?.customerId : undefined;

  return (
    <CustomerWorkspaceFrame ctx={ctx} title={label.customerNavLending} activePath={NIDHI_CUSTOMER_LENDING_PATH}>
      <header className="workspace-dashboard-heading">
        <span className="badge badge-pending">{label.customerDemo}</span>
        <h1>{label.customerNavLending}</h1>
        <p>{workspace.companyName} &middot; {workspace.activeBranch.name}</p>
      </header>
      <CustomerLendingClient
        copy={label}
        language={language}
        activeBranchId={workspace.activeBranch.id}
        businessDate={workspace.businessDate}
        reviewerRole={workspace.financialAuthority.reviewer}
        data={data}
        initialMember={selected}
      />
    </CustomerWorkspaceFrame>
  );
}
