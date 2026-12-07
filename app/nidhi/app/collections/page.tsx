import { getNidhiCustomerCollectionsData } from '@/lib/nidhi/customerCollectionsTeller';
import { NIDHI_CUSTOMER_COLLECTIONS_PATH } from '@/lib/nidhi/edition';
import CustomerWorkspaceFrame, {
  CustomerDeniedView,
  loadCustomerWorkspaceContext,
  type CustomerPreferences,
} from '../CustomerWorkspaceFrame';
import CustomerCollectionsClient from './CustomerCollectionsClient';

export default async function NidhiCustomerCollectionsPage({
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
  const data = await getNidhiCustomerCollectionsData(result.staff);

  return (
    <CustomerWorkspaceFrame ctx={ctx} title={label.customerNavCollections} activePath={NIDHI_CUSTOMER_COLLECTIONS_PATH}>
      <header className="workspace-dashboard-heading">
        <span className="badge badge-pending">{label.customerDemo}</span>
        <h1>{label.customerNavCollections}</h1>
        <p>{workspace.companyName} &middot; {workspace.activeBranch.name}</p>
      </header>
      <CustomerCollectionsClient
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
