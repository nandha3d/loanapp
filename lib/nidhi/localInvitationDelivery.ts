import nodemailer from 'nodemailer';
import { escapeHtml } from '@/lib/escapeHtml';
import type { en } from '@/i18n/en';
import { NIDHI_PRODUCT_NAME, NIDHI_RESET_PASSWORD_PATH } from './edition';

const syntheticEmail = /^[a-z0-9][a-z0-9._+-]*@synthetic\.(?:test|local)$/i;

export function localNidhiInvitationEmail(email: string | null | undefined) {
  if (!email || !syntheticEmail.test(email)) throw new Error('NIDHI_LOCAL_INVITATION_EMAIL_REQUIRED');
  return email;
}

export function getLocalNidhiSmtpPort() {
  const port = Number(process.env.NIDHI_CUSTOMER_MAILPIT_SMTP_PORT);
  return Number.isInteger(port) && port > 0 && port <= 65535 ? port : null;
}

export async function sendLocalNidhiInvitation(
  { origin, email, port }: { origin: string; email: string; port: number },
  invite: { username: string; inviteCode: string },
  copy: typeof en.nidhi,
) {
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
    const resetUrl = new URL(NIDHI_RESET_PASSWORD_PATH, origin);
    resetUrl.searchParams.set('identifier', invite.username);
    const delivery = await mail.sendMail({
      from: 'nidhi@synthetic.test',
      to: localNidhiInvitationEmail(email),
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
