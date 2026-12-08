import Link from 'next/link';
import {
  InlineNotice,
  MetricStrip,
  PageHeader,
  StatusBadge,
  type MetricItem,
} from '@/components/nidhi/ui';
import { getNidhiCustomerDashboard } from '@/lib/nidhi/customerDashboard';
import {
  NIDHI_CUSTOMER_ACCOUNTING_PATH,
  NIDHI_CUSTOMER_APP_PATH,
  NIDHI_CUSTOMER_APPROVALS_PATH,
  NIDHI_CUSTOMER_COLLECTIONS_PATH,
  NIDHI_CUSTOMER_COMPLIANCE_PATH,
  NIDHI_CUSTOMER_DEPOSITS_PATH,
  NIDHI_CUSTOMER_LENDING_PATH,
  NIDHI_CUSTOMER_MEMBERS_PATH,
  NIDHI_CUSTOMER_PROFILE_PATH,
  NIDHI_CUSTOMER_TELLER_PATH,
} from '@/lib/nidhi/edition';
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
  const { dict, language, workspace, session, formattedDate, scopeQuery } = ctx;
  const label = dict.nidhi;
  const numbers = new Intl.NumberFormat(language);
  const inr = new Intl.NumberFormat(language, {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  });
  const dateFmt = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' });
  const reviewer = workspace.financialAuthority.reviewer;
  const authority = [
    reviewer === 'maker' ? label.customerMaker : reviewer === 'checker' ? label.customerChecker : null,
    workspace.financialAuthority.teller ? label.tellerWorkbench : null,
  ].filter(Boolean).join(' \u00b7 ');
  const role = dict.roles[workspace.role as keyof typeof dict.roles];

  const primaryAction = reviewer === 'checker' && workspace.capabilities.viewGovernance
    ? { href: NIDHI_CUSTOMER_APPROVALS_PATH + scopeQuery, label: label.customerNavApprovals, icon: 'fact_check' }
    : workspace.financialAuthority.teller && workspace.capabilities.viewTeller
      ? { href: NIDHI_CUSTOMER_TELLER_PATH + scopeQuery, label: label.customerNavTeller, icon: 'point_of_sale' }
      : reviewer === 'maker' && workspace.capabilities.viewCollections
        ? { href: NIDHI_CUSTOMER_COLLECTIONS_PATH + scopeQuery, label: label.customerNavCollections, icon: 'receipt_long' }
        : { href: NIDHI_CUSTOMER_PROFILE_PATH + scopeQuery, label: label.customerNavProfile, icon: 'manage_accounts' };

  const primaryMetrics: MetricItem[] = dashboard ? [
    {
      id: 'deposit-liability',
      label: label.customerDepositBalanceLabel,
      value: inr.format(Number(dashboard.depositLiability)),
      icon: 'savings',
      asOf: `${label.uiAsOfLabel} ${formattedDate}`,
      href: workspace.capabilities.viewDeposits ? NIDHI_CUSTOMER_DEPOSITS_PATH + scopeQuery : undefined,
    },
    {
      id: 'loan-outstanding',
      label: label.customerLoanPrincipalLabel,
      value: inr.format(Number(dashboard.loanOutstanding)),
      icon: 'account_balance_wallet',
      asOf: `${label.uiAsOfLabel} ${formattedDate}`,
      href: workspace.capabilities.viewLending ? NIDHI_CUSTOMER_LENDING_PATH + scopeQuery : undefined,
    },
    {
      id: 'available-cash',
      label: label.customerCashBalanceLabel,
      value: dashboard.tellerSession ? inr.format(Number(dashboard.tellerSession.availableCash)) : label.uiUnavailableLabel,
      unavailable: !dashboard.tellerSession,
      helper: dashboard.tellerSession ? dashboard.tellerSession.status : label.customerNoActiveSession,
      icon: 'point_of_sale',
      href: workspace.capabilities.viewTeller ? NIDHI_CUSTOMER_TELLER_PATH + scopeQuery : undefined,
    },
    {
      id: 'pending-approvals',
      label: label.pendingApprovalsCount,
      value: numbers.format(dashboard.queues.pendingApprovals),
      icon: 'verified',
      asOf: `${label.uiAsOfLabel} ${formattedDate}`,
      href: workspace.capabilities.viewGovernance ? NIDHI_CUSTOMER_APPROVALS_PATH + scopeQuery : undefined,
    },
  ] : [];

  const secondaryMetrics: MetricItem[] = dashboard ? [
    {
      id: 'active-members',
      label: label.customerActiveMembers,
      value: numbers.format(dashboard.members),
      icon: 'groups',
      href: workspace.capabilities.viewMembers ? NIDHI_CUSTOMER_MEMBERS_PATH + scopeQuery : undefined,
    },
    {
      id: 'active-fd',
      label: label.customerActiveFixed,
      value: numbers.format(dashboard.fixedDeposits),
      icon: 'account_balance',
      href: workspace.capabilities.viewDeposits ? NIDHI_CUSTOMER_DEPOSITS_PATH + scopeQuery : undefined,
    },
    {
      id: 'active-rd',
      label: label.customerActiveRecurring,
      value: numbers.format(dashboard.recurringDeposits),
      icon: 'calendar_month',
      href: workspace.capabilities.viewDeposits ? NIDHI_CUSTOMER_DEPOSITS_PATH + scopeQuery : undefined,
    },
    {
      id: 'maturing-soon',
      label: label.customerMaturityPayoutDate,
      value: numbers.format(dashboard.maturingSoonCount),
      helper: `${label.customerOverdueLoansLabel ?? 'Overdue'}: ${numbers.format(dashboard.overdueLoansCount)}`,
      icon: 'event_upcoming',
      href: workspace.capabilities.viewDeposits ? NIDHI_CUSTOMER_DEPOSITS_PATH + scopeQuery : undefined,
    },
  ] : [];

  return (
    <CustomerWorkspaceFrame ctx={ctx} title={dict.sidebar.dashboard} activePath={NIDHI_CUSTOMER_APP_PATH}>
      <PageHeader
        title={dict.sidebar.dashboard}
        subtitle={`${workspace.companyName} \u00b7 ${workspace.activeBranch.name} \u00b7 ${formattedDate}`}
        scope={<>
          <span>{session.user.name}</span>
          <span>&middot;</span>
          <StatusBadge status="ACTIVE" label={role} />
          {authority && <StatusBadge status="REVIEW_ONLY" label={authority} />}
        </>}
        actions={
          <Link href={primaryAction.href} className="btn btn-primary">
            <span className="material-icons-outlined" aria-hidden="true" style={{ fontSize: 18 }}>{primaryAction.icon}</span>
            <span>{primaryAction.label}</span>
          </Link>
        }
      />

      {dashboard ? (
        <div className="workspace-stack">
          <MetricStrip items={primaryMetrics} ariaLabel={dict.sidebar.dashboard} />
          <MetricStrip items={secondaryMetrics} ariaLabel={label.uiOverview} />

          <div className="workspace-grid-2">
            <section className="card workspace-panel" aria-labelledby="dashboard-queues-title">
              <div className="card-header">
                <h2 id="dashboard-queues-title">{label.opsQueueSummary}</h2>
                {workspace.capabilities.viewGovernance && (
                  <Link href={NIDHI_CUSTOMER_APPROVALS_PATH + scopeQuery} className="btn btn-secondary btn-sm">
                    {label.customerNavApprovals}
                  </Link>
                )}
              </div>
              <dl className="workspace-kv-list">
                <div>
                  <dt>{label.pendingApprovalsCount}</dt>
                  <dd>{numbers.format(dashboard.queues.pendingApprovals)}</dd>
                </div>
                <div>
                  <dt>{label.heldLedgerDaysCount}</dt>
                  <dd>{numbers.format(dashboard.queues.heldLedgerDays)}</dd>
                </div>
                <div>
                  <dt>{label.reviewSettlementsCount}</dt>
                  <dd>{numbers.format(dashboard.queues.reviewSettlements)}</dd>
                </div>
                <div>
                  <dt>{label.unknownPayoutAttemptsCount}</dt>
                  <dd>{numbers.format(dashboard.queues.unknownPayoutAttempts)}</dd>
                </div>
                <div>
                  <dt>{label.tellerExceptionsCount}</dt>
                  <dd>{numbers.format(dashboard.queues.tellerExceptions)}</dd>
                </div>
              </dl>
              <div className="workspace-row-actions">
                {workspace.capabilities.viewFinance && (
                  <Link href={NIDHI_CUSTOMER_ACCOUNTING_PATH + scopeQuery} className="btn btn-secondary btn-sm">
                    {label.customerNavAccounting}
                  </Link>
                )}
                {workspace.capabilities.viewGovernance && (
                  <Link href={NIDHI_CUSTOMER_COMPLIANCE_PATH + scopeQuery} className="btn btn-secondary btn-sm">
                    {label.customerNavCompliance}
                  </Link>
                )}
              </div>
            </section>

            <section className="card workspace-panel" aria-labelledby="dashboard-activity-title">
              <div className="card-header">
                <h2 id="dashboard-activity-title">{label.customerAuditLogTitle}</h2>
              </div>
              {dashboard.recentAudit.length === 0 ? (
                <p className="workspace-muted">{label.uiNoRecords}</p>
              ) : (
                <dl className="workspace-kv-list">
                  {dashboard.recentAudit.map((item) => (
                    <div key={item.id}>
                      <dt>{item.action} &middot; {item.entityType}</dt>
                      <dd>{dateFmt.format(new Date(item.createdAt))}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </section>
          </div>
        </div>
      ) : (
        <InlineNotice
          tone="info"
          message={label.customerSummaryUnavailable}
          action={
            <Link href={NIDHI_CUSTOMER_PROFILE_PATH + scopeQuery} className="btn btn-secondary btn-sm">
              {label.customerNavProfile}
            </Link>
          }
        />
      )}
    </CustomerWorkspaceFrame>
  );
}
