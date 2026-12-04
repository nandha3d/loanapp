import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { issueMobileToken } from '@/lib/api/v1-auth';
import type { Envelope } from '@/lib/api/v1-envelope';
import { getDictionary } from '@/lib/i18n';
import { sandboxPolicyReviewerRole } from '@/lib/nidhi/policyStore';
import {
  getNidhiEdition, isNidhiStaffScope, NIDHI_LOGIN_PATH, NIDHI_OPERATIONS_PATH, NIDHI_POLICY_PATH, NIDHI_PRODUCT_NAME, NIDHI_WORKSPACE_PATH,
} from '@/lib/nidhi/edition';
import SignOutButton from './SignOutButton';

type Customer = { id: string; customerCode: string; name: string; phone: string };
type Loan = { id: string; loanCode: string; customer: { name: string }; principalDisplay: string };
type Branches = { activeBranchId: string; branches: { id: string; name: string }[] };
type Search = { view?: string; branch?: string; q?: string; cursor?: string };

export default async function NidhiWorkspace({ searchParams }: { searchParams: Promise<Search> }) {
  const edition = getNidhiEdition();
  if (!edition) notFound();
  const { origin } = edition;
  const session = await auth();
  const user = session?.user;
  if (!user?.id || !isNidhiStaffScope(edition, user)) redirect(NIDHI_LOGIN_PATH);

  const { view, branch, q, cursor } = await searchParams;
  const query = typeof q === 'string' ? q.trim() : '';
  const loans = view === 'loans';
  const resource = loans ? 'loans' : 'customers';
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
  const url = `/api/v1/${resource}?${filters.toString()}`;
  const results = branches ? await read<(Customer | Loan)[]>(url, activeBranch) : null;
  const list = results?.data ?? [];
  const nextCursor = results?.pagination?.nextCursor;
  const href = (target: string, targetBranch: string | undefined, targetCursor?: string) => {
    const queryString = new URLSearchParams({ view: target });
    if (targetBranch && branches?.branches.length) queryString.set('branch', targetBranch);
    if (query) queryString.set('q', query);
    if (targetCursor) queryString.set('cursor', targetCursor);
    return `${NIDHI_WORKSPACE_PATH}?${queryString}`;
  };
  const heading = loans ? dict.loansList.title : dict.customersList.title;
  const columns = loans
    ? [dict.loansList.loanId, dict.loansList.customer, dict.loansList.principal]
    : [dict.customersList.customerId, dict.customersList.name, dict.customersList.phone];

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
        <Link className="btn btn-secondary" href={href('customers', activeBranch)} aria-current={!loans ? 'page' : undefined}>
          {dict.customersList.title}
        </Link>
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
              placeholder={loans ? dict.loansList.searchPlaceholder : dict.customersList.searchPlaceholder} />
          </label>
          <button type="submit" className="btn btn-primary">{dict.customersList.filter}</button>
        </form>
        <div className="table-wrapper">
          <table className="nidhi-table">
            <thead><tr>{columns.map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>
              {list.map((row) => {
                const cells = 'loanCode' in row
                  ? [row.loanCode, row.customer.name, row.principalDisplay]
                  : [row.customerCode, row.name, row.phone];
                return <tr key={row.id}>{cells.map((value, index) => (
                  <td key={columns[index]} data-label={columns[index]}>{value}</td>
                ))}</tr>;
              })}
            </tbody>
          </table>
        </div>
        {!list.length && <p className={results ? 'nidhi-empty' : 'nidhi-error'} role={results ? 'status' : 'alert'}>
          {results ? (loans ? dict.loansList.noLoans : dict.customersList.noCustomers) : dict.nidhi.readError}
        </p>}
        {nextCursor && <div className="nidhi-page-link">
          <Link className="btn btn-secondary" href={href(resource, activeBranch, nextCursor)}>{dict.nidhi.next}</Link>
        </div>}
      </section>
    </main>
  );
}
