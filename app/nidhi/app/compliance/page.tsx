import { getNidhiCustomerComplianceData, getNidhiCustomerReportDate } from '@/lib/nidhi/customerGovernance';
import { NIDHI_CUSTOMER_COMPLIANCE_PATH, NIDHI_CUSTOMER_GOVERNANCE_API_PATH } from '@/lib/nidhi/edition';
import CustomerWorkspaceFrame, {
  CustomerDeniedView,
  loadCustomerWorkspaceContext,
  type CustomerPreferences,
} from '../CustomerWorkspaceFrame';
import CustomerComplianceClient from './CustomerComplianceClient';

export default async function NidhiCustomerCompliancePage({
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
  const reviewer = workspace.financialAuthority.reviewer;
  const canReadEntityReport = result.staff.role === 'superadmin' && reviewer === 'checker';
  const asOf = getNidhiCustomerReportDate(requested.asOf, workspace.businessDate);
  const data = await getNidhiCustomerComplianceData(
    result.staff,
    asOf ?? workspace.businessDate,
    reviewer,
  );
  const reportParams = new URLSearchParams({ report: 'compliance', asOf: asOf ?? workspace.businessDate, branchId: workspace.activeBranch.id });

  return (
    <CustomerWorkspaceFrame ctx={ctx} title={label.customerNavCompliance} activePath={NIDHI_CUSTOMER_COMPLIANCE_PATH}>
      <header className="workspace-dashboard-heading">
        <span className="badge badge-pending">{label.customerDemo}</span>
        <h1>{label.customerNavCompliance}</h1>
        <p>{workspace.companyName} &middot; {workspace.activeBranch.name}</p>
      </header>
      {canReadEntityReport && (
        <section className="card workspace-panel" aria-label={label.complianceSnapshot}>
          <form method="get" action={NIDHI_CUSTOMER_COMPLIANCE_PATH} className="workspace-form-grid">
            <input type="hidden" name="branch" value={workspace.activeBranch.id} />
            <input type="hidden" name="lang" value={language} />
            <input type="hidden" name="theme" value={ctx.themeKey} />
            <label className="workspace-field">
              <span>{label.forecastAsOf}</span>
              <input type="date" name="asOf" className="form-control" defaultValue={asOf ?? workspace.businessDate} max={workspace.businessDate} required />
            </label>
            <div className="workspace-form-actions">
              <button className="btn btn-primary" type="submit">{label.customerLoadComplianceReport}</button>
              {asOf && data.snapshot && <a className="btn btn-secondary" href={`${NIDHI_CUSTOMER_GOVERNANCE_API_PATH}?${reportParams}`}>{label.customerDownloadComplianceReport}</a>}
            </div>
          </form>
          {!asOf && <p role="alert">{label.customerInvalidReportDate}</p>}
        </section>
      )}
      <CustomerComplianceClient
        copy={label}
        language={language}
        activeBranchId={workspace.activeBranch.id}
        businessDate={workspace.businessDate}
        reviewerRole={reviewer}
        data={asOf || !canReadEntityReport ? data : { ...data, snapshot: null }}
      />
    </CustomerWorkspaceFrame>
  );
}
