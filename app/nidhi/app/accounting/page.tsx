import { getNidhiCustomerFinanceData } from '@/lib/nidhi/customerFinance';
import { NIDHI_CUSTOMER_ACCOUNTING_PATH } from '@/lib/nidhi/edition';
import CustomerWorkspaceFrame, {
  CustomerDeniedView,
  loadCustomerWorkspaceContext,
  type CustomerPreferences,
} from '../CustomerWorkspaceFrame';
import CustomerAccountingClient from './CustomerAccountingClient';

export default async function NidhiCustomerAccountingPage({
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
  const data = await getNidhiCustomerFinanceData(result.staff);

  return (
    <CustomerWorkspaceFrame ctx={ctx} title={label.customerNavAccounting} activePath={NIDHI_CUSTOMER_ACCOUNTING_PATH}>
      <header className="workspace-dashboard-heading">
        <span className="badge badge-pending">{label.customerDemo}</span>
        <h1>{label.customerNavAccounting}</h1>
        <p>{workspace.companyName} &middot; {workspace.activeBranch.name}</p>
      </header>
      <CustomerAccountingClient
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
