import { notFound, redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { getDictionary } from '@/lib/i18n';
import { getNidhiCustomerProfile, getNidhiEdition, getNidhiWorkspaceLandingPath, isNidhiStaffScope, NIDHI_PRODUCT_NAME } from '@/lib/nidhi/edition';
import LoginForm from './LoginForm';

export default async function NidhiLoginPage() {
  const edition = getNidhiEdition();
  if (!edition) notFound();
  const workspacePath = getNidhiWorkspaceLandingPath();
  const sessionUser = (await auth())?.user;
  if (sessionUser?.id && isNidhiStaffScope(edition, sessionUser)) redirect(workspacePath);
  const dict = await getDictionary(edition.tenantId);

  return (
    <main className="login-wrapper nidhi-login">
      <section className="login-card" aria-labelledby="nidhi-login-title">
        <header className="nidhi-login-header">
          <h1 id="nidhi-login-title">{NIDHI_PRODUCT_NAME}</h1>
          <p>{getNidhiCustomerProfile()?.workspace === 'hosted_demo' ? dict.nidhi.hostedDemoBanner : getNidhiCustomerProfile() ? dict.nidhi.customerDemo : dict.nidhi.readOnlySandbox}</p>
        </header>
        <LoginForm copy={dict.nidhi} workspacePath={workspacePath} />
      </section>
    </main>
  );
}
