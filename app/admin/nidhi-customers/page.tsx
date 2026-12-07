import { randomUUID } from 'node:crypto';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { getDictionary } from '@/lib/i18n';
import { getProvisioningAccess, listProvisioningPlans, listProvisioningRequests } from '@/lib/nidhi/provisioning';
import { NIDHI_DEVELOPER_LOGIN_PATH, NIDHI_PRODUCT_NAME } from '@/lib/nidhi/edition';
import { saveDraft, validateDraft } from './actions';
import styles from './provisioning.module.css';

export default async function NidhiCustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ result?: string | string[] }>;
}) {
  const actor = await getProvisioningAccess();
  if (actor.kind === 'denied') notFound();
  const { nidhiProvisioning: copy } = await getDictionary(actor.tenantId);

  if (actor.kind === 'mfa') {
    return (
      <section className={`card ${styles.workspace}`}>
        <Link className={styles.developerHome} href="/admin">{copy.developerHome}</Link>
        <h1>{copy.title}</h1>
        <p>{copy.mfa}</p>
        <Link className="btn btn-primary" href={NIDHI_DEVELOPER_LOGIN_PATH}>{copy.reauthenticate}</Link>
      </section>
    );
  }

  const [requests, plans, query] = await Promise.all([
    listProvisioningRequests(actor),
    listProvisioningPlans(),
    searchParams,
  ]);
  const result = typeof query.result === 'string' && Object.hasOwn(copy.results, query.result)
    ? copy.results[query.result as keyof typeof copy.results] : null;

  return (
    <div className={styles.workspace}>
      <header className={styles.hero}>
        <Link className={styles.developerHome} href="/admin">{copy.developerHome}</Link>
        <p>{NIDHI_PRODUCT_NAME}</p>
        <h1>{copy.title}</h1>
        <p>{copy.intro}</p>
      </header>
      {result && <p role="status" className={styles.notice}>{result}</p>}

      <section className={`card ${styles.panel}`} aria-labelledby="provisioning-new">
        <h2 id="provisioning-new">{copy.newDraft}</h2>
        {plans.length === 0 ? <p>{copy.noPlans}</p> : (
          <form className={styles.form} action={saveDraft}>
            <input type="hidden" name="id" value={randomUUID()} />
            <label>{copy.legalName}<input name="legalName" className="form-control" required minLength={2} maxLength={160} /></label>
            <label>{copy.companyId}<input name="companyId" className="form-control" required maxLength={48} /></label>
            <label>{copy.slug}<input name="slug" className="form-control" required minLength={3} maxLength={40} /></label>
            <label>{copy.contact}<input name="contact" className="form-control" required type="email" maxLength={254} /></label>
            <div>
              <label htmlFor="provisioning-environment">{copy.environment}</label>
              <select id="provisioning-environment" name="environment" className="form-control" defaultValue="local_demo">
                <option value="local_demo">{copy.localDemo}</option>
                <option value="hosted_uat">{copy.hostedUat}</option>
              </select>
            </div>
            <div>
              <label htmlFor="provisioning-domain">{copy.domain}</label>
              <input id="provisioning-domain" name="domain" className="form-control" maxLength={253} aria-describedby="provisioning-domain-help" />
              <small id="provisioning-domain-help">{copy.domainHelp}</small>
            </div>
            <div>
              <label htmlFor="provisioning-plan">{copy.plan}</label>
              <select id="provisioning-plan" name="plan" className="form-control" required defaultValue="">
                <option value="" disabled>{copy.selectPlan}</option>
                {plans.map((plan) => <option key={plan.plan} value={plan.plan}>{plan.displayName}</option>)}
              </select>
            </div>
            <label>{copy.branches}<input name="branchCount" className="form-control" type="number" required min={1} max={9999} defaultValue={1} /></label>
            <button type="submit" className="btn btn-primary">{copy.saveDraft}</button>
          </form>
        )}
      </section>

      <section className={`card ${styles.panel}`} aria-labelledby="provisioning-requests">
        <h2 id="provisioning-requests">{copy.recentRequests}</h2>
        {requests.length === 0 && <p>{copy.empty}</p>}
        {requests.map((request) => (
          <details className={styles.request} key={request.id}>
            <summary>
              <strong>{request.legalName}</strong>
              <span>{request.state === 'resources_prepared' ? copy.resourcesPrepared :
                request.state === 'validated' ? copy.validated : copy.draft}</span>
            </summary>
            <dl>
              <div><dt>{copy.requestId}</dt><dd><code>{request.id}</code></dd></div>
              <div><dt>{copy.slug}</dt><dd>{request.slug}</dd></div>
              <div><dt>{copy.companyId}</dt><dd>{request.companyId}</dd></div>
              <div><dt>{copy.contact}</dt><dd>{request.contact}</dd></div>
              <div><dt>{copy.environment}</dt><dd>{request.environment === 'hosted_uat' ? copy.hostedUat : copy.localDemo}</dd></div>
              {request.domain && <div><dt>{copy.domain}</dt><dd>{request.domain}</dd></div>}
              <div><dt>{copy.plan}</dt><dd>{plans.find((plan) => plan.plan === request.plan)?.displayName ?? request.plan}</dd></div>
              <div><dt>{copy.branches}</dt><dd>{request.branchCount}</dd></div>
            </dl>
            {request.state === 'resources_prepared' && <p>{copy.adminInviteLocalOperator}</p>}
            {request.environment === 'hosted_uat' ? <p>{copy.results.hostedBlocked}</p> :
              request.state === 'draft' && (
                <form action={validateDraft}>
                  <input type="hidden" name="id" value={request.id} />
                  <button type="submit" className="btn btn-secondary">{copy.validateDraft}</button>
                </form>
              )}
          </details>
        ))}
      </section>
    </div>
  );
}
