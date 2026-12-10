import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { MEMBER_COOKIE_NAME } from '@/app/api/nidhi/member/route';
import { getDictionarySync } from '@/lib/i18n';
import {
  getNidhiCustomerProfile,
  NIDHI_MEMBER_PORTAL_LOGIN_PATH,
} from '@/lib/nidhi/edition';
import {
  getMemberPortalOverview,
  isMemberPortalSessionRevoked,
  verifyMemberPortalToken,
} from '@/lib/nidhi/memberPortal';
import MemberPortalClient from './MemberPortalClient';

export const dynamic = 'force-dynamic';

export default async function NidhiMemberPortalPage() {
  const profile = getNidhiCustomerProfile();
  if (!profile) redirect('/nidhi/login');

  const jar = await cookies();
  const raw = jar.get(MEMBER_COOKIE_NAME)?.value;
  const session = raw ? verifyMemberPortalToken(raw) : null;
  if (
    !session ||
    session.tenantId !== profile.tenantId ||
    (await isMemberPortalSessionRevoked(profile.tenantId, session.sessionId))
  ) {
    redirect(NIDHI_MEMBER_PORTAL_LOGIN_PATH);
  }

  const overview = await getMemberPortalOverview(profile.tenantId, session.memberProfileId);
  const dict = getDictionarySync('en');

  return (
    <main className="nidhi-customer-shell" data-demo="true">
      <div className="nidhi-customer-main">
        <MemberPortalClient copy={dict.nidhi} data={overview} />
      </div>
    </main>
  );
}
