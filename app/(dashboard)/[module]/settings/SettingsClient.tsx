'use client';

import { compressFormDataImages } from '@/lib/imageCompression';
import { useState } from 'react';
import { saveSystemSettings, saveFeatureFlags, savePenaltySettings, createRoute, deleteRoute, createLoanPackage, updateLoanPackage, deleteLoanPackage, assignAgentToRoute, removeAgentFromRoute, setPrimaryAgent, generate2faSecret, verifyAndEnable2fa, disable2fa, saveCompanyMfaPolicyAction, saveStaffMfaOverrideAction, importCustomers, importCollections, saveUpiQrCode, saveNotificationSettings, saveBureauSettings, saveThemeSettings, saveNotificationTemplate, createTenantBranch, updateTenantBranch, toggleBranchStatus, saveCustomRole, deleteCustomRole, saveCustomerRouteModeAction, saveChitApprovalPolicyAction, toggleUserChitApprovalAction } from './actions';
import { getStaffMfaOverride, resolveEffectiveStaffMfaRequired, type StaffMfaOverride, type StaffMfaPolicy } from '@/lib/mfaPolicy';
import {
  ALL_STAFF_PERMISSION_KEYS,
  DEFAULT_ROLE_TEMPLATES,
  EMPTY_STAFF_PERMISSIONS,
  STAFF_PERMISSION_META,
  parseStaffPermissions,
  type StaffPermissionKey,
  type StaffPermissions,
} from '@/lib/staffPermissions';
import ElementPrivilegeSelector from '@/components/settings/ElementPrivilegeSelector';
import { THEME_PRESETS, THEME_SETTING_KEY } from '@/lib/themes';
import Modal from '@/components/Modal';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { manageBranchAgent, setBranchAgentStatus } from '../../../admin/actions';
import { customerRouteSettingKey, isLendingAppType, normalizeSettingsTab, resolveCustomerRouteMode, type CustomerRouteMode } from '@/lib/moduleCapabilities';
import { MODULE_LABELS, normalizeModuleList, type ModuleKey } from '@/types/modules';
import { TEMPLATE_PLACEHOLDER_KEYS } from '@/lib/notify/templateRenderer';

export default function SettingsClient({
  routes, packages, users, settings, currencySymbol, dict, currentUser, subscription, bureauCredential,
  viewerRole, appType, branchAgents = [], manageBranchId = null, manageBranchName = null, goldMaster = null, goldConfig = null,
  chitTypeSettings = null, notificationTemplates = [], branches = [], customRoles = [], planMaxBranches = 1, mfaPolicy = null
}: {
  routes: any[], packages: any[], users: any[], settings: Record<string, string>, currencySymbol: string, dict: any, currentUser: any, subscription: any, bureauCredential: any,
  viewerRole?: string, appType?: string, branchAgents?: any[], manageBranchId?: string | null, manageBranchName?: string | null, goldMaster?: any, goldConfig?: any,
  chitTypeSettings?: any, notificationTemplates?: any[], branches?: any[], customRoles?: any[], planMaxBranches?: number, mfaPolicy?: StaffMfaPolicy | null
}) {
  const d = dict.settings;
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const modulePrefix = pathname.split('/')[1] || 'microlending';
  const effAppType = appType || modulePrefix;
  const isLendingModule = isLendingAppType(effAppType);
  const [customerRouteMode, setCustomerRouteMode] = useState<CustomerRouteMode>(() =>
    resolveCustomerRouteMode(effAppType, settings[customerRouteSettingKey(effAppType)]),
  );
  const [routeModeSaving, setRouteModeSaving] = useState(false);
  // Tab survives reloads via ?tab= (history.replaceState avoids a server round-trip).
  const [activeTab, setActiveTabState] = useState(() => normalizeSettingsTab(
    effAppType,
    searchParams.get('tab'),
    subscription || {},
  ));
  const [selectedEvent, setSelectedEvent] = useState('payment_received');
  const [selectedLang, setSelectedLang] = useState('en');
  const setActiveTab = (tab: string) => {
    setActiveTabState(tab);
    const params = new URLSearchParams(window.location.search);
    params.set('tab', tab);
    window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}`);
  };
  const [loading, setLoading] = useState(false);

  // Branch management state (Branches tab)
  const [branchModal, setBranchModal] = useState<{
    id?: string;
    name: string;
    code: string;
    phone: string;
    address: string;
    status: string;
    enabledModules: string[];
  } | null>(null);
  const [branchLoading, setBranchLoading] = useState(false);
  const [branchError, setBranchError] = useState<string | null>(null);

  const tenantModules: ModuleKey[] = normalizeModuleList(subscription?.enabledModules);
  const activeBranchCount = (branches || []).filter((b: any) => b.status === 'active').length;
  const isBranchLimitReached = planMaxBranches > 0 && activeBranchCount >= planMaxBranches;

  const submitBranch = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!branchModal?.name?.trim()) {
      setBranchError('Branch name is required');
      return;
    }
    setBranchLoading(true);
    setBranchError(null);

    const fd = new FormData(e.currentTarget);
    if (branchModal.id) fd.set('id', branchModal.id);
    (branchModal.enabledModules || []).forEach((m) => fd.append('enabledModules', m));

    const res = branchModal.id ? await updateTenantBranch(fd) : await createTenantBranch(fd);
    setBranchLoading(false);

    if (res.success) {
      setBranchModal(null);
      router.refresh();
    } else {
      setBranchError(res.error || 'Failed to save branch');
    }
  };

  // Scoped agent management (Users tab)
  const canManageAgents = viewerRole === 'admin' || viewerRole === 'superadmin' || viewerRole === 'developer';
  const isSuperadminOrDev = viewerRole === 'superadmin' || viewerRole === 'developer';
  const restrictedChitApprovalKeys: StaffPermissionKey[] = isSuperadminOrDev
    ? []
    : ['canApproveSecurity', 'canReleasePayout'];
  const [chitApprovalPolicy, setChitApprovalPolicy] = useState({
    adminCanApproveSecurity: settings.chit_admin_approve_security === '1',
    adminCanReleasePayout: settings.chit_admin_release_payout === '1',
  });
  const handleSaveChitApprovalPolicy = async (next: {
    adminCanApproveSecurity: boolean;
    adminCanReleasePayout: boolean;
  }) => {
    const res = await saveChitApprovalPolicyAction(next);
    if (res?.success) {
      setChitApprovalPolicy(next);
      router.refresh();
    }
    return res;
  };
  const handleToggleUserChitApproval = async (input: {
    userId: string;
    permissionKey: 'canApproveSecurity' | 'canReleasePayout';
    enabled: boolean;
  }) => {
    const res = await toggleUserChitApprovalAction(input);
    if (res?.success) {
      router.refresh();
    }
    return res;
  };
  const [agentModal, setAgentModal] = useState<{
    id?: string;
    name: string;
    username: string;
    phone: string;
    email?: string | null;
    status: string;
    aadharNumber?: string | null;
    dob?: string | null;
    experience?: string | null;
    age?: number | null;
    bypassLoanApproval?: boolean;
    bypassCustomerApproval?: boolean;
    autoReleaseFloat?: boolean;
    feeConfirmationMandatory?: boolean;
    customRoleId?: string;
    customRoleName?: string;
    staffPermissions?: StaffPermissions;
  } | null>(null);
  const [agentBusy, setAgentBusy] = useState(false);

  const [roleModal, setRoleModal] = useState<{
    id?: string;
    name: string;
    description: string;
    permissions: StaffPermissions;
  } | null>(null);
  const [roleBusy, setRoleBusy] = useState(false);

  const submitCustomRole = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!roleModal) return;
    setRoleBusy(true);
    const fd = new FormData();
    if (roleModal.id) fd.set('id', roleModal.id);
    fd.set('appType', effAppType);
    fd.set('name', roleModal.name);
    fd.set('description', roleModal.description);
    fd.set('permissionsJson', JSON.stringify(roleModal.permissions));
    const res = await saveCustomRole(fd);
    setRoleBusy(false);
    if (res?.success) {
      setRoleModal(null);
      router.refresh();
    } else {
      alert(res?.error || 'Failed to save custom role');
    }
  };

  const quickSeedPresetRole = async (tpl: (typeof DEFAULT_ROLE_TEMPLATES)[number]) => {
    setRoleBusy(true);
    const fd = new FormData();
    fd.set('appType', effAppType);
    fd.set('name', tpl.name);
    fd.set('description', tpl.description);
    fd.set('permissionsJson', JSON.stringify(parseStaffPermissions(tpl.permissions)));
    const res = await saveCustomRole(fd);
    setRoleBusy(false);
    if (res?.success) router.refresh();
    else alert(res?.error || 'Failed to add role preset');
  };

  const removeCustomRole = async (roleId: string, roleName: string) => {
    if (!confirm(`Delete custom role "${roleName}"? Assigned staff will keep their custom name and permissions snapshot.`)) return;
    const res = await deleteCustomRole(roleId, effAppType);
    if (res?.success) router.refresh();
    else alert(res?.error || 'Failed to delete custom role');
  };

  const submitAgent = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAgentBusy(true);
    const fd = new FormData(e.currentTarget);
    fd.set('appType', effAppType);
    if (manageBranchId) fd.set('branchId', manageBranchId);
    if (agentModal?.id) fd.set('id', agentModal.id);
    fd.set('customRoleId', agentModal?.customRoleId || '');
    fd.set('customRoleName', agentModal?.customRoleName || '');
    fd.set('staffPermissionsJson', JSON.stringify(agentModal?.staffPermissions || EMPTY_STAFF_PERMISSIONS));
    const res = await manageBranchAgent(fd);
    setAgentBusy(false);
    if (res?.success) { setAgentModal(null); router.refresh(); }
    else alert(res?.error || d.saveAgentFailed);
  };

  const toggleAgent = async (id: string, current: string) => {
    const next = current === 'active' ? 'inactive' : 'active';
    const res = await setBranchAgentStatus(id, next, effAppType);
    if (res?.success) router.refresh();
    else alert(res?.error || d.updateStatusFailed);
  };

  // Modals state
  const [isRouteModalOpen, setIsRouteModalOpen] = useState(false);
  const [isPackageModalOpen, setIsPackageModalOpen] = useState(false);
  const [routeAgentModal, setRouteAgentModal] = useState<{ routeId: string; routeName: string; agents: any[] } | null>(null);
  const [raAgentId, setRaAgentId] = useState('');
  const [editingPrimaryRouteId, setEditingPrimaryRouteId] = useState<string | null>(null);
  const [packageDeductionType, setPackageDeductionType] = useState<'fixed' | 'percentage'>('fixed');
  // SET-06: the package being edited (null = create).
  const [editingPackage, setEditingPackage] = useState<any>(null);

  // Theme state
  const [activeTheme, setActiveTheme] = useState(settings[THEME_SETTING_KEY] || 'default');
  const [themeBusy, setThemeBusy] = useState(false);
  const applyTheme = async (key: string) => {
    if (themeBusy || key === activeTheme) return;
    setThemeBusy(true);
    const res = await saveThemeSettings(key);
    setThemeBusy(false);
    if (res?.success) {
      setActiveTheme(key);
      // Recolour immediately — don't wait for the layout RSC round-trip.
      const preset = THEME_PRESETS.find((t) => t.key === key);
      const wrapper = document.querySelector('.app-layout') as HTMLElement | null;
      if (wrapper) {
        if (preset) {
          wrapper.style.setProperty('--primary', preset.primary);
          wrapper.style.setProperty('--primary-dark', preset.primaryDark);
          wrapper.style.setProperty('--primary-light', preset.primaryLight);
          wrapper.style.setProperty('--accent', preset.accent);
        } else {
          // Default → let the server-rendered per-module colours win again.
          wrapper.style.removeProperty('--primary');
          wrapper.style.removeProperty('--primary-dark');
          wrapper.style.removeProperty('--primary-light');
          wrapper.style.removeProperty('--accent');
        }
      }
      router.refresh();
    } else {
      alert(res?.error || d.saveThemeFailed);
    }
  };

  // 2FA state
  const [is2faModalOpen, setIs2faModalOpen] = useState(false);
  const [mfaPolicyState, setMfaPolicyState] = useState<StaffMfaPolicy>(() => mfaPolicy ?? {
    companyEnabled: true,
    staffOverrides: {},
    updatedAt: null,
    updatedByUserId: null,
  });
  const [mfaSaving, setMfaSaving] = useState(false);
  const [qrCode, setQrCode] = useState('');
  const [tempSecret, setTempSecret] = useState('');
  const [setupToken, setSetupToken] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [isEnabling, setIsEnabling] = useState(false);

  const showToast = (msg: string) => {
    alert(msg); 
  };

  const handleSystemSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    await saveSystemSettings(new FormData(e.currentTarget));
    setLoading(false);
    showToast(d.systemSaved);
  };

  const handleFeaturesSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    const res = await saveFeatureFlags(new FormData(e.currentTarget));
    setLoading(false);
    showToast(res?.success ? d.featuresUpdated : res?.error || d.updateFeaturesFailed);
  };

  const handlePenaltySubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    await savePenaltySettings(new FormData(e.currentTarget));
    setLoading(false);
    showToast(d.penaltySaved);
  };

  return (
    <div className="card">
      <div className="tabs">
        <div className={`tab ${activeTab === 'routes' ? 'active' : ''}`} onClick={() => setActiveTab('routes')}>{d.tabRoutes}</div>
        {isLendingModule && (
          <>
            <div className={`tab ${activeTab === 'penalty' ? 'active' : ''}`} onClick={() => setActiveTab('penalty')}>{d.tabPenalty}</div>
            <div className={`tab ${activeTab === 'packages' ? 'active' : ''}`} onClick={() => setActiveTab('packages')}>{d.tabPackages}</div>
          </>
        )}
        {effAppType === 'goldloan' && (
          <div className={`tab ${activeTab === 'goldmaster' ? 'active' : ''}`} onClick={() => setActiveTab('goldmaster')}>{d.tabGoldMaster}</div>
        )}
        {effAppType === 'chitfunds' && (
          <div className={`tab ${activeTab === 'chittypes' ? 'active' : ''}`} onClick={() => setActiveTab('chittypes')}>{d.tabChitTypes}</div>
        )}
        <div className={`tab ${activeTab === 'payment' ? 'active' : ''}`} onClick={() => setActiveTab('payment')}>{d.tabPayment}</div>
        <div className={`tab ${activeTab === 'integrations' ? 'active' : ''}`} onClick={() => setActiveTab('integrations')}>{d.tabIntegrations}</div>
        {subscription?.whatsappSmsEnabled && (
          <div className={`tab ${activeTab === 'notifications' ? 'active' : ''}`} onClick={() => setActiveTab('notifications')}>{d.tabNotifications}</div>
        )}
        <div className={`tab ${activeTab === 'bulk' ? 'active' : ''}`} onClick={() => setActiveTab('bulk')}>{d.tabBulk}</div>
        {isLendingModule && subscription?.bureauEnabled && (
          <div className={`tab ${activeTab === 'bureau' ? 'active' : ''}`} onClick={() => setActiveTab('bureau')}>{d.tabBureau}</div>
        )}
        {isLendingModule && subscription?.npaEnabled && (
          <div className={`tab ${activeTab === 'npa' ? 'active' : ''}`} onClick={() => setActiveTab('npa')}>{d.tabNpa}</div>
        )}
        {currentUser?.role === 'developer' && (
          <div className={`tab ${activeTab === 'system' ? 'active' : ''}`} onClick={() => setActiveTab('system')}>{d.tabSystem}</div>
        )}
        {(viewerRole === 'superadmin' || viewerRole === 'developer') && (
          <div className={`tab ${activeTab === 'features' ? 'active' : ''}`} onClick={() => setActiveTab('features')}>{d.featuresTitle}</div>
        )}
        {(viewerRole === 'superadmin' || viewerRole === 'developer') && (
          <div className={`tab ${activeTab === 'theme' ? 'active' : ''}`} onClick={() => setActiveTab('theme')}>{d.tabTheme}</div>
        )}
        {(viewerRole === 'superadmin' || viewerRole === 'developer') && (
          <div className={`tab ${activeTab === 'branches' ? 'active' : ''}`} onClick={() => setActiveTab('branches')}>{d.tabBranches}</div>
        )}
        {currentUser?.role === 'superadmin' && (
          <div className={`tab ${activeTab === 'data' ? 'active' : ''}`} style={{color: 'var(--danger)'}} onClick={() => setActiveTab('data')}>{d.tabData}</div>
        )}
        {canManageAgents && (
          <div className={`tab ${activeTab === 'users' ? 'active' : ''}`} onClick={() => setActiveTab('users')}>{d.tabAgents}</div>
        )}
        <div className={`tab ${activeTab === 'security' ? 'active' : ''}`} onClick={() => setActiveTab('security')}>{d.tabSecurity}</div>
      </div>

      {/* Integrations Tab */}
      <div className={`tab-content ${activeTab === 'integrations' ? 'active' : ''}`}>
        <div className="card-header">
          <div>
            <h3>{d.integrationsTitle}</h3>
            <p style={{ fontSize: '.82rem', color: 'var(--text-secondary)', margin: '4px 0 0' }}>
              {d.integrationsDesc}
            </p>
          </div>
          <Link href={`/${effAppType}/settings/integrations`} className="btn btn-primary btn-sm">
            <span className="material-icons-outlined" style={{ fontSize: '16px' }}>hub</span>
            Open Integrations
          </Link>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
          {[
            ...(effAppType !== 'chitfunds'
              ? [['account_balance', 'e-NACH Auto-Debit', 'Mandate timing, retries, and Razorpay readiness']]
              : []),
            ['payments', 'Razorpay Gateway', 'Tenant-owned payment links and webhook setup'],
            ['sms', 'MSG91 Notifications', 'SMS and WhatsApp API credentials'],
            ...(effAppType !== 'chitfunds'
              ? [['assignment_ind', 'KYC and Bureau', 'Digio KYC and credit bureau connection status']]
              : []),
          ].map(([icon, title, body]) => (
            <div key={title} className="card" style={{ padding: 16, boxShadow: 'none', border: '1px solid var(--border)' }}>
              <span className="material-icons-outlined" style={{ color: 'var(--primary)', fontSize: 22 }}>{icon}</span>
              <h4 style={{ margin: '8px 0 4px' }}>{title}</h4>
              <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '.82rem' }}>{body}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Users (Staff Management, Role Settings & Element-Level Privileges) Tab */}
      {canManageAgents && (
      <div className={`tab-content ${activeTab === 'users' ? 'active' : ''}`}>
        <div
          style={{
            backgroundColor: '#EEF2F6',
            border: '1px solid #CBD5E1',
            borderRadius: '16px',
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
          }}
        >
          {/* Top Banner: Staff Management & Role Access Control */}
          <div
            style={{
              background: 'linear-gradient(135deg, var(--primary-dark) 0%, var(--primary) 100%)',
              color: '#FFFFFF',
              borderRadius: '14px',
              padding: '18px 20px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '14px',
              boxShadow: '0 8px 24px -8px var(--primary-glow, rgba(15, 23, 42, 0.25))',
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span className="material-icons-outlined" style={{ fontSize: '22px' }}>manage_accounts</span>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: '#FFFFFF' }}>
                  Staff Management &amp; Role Access Control
                </h3>
                {manageBranchName && (
                  <span
                    style={{
                      padding: '3px 10px',
                      borderRadius: '999px',
                      backgroundColor: 'rgba(255,255,255,0.18)',
                      color: '#FFFFFF',
                      fontSize: '.74rem',
                      fontWeight: 600,
                    }}
                  >
                    {manageBranchName} · {effAppType}
                  </span>
                )}
              </div>
              <p style={{ margin: '5px 0 0', fontSize: '.82rem', color: 'rgba(255,255,255,0.86)' }}>
                Assign staff &amp; foreman roles with element-level toggle switches for every portal page, auction control, payment proof, and report.
              </p>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '10px' }}>
                <span style={{ padding: '3px 10px', borderRadius: '999px', background: 'rgba(255,255,255,0.15)', fontSize: '.74rem', fontWeight: 600 }}>
                  {branchAgents.length} Staff Members
                </span>
                <span style={{ padding: '3px 10px', borderRadius: '999px', background: 'rgba(255,255,255,0.15)', fontSize: '.74rem', fontWeight: 600 }}>
                  {customRoles.length} Custom Roles
                </span>
                <span style={{ padding: '3px 10px', borderRadius: '999px', background: 'rgba(255,255,255,0.15)', fontSize: '.74rem', fontWeight: 600 }}>
                  {ALL_STAFF_PERMISSION_KEYS.length} Controllable Elements
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                type="button"
                className="btn btn-sm"
                style={{
                  backgroundColor: 'rgba(255,255,255,0.16)',
                  color: '#FFFFFF',
                  border: '1px solid rgba(255,255,255,0.34)',
                  fontWeight: 600,
                }}
                onClick={() =>
                  setRoleModal({
                    name: '',
                    description: '',
                    permissions: parseStaffPermissions(DEFAULT_ROLE_TEMPLATES[2].permissions),
                  })
                }
              >
                <span className="material-icons-outlined" style={{ fontSize: '16px' }}>tune</span>
                Role Settings
              </button>
              {manageBranchId && (
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{
                    backgroundColor: '#FFFFFF',
                    color: 'var(--primary-dark)',
                    border: 'none',
                    fontWeight: 700,
                    boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                  }}
                  onClick={() =>
                    setAgentModal({
                      name: '',
                      username: '',
                      phone: '',
                      email: '',
                      status: 'active',
                      aadharNumber: '',
                      dob: '',
                      experience: '',
                      age: null,
                      bypassLoanApproval: false,
                      bypassCustomerApproval: false,
                      autoReleaseFloat: false,
                      feeConfirmationMandatory: false,
                      customRoleId: '',
                      customRoleName: '',
                      staffPermissions: { ...EMPTY_STAFF_PERMISSIONS },
                    })
                  }
                >
                  <span className="material-icons-outlined" style={{ fontSize: '16px' }}>person_add</span>
                  {d.addAgent}
                </button>
              )}
            </div>
          </div>

          {/* Role Settings & Templates Card */}
          <div
            style={{
              backgroundColor: '#FFFFFF',
              border: '1px solid #DCE3EC',
              borderRadius: '14px',
              padding: '16px',
              boxShadow: '0 2px 10px rgba(15, 23, 42, 0.04)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px', paddingBottom: '10px', borderBottom: '1px solid #EEF2F6' }}>
              <div>
                <h4 style={{ margin: 0, fontSize: '.96rem', fontWeight: 700, color: '#0F172A', display: 'flex', alignItems: 'center', gap: '7px' }}>
                  <span className="material-icons-outlined" style={{ fontSize: '19px', color: 'var(--primary)' }}>badge</span>
                  Role Settings &amp; Privilege Templates
                </h4>
                <p style={{ margin: '3px 0 0', fontSize: '.76rem', color: '#64748B' }}>
                  Use instant presets or create custom roles (Head Foreman, Co-Foreman, Chit Staff, Accounts Staff) and toggle every UI element they can access.
                </p>
              </div>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {DEFAULT_ROLE_TEMPLATES.slice(0, 4).map((tpl) => {
                  const alreadyExists = customRoles.some((cr: any) => cr.name.toLowerCase() === tpl.name.toLowerCase());
                  return (
                    <button
                      key={tpl.key}
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={roleBusy || alreadyExists}
                      onClick={() => quickSeedPresetRole(tpl)}
                      style={{
                        fontSize: '.74rem',
                        backgroundColor: alreadyExists ? '#F1F5F9' : '#FFFFFF',
                        borderColor: '#CBD5E1',
                        opacity: alreadyExists ? 0.65 : 1,
                      }}
                      title={alreadyExists ? 'Role already added below' : `Quick-add ${tpl.name} preset`}
                    >
                      {alreadyExists ? `✓ ${tpl.name}` : `+ ${tpl.name}`}
                    </button>
                  );
                })}
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() =>
                    setRoleModal({
                      name: '',
                      description: '',
                      permissions: { ...EMPTY_STAFF_PERMISSIONS, canAccessForemanPortal: true, canViewChits: true },
                    })
                  }
                >
                  <span className="material-icons-outlined" style={{ fontSize: '15px' }}>add</span> Create Custom Role
                </button>
              </div>
            </div>

            {customRoles.length === 0 ? (
              <div
                style={{
                  padding: '14px 16px',
                  borderRadius: '10px',
                  backgroundColor: '#F8FAFC',
                  border: '1px dashed #CBD5E1',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '10px',
                  fontSize: '.8rem',
                  color: '#475569',
                }}
              >
                <span>No custom roles created yet. Click any preset above (like <strong>+ Head Foreman</strong>) or create your own role with custom element privileges.</span>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: '10px' }}>
                {customRoles.map((cr: any) => {
                  const parsed = parseStaffPermissions(cr.permissionsJson);
                  const activeList = STAFF_PERMISSION_META.filter((m) => parsed[m.key]);
                  return (
                    <div
                      key={cr.id}
                      style={{
                        padding: '12px 14px',
                        borderRadius: '11px',
                        border: '1px solid #CBD5E1',
                        backgroundColor: '#F8FAFC',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: '8px',
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                          <strong style={{ fontSize: '.88rem', color: '#0F172A' }}>{cr.name}</strong>
                          <span className="badge badge-info" style={{ fontSize: '.7rem' }}>{cr._count?.users ?? 0} staff</span>
                        </div>
                        {cr.description && (
                          <p style={{ margin: '4px 0 0', fontSize: '.74rem', color: '#64748B', lineHeight: 1.35 }}>{cr.description}</p>
                        )}
                        <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', marginTop: '8px' }}>
                          {activeList.slice(0, 3).map((pm) => (
                            <span
                              key={pm.key}
                              style={{
                                fontSize: '.68rem',
                                padding: '2px 7px',
                                borderRadius: '999px',
                                backgroundColor: 'var(--primary-light)',
                                color: 'var(--primary-dark)',
                                fontWeight: 600,
                              }}
                            >
                              {pm.label}
                            </span>
                          ))}
                          {activeList.length > 3 && (
                            <span style={{ fontSize: '.68rem', padding: '2px 7px', borderRadius: '999px', backgroundColor: '#E2E8F0', color: '#334155', fontWeight: 600 }}>
                              +{activeList.length - 3} more
                            </span>
                          )}
                        </div>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '8px', borderTop: '1px solid #E2E8F0' }}>
                        <span style={{ fontSize: '.73rem', fontWeight: 600, color: '#475569' }}>
                          {activeList.length} / {ALL_STAFF_PERMISSION_KEYS.length} elements
                        </span>
                        <div style={{ display: 'flex', gap: '5px' }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '3px 9px', fontSize: '.72rem', backgroundColor: '#FFFFFF' }}
                            onClick={() =>
                              setRoleModal({
                                id: cr.id,
                                name: cr.name,
                                description: cr.description || '',
                                permissions: parsed,
                              })
                            }
                          >
                            Edit Privileges
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ padding: '3px 8px', fontSize: '.72rem', color: 'var(--danger)' }}
                            onClick={() => removeCustomRole(cr.id, cr.name)}
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Staff Directory Card */}
          <div
            style={{
              backgroundColor: '#FFFFFF',
              border: '1px solid #DCE3EC',
              borderRadius: '14px',
              padding: '16px',
              boxShadow: '0 2px 10px rgba(15, 23, 42, 0.04)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px', paddingBottom: '10px', borderBottom: '1px solid #EEF2F6' }}>
              <div>
                <h4 style={{ margin: 0, fontSize: '.96rem', fontWeight: 700, color: '#0F172A', display: 'flex', alignItems: 'center', gap: '7px' }}>
                  <span className="material-icons-outlined" style={{ fontSize: '19px', color: 'var(--primary)' }}>groups</span>
                  Staff Directory ({branchAgents.length})
                </h4>
                <p style={{ margin: '2px 0 0', fontSize: '.76rem', color: '#64748B' }}>
                  {manageBranchName ? <>{d.branchWord} <strong>{manageBranchName}</strong> · {effAppType} {d.moduleWord}</> : d.noBranchAvailable}
                </p>
              </div>
              {manageBranchId && (
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() =>
                    setAgentModal({
                      name: '',
                      username: '',
                      phone: '',
                      email: '',
                      status: 'active',
                      aadharNumber: '',
                      dob: '',
                      experience: '',
                      age: null,
                      bypassLoanApproval: false,
                      bypassCustomerApproval: false,
                      autoReleaseFloat: false,
                      feeConfirmationMandatory: false,
                      customRoleId: '',
                      customRoleName: '',
                      staffPermissions: { ...EMPTY_STAFF_PERMISSIONS },
                    })
                  }
                >
                  <span className="material-icons-outlined" style={{ fontSize: '15px' }}>add</span> {d.addAgent}
                </button>
              )}
            </div>

            {!manageBranchId ? (
              <p style={{ padding: '16px', color: 'var(--text-secondary)' }}>{d.noBranchAssigned}</p>
            ) : branchAgents.length === 0 ? (
              <div
                style={{
                  padding: '28px 18px',
                  borderRadius: '12px',
                  backgroundColor: '#F8FAFC',
                  border: '1px dashed #CBD5E1',
                  textAlign: 'center',
                }}
              >
                <span className="material-icons-outlined" style={{ fontSize: '36px', color: 'var(--primary)' }}>badge</span>
                <p style={{ margin: '8px 0 12px', fontSize: '.86rem', fontWeight: 600, color: '#334155' }}>
                  {d.noAgentsYet}
                </p>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() =>
                    setAgentModal({
                      name: '',
                      username: '',
                      phone: '',
                      email: '',
                      status: 'active',
                      aadharNumber: '',
                      dob: '',
                      experience: '',
                      age: null,
                      bypassLoanApproval: false,
                      bypassCustomerApproval: false,
                      autoReleaseFloat: false,
                      feeConfirmationMandatory: false,
                      customRoleId: '',
                      customRoleName: '',
                      staffPermissions: parseStaffPermissions(DEFAULT_ROLE_TEMPLATES[2].permissions),
                    })
                  }
                >
                  <span className="material-icons-outlined" style={{ fontSize: '15px' }}>person_add</span> {d.addAgent}
                </button>
              </div>
            ) : (
              <div className="table-wrapper">
                <table>
                  <thead>
                    <tr>
                      <th>{d.agentName}</th>
                      <th>Role / Designation</th>
                      <th>{d.username}</th>
                      <th>{d.phone}</th>
                      <th>{d.permissions}</th>
                      <th>{d.status}</th>
                      <th style={{ textAlign: 'right' }}>{d.actions}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {branchAgents.map((a: any) => {
                      const resolvedRoleLabel = a.customRoleName || a.customRole?.name || 'Staff (Standard)';
                      const resolvedPerms = parseStaffPermissions(a.staffPermissions || a.customRole?.permissionsJson);
                      const activePerms = STAFF_PERMISSION_META.filter((m) => resolvedPerms[m.key]);
                      return (
                        <tr key={a.id}>
                          <td style={{ fontWeight: 600, color: '#0F172A' }}>{a.name}</td>
                          <td><span className="badge badge-info" style={{ fontSize: '11px' }}>{resolvedRoleLabel}</span></td>
                          <td><code>{a.username}</code></td>
                          <td>{a.phone}</td>
                          <td>
                            <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', alignItems: 'center' }}>
                              {activePerms.length > 0 && (
                                <span
                                  className="badge"
                                  style={{ background: 'var(--primary-light)', color: 'var(--primary-dark)', fontSize: '11px', fontWeight: 700, padding: '2px 8px' }}
                                >
                                  {activePerms.length}/{ALL_STAFF_PERMISSION_KEYS.length} elements
                                </span>
                              )}
                              {activePerms.slice(0, 3).map((pm) => (
                                <span key={pm.key} className="badge" style={{ background: '#ECFDF5', color: '#047857', fontSize: '10px', padding: '2px 7px' }} title={pm.description}>
                                  {pm.label}
                                </span>
                              ))}
                              {activePerms.length > 3 && (
                                <span style={{ fontSize: '.7rem', color: '#64748B', fontWeight: 600 }}>+{activePerms.length - 3} more</span>
                              )}
                              {a.bypassCustomerApproval && (
                                <span className="badge badge-info" style={{ fontSize: '10px', padding: '2px 8px' }} title={d.bypassCustomerApproval}>{d.badgeAutoCustomer}</span>
                              )}
                              {effAppType !== 'chitfunds' && a.bypassLoanApproval && (
                                <span className="badge badge-pending" style={{ fontSize: '10px', padding: '2px 8px' }} title={d.bypassLoanApproval}>{d.badgeAutoLoan}</span>
                              )}
                              {effAppType !== 'chitfunds' && a.autoReleaseFloat && (
                                <span className="badge" style={{ background: '#F3E8FF', color: '#7C3AED', fontSize: '10px', padding: '2px 8px' }} title={d.autoReleaseFloat}>{d.badgeAutoDisburse}</span>
                              )}
                              {effAppType !== 'chitfunds' && a.feeConfirmationMandatory && (
                                <span className="badge" style={{ background: '#FEF3C7', color: '#D97706', fontSize: '10px', padding: '2px 8px' }} title={d.feeConfirmationMandatory}>{d.badgeFeeConfirm}</span>
                              )}
                              {activePerms.length === 0 && !a.bypassCustomerApproval && (effAppType === 'chitfunds' || (!a.bypassLoanApproval && !a.autoReleaseFloat && !a.feeConfirmationMandatory)) && (
                                <span style={{ color: 'var(--text-light)', fontSize: '.75rem' }}>{d.badgeStandard}</span>
                              )}
                            </div>
                          </td>
                          <td><span className={`badge ${a.status === 'active' ? 'badge-success' : 'badge-danger'}`}>{a.status}</span></td>
                          <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                            <button
                              className="btn btn-secondary btn-sm"
                              style={{ marginRight: '6px', backgroundColor: '#FFFFFF', padding: '4px 10px' }}
                              onClick={() =>
                                setAgentModal({
                                  id: a.id,
                                  name: a.name,
                                  username: a.username,
                                  phone: a.phone,
                                  email: a.email || '',
                                  status: a.status,
                                  aadharNumber: a.aadharNumber || '',
                                  dob: a.dob ? new Date(a.dob).toISOString().split('T')[0] : '',
                                  experience: a.experience || '',
                                  age: a.age || null,
                                  bypassLoanApproval: !!a.bypassLoanApproval,
                                  bypassCustomerApproval: !!a.bypassCustomerApproval,
                                  autoReleaseFloat: !!a.autoReleaseFloat,
                                  feeConfirmationMandatory: !!a.feeConfirmationMandatory,
                                  customRoleId: a.customRoleId || '',
                                  customRoleName: a.customRoleName || a.customRole?.name || '',
                                  staffPermissions: resolvedPerms,
                                })
                              }
                            >
                              Privileges &amp; {d.edit}
                            </button>
                            <button className="btn btn-ghost btn-sm" onClick={() => toggleAgent(a.id, a.status)} style={{ color: a.status === 'active' ? 'var(--danger)' : 'var(--success)' }}>
                              {a.status === 'active' ? d.deactivate : d.activate}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
      )}

      <Modal isOpen={!!roleModal} onClose={() => setRoleModal(null)} title={roleModal?.id ? 'Role Settings & Element Privileges' : 'Create Custom Staff Role'} maxWidth="780px">
        {roleModal && (
          <form onSubmit={submitCustomRole}>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '12px', alignItems: 'center' }}>
              <span style={{ fontSize: '.76rem', color: '#475569', fontWeight: 600 }}>Quick Presets:</span>
              {DEFAULT_ROLE_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.key}
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: '.74rem', padding: '4px 10px', backgroundColor: '#FFFFFF' }}
                  onClick={() => setRoleModal((prev) => prev ? {
                    ...prev,
                    name: tpl.name,
                    description: tpl.description,
                    permissions: parseStaffPermissions(tpl.permissions),
                  } : prev)}
                >
                  {tpl.name}
                </button>
              ))}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Role Name *</label>
                <input
                  className="form-control"
                  value={roleModal.name}
                  onChange={(e) => setRoleModal({ ...roleModal, name: e.target.value })}
                  placeholder="e.g. Head Foreman, Co-Foreman, Chit Staff"
                  required
                />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Description</label>
                <input
                  className="form-control"
                  value={roleModal.description}
                  onChange={(e) => setRoleModal({ ...roleModal, description: e.target.value })}
                  placeholder="Optional summary of responsibilities"
                />
              </div>
            </div>
            <div style={{ marginBottom: '16px' }}>
              <ElementPrivilegeSelector
                value={roleModal.permissions}
                onChange={(nextPerms) => setRoleModal({ ...roleModal, permissions: nextPerms })}
                restrictedKeys={restrictedChitApprovalKeys}
                restrictedHint="Superadmin only"
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" className="btn btn-ghost" onClick={() => setRoleModal(null)}>{d.cancel}</button>
              <button type="submit" className="btn btn-primary" disabled={roleBusy}>{roleBusy ? d.saving : d.save}</button>
            </div>
          </form>
        )}
      </Modal>

      <Modal isOpen={!!agentModal} onClose={() => setAgentModal(null)} title={agentModal?.id ? d.editAgent : d.addAgent} maxWidth="780px">
        <form onSubmit={submitAgent}>
          <div className="form-group">
            <label className="form-label">{d.agentName}</label>
            <input name="name" className="form-control" defaultValue={agentModal?.name || ''} required />
          </div>
          <div className="form-group">
            <label className="form-label">{d.username}</label>
            <input name="username" className="form-control" defaultValue={agentModal?.username || ''} required autoComplete="off" />
          </div>
          <div className="form-group">
            <label className="form-label">{d.phone}</label>
            <input name="phone" className="form-control" defaultValue={agentModal?.phone || ''} required />
          </div>
          <div className="form-group">
            <label className="form-label">{d.emailLabel}</label>
            <input name="email" type="email" className="form-control" defaultValue={agentModal?.email || ''} placeholder={d.optional} />
          </div>
          <div className="form-group">
            <label className="form-label">{agentModal?.id ? d.newPasswordBlank : d.password}</label>
            <input name="password" type="password" className="form-control" autoComplete="new-password" {...(agentModal?.id ? {} : { required: true })} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div className="form-group">
              <label className="form-label">{d.aadhaarNumber}</label>
              <input name="aadharNumber" className="form-control" defaultValue={agentModal?.aadharNumber || ''} placeholder={d.optional} />
            </div>
            <div className="form-group">
              <label className="form-label">{d.dateOfBirth}</label>
              <input name="dob" type="date" className="form-control" defaultValue={agentModal?.dob || ''} />
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div className="form-group">
              <label className="form-label">{d.experience}</label>
              <input name="experience" className="form-control" defaultValue={agentModal?.experience || ''} placeholder={d.experiencePlaceholder} />
            </div>
            <div className="form-group">
              <label className="form-label">{d.age}</label>
              <input name="age" type="number" className="form-control" defaultValue={agentModal?.age || ''} placeholder={d.optional} />
            </div>
          </div>
          <div style={{ marginTop: '16px', borderTop: '1px solid var(--border)', paddingTop: '16px', marginBottom: '16px' }}>
            <h4 style={{ fontSize: '.9rem', fontWeight: 600, marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--primary-dark)' }}>
              <span className="material-icons-outlined" style={{ fontSize: '18px' }}>admin_panel_settings</span>
              {d.agentPermissionsTitle}
            </h4>

            {/* Role Customization & Foreman / Staff Designation */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '12px', padding: '10px', borderRadius: '8px', background: 'var(--bg-hover, #f8fafc)', border: '1px solid var(--border)' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" style={{ fontSize: '.78rem' }}>Role Template / Preset</label>
                <select
                  className="form-control"
                  value={agentModal?.customRoleId || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!val) {
                      setAgentModal((prev) => prev ? { ...prev, customRoleId: '', staffPermissions: { ...EMPTY_STAFF_PERMISSIONS } } : prev);
                      return;
                    }
                    if (val.startsWith('preset:')) {
                      const key = val.slice('preset:'.length);
                      const tpl = DEFAULT_ROLE_TEMPLATES.find((t) => t.key === key);
                      if (tpl) {
                        setAgentModal((prev) => prev ? {
                          ...prev,
                          customRoleId: '',
                          customRoleName: tpl.name,
                          staffPermissions: parseStaffPermissions(tpl.permissions),
                        } : prev);
                      }
                      return;
                    }
                    const cr = customRoles.find((r: any) => r.id === val);
                    if (cr) {
                      setAgentModal((prev) => prev ? {
                        ...prev,
                        customRoleId: cr.id,
                        customRoleName: cr.name,
                        staffPermissions: parseStaffPermissions(cr.permissionsJson),
                      } : prev);
                    }
                  }}
                >
                  <option value="">— Standard Collection Agent —</option>
                  {customRoles.map((cr: any) => (
                    <option key={cr.id} value={cr.id}>{cr.name} (Custom Role)</option>
                  ))}
                  {DEFAULT_ROLE_TEMPLATES.map((tpl) => (
                    <option key={tpl.key} value={`preset:${tpl.key}`}>{tpl.name} (Preset)</option>
                  ))}
                </select>
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" style={{ fontSize: '.78rem' }}>Display Designation / Role Title</label>
                <input
                  type="text"
                  className="form-control"
                  value={agentModal?.customRoleName || ''}
                  onChange={(e) => setAgentModal((prev) => prev ? { ...prev, customRoleName: e.target.value } : prev)}
                  placeholder="e.g. Foreman, Co-Foreman, Chit Staff"
                />
              </div>
            </div>

            <div style={{ marginBottom: '14px' }}>
              <ElementPrivilegeSelector
                value={agentModal?.staffPermissions || EMPTY_STAFF_PERMISSIONS}
                onChange={(nextPerms) =>
                  setAgentModal((prev) => (prev ? { ...prev, staffPermissions: nextPerms } : prev))
                }
                title="Individual Staff Element Privileges"
                subtitle="Fine-tune individual pages, chit controls, live room actions, and reports for this login."
                restrictedKeys={restrictedChitApprovalKeys}
                restrictedHint="Superadmin only"
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', cursor: 'pointer' }}>
                <input 
                  type="checkbox" 
                  name="bypassCustomerApproval" 
                  value="true" 
                  defaultChecked={!!agentModal?.bypassCustomerApproval} 
                  style={{ marginTop: '3px' }}
                />
                <div>
                  <strong style={{ fontSize: '.85rem', display: 'block' }}>{d.bypassCustomerApproval}</strong>
                  <span style={{ fontSize: '.75rem', color: 'var(--text-light)' }}>{d.bypassCustomerApprovalDesc}</span>
                </div>
              </label>

              {effAppType !== 'chitfunds' && (
                <>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', cursor: 'pointer' }}>
                    <input 
                      type="checkbox" 
                      name="bypassLoanApproval" 
                      value="true" 
                      defaultChecked={!!agentModal?.bypassLoanApproval} 
                      style={{ marginTop: '3px' }}
                    />
                    <div>
                      <strong style={{ fontSize: '.85rem', display: 'block' }}>{d.bypassLoanApproval}</strong>
                      <span style={{ fontSize: '.75rem', color: 'var(--text-light)' }}>{d.bypassLoanApprovalDesc}</span>
                    </div>
                  </label>

                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', cursor: 'pointer' }}>
                    <input 
                      type="checkbox" 
                      name="autoReleaseFloat" 
                      value="true" 
                      defaultChecked={!!agentModal?.autoReleaseFloat} 
                      style={{ marginTop: '3px' }}
                    />
                    <div>
                      <strong style={{ fontSize: '.85rem', display: 'block' }}>{d.autoReleaseFloat}</strong>
                      <span style={{ fontSize: '.75rem', color: 'var(--text-light)' }}>{d.autoReleaseFloatDesc}</span>
                    </div>
                  </label>

                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', cursor: 'pointer' }}>
                    <input 
                      type="checkbox" 
                      name="feeConfirmationMandatory" 
                      value="true" 
                      defaultChecked={!!agentModal?.feeConfirmationMandatory} 
                      style={{ marginTop: '3px' }}
                    />
                    <div>
                      <strong style={{ fontSize: '.85rem', display: 'block' }}>{d.feeConfirmationMandatory}</strong>
                      <span style={{ fontSize: '.75rem', color: 'var(--text-light)' }}>{d.feeConfirmationMandatoryDesc}</span>
                    </div>
                  </label>
                </>
              )}
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">{d.status}</label>
            <select name="status" className="form-control" defaultValue={agentModal?.status || 'active'}>
              <option value="active">{d.activeStatus}</option>
              <option value="inactive">{d.inactiveStatus}</option>
            </select>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
            <button type="button" className="btn btn-ghost" onClick={() => setAgentModal(null)}>{d.cancel}</button>
            <button type="submit" className="btn btn-primary" disabled={agentBusy}>{agentBusy ? d.saving : agentModal?.id ? d.save : d.createAgent}</button>
          </div>
        </form>
      </Modal>

      {/* Branches Tab */}
      {(viewerRole === 'superadmin' || viewerRole === 'developer') && (
        <div className={`tab-content ${activeTab === 'branches' ? 'active' : ''}`}>
          <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <h3>🏢 {d.branchesTitle}</h3>
              <p style={{ fontSize: '.78rem', color: 'var(--text-secondary)', margin: '2px 0 0' }}>
                {d.branchesDesc}
              </p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span
                className="badge"
                style={{
                  background: isBranchLimitReached ? '#FEE2E2' : '#E0E7FF',
                  color: isBranchLimitReached ? '#DC2626' : '#4338CA',
                  padding: '6px 12px',
                  fontWeight: 600,
                  fontSize: '0.8rem',
                }}
              >
                {planMaxBranches > 0 ? `${activeBranchCount} / ${planMaxBranches} Branches Used` : `${activeBranchCount} Branches (Unlimited)`}
              </span>
              {isBranchLimitReached ? (
                <Link href={`/${effAppType}/subscription`} className="btn btn-secondary btn-sm">
                  Upgrade Plan
                </Link>
              ) : (
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    setBranchError(null);
                    setBranchModal({
                      name: '',
                      code: '',
                      phone: '',
                      address: '',
                      status: 'active',
                      enabledModules: tenantModules.length > 0 ? tenantModules : ['microlending'],
                    });
                  }}
                >
                  <span className="material-icons-outlined" style={{ fontSize: '14px' }}>add</span> {d.addBranch}
                </button>
              )}
            </div>
          </div>

          {isBranchLimitReached && (
            <div style={{ background: '#FEF3C7', color: '#92400E', padding: '10px 16px', borderRadius: '8px', margin: '0 0 16px', fontSize: '0.85rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
              <span>⚠️ {d.branchLimitReached}</span>
              <Link href={`/${effAppType}/subscription`} style={{ color: '#92400E', fontWeight: 600, textDecoration: 'underline' }}>
                View Plans
              </Link>
            </div>
          )}

          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>{d.branchName}</th>
                  <th>{d.branchCode}</th>
                  <th>{d.branchPhone}</th>
                  <th>{d.branchModules}</th>
                  <th>Routes</th>
                  <th>Staff</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {(branches || []).map((b: any) => (
                  <tr key={b.id}>
                    <td>
                      <div style={{ fontWeight: 500 }}>{b.name}</div>
                      {b.address && <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{b.address}</div>}
                    </td>
                    <td><code>{b.code || '—'}</code></td>
                    <td>{b.phone || '—'}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                        {normalizeModuleList(b.enabledModules).map((m: ModuleKey) => (
                          <span key={m} className="badge badge-pending" style={{ fontSize: '0.7rem' }}>
                            {MODULE_LABELS[m] || m}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td>{b._count?.routes ?? 0}</td>
                    <td>{b._count?.users ?? 0}</td>
                    <td>
                      <span className={`badge ${b.status === 'active' ? 'badge-success' : 'badge-danger'}`}>
                        {b.status === 'active' ? d.branchStatusActive : d.branchStatusInactive}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          setBranchError(null);
                          setBranchModal({
                            id: b.id,
                            name: b.name,
                            code: b.code || '',
                            phone: b.phone || '',
                            address: b.address || '',
                            status: b.status,
                            enabledModules: normalizeModuleList(b.enabledModules),
                          });
                        }}
                      >
                        {d.edit}
                      </button>
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={async () => {
                          const res = await toggleBranchStatus(b.id, b.status);
                          if (res.success) {
                            router.refresh();
                          } else {
                            alert(res.error);
                          }
                        }}
                        style={{ color: b.status === 'active' ? 'var(--danger)' : 'var(--success)' }}
                      >
                        {b.status === 'active' ? d.deactivate : d.activate}
                      </button>
                    </td>
                  </tr>
                ))}
                {(!branches || branches.length === 0) && (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', padding: '24px', color: 'var(--text-light)' }}>
                      {d.noBranchesYet}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Branch Modal */}
      <Modal
        isOpen={!!branchModal}
        onClose={() => { setBranchModal(null); setBranchError(null); }}
        title={branchModal?.id ? d.editBranch : d.addBranch}
      >
        <form onSubmit={submitBranch}>
          {branchError && (
            <div style={{ background: '#FEE2E2', color: '#DC2626', padding: '8px 12px', borderRadius: '6px', marginBottom: '12px', fontSize: '0.85rem' }}>
              {branchError}
            </div>
          )}
          <div className="form-group">
            <label className="form-label">{d.branchName} *</label>
            <input
              type="text"
              name="name"
              className="form-control"
              required
              value={branchModal?.name || ''}
              onChange={(e) => setBranchModal((prev: any) => ({ ...prev, name: e.target.value }))}
              placeholder="e.g. Coimbatore Main"
            />
          </div>
          <div className="form-group">
            <label className="form-label">{d.branchCode}</label>
            <input
              type="text"
              name="code"
              className="form-control"
              value={branchModal?.code || ''}
              onChange={(e) => setBranchModal((prev: any) => ({ ...prev, code: e.target.value.toUpperCase() }))}
              placeholder="e.g. CBE-01"
            />
          </div>
          <div className="form-group">
            <label className="form-label">{d.branchPhone}</label>
            <input
              type="tel"
              name="phone"
              className="form-control"
              value={branchModal?.phone || ''}
              onChange={(e) => setBranchModal((prev: any) => ({ ...prev, phone: e.target.value }))}
              placeholder="+91 9876543210"
            />
          </div>
          <div className="form-group">
            <label className="form-label">{d.branchAddress}</label>
            <textarea
              name="address"
              className="form-control"
              rows={2}
              value={branchModal?.address || ''}
              onChange={(e) => setBranchModal((prev: any) => ({ ...prev, address: e.target.value }))}
              placeholder="Physical branch office address"
            />
          </div>
          <div className="form-group">
            <label className="form-label">{d.branchModules}</label>
            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginTop: '6px' }}>
              {tenantModules.map((mod: ModuleKey) => {
                const checked = branchModal?.enabledModules?.includes(mod);
                return (
                  <label key={mod} style={{ display: 'flex', gap: '6px', alignItems: 'center', cursor: 'pointer', fontSize: '0.9rem' }}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        const current = branchModal?.enabledModules || [];
                        const updated = e.target.checked
                          ? [...current, mod]
                          : current.filter((m: string) => m !== mod);
                        setBranchModal((prev: any) => ({ ...prev, enabledModules: updated }));
                      }}
                    />
                    {MODULE_LABELS[mod] || mod}
                  </label>
                );
              })}
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '16px' }}>
            <button type="button" className="btn btn-ghost" onClick={() => { setBranchModal(null); setBranchError(null); }}>
              {d.cancel}
            </button>
            <button type="submit" className="btn btn-primary" disabled={branchLoading}>
              {branchLoading ? d.saving : (branchModal?.id ? d.save : d.addBranch)}
            </button>
          </div>
        </form>
      </Modal>

      {/* Routes Tab */}
      <div className={`tab-content ${activeTab === 'routes' ? 'active' : ''}`}>
        <div
          style={{
            marginBottom: '16px',
            padding: '14px 16px',
            borderRadius: '12px',
            border: '1px solid var(--border)',
            background: 'var(--bg)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            flexWrap: 'wrap',
          }}
        >
          <div>
            <strong style={{ fontSize: '0.94rem', color: 'var(--text)' }}>
              🗺️ Customer Route / Line Requirement
            </strong>
            <p style={{ margin: '3px 0 0', fontSize: '0.79rem', color: 'var(--text-secondary)' }}>
              Control whether Customer Registration shows Route / Line as optional, mandatory, or hidden completely.
            </p>
          </div>
          <select
            aria-label="Customer Route Requirement Policy"
            className="form-control"
            value={customerRouteMode}
            disabled={routeModeSaving}
            style={{ width: '280px', fontWeight: 700 }}
            onChange={async (e) => {
              const nextMode = e.target.value as CustomerRouteMode;
              setCustomerRouteMode(nextMode);
              setRouteModeSaving(true);
              const res = await saveCustomerRouteModeAction(nextMode, effAppType);
              setRouteModeSaving(false);
              if (res?.success) {
                showToast('Route requirement policy updated');
                router.refresh();
              } else {
                alert(res?.error || 'Failed to update route policy');
              }
            }}
          >
            <option value="ENABLED_OPTIONAL">Enabled — Optional on Customer Form</option>
            <option value="DISABLED">Disabled — Hidden on Customer Form</option>
            <option value="ENABLED_REQUIRED">Enabled — Mandatory (*)</option>
          </select>
        </div>

        <div className="card-header">
          <h3>🗺️ {d.routesTitle}</h3>
          <button className="btn btn-primary btn-sm" onClick={() => setIsRouteModalOpen(true)}>
            <span className="material-icons-outlined" style={{fontSize:'14px'}}>add</span> {d.addRoute}
          </button>
        </div>
        <div className="table-wrapper">
          <table>
            <thead><tr><th>{d.routeName}</th><th>{d.primaryAgent}</th><th>{d.sharedAgents}</th><th>{d.customers}</th><th>{d.actions}</th></tr></thead>
            <tbody>
              {routes.map(r => (
                <tr key={r.id}>
                  <td><strong>{r.name}</strong></td>
                  <td>
                    {editingPrimaryRouteId === r.id ? (
                      <select
                        className="form-control"
                        style={{ minWidth: '180px', padding: '4px 8px', fontSize: '.82rem' }}
                        defaultValue={r.assignedAgentId || ''}
                        autoFocus
                        onBlur={() => setEditingPrimaryRouteId(null)}
                        onChange={async (e) => {
                          const val = e.target.value;
                          if (val) {
                            const selectedAgent = users.find(u => u.id === val);
                            if (r.branchId && selectedAgent?.branchId && r.branchId !== selectedAgent.branchId) {
                              alert(d.otherBranchDisabled || 'Other Branch - Not Applicable');
                              return;
                            }
                          }
                          await setPrimaryAgent(r.id, val || null);
                          setEditingPrimaryRouteId(null);
                          window.location.reload();
                        }}
                      >
                        <option value="">{d.unassigned}</option>
                        {users.filter(u => u.role === 'agent').map(u => {
                          const isOtherBranch = Boolean(r.branchId && u.branchId && r.branchId !== u.branchId);
                          const branchName = u.branch?.name;
                          const branchLabel = isOtherBranch
                            ? ` (${branchName ? `${branchName} - ` : ''}${d.otherBranch || 'Other Branch'})`
                            : (branchName ? ` (${branchName})` : '');
                          return (
                            <option
                              key={u.id}
                              value={u.id}
                              disabled={isOtherBranch}
                              style={isOtherBranch ? { color: 'var(--text-light, #888)', fontStyle: 'italic', background: 'var(--bg-muted, #f8f9fa)' } : {}}
                            >
                              {u.name}{branchLabel}
                            </option>
                          );
                        })}
                      </select>
                    ) : (
                      <span
                        style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                        title={d.clickToChangePrimary}
                        onClick={() => setEditingPrimaryRouteId(r.id)}
                      >
                        {r.assignedAgent?.name ? (
                          <><span style={{ fontWeight: 600 }}>{r.assignedAgent.name}</span><span className="material-icons-outlined" style={{ fontSize: '14px', color: 'var(--text-light)' }}>edit</span></>
                        ) : (
                          <><span style={{ color: 'var(--text-light)' }}>{d.unassigned}</span><span className="material-icons-outlined" style={{ fontSize: '14px', color: 'var(--primary)' }}>person_add</span></>
                        )}
                      </span>
                    )}
                  </td>
                  <td>
                    <div style={{display:'flex', flexWrap:'wrap', gap:'4px'}}>
                      {(r.routeAgents || []).map((ra: any) => (
                        <span key={ra.agentId} style={{display:'inline-flex', alignItems:'center', gap:'3px', background:'var(--bg-muted)', borderRadius:'var(--radius-sm)', padding:'2px 6px', fontSize:'.72rem'}}>
                          {ra.agent?.name}
                          <button style={{background:'none', border:'none', cursor:'pointer', color:'var(--text-light)', fontSize:'12px', lineHeight:1, padding:'0 1px'}} title={d.remove} onClick={async () => { if(confirm(d.removeAgent)) { await removeAgentFromRoute(r.id, ra.agentId); window.location.reload(); } }}>✕</button>
                        </span>
                      ))}
                      <button className="btn btn-ghost btn-sm" style={{fontSize:'.7rem', padding:'2px 6px'}} onClick={() => { setRouteAgentModal({ routeId: r.id, routeName: r.name, agents: r.routeAgents || [] }); setRaAgentId(''); }}>
                        <span className="material-icons-outlined" style={{fontSize:'12px'}}>person_add</span>
                      </button>
                    </div>
                  </td>
                  <td>{r._count.customers}</td>
                  <td>
                    <button className="btn btn-ghost btn-sm" style={{color:'var(--danger)'}} onClick={() => { if(confirm(d.deleteRoute)) deleteRoute(r.id); }}>{d.delete}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Penalty Tab */}
      {isLendingModule && (
        <div className={`tab-content ${activeTab === 'penalty' ? 'active' : ''}`}>
        <div className="card-header"><h3>⚡ {d.penaltyTitle}</h3></div>
        <form onSubmit={handlePenaltySubmit} style={{maxWidth:'500px'}}>
          <div className="form-group">
            <label className="form-label">{d.defaultPenaltyPerDay} ({currencySymbol})</label>
            <input type="number" name="default_penalty_per_day" className="form-control" defaultValue={settings.default_penalty_per_day || '50'} required />
          </div>
          <div className="form-group">
            <label className="form-label">{d.gracePeriod}</label>
            <input type="number" name="penalty_grace_period" className="form-control" defaultValue={settings.penalty_grace_period || '0'} required />
          </div>
          <div className="form-group">
            <label className="form-label">{d.maxPenaltyCap} ({currencySymbol})</label>
            <input type="number" name="penalty_max_cap" className="form-control" defaultValue={settings.penalty_max_cap || '0'} required />
          </div>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            <span className="material-icons-outlined" style={{fontSize:'16px'}}>save</span> {loading ? d.saving : d.save}
          </button>
        </form>
        </div>
      )}

      {/* Packages Tab */}
      {isLendingModule && (
        <div className={`tab-content ${activeTab === 'packages' ? 'active' : ''}`}>
        <div className="card-header">
          <h3>📦 {d.packagesTitle}</h3>
          <button className="btn btn-primary btn-sm" onClick={() => { setEditingPackage(null); setPackageDeductionType('fixed'); setIsPackageModalOpen(true); }}>
            <span className="material-icons-outlined" style={{fontSize:'14px'}}>add</span> {d.createPackage}
          </button>
        </div>
        <div className="table-wrapper">
          <table>
            <thead><tr><th>{d.packageName}</th><th>{d.principal}</th><th>{d.deduction}</th><th>{d.frequency}</th><th>{d.tenure}</th><th>{d.perInstalment}</th><th>{d.status}</th><th>{d.actions}</th></tr></thead>
            <tbody>
              {/* SET-06: newest first, as on mobile. */}
              {[...packages].sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? ''))).map(p => (
                <tr key={p.id}>
                  <td><strong>{p.name}</strong></td>
                  <td>{currencySymbol}{Number(p.principal).toLocaleString('en-IN')}</td>
                  <td>{currencySymbol}{Number(p.deduction).toLocaleString('en-IN')}</td>
                  <td style={{textTransform:'capitalize'}}>{p.frequency}</td>
                  <td>{p.tenure} {p.frequency === 'daily' ? d.daysSuffix : p.frequency === 'weekly' ? d.weeksSuffix : d.monthsSuffix}</td>
                  <td>{currencySymbol}{Number(p.perInstalment).toLocaleString('en-IN')}</td>
                  <td><span className={`badge ${p.status === 'inactive' ? 'badge-pending' : 'badge-active'}`}>{p.status === 'inactive' ? d.inactiveStatus : d.activeStatus}</span></td>
                  <td>
                    <button className="btn btn-ghost btn-sm" onClick={() => { setEditingPackage(p); setPackageDeductionType(p.deductionType === 'percentage' ? 'percentage' : 'fixed'); setIsPackageModalOpen(true); }}>{d.edit}</button>
                    <button className="btn btn-ghost btn-sm" style={{color:'var(--danger)'}} onClick={() => { if(confirm(d.deletePackage)) deleteLoanPackage(p.id); }}>{d.delete}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </div>
      )}

      {/* System Tab */}
      {currentUser?.role === 'developer' && (
        <div className={`tab-content ${activeTab === 'system' ? 'active' : ''}`}>
          <div className="card-header"><h3>⚙️ {d.systemTitle}</h3></div>
          <form onSubmit={handleSystemSubmit}>
            <div className="settings-list" style={{maxWidth:'600px'}}>
              <div className="settings-item">
                <div className="si-info"><h4>{d.appName}</h4><p>{d.appNameDesc}</p></div>
                <input type="text" name="app_name" className="form-control" style={{width:'200px'}} defaultValue={settings.app_name || 'ZoloFund'} required />
              </div>
              <div className="settings-item">
                <div className="si-info"><h4>{d.currency}</h4><p>{d.currencyDesc}</p></div>
                <input type="text" name="currency" className="form-control" style={{width:'200px'}} defaultValue={settings.currency || 'INR'} required />
              </div>
              <div className="settings-item">
                <div className="si-info"><h4>{d.currencySymbol}</h4><p>{d.currencySymbolDesc}</p></div>
                <input type="text" name="currency_symbol" className="form-control" style={{width:'200px'}} defaultValue={settings.currency_symbol || '₹'} required />
              </div>
              <div className="settings-item">
                <div className="si-info"><h4>{d.timezone}</h4><p>{d.timezoneDesc}</p></div>
                <select name="timezone" className="form-control" style={{width:'200px'}} defaultValue={settings.timezone || 'Asia/Kolkata'}>
                  <option value="Asia/Kolkata">{d.timezoneIst}</option>
                  <option value="UTC">UTC</option>
                </select>
              </div>
              <div className="settings-item">
                <div className="si-info"><h4>{d.midnightCutoff}</h4><p>{d.midnightCutoffDesc}</p></div>
                <select name="midnight_cutoff" className="form-control" style={{width:'200px'}} defaultValue={settings.midnight_cutoff || 'true'}>
                  <option value="true">{d.enabled}</option>
                  <option value="false">{d.disabled}</option>
                </select>
              </div>
              <div className="settings-item">
                <div className="si-info"><h4>{d.allowWeekendCollection}</h4><p>{d.allowWeekendDesc}</p></div>
                <select name="allow_weekend_collection" className="form-control" style={{width:'200px'}} defaultValue={settings.allow_weekend_collection || 'false'}>
                  <option value="true">{d.yes}</option>
                  <option value="false">{d.no}</option>
                </select>
              </div>
              <div className="settings-item" style={{ borderTop: '1px solid var(--border)', paddingTop: '16px', marginTop: '16px' }}>
                <div className="si-info">
                  <h4>{d.kycMethodTitle}</h4>
                  <p>{d.kycMethodDesc}</p>
                </div>
                <div style={{ width: '200px' }}>
                  <select 
                    name="kyc_method" 
                    className="form-control" 
                    defaultValue={settings.kyc_method || 'manual_upload'}
                    disabled={!subscription?.kycEnabled}
                  >
                    <option value="manual_upload">{d.kycManualUpload}</option>
                    <option value="aadhaar_otp">{d.kycAadhaarOtp}</option>
                    <option value="video_kyc">{d.kycVideoKyc}</option>
                    <option value="both">{d.kycBoth}</option>
                  </select>
                  {!subscription?.kycEnabled && (
                    <div style={{ fontSize: '10px', color: 'var(--danger)', marginTop: '4px', fontWeight: 600 }}>
                      ⚠️ {d.kycPremiumDisabled}
                    </div>
                  )}
                </div>
              </div>

              {isLendingModule && (
                <div style={{borderTop:'1px solid var(--border)', paddingTop:'20px', marginTop:'12px'}}>
                <h4 style={{fontSize:'.95rem', fontWeight:700, marginBottom:'12px'}}>📝 {d.loanCodePrefixes}</h4>
                <p style={{fontSize:'.8rem', color:'var(--text-light)', marginBottom:'16px'}}>{d.loanCodePrefixesDesc}</p>
                <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:'12px'}}>
                  <div className="settings-item" style={{flexDirection:'column', alignItems:'flex-start', gap:'4px'}}>
                    <label className="form-label" style={{fontSize:'.8rem', margin:0}}>{d.dailyPrefix}</label>
                    <input type="text" name="loan_prefix_daily" className="form-control" style={{width:'100px'}} defaultValue={settings.loan_prefix_daily || 'DL'} maxLength={4} />
                  </div>
                  <div className="settings-item" style={{flexDirection:'column', alignItems:'flex-start', gap:'4px'}}>
                    <label className="form-label" style={{fontSize:'.8rem', margin:0}}>{d.weeklyPrefix}</label>
                    <input type="text" name="loan_prefix_weekly" className="form-control" style={{width:'100px'}} defaultValue={settings.loan_prefix_weekly || 'WK'} maxLength={4} />
                  </div>
                  <div className="settings-item" style={{flexDirection:'column', alignItems:'flex-start', gap:'4px'}}>
                    <label className="form-label" style={{fontSize:'.8rem', margin:0}}>{d.biWeeklyPrefix}</label>
                    <input type="text" name="loan_prefix_biweekly" className="form-control" style={{width:'100px'}} defaultValue={settings.loan_prefix_biweekly || 'BW'} maxLength={4} />
                  </div>
                  <div className="settings-item" style={{flexDirection:'column', alignItems:'flex-start', gap:'4px'}}>
                    <label className="form-label" style={{fontSize:'.8rem', margin:0}}>{d.monthlyPrefix}</label>
                    <input type="text" name="loan_prefix_monthly" className="form-control" style={{width:'100px'}} defaultValue={settings.loan_prefix_monthly || 'ML'} maxLength={4} />
                  </div>
                </div>
                </div>
              )}
            </div>
            <div style={{marginTop:'20px'}}>
              <button type="submit" className="btn btn-primary" disabled={loading}>
                <span className="material-icons-outlined" style={{fontSize:'16px'}}>save</span> {loading ? d.saving : d.save}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Bulk Tools Tab */}

      {/* Payment / UPI Tab */}
      <div className={`tab-content ${activeTab === 'payment' ? 'active' : ''}`}>
        <div className="card-header"><h3>💳 {d.paymentSettings}</h3></div>
        <form action={async (fd) => { await compressFormDataImages(fd); await saveUpiQrCode(fd); showToast(d.paymentSaved); }} style={{maxWidth:'500px'}}>
          <div className="form-group">
            <label className="form-label">{d.upiId}</label>
            <input type="text" name="upiId" className="form-control" defaultValue={settings.upi_id || ''} placeholder={d.upiIdPlaceholder} />
            <span style={{fontSize:'.75rem', color:'var(--text-light)', marginTop:'4px', display:'block'}}>{d.upiIdHelper}</span>
          </div>
          <div className="form-group">
            <label className="form-label">{d.upiQrImage}</label>
            {settings.upi_qr_url && (
              <div style={{marginBottom:'12px', padding:'12px', border:'1px solid var(--border)', borderRadius:'var(--radius-sm)', background:'#fff', display:'inline-block'}}>
                <img src={settings.upi_qr_url} alt={d.upiQrImage} style={{width:'180px', height:'180px', objectFit:'contain'}} />
              </div>
            )}
            <input type="file" name="upiQrCode" accept="image/*" className="form-control" />
            <span style={{fontSize:'.75rem', color:'var(--text-light)', marginTop:'4px', display:'block'}}>{d.upiQrHelper}</span>
          </div>
          <div style={{ marginTop: '24px', borderTop: '1px solid var(--border)', paddingTop: '20px', marginBottom: '20px' }}>
            <h4 style={{ marginBottom: '8px' }}>✅ {d.upiVerificationTitle}</h4>
            <p style={{ fontSize: '.8rem', color: 'var(--text-light)', marginBottom: '12px' }}>
              {d.upiVerificationDesc}
            </p>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                name="upi_manual_verification"
                value="true"
                defaultChecked={settings.upi_manual_verification === 'true'}
              />
              <strong>{d.requireManualUpi}</strong>
            </label>
          </div>
          {subscription?.receiptPdfAllowed && (
            <div style={{ marginTop: '24px', borderTop: '1px solid var(--border)', paddingTop: '20px', marginBottom: '20px' }}>
              <h4 style={{ marginBottom: '8px' }}>📄 {d.receiptPdfTitle}</h4>
              <p style={{ fontSize: '.8rem', color: 'var(--text-light)', marginBottom: '12px' }}>
                {d.receiptPdfDesc}
              </p>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                <input 
                  type="checkbox" 
                  name="receipt_pdf_active" 
                  value="true" 
                  defaultChecked={settings.receipt_pdf_active === 'true'} 
                />
                <strong>{d.enableReceiptPdf}</strong>
              </label>
            </div>
          )}
          <button type="submit" className="btn btn-primary" disabled={loading}>
            <span className="material-icons-outlined" style={{fontSize:'16px'}}>save</span> {loading ? d.saving : d.save}
          </button>
        </form>
      </div>

      {/* Notifications Tab */}
      {/* Notifications Tab */}
      <div className={`tab-content ${activeTab === 'notifications' ? 'active' : ''}`}>
        <div className="card-header">
          <h3>🔔 {d.notificationsTitle}</h3>
        </div>
        <form action={async (fd) => { 
          setLoading(true); 
          await saveNotificationSettings(fd); 
          setLoading(false); 
          showToast(d.notificationsSaved); 
        }} style={{ maxWidth: '800px' }}>
          
          <div className="form-group" style={{ marginBottom: '20px' }}>
            <p style={{ fontSize: '.85rem', color: 'var(--text-secondary)', marginBottom: '15px' }}>
              {d.notificationsIntro}
            </p>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
              <input 
                type="checkbox" 
                name="whatsapp_sms_active" 
                value="true" 
                defaultChecked={settings.whatsapp_sms_active !== 'false'} 
              />
              <strong>{d.enableNotificationsMaster}</strong>
            </label>
            <span style={{ fontSize: '.75rem', color: 'var(--text-light)', marginTop: '6px', display: 'block' }}>
              {d.notificationsMasterOff}
            </span>
          </div>

          <div style={{ borderTop: '1px solid var(--border)', paddingTop: '20px', marginTop: '12px' }}>
            <h4 style={{ fontSize: '.95rem', fontWeight: 700, marginBottom: '12px' }}>📡 {d.activeChannels}</h4>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px', marginBottom: '20px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: subscription?.whatsappSmsEnabled ? 'pointer' : 'not-allowed', opacity: subscription?.whatsappSmsEnabled ? 1 : 0.6 }}>
                <input 
                  type="checkbox" 
                  name="notify_channel_sms" 
                  value="true" 
                  defaultChecked={settings.notify_channel_sms === 'true'} 
                  disabled={!subscription?.whatsappSmsEnabled}
                />
                <span>{d.channelSms}</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: subscription?.whatsappSmsEnabled ? 'pointer' : 'not-allowed', opacity: subscription?.whatsappSmsEnabled ? 1 : 0.6 }}>
                <input 
                  type="checkbox" 
                  name="notify_channel_whatsapp" 
                  value="true" 
                  defaultChecked={settings.notify_channel_whatsapp === 'true'} 
                  disabled={!subscription?.whatsappSmsEnabled}
                />
                <span>{d.channelWhatsapp}</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                <input 
                  type="checkbox" 
                  name="notify_channel_email" 
                  value="true" 
                  defaultChecked={settings.notify_channel_email === 'true'} 
                />
                <span>{d.channelEmail}</span>
              </label>
            </div>
            {!subscription?.whatsappSmsEnabled && (
              <div style={{ padding: '10px 12px', background: 'var(--danger-light)', border: '1px solid var(--danger)', borderRadius: 'var(--radius)', color: 'var(--danger)', fontSize: '.8rem', fontWeight: 500, display: 'inline-flex', alignItems: 'center', gap: '6px', marginBottom: '20px' }}>
                <span className="material-icons-outlined" style={{ fontSize: '16px' }}>warning</span>
                {d.channelsLocked}
              </div>
            )}
          </div>

          {/* MSG91 settings (only if subscription enabled, else display alert) */}
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: '20px', marginTop: '12px' }}>
            <h4 style={{ fontSize: '.95rem', fontWeight: 700, marginBottom: '12px', color: 'var(--primary)' }}>💬 {d.msg91Title}</h4>
            {subscription?.whatsappSmsEnabled ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px', marginBottom: '20px' }}>
                <div className="form-group">
                  <label className="form-label" style={{ fontSize: '.8rem' }}>{d.msg91AuthKey}</label>
                  <input 
                    type="password" 
                    name="msg91_auth_key" 
                    className="form-control" 
                    placeholder={d.msg91AuthKeyPlaceholder} 
                    defaultValue={settings.msg91_auth_key || ''} 
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" style={{ fontSize: '.8rem' }}>{d.smsSenderId}</label>
                  <input 
                    type="text" 
                    name="msg91_sender_id" 
                    className="form-control" 
                    placeholder={d.smsSenderIdPlaceholder} 
                    defaultValue={settings.msg91_sender_id || 'LNTRCK'} 
                    maxLength={6} 
                  />
                </div>
                <div className="form-group">
                  <label className="form-label" style={{ fontSize: '.8rem' }}>{d.whatsappSenderNumber}</label>
                  <input 
                    type="text" 
                    name="msg91_whatsapp_number" 
                    className="form-control" 
                    placeholder={d.whatsappSenderPlaceholder} 
                    defaultValue={settings.msg91_whatsapp_number || ''} 
                  />
                </div>
              </div>
            ) : (
              <p style={{ fontSize: '.8rem', color: 'var(--text-light)', marginBottom: '20px' }}>
                {d.msg91Locked}
              </p>
            )}
          </div>

          {/* SMTP settings (always available) */}
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: '20px', marginTop: '12px' }}>
            <h4 style={{ fontSize: '.95rem', fontWeight: 700, marginBottom: '12px', color: 'var(--primary)' }}>✉️ {d.smtpTitle}</h4>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
              <div className="form-group">
                <label className="form-label" style={{ fontSize: '.8rem' }}>{d.smtpHost}</label>
                <input 
                  type="text" 
                  name="smtp_host" 
                  className="form-control" 
                  placeholder={d.smtpHostPlaceholder} 
                  defaultValue={settings.smtp_host || ''} 
                />
              </div>
              <div className="form-group">
                <label className="form-label" style={{ fontSize: '.8rem' }}>{d.smtpPort}</label>
                <input 
                  type="text" 
                  name="smtp_port" 
                  className="form-control" 
                  placeholder="e.g. 587" 
                  defaultValue={settings.smtp_port || '587'} 
                />
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '16px', marginBottom: '20px' }}>
              <div className="form-group">
                <label className="form-label" style={{ fontSize: '.8rem' }}>{d.smtpUsername}</label>
                <input 
                  type="text" 
                  name="smtp_user" 
                  className="form-control" 
                  placeholder={d.smtpUsernamePlaceholder} 
                  defaultValue={settings.smtp_user || ''} 
                />
              </div>
              <div className="form-group">
                <label className="form-label" style={{ fontSize: '.8rem' }}>{d.smtpPassword}</label>
                <input 
                  type="password" 
                  name="smtp_pass" 
                  className="form-control" 
                  placeholder={d.smtpPasswordPlaceholder} 
                  defaultValue={settings.smtp_pass || ''} 
                />
              </div>
              <div className="form-group">
                <label className="form-label" style={{ fontSize: '.8rem' }}>{d.smtpFromName}</label>
                <input 
                  type="text" 
                  name="smtp_from_name" 
                  className="form-control" 
                  placeholder={d.smtpFromNamePlaceholder} 
                  defaultValue={settings.smtp_from_name || ''} 
                />
              </div>
            </div>
          </div>

          {/* Event settings (always available) */}
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: '20px', marginTop: '12px' }}>
            <h4 style={{ fontSize: '.95rem', fontWeight: 700, marginBottom: '12px' }}>🔔 {d.notificationTriggers}</h4>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px', marginBottom: '25px' }}>
              {[
                { key: 'notify_event_payment_received', label: d.eventPaymentReceived },
                { key: 'notify_event_due_reminder', label: d.eventDueReminder },
                ...(effAppType !== 'chitfunds'
                  ? [
                      { key: 'notify_event_loan_disbursed', label: d.eventLoanDisbursed },
                      { key: 'notify_event_loan_overdue', label: d.eventLoanOverdue },
                      { key: 'notify_event_loan_closed', label: d.eventLoanClosed },
                      { key: 'notify_event_penalty_accrued', label: d.eventPenaltyAccrued },
                    ]
                  : []),
              ].map(({ key, label }) => (
                <label key={key} style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input 
                    type="checkbox" 
                    name={key} 
                    value="true" 
                    defaultChecked={settings[key] !== 'false'} 
                  />
                  <span style={{ fontSize: '.85rem' }}>{label}</span>
                </label>
              ))}
            </div>
          </div>

          <div style={{ marginBottom: '25px', padding: '16px', background: 'var(--primary-light)', borderRadius: 'var(--radius)', border: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h4 style={{ fontSize: '.95rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--primary-dark)', margin: 0 }}>
                <span className="material-icons-outlined" style={{ fontSize: '18px' }}>list_alt</span>
                {d.notificationAuditTitle}
              </h4>
              <p style={{ fontSize: '.8rem', color: 'var(--text-secondary)', marginTop: '4px', margin: 0 }}>
                {d.notificationAuditDesc}
              </p>
            </div>
            <Link 
              href={`/${modulePrefix}/notifications/log`} 
              className="btn btn-secondary btn-sm"
              style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px', height: 'fit-content' }}
            >
              <span className="material-icons-outlined" style={{ fontSize: '14px' }}>history</span>
              {d.viewNotificationLogs}
            </Link>
          </div>

          <button type="submit" className="btn btn-primary" disabled={loading}>
            <span className="material-icons-outlined" style={{ fontSize: '16px' }}>save</span> {loading ? d.saving : d.saveSettings}
          </button>
        </form>

        {/* Custom Notification Templates Editor */}
        <div style={{ borderTop: '1px solid var(--border)', paddingTop: '24px', marginTop: '30px' }}>
          <div style={{ marginBottom: '16px' }}>
            <h4 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--primary-dark)', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className="material-icons-outlined">edit_note</span>
              {d.templatesTitle}
            </h4>
            <p style={{ fontSize: '.8rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
              {d.templatesDesc}
            </p>
          </div>

          {/* Selector Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '20px' }}>
            <div className="form-group">
              <label className="form-label" style={{ fontSize: '.8rem', fontWeight: 600 }}>{d.triggerEvent}</label>
              <select 
                className="form-control" 
                value={selectedEvent} 
                onChange={(e) => setSelectedEvent(e.target.value)}
              >
                <option value="payment_received">{d.eventPaymentReceived}</option>
                <option value="payment_due_reminder">{d.eventDueReminder}</option>
                {effAppType !== 'chitfunds' && (
                  <>
                    <option value="loan_disbursed">{d.eventLoanDisbursed}</option>
                    <option value="loan_overdue">{d.eventLoanOverdue}</option>
                    <option value="loan_closed">{d.eventLoanClosed}</option>
                    <option value="penalty_accrued">{d.eventPenaltyAccrued}</option>
                  </>
                )}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label" style={{ fontSize: '.8rem', fontWeight: 600 }}>{d.languageLabel}</label>
              <select 
                className="form-control" 
                value={selectedLang} 
                onChange={(e) => setSelectedLang(e.target.value)}
              >
                <option value="en">English (EN)</option>
                <option value="ta">Tamil (TA)</option>
                <option value="hi">Hindi (HI)</option>
                <option value="te">Telugu (TE)</option>
                <option value="kn">Kannada (KN)</option>
                <option value="ml">Malayalam (ML)</option>
              </select>
            </div>
          </div>

          {/* Template Form */}
          {(() => {
            const smsTemp = notificationTemplates.find(t => t.name === selectedEvent && t.lang === selectedLang && t.channel === 'sms');
            const waTemp = notificationTemplates.find(t => t.name === selectedEvent && t.lang === selectedLang && t.channel === 'whatsapp');
            const pushTemp = notificationTemplates.find(t => t.name === selectedEvent && t.lang === selectedLang && t.channel === 'push');

            return (
              <form action={async (fd) => {
                setLoading(true);
                const smsActive = fd.get('sms_active') === 'true';
                const waActive = fd.get('whatsapp_active') === 'true';
                const pushActive = fd.get('push_active') === 'true';

                const [resSms, resWa, resPush] = await Promise.all([
                  saveNotificationTemplate({
                    name: selectedEvent,
                    lang: selectedLang,
                    channel: 'sms',
                    body: fd.get('sms_body') as string,
                    isActive: smsActive,
                  }),
                  saveNotificationTemplate({
                    name: selectedEvent,
                    lang: selectedLang,
                    channel: 'whatsapp',
                    body: fd.get('whatsapp_body') as string,
                    isActive: waActive,
                  }),
                  saveNotificationTemplate({
                    name: selectedEvent,
                    lang: selectedLang,
                    channel: 'push',
                    subject: fd.get('push_subject') as string,
                    body: fd.get('push_body') as string,
                    isActive: pushActive,
                  })
                ]);

                setLoading(false);
                if (resSms.success && resWa.success && resPush.success) {
                  showToast('Notification templates saved successfully!');
                  router.refresh();
                } else {
                  alert('Failed to save templates. Please check auth / input values.');
                }
              }} style={{ background: 'var(--bg-alt)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '20px', display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '20px' }}>
                
                {/* Channels Editor Inputs */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                  
                  {/* SMS */}
                  <div style={{ paddingBottom: '16px', borderBottom: '1px solid var(--border)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <strong style={{ fontSize: '.9rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span className="material-icons-outlined" style={{ fontSize: '18px', color: 'var(--primary)' }}>sms</span>
                        SMS Message Template
                      </strong>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer', fontSize: '.8rem' }}>
                        <input type="checkbox" name="sms_active" value="true" defaultChecked={smsTemp ? smsTemp.isActive : true} key={`${selectedEvent}-${selectedLang}-sms-active`} />
                        Active
                      </label>
                    </div>
                    <textarea 
                      name="sms_body" 
                      className="form-control" 
                      rows={3} 
                      defaultValue={smsTemp?.body || ''} 
                      placeholder={`e.g. Hi {customer}, we received {amount} for loan {loan_code}.`}
                      key={`${selectedEvent}-${selectedLang}-sms-body`}
                      required
                    />
                  </div>

                  {/* WhatsApp */}
                  <div style={{ paddingBottom: '16px', borderBottom: '1px solid var(--border)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <strong style={{ fontSize: '.9rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span className="material-icons-outlined" style={{ fontSize: '18px', color: '#25D366' }}>whatsapp</span>
                        WhatsApp Message Template
                      </strong>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer', fontSize: '.8rem' }}>
                        <input type="checkbox" name="whatsapp_active" value="true" defaultChecked={waTemp ? waTemp.isActive : true} key={`${selectedEvent}-${selectedLang}-wa-active`} />
                        Active
                      </label>
                    </div>
                    <textarea 
                      name="whatsapp_body" 
                      className="form-control" 
                      rows={3} 
                      defaultValue={waTemp?.body || ''} 
                      placeholder={`e.g. 👋 Hi {customer}, ₹{amount} has been received for loan {loan_code}.`}
                      key={`${selectedEvent}-${selectedLang}-wa-body`}
                      required
                    />
                  </div>

                  {/* Push Notification */}
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <strong style={{ fontSize: '.9rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span className="material-icons-outlined" style={{ fontSize: '18px', color: '#FF9900' }}>notifications_active</span>
                        Push Notification Template
                      </strong>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer', fontSize: '.8rem' }}>
                        <input type="checkbox" name="push_active" value="true" defaultChecked={pushTemp ? pushTemp.isActive : true} key={`${selectedEvent}-${selectedLang}-push-active`} />
                        Active
                      </label>
                    </div>
                    <div className="form-group" style={{ marginBottom: '8px' }}>
                      <label className="form-label" style={{ fontSize: '.75rem' }}>{d.pushTitleSubject}</label>
                      <input 
                        type="text" 
                        name="push_subject" 
                        className="form-control" 
                        defaultValue={pushTemp?.subject || ''} 
                        placeholder={d.pushSubjectPlaceholder}
                        key={`${selectedEvent}-${selectedLang}-push-subject`}
                      />
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label" style={{ fontSize: '.75rem' }}>{d.pushBody}</label>
                      <textarea 
                        name="push_body" 
                        className="form-control" 
                        rows={3} 
                        defaultValue={pushTemp?.body || ''} 
                        placeholder={`e.g. Hi {customer}, ₹{amount} has been received for loan {loan_code}.`}
                        key={`${selectedEvent}-${selectedLang}-push-body`}
                        required
                      />
                    </div>
                  </div>

                  <div style={{ marginTop: '10px' }}>
                    <button type="submit" className="btn btn-primary" disabled={loading}>
                      <span className="material-icons-outlined" style={{ fontSize: '16px' }}>save</span>
                      {loading ? 'Saving Templates...' : 'Save Selected Templates'}
                    </button>
                  </div>

                </div>

                {/* Placeholder Cheatsheet */}
                <div style={{ borderLeft: '1px solid var(--border)', paddingLeft: '20px', fontSize: '.8rem', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <h5 style={{ margin: 0, fontWeight: 700, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <span className="material-icons-outlined" style={{ fontSize: '16px' }}>info</span>
                    Placeholders Key
                  </h5>
                  <p style={{ color: 'var(--text-light)', margin: 0 }}>
                    Copy and paste these placeholder tags in your template bodies. They resolve dynamically upon notification dispatch:
                  </p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {/* NOT-04: one token list (lib/notify/templateRenderer.ts), also served to mobile. */}
                    {TEMPLATE_PLACEHOLDER_KEYS.map((token) => ({ token, desc: ({
                      '{customer}': 'Customer name',
                      '{amount}': 'Transaction/Due amount',
                      '{due_date}': 'Instalment due date',
                      '{loan_code}': 'Unique loan number',
                      '{days}': 'Days overdue',
                      '{penalty}': 'Accrued penalty charge',
                      '{balance}': 'Remaining loan balance',
                      '{orgName}': 'Tenant organization name',
                      '{firstDue}': 'First instalment due date',
                    } as Record<string, string>)[token] })).map(({ token, desc }) => (
                      <div key={token} style={{ display: 'flex', flexDirection: 'column', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: '4px', padding: '6px 8px' }}>
                        <span style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--primary-dark)', cursor: 'pointer' }} onClick={() => {
                          if (typeof navigator !== 'undefined' && navigator.clipboard) {
                            navigator.clipboard.writeText(token);
                            showToast(`Copied ${token} to clipboard!`);
                          }
                        }} title={d.clickToCopy}>{token}</span>
                        <span style={{ color: 'var(--text-light)', fontSize: '.72rem', marginTop: '2px' }}>{desc}</span>
                      </div>
                    ))}
                  </div>
                </div>

              </form>
            );
          })()}

        </div>
      </div>

      {/* Bulk Tools Tab */}
      <div className={`tab-content ${activeTab === 'bulk' ? 'active' : ''}`}>
        <div className="card-header"><h3>📦 {d.bulkDataTools}</h3></div>
        <div style={{display:'grid', gridTemplateColumns:'1fr 1fr', gap:'20px', maxWidth:'800px'}}>
          <div className="card" style={{padding:'20px', border:'1px solid var(--border)'}}>
            <h4>{d.importCustomers}</h4>
            <p style={{fontSize:'.85rem', color:'var(--text-light)', marginBottom:'15px'}}>{d.importCustomersDesc}</p>
            <input type="file" accept=".json" onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const text = await file.text();
              let data: unknown;
              try {
                data = JSON.parse(text);
              } catch {
                alert(d.invalidJson);
                return;
              }
              try {
                const res = await importCustomers(data);
                alert(`${d.importComplete}: ${res.success} ${d.succeeded}, ${res.failed} ${d.failedCount}.`);
              } catch (error) {
                alert(error instanceof Error ? error.message : d.invalidJson);
              }
            }} />
          </div>
          <div className="card" style={{padding:'20px', border:'1px solid var(--border)'}}>
            <h4>{d.importCollections}</h4>
            <p style={{fontSize:'.85rem', color:'var(--text-light)', marginBottom:'15px'}}>{d.importCollectionsDesc}</p>
            <input type="file" accept=".json" disabled />
          </div>
        </div>
      </div>

      {/* Data Management Tab */}
      <div className={`tab-content ${activeTab === 'data' ? 'active' : ''}`}>
        <div className="card-header">
          <h3 style={{ color: 'var(--danger)' }}>⚠️ {d.dangerZone}</h3>
        </div>
        <div style={{ maxWidth: '800px' }}>
          <p style={{ marginBottom: '20px', color: 'var(--text-secondary)' }}>
            {d.dangerWarning}
          </p>

          <div className="settings-item" style={{ border: '1px solid var(--border)', padding: '20px', borderRadius: 'var(--radius)', marginBottom: '20px', background: 'var(--bg)' }}>
            <div className="si-info" style={{ marginBottom: '16px' }}>
              <h4 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="material-icons-outlined" style={{ color: 'var(--primary)' }}>download_for_offline</span>
                {d.databaseBackup}
              </h4>
              <p>{d.databaseBackupDesc}</p>
            </div>
            <div>
              <a href="/api/backup/export" className="btn btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', textDecoration: 'none' }} download>
                <span className="material-icons-outlined" style={{ fontSize: '18px' }}>download</span>
                {d.downloadBackup}
              </a>
            </div>
          </div>

          <div className="settings-item" style={{ border: '1px solid var(--danger)', padding: '20px', borderRadius: 'var(--radius)', background: 'rgba(231, 76, 60, 0.05)' }}>
            <div className="si-info" style={{ marginBottom: '16px' }}>
              <h4 style={{ color: 'var(--danger)' }}>{d.wipeData}</h4>
              <p>{d.wipeDataDesc}</p>
            </div>
            <form action={async (fd) => {
              const tables = fd.getAll('tables') as string[];
              if (tables.length === 0) {
                alert(d.selectAtLeastOne);
                return;
              }
              if (confirm(d.wipeConfirm)) {
                setLoading(true);
                const { wipeDatabaseRecords } = await import('./actions');
                const res = await wipeDatabaseRecords(tables);
                setLoading(false);
                if (res.success) {
                  alert(d.wipeSuccess);
                  window.location.reload();
                } else {
                  alert(d.wipeFailed + ': ' + res.error);
                }
              }
            }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '20px' }}>
                {effAppType !== 'chitfunds' && (
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                    <input type="checkbox" name="tables" value="loans" />
                    <strong>{d.loansAndPayments}</strong> <span style={{ fontSize: '.8rem', color: 'var(--text-light)' }}>{d.loansAndPaymentsDesc}</span>
                  </label>
                )}
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input type="checkbox" name="tables" value="customers" />
                  <strong>{d.customersAndGuarantors}</strong> <span style={{ fontSize: '.8rem', color: 'var(--text-light)' }}>{d.customersAndGuarantorsDesc}</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input type="checkbox" name="tables" value="accounting" />
                  <strong>{d.accounting}</strong> <span style={{ fontSize: '.8rem', color: 'var(--text-light)' }}>{d.accountingDesc}</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input type="checkbox" name="tables" value="agents" />
                  <strong style={{ color: 'var(--warning)' }}>{d.agentsOnly}</strong> <span style={{ fontSize: '.8rem', color: 'var(--text-light)' }}>{d.agentsOnlyDesc}</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input type="checkbox" name="tables" value="admins" />
                  <strong style={{ color: 'var(--danger)' }}>{d.adminsOnly}</strong> <span style={{ fontSize: '.8rem', color: 'var(--text-light)' }}>{d.adminsOnlyDesc}</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input type="checkbox" name="tables" value="agents_routes" />
                  <strong>{d.agentsAndRoutes}</strong> <span style={{ fontSize: '.8rem', color: 'var(--text-light)' }}>{d.agentsAndRoutesDesc}</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input type="checkbox" name="tables" value="approvals" />
                  <strong>{d.approvalsAndAudit}</strong> <span style={{ fontSize: '.8rem', color: 'var(--text-light)' }}>{d.approvalsAndAuditDesc}</span>
                </label>
              </div>
              <button type="submit" className="btn btn-danger" disabled={loading}>
                <span className="material-icons-outlined" style={{ fontSize: '16px' }}>delete_forever</span>
                {loading ? d.wipingData : d.permanentlyDelete}
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Security Tab */}
      <div className={`tab-content ${activeTab === 'security' ? 'active' : ''}`}>
        <div className="card-header"><h3>🔒 {d.securityAndTwoFa}</h3></div>
        <div style={{maxWidth:'600px'}}>
          <p style={{marginBottom:'20px', color:'var(--text-secondary)'}}>
            {d.twoFaIntro}
          </p>

          <div className="settings-item" style={{border:'1px solid var(--border)', padding:'20px', borderRadius:'var(--radius)'}}>
            <div className="si-info">
              <h4>{d.twoFa}</h4>
              <p>{currentUser?.totpEnabled ? d.statusEnabled : d.statusDisabled}</p>
            </div>
            <div>
              {currentUser?.totpEnabled ? (
                <button className="btn btn-ghost btn-sm" style={{color:'var(--danger)'}} onClick={async () => { if(confirm(d.disableTwoFaConfirm)) { await disable2fa(); window.location.reload(); } }}>
                  {d.disableTwoFa}
                </button>
              ) : (
                <button className="btn btn-primary btn-sm" onClick={async () => {
                  const { secret, qrCodeUrl, setupToken } = await generate2faSecret();
                  setTempSecret(secret);
                  setSetupToken(setupToken);
                  setQrCode(qrCodeUrl);
                  setIs2faModalOpen(true);
                }}>
                  {d.enableTwoFa}
                </button>
              )}
            </div>
          </div>

          {(viewerRole === 'superadmin' || viewerRole === 'developer') && (
            <div className="workspace-stack mfa-policy-section">
              <div className="settings-item mfa-policy-card">
                <div className="si-info">
                  <h4>{d.mfaCompanyTitle}</h4>
                  <p>{d.mfaCompanyDesc}</p>
                  <p>
                    <span className={`badge ${mfaPolicyState.companyEnabled ? 'badge-active' : 'badge-pending'}`}>
                      {mfaPolicyState.companyEnabled ? d.mfaCompanyEnabled : d.mfaCompanyDisabled}
                    </span>
                  </p>
                </div>
                <div>
                  <button
                    type="button"
                    className={mfaPolicyState.companyEnabled ? 'btn btn-danger btn-sm' : 'btn btn-primary btn-sm'}
                    disabled={mfaSaving}
                    onClick={async () => {
                      const nextEnabled = !mfaPolicyState.companyEnabled;
                      if (!confirm(nextEnabled ? d.mfaEnableCompanyConfirm : d.mfaDisableCompanyConfirm)) return;
                      setMfaSaving(true);
                      const res = await saveCompanyMfaPolicyAction(nextEnabled);
                      setMfaSaving(false);
                      if (res.success && res.policy) {
                        setMfaPolicyState(res.policy);
                        showToast(nextEnabled ? d.mfaCompanyEnabled : d.mfaCompanyDisabled);
                      } else {
                        alert(res.error || d.mfaSaveFailed);
                      }
                    }}
                  >
                    {mfaPolicyState.companyEnabled ? d.mfaDisableCompanyBtn : d.mfaEnableCompanyBtn}
                  </button>
                </div>
              </div>

              <div className="card workspace-panel">
                <div className="card-header">
                  <h4>{d.mfaSelectiveTitle}</h4>
                </div>
                <p className="text-muted">{d.mfaSelectiveNote}</p>
                <div className="table-container">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>{d.mfaStaffHeader}</th>
                        <th>{d.mfaRoleHeader}</th>
                        <th>{d.mfaEnrolledLabel}</th>
                        <th>{d.mfaEffectiveLabel}</th>
                        <th>{d.mfaRuleLabel}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {users.filter((u: any) => u.role !== 'developer').map((u: any) => {
                        const override = getStaffMfaOverride(mfaPolicyState, u.id);
                        const effective = resolveEffectiveStaffMfaRequired(mfaPolicyState, { id: u.id, role: u.role });
                        return (
                          <tr key={u.id}>
                            <td>{u.name} (@{u.username})</td>
                            <td>{dict.roles?.[u.role] ?? u.role}</td>
                            <td>
                              <span className={`badge ${u.totpEnabled ? 'badge-active' : 'badge-neutral'}`}>
                                {u.totpEnabled ? d.mfaStateSetUp : d.mfaStateNotSetUp}
                              </span>
                            </td>
                            <td>
                              <span className={`badge ${effective ? 'badge-active' : 'badge-pending'}`}>
                                {effective ? d.mfaRequiredLabel : d.mfaOptionalLabel}
                              </span>
                            </td>
                            <td>
                              <select
                                className="form-control"
                                disabled={mfaSaving}
                                value={override}
                                aria-label={`${d.mfaRuleLabel} - ${u.name}`}
                                onChange={async (e) => {
                                  const nextOverride = e.target.value as StaffMfaOverride;
                                  setMfaSaving(true);
                                  const res = await saveStaffMfaOverrideAction(u.id, nextOverride);
                                  setMfaSaving(false);
                                  if (res.success && res.policy) {
                                    setMfaPolicyState(res.policy);
                                    showToast(d.mfaRuleSaved);
                                  } else {
                                    alert(res.error || d.mfaSaveFailed);
                                  }
                                }}
                              >
                                <option value="inherit">{d.mfaOverrideInherit}</option>
                                <option value="required">{d.mfaOverrideRequired}</option>
                                <option value="disabled">{d.mfaOverrideDisabled}</option>
                              </select>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bureau Connect Tab */}
      {isLendingModule && subscription?.bureauEnabled && (
        <div className={`tab-content ${activeTab === 'bureau' ? 'active' : ''}`}>
          <div className="card-header">
            <h3>🏦 {d.bureauConnectTitle}</h3>
          </div>
          
          <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '24px', alignItems: 'start' }}>
            {/* Settings Form */}
            <form action={async (fd) => {
              setLoading(true);
              const res = await saveBureauSettings(fd);
              setLoading(false);
              if (res.success) {
                showToast("Bureau credentials saved successfully!");
                window.location.reload();
              } else {
                alert(res.error || d.bureauSaveFailed);
              }
            }} style={{ maxWidth: '600px' }}>
              
              <div className="form-group">
                <label className="form-label">{d.bureauProvider}</label>
                <select name="provider" className="form-control" defaultValue={bureauCredential?.provider || 'CRIF'}>
                  <option value="CRIF">{d.bureauCrif}</option>
                  <option value="CIBIL">{d.bureauCibil}</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">{d.bureauEnvironment}</label>
                <select name="environment" className="form-control" defaultValue={bureauCredential?.environment || 'sandbox'}>
                  <option value="sandbox">{d.envSandbox}</option>
                  <option value="production">{d.envProduction}</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">{d.memberId}</label>
                <input 
                  type="text" 
                  name="memberId" 
                  className="form-control" 
                  defaultValue={bureauCredential?.memberId || ''} 
                  required 
                  placeholder={d.optional}
                />
              </div>

              <div className="form-group">
                <label className="form-label">{d.apiKey}</label>
                <input 
                  type="password" 
                  name="apiKey" 
                  className="form-control" 
                  defaultValue={bureauCredential?.apiKey || ''} 
                  required
                  placeholder={d.optional}
                />
              </div>

              <div className="form-group">
                <label className="form-label">{d.apiSecret}</label>
                <input 
                  type="password" 
                  name="apiSecret" 
                  className="form-control" 
                  defaultValue={bureauCredential?.apiSecret || ''}
                  placeholder={d.optional}
                />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">{d.sslCert}</label>
                  <input type="file" name="bureauCert" accept=".pem" className="form-control" />
                  <span style={{ fontSize: '.75rem', color: bureauCredential?.hasCert ? 'var(--success)' : 'var(--text-light)', marginTop: '4px', display: 'block' }}>
                    {bureauCredential?.hasCert ? d.certUploaded : d.certMissing}
                  </span>
                </div>
                
                <div className="form-group">
                  <label className="form-label">{d.sslKey}</label>
                  <input type="file" name="bureauKey" accept=".pem" className="form-control" />
                  <span style={{ fontSize: '.75rem', color: bureauCredential?.hasKey ? 'var(--success)' : 'var(--text-light)', marginTop: '4px', display: 'block' }}>
                    {bureauCredential?.hasKey ? d.keyUploaded : d.keyMissing}
                  </span>
                </div>
              </div>

              <div className="form-group" style={{ margin: '16px 0' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input 
                    type="checkbox" 
                    name="isActive" 
                    value="true" 
                    defaultChecked={bureauCredential?.isActive !== false} 
                  />
                  <strong>{d.enableBureau}</strong>
                </label>
              </div>

              <button type="submit" className="btn btn-primary" disabled={loading}>
                <span className="material-icons-outlined" style={{ fontSize: '16px' }}>save</span> {loading ? d.saving : d.saveBureauBtn}
              </button>
            </form>

            {/* Checklist Guide */}
            <div style={{ background: 'var(--bg-alt)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '20px' }}>
              <h4 style={{ margin: '0 0 16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="material-icons-outlined" style={{ color: 'var(--primary)' }}>help_outline</span>
                {d.goLiveChecklist}
              </h4>
              <ol style={{ paddingLeft: '16px', fontSize: '.85rem', display: 'flex', flexDirection: 'column', gap: '12px', color: 'var(--text-secondary)' }}>
                <li>
                  <strong>{d.checklistLicense}</strong> {d.checklistLicenseDesc}
                </li>
                <li>
                  <strong>{d.checklistApply}</strong> {d.checklistApplyDesc}
                </li>
                <li>
                  <strong>{d.checklistWhitelist}</strong> {d.checklistWhitelistDesc}
                  <div style={{ margin: '6px 0', padding: '6px 10px', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: '4px', fontFamily: 'monospace', fontWeight: 600, display: 'inline-block' }}>
                    {/* Never hardcode infrastructure (STABLE-4): the address comes
                        from the tenant setting an operator fills in. */}
                    {settings.bureau_egress_ip || d.egressIpUnset}
                  </div>
                </li>
                <li>
                  <strong>{d.checklistUpload}</strong> {d.checklistUploadDesc}
                </li>
              </ol>
            </div>
          </div>
        </div>
      )}

      {/* NPA Classification Tab */}
      {isLendingModule && subscription?.npaEnabled && (
        <div className={`tab-content ${activeTab === 'npa' ? 'active' : ''}`}>
          <div className="card-header">
            <h3>📊 {d.npaEngineTitle}</h3>
          </div>
          <div style={{ maxWidth: '700px' }}>
            <div style={{ padding: '16px', background: 'var(--bg-alt)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', marginBottom: '20px' }}>
              <h4 style={{ marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="material-icons-outlined" style={{ color: 'var(--success)', fontSize: '20px' }}>check_circle</span>
                {d.npaModuleActive}
              </h4>
              <p style={{ fontSize: '.85rem', color: 'var(--text-secondary)', marginBottom: '12px' }}>
                NPA Classification Engine is running on a daily automated schedule. All active and overdue loans are automatically classified
                into RBI-compliant asset categories: Standard → SMA-0 → SMA-1 → SMA-2 → Sub-Standard → Doubtful (D1/D2/D3) → Loss.
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', fontSize: '.85rem' }}>
                <div style={{ padding: '12px', background: 'var(--bg)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)' }}>
                  <strong>{d.classificationSchedule}</strong>
                  <p style={{ color: 'var(--text-light)', margin: '4px 0 0' }}>{d.classificationScheduleVal}</p>
                </div>
                <div style={{ padding: '12px', background: 'var(--bg)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)' }}>
                  <strong>{d.provisioningBasis}</strong>
                  <p style={{ color: 'var(--text-light)', margin: '4px 0 0' }}>{d.provisioningBasisVal}</p>
                </div>
              </div>
            </div>

            <div style={{ padding: '16px', border: '1px solid var(--border)', borderRadius: 'var(--radius)', marginBottom: '20px' }}>
              <h4 style={{ marginBottom: '12px' }}>{d.rbiProvisioningRates}</h4>
              <table style={{ width: '100%', fontSize: '.82rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border)' }}>
                    <th style={{ padding: '8px', textAlign: 'left' }}>{d.colCategory}</th>
                    <th style={{ padding: '8px', textAlign: 'left' }}>{d.colOverdueDays}</th>
                    <th style={{ padding: '8px', textAlign: 'right' }}>{d.colProvisioningPct}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr><td style={{ padding: '6px 8px' }}>{d.catStandard}</td><td style={{ padding: '6px 8px' }}>0</td><td style={{ padding: '6px 8px', textAlign: 'right' }}>0.40%</td></tr>
                  <tr style={{ background: 'var(--bg-alt)' }}><td style={{ padding: '6px 8px' }}>{d.catSma}</td><td style={{ padding: '6px 8px' }}>1–90</td><td style={{ padding: '6px 8px', textAlign: 'right' }}>0.40%</td></tr>
                  <tr><td style={{ padding: '6px 8px', color: 'var(--warning)' }}>{d.catSubStandard}</td><td style={{ padding: '6px 8px' }}>91–365</td><td style={{ padding: '6px 8px', textAlign: 'right' }}>15%</td></tr>
                  <tr style={{ background: 'var(--bg-alt)' }}><td style={{ padding: '6px 8px', color: 'var(--danger)' }}>{d.catDoubtfulD1}</td><td style={{ padding: '6px 8px' }}>{d.npaMonths1224}</td><td style={{ padding: '6px 8px', textAlign: 'right' }}>{d.unsecuredSuffix}</td></tr>
                  <tr><td style={{ padding: '6px 8px', color: 'var(--danger)' }}>{d.catDoubtfulD2}</td><td style={{ padding: '6px 8px' }}>{d.npaMonths2436}</td><td style={{ padding: '6px 8px', textAlign: 'right' }}>{d.unsecuredSuffix}</td></tr>
                  <tr style={{ background: 'var(--bg-alt)' }}><td style={{ padding: '6px 8px', color: 'var(--danger)' }}>{d.catDoubtfulD3Loss}</td><td style={{ padding: '6px 8px' }}>{d.npaMonths36plus}</td><td style={{ padding: '6px 8px', textAlign: 'right' }}>100%</td></tr>
                </tbody>
              </table>
            </div>

            <p style={{ fontSize: '.8rem', color: 'var(--text-light)' }}>
              NPA history and provisioning snapshots are immutable records maintained for RBI inspection readiness.
              Classification changes are visible on each loan&apos;s detail page.
            </p>
          </div>
        </div>
      )}

      {/* Features Tab (superadmin) — per-tenant product opt-ins */}
      {(viewerRole === 'superadmin' || viewerRole === 'developer') && (
      <div className={`tab-content ${activeTab === 'features' ? 'active' : ''}`}>
        <div className="card-header">
          <div>
            <h3>🧩 {d.featuresTitle}</h3>
            <p style={{ fontSize: '.82rem', color: 'var(--text-secondary)', margin: '4px 0 0' }}>
              {d.featuresHint}
            </p>
          </div>
        </div>
        <form onSubmit={handleFeaturesSubmit}>
          {effAppType === 'microlending' && (
            <label style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
              <input type="checkbox" name="agent_preclose_requests_enabled" value="true" defaultChecked={settings.agent_preclose_requests_enabled === '1'} />
              <span><strong>{dict.precloseRequest.feature}</strong><span style={{ display: 'block' }}>{dict.precloseRequest.hint}</span></span>
            </label>
          )}
          {effAppType === 'microlending' && (
            <label style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
              <input type="checkbox" name="loan_funding_alerts_enabled" value="true" defaultChecked={settings.loan_funding_alerts_enabled === '1'} />
              <span><strong>{dict.loanFunding.feature}</strong><span style={{ display: 'block' }}>{dict.loanFunding.featureHint}</span></span>
            </label>
          )}
          {/* Every flag here is registered in FEATURE_FLAG_KEYS (lib/features.ts);
              the save action writes exactly that list, so a checkbox without a
              registered key would silently do nothing. */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxWidth: '600px' }}>
            <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                name="interest_only_enabled"
                value="true"
                defaultChecked={settings.interest_only_enabled === '1'}
                style={{ marginTop: '3px' }}
              />
              <span>
                <strong>{d.interestOnlyFeature}</strong>
                <span style={{ display: 'block', fontSize: '.82rem', color: 'var(--text-secondary)' }}>
                  {d.interestOnlyFeatureHint}
                </span>
              </span>
            </label>
            <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                name="bullet_term_enabled"
                value="true"
                defaultChecked={settings.bullet_term_enabled === '1'}
                style={{ marginTop: '3px' }}
              />
              <span>
                <strong>{d.bulletTermFeature}</strong>
                <span style={{ display: 'block', fontSize: '.82rem', color: 'var(--text-secondary)' }}>
                  {d.bulletTermFeatureHint}
                </span>
              </span>
            </label>
          </div>
          <button type="submit" className="btn btn-primary" disabled={loading} style={{ marginTop: '16px' }}>
            {loading ? d.saving : d.saveFeatures}
          </button>
        </form>
      </div>
      )}

      {/* Theme Tab (superadmin) */}
      {(viewerRole === 'superadmin' || viewerRole === 'developer') && (
      <div className={`tab-content ${activeTab === 'theme' ? 'active' : ''}`}>
        <div className="card-header">
          <div>
            <h3>🎨 {d.themeTitle}</h3>
            <p style={{ fontSize: '.78rem', color: 'var(--text-secondary)', margin: '2px 0 0' }}>
              {d.themeDesc}
            </p>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '12px', opacity: themeBusy ? 0.6 : 1 }}>
          {/* Default = each module keeps its own colours */}
          <div
            onClick={() => applyTheme('default')}
            style={{
              padding: '12px', borderRadius: '10px', cursor: 'pointer',
              border: `2px solid ${activeTheme === 'default' ? 'var(--primary)' : 'var(--border)'}`,
              background: activeTheme === 'default' ? 'var(--primary-light)' : 'transparent',
            }}
          >
            <div style={{ display: 'flex', gap: '4px', marginBottom: '8px' }}>
              <span style={{ width: '22px', height: '22px', borderRadius: '50%', background: 'linear-gradient(135deg, #E67E22, #2980B9, #27AE60, #B8860B)' }} />
            </div>
            <div style={{ fontWeight: 600, fontSize: '.85rem' }}>{d.themeDefault}</div>
            <div style={{ fontSize: '.72rem', color: 'var(--text-secondary)' }}>{d.themeDefaultDesc}</div>
          </div>

          {THEME_PRESETS.map((t) => (
            <div
              key={t.key}
              onClick={() => applyTheme(t.key)}
              style={{
                padding: '12px', borderRadius: '10px', cursor: 'pointer',
                border: `2px solid ${activeTheme === t.key ? t.primary : 'var(--border)'}`,
                background: activeTheme === t.key ? t.primaryLight : 'transparent',
              }}
            >
              <div style={{ display: 'flex', gap: '4px', marginBottom: '8px' }}>
                <span style={{ width: '22px', height: '22px', borderRadius: '50%', background: t.primary, border: '1px solid rgba(0,0,0,.08)' }} />
                <span style={{ width: '22px', height: '22px', borderRadius: '50%', background: t.primaryDark, border: '1px solid rgba(0,0,0,.08)' }} />
                <span style={{ width: '22px', height: '22px', borderRadius: '50%', background: t.primaryLight, border: '1px solid rgba(0,0,0,.08)' }} />
              </div>
              <div style={{ fontWeight: 600, fontSize: '.85rem' }}>{t.name}</div>
              <div style={{ fontSize: '.72rem', color: 'var(--text-secondary)' }}>
                {activeTheme === t.key ? 'Active' : '3-colour set'}
              </div>
            </div>
          ))}
        </div>

        <p style={{ fontSize: '.78rem', color: 'var(--text-light)', marginTop: '16px' }}>
          The mobile app picks up the new theme the next time it starts or refreshes its session.
        </p>
      </div>
      )}

      {/* --- Modals --- */}

      {/* Route Modal */}
      <Modal isOpen={isRouteModalOpen} onClose={() => setIsRouteModalOpen(false)} title={d.addNewRoute}>
        <form action={async (fd) => {
          const res = await createRoute(fd);
          if (!res?.success && (res as any)?.error) {
            alert((res as any).error);
            return;
          }
          setIsRouteModalOpen(false);
          showToast(d.routeCreated);
        }}>
          <div className="form-group">
            <label className="form-label">{d.routeName}</label>
            <input type="text" name="name" className="form-control" required placeholder={d.routeNamePlaceholder} />
          </div>
          <div className="form-group">
            <label className="form-label">{d.primaryAgent}</label>
            <select name="primaryAgentId" className="form-control">
              <option value="">{d.unassigned}</option>
              {users.filter(u => u.role === 'agent').map(u => {
                const targetBranchId = manageBranchId || currentUser?.branchId;
                const isOtherBranch = targetBranchId && u.branchId && u.branchId !== targetBranchId;
                const branchName = u.branch?.name || (isOtherBranch ? (d.otherBranch || 'Other Branch') : '');
                const branchTag = branchName
                  ? ` (${branchName}${isOtherBranch ? ` - ${d.otherBranchDisabled || 'Other Branch - Not Applicable'}` : ''})`
                  : '';
                return (
                  <option
                    key={u.id}
                    value={u.id}
                    disabled={!!isOtherBranch}
                    style={isOtherBranch ? { color: 'var(--text-light, #888)', fontStyle: 'italic' } : undefined}
                  >
                    {u.name}{branchTag}
                  </option>
                );
              })}
            </select>
            <span style={{ fontSize: '.75rem', color: 'var(--text-light)', marginTop: '4px', display: 'block' }}>{d.primaryAgentHelper}</span>
          </div>
          <div className="form-group">
            <label className="form-label">{d.sharedAgents}</label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', border: '1px solid var(--border)', padding: '12px', borderRadius: 'var(--radius-sm)', maxHeight: '150px', overflowY: 'auto', background: 'var(--bg)' }}>
              {users.filter(u => u.role === 'agent').length === 0 ? (
                <span style={{ fontSize: '.85rem', color: 'var(--text-light)' }}>{d.noAgentsAvailable}</span>
              ) : (
                users.filter(u => u.role === 'agent').map(u => {
                  const targetBranchId = manageBranchId || currentUser?.branchId;
                  const isOtherBranch = targetBranchId && u.branchId && u.branchId !== targetBranchId;
                  const branchName = u.branch?.name || (isOtherBranch ? (d.otherBranch || 'Other Branch') : '');
                  const branchTag = branchName
                    ? ` (${branchName}${isOtherBranch ? ` - ${d.otherBranchDisabled || 'Other Branch - Not Applicable'}` : ''})`
                    : '';
                  return (
                    <label
                      key={u.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        cursor: isOtherBranch ? 'not-allowed' : 'pointer',
                        fontSize: '.9rem',
                        color: isOtherBranch ? 'var(--text-light, #888)' : undefined,
                        fontStyle: isOtherBranch ? 'italic' : undefined,
                        opacity: isOtherBranch ? 0.65 : 1,
                      }}
                    >
                      <input type="checkbox" name="agentIds" value={u.id} disabled={!!isOtherBranch} />
                      {u.name}{branchTag}
                    </label>
                  );
                })
              )}
            </div>
            <span style={{ fontSize: '.75rem', color: 'var(--text-light)', marginTop: '4px', display: 'block' }}>{d.sharedAgentsHelper}</span>
          </div>
          <div className="form-actions" style={{marginTop:'20px'}}>
            <button type="submit" className="btn btn-primary">{d.createRoute}</button>
            <button type="button" className="btn btn-ghost" onClick={() => setIsRouteModalOpen(false)}>{d.cancel}</button>
          </div>
        </form>
      </Modal>

      {/* Package Modal */}
      <Modal isOpen={isPackageModalOpen} onClose={() => setIsPackageModalOpen(false)} title={editingPackage ? `${d.edit} · ${editingPackage.name}` : d.createLoanPackage}>
        <form key={editingPackage?.id ?? 'new'} action={async (fd) => {
          if (editingPackage) {
            const res = await updateLoanPackage(editingPackage.id, fd);
            if (!res.success) { alert((res as any).error || 'Failed'); return; }
          } else {
            await createLoanPackage(fd);
            showToast(d.packageCreated);
          }
          setIsPackageModalOpen(false);
          setEditingPackage(null);
        }}>
          <div className="form-group">
            <label className="form-label">{d.packageName}</label>
            <input type="text" name="name" className="form-control" required placeholder={d.packageNamePlaceholder} defaultValue={editingPackage?.name ?? ''} />
          </div>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">{d.principalAmount}</label>
              <input type="number" name="principal" className="form-control" required defaultValue={editingPackage ? Number(editingPackage.principal) : undefined} />
            </div>
            <div className="form-group">
              <label className="form-label">{d.deductionAmount}</label>
              <input type="number" name="deduction" className="form-control" required defaultValue={editingPackage ? (editingPackage.deductionType === 'percentage' && Number(editingPackage.principal) > 0 ? Math.round(Number(editingPackage.deduction) / Number(editingPackage.principal) * 10000) / 100 : Number(editingPackage.deduction)) : undefined} />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">{d.deductionType}</label>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {(['fixed', 'percentage'] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setPackageDeductionType(type)}
                  style={{
                    padding: '8px 16px',
                    borderRadius: 'var(--radius-sm)',
                    cursor: 'pointer',
                    border: packageDeductionType === type ? '2px solid var(--primary)' : '2px solid var(--border)',
                    background: packageDeductionType === type ? 'var(--primary-light)' : 'var(--bg)',
                    color: packageDeductionType === type ? 'var(--primary-dark)' : 'var(--text)',
                    fontWeight: packageDeductionType === type ? 700 : 400,
                  }}
                >
                  {type === 'fixed' ? `${currencySymbol} ${d.fixedAmount}` : `% ${d.percentage}`}
                </button>
              ))}
            </div>
            <input type="hidden" name="deductionType" value={packageDeductionType} />
            {packageDeductionType === 'percentage' && (
              <p style={{ marginTop: '6px', fontSize: '.75rem', color: 'var(--text-light)' }}>
                {d.enterPercent}
              </p>
            )}
          </div>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">{d.frequency}</label>
              <select name="frequency" className="form-control" defaultValue={editingPackage?.frequency ?? 'daily'}>
                <option value="daily">{d.daily}</option>
                <option value="weekly">{d.weekly}</option>
                <option value="monthly">{d.monthly}</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">{d.tenureCount}</label>
              <input type="number" name="tenure" className="form-control" required defaultValue={editingPackage?.tenure ?? undefined} />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">{d.perInstalment}</label>
              <input type="number" name="perInstalment" className="form-control" required defaultValue={editingPackage ? Number(editingPackage.perInstalment) : undefined} />
            </div>
            <div className="form-group">
              <label className="form-label">{d.penaltyRate}</label>
              <input type="number" name="penaltyRate" className="form-control" required defaultValue={editingPackage ? Number(editingPackage.penaltyRate ?? 0) : undefined} />
            </div>
          </div>
          {editingPackage && (
            <div className="form-group">
              <label className="form-label">{d.status}</label>
              <select name="status" className="form-control" defaultValue={editingPackage.status ?? 'active'}>
                <option value="active">{d.activeStatus}</option>
                <option value="inactive">{d.inactiveStatus}</option>
              </select>
            </div>
          )}
          <div className="form-actions" style={{marginTop:'20px'}}>
            <button type="submit" className="btn btn-primary">{editingPackage ? d.save : d.createPackage}</button>
            <button type="button" className="btn btn-ghost" onClick={() => setIsPackageModalOpen(false)}>{d.cancel}</button>
          </div>
        </form>
      </Modal>

      {/* RouteAgent Modal */}
      {routeAgentModal && (
        <Modal isOpen={true} onClose={() => setRouteAgentModal(null)} title={`${d.assignAgentTo} ${routeAgentModal.routeName}`}>
          <div className="form-group">
            <label className="form-label">{d.selectAgent}</label>
            <select className="form-control" value={raAgentId} onChange={e => setRaAgentId(e.target.value)}>
              <option value="">{d.chooseAgent}</option>
              {users.filter(u => u.role === 'agent' && !routeAgentModal.agents.some((ra: any) => ra.agentId === u.id)).map(u => {
                const targetRoute = routes.find(r => r.id === routeAgentModal.routeId);
                const isOtherBranch = Boolean(targetRoute?.branchId && u.branchId && targetRoute.branchId !== u.branchId);
                const branchName = u.branch?.name;
                const branchLabel = isOtherBranch
                  ? ` (${branchName ? `${branchName} - ` : ''}${d.otherBranch || 'Other Branch'})`
                  : (branchName ? ` (${branchName})` : '');
                return (
                  <option
                    key={u.id}
                    value={u.id}
                    disabled={isOtherBranch}
                    style={isOtherBranch ? { color: 'var(--text-light, #888)', fontStyle: 'italic', background: 'var(--bg-muted, #f8f9fa)' } : {}}
                  >
                    {u.name}{branchLabel}
                  </option>
                );
              })}
            </select>
          </div>
          <div className="form-actions" style={{marginTop:'20px'}}>
            <button className="btn btn-primary" disabled={!raAgentId} onClick={async () => {
              if (!raAgentId) return;
              const targetRoute = routes.find(r => r.id === routeAgentModal.routeId);
              const selectedAgent = users.find(u => u.id === raAgentId);
              if (targetRoute?.branchId && selectedAgent?.branchId && targetRoute.branchId !== selectedAgent.branchId) {
                alert(d.otherBranchDisabled || 'Other Branch - Not Applicable');
                return;
              }
              await assignAgentToRoute(routeAgentModal.routeId, raAgentId);
              setRouteAgentModal(null);
              window.location.reload();
            }}>{d.assign}</button>
            <button className="btn btn-ghost" onClick={() => setRouteAgentModal(null)}>{d.cancel}</button>
          </div>
        </Modal>
      )}

      {/* 2FA Modal */}
      <Modal isOpen={is2faModalOpen} onClose={() => setIs2faModalOpen(false)} title={d.enableTwoFaTitle}>
        <div style={{textAlign:'center'}}>
          <p style={{marginBottom:'15px', fontSize:'.9rem'}}>{d.scanQr}</p>
          {qrCode && <img src={qrCode} alt={d.qrCodeAlt} style={{width:'200px', height:'200px', margin:'0 auto 15px', border:'8px solid #fff', borderRadius:'var(--radius)'}} />}
          <p style={{fontSize:'.8rem', color:'var(--text-light)', marginBottom:'20px'}}>{d.secretKey}: <code>{tempSecret}</code></p>

          <div className="form-group" style={{textAlign:'left'}}>
            <label className="form-label">{d.enterSixDigit}</label>
            <input
              type="text"
              className="form-control"
              placeholder={d.sixDigitPlaceholder}
              maxLength={6}
              value={totpCode}
              onChange={e => setTotpCode(e.target.value)}
            />
          </div>

          <div className="form-actions" style={{marginTop:'20px'}}>
            <button className="btn btn-primary" style={{width:'100%'}} disabled={totpCode.length !== 6 || isEnabling} onClick={async () => {
              setIsEnabling(true);
              const res = await verifyAndEnable2fa(setupToken, totpCode);
              if (res.success) {
                window.location.reload();
              } else {
                alert(res.error);
                setIsEnabling(false);
              }
            }}>
              {isEnabling ? d.verifying : d.verifyAndEnable}
            </button>
          </div>
        </div>
      </Modal>

    </div>
  );
}
