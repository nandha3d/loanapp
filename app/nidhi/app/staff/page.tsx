import { NIDHI_CUSTOMER_STAFF_PATH } from '@/lib/nidhi/edition';
import { listNidhiStaffAuditLogs, listNidhiStaffWorkspace } from '@/lib/nidhi/staffAdmin';
import CustomerWorkspaceFrame, {
  CustomerDeniedView,
  loadCustomerWorkspaceContext,
  type CustomerPreferences,
} from '../CustomerWorkspaceFrame';
import CustomerStaffClient from './CustomerStaffClient';

export default async function NidhiCustomerStaffPage({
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

  if (!workspace.capabilities.adminStaff || result.staff.role !== 'superadmin') {
    return (
      <CustomerWorkspaceFrame ctx={ctx} title={label.customerNavStaff} activePath={NIDHI_CUSTOMER_STAFF_PATH}>
        <section className="card workspace-denied-card" role="alert">
          <h1>{label.customerNavStaff}</h1>
          <p>{label.customerAdminRequired}</p>
        </section>
      </CustomerWorkspaceFrame>
    );
  }

  const [staffData, auditLogs] = await Promise.all([
    listNidhiStaffWorkspace(result.staff),
    listNidhiStaffAuditLogs(result.staff, 25),
  ]);

  return (
    <CustomerWorkspaceFrame ctx={ctx} title={label.customerNavStaff} activePath={NIDHI_CUSTOMER_STAFF_PATH}>
      <header className="workspace-dashboard-heading">
        <span className="badge badge-pending">{label.customerDemo}</span>
        <h1>{label.customerNavStaff}</h1>
        <p>{label.staffAdminDesc}</p>
      </header>
      <CustomerStaffClient
        copy={label}
        roleLabels={dict.roles}
        language={language}
        currentUserId={result.staff.userId}
        activeBranchId={workspace.activeBranch.id}
        branches={staffData.branches}
        staff={staffData.staff}
        authorityGrants={staffData.authorityGrants}
        pendingRoleAssignments={staffData.pendingRoleAssignments}
        auditLogs={auditLogs}
      />
    </CustomerWorkspaceFrame>
  );
}
