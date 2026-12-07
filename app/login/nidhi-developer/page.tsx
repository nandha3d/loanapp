import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getDictionary } from '@/lib/i18n';
import { getNidhiEdition, NIDHI_DEVELOPER_CUSTOMERS_PATH, NIDHI_PRODUCT_NAME } from '@/lib/nidhi/edition';
import LoginForm from '@/app/nidhi/login/LoginForm';

export default async function NidhiDeveloperLogin() {
  await connection();
  const tenantId = process.env.NIDHI_CONTROL_PLANE_TENANT_ID;
  if (!tenantId || getNidhiEdition()) notFound();
  const dict = await getDictionary(tenantId);

  return (
    <main className="login-wrapper nidhi-login">
      <section className="login-card" aria-labelledby="nidhi-developer-title">
        <header className="nidhi-login-header">
          <p>{NIDHI_PRODUCT_NAME}</p>
          <h1 id="nidhi-developer-title">{dict.nidhiProvisioning.title}</h1>
        </header>
        <LoginForm
          copy={{ ...dict.nidhi, code: dict.nidhiProvisioning.authenticatorCode }}
          workspacePath={NIDHI_DEVELOPER_CUSTOMERS_PATH}
          requireAuthenticator
        />
      </section>
    </main>
  );
}
