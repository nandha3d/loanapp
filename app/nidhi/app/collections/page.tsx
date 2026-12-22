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
  searchParams: Promise<CustomerPreferences & { tab?: string }>;
}) {
  const params = await searchParams;
  const ctx = await loadCustomerWorkspaceContext(params);
  if (ctx.status === 'denied') {
    return <CustomerDeniedView language={ctx.language} dict={ctx.dict} />;
  }

  const { dict, language, workspace, result } = ctx;
  const label = dict.nidhi;
  const data = await getNidhiCustomerCollectionsData(result.staff);

  return (
    <CustomerWorkspaceFrame ctx={ctx} title={label.customerNavCollections} activePath={NIDHI_CUSTOMER_COLLECTIONS_PATH}>
      <CustomerCollectionsClient
        copy={label}
        language={language}
        activeBranchId={workspace.activeBranch.id}
        activeBranchName={workspace.activeBranch.name}
        businessDate={workspace.businessDate}
        reviewerRole={workspace.financialAuthority.reviewer}
        data={data}
        initialTab={params.tab}
      />
    </CustomerWorkspaceFrame>
  );
}
