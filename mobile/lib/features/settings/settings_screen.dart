import 'package:zolofund/core/l10n/customer_error.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';

import 'package:go_router/go_router.dart';

import 'package:zolofund/core/a11y/ui_prefs.dart';
import 'package:zolofund/core/a11y/voice_assist.dart';
import 'package:zolofund/core/auth/auth_controller.dart';
import 'package:zolofund/core/l10n/app_strings.dart';
import 'package:zolofund/core/l10n/language_controller.dart';
import 'package:zolofund/core/network/dio_client.dart';
import 'package:zolofund/core/theme/app_colors.dart';
import 'package:zolofund/core/theme/app_tokens.dart';
import 'package:zolofund/core/theme/app_typography.dart';
import 'package:zolofund/data/models/route_model.dart';
import 'package:zolofund/data/models/user.dart';
import 'package:zolofund/data/services/settings_service.dart';
import 'package:zolofund/data/services/mobile_parity.dart';
import 'package:zolofund/features/settings/customer_import_screen.dart';
import 'package:zolofund/features/settings/module_requests_screen.dart';
import 'package:zolofund/features/billing/widgets/plan_upgrade_sheet.dart';
import 'package:zolofund/features/routes/route_split_sheet.dart';
import 'package:zolofund/shared/widgets/app_card.dart';
import 'package:zolofund/shared/widgets/bottom_nav.dart';
import 'package:zolofund/shared/widgets/skeleton.dart';

final _routesProvider = FutureProvider.autoDispose<List<AppRoute>>((ref) {
  return ref.watch(settingsServiceProvider).routes();
});

class SettingsScreen extends ConsumerWidget {
  const SettingsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(authControllerProvider).user;
    final isChit = AppType.userIsChit(user);
    final features = ref.watch(mobileParityProvider).asData?.value ?? const <String>{};
    final t = T.of(ref);
    final lang = ref.watch(languageProvider);
    final voiceOn = ref.watch(voiceAssistProvider);
    final canManageRoutes = user?.role == UserRole.admin ||
        user?.role == UserRole.superadmin ||
        user?.role == UserRole.developer;

    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        title: Text(t.x('set.title')),
        centerTitle: true,
        leading: IconButton(
          icon: const Icon(Icons.arrow_back),
          onPressed: () =>
              context.canPop() ? context.pop() : context.go('/dashboard'),
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (features.contains('imports'))
            ListTile(
              leading: const Icon(Icons.upload_file),
              title: Text(t.x('set.import_customers')),
              onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(
                builder: (_) => const CustomerImportScreen(),
              )),
            ),
          if (features.contains('requests'))
            ListTile(
              leading: const Icon(Icons.extension_outlined),
              title: Text(t.x('enterprise.moduleRequests')),
              onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(
                builder: (_) => const ModuleRequestsScreen(),
              )),
            ),
          _ProfileCard(
            name: user?.name ?? '—',
            email: user?.email ?? '',
            role: user?.role.name ?? '',
          ),
          const SizedBox(height: 16),
          _Section(
            title: t.x('set.preferences'),
            child: Column(
              children: [
                _PrefRow(
                  icon: Icons.translate_rounded,
                  iconColor: AppColors.info,
                  iconBg: AppColors.infoBg,
                  label: t.x('set.language'),
                  trailing: Text(
                    lang.nativeName,
                    style: AppTypography.bodyLarge.copyWith(
                      color: AppColors.primary,
                    ),
                  ),
                  onTap: () => _pickLanguage(context, ref, lang),
                ),
                Divider(height: 1, color: AppColors.border),
                _PrefSwitchRow(
                  icon: Icons.record_voice_over_rounded,
                  iconColor: AppColors.purple,
                  iconBg: AppColors.purpleBg,
                  label: t.x('set.voice_assist'),
                  subtitle: t.x('set.voice_assist_hint'),
                  value: voiceOn,
                  onChanged: (bool v) =>
                      ref.read(voiceAssistProvider.notifier).setEnabled(v),
                ),
                Divider(height: 1, color: AppColors.border),
                // Text size (U6) - app-wide scaler, persisted.
                ListTile(
                  leading: Container(
                    padding: const EdgeInsets.all(8),
                    decoration: BoxDecoration(
                      color: AppColors.primaryLight,
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: Icon(
                      Icons.format_size,
                      size: 20,
                      color: AppColors.primary,
                    ),
                  ),
                  title: const Text('Text size'),
                  trailing: Consumer(
                    builder: (context, ref, _) {
                      final scale = ref.watch(textScaleProvider);
                      return DropdownButton<double>(
                        value: scale,
                        underline: const SizedBox.shrink(),
                        items: const [
                          DropdownMenuItem(value: 0.9, child: Text('Small')),
                          DropdownMenuItem(value: 1.0, child: Text('Normal')),
                          DropdownMenuItem(value: 1.15, child: Text('Large')),
                          DropdownMenuItem(
                            value: 1.3,
                            child: Text('Extra large'),
                          ),
                        ],
                        onChanged: (v) {
                          if (v != null) {
                            ref.read(textScaleProvider.notifier).set(v);
                          }
                        },
                      );
                    },
                  ),
                ),
                Divider(height: 1, color: AppColors.border),
                // Simple mode (U4) - reduced More menu for daily field work.
                Consumer(
                  builder: (context, ref, _) {
                    final simple = ref.watch(simpleModeProvider);
                    return _PrefSwitchRow(
                      icon: Icons.dashboard_customize_outlined,
                      iconColor: AppColors.primary,
                      iconBg: AppColors.primaryLight,
                      label: 'Simple mode',
                      subtitle: 'Show only daily-work items in the More menu',
                      value: simple,
                      onChanged: (bool v) =>
                          ref.read(simpleModeProvider.notifier).set(v),
                    );
                  },
                ),
                Divider(height: 1, color: AppColors.border),
                Consumer(
                  builder: (context, ref, _) {
                    final darkMode = ref.watch(darkModeProvider);
                    return _PrefSwitchRow(
                      icon: Icons.dark_mode_outlined,
                      iconColor: AppColors.info,
                      iconBg: AppColors.infoBg,
                      label: 'Dark mode',
                      subtitle: 'Use the dark shell and tenant accent colour',
                      value: darkMode,
                      onChanged: (bool v) =>
                          ref.read(darkModeProvider.notifier).set(v),
                    );
                  },
                ),
                // Server endpoint is infrastructure: developer portal only,
                // never shown to a tenant's users.
                if (user?.role == UserRole.developer) ...[
                  Divider(height: 1, color: AppColors.border),
                  Consumer(
                    builder: (context, ref, _) {
                      final apiUrl = ref.watch(apiBaseUrlProvider);
                      return _PrefRow(
                        icon: Icons.dns_outlined,
                        iconColor: AppColors.warning,
                        iconBg: AppColors.warningBg,
                        label: 'API server',
                        trailing: Flexible(
                          child: Text(
                            apiUrl ?? 'Default',
                            style: AppTypography.caption.copyWith(
                              color: AppColors.accent,
                            ),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            textAlign: TextAlign.right,
                          ),
                        ),
                        onTap: () => _editApiBaseUrl(context, ref),
                      );
                    },
                  ),
                ],
                if (_moduleOptions(user).length > 1) ...[
                  Divider(height: 1, color: AppColors.border),
                  _ModuleSwitcherRow(
                    user: user!,
                    onChanged: (appType) =>
                        _switchModule(context, ref, appType),
                  ),
                ],
              ],
            ),
          ),
          if (!isChit) ...[
            const SizedBox(height: 16),
            _Section(
              title: t.x('set.routes'),
              trailing: canManageRoutes
                  ? Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        if ((ref.watch(_routesProvider).valueOrNull ?? const <AppRoute>[]).isNotEmpty)
                          TextButton.icon(
                            icon: const Icon(Icons.call_split_rounded, size: 16),
                            label: const Text('Split'),
                            onPressed: () async {
                              final routes = ref.read(_routesProvider).valueOrNull ?? const <AppRoute>[];
                              final changed = await RouteSplitSheet.show(context, routes);
                              if (changed == true) {
                                ref.invalidate(_routesProvider);
                              }
                            },
                          ),
                        TextButton.icon(
                          icon: const Icon(Icons.add, size: 16),
                          label: Text(t.x('set.add_route')),
                          onPressed: () => _showAddRoute(context, ref),
                        ),
                      ],
                    )
                  : null,
              child: ref.watch(_routesProvider).when(
                    loading: () => const Skeleton(
                      height: 80,
                      borderRadius: AppTokens.radiusSm,
                    ),
                    error: (e, _) => Text(
                      customerError(context, e),
                      style: AppTypography.body.copyWith(color: AppColors.danger),
                    ),
                    data: (routes) => routes.isEmpty
                        ? Padding(
                            padding: const EdgeInsets.symmetric(vertical: 12),
                            child: Text(
                              t.x('set.no_routes'),
                              style: AppTypography.body
                                  .copyWith(color: AppColors.textSecondary),
                            ),
                          )
                        : Column(
                            children: routes
                                .map(
                                  (r) => _RouteRow(
                                    route: r,
                                    t: t,
                                    onTap: canManageRoutes
                                        ? () => _showManageRoute(context, ref, r)
                                        : null,
                                  ),
                                )
                                .toList(),
                          ),
                  ),
            ),
          ],
          const SizedBox(height: 16),
          // SET-05: Features / Theme stay out of scope on mobile, and Data wipe is
          // web-only by design (destructive, needs the web confirmation flow).
          _Section(
            title: t.x('set.account'),
            child: Column(
              children: [
                if (user?.role == UserRole.admin ||
                    user?.role == UserRole.superadmin ||
                    user?.role == UserRole.developer) ...[
                  if (user?.role == UserRole.superadmin) ...[
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading: Icon(
                        Icons.account_circle_outlined,
                        color: AppColors.primary,
                      ),
                      title: Text(
                        'Superadmin Profile',
                        style: AppTypography.bodyLarge,
                      ),
                      subtitle: Text(
                        'Profile, password, plan, and invoices',
                        style: AppTypography.caption,
                      ),
                      trailing: Icon(
                        Icons.chevron_right,
                        color: AppColors.textLight,
                      ),
                      onTap: () => context.push('/profile'),
                    ),
                    Divider(height: 1, color: AppColors.border),
                    // SET-05: superadmin entries the web sidebar has (routes already exist).
                    for (final (icon, label, path) in [
                      (Icons.handshake_outlined, t.x('set.affiliate'), '/microlending/affiliate'),
                      (Icons.add_business_outlined, t.x('br.title'), '/microlending/branches'),
                    ]) ...[
                      ListTile(
                        contentPadding: EdgeInsets.zero,
                        leading: Icon(icon, color: AppColors.primary),
                        title: Text(label, style: AppTypography.bodyLarge),
                        trailing: Icon(Icons.chevron_right, color: AppColors.textLight),
                        onTap: () => context.push(path),
                      ),
                      Divider(height: 1, color: AppColors.border),
                    ],
                  ] else ...[
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading: Icon(
                        Icons.account_circle_outlined,
                        color: AppColors.primary,
                      ),
                      title: Text(
                        'My Profile',
                        style: AppTypography.bodyLarge,
                      ),
                      subtitle: Text(
                        'Edit details, change password',
                        style: AppTypography.caption,
                      ),
                      trailing: Icon(
                        Icons.chevron_right,
                        color: AppColors.textLight,
                      ),
                      onTap: () => context.push('/profile'),
                    ),
                    Divider(height: 1, color: AppColors.border),
                  ],
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: Icon(
                      Icons.manage_accounts_outlined,
                      color: AppColors.primary,
                    ),
                    title: Text(
                      'Users & Agents',
                      style: AppTypography.bodyLarge,
                    ),
                    subtitle: Text(
                      'Create and manage team accounts',
                      style: AppTypography.caption,
                    ),
                    trailing: Icon(
                      Icons.chevron_right,
                      color: AppColors.textLight,
                    ),
                    onTap: () => context.push(
                      user?.role == UserRole.developer
                          ? '/admin/users'
                          : '/admin/team',
                    ),
                  ),
                  if (!isChit) ...[
                    Divider(height: 1, color: AppColors.border),
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading: Icon(
                        Icons.bolt_outlined,
                        color: AppColors.primary,
                      ),
                      title: Text(
                        t.x('set.penalty'),
                        style: AppTypography.bodyLarge,
                      ),
                      subtitle: Text(
                        t.x('set.penalty_subtitle'),
                        style: AppTypography.caption,
                      ),
                      trailing: Icon(
                        Icons.chevron_right,
                        color: AppColors.textLight,
                      ),
                      onTap: () => context.push('/settings/penalty'),
                    ),
                  ],
                  Divider(height: 1, color: AppColors.border),
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: Icon(
                      Icons.account_balance_wallet_outlined,
                      color: AppColors.primary,
                    ),
                    title: Text(
                      t.x('set.payment'),
                      style: AppTypography.bodyLarge,
                    ),
                    subtitle: Text(
                      t.x('set.payment_subtitle'),
                      style: AppTypography.caption,
                    ),
                    trailing: Icon(
                      Icons.chevron_right,
                      color: AppColors.textLight,
                    ),
                    onTap: () => context.push('/settings/payment'),
                  ),
                  Divider(height: 1, color: AppColors.border),
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: Icon(
                      Icons.hub_outlined,
                      color: AppColors.primary,
                    ),
                    title: Text(
                      'Integrations',
                      style: AppTypography.bodyLarge,
                    ),
                    subtitle: Text(
                      'Configure NACH, Razorpay, MSG91, SMTP, and KYC',
                      style: AppTypography.caption,
                    ),
                    trailing: Icon(
                      Icons.chevron_right,
                      color: AppColors.textLight,
                    ),
                    onTap: () => context.push('/settings/integrations'),
                  ),
                  // NOT-04: hidden without the WhatsApp/SMS add-on, as on web.
                  if (user?.whatsappSmsEnabled ?? false) ...[
                  Divider(height: 1, color: AppColors.border),
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: Icon(
                      Icons.notifications_active_outlined,
                      color: AppColors.primary,
                    ),
                    title: Text(
                      t.x('set.notifications'),
                      style: AppTypography.bodyLarge,
                    ),
                    subtitle: Text(
                      t.x('set.notif_subtitle'),
                      style: AppTypography.caption,
                    ),
                    trailing: Icon(
                      Icons.chevron_right,
                      color: AppColors.textLight,
                    ),
                    onTap: () => context.push('/settings/notifications'),
                  ),
                  ] else ...[
                    Divider(height: 1, color: AppColors.border),
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading: Icon(
                        Icons.notifications_active_outlined,
                        color: AppColors.textSecondary,
                      ),
                      title: Text(
                        t.x('set.notifications'),
                        style: AppTypography.bodyLarge,
                      ),
                      subtitle: Text(
                        t.x('set.notif_subtitle'),
                        style: AppTypography.caption,
                      ),
                      trailing: const PlanLockBadge(),
                      onTap: () => showPlanUpgradeSheet(
                        context,
                        ref,
                        featureKey: 'whatsapp_sms',
                      ),
                    ),
                  ],
                  if (!isChit) ...[
                    Divider(height: 1, color: AppColors.border),
                    () {
                      final isBureauSubscribed =
                          user?.isAddonSubscribed('bureau') == true;
                      return ListTile(
                        contentPadding: EdgeInsets.zero,
                        leading: Icon(
                          Icons.assignment_ind_outlined,
                          color: isBureauSubscribed
                              ? AppColors.primary
                              : AppColors.warning,
                        ),
                        title: Row(
                          children: [
                            Flexible(
                              child: Text(
                                'Bureau Pull Configuration',
                                style: AppTypography.bodyLarge,
                              ),
                            ),
                            if (!isBureauSubscribed) ...[
                              const SizedBox(width: 8),
                              Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 6,
                                  vertical: 2,
                                ),
                                decoration: BoxDecoration(
                                  color: AppColors.warningBg,
                                  borderRadius: BorderRadius.circular(6),
                                  border: Border.all(
                                    color: AppColors.warning.withAlpha(120),
                                  ),
                                ),
                                child: const Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    Icon(
                                      Icons.lock_rounded,
                                      size: 10,
                                      color: AppColors.warning,
                                    ),
                                    SizedBox(width: 3),
                                    Text(
                                      'LOCKED',
                                      style: TextStyle(
                                        color: AppColors.warning,
                                        fontSize: 9.5,
                                        fontWeight: FontWeight.w800,
                                        letterSpacing: 0.3,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ],
                        ),
                        subtitle: Text(
                          isBureauSubscribed
                              ? 'Configure CRIF bureau pull API credentials'
                              : 'Included in higher plans · Instant CRIF High Mark credit reports',
                          style: AppTypography.caption,
                        ),
                        trailing: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            if (!isBureauSubscribed)
                              Container(
                                margin: const EdgeInsets.only(right: 6),
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 8,
                                  vertical: 3,
                                ),
                                decoration: BoxDecoration(
                                  color: AppColors.primaryLight,
                                  borderRadius: BorderRadius.circular(6),
                                ),
                                child: Text(
                                  'Upgrade',
                                  style: AppTypography.extraTiny.copyWith(
                                    color: AppColors.primaryDark,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                              ),
                            Icon(
                              Icons.chevron_right,
                              color: AppColors.textLight,
                            ),
                          ],
                        ),
                        onTap: isBureauSubscribed
                            ? () => context.push('/settings/bureau')
                            : () => showPlanUpgradeSheet(
                                  context,
                                  ref,
                                  featureKey: 'bureau',
                                ),
                      );
                    }(),
                    Divider(height: 1, color: AppColors.border),
                    () {
                      final isNpaSubscribed =
                          user?.isAddonSubscribed('npa') == true;
                      return ListTile(
                        contentPadding: EdgeInsets.zero,
                        leading: Icon(
                          Icons.warning_amber_outlined,
                          color: isNpaSubscribed
                              ? AppColors.primary
                              : AppColors.warning,
                        ),
                        title: Row(
                          children: [
                            Flexible(
                              child: Text(
                                'NPA Status Rules',
                                style: AppTypography.bodyLarge,
                              ),
                            ),
                            if (!isNpaSubscribed) ...[
                              const SizedBox(width: 8),
                              Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 6,
                                  vertical: 2,
                                ),
                                decoration: BoxDecoration(
                                  color: AppColors.warningBg,
                                  borderRadius: BorderRadius.circular(6),
                                  border: Border.all(
                                    color: AppColors.warning.withAlpha(120),
                                  ),
                                ),
                                child: const Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    Icon(
                                      Icons.lock_rounded,
                                      size: 10,
                                      color: AppColors.warning,
                                    ),
                                    SizedBox(width: 3),
                                    Text(
                                      'LOCKED',
                                      style: TextStyle(
                                        color: AppColors.warning,
                                        fontSize: 9.5,
                                        fontWeight: FontWeight.w800,
                                        letterSpacing: 0.3,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ],
                        ),
                        subtitle: Text(
                          isNpaSubscribed
                              ? 'Configure overdue days and automated penalties'
                              : 'Included in higher plans · Overdue classification and provisioning engine',
                          style: AppTypography.caption,
                        ),
                        trailing: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            if (!isNpaSubscribed)
                              Container(
                                margin: const EdgeInsets.only(right: 6),
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 8,
                                  vertical: 3,
                                ),
                                decoration: BoxDecoration(
                                  color: AppColors.primaryLight,
                                  borderRadius: BorderRadius.circular(6),
                                ),
                                child: Text(
                                  'Upgrade',
                                  style: AppTypography.extraTiny.copyWith(
                                    color: AppColors.primaryDark,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                              ),
                            Icon(
                              Icons.chevron_right,
                              color: AppColors.textLight,
                            ),
                          ],
                        ),
                        onTap: isNpaSubscribed
                            ? () => context.push('/settings/npa')
                            : () => showPlanUpgradeSheet(
                                  context,
                                  ref,
                                  featureKey: 'npa',
                                ),
                      );
                    }(),
                  ],
                  Divider(height: 1, color: AppColors.border),
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: Icon(
                      Icons.security_outlined,
                      color: AppColors.primary,
                    ),
                    title: Text(
                      t.x('sec.title'),
                      style: AppTypography.bodyLarge,
                    ),
                    subtitle: Text(
                      t.x('sec.subtitle'),
                      style: AppTypography.caption,
                    ),
                    trailing: Icon(
                      Icons.chevron_right,
                      color: AppColors.textLight,
                    ),
                    onTap: () => context.push('/settings/security'),
                  ),
                  Divider(height: 1, color: AppColors.border),
                  // The business owner's call (colour, receipt PDFs), not an admin's.
                  if (user?.role == UserRole.superadmin ||
                      user?.role == UserRole.developer) ...[
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading: Icon(
                        Icons.palette_outlined,
                        color: AppColors.primary,
                      ),
                      title: Text(
                        t.x('brand.title'),
                        style: AppTypography.bodyLarge,
                      ),
                      subtitle: Text(
                        t.x('brand.subtitle'),
                        style: AppTypography.caption,
                      ),
                      trailing: Icon(
                        Icons.chevron_right,
                        color: AppColors.textLight,
                      ),
                      onTap: () => context.push('/settings/branding'),
                    ),
                    Divider(height: 1, color: AppColors.border),
                  ],
                ],
                if (user?.role == UserRole.developer) ...[
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: Icon(Icons.tune, color: AppColors.primary),
                    title:
                        Text(t.x('sys.title'), style: AppTypography.bodyLarge),
                    subtitle:
                        Text(t.x('sys.subtitle'), style: AppTypography.caption),
                    trailing: Icon(
                      Icons.chevron_right,
                      color: AppColors.textLight,
                    ),
                    onTap: () => context.push('/settings/system'),
                  ),
                  Divider(height: 1, color: AppColors.border),
                ],
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: Icon(
                    Icons.policy_outlined,
                    color: AppColors.primary,
                  ),
                  title: const Text(
                    'Privacy Policy & Terms',
                    style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
                  ),
                  subtitle: Text(
                    'Data protection, Play Store safety & SaaS terms',
                    style: TextStyle(fontSize: 12, color: AppColors.textSecondary),
                  ),
                  trailing: Icon(
                    Icons.open_in_new,
                    size: 18,
                    color: AppColors.textLight,
                  ),
                  onTap: () => launchUrl(
                    Uri.parse('https://zolofunds.com/privacy'),
                    mode: LaunchMode.externalApplication,
                  ),
                ),
                Divider(height: 1, color: AppColors.border),
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: Icon(
                    Icons.delete_outline_rounded,
                    color: AppColors.danger,
                  ),
                  title: const Text(
                    'Request Account Deletion',
                    style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
                  ),
                  subtitle: Text(
                    'Submit data & profile purge request',
                    style: TextStyle(fontSize: 12, color: AppColors.textSecondary),
                  ),
                  trailing: Icon(
                    Icons.open_in_new,
                    size: 18,
                    color: AppColors.textLight,
                  ),
                  onTap: () => launchUrl(
                    Uri.parse('https://zolofunds.com/delete-account'),
                    mode: LaunchMode.externalApplication,
                  ),
                ),
                Divider(height: 1, color: AppColors.border),
                _ActionRow(
                  icon: Icons.logout_rounded,
                  label: t.x('set.logout'),
                  color: AppColors.danger,
                  onTap: () => _confirmLogout(context, ref),
                ),
              ],
            ),
          ),
          const SizedBox(height: 24),
          Center(
            child: Text('ZoloFund v0.1.0', style: AppTypography.caption),
          ),
          const SizedBox(height: 16),
        ],
      ),
      bottomNavigationBar: const AppBottomNav(currentRoute: '/settings'),
    );
  }

  Future<void> _showAddRoute(BuildContext context, WidgetRef ref) async {
    final t = T.of(ref);
    final ctrl = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppTokens.radius),
        ),
        title: Text(t.x('set.add_route')),
        content: TextField(
          controller: ctrl,
          autofocus: true,
          decoration: InputDecoration(
            labelText: t.x('set.route_name'),
            border: OutlineInputBorder(
              borderRadius: BorderRadius.circular(AppTokens.radiusSm),
            ),
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: Text(t.x('common.cancel')),
          ),
          ElevatedButton(
            style: ElevatedButton.styleFrom(
              backgroundColor: AppColors.primary,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(AppTokens.radiusSm),
              ),
            ),
            onPressed: () => Navigator.pop(ctx, true),
            child: Text(
              t.x('btn.create'),
              style: const TextStyle(color: Colors.white),
            ),
          ),
        ],
      ),
    );
    if (ok == true && ctrl.text.trim().isNotEmpty && context.mounted) {
      await ref
          .read(settingsServiceProvider)
          .createRoute(name: ctrl.text.trim());
      ref.invalidate(_routesProvider);
    }
  }

  Future<void> _showManageRoute(
    BuildContext context,
    WidgetRef ref,
    AppRoute route,
  ) {
    return showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (_) => _ManageRouteSheet(
        route: route,
        onChanged: () => ref.invalidate(_routesProvider),
      ),
    );
  }

  Future<void> _pickLanguage(
    BuildContext context,
    WidgetRef ref,
    AppLang current,
  ) async {
    final picked = await showModalBottomSheet<AppLang>(
      context: context,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 14, 20, 18),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Center(
                child: Container(
                  width: 40,
                  height: 4,
                  decoration: BoxDecoration(
                    color: AppColors.border,
                    borderRadius: BorderRadius.circular(2),
                  ),
                ),
              ),
              const SizedBox(height: 14),
              Text(
                T.of(ref).x('set.choose_language'),
                style: AppTypography.sectionTitle,
              ),
              const SizedBox(height: 12),
              for (final lang in AppLang.values)
                _LangTile(
                  lang: lang,
                  selected: lang == current,
                  onTap: () => Navigator.of(ctx).pop(lang),
                ),
              const SizedBox(height: 6),
            ],
          ),
        ),
      ),
    );
    if (picked != null && picked != current) {
      await ref.read(languageProvider.notifier).set(picked);
    }
  }

  List<String> _moduleOptions(User? user) {
    if (user == null) return const <String>[];
    return <String>{user.appType, ...user.enabledModules}
        .map(AppType.normalize)
        .where(AppType.isSupported)
        .toList(growable: false);
  }

  Future<void> _switchModule(
    BuildContext context,
    WidgetRef ref,
    String appType,
  ) async {
    await ref.read(authControllerProvider.notifier).setActiveAppType(appType);
    if (!context.mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text('Switched to ${AppType.label(appType)}')),
    );
    context.go(AppType.landingRoute(appType));
  }

  Future<void> _editApiBaseUrl(BuildContext context, WidgetRef ref) async {
    final current = ref.read(apiBaseUrlProvider) ?? kDefaultBaseUrl;
    final ctrl = TextEditingController(text: current);
    String? error;
    final picked = await showDialog<String?>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setLocal) => AlertDialog(
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(AppTokens.radius),
          ),
          title: const Text('API server'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              TextField(
                controller: ctrl,
                keyboardType: TextInputType.url,
                decoration: InputDecoration(
                  labelText: 'Base URL',
                  hintText: kDefaultBaseUrl,
                  errorText: error,
                  border: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(AppTokens.radiusSm),
                  ),
                ),
              ),
              const SizedBox(height: 8),
              Text(
                'Use a full URL ending with /api/v1. Leave empty to restore default.',
                style: AppTypography.caption,
              ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx),
              child: const Text('Cancel'),
            ),
            TextButton(
              onPressed: () => Navigator.pop(ctx, ''),
              child: const Text('Use default'),
            ),
            ElevatedButton(
              style: ElevatedButton.styleFrom(
                backgroundColor: AppColors.primary,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(AppTokens.radiusSm),
                ),
              ),
              onPressed: () {
                final value = ctrl.text.trim();
                if (value.isEmpty) {
                  Navigator.pop(ctx, '');
                  return;
                }
                final uri = Uri.tryParse(value);
                if (uri == null ||
                    !uri.hasScheme ||
                    (uri.scheme != 'http' && uri.scheme != 'https') ||
                    uri.host.isEmpty ||
                    !value.endsWith('/api/v1')) {
                  setLocal(() {
                    error = 'Enter a valid http(s) URL ending with /api/v1';
                  });
                  return;
                }
                Navigator.pop(ctx, value);
              },
              child: const Text('Save', style: TextStyle(color: Colors.white)),
            ),
          ],
        ),
      ),
    );
    ctrl.dispose();
    if (picked == null) return;
    await ref
        .read(apiBaseUrlProvider.notifier)
        .set(picked.isEmpty ? null : picked);
    if (!context.mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('API server updated')),
    );
  }

  Future<void> _confirmLogout(BuildContext context, WidgetRef ref) async {
    final t = T.of(ref);
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppTokens.radius),
        ),
        title: Text(t.x('set.logout')),
        content: Text(t.x('set.logout_confirm')),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: Text(t.x('common.cancel')),
          ),
          ElevatedButton(
            style: ElevatedButton.styleFrom(
              backgroundColor: AppColors.danger,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(AppTokens.radiusSm),
              ),
            ),
            onPressed: () => Navigator.pop(ctx, true),
            child: Text(
              t.x('set.logout'),
              style: const TextStyle(color: Colors.white),
            ),
          ),
        ],
      ),
    );
    if (ok == true) {
      ref.read(authControllerProvider.notifier).logout();
    }
  }
}

class _ProfileCard extends StatelessWidget {
  const _ProfileCard({
    required this.name,
    required this.email,
    required this.role,
  });
  final String name, email, role;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: AppColors.primary,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(
          color: Colors.white.withAlpha(35),
          width: 1.2,
        ),
        boxShadow: [
          BoxShadow(
            color: AppColors.primary.withAlpha(75),
            blurRadius: 18,
            offset: const Offset(0, 6),
          ),
          BoxShadow(
            color: Colors.black.withAlpha(20),
            blurRadius: 6,
            offset: const Offset(0, 2),
          ),
        ],
      ),
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          borderRadius: BorderRadius.circular(20),
          onTap: () => context.push('/profile'),
          child: Padding(
            padding: const EdgeInsets.all(18),
            child: Row(
              children: [
                Container(
                  width: 54,
                  height: 54,
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(16),
                    boxShadow: [
                      BoxShadow(
                        color: Colors.black.withAlpha(25),
                        blurRadius: 10,
                        offset: const Offset(0, 3),
                      ),
                    ],
                  ),
                  alignment: Alignment.center,
                  child: Text(
                    name.isNotEmpty ? name[0].toUpperCase() : '?',
                    style: TextStyle(
                      color: AppColors.primary,
                      fontSize: 22,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
                const SizedBox(width: 16),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Flexible(
                            child: Text(
                              name,
                              style: const TextStyle(
                                color: Colors.white,
                                fontSize: 17.5,
                                fontWeight: FontWeight.w700,
                                letterSpacing: -0.2,
                              ),
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                          const SizedBox(width: 6),
                          Icon(
                            Icons.edit_outlined,
                            color: Colors.white.withAlpha(160),
                            size: 15,
                          ),
                        ],
                      ),
                      if (email.isNotEmpty) ...[
                        const SizedBox(height: 3),
                        Text(
                          email,
                          style: TextStyle(
                            color: Colors.white.withAlpha(170),
                            fontSize: 12.5,
                          ),
                        ),
                      ],
                      const SizedBox(height: 6),
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 8,
                          vertical: 2,
                        ),
                        decoration: BoxDecoration(
                          color: Colors.white.withAlpha(24),
                          borderRadius: BorderRadius.circular(6),
                        ),
                        child: Text(
                          role.toUpperCase(),
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 10,
                            fontWeight: FontWeight.w700,
                            letterSpacing: 0.5,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _RouteRow extends StatelessWidget {
  const _RouteRow({required this.route, required this.t, this.onTap});
  final AppRoute route;
  final T t;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: Row(
          children: [
            Container(
              width: 36,
              height: 36,
              decoration: BoxDecoration(
                color: AppColors.infoBg,
                borderRadius: BorderRadius.circular(AppTokens.radiusSm),
              ),
              child: const Icon(
                Icons.route_outlined,
                color: AppColors.info,
                size: 18,
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(route.name, style: AppTypography.bodyLarge),
                  if (route.agentName != null)
                    Text(route.agentName!, style: AppTypography.caption),
                ],
              ),
            ),
            Text(
              '${route.customerCount} ${t.x('set.customers_suffix')}',
              style: AppTypography.caption,
            ),
          ],
        ),
      ),
    );
  }
}

class _ManageRouteSheet extends ConsumerStatefulWidget {
  const _ManageRouteSheet({required this.route, required this.onChanged});
  final AppRoute route;
  final VoidCallback onChanged;

  @override
  ConsumerState<_ManageRouteSheet> createState() => _ManageRouteSheetState();
}

class _ManageRouteSheetState extends ConsumerState<_ManageRouteSheet> {
  late AppRoute _route;
  late Future<List<Map<String, dynamic>>> _agents;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _route = widget.route;
    _agents = ref.read(settingsServiceProvider).agents();
  }

  Future<void> _apply(
    Future<void> Function() action, {
    bool close = false,
  }) async {
    setState(() => _busy = true);
    try {
      await action();
      widget.onChanged();
      if (!mounted) return;
      if (close) {
        Navigator.pop(context);
      } else {
        final routes = await ref.read(settingsServiceProvider).routes();
        if (mounted) {
          setState(() => _route = routes.firstWhere((r) => r.id == _route.id));
        }
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(customerError(context, error))));
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _rename() async {
    final t = T.of(ref);
    final controller = TextEditingController(text: _route.name);
    final name = await showDialog<String>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: Text(t.x('set.edit_route')),
        content: TextField(
          controller: controller,
          autofocus: true,
          decoration: InputDecoration(labelText: t.x('set.route_name')),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialog),
            child: Text(t.x('common.cancel')),
          ),
          TextButton(
            onPressed: () => Navigator.pop(dialog, controller.text.trim()),
            child: Text(t.x('common.save')),
          ),
        ],
      ),
    );
    controller.dispose();
    if (name != null && name.isNotEmpty && name != _route.name) {
      await _apply(
        () => ref.read(settingsServiceProvider).updateRoute(_route.id, name),
      );
    }
  }

  Future<void> _delete() async {
    final t = T.of(ref);
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: Text(t.x('set.delete_route')),
        content: Text(t.x('set.delete_route_confirm')),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialog, false),
            child: Text(t.x('common.cancel')),
          ),
          TextButton(
            onPressed: () => Navigator.pop(dialog, true),
            child: Text(t.x('set.delete_route')),
          ),
        ],
      ),
    );
    if (confirmed == true) {
      await _apply(
        () => ref.read(settingsServiceProvider).deleteRoute(_route.id),
        close: true,
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = T.of(ref);
    return SafeArea(
      child: Padding(
        padding: EdgeInsets.fromLTRB(
          16,
          16,
          16,
          MediaQuery.viewInsetsOf(context).bottom + 16,
        ),
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(_route.name, style: AppTypography.sectionTitle),
              Text('${_route.customerCount} ${t.x('set.customers_suffix')}'),
              if (_busy) const LinearProgressIndicator(),
              ListTile(
                leading: const Icon(Icons.edit_outlined),
                title: Text(t.x('set.edit_route')),
                enabled: !_busy,
                onTap: _rename,
              ),
              FutureBuilder<List<Map<String, dynamic>>>(
                future: _agents,
                builder: (context, snapshot) {
                  if (!snapshot.hasData) {
                    return const CircularProgressIndicator();
                  }
                  final allAgents = snapshot.data!;
                  bool isOtherBranch(Map<String, dynamic> agent) {
                    final agentBranchId = agent['branchId'] as String?;
                    return _route.branchId != null &&
                        agentBranchId != null &&
                        agentBranchId != _route.branchId;
                  }

                  String agentLabel(Map<String, dynamic> agent, bool isOther) {
                    final name = agent['name'] as String? ?? '';
                    if (!isOther) return name;
                    final branch = agent['branch'] as Map<String, dynamic>?;
                    final branchName = (branch?['name'] as String?)?.trim() ?? '';
                    final suffix = branchName.isNotEmpty
                        ? ' ($branchName - ${t.x('set.other_branch_disabled')})'
                        : ' (${t.x('set.other_branch_disabled')})';
                    return '$name$suffix';
                  }

                  return Column(
                    children: [
                      DropdownButtonFormField<String>(
                        key: ValueKey('primary-${_route.agentId}'),
                        initialValue: _route.agentId ?? '',
                        decoration: InputDecoration(
                          labelText: t.x('set.primary_agent'),
                        ),
                        items: [
                          DropdownMenuItem(
                            value: '',
                            child: Text(t.x('set.clear_primary')),
                          ),
                          ...allAgents.map(
                            (agent) {
                              final other = isOtherBranch(agent);
                              final isCurrent = agent['id'] == _route.agentId;
                              return DropdownMenuItem<String>(
                                value: agent['id'] as String,
                                enabled: !other || isCurrent,
                                child: Text(
                                  agentLabel(agent, other),
                                  style: other
                                      ? TextStyle(
                                          color: AppColors.textSecondary.withAlpha(140),
                                          fontStyle: FontStyle.italic,
                                        )
                                      : null,
                                ),
                              );
                            },
                          ),
                        ],
                        onChanged: _busy
                            ? null
                            : (id) {
                                if (id != null && id.isNotEmpty) {
                                  final selected = allAgents.firstWhere(
                                    (a) => a['id'] == id,
                                    orElse: () => <String, dynamic>{},
                                  );
                                  if (isOtherBranch(selected) && id != _route.agentId) {
                                    ScaffoldMessenger.of(context).showSnackBar(
                                      SnackBar(content: Text(t.x('set.other_branch_disabled'))),
                                    );
                                    return;
                                  }
                                }
                                _apply(
                                  () => ref
                                      .read(settingsServiceProvider)
                                      .setPrimaryRouteAgent(
                                        _route.id,
                                        id?.isEmpty == true ? null : id,
                                      ),
                                );
                              },
                      ),
                      const SizedBox(height: 8),
                      Text(
                        t.x('set.shared_agents'),
                        style: AppTypography.bodyLarge,
                      ),
                      ..._route.sharedAgents.map(
                        (agent) => ListTile(
                          title: Text(agent.name),
                          trailing: IconButton(
                            tooltip: t.x('set.remove_agent'),
                            icon: const Icon(Icons.remove_circle_outline),
                            onPressed: _busy
                                ? null
                                : () => _apply(
                                      () => ref
                                          .read(settingsServiceProvider)
                                          .removeRouteAgent(
                                            _route.id,
                                            agent.id,
                                          ),
                                    ),
                          ),
                        ),
                      ),
                      DropdownButtonFormField<String>(
                        key: ValueKey('shared-${_route.sharedAgents.length}'),
                        decoration:
                            InputDecoration(labelText: t.x('set.assign_agent')),
                        items: allAgents
                            .where(
                              (agent) =>
                                  agent['id'] != _route.agentId &&
                                  !_route.sharedAgents.any(
                                    (assigned) => assigned.id == agent['id'],
                                  ),
                            )
                            .map(
                              (agent) {
                                final other = isOtherBranch(agent);
                                return DropdownMenuItem<String>(
                                  value: agent['id'] as String,
                                  enabled: !other,
                                  child: Text(
                                    agentLabel(agent, other),
                                    style: other
                                        ? TextStyle(
                                            color: AppColors.textSecondary.withAlpha(140),
                                            fontStyle: FontStyle.italic,
                                          )
                                        : null,
                                  ),
                                );
                              },
                            )
                            .toList(),
                        onChanged: _busy
                            ? null
                            : (id) {
                                if (id != null) {
                                  final selected = allAgents.firstWhere(
                                    (a) => a['id'] == id,
                                    orElse: () => <String, dynamic>{},
                                  );
                                  if (isOtherBranch(selected)) {
                                    ScaffoldMessenger.of(context).showSnackBar(
                                      SnackBar(content: Text(t.x('set.other_branch_disabled'))),
                                    );
                                    return;
                                  }
                                  _apply(
                                    () => ref
                                        .read(settingsServiceProvider)
                                        .assignRouteAgent(_route.id, id),
                                  );
                                }
                              },
                      ),
                    ],
                  );
                },
              ),
              const SizedBox(height: 16),
              TextButton.icon(
                onPressed: _busy ? null : _delete,
                icon: const Icon(Icons.delete_outline),
                label: Text(t.x('set.delete_route')),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ModuleSwitcherRow extends StatelessWidget {
  const _ModuleSwitcherRow({
    required this.user,
    required this.onChanged,
  });

  final User user;
  final ValueChanged<String> onChanged;

  List<String> get _options {
    return <String>{user.appType, ...user.enabledModules}
        .map(AppType.normalize)
        .where(AppType.isSupported)
        .toList(growable: false);
  }

  @override
  Widget build(BuildContext context) {
    final current = AppType.normalize(user.appType);

    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 12),
      child: Row(
        children: [
          Container(
            width: 36,
            height: 36,
            decoration: BoxDecoration(
              color: AppColors.successBg,
              borderRadius: BorderRadius.circular(AppTokens.radiusSm),
            ),
            child: const Icon(
              Icons.swap_horiz_rounded,
              color: AppColors.success,
              size: 18,
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Active module', style: AppTypography.bodyLarge),
                const SizedBox(height: 2),
                Text(
                  'Switch the API and navigation context',
                  style: AppTypography.caption,
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          DropdownButtonHideUnderline(
            child: DropdownButton<String>(
              value: _options.contains(current) ? current : _options.first,
              borderRadius: BorderRadius.circular(AppTokens.radiusSm),
              items: [
                for (final option in _options)
                  DropdownMenuItem(
                    value: option,
                    child: Text(
                      AppType.label(option),
                      style: AppTypography.body,
                    ),
                  ),
              ],
              onChanged: (value) {
                if (value != null && value != current) onChanged(value);
              },
            ),
          ),
        ],
      ),
    );
  }
}

class _ActionRow extends StatelessWidget {
  const _ActionRow({
    required this.icon,
    required this.label,
    required this.color,
    required this.onTap,
  });
  final IconData icon;
  final String label;
  final Color color;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(AppTokens.radiusSm),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 12),
        child: Row(
          children: [
            Icon(icon, color: color, size: 20),
            const SizedBox(width: 12),
            Expanded(
              child: Text(
                label,
                style: AppTypography.bodyLarge.copyWith(color: color),
              ),
            ),
            Icon(Icons.chevron_right, color: color.withAlpha(120), size: 18),
          ],
        ),
      ),
    );
  }
}

class _Section extends StatelessWidget {
  const _Section({required this.title, required this.child, this.trailing});
  final String title;
  final Widget child;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    return AppCard(
      margin: const EdgeInsets.only(bottom: 14),
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Text(title, style: AppTypography.sectionTitle),
              const Spacer(),
              if (trailing != null) trailing!,
            ],
          ),
          const SizedBox(height: 12),
          child,
        ],
      ),
    );
  }
}

class _PrefRow extends StatelessWidget {
  const _PrefRow({
    required this.icon,
    required this.iconColor,
    required this.iconBg,
    required this.label,
    required this.onTap,
    this.trailing,
  });
  final IconData icon;
  final Color iconColor, iconBg;
  final String label;
  final VoidCallback onTap;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(AppTokens.radiusSm),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 12),
        child: Row(
          children: [
            Container(
              width: 36,
              height: 36,
              decoration: BoxDecoration(
                color: iconBg,
                borderRadius: BorderRadius.circular(AppTokens.radiusSm),
              ),
              child: Icon(icon, color: iconColor, size: 18),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Text(label, style: AppTypography.bodyLarge),
            ),
            if (trailing != null) ...[
              trailing!,
              const SizedBox(width: 6),
            ],
            Icon(
              Icons.chevron_right,
              color: AppColors.textLight,
              size: 20,
            ),
          ],
        ),
      ),
    );
  }
}

class _PrefSwitchRow extends StatelessWidget {
  const _PrefSwitchRow({
    required this.icon,
    required this.iconColor,
    required this.iconBg,
    required this.label,
    required this.subtitle,
    required this.value,
    required this.onChanged,
  });
  final IconData icon;
  final Color iconColor, iconBg;
  final String label, subtitle;
  final bool value;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: () => onChanged(!value),
      borderRadius: BorderRadius.circular(AppTokens.radiusSm),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 12),
        child: Row(
          children: [
            Container(
              width: 36,
              height: 36,
              decoration: BoxDecoration(
                color: iconBg,
                borderRadius: BorderRadius.circular(AppTokens.radiusSm),
              ),
              child: Icon(icon, color: iconColor, size: 18),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(label, style: AppTypography.bodyLarge),
                  const SizedBox(height: 2),
                  Text(subtitle, style: AppTypography.caption),
                ],
              ),
            ),
            Switch.adaptive(
              value: value,
              onChanged: onChanged,
            ),
          ],
        ),
      ),
    );
  }
}

class _LangTile extends StatelessWidget {
  const _LangTile({
    required this.lang,
    required this.selected,
    required this.onTap,
  });
  final AppLang lang;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: selected ? AppColors.accentSoft : AppColors.surface,
      borderRadius: BorderRadius.circular(AppTokens.radiusSm),
      child: InkWell(
        borderRadius: BorderRadius.circular(AppTokens.radiusSm),
        onTap: onTap,
        child: Container(
          margin: const EdgeInsets.only(bottom: 6),
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(AppTokens.radiusSm),
            border: Border.all(
              color: selected ? AppColors.accent : AppColors.border,
            ),
          ),
          child: Row(
            children: [
              Container(
                width: 34,
                height: 34,
                decoration: BoxDecoration(
                  color: selected ? AppColors.primary : AppColors.background,
                  borderRadius: BorderRadius.circular(8),
                ),
                alignment: Alignment.center,
                child: Text(
                  lang.code.toUpperCase(),
                  style: AppTypography.tiny.copyWith(
                    color: selected ? Colors.white : AppColors.textSecondary,
                  ),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Text(lang.nativeName, style: AppTypography.bodyLarge),
              ),
              if (selected)
                Icon(
                  Icons.check_circle_rounded,
                  color: AppColors.accent,
                  size: 20,
                ),
            ],
          ),
        ),
      ),
    );
  }
}
