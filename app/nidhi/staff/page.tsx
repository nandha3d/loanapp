import { notFound, redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { getDictionary } from '@/lib/i18n';
import {
  getNidhiEdition,
  isNidhiStaffScope,
  NIDHI_LOGIN_PATH,
  NIDHI_PRODUCT_NAME,
  NIDHI_STAFF_PATH,
} from '@/lib/nidhi/edition';
import { resolveNidhiAuthorityRole } from '@/lib/nidhi/authority';
import { listNidhiStaffWorkspace } from '@/lib/nidhi/staffAdmin';
import NidhiNav from '../NidhiNav';
import SignOutButton from '../SignOutButton';
import StaffWork from './StaffWork';

export default async function NidhiStaffPage() {
  const edition = getNidhiEdition();
  if (!edition || process.env.NODE_ENV === 'production') notFound();
  const session = await auth();
  const user = session?.user;
  if (!user?.id || !isNidhiStaffScope(edition, user)) redirect(NIDHI_LOGIN_PATH);
  if (user.role !== 'superadmin') notFound();

  const [reviewer, dict, workspace] = await Promise.all([
    resolveNidhiAuthorityRole({ tenantId: user.tenantId, branchId: user.branchId, userId: user.id }),
    getDictionary(edition.tenantId),
    listNidhiStaffWorkspace({
      tenantId: user.tenantId,
      appType: user.appType,
      role: user.role,
      userId: user.id,
    }),
  ]);

  return (
    <main className="nidhi-workspace app-layout--microlending">
      <header className="nidhi-hero">
        <div>
          <h1>{NIDHI_PRODUCT_NAME}</h1>
          <p>{dict.nidhi.staffManagement}</p>
        </div>
        <SignOutButton label={dict.nidhi.signOut} error={dict.nidhi.readError} />
      </header>
      <NidhiNav
        currentPath={NIDHI_STAFF_PATH}
        reviewer={reviewer}
        role={user.role}
        copy={dict.nidhi}
        branchId={user.branchId}
      />

      <StaffWork
        copy={dict.nidhi}
        branches={workspace.branches}
        staff={workspace.staff.map((s) => ({
          id: s.id,
          username: s.username,
          name: s.name,
          role: s.role,
          branchId: s.branchId,
          status: s.status,
        }))}
        authorityGrants={workspace.authorityGrants}
      />

      <section className="card nidhi-policy-list" aria-labelledby="nidhi-staff-table-title">
        <div className="card-header">
          <h2 id="nidhi-staff-table-title">{dict.nidhi.staffManagement}</h2>
        </div>
        <p className="nidhi-empty">{dict.nidhi.staffAdminDesc}</p>
        <div className="table-wrapper">
          <table className="nidhi-table">
            <thead>
              <tr>
                <th scope="col">{dict.nidhi.fullNameLabel}</th>
                <th scope="col">{dict.nidhi.username}</th>
                <th scope="col">{dict.nidhi.roleLabel}</th>
                <th scope="col">{dict.nidhi.branch}</th>
                <th scope="col">{dict.nidhi.reviewerTag}</th>
                <th scope="col">{dict.nidhi.statusLabel}</th>
              </tr>
            </thead>
            <tbody>
              {workspace.staff.map((member) => (
                <tr key={member.id}>
                  <td data-label={dict.nidhi.fullNameLabel}>{member.name}</td>
                  <td data-label={dict.nidhi.username}>{member.username}</td>
                  <td data-label={dict.nidhi.roleLabel}>{member.role}</td>
                  <td data-label={dict.nidhi.branch}>{member.branchLabel}</td>
                  <td data-label={dict.nidhi.reviewerTag}>{member.reviewerTag ?? '-'}</td>
                  <td data-label={dict.nidhi.statusLabel}>{member.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
