import { getNidhiCustomerTellerData } from '@/lib/nidhi/customerCollectionsTeller';
import { NIDHI_CUSTOMER_TELLER_PATH } from '@/lib/nidhi/edition';
import CustomerWorkspaceFrame, {
  CustomerDeniedView,
  loadCustomerWorkspaceContext,
  type CustomerPreferences,
} from '../CustomerWorkspaceFrame';
import CustomerTellerClient from './CustomerTellerClient';

export default async function NidhiCustomerTellerPage({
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
  const data = await getNidhiCustomerTellerData(result.staff, workspace.businessDate);

  return (
    <CustomerWorkspaceFrame ctx={ctx} title={label.customerNavTeller} activePath={NIDHI_CUSTOMER_TELLER_PATH}>
      <header className="workspace-dashboard-heading">
        <span className="badge badge-pending">{label.customerDemo}</span>
        <h1>{label.customerNavTeller}</h1>
        <p>{workspace.companyName} &middot; {workspace.activeBranch.name}</p>
      </header>
      <CustomerTellerClient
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
