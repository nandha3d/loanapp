import { notFound, redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { getDictionary } from '@/lib/i18n';
import { getNidhiEdition, isNidhiStaffScope, NIDHI_PRODUCT_NAME, NIDHI_WORKSPACE_PATH } from '@/lib/nidhi/edition';
import LoginForm from './LoginForm';

export default async function NidhiLoginPage() {
  const edition = getNidhiEdition();
  if (!edition) notFound();
  const sessionUser = (await auth())?.user;
  if (sessionUser?.id && isNidhiStaffScope(edition, sessionUser)) redirect(NIDHI_WORKSPACE_PATH);
  const dict = await getDictionary(edition.tenantId);

  return (
    <main className="login-wrapper nidhi-login">
      <section className="login-card" aria-labelledby="nidhi-login-title">
        <header className="nidhi-login-header">
          <h1 id="nidhi-login-title">{NIDHI_PRODUCT_NAME}</h1>
          <p>{dict.nidhi.readOnlySandbox}</p>
        </header>
        <LoginForm copy={dict.nidhi} />
      </section>
    </main>
  );
}
