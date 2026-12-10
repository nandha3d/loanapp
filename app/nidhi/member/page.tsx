import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getDictionary } from '@/lib/i18n';
import { isNidhiCustomerWorkspaceEnabled } from '@/lib/features';
import {
  getNidhiCustomerProfile,
  NIDHI_MEMBER_PORTAL_LOGIN_PATH,
} from '@/lib/nidhi/edition';
import { getMemberPortalOverview } from '@/lib/nidhi/memberPortal';
import { MEMBER_COOKIE_NAME, resolveMemberPortalSession } from '@/lib/nidhi/memberPortalAuth';
import { memberSandboxPaymentsEnabled } from '@/lib/nidhi/memberPortalPayments';
import MemberPortalClient from './MemberPortalClient';

export const dynamic = 'force-dynamic';

export default async function NidhiMemberPortalPage() {
  const profile = getNidhiCustomerProfile();
  if (!profile || !await isNidhiCustomerWorkspaceEnabled(profile.tenantId)) redirect('/nidhi/login');

  const jar = await cookies();
  const session = await resolveMemberPortalSession(profile.tenantId, jar.get(MEMBER_COOKIE_NAME)?.value);
  if (!session) redirect(NIDHI_MEMBER_PORTAL_LOGIN_PATH);

  const overview = await getMemberPortalOverview(profile.tenantId, session.memberProfileId);
  const dict = await getDictionary(profile.tenantId);
  const readOnly = profile.workspace === 'hosted_demo' && profile.demoMode === 'read_only';
  const paymentsAllowed = !readOnly && await memberSandboxPaymentsEnabled(profile.tenantId);

  return (
    <main className="nidhi-customer-shell" data-demo="true">
      <div className="nidhi-customer-main">
        <MemberPortalClient copy={dict.nidhi} data={overview} readOnly={readOnly} paymentsAllowed={paymentsAllowed} />
      </div>
    </main>
  );
}
