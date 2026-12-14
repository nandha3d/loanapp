import Link from 'next/link';
import type { getMemberWorkspace, MemberServiceBlocker } from '@/lib/nidhi/membership/memberWorkspace';
import type { OnboardingAccess } from '@/lib/nidhi/membership/onboarding';
import {
  NIDHI_CUSTOMER_COLLECTIONS_PATH,
  NIDHI_CUSTOMER_DEPOSITS_PATH,
  NIDHI_CUSTOMER_LENDING_PATH,
  NIDHI_CUSTOMER_MEMBERS_API_PATH,
  NIDHI_CUSTOMER_SHARES_PATH,
} from '@/lib/nidhi/edition';
import MemberLifecyclePanel from './MemberLifecyclePanel';
import { membersHref, stageLabel, type Labels } from './onboardingUi';
import { StartOnboardingButton } from './OnboardingActions';

type Data = Awaited<ReturnType<typeof getMemberWorkspace>>;

function serviceRequirementCopy(
  copy: Labels,
  data: Data,
  reason: MemberServiceBlocker,
  minShares?: number | null,
  minValue?: string | null,
  money?: Intl.NumberFormat,
) {
  const m = copy.memberOnboarding;
  switch (reason) {
    case 'ELIGIBLE':
      return minShares != null && minValue && money
        ? `${m.shares}: ${data.netShareCount} / ${minShares} (${money.format(minValue as `${number}`)})`
        : null;
    case 'MEMBERSHIP_REQUIRED':
      return stageLabel(copy, data.membershipStatus);
    case 'KYC_REQUIRED':
      return copy.wp28CheckKycRequired;
    case 'POLICY_REQUIRED':
      return m.policyBlock;
    case 'INSUFFICIENT_SHARES': {
      const valueText = minValue && money ? ` · ${money.format(minValue as `${number}`)}` : '';
      return `${m.prereqNeedsSharesPrefix} ${minShares ?? '—'}${valueText} (${m.shares}: ${data.netShareCount})`;
    }
    case 'NOMINEE_REQUIRED':
      return m.prereqNeedsNominee;
    case 'PRODUCT_REQUIRED':
      return m.prereqNeedsProduct;
    case 'LENDING_TERMS_REQUIRED':
      return m.prereqNeedsLendingTerms;
    case 'COLLATERAL_REQUIRED':
      return m.prereqNeedsCollateral;
    case 'UNSUPPORTED':
    case 'UNAUTHORIZED':
      return copy.statusBlockedLabel;
  }
}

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
  const nomineesWorkspaceHref = membersHref(scope, { view: 'nominees', memberId: data.id });
  const serviceTitleMap: Record<string, string> = {
    shares: m.purchaseShares,
    fd: m.fd,
    rd: m.rd,
    savings: m.savings,
    lending: m.loan,
    statements: m.statements,
    collections: copy.customerNavCollections,
  };
  const serviceActionMap: Record<string, string | null> = {
    shares: service(NIDHI_CUSTOMER_SHARES_PATH),
    fd: service(NIDHI_CUSTOMER_DEPOSITS_PATH, { kind: 'FD' }),
    rd: service(NIDHI_CUSTOMER_DEPOSITS_PATH, { kind: 'RD' }),
    savings: service(NIDHI_CUSTOMER_DEPOSITS_PATH, { kind: 'SAVINGS' }),
    lending: service(NIDHI_CUSTOMER_LENDING_PATH),
    statements: href('statements'),
    collections: `${NIDHI_CUSTOMER_COLLECTIONS_PATH}?${scope}&member=${encodeURIComponent(data.id)}`,
  };
  const correctiveActionMap = (item: Data['eligibility']['services'][number]): { label: string; href: string } | null => {
    if (item.eligible) return null;
    if (item.blockingRequirement === 'NOMINEE_REQUIRED') {
      return {
        label: item.responsibleRole === 'CHECKER' ? copy.customerVerifyNomineesBtn : copy.customerNomineesTitle,
        href: nomineesWorkspaceHref,
      };
    }
    if (item.blockingRequirement === 'INSUFFICIENT_SHARES') {
      const needed = item.key === 'fd' ? data.eligibility.minimumFd : item.key === 'rd' ? data.eligibility.minimumRd : data.eligibility.minimumSavings;
      const gap = needed != null ? Math.max(1, needed - data.netShareCount) : 1;
      return {
        label: `${m.actionNeeded}: ${m.purchaseShares} (+${gap})`,
        href: service(NIDHI_CUSTOMER_SHARES_PATH, { shares: String(gap) }),
      };
    }
    if (item.blockingRequirement === 'KYC_REQUIRED') {
      return { label: m.renew, href: href('documents') };
    }
    if (item.blockingRequirement === 'PRODUCT_REQUIRED' && (item.key === 'fd' || item.key === 'rd')) {
      return {
        label: item.responsibleRole === 'CHECKER' ? copy.customerNavApprovals : `${m.actionNeeded}: ${serviceTitleMap[item.key]}`,
        href: `${NIDHI_CUSTOMER_DEPOSITS_PATH}?${scope}&tab=schemes&kind=${item.key.toUpperCase()}`,
      };
    }
    if (item.blockingRequirement === 'COLLATERAL_REQUIRED' && item.initiationAllowed) {
      return {
        label: m.initiateLoanApplicationBtn,
        href: service(NIDHI_CUSTOMER_LENDING_PATH, { mode: 'entry' }),
      };
    }
    return null;
  };
  const eligibleCount = data.eligibility.services.filter((s) => s.eligible).length;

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
      <MemberLifecyclePanel lifecycle={data.lifecycle} copy={copy} memberReference={data.memberNumber} />
      {data.nominationSummary.pendingCount > 0 && (
        <div role="status" className="workspace-alert workspace-alert--warn member-row-heading">
          <span>
            <strong>{copy.wp28OpVerifyNominees}:</strong>{' '}
            {data.nominationSummary.nominationRef ?? data.nominationSummary.pendingRevision} ({data.nominationSummary.pendingStatus})
          </span>
          <div className="workspace-row-actions">
            <Link className="btn btn-primary" href={nomineesWorkspaceHref}>{copy.customerNomineesTitle}</Link>
            {data.nominationSummary.onboardingCaseId && (
              <Link className="btn btn-secondary" href={membersHref(scope, { view: 'case', caseId: data.nominationSummary.onboardingCaseId })}>
                {m.open}
              </Link>
            )}
          </div>
        </div>
      )}
      <section className="card workspace-panel member-status" aria-labelledby="member-services-eligibility-heading">
        <div className="member-row-heading">
          <h2 id="member-services-eligibility-heading">{m.services}</h2>
          <span className={data.eligibility.overallEligible ? 'badge badge-approved' : 'badge badge-pending'}>
            {eligibleCount} / {data.eligibility.services.length}
          </span>
        </div>
        <div className="member-services">
          {data.eligibility.services.map((item) => {
            const targetHref = serviceActionMap[item.key];
            const minReq = item.key === 'fd' ? data.eligibility.minimumFd : item.key === 'rd' ? data.eligibility.minimumRd : item.key === 'savings' ? data.eligibility.minimumSavings : null;
            const minVal = item.key === 'fd' ? data.eligibility.minimumFdValue : item.key === 'rd' ? data.eligibility.minimumRdValue : item.key === 'savings' ? data.eligibility.minimumSavingsValue : null;
            const blockerMsg = serviceRequirementCopy(copy, data, item.blockingRequirement, minReq, minVal, money);
            const corrective = correctiveActionMap(item);
            return (
              <div key={item.key} className="member-service-card">
                <div className="member-row-heading">
                  <strong>{serviceTitleMap[item.key] ?? item.key}</strong>
                  <span className={item.eligible ? 'badge badge-approved' : item.initiationAllowed ? 'badge badge-pending' : 'badge badge-rejected'}>
                    {item.eligible ? m.eligibleStatus : item.initiationAllowed ? m.initiationPermittedBadge : copy.statusBlockedLabel}
                  </span>
                </div>
                {blockerMsg && <small>{blockerMsg}</small>}
                <dl className="workspace-kv-list">
                  <div>
                    <dt>{m.observedStatusLabel}</dt>
                    <dd>{item.observedValue}</dd>
                  </div>
                  <div>
                    <dt>{m.requiredStatusLabel}</dt>
                    <dd>{item.requiredValue}</dd>
                  </div>
                  {item.responsibleRole !== 'NONE' && (
                    <div>
                      <dt>{m.responsibleRoleLabel}</dt>
                      <dd>{item.responsibleRole === 'CHECKER' ? m.roleChecker : m.roleMaker}</dd>
                    </div>
                  )}
                </dl>
                <div className="workspace-row-actions">
                  {item.eligible && targetHref && (canManage || item.key === 'statements') ? (
                    <Link className="btn btn-primary" href={targetHref}>{serviceTitleMap[item.key] ?? item.key}</Link>
                  ) : (
                    <>
                      <button className="btn btn-secondary" type="button" disabled>{serviceTitleMap[item.key] ?? item.key}</button>
                      {corrective && (access === 'maker' || (access === 'checker' && (corrective.href === nomineesWorkspaceHref || item.blockingRequirement === 'PRODUCT_REQUIRED'))) && (
                        <Link className="btn btn-secondary" href={corrective.href}>{corrective.label}</Link>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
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
