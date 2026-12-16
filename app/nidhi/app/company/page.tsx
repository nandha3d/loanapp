import { getNidhiCompanyAdminWorkspace } from '@/lib/nidhi/customerAdmin';
import { NIDHI_CUSTOMER_COMPANY_PATH } from '@/lib/nidhi/edition';
import CustomerWorkspaceFrame, {
  CustomerDeniedView,
  loadCustomerWorkspaceContext,
  type CustomerPreferences,
} from '../CustomerWorkspaceFrame';
import CustomerCompanyClient from './CustomerCompanyClient';

export default async function NidhiCustomerCompanyPage({
  searchParams,
}: {
  searchParams: Promise<CustomerPreferences>;
}) {
  const ctx = await loadCustomerWorkspaceContext(await searchParams);
  if (ctx.status === 'denied') {
    return <CustomerDeniedView language={ctx.language} dict={ctx.dict} />;
  }

  const { dict, workspace, result } = ctx;
  const label = dict.nidhi;

  if (!workspace.capabilities.adminCompany || result.staff.role !== 'superadmin') {
    return (
      <CustomerWorkspaceFrame ctx={ctx} title={label.customerNavCompany} activePath={NIDHI_CUSTOMER_COMPANY_PATH}>
        <section className="card workspace-denied-card" role="alert">
          <h1>{label.customerNavCompany}</h1>
          <p>{label.customerAdminRequired}</p>
        </section>
      </CustomerWorkspaceFrame>
    );
  }

  const companyData = await getNidhiCompanyAdminWorkspace(result.staff);

  return (
    <CustomerWorkspaceFrame ctx={ctx} title={label.customerNavCompany} activePath={NIDHI_CUSTOMER_COMPANY_PATH}>
      <header className="workspace-dashboard-heading">
        <h1>{label.customerNavCompany}</h1>
        <p>{label.activationDesc}</p>
      </header>
      <CustomerCompanyClient
        copy={label}
        activeBranchId={workspace.activeBranch.id}
        scopeQuery={ctx.scopeQuery}
        language={ctx.language}
        themeKey={ctx.themeKey}
        profile={companyData.profile}
        branches={companyData.branches}
        readiness={companyData.readiness}
        orgGovernance={companyData.orgGovernance}
        depositReadiness={companyData.depositReadiness}
      />
    </CustomerWorkspaceFrame>
  );
}
