import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { issueMobileToken } from '@/lib/api/v1-auth';
import type { Envelope } from '@/lib/api/v1-envelope';
import { formatBusinessDate } from '@/lib/businessTime';
import { getDictionary } from '@/lib/i18n';
import type { NidhiMaturityRow } from '@/lib/nidhi/deposits/maturities';
import { sandboxPolicyReviewerRole } from '@/lib/nidhi/policyStore';
import {
  getNidhiEdition, isNidhiStaffScope, NIDHI_DIVIDEND_PATH, NIDHI_LOGIN_PATH, NIDHI_OPERATIONS_PATH, NIDHI_POLICY_PATH,
  NIDHI_PRODUCT_NAME, NIDHI_WORKSPACE_PATH,
} from '@/lib/nidhi/edition';
import SignOutButton from './SignOutButton';
import SandboxOperationsWork from './operations/SandboxOperationsWork';

type Customer = { id: string; customerCode: string; name: string; phone: string };
type Loan = { id: string; loanCode: string; customer: { name: string }; principalDisplay: string };
type Member = { id: string; customerCode: string; memberNumber: string; name: string; membershipStatus: string; kycStatus: string; shareCount: number };
type Deposit = { id: string; accountNumber: string; memberNumber: string; name: string; kind: 'FD' | 'RD'; status: string; maturityDate: string; postedPrincipal: string };
type AccrualCorrectionRow = {
  id: string; accountNumber: string; memberNumber: string; impactedFrom: string; impactedThrough: string;
  priorAccruedTotal: string; recomputedAccruedTotal: string; netDelta: string; reason: string;
  checkerId: string; status: string;
  revisions: { through: string; revision: number; effectiveAmount: string; deltaAmount: string }[];
};
type SettlementRow = {
  id: string; accountNumber: string; memberNumber: string; settlementType: string; status: string;
  requestedDate: string; fundedPrincipal: string; grossEarnedInterest: string; netPayable: string;
  reviewReason: string | null; renewedAccountNumber: string | null;
};
type PayoutBatchRow = {
  id: string; batchKey: string; payoutType: string; businessDate: string; status: string;
  itemCount: number; totalGross: string; totalTax: string; totalNet: string;
};
type BankingRow = {
  id: string; kind: 'BANK_EXPORT' | 'TALLY_MANIFEST'; reference: string; format: string;
  count: number; amount: string; fileHash: string; date: string;
};
type ShareLifecycleRow = {
  id: string; kind: 'CERTIFICATE' | 'TRANSFER' | 'DIVIDEND'; reference: string;
  detail: string; amount: string; status: string; date: string;
};
type ScheduleRow = { sequence: number; dueDate: string; amount: string; remaining: string };
type Branches = { activeBranchId: string; branches: { id: string; name: string }[] };
type Search = {
  view?: string; branch?: string; q?: string; cursor?: string; account?: string; schedulePage?: string;
  asOf?: string; through?: string; kind?: string;
};

export default async function NidhiWorkspace({ searchParams }: { searchParams: Promise<Search> }) {
  const edition = getNidhiEdition();
  if (!edition) notFound();
  const { origin } = edition;
  const session = await auth();
  const user = session?.user;
  if (!user?.id || !isNidhiStaffScope(edition, user)) redirect(NIDHI_LOGIN_PATH);

  const { view, branch, q, cursor, account, schedulePage, asOf, through, kind } = await searchParams;
  const query = typeof q === 'string' ? q.trim() : '';
  const loans = view === 'loans';
  const reviewer = sandboxPolicyReviewerRole(user.id);
  const mayReadMembers = Boolean(reviewer) && user.role !== 'agent';
  if ((view === 'members' || view === 'deposits' || view === 'maturities' || view === 'accrual-corrections' || view === 'settlements' || view === 'payouts' || view === 'banking' || view === 'share-lifecycle') && !mayReadMembers) notFound();
  const members = view === 'members';
  const deposits = view === 'deposits';
  const maturities = view === 'maturities';
  const accrualCorrections = view === 'accrual-corrections';
  const settlements = view === 'settlements';
  const payouts = view === 'payouts';
  const banking = view === 'banking';
  const shareLifecycle = view === 'share-lifecycle';
  const resource = loans ? 'loans' : members ? 'members' : deposits ? 'deposits' : maturities ? 'maturities' : accrualCorrections ? 'accrual-corrections' : settlements ? 'settlements' : payouts ? 'payouts' : banking ? 'banking' : shareLifecycle ? 'share-lifecycle' : 'customers';
  const today = formatBusinessDate(new Date());
  const forecastFilters = {
    asOf: typeof asOf === 'string' && asOf ? asOf : today,
    through: typeof through === 'string' ? through : '',
    kind: typeof kind === 'string' ? kind : '',
  };
  const dict = await getDictionary(edition.tenantId);
  const token = await issueMobileToken({
    userId: user.id, tenantId: user.tenantId, appType: user.appType, role: user.role, branchId: user.branchId,
  });

  // The origin comes from the edition profile. Never forward the bearer token to a redirect.
  async function read<T>(path: string, branchId?: string) {
    const response = await fetch(new URL(path, origin), {
      headers: { authorization: `Bearer ${token}`, ...(branchId ? { 'x-branch-id': branchId } : {}) },
      redirect: 'error',
      cache: 'no-store',
    }).catch(() => null);
    return response?.ok ? await response.json() as Envelope<T> : null;
  }
  const branches = (await read<Branches>('/api/v1/auth/me/branches'))?.data;
  if (branch && !branches?.branches.some((candidate) => candidate.id === branch)) notFound();
  const activeBranch = branch ?? branches?.activeBranchId;
  const filters = new URLSearchParams();
  if (query) filters.set('q', query);
  if (typeof cursor === 'string') filters.set('cursor', cursor);
  if (maturities) for (const [key, value] of Object.entries(forecastFilters)) if (value) filters.set(key, value);
  const url = `/api/v1/${members || deposits || maturities || accrualCorrections || settlements || payouts || banking || shareLifecycle ? 'nidhi/' : ''}${resource}?${filters.toString()}`;
  const results = branches ? await read<(Customer | Loan | Member | Deposit | NidhiMaturityRow | AccrualCorrectionRow | SettlementRow | PayoutBatchRow | BankingRow | ShareLifecycleRow)[]>(url, activeBranch) : null;
  const list = results?.data ?? [];
  const nextCursor = results?.pagination?.nextCursor;
  const scheduleId = deposits && typeof account === 'string' && /^[a-z0-9]{1,32}$/.test(account) ? account : null;
  const schedule = scheduleId && branches ? await read<ScheduleRow[]>(
    `/api/v1/nidhi/deposits/${scheduleId}/schedule?page=${encodeURIComponent(schedulePage ?? '1')}`, activeBranch,
  ) : null;
  const href = (target: string, targetBranch: string | undefined, targetCursor?: string) => {
    const queryString = new URLSearchParams({ view: target });
    if (targetBranch && branches?.branches.length) queryString.set('branch', targetBranch);
    if (query) queryString.set('q', query);
    if (targetCursor) queryString.set('cursor', targetCursor);
    if (target === 'maturities') for (const [key, value] of Object.entries(forecastFilters)) if (value) queryString.set(key, value);
    return `${NIDHI_WORKSPACE_PATH}?${queryString}`;
  };
  const heading = loans ? dict.loansList.title : members ? dict.nidhi.members : deposits ? dict.nidhi.deposits
    : maturities ? dict.nidhi.maturityForecast : accrualCorrections ? dict.nidhi.accrualCorrections : settlements ? dict.nidhi.settlements : payouts ? dict.nidhi.payouts : banking ? dict.nidhi.bankingAndTally : shareLifecycle ? dict.nidhi.shareLifecycle : dict.customersList.title;
  const depositColumns = [dict.nidhi.deposits, dict.nidhi.memberNumber, dict.customersList.name,
    dict.loansList.principal, dict.nidhi.maturityDate, dict.customerProfile.status];
  const correctionColumns = [dict.nidhi.deposits, dict.nidhi.affectedIntervals, dict.nidhi.priorAccrued,
    dict.nidhi.recomputedAccrued, dict.nidhi.netDelta, dict.nidhi.correctionReason, dict.customerProfile.status];
  const settlementColumns = [dict.nidhi.deposits, dict.nidhi.settlementType, dict.loanDetail.date,
    dict.loansList.principal, dict.nidhi.grossInterest, dict.nidhi.netPayable, dict.customerProfile.status];
  const payoutColumns = [dict.nidhi.payoutBatchKey, dict.loanDetail.date, dict.nidhi.itemCount,
    dict.nidhi.grossInterest, dict.nidhi.withholdingTax, dict.nidhi.netPayable, dict.customerProfile.status];
  const bankingColumns = [dict.nidhi.bankingAndTally, dict.loanDetail.date, dict.nidhi.itemCount, dict.loansList.principal, dict.nidhi.fileChecksum];
  const shareLifecycleColumns = [dict.nidhi.shareLifecycle, dict.loanDetail.date, dict.nidhi.shares, dict.loansList.principal, dict.customerProfile.status];
  const scheduleColumns = [dict.loanDetail.date, dict.loanDetail.due, dict.loanDetail.outstanding];
  const maturityColumns = [dict.nidhi.deposits, dict.nidhi.memberNumber, dict.nidhi.maturityDate, dict.nidhi.scheduledPayoutDate,
    dict.nidhi.postedPrincipal, dict.nidhi.recognizedGrossAccrual, dict.nidhi.maturityGrossInterest];
  const columns = loans
    ? [dict.loansList.loanId, dict.loansList.customer, dict.loansList.principal]
    : members ? [dict.nidhi.memberNumber, dict.customersList.customerId, dict.customersList.name,
      dict.nidhi.membership, dict.customerProfile.kycStatus, dict.nidhi.shares]
      : deposits ? depositColumns : maturities ? maturityColumns : accrualCorrections ? correctionColumns : settlements ? settlementColumns : payouts ? payoutColumns : banking ? bankingColumns : shareLifecycle ? shareLifecycleColumns : [dict.customersList.customerId, dict.customersList.name, dict.customersList.phone];

  return (
    <main className="nidhi-workspace app-layout--microlending">
      <header className="nidhi-hero">
        <div>
          <h1>{NIDHI_PRODUCT_NAME}</h1>
          <p>{dict.nidhi.readOnlySandbox}</p>
        </div>
        <SignOutButton label={dict.nidhi.signOut} error={dict.nidhi.readError} />
      </header>
      <nav className="nidhi-nav" aria-label={dict.nidhi.workspace}>
        <Link className="btn btn-secondary" href={href('customers', activeBranch)} aria-current={resource === 'customers' ? 'page' : undefined}>
          {dict.customersList.title}
        </Link>
        {mayReadMembers && <Link className="btn btn-secondary" href={href('members', activeBranch)} aria-current={members ? 'page' : undefined}>
          {dict.nidhi.members}
        </Link>}
        {mayReadMembers && <Link className="btn btn-secondary" href={href('deposits', activeBranch)} aria-current={deposits ? 'page' : undefined}>
          {dict.nidhi.deposits}
        </Link>}
        {mayReadMembers && <Link className="btn btn-secondary" href={href('maturities', activeBranch)} aria-current={maturities ? 'page' : undefined}>
          {dict.nidhi.maturityForecast}
        </Link>}
        {mayReadMembers && <Link className="btn btn-secondary" href={href('accrual-corrections', activeBranch)} aria-current={accrualCorrections ? 'page' : undefined}>
          {dict.nidhi.accrualCorrections}
        </Link>}
        {mayReadMembers && <Link className="btn btn-secondary" href={href('settlements', activeBranch)} aria-current={settlements ? 'page' : undefined}>
          {dict.nidhi.settlements}
        </Link>}
        {mayReadMembers && <Link className="btn btn-secondary" href={href('payouts', activeBranch)} aria-current={payouts ? 'page' : undefined}>
          {dict.nidhi.payouts}
        </Link>}
        {mayReadMembers && <Link className="btn btn-secondary" href={href('banking', activeBranch)} aria-current={banking ? 'page' : undefined}>
          {dict.nidhi.bankingAndTally}
        </Link>}
        {mayReadMembers && <Link className="btn btn-secondary" href={href('share-lifecycle', activeBranch)} aria-current={shareLifecycle ? 'page' : undefined}>
          {dict.nidhi.shareLifecycle}
        </Link>}
        {mayReadMembers && shareLifecycle && activeBranch && process.env.NODE_ENV !== 'production' &&
          <Link className="btn btn-primary" href={`${NIDHI_DIVIDEND_PATH}?branch=${encodeURIComponent(activeBranch)}`}>{dict.nidhi.dividendPayments}</Link>}
        <Link className="btn btn-secondary" href={href('loans', activeBranch)} aria-current={loans ? 'page' : undefined}>
          {dict.loansList.title}
        </Link>
        <Link className="btn btn-secondary" href={NIDHI_OPERATIONS_PATH}>
          {dict.nidhi.operationsWorkbench}
        </Link>
        {sandboxPolicyReviewerRole(user.id) && <Link className="btn btn-secondary" href={NIDHI_POLICY_PATH}>
          {dict.nidhi.policyReview}
        </Link>}
      </nav>
      <section className="card" aria-labelledby="nidhi-directory-title">
        <div className="card-header"><h2 id="nidhi-directory-title">{heading}</h2></div>
        <form className="nidhi-filter" method="get" action={NIDHI_WORKSPACE_PATH}>
          <input type="hidden" name="view" value={resource} />
          {branches?.branches.length ? <label>
            {dict.nidhi.branch}
            <select className="form-control" name="branch" defaultValue={activeBranch}>
              {branches.branches.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label> : null}
          <label className="nidhi-search">
            {dict.nidhi.search}
            <input className="form-control" name="q" type="search" defaultValue={query}
              placeholder={loans ? dict.loansList.searchPlaceholder : maturities ? dict.nidhi.maturitySearch
                : members || deposits ? dict.nidhi.search : dict.customersList.searchPlaceholder} />
          </label>
          {maturities && <>
            <label>{dict.nidhi.forecastAsOf}
              <input className="form-control" name="asOf" type="date" defaultValue={forecastFilters.asOf} max={today} required />
            </label>
            <label>{dict.nidhi.forecastThrough}
              <input className="form-control" name="through" type="date" defaultValue={forecastFilters.through || forecastFilters.asOf} required />
            </label>
            <label>{dict.nidhi.depositType}
              <select className="form-control" name="kind" defaultValue={forecastFilters.kind}>
                <option value="">{dict.nidhi.deposits}</option>
                <option value="FD">{dict.nidhi.fixedDeposit}</option>
                <option value="RD">{dict.nidhi.recurringDeposit}</option>
              </select>
            </label>
          </>}
          <button type="submit" className="btn btn-primary">{dict.customersList.filter}</button>
        </form>
        {maturities && <p className="nidhi-empty">{dict.nidhi.maturityForecastNote}</p>}
        <div className="table-wrapper">
          <table className="nidhi-table">
            <thead><tr>{columns.map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>
              {list.map((row) => {
                const cells = 'loanCode' in row
                  ? [row.loanCode, row.customer.name, row.principalDisplay]
                  : 'scheduledPayoutDate' in row
                    ? [<span key={row.id}>{row.accountNumber}<br />{row.productCode}
                      {row.kind === 'FD' && row.payoutFrequency === 'MONTHLY' && ` · ${dict.nidhi.monthlyIncomeScheme}`}</span>,
                    row.memberNumber, row.maturityDate, row.scheduledPayoutDate, `₹${row.postedPrincipal}`,
                    `₹${row.recognizedGrossAccrual}`, `₹${row.maturityGrossInterest}`]
                  : 'detail' in row
                    ? [`${row.kind}: ${row.reference}`, row.date, row.detail, `₹${row.amount}`, row.status]
                  : 'fileHash' in row
                    ? [`${row.kind}: ${row.reference} (${row.format})`, row.date, row.count, `₹${row.amount}`, row.fileHash]
                  : 'batchKey' in row
                    ? [row.batchKey, row.businessDate, row.itemCount, `₹${row.totalGross}`, `₹${row.totalTax}`, `₹${row.totalNet}`, row.status]
                  : 'settlementType' in row
                    ? [
                        `${row.accountNumber} (${row.memberNumber})`,
                        row.settlementType,
                        row.requestedDate,
                        `₹${row.fundedPrincipal}`,
                        `₹${row.grossEarnedInterest}`,
                        `₹${row.netPayable}`,
                        row.reviewReason ? `${row.status} (${row.reviewReason})` : row.renewedAccountNumber ? `${row.status} -> ${row.renewedAccountNumber}` : row.status,
                      ]
                  : 'netDelta' in row
                    ? [
                        `${row.accountNumber} (${row.memberNumber})`,
                        `${row.impactedFrom} .. ${row.impactedThrough} (${row.revisions.length})`,
                        `₹${row.priorAccruedTotal}`,
                        `₹${row.recomputedAccruedTotal}`,
                        `₹${row.netDelta}`,
                        `${row.reason} · ${row.checkerId}`,
                        row.status,
                      ]
                  : 'accountNumber' in row
                    ? [row.kind === 'FD' ? `${dict.nidhi.fixedDeposit} ${row.accountNumber}`
                      : <Link key={row.id} href={`${href(resource, activeBranch, cursor)}&account=${row.id}#deposit-schedule`}>
                        {dict.nidhi.recurringDeposit} {row.accountNumber}
                      </Link>,
                      row.memberNumber, row.name, `₹${row.postedPrincipal}`, row.maturityDate,
                      row.status === 'active' ? dict.customersList.active
                        : row.status === 'funding_pending' ? dict.nidhi.fundingPending : dict.nidhi.policyPending]
                  : 'memberNumber' in row
                    ? [row.memberNumber, row.customerCode, row.name,
                      row.membershipStatus === 'approved' ? dict.nidhi.policyApproved : dict.nidhi.policyPending,
                      row.kycStatus === 'verified' ? dict.nidhi.kycVerified : dict.nidhi.kycPending, row.shareCount]
                    : [row.customerCode, row.name, row.phone];
                return <tr key={row.id}>{cells.map((value, index) => (
                  <td key={columns[index]} data-label={columns[index]}>{value}</td>
                ))}</tr>;
              })}
            </tbody>
          </table>
        </div>
        {!list.length && <p className={results ? 'nidhi-empty' : 'nidhi-error'} role={results ? 'status' : 'alert'}>
          {results ? (loans ? dict.loansList.noLoans : members ? dict.nidhi.noMembers : deposits || maturities ? dict.nidhi.noDeposits
            : accrualCorrections ? dict.nidhi.noAccrualCorrections : settlements ? dict.nidhi.noSettlements : payouts ? dict.nidhi.noPayoutBatches : banking ? dict.nidhi.noBankingManifests : shareLifecycle ? dict.nidhi.noShareLifecycle : dict.customersList.noCustomers) : dict.nidhi.readError}
        </p>}
        {nextCursor && <div className="nidhi-page-link">
          <Link className="btn btn-secondary" href={href(resource, activeBranch, nextCursor)}>{dict.nidhi.next}</Link>
        </div>}
      </section>
      {mayReadMembers && process.env.NODE_ENV !== 'production' && reviewer && activeBranch &&
        (accrualCorrections || settlements || payouts || banking) && (
        <SandboxOperationsWork
          view={accrualCorrections ? 'accrual-corrections' : settlements ? 'settlements' : payouts ? 'payouts' : 'banking'}
          reviewer={reviewer}
          branchId={activeBranch}
          today={today}
          copy={dict.nidhi}
          dateLabel={dict.loanDetail.date}
          principalLabel={dict.loansList.principal}
        />
      )}
      {scheduleId && <section className="card" id="deposit-schedule" aria-labelledby="deposit-schedule-title">
        <div className="card-header"><h2 id="deposit-schedule-title">{dict.loanDetail.paymentSchedule}</h2></div>
        {schedule?.data?.length ? <div className="table-wrapper">
          <table className="nidhi-table">
            <thead><tr>{scheduleColumns.map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>{schedule.data.map((row) => <tr key={row.sequence}>
              <td data-label={scheduleColumns[0]}>{row.dueDate}</td>
              <td data-label={scheduleColumns[1]}>₹{row.amount}</td>
              <td data-label={scheduleColumns[2]}>₹{row.remaining}</td>
            </tr>)}</tbody>
          </table>
        </div> : <p className={schedule ? 'nidhi-empty' : 'nidhi-error'} role={schedule ? 'status' : 'alert'}>
          {schedule ? dict.loanDetail.noData : dict.nidhi.readError}
        </p>}
        {schedule?.pagination?.page && schedule.pagination.page * (schedule.pagination.pageSize ?? 0) < (schedule.pagination.total ?? 0) &&
          <div className="nidhi-page-link"><Link className="btn btn-secondary"
            href={`${href('deposits', activeBranch, cursor)}&account=${scheduleId}&schedulePage=${schedule.pagination.page + 1}#deposit-schedule`}>
            {dict.nidhi.next}
          </Link></div>}
      </section>}
    </main>
  );
}
