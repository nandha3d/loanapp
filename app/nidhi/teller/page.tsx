import { notFound, redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { formatBusinessDate } from '@/lib/businessTime';
import prisma from '@/lib/db';
import { getDictionary } from '@/lib/i18n';
import {
  getNidhiEdition,
  isNidhiStaffScope,
  NIDHI_APP_TYPE,
  NIDHI_LOGIN_PATH,
  NIDHI_PRODUCT_NAME,
  NIDHI_TELLER_PATH,
} from '@/lib/nidhi/edition';
import { resolveNidhiAuthorityRole } from '@/lib/nidhi/authority';
import SignOutButton from '../SignOutButton';
import NidhiNav from '../NidhiNav';
import TellerWork from './TellerWork';

export default async function NidhiTellerPage() {
  const edition = getNidhiEdition();
  if (!edition) notFound();
  const session = await auth();
  const user = session?.user;
  if (!user?.id || !isNidhiStaffScope(edition, user) || !user.branchId) redirect(NIDHI_LOGIN_PATH);

  const dict = await getDictionary(edition.tenantId);
  const reviewer = await resolveNidhiAuthorityRole({
    tenantId: user.tenantId,
    branchId: user.branchId,
    userId: user.id,
  });
  const today = formatBusinessDate(new Date());

  const [sessions, cheques] = await Promise.all([
    prisma.nidhiTellerSession.findMany({
      where: { tenantId: user.tenantId, appType: NIDHI_APP_TYPE, branchId: user.branchId },
      orderBy: { businessDate: 'desc' },
      take: 20,
    }),
    prisma.nidhiChequeInstrument.findMany({
      where: { tenantId: user.tenantId, appType: NIDHI_APP_TYPE, branchId: user.branchId },
      orderBy: { createdAt: 'desc' },
      take: 25,
    }),
  ]);

  return (
    <main className="nidhi-workspace app-layout--microlending">
      <header className="nidhi-hero">
        <div>
          <h1>{NIDHI_PRODUCT_NAME}</h1>
          <p>{dict.nidhi.tellerWorkbench}</p>
        </div>
        <SignOutButton label={dict.nidhi.signOut} error={dict.nidhi.readError} />
      </header>
      <NidhiNav currentPath={NIDHI_TELLER_PATH} reviewer={reviewer} role={user.role} copy={dict.nidhi} branchId={user.branchId} />

      {reviewer && (
        <TellerWork reviewer={reviewer} branchId={user.branchId} today={today} copy={dict.nidhi} />
      )}

      <section className="card" aria-labelledby="nidhi-teller-sessions-title">
        <div className="card-header">
          <h2 id="nidhi-teller-sessions-title">{dict.nidhi.tellerWorkbench}</h2>
        </div>
        <div className="table-wrapper">
          <table className="nidhi-table">
            <thead>
              <tr>
                <th scope="col">{dict.nidhi.opsValueDate}</th>
                <th scope="col">{dict.nidhi.tellerBalance}</th>
                <th scope="col">{dict.loansList.principal}</th>
                <th scope="col">{dict.customerProfile.status}</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => (
                <tr key={s.id}>
                  <td data-label={dict.nidhi.opsValueDate}>{s.businessDate.toISOString().slice(0, 10)}</td>
                  <td data-label={dict.nidhi.tellerBalance}>{s.derivedExpectedClosing.toFixed(2)}</td>
                  <td data-label={dict.loansList.principal}>{s.countedClosing?.toFixed(2) ?? '-'}</td>
                  <td data-label={dict.customerProfile.status}>{s.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card" aria-labelledby="nidhi-cheques-title">
        <div className="card-header">
          <h2 id="nidhi-cheques-title">{dict.nidhi.chequeNumber}</h2>
        </div>
        <div className="table-wrapper">
          <table className="nidhi-table">
            <thead>
              <tr>
                <th scope="col">{dict.nidhi.chequeNumber}</th>
                <th scope="col">{dict.loansList.principal}</th>
                <th scope="col">{dict.customerProfile.status}</th>
              </tr>
            </thead>
            <tbody>
              {cheques.map((c) => (
                <tr key={c.id}>
                  <td data-label={dict.nidhi.chequeNumber}>{c.chequeNumber}</td>
                  <td data-label={dict.loansList.principal}>{c.amount.toFixed(2)}</td>
                  <td data-label={dict.customerProfile.status}>{c.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
