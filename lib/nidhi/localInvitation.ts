import 'server-only';

import nodemailer from 'nodemailer';
import { escapeHtml } from '@/lib/escapeHtml';
import { getDictionary } from '@/lib/i18n';
import { getNidhiCustomerProfile, NIDHI_PRODUCT_NAME, NIDHI_RESET_PASSWORD_PATH } from './edition';

const syntheticEmail = /^[a-z0-9][a-z0-9._+-]*@synthetic\.(?:test|local)$/i;

export function getNidhiInvitationMailbox(email: string | null | undefined) {
  const profile = getNidhiCustomerProfile();
  const port = Number(process.env.NIDHI_CUSTOMER_MAILPIT_SMTP_PORT);
  if (!profile) throw new Error('NIDHI_ROUTE_DISABLED');
  if (!email || !syntheticEmail.test(email)) throw new Error('NIDHI_LOCAL_INVITATION_EMAIL_REQUIRED');
  return { profile, email, port: Number.isInteger(port) && port > 0 && port <= 65535 ? port : null };
}

export async function deliverNidhiLocalInvitation(
  { profile, email, port }: ReturnType<typeof getNidhiInvitationMailbox>,
  invite: { username: string; inviteCode: string },
) {
  if (port === null) return false;
  const mail = nodemailer.createTransport({
    host: '127.0.0.1',
    port,
    secure: false,
    ignoreTLS: true,
    connectionTimeout: 3_000,
    greetingTimeout: 3_000,
    socketTimeout: 5_000,
  });
  try {
    const { nidhi: copy } = await getDictionary(profile.tenantId);
    const resetUrl = new URL(NIDHI_RESET_PASSWORD_PATH, profile.origin);
    resetUrl.searchParams.set('identifier', invite.username);
    const delivery = await mail.sendMail({
      from: 'nidhi@synthetic.test',
      to: email,
      subject: `${NIDHI_PRODUCT_NAME} · ${copy.customerInvitationMailSubject}`,
      html: `<p>${escapeHtml(copy.resetPasswordDesc)}</p><p>${escapeHtml(copy.recoveryCodeLabel)}: <strong>${escapeHtml(invite.inviteCode)}</strong></p><p><a href="${escapeHtml(resetUrl)}">${escapeHtml(copy.resetPasswordTitle)}</a></p>`,
    });
    return delivery.accepted.length === 1;
  } catch {
    return false;
  } finally {
    mail.close();
  }
}
