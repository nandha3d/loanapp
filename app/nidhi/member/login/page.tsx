import { redirect } from 'next/navigation';
import { getDictionarySync } from '@/lib/i18n';
import { getNidhiCustomerProfile } from '@/lib/nidhi/edition';
import MemberLoginForm from './MemberLoginForm';

export const dynamic = 'force-dynamic';

export default async function NidhiMemberLoginPage() {
  const profile = getNidhiCustomerProfile();
  if (!profile) redirect('/nidhi/login');

  const dict = getDictionarySync('en');

  return (
    <main className="nidhi-customer-shell" data-demo="true">
      <div className="nidhi-customer-main">
        <section className="card workspace-panel">
          <div className="card-header">
            <h1>{dict.nidhi.memberPortalTitle}</h1>
          </div>
          <p className="workspace-muted">{dict.nidhi.memberPortalSubtitle}</p>
          <MemberLoginForm copy={dict.nidhi} />
        </section>
      </div>
    </main>
  );
}
