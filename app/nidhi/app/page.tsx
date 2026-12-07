import { getNidhiCustomerDashboard } from '@/lib/nidhi/customerDashboard';
import { NIDHI_CUSTOMER_APP_PATH } from '@/lib/nidhi/edition';
import CustomerWorkspaceFrame, {
  CustomerDeniedView,
  loadCustomerWorkspaceContext,
  type CustomerPreferences,
} from './CustomerWorkspaceFrame';

export default async function NidhiCustomerDashboard({
  searchParams,
}: {
  searchParams: Promise<CustomerPreferences>;
}) {
  const ctx = await loadCustomerWorkspaceContext(await searchParams);
  if (ctx.status === 'denied') {
    return <CustomerDeniedView language={ctx.language} dict={ctx.dict} />;
  }

  const dashboard = await getNidhiCustomerDashboard(ctx.result);
  const { dict, language, workspace, session, formattedDate } = ctx;
  const label = dict.nidhi;
  const numbers = new Intl.NumberFormat(language);
  const reviewer = workspace.financialAuthority.reviewer;
  const authority = [
    reviewer === 'maker' ? label.customerMaker : reviewer === 'checker' ? label.customerChecker : null,
    workspace.financialAuthority.teller ? label.tellerWorkbench : null,
  ].filter(Boolean).join(' \u00b7 ');
  const role = dict.roles[workspace.role as keyof typeof dict.roles];

  return (
    <CustomerWorkspaceFrame ctx={ctx} title={dict.sidebar.dashboard} activePath={NIDHI_CUSTOMER_APP_PATH}>
      <header className="workspace-dashboard-heading">
        <span className="badge badge-pending">{label.customerDemo}</span>
        <h1>{dict.sidebar.dashboard}</h1>
        <p>
          {workspace.companyName} &middot; {workspace.activeBranch.name} &middot;{' '}
          <time dateTime={workspace.businessDate}>{formattedDate}</time>
        </p>
        <p>{session.user.name} &middot; {role}{authority && ' \u00b7 ' + authority}</p>
      </header>

      {dashboard ? (
        <>
          <section className="workspace-metrics" aria-label={dict.sidebar.dashboard}>
            {([
              ['groups', label.customerActiveMembers, dashboard.members],
              ['savings', label.customerActiveFixed, dashboard.fixedDeposits],
              ['calendar_month', label.customerActiveRecurring, dashboard.recurringDeposits],
              ['verified', label.pendingApprovalsCount, dashboard.queues.pendingApprovals],
            ] as const).map(([icon, name, value]) => (
              <article className="card workspace-metric" key={icon}>
                <span className="material-icons-outlined" aria-hidden="true">{icon}</span>
                <div><h2 className="stat-label">{name}</h2><p className="stat-value">{numbers.format(value)}</p></div>
              </article>
            ))}
          </section>
          <section className="card workspace-exceptions">
            <div className="card-header"><h2>{label.opsQueueSummary}</h2></div>
            <dl>
              {([
                [label.heldLedgerDaysCount, dashboard.queues.heldLedgerDays],
                [label.reviewSettlementsCount, dashboard.queues.reviewSettlements],
                [label.unknownPayoutAttemptsCount, dashboard.queues.unknownPayoutAttempts],
                [label.tellerExceptionsCount, dashboard.queues.tellerExceptions],
              ] as const).map(([name, value]) => (
                <div key={name}><dt>{name}</dt><dd>{numbers.format(value)}</dd></div>
              ))}
            </dl>
          </section>
        </>
      ) : <p className="card">{label.customerSummaryUnavailable}</p>}
    </CustomerWorkspaceFrame>
  );
}
