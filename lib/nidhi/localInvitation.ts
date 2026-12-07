import 'server-only';

import { getDictionary } from '@/lib/i18n';
import { getNidhiCustomerProfile } from './edition';
import { getLocalNidhiSmtpPort, localNidhiInvitationEmail, sendLocalNidhiInvitation } from './localInvitationDelivery';

export function getNidhiInvitationMailbox(email: string | null | undefined) {
  const profile = getNidhiCustomerProfile();
  if (!profile) throw new Error('NIDHI_ROUTE_DISABLED');
  return { profile, email: localNidhiInvitationEmail(email), port: getLocalNidhiSmtpPort() };
}

export async function deliverNidhiLocalInvitation(
  { profile, email, port }: ReturnType<typeof getNidhiInvitationMailbox>,
  invite: { username: string; inviteCode: string },
) {
  if (port === null) return false;
  try {
    const { nidhi: copy } = await getDictionary(profile.tenantId);
    return await sendLocalNidhiInvitation({ origin: profile.origin, email, port }, invite, copy);
  } catch {
    return false;
  }
}
