import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getCurrentLanguage, getDictionarySync } from '@/lib/i18n';
import { resolveNidhiAuthorityRole } from '@/lib/nidhi/authority';
import { getNidhiEdition, NIDHI_POLICY_PATH, NIDHI_WORKSPACE_PATH } from '@/lib/nidhi/edition';
import { listSandboxPolicyVersions } from '@/lib/nidhi/policyStore';
import { getNidhiWebPolicyActor } from '@/lib/nidhi/webPolicyActor';
import NidhiNav from '../NidhiNav';
import ApprovePolicyForm from './ApprovePolicyForm';

export default async function NidhiPolicyPage() {
  const edition = getNidhiEdition();
  const actor = await getNidhiWebPolicyActor();
  if (!edition || !actor) notFound();
  const language = await getCurrentLanguage(edition.tenantId);
  const dict = getDictionarySync(language);
  const [versions, reviewer] = await Promise.all([
    listSandboxPolicyVersions(actor),
    resolveNidhiAuthorityRole({
      tenantId: actor.tenantId,
      branchId: actor.branchId,
      userId: actor.userId,
    }),
  ]);
  const canApprove = reviewer === 'checker';
  const dates = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: 'Asia/Kolkata' });

  return (
    <main className="nidhi-workspace">
      <header className="nidhi-hero">
        <div>
          <h1>{dict.nidhi.policyReview}</h1>
          <p>{dict.nidhi.syntheticPolicy}</p>
        </div>
        <Link href={NIDHI_WORKSPACE_PATH} className="btn btn-secondary">{dict.nidhi.workspace}</Link>
      </header>
      <NidhiNav currentPath={NIDHI_POLICY_PATH} reviewer={reviewer} role={actor.role} copy={dict.nidhi} branchId={actor.branchId} />
      <section className="card nidhi-policy-list">
        {versions.length === 0 && <p className="nidhi-empty">{dict.nidhi.noPolicyVersions}</p>}
        {versions.map((version) => {
          const sources = Array.isArray(version.sourceRegister) ? version.sourceRegister : [];
          return (
            <article key={version.id} className="nidhi-policy-item">
              <div>
                <h2>{version.versionCode}</h2>
                <p>{dates.formatRange(version.appliesFrom, version.appliesUntil)}</p>
                {sources.length > 0 && <ul>
                  {sources.map((source) => {
                    if (!source || typeof source !== 'object' || Array.isArray(source) ||
                        typeof source.url !== 'string' || !source.url.startsWith('https://') ||
                        typeof source.section !== 'string' || typeof source.ruleId !== 'string') return null;
                    return <li key={source.ruleId}><a href={source.url} rel="noreferrer">{source.section}</a></li>;
                  })}
                </ul>}
              </div>
              <div>
                <p>{version.approval ? dict.nidhi.policyApproved : dict.nidhi.policyPending}</p>
                {canApprove && !version.approval && version.appliesUntil > new Date() &&
                  <ApprovePolicyForm versionId={version.id} canonicalDigest={version.canonicalDigest} copy={dict.nidhi} />}
              </div>
            </article>
          );
        })}
      </section>
    </main>
  );
}
