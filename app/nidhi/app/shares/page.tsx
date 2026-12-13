import { getNidhiCustomerSharesData } from '@/lib/nidhi/customerMembers';
import { NIDHI_CUSTOMER_SHARES_PATH } from '@/lib/nidhi/edition';
import CustomerWorkspaceFrame, {
  CustomerDeniedView,
  loadCustomerWorkspaceContext,
  type CustomerPreferences,
} from '../CustomerWorkspaceFrame';
import CustomerSharesClient from './CustomerSharesClient';
import '../members/membership.css';

export default async function NidhiCustomerSharesPage({
  searchParams,
}: {
  searchParams: Promise<CustomerPreferences & { member?: string; kind?: string; shares?: string }>;
}) {
  const params = await searchParams;
  const ctx = await loadCustomerWorkspaceContext(params);
  if (ctx.status === 'denied') {
    return <CustomerDeniedView language={ctx.language} dict={ctx.dict} />;
  }

  const { dict, language, workspace, result } = ctx;
  const label = dict.nidhi;
  const data = await getNidhiCustomerSharesData(result.staff);

  const selected = params.member && workspace.financialAuthority.reviewer === 'maker'
    ? data.approvedMembers.find((row) => row.id === params.member)?.id : undefined;
  const parsedShares = params.shares && /^\d+$/.test(params.shares) && Number(params.shares) > 0
    ? Number(params.shares) : undefined;

  return (
    <CustomerWorkspaceFrame ctx={ctx} title={label.customerNavShares} activePath={NIDHI_CUSTOMER_SHARES_PATH}>
      <header className="workspace-dashboard-heading">
        <span className="badge badge-pending">{label.customerDemo}</span>
        <h1>{label.customerNavShares}</h1>
        <p>{workspace.companyName} &middot; {workspace.activeBranch.name}</p>
      </header>
      <CustomerSharesClient
        copy={label}
        language={language}
        activeBranchId={workspace.activeBranch.id}
        businessDate={workspace.businessDate}
        reviewerRole={workspace.financialAuthority.reviewer}
        data={data}
        initialMember={selected}
        initialShares={parsedShares}
      />
    </CustomerWorkspaceFrame>
  );
}
