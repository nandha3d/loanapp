import { getNidhiCustomerFinanceData } from '@/lib/nidhi/customerFinance';
import { getNidhiCustomerReportDate } from '@/lib/nidhi/customerGovernance';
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
  searchParams: Promise<CustomerPreferences & { asOf?: string | string[] }>;
}) {
  const requested = await searchParams;
  const ctx = await loadCustomerWorkspaceContext(requested);
  if (ctx.status === 'denied') {
    return <CustomerDeniedView language={ctx.language} dict={ctx.dict} />;
  }

  const { dict, language, workspace, result } = ctx;
  const label = dict.nidhi;
  const asOf = getNidhiCustomerReportDate(requested.asOf, workspace.businessDate) ?? workspace.businessDate;
  const data = await getNidhiCustomerFinanceData(result.staff, asOf);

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
        themeKey={ctx.themeKey}
        reviewerRole={workspace.financialAuthority.reviewer}
        data={data}
      />
    </CustomerWorkspaceFrame>
  );
}
