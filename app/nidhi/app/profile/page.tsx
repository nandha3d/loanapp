import { getNidhiOwnProfile } from '@/lib/nidhi/customerAdmin';
import { NIDHI_CUSTOMER_PROFILE_PATH } from '@/lib/nidhi/edition';
import CustomerWorkspaceFrame, {
  CustomerDeniedView,
  loadCustomerWorkspaceContext,
  type CustomerPreferences,
} from '../CustomerWorkspaceFrame';
import CustomerProfileClient from './CustomerProfileClient';
import CustomerAuthenticator from './CustomerAuthenticator';

export default async function NidhiCustomerProfilePage({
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
  const ownProfile = await getNidhiOwnProfile(result.staff);

  return (
    <CustomerWorkspaceFrame ctx={ctx} title={label.customerNavProfile} activePath={NIDHI_CUSTOMER_PROFILE_PATH}>
      <header className="workspace-dashboard-heading">
        <span className="badge badge-pending">{label.customerDemo}</span>
        <h1>{label.customerNavProfile}</h1>
        <p>{ownProfile.user.name} &middot; {workspace.activeBranch.name}</p>
      </header>
      <CustomerProfileClient
        copy={label}
        roleLabels={dict.roles}
        language={language}
        activeBranchId={workspace.activeBranch.id}
        profile={ownProfile}
      />
      {['admin', 'superadmin'].includes(ownProfile.user.role) && (
        <CustomerAuthenticator
          key={workspace.activeBranch.id}
          copy={label}
          settings={dict.settings}
          branchId={workspace.activeBranch.id}
          enabled={ownProfile.authenticatorEnabled}
        />
      )}
    </CustomerWorkspaceFrame>
  );
}
