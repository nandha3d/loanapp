import type { CSSProperties } from 'react';
import { notFound, redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { getAppConfig } from '@/lib/appConfig';
import { getCurrentLanguage, getDictionarySync, supportedLanguages } from '@/lib/i18n';
import { getSetting } from '@/lib/tenant';
import { getThemePreset, THEME_PRESETS, THEME_SETTING_KEY } from '@/lib/themes';
import { getNidhiCustomerBranches, getNidhiCustomerDashboard } from '@/lib/nidhi/customerDashboard';
import { getNidhiCustomerNavigation } from '@/lib/nidhi/customerNavigation';
import { getNidhiCustomerWorkspace } from '@/lib/nidhi/customerWorkspace';
import { getNidhiCustomerProfile, NIDHI_APP_TYPE, NIDHI_CUSTOMER_APP_PATH, NIDHI_LOGIN_PATH, NIDHI_PRODUCT_NAME } from '@/lib/nidhi/edition';
import ModuleThemeSync from '@/components/layout/ModuleThemeSync';
import WorkspacePreference from '@/components/layout/WorkspacePreference';
import WorkspaceShell from '@/components/layout/WorkspaceShell';
import SignOutButton from '../SignOutButton';
import './customer.css';

type Preferences = { branch?: string; lang?: string; theme?: string };

export default async function NidhiCustomerDashboard({ searchParams }: { searchParams: Promise<Preferences> }) {
  const profile = getNidhiCustomerProfile();
  if (!profile) notFound();
  const session = await auth();
  if (!session?.user?.id) redirect(NIDHI_LOGIN_PATH);
  const requested = await searchParams;
  const language = supportedLanguages.find((option) => option.code === requested.lang)?.code ??
    await getCurrentLanguage(profile.tenantId);
  const dict = getDictionarySync(language);
  const label = dict.nidhi;
  const result = await getNidhiCustomerWorkspace(requested.branch);
  if (result.status === 'unavailable') notFound();
  if (result.status === 'denied') {
    return (
      <main lang={language} className="page-content">
        <section className="card">
          <h1>{label.customerAccessDenied}</h1>
          <SignOutButton label={label.signOut} error={label.readError} />
        </section>
      </main>
    );
  }

  const [branches, dashboard, defaultTheme] = await Promise.all([
    getNidhiCustomerBranches(result),
    getNidhiCustomerDashboard(result),
    getSetting(profile.tenantId, THEME_SETTING_KEY, 'default'),
  ]);
  const workspace = result.workspace;
  const configured = getThemePreset(requested.theme) ?? (requested.theme === 'default' ? null : getThemePreset(defaultTheme));
  const base = getAppConfig(NIDHI_APP_TYPE);
  const theme = {
    primary: configured?.primary ?? base.primaryColor,
    primaryDark: configured?.primaryDark ?? base.primaryDark,
    primaryLight: configured?.primaryLight ?? base.primaryLight,
    accent: configured?.accent ?? base.accentColor,
  };
  const variables = {
    '--primary': theme.primary, '--primary-dark': theme.primaryDark,
    '--primary-light': theme.primaryLight, '--accent': theme.accent,
    '--primary-border': `color-mix(in srgb, ${theme.primary} 28%, var(--surface))`,
    '--primary-tint': `color-mix(in srgb, ${theme.primary} 12%, var(--surface))`,
    '--primary-glow': `color-mix(in srgb, ${theme.primary} 28%, transparent)`,
  } as CSSProperties;
  const scopeQuery = '?' + new URLSearchParams({
    branch: workspace.activeBranch.id, lang: language, theme: configured?.key ?? 'default',
  }).toString();
  const date = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: 'UTC' })
    .format(new Date(workspace.businessDate + 'T00:00:00Z'));
  const numbers = new Intl.NumberFormat(language);
  const reviewer = workspace.financialAuthority.reviewer;
  const authority = [reviewer === 'maker' ? label.customerMaker : reviewer === 'checker' ? label.customerChecker : null,
    workspace.financialAuthority.teller ? label.tellerWorkbench : null].filter(Boolean).join(' \u00b7 ');
  const role = dict.roles[workspace.role as keyof typeof dict.roles];

  return (
    <div lang={language} style={variables} className="nidhi-customer">
      <ModuleThemeSync {...theme} />
      <WorkspaceShell
        brand={NIDHI_PRODUCT_NAME}
        home={NIDHI_CUSTOMER_APP_PATH + scopeQuery}
        title={dict.sidebar.dashboard}
        activeHref={NIDHI_CUSTOMER_APP_PATH + scopeQuery}
        navigation={getNidhiCustomerNavigation(dict, workspace.capabilities, scopeQuery)}
        labels={{
          navigation: label.workspace, menu: label.customerOpenMenu, close: label.customerCloseMenu,
          collapse: label.customerCollapseMenu, expand: label.customerExpandMenu,
        }}
        controls={<>
          {branches.length > 1 && <WorkspacePreference name="branch" label={label.branch} value={workspace.activeBranch.id}
            options={branches.map((branch) => ({ value: branch.id, label: branch.name }))} />}
          <WorkspacePreference name="lang" label={label.customerLanguage} value={language}
            options={supportedLanguages.map((option) => ({ value: option.code, label: option.nativeName }))} />
          <WorkspacePreference name="theme" label={dict.settings.themeTitle} value={configured?.key ?? 'default'}
            options={[{ value: 'default', label: dict.settings.themeDefault },
              ...THEME_PRESETS.map((preset) => ({ value: preset.key, label: preset.name }))]} />
          <SignOutButton label={label.signOut} error={label.readError} />
        </>}
      >
        <header className="workspace-dashboard-heading">
          <span className="badge badge-pending">{label.customerDemo}</span>
          <h1>{dict.sidebar.dashboard}</h1>
          <p>{workspace.companyName} &middot; {workspace.activeBranch.name} &middot; <time dateTime={workspace.businessDate}>{date}</time></p>
          <p>{session.user.name} &middot; {role}{authority && ' \u00b7 ' + authority}</p>
        </header>

        {dashboard ? (
          <>
            <section className="workspace-metrics" aria-label={dict.sidebar.dashboard}>
              {([
                ['groups', label.customerActiveMembers, dashboard.members],
                ['savings', label.customerActiveFixed, dashboard.fixedDeposits],
                ['calendar_month', label.customerActiveRecurring, dashboard.recurringDeposits],
                ['verified', label.pendingApprovalsCount, dashboard.queues.pendingApprovals],
              ] as const).map(([icon, name, value]) => (
                <article className="card workspace-metric" key={icon}>
                  <span className="material-icons-outlined" aria-hidden="true">{icon}</span>
                  <div><h2 className="stat-label">{name}</h2><p className="stat-value">{numbers.format(value)}</p></div>
                </article>
              ))}
            </section>
            <section className="card workspace-exceptions">
              <div className="card-header"><h2>{label.opsQueueSummary}</h2></div>
              <dl>
                {([
                  [label.heldLedgerDaysCount, dashboard.queues.heldLedgerDays],
                  [label.reviewSettlementsCount, dashboard.queues.reviewSettlements],
                  [label.unknownPayoutAttemptsCount, dashboard.queues.unknownPayoutAttempts],
                  [label.tellerExceptionsCount, dashboard.queues.tellerExceptions],
                ] as const).map(([name, value]) => (
                  <div key={name}><dt>{name}</dt><dd>{numbers.format(value)}</dd></div>
                ))}
              </dl>
            </section>
          </>
        ) : <p className="card">{label.customerSummaryUnavailable}</p>}
      </WorkspaceShell>
    </div>
  );
}
