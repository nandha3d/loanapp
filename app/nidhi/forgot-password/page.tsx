import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary } from '@/lib/i18n';
import {
  getNidhiEdition,
  NIDHI_LOGIN_PATH,
  NIDHI_PRODUCT_NAME,
  NIDHI_RESET_PASSWORD_PATH,
} from '@/lib/nidhi/edition';
import ForgotPasswordForm from './ForgotPasswordForm';

export default async function NidhiForgotPasswordPage() {
  const edition = getNidhiEdition();
  if (!edition) notFound();
  const dict = await getDictionary(edition.tenantId);

  return (
    <main className="login-wrapper nidhi-login">
      <section className="login-card" aria-labelledby="nidhi-forgot-title">
        <header className="nidhi-login-header">
          <h1 id="nidhi-forgot-title">{NIDHI_PRODUCT_NAME}</h1>
          <p>{dict.nidhi.forgotPasswordTitle}</p>
          <p>{dict.nidhi.forgotPasswordDesc}</p>
        </header>
        <ForgotPasswordForm copy={dict.nidhi} />
        <div className="nidhi-auth-links">
          <Link href={NIDHI_LOGIN_PATH}>{dict.nidhi.backToSignIn}</Link>
          <Link href={NIDHI_RESET_PASSWORD_PATH}>{dict.nidhi.resetPasswordLink}</Link>
        </div>
      </section>
    </main>
  );
}
