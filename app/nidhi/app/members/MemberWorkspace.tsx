import Link from 'next/link';
import type { getMemberWorkspace } from '@/lib/nidhi/membership/memberWorkspace';
import type { OnboardingAccess } from '@/lib/nidhi/membership/onboarding';
import { NIDHI_CUSTOMER_DEPOSITS_PATH, NIDHI_CUSTOMER_LENDING_PATH, NIDHI_CUSTOMER_MEMBERS_API_PATH, NIDHI_CUSTOMER_SHARES_PATH } from '@/lib/nidhi/edition';
import { membersHref, stageLabel, type Labels } from './onboardingUi';
import { StartOnboardingButton } from './OnboardingActions';

type Data = Awaited<ReturnType<typeof getMemberWorkspace>>;

export default function MemberWorkspace({ copy, data, language, scope, branch, access, tab }: {
  copy: Labels; data: Data; language: string; scope: string; branch: string; access: OnboardingAccess; tab?: string;
}) {
  const m = copy.memberOnboarding;
  const selected = tab ?? 'overview';
  const money = new Intl.NumberFormat(language, { style: 'currency', currency: 'INR' });
  const tabs: [string, string][] = [['overview', m.overview], ['personal', m.contact], ['documents', m.documents],
    ['nominees', copy.customerNomineesTitle], ['shares', m.shares], ['deposits', m.deposits], ['loans', m.loans],
    ['collections', copy.customerNavCollections], ['statements', m.statements], ['activity', m.timeline]];
  const href = (tab: string) => membersHref(scope, { view: 'profile', memberId: data.id, memberTab: tab });
  const service = (path: string, extra?: Record<string, string>) => {
    const params = new URLSearchParams(scope);
    params.set('member', data.id);
    for (const [key, value] of Object.entries(extra ?? {})) params.set(key, value);
    return path + '?' + params.toString();
  };
  const statement = (kind: string, accountId: string) => NIDHI_CUSTOMER_MEMBERS_API_PATH + '?' +
    new URLSearchParams({ branch, statement: kind, accountId, memberId: data.id }).toString();
  const amount = (value: string | null) => value == null ? m.noAccounts : money.format(value as `${number}`);
  const canManage = data.membershipStatus === 'approved' && access === 'maker';
  const overview = selected === 'overview';
  return <>
    <nav className="member-breadcrumb" aria-label={copy.customerNavMembers}><Link href={membersHref(scope)}>{copy.customerNavMembers}</Link> / {m.profile}</nav>
    <header className="workspace-dashboard-heading member-heading">
      <div><h1>{data.name}</h1><p>{data.memberNumber} · {data.customerCode}</p></div>
      <div className="workspace-row-actions">
        <span className="badge badge-pending">{stageLabel(copy, data.membershipStatus)}</span>
        <span className="badge badge-pending">{data.currentKyc ? m.kycComplete : copy.wp28CheckKycRequired}</span>
      </div>
    </header>
    {data.legacyReview && <p className="workspace-alert workspace-alert--warn">{m.legacy}</p>}
    <nav className="member-tabs" aria-label={m.profile}>{tabs.map(([key, label]) => <Link href={href(key)}
      key={key} aria-current={selected === key ? 'page' : undefined}>{label}</Link>)}</nav>
    {overview && <>
      <div className="workspace-metrics member-metrics">
        {[[m.shares, data.netShareCount], [m.deposits, amount(data.totals.depositPrincipal)], [m.loans, amount(data.totals.loanOutstanding)]].map(([label, value]) =>
          <div className="card workspace-metric" key={label}><div><span>{label}</span><strong className="stat-value">{value}</strong><small>{data.asOf}</small></div></div>)}
      </div>
      {canManage && <section className="card workspace-panel member-status"><h2>{m.services}</h2>
        <div className="member-services">
          {([
            [copy.customerRequestSharesTitle, data.eligibility.shares, service(NIDHI_CUSTOMER_SHARES_PATH), null],
            [m.fd, data.eligibility.fd, service(NIDHI_CUSTOMER_DEPOSITS_PATH, { kind: 'FD' }), data.eligibility.minimumFd],
            [m.rd, data.eligibility.rd, service(NIDHI_CUSTOMER_DEPOSITS_PATH, { kind: 'RD' }), data.eligibility.minimumRd],
            [m.loan, data.eligibility.lending, service(NIDHI_CUSTOMER_LENDING_PATH), null],
          ] as const).map(([label, eligible, path, shares]) => <div key={label}>
            {eligible ? <Link className="btn btn-primary" href={path}>{label}</Link> : <>
              <button className="btn btn-secondary" type="button" disabled>{label}</button>
              <small>{!data.currentKyc ? copy.wp28CheckKycRequired : shares == null ? m.policyBlock : copy.customerShareCountLabel + ' · ' + shares}</small>
            </>}
          </div>)}
        </div>
      </section>}
    </>}
    {selected === 'personal' && <section className="card workspace-panel member-status">
      <h2>{m.contact}</h2><dl className="workspace-kv-list">
        {[[copy.customerDobLabel, data.dateOfBirth], [m.phone, data.maskedPhone], [m.email, data.maskedEmail],
          [m.address, access ? data.address : null]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}
      </dl>
      {canManage && <StartOnboardingButton scope={scope} branch={branch} copy={copy} memberId={data.id} kind="CHANGE">{m.change}</StartOnboardingButton>}
    </section>}
    {selected === 'documents' && <section className="card workspace-panel member-status">
      <h2>{m.documents}</h2><p>{data.currentKyc ? m.manual : m.legacy}</p>
      {canManage && <StartOnboardingButton scope={scope} branch={branch} copy={copy} memberId={data.id} kind="KYC_RENEWAL">{m.renew}</StartOnboardingButton>}
      {access && <CaseLinks copy={copy} scope={scope} cases={data.cases} />}
    </section>}
    {selected === 'nominees' && <section className="card workspace-panel member-status">
      <h2>{copy.customerNomineesTitle}</h2>
      {data.nominees.length ? <ul className="member-records">{data.nominees.map((item) => <li key={item.id}>
        <strong>{item.nomineeRef}</strong><span>{item.relationship} · {item.sharePct}%</span><small>{item.effectiveFrom}</small></li>)}</ul> : <p>{m.empty}</p>}
      {access && <Link className="btn btn-secondary" href={membersHref(scope, { view: 'nominees', memberId: data.id })}>{copy.customerNomineesTitle}</Link>}
    </section>}
    {selected === 'shares' && <section className="card workspace-panel member-status"><h2>{m.shares}</h2>
      <p>{data.netShareCount}</p><ul className="member-records">{data.allotments.map((item) => <li key={item.id}>
        <strong>{item.certificateNo}</strong><span>{item.shareCount} · {money.format(item.paidAmount as `${number}`)}</span><small>{item.allotmentDate}</small></li>)}</ul>
    </section>}
    {['deposits', 'loans', 'statements'].includes(selected) && <section className="card workspace-panel member-status">
      <h2>{tabs.find(([key]) => key === selected)?.[1]}</h2>
      <ul className="member-records">
        {selected !== 'loans' && data.deposits.map((item) => <li key={item.id}><strong>{item.accountNumber}</strong>
          <span>{item.kind} · {amount(item.postedPrincipal)}</span><a className="btn btn-secondary" href={statement('deposit', item.id)}>{m.download}</a></li>)}
        {selected !== 'deposits' && data.loans.map((item) => <li key={item.id}><strong>{item.loanCode}</strong>
          <span>{amount(item.outstandingPrincipal)}</span><a className="btn btn-secondary" href={statement('loan', item.id)}>{m.download}</a></li>)}
      </ul>
      {!(selected === 'deposits' ? data.deposits.length : selected === 'loans' ? data.loans.length : data.deposits.length + data.loans.length) && <p>{m.noAccounts}</p>}
    </section>}
    {(overview || selected === 'collections') && <section className="card workspace-panel member-status"><h2>{copy.customerNavCollections}</h2>
      {data.collections.length ? <ul className="member-records">{data.collections.map((item) => <li key={item.ref}><strong>{item.ref}</strong>
        <span>{amount(item.amount)}</span><small>{item.date}</small></li>)}</ul> : <p>{copy.customerNoReceipts}</p>}
    </section>}
    {(overview || selected === 'activity') && <section className="card workspace-panel member-status"><h2>{m.timeline}</h2>
      {access && <CaseLinks copy={copy} scope={scope} cases={data.cases} />}
      {access && <Link className="btn btn-secondary" href={membersHref(scope, { view: 'exit', memberId: data.id })}>{copy.customerMemberExitTitle}</Link>}
    </section>}
  </>;
}

function CaseLinks({ cases, scope, copy }: { cases: Data['cases']; scope: string; copy: Labels }) {
  return <ul className="member-records">{cases.map((item) => <li key={item.id}>
    <strong>{item.caseRef}</strong><span>{stageLabel(copy, item.stage)}</span>
    <Link href={membersHref(scope, { view: 'case', caseId: item.id })}>{copy.memberOnboarding.open}</Link>
  </li>)}</ul>;
}
