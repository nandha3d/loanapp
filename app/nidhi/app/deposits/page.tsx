import { getNidhiCustomerDepositsData } from '@/lib/nidhi/customerDeposits';
import { NIDHI_CUSTOMER_DEPOSITS_PATH } from '@/lib/nidhi/edition';
import CustomerWorkspaceFrame, {
  CustomerDeniedView,
  loadCustomerWorkspaceContext,
  type CustomerPreferences,
} from '../CustomerWorkspaceFrame';
import CustomerDepositsClient from './CustomerDepositsClient';

export default async function NidhiCustomerDepositsPage({
  searchParams,
}: {
  searchParams: Promise<
    CustomerPreferences & {
      member?: string;
      kind?: string;
      tab?: string;
      sub?: string;
      accountId?: string;
      versionId?: string;
      revisionId?: string;
      workflowRequestId?: string;
    }
  >;
}) {
  const params = await searchParams;
  const ctx = await loadCustomerWorkspaceContext(params);
  if (ctx.status === 'denied') {
    return <CustomerDeniedView language={ctx.language} dict={ctx.dict} />;
  }

  const { dict, language, workspace, result } = ctx;
  const label = dict.nidhi;
  const data = await getNidhiCustomerDepositsData(result.staff);

  const selected = params.member && workspace.financialAuthority.reviewer === 'maker'
    ? data.approvedMembers.find((row) => row.id === params.member)?.id : undefined;

  return (
    <CustomerWorkspaceFrame ctx={ctx} title={label.customerNavDeposits} activePath={NIDHI_CUSTOMER_DEPOSITS_PATH}>
      <CustomerDepositsClient
        copy={label}
        language={language}
        activeBranchId={workspace.activeBranch.id}
        activeBranchName={workspace.activeBranch.name}
        companyName={workspace.companyName}
        businessDate={workspace.businessDate}
        reviewerRole={workspace.financialAuthority.reviewer}
        data={data}
        initialMember={selected}
        initialKind={params.kind === 'FD' || params.kind === 'RD' || params.kind === 'SAVINGS' ? params.kind : undefined}
        initialTab={params.tab}
        initialSub={params.sub}
        initialAccountId={params.accountId}
        initialVersionId={params.versionId}
        initialRevisionId={params.revisionId}
        initialWorkflowRequestId={params.workflowRequestId}
      />
    </CustomerWorkspaceFrame>
  );
}
