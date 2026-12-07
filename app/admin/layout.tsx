import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { SessionProvider } from 'next-auth/react';
import Link from 'next/link';
import LogoutButton from '@/components/ui/LogoutButton';
import prisma from '@/lib/db';
import { countOpenDeletionRequests } from '@/lib/deletionRequests';
import { getDefaultTenantId } from '@/lib/tenant';
import { getSubscription, getTenantSubscriptionAccessState } from '@/lib/subscription';
import { getDictionary } from '@/lib/i18n';
import { isNidhiProvisioningDeveloper } from '@/lib/nidhi/provisioning';
import { NIDHI_DEVELOPER_CUSTOMERS_PATH } from '@/lib/nidhi/edition';

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  const userRole = (session?.user as { role?: string } | undefined)?.role;

  if (userRole !== 'superadmin' && userRole !== 'developer' && userRole !== 'admin') {
    redirect('/login');
  }

  if (userRole !== 'developer') {
    const tenantId = await getDefaultTenantId();
    const subscription = await getSubscription(tenantId);
    const access = getTenantSubscriptionAccessState(subscription);
    if (access.blocked) {
      redirect(`/portal/billing?reason=${encodeURIComponent(access.reason || 'payment_required')}`);
    }
  }

  const userName = session?.user?.name || (userRole === 'developer' ? 'Developer' : userRole === 'superadmin' ? 'Super Admin' : 'Branch Admin');
  const avatarInitials = userRole === 'developer' ? 'DEV' : userRole === 'superadmin' ? 'SA' : 'BA';
  const nidhiProvisioningLabel = isNidhiProvisioningDeveloper(session?.user)
    ? (await getDictionary(session.user.tenantId)).nidhiProvisioning.title
    : null;

  // Fetch counts for developer
  let pendingModuleRequestCount = 0;
  let pendingEnquiryCount = 0;
  let openDeletionCount = 0;
  if (userRole === 'developer') {
    pendingModuleRequestCount = await prisma.moduleRequest.count({ where: { status: 'pending' } });
    try {
      const res: any = await prisma.$queryRawUnsafe(`SELECT COUNT(*) as c FROM enquiries WHERE status = 'new'`);
      pendingEnquiryCount = Number(res[0]?.c || 0);
    } catch {
      pendingEnquiryCount = 0;
    }
    openDeletionCount = await countOpenDeletionRequests();
  }

  return (
    <SessionProvider session={session}>
      <div 
        className="app-layout"
        style={{ 
          '--primary': '#1A1A2E',
          '--primary-dark': '#0F0F1A',
          '--primary-light': '#EAEAFF',
          '--accent': '#E94560',
        } as React.CSSProperties}
      >
        <aside className="sidebar open" style={{ background: 'var(--primary)', color: '#fff' }}>
          <div className="sidebar-brand">
            <div style={{
              width: '36px', height: '36px', borderRadius: '10px',
              background: 'var(--accent)', display: 'flex',
              alignItems: 'center', justifyContent: 'center', flexShrink: 0,
            }}>
              <span className="material-icons-outlined" style={{ color: '#fff', fontSize: '20px' }}>admin_panel_settings</span>
            </div>
            <h2 style={{color:'#fff'}}>System<span>Admin</span></h2>
          </div>

          <nav className="sidebar-nav">
            <div className="nav-section">Management</div>
            {['superadmin', 'developer'].includes(userRole) && (
              <Link href="/admin/users" className="active">
                <span className="material-icons-outlined">people</span>
                Master Users
              </Link>
            )}
            {userRole === 'superadmin' && (
              <Link href="/admin/play-verification">
                <span className="material-icons-outlined">verified_user</span>
                Play Store Verification
              </Link>
            )}
            {userRole === 'admin' && (
              <Link href="/admin/team" className="active">
                <span className="material-icons-outlined">people</span>
                User Management
              </Link>
            )}
            {userRole === 'developer' && (
              <Link href="/admin/branches">
                <span className="material-icons-outlined">store</span>
                Branches
              </Link>
            )}

            {userRole === 'developer' && (
              <Link href="/admin/announcements">
                <span className="material-icons-outlined">campaign</span>
                Announcements
              </Link>
            )}

            {userRole === 'developer' && (
              <Link href="/admin/module-requests">
                <span className="material-icons-outlined">extension</span>
                Module Requests
                {pendingModuleRequestCount > 0 && (
                  <span style={{
                    marginLeft: 'auto',
                    background: 'var(--accent)',
                    color: '#fff',
                    borderRadius: '10px',
                    padding: '2px 8px',
                    fontSize: '0.7rem',
                    fontWeight: 600,
                    minWidth: '20px',
                    textAlign: 'center',
                  }}>
                    {pendingModuleRequestCount}
                  </span>
                )}
              </Link>
            )}

            {userRole === 'developer' && (
              <Link href="/admin/enquiries">
                <span className="material-icons-outlined">contact_phone</span>
                Enquiries
                {pendingEnquiryCount > 0 && (
                  <span style={{
                    marginLeft: 'auto',
                    background: 'var(--accent)',
                    color: '#fff',
                    borderRadius: '10px',
                    padding: '2px 8px',
                    fontSize: '0.7rem',
                    fontWeight: 600,
                    minWidth: '20px',
                    textAlign: 'center',
                  }}>
                    {pendingEnquiryCount}
                  </span>
                )}
              </Link>
            )}
            {userRole === 'developer' && (
              <Link href="/admin/deletion-requests">
                <span className="material-icons-outlined">person_remove</span>
                Deletion Requests
                {openDeletionCount > 0 && (
                  <span style={{
                    marginLeft: 'auto',
                    background: 'var(--danger)',
                    color: '#fff',
                    borderRadius: '10px',
                    padding: '2px 8px',
                    fontSize: '0.7rem',
                    fontWeight: 600,
                    minWidth: '20px',
                    textAlign: 'center',
                  }}>
                    {openDeletionCount}
                  </span>
                )}
              </Link>
            )}
            {nidhiProvisioningLabel && (
              <Link href={NIDHI_DEVELOPER_CUSTOMERS_PATH}>
                <span className="material-icons-outlined" aria-hidden="true">business</span>
                {nidhiProvisioningLabel}
              </Link>
            )}
            {/* Fix 12: Billing link visible only for developer */}
            {userRole === 'developer' && (
              <Link href="/admin/billing">
                <span className="material-icons-outlined">receipt_long</span>
                Billing
              </Link>
            )}
            {userRole === 'developer' && (
              <Link href="/admin/billing/pricing">
                <span className="material-icons-outlined">payments</span>
                Pricing Settings
              </Link>
            )}
            {userRole === 'developer' && (
              <Link href="/admin/settings/payment">
                <span className="material-icons-outlined">payment</span>
                Payment Settings
              </Link>
            )}
            {userRole === 'developer' && (
              <Link href="/admin/affiliates">
                <span className="material-icons-outlined">handshake</span>
                Affiliate Program
              </Link>
            )}
            {userRole === 'developer' && (
              <Link href="/admin/settings">
                <span className="material-icons-outlined">settings</span>
                Settings
              </Link>
            )}
          </nav>

          <div className="sidebar-footer">
            <div className="user-info">
              <div className="avatar" style={{background:'var(--accent)'}}>{avatarInitials}</div>
              <div>
                <div className="user-name" style={{color:'#fff'}}>{userName}</div>
                <div className="user-role" style={{color:'rgba(255,255,255,0.6)', textTransform: 'capitalize'}}>{userRole === 'admin' ? 'Branch Admin' : userRole}</div>
              </div>
            </div>
            {userRole !== 'developer' && (
              <Link href="/portal" style={{
                display: 'flex', alignItems: 'center', gap: '6px',
                padding: '8px 12px', margin: '8px 12px 0',
                borderRadius: 'var(--radius-sm)', fontSize: '.78rem',
                color: 'rgba(255,255,255,.7)', background: 'rgba(255,255,255,.08)',
                textDecoration: 'none',
              }}>
                <span className="material-icons-outlined" style={{ fontSize: '16px' }}>arrow_back</span>
                Back to Portal
              </Link>
            )}
          </div>
        </aside>

        <main className="main-content">
          <header className="topbar">
            <div className="topbar-search">
              {/* Optional Search */}
            </div>
            <div className="topbar-actions" style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
              {/* Notification bell for developer */}
              {userRole === 'developer' && pendingModuleRequestCount > 0 && (
                <Link href="/admin/module-requests" style={{ position: 'relative', color: 'var(--text)', textDecoration: 'none' }}>
                  <span className="material-icons-outlined" style={{ fontSize: '22px' }}>notifications</span>
                  <span style={{
                    position: 'absolute', top: '-4px', right: '-6px',
                    background: '#E94560', color: '#fff',
                    borderRadius: '50%', width: '18px', height: '18px',
                    fontSize: '0.65rem', fontWeight: 700,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    {pendingModuleRequestCount}
                  </span>
                </Link>
              )}
              <LogoutButton />
              <div className="user-profile">
                <div className="avatar">{avatarInitials}</div>
              </div>
            </div>
          </header>
          <div className="page-content fade-up">
            {children}
          </div>
        </main>
      </div>
    </SessionProvider>
  );
}
