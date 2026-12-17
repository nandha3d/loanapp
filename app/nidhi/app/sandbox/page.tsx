import { NIDHI_CUSTOMER_SANDBOX_PATH } from '@/lib/nidhi/edition';
import { isProductionFinancialExecutionEnabled } from '@/lib/nidhi/execution/router';
import { getSandboxStudioOverview } from '@/lib/nidhi/execution/scenarioStudio';
import CustomerWorkspaceFrame, {
  CustomerDeniedView,
  loadCustomerWorkspaceContext,
  type CustomerPreferences,
} from '../CustomerWorkspaceFrame';
import ScenarioStudioClient from './ScenarioStudioClient';

export default async function NidhiSandboxStudioPage({
  searchParams,
}: {
  searchParams: Promise<CustomerPreferences>;
}) {
  const requested = await searchParams;
  const ctx = await loadCustomerWorkspaceContext(requested);
  if (ctx.status === 'denied') {
    return <CustomerDeniedView language={ctx.language} dict={ctx.dict} />;
  }

  const { dict, workspace, result } = ctx;
  const label = dict.nidhi;

  if (isProductionFinancialExecutionEnabled()) {
    return (
      <CustomerWorkspaceFrame ctx={ctx} title={label.sbxWorkspaceTitle} activePath={NIDHI_CUSTOMER_SANDBOX_PATH}>
        <section className="card workspace-denied-card" role="alert">
          <h1>{label.sbxWorkspaceTitle}</h1>
          <p>{label.sbxBlockedInProdMsg}</p>
        </section>
      </CustomerWorkspaceFrame>
    );
  }

  if (!workspace.capabilities.adminCompany && !workspace.capabilities.viewGovernance) {
    return (
      <CustomerWorkspaceFrame ctx={ctx} title={label.sbxWorkspaceTitle} activePath={NIDHI_CUSTOMER_SANDBOX_PATH}>
        <section className="card workspace-denied-card" role="alert">
          <h1>{label.sbxWorkspaceTitle}</h1>
          <p>{label.customerAdminRequired}</p>
        </section>
      </CustomerWorkspaceFrame>
    );
  }

  const initialOverview = await getSandboxStudioOverview(result.staff, workspace.activeBranch.id);

  return (
    <CustomerWorkspaceFrame
      ctx={ctx}
      title={label.sbxWorkspaceTitle}
      activePath={NIDHI_CUSTOMER_SANDBOX_PATH}
    >
      <ScenarioStudioClient
        copy={label}
        activeBranchId={workspace.activeBranch.id}
        initialData={initialOverview}
      />
    </CustomerWorkspaceFrame>
  );
}
