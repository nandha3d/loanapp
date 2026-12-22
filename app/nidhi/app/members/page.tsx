import { notFound, redirect } from 'next/navigation';
import prisma from '@/lib/db';
import { getNidhiCustomerMembersData } from '@/lib/nidhi/customerMembers';
import { NIDHI_CUSTOMER_MEMBERS_PATH } from '@/lib/nidhi/edition';
import { getOnboardingCase, listOnboarding } from '@/lib/nidhi/membership/onboarding';
import { onboardingEnabled } from '@/lib/nidhi/membership/onboardingPolicy';
import { getMemberWorkspace } from '@/lib/nidhi/membership/memberWorkspace';
import { getNomineeWorkspace } from '@/lib/nidhi/membership/nomineeWorkspace';
import CustomerWorkspaceFrame, {
  CustomerDeniedView,
  loadCustomerWorkspaceContext,
  type CustomerPreferences,
} from '../CustomerWorkspaceFrame';
import CustomerMembersClient from './CustomerMembersClient';
import NomineeWorkspaceClient from './NomineeWorkspaceClient';
import OnboardingCase from './OnboardingCase';
import OnboardingDirectory from './OnboardingDirectory';
import MemberWorkspace from './MemberWorkspace';
import './membership.css';

type Query = CustomerPreferences & {
  q?: string; tab?: string; filter?: string; view?: string; stage?: string; cursor?: string; caseId?: string; memberId?: string;
  step?: string; memberTab?: string; introducerFor?: string; introducer?: string;
};

export default async function NidhiCustomerMembersPage({ searchParams }: { searchParams: Promise<Query> }) {
  const params = await searchParams;
  const ctx = await loadCustomerWorkspaceContext(params);
  if (ctx.status === 'denied') return <CustomerDeniedView language={ctx.language} dict={ctx.dict} />;
  const { dict, language, workspace, result, scopeQuery } = ctx;
  const label = dict.nidhi;
  const access = workspace.financialAuthority.reviewer;
  const actor = result.staff;
  const activeBranch = workspace.activeBranch.id;
  const guided = await onboardingEnabled(prisma, actor.tenantId);
  const title = label.customerNavMembers;
  const shell = { ctx, title, activePath: NIDHI_CUSTOMER_MEMBERS_PATH };
  const shared = { copy: label, language, branch: activeBranch, scope: scopeQuery, access };

  const view = params.view;
  if (view === 'profile' && params.memberId) {
    const data = await getMemberWorkspace(actor, params.memberId).catch((error: unknown) => {
      if (error instanceof Error && error.message === 'NIDHI_MEMBER_NOT_FOUND') notFound();
      throw error;
    });
    return <CustomerWorkspaceFrame {...shell}><MemberWorkspace {...shared} data={data} tab={params.memberTab} businessDate={workspace.businessDate} /></CustomerWorkspaceFrame>;
  }

  if (guided) {
    if (view === 'start') {
      redirect(`${NIDHI_CUSTOMER_MEMBERS_PATH}?${scopeQuery}&tab=cases`);
    }
    if (view === 'review' && access !== 'checker') notFound();
    if (view === 'case' || view === 'review') {
      if (!params.caseId) notFound();
      const value = await getOnboardingCase(actor, access, params.caseId).catch((error: unknown) => {
        if (error instanceof Error && error.message === 'NIDHI_ONBOARDING_NOT_FOUND') notFound();
        throw error;
      });
      return <CustomerWorkspaceFrame {...shell}>
        <OnboardingCase key={value.id} {...shared} value={value} requestedStep={params.step} introducer={params.introducer} review={view === 'review'} />
      </CustomerWorkspaceFrame>;
    }
    if (view === 'profile') notFound();
    if (view !== 'exit' && view !== 'nominees') {
      const tab = view === 'start' ? 'start' : params.tab ?? 'directory';
      if (tab === 'review' && access !== 'checker') notFound();
      const data = await listOnboarding(actor, access, { tab, filter: params.filter, search: params.q, cursor: params.cursor, stage: params.stage });
      return <CustomerWorkspaceFrame {...shell}>
        <OnboardingDirectory
          {...shared}
          businessDate={workspace.businessDate}
          branchName={workspace.activeBranch.name}
          companyName={workspace.companyName}
          data={data}
          tab={tab}
          filter={data.effectiveFilter}
          search={params.q ?? ''}
          stage={params.stage ?? ''}
          introducerFor={params.introducerFor}
        />
      </CustomerWorkspaceFrame>;
    }
    if (!params.memberId || !access) notFound();
    if (view === 'nominees') {
      const nomineeWorkspace = await getNomineeWorkspace(actor, params.memberId).catch((error: unknown) => {
        if (error instanceof Error && error.message === 'NIDHI_MEMBER_NOT_FOUND') notFound();
        throw error;
      });
      return (
        <CustomerWorkspaceFrame {...shell}>
          <NomineeWorkspaceClient
            initialData={nomineeWorkspace}
            copy={label}
            language={language}
            branch={activeBranch}
            scope={scopeQuery}
            access={access}
            businessDate={workspace.businessDate}
          />
        </CustomerWorkspaceFrame>
      );
    }
    await getNidhiCustomerMemberDetailForWorkflow();
  }

  async function getNidhiCustomerMemberDetailForWorkflow() {
    const member = await prisma.nidhiMemberProfile.findFirst({
      where: { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId, id: params.memberId,
        customer: { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId, deletedAt: null } },
      select: { id: true },
    });
    if (!member) notFound();
  }
  const data = await getNidhiCustomerMembersData(actor, params.q ?? '', guided ? params.memberId : undefined);
  const exit = guided && params.view === 'exit' && params.memberId ? await getMemberWorkspace(actor, params.memberId) : null;
  return (
    <CustomerWorkspaceFrame {...shell}>
      {guided && <header className="workspace-dashboard-heading">
        <h1>{params.view === 'exit' ? label.customerMemberExitTitle : label.customerNomineesTitle}</h1>
        <p>{workspace.companyName} &middot; {workspace.activeBranch.name}</p>
      </header>}
      {exit && <section className="card workspace-panel member-status">
        <h2>{exit.name} · {exit.memberNumber}</h2>
        <dl className="workspace-kv-list">
          <div><dt>{label.memberOnboarding.shares}</dt><dd>{exit.netShareCount}</dd></div>
          <div><dt>{label.memberOnboarding.deposits}</dt><dd>{exit.totals.depositPrincipal ?? label.memberOnboarding.noAccounts}</dd></div>
          <div><dt>{label.memberOnboarding.loans}</dt><dd>{exit.totals.loanOutstanding ?? label.memberOnboarding.noAccounts}</dd></div>
          <div><dt>{label.customerLienLabel}</dt><dd>{exit.liens}</dd></div>
        </dl>
        {exit.exits.length > 0 && <ul className="member-records">{exit.exits.map((entry) => <li key={entry.id}>
          <strong>{entry.requestKey}</strong><small>{entry.createdAt.toISOString().slice(0, 10)}</small>
        </li>)}</ul>}
      </section>}
      <CustomerMembersClient        copy={label}
        language={language}
        activeBranchId={activeBranch}
        businessDate={workspace.businessDate}
        reviewerRole={access}
        shareTerms={data.shareTerms}
        candidateCustomers={guided ? [] : data.candidateCustomers}
        policyDecisions={data.policyDecisions}
        nominees={guided ? data.nominees.filter((item) => item.memberProfileId === params.memberId) : data.nominees}
        members={guided ? data.members.filter((item) => item.id === params.memberId) : data.members}
        focusedWorkflow={guided ? params.view === 'exit' ? 'governance' : 'nominees' : undefined}
        focusedMemberId={guided ? params.memberId : undefined}
      />
    </CustomerWorkspaceFrame>
  );
}
