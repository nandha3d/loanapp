import Link from 'next/link';
import type { listOnboarding, OnboardingAccess } from '@/lib/nidhi/membership/onboarding';
import { NIDHI_CUSTOMER_MEMBERS_PATH } from '@/lib/nidhi/edition';
import { StartOnboardingButton } from './OnboardingActions';
import { membersHref, stageLabel, type Labels } from './onboardingUi';

type List = Awaited<ReturnType<typeof listOnboarding>>;

export default function OnboardingDirectory({ copy, scope, branch, language, access, data, tab, search, stage, introducerFor }: {
  copy: Labels; scope: string; branch: string; language: string; access: OnboardingAccess;
  data: List; tab: string; search: string; stage: string; introducerFor?: string;
}) {
  const m = copy.memberOnboarding;
  const scopeParams = [...new URLSearchParams(scope)];
  const nums = new Intl.NumberFormat(language);
  const dates = new Intl.DateTimeFormat(language, { dateStyle: 'medium' });
  const isStart = tab === 'start';
  const isRoster = ['directory', 'nominees', 'exit'].includes(tab);
  const tabs = [
    ['directory', m.directory], ['cases', m.onboarding], ...(access === 'checker' ? [['review', m.reviewQueue]] : []),
    ['renewals', m.renewals], ['nominees', copy.customerNomineesTitle], ['exit', copy.customerMemberExitTitle],
  ];
  const stages = isRoster ? ['approved', 'verification_pending', 'exited'] :
    ['DRAFT', 'DUPLICATE_REVIEW_REQUIRED', 'KYC_REVIEW_REQUIRED', 'RETURNED', 'KYC_COMPLETE', 'MEMBERSHIP_REVIEW_REQUIRED',
      'SHARE_SUBSCRIPTION_PENDING', 'SHARE_PAYMENT_PENDING', 'SHARE_ALLOTMENT_PENDING', 'ACTIVATION_PENDING', 'ADMITTED', 'REJECTED'];
  const view: Record<string, string> = isStart ? { view: 'start' } : { tab };
  return <>
    <header className="workspace-dashboard-heading member-heading">
      <div>
        <h1>{isStart ? m.add : copy.customerNavMembers}</h1>
        <p>{isStart ? m.trainingOnly : `${m.directory} · ${branch}`}</p>
      </div>
      {!isStart && access === 'maker' && !introducerFor && <Link href={membersHref(scope, { view: 'start' })} className="btn btn-primary">{m.add}</Link>}
      {!isStart && access === 'checker' && tab !== 'review' && <Link href={membersHref(scope, { tab: 'review' })} className="btn btn-primary">{m.reviewQueue}</Link>}
      {isStart && access === 'maker' && <StartOnboardingButton scope={scope} branch={branch} copy={copy}>{m.start}</StartOnboardingButton>}
    </header>
    {!isStart && !introducerFor && <>
      <div className="workspace-metrics member-metrics">
        {[[copy.members, data.metrics.active], [m.onboarding, data.metrics.applications],
          [m.kycReview, data.metrics.kyc], [m.actionNeeded, data.metrics.action]].map(([label, value]) =>
          <div key={label} className="card workspace-metric"><div><span>{label}</span><strong className="stat-value">{nums.format(Number(value))}</strong></div></div>)}
      </div>
      <nav aria-label={copy.customerNavMembers} className="member-tabs">
        {(access ? tabs : tabs.slice(0, 1)).map(([id, name]) => <Link key={id} aria-current={tab === id ? 'page' : undefined}
          href={membersHref(scope, { tab: id, q: search })}>{name}</Link>)}
      </nav>
    </>}
    <section className="card workspace-panel member-list" aria-label={isStart ? m.find : tab === 'review' ? m.reviewQueue : m.directory}>
      {isStart && <h2>{m.find}</h2>}
      {tab === 'review' && <h2>{m.reviewQueue}</h2>}
      {introducerFor && <h2>{m.introducer}</h2>}
      <form action={NIDHI_CUSTOMER_MEMBERS_PATH} className="workspace-filters member-filters">
        {[...scopeParams, ...Object.entries(view)].map(([key, value]) => <input key={key} type="hidden" name={key} value={value} />)}
        {introducerFor && <input type="hidden" name="introducerFor" value={introducerFor} />}
        <label className="workspace-field"><span>{m.search}</span><input className="form-control" name="q" defaultValue={search} /></label>
        {!isStart && !introducerFor && <label className="workspace-field"><span>{copy.statusLabel}</span>
          <select name="stage" className="form-control" defaultValue={stage}>
            <option value="">{copy.customerAllTypes}</option>
            {stages.map((key) => <option key={key} value={key}>{stageLabel(copy, key)}</option>)}
          </select>
        </label>}
        <button type="submit" className="btn btn-secondary">{copy.search}</button>
      </form>
      {data.rows.length + data.members.length + data.candidates.length === 0 && <p className="member-empty">{m.empty}</p>}
      <ul className="member-records">
        {data.candidates.map((person) => <li key={person.id}>
          <div><strong>{person.name}</strong><small>{person.customerCode}</small></div>
          {person.nidhiMembership ? <Link className="btn btn-secondary" href={membersHref(scope, { view: 'profile', memberId: person.nidhiMembership.id })}>{person.nidhiMembership.memberNumber}</Link> :
            <StartOnboardingButton scope={scope} branch={branch} copy={copy} customerId={person.id}>{m.resume}</StartOnboardingButton>}
        </li>)}
        {data.members.map((member) => <li key={member.id}>
          <div><strong>{member.customer.name}</strong><small>{member.memberNumber} · {member.customer.customerCode}</small></div>
          <span className="badge badge-pending">{stageLabel(copy, member.membershipStatus)}</span>
          <Link className="btn btn-secondary" href={introducerFor ? membersHref(scope, { view: 'case', caseId: introducerFor, step: 'membership', introducer: member.id }) :
            membersHref(scope, { view: ['nominees', 'exit'].includes(tab) ? tab : 'profile', memberId: member.id })}>
            {introducerFor ? m.introducer : copy.customerViewDetailBtn}
          </Link>
        </li>)}
        {data.rows.map((row) => <li key={row.id}>
          <div><strong>{row.personName || row.caseRef}</strong><small>{row.caseRef} {row.customer?.customerCode && ' · ' + row.customer.customerCode}</small></div>
          <div><span className="badge badge-pending">{stageLabel(copy, row.stage)}</span>{' '}
            <span className="badge badge-approved">{row.responsibleRole === 'MAKER' ? m.roleMaker : row.responsibleRole === 'CHECKER' ? m.roleChecker : m.roleCompleted}</span>
            <small>{row.owner && row.owner + ' · '}{dates.format(row.updatedAt)}</small></div>
          <Link className="btn btn-secondary" href={membersHref(scope, {
            view: access === 'checker' && (tab === 'review' || ['DUPLICATE_REVIEW_REQUIRED', 'KYC_REVIEW_REQUIRED', 'MEMBERSHIP_REVIEW_REQUIRED', 'SHARE_SUBSCRIPTION_PENDING', 'SHARE_PAYMENT_PENDING', 'SHARE_ALLOTMENT_PENDING', 'ACTIVATION_PENDING'].includes(row.stage)) ? 'review' : 'case',
            caseId: row.id, tab, q: search,
          })}>
            {row.stage === 'RETURNED' && access === 'maker' ? m.reopen : row.stage === 'DRAFT' ? m.resume : m.open}
          </Link>
        </li>)}
      </ul>
      {data.next && <Link className="btn btn-secondary" href={membersHref(scope, { ...view, q: search, stage, cursor: data.next, introducerFor: introducerFor ?? '' })}>{m.more}</Link>}
    </section>
    {isStart && <Link className="btn btn-secondary" href={membersHref(scope, { tab: 'cases' })}>{m.onboarding}</Link>}
  </>;
}
