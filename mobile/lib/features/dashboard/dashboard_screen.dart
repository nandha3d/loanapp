import 'package:zolofund/core/l10n/customer_error.dart';
import 'package:zolofund/features/dashboard/widgets/secured_overview.dart';
// ignore_for_file: require_trailing_commas

import 'dart:math' as math;
import 'package:zolofund/features/dashboard/activity_dates.dart';
import 'widgets/collection_overview.dart';
import 'package:zolofund/core/network/authed_image.dart';
import 'package:zolofund/core/currency/currency_controller.dart';
import 'package:flutter/material.dart';
import 'package:zolofund/data/services/mobile_parity.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:url_launcher/url_launcher.dart';

import 'package:zolofund/core/auth/auth_controller.dart';
import 'package:zolofund/core/l10n/language_controller.dart';
import 'package:zolofund/core/theme/app_colors.dart';
import 'package:zolofund/core/theme/app_tokens.dart';
import 'package:zolofund/core/theme/app_typography.dart';
import 'package:zolofund/data/models/collection_entry.dart';
import 'package:zolofund/data/models/dashboard_summary.dart';
import 'package:zolofund/data/models/user.dart';
import 'package:zolofund/data/repositories/dashboard_repository.dart';
import 'package:zolofund/features/collection/collection_screen.dart'
    show
        collectionTodayProvider,
        collectionDashboardProvider,
        refreshCollectionViews,
        cachedCollectionTodayFor;
import 'package:zolofund/features/collection/quick_collect_sheet.dart';
import 'package:zolofund/features/dashboard/widgets/chit_dashboard_body.dart';
import 'package:zolofund/features/dashboard/widgets/collection_trend_card.dart';
import 'package:zolofund/features/dashboard/widgets/daily_collection_heat_map_card.dart';
import 'package:zolofund/features/dashboard/widgets/disbursement_trend_card.dart';
import 'package:zolofund/features/dashboard/widgets/interactive_portfolio_donut_card.dart';
import 'package:zolofund/features/dashboard/widgets/overdue_aging_card.dart';
import 'package:zolofund/features/onboarding/onboarding_overlay.dart';
import 'package:zolofund/features/onboarding/location_permission_overlay.dart';
import 'package:zolofund/shared/widgets/bottom_nav.dart';
import 'package:zolofund/shared/widgets/empty_state.dart';
import 'package:zolofund/shared/widgets/skeleton.dart';
import 'package:zolofund/features/dashboard/widgets/verify_upi_sheet.dart';
import 'package:zolofund/features/dashboard/widgets/action_center_card.dart';
import 'package:zolofund/features/collection/widgets/owner_daily_summary_button.dart';
import 'package:zolofund/features/search/omni_search_sheet.dart';
import 'package:zolofund/shared/widgets/module_app_bar_title.dart';
import 'package:zolofund/features/dashboard/widgets/dashboard_gps_widget.dart';
import 'package:zolofund/data/services/notifications_service.dart';
import 'package:zolofund/features/announcements/announcements_provider.dart';
import 'package:zolofund/features/announcements/announcement_popup_dialog.dart';
import 'package:zolofund/features/announcements/scrolling_announcement_bar.dart';

// Process-lifetime guard so rebuilds can't queue duplicate onboarding dialogs.
bool _onboardingRequested = false;
bool _announcementPopupShown = false;

class DashboardScreen extends ConsumerWidget {
  const DashboardScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(authControllerProvider).user;
    // Chit tenants get the chit-funds home (groups, auctions, subscriptions)
    // — the lending dashboard talks about loans/routes they don't have. Only
    // one of the two providers is watched, so only one API call fires.
    final isChit = AppType.userIsChit(user);
    if (user?.appType == AppType.autofinance ||
        user?.appType == AppType.goldloan) {
      return _SecuredLendingHome(appType: user!.appType);
    }
    final summary = isChit ? null : ref.watch(dashboardSummaryProvider);

    // First-run tour (U1) - no-ops once the seen flag is stored.
    if (!_onboardingRequested && user != null) {
      _onboardingRequested = true;
      WidgetsBinding.instance.addPostFrameCallback((_) async {
        ref.read(authControllerProvider.notifier).refreshProfile();
        if (!context.mounted) return;
        await maybeShowOnboarding(context, role: user.role.name);
        if (!context.mounted) return;
        await maybeRequestCorePermissions(context, t: T.of(ref));
        if (!context.mounted) return;
        await maybeRequestAlwaysLocation(
          context,
          ref,
          role: user.role.name,
          t: T.of(ref),
        );
      });
    }
    final t = T.of(ref);
    final fmt = ref.watch(currencyFmtProvider);
    final chitSummary = isChit ? ref.watch(chitDashboardSummaryProvider) : null;

    final announcementsAsync = ref.watch(activeAnnouncementsProvider);
    final scrollingList =
        announcementsAsync.asData?.value.scrolling ?? const [];
    final popupList = announcementsAsync.asData?.value.popups ?? const [];

    if (popupList.isNotEmpty && !_announcementPopupShown) {
      _announcementPopupShown = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (context.mounted) {
          AnnouncementPopupDialog.show(
            context,
            popupList.first,
            onDismissed: () => ref.invalidate(activeAnnouncementsProvider),
          );
        }
      });
    }

    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        title: ModuleAppBarTitle(
          title: AppType.label(user?.appType ?? AppType.microlending),
          subtitle: t.x('dash.title'),
        ),
        centerTitle: true,
        leading: IconButton(
          icon: const Icon(Icons.menu),
          // One menu, not two: this used to open a separate drawer that
          // duplicated most of what the "More" tab already lists. Point both
          // at the same screen instead of maintaining two overlapping menus.
          onPressed: () => context.push('/more'),
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.search),
            tooltip: 'Search',
            onPressed: () => OmniSearchSheet.show(context),
          ),
          IconButton(
            // NOT-03: unread badge, same total as the web bell.
            icon: Badge(
              isLabelVisible:
                  (ref.watch(unreadNotificationsCountProvider).asData?.value ??
                          0) >
                      0,
              label: Text(
                  '${ref.watch(unreadNotificationsCountProvider).asData?.value ?? 0}'),
              child: const Icon(Icons.notifications_outlined),
            ),
            onPressed: () async {
              await context.push('/notifications');
              ref.invalidate(unreadNotificationsCountProvider);
            },
          ),
          const SizedBox(width: 4),
        ],
      ),
      body: Column(
        children: [
          if (scrollingList.isNotEmpty)
            ScrollingAnnouncementBar(
              announcements: scrollingList,
              onDismissed: () => ref.invalidate(activeAnnouncementsProvider),
            ),
          Expanded(
            child: RefreshIndicator(
              color: AppColors.primary,
              onRefresh: () async {
                ref.invalidate(dailyCollectionHeatMapPointsProvider);
                ref.invalidate(mapPinsProvider);
                ref.invalidate(activeAnnouncementsProvider);
                ref.invalidate(unreadNotificationsCountProvider);
                await ref
                    .read(authControllerProvider.notifier)
                    .refreshProfile();
                return isChit
                    ? ref.refresh(chitDashboardSummaryProvider.future)
                    : ref.refresh(dashboardSummaryProvider.future);
              },
              child: isChit
                  ? chitSummary!.when(
                      loading: () {
                        final scopeKey = user != null
                            ? '${user.tenantSlug}_${user.id}'
                            : null;
                        final cached = DashboardRepository.cachedChitSummaryFor(
                                scopeKey) ??
                            DashboardRepository.cachedChitSummary;
                        if (cached != null) {
                          return ChitDashboardBody(
                            summary: cached,
                            fmt: fmt,
                            userName: user?.name ?? '',
                            t: t,
                          );
                        }
                        return const _LoadingSkeleton();
                      },
                      error: (err, _) {
                        final scopeKey = user != null
                            ? '${user.tenantSlug}_${user.id}'
                            : null;
                        final cached = DashboardRepository.cachedChitSummaryFor(
                                scopeKey) ??
                            DashboardRepository.cachedChitSummary;
                        if (cached != null) {
                          return ChitDashboardBody(
                            summary: cached,
                            fmt: fmt,
                            userName: user?.name ?? '',
                            t: t,
                          );
                        }
                        return _ErrorState(message: customerError(context, err));
                      },
                      data: (s) => ChitDashboardBody(
                        summary: s,
                        fmt: fmt,
                        userName: user?.name ?? '',
                        t: t,
                      ),
                    )
                  : summary!.when(
                      loading: () {
                        final scopeKey = user != null
                            ? '${user.tenantSlug}_${user.id}'
                            : null;
                        final cached =
                            DashboardRepository.cachedSummaryFor(scopeKey) ??
                                DashboardRepository.cachedSummary;
                        if (cached != null) {
                          return _DashboardBody(
                            summary: cached,
                            fmt: fmt,
                            userName: user?.name ?? '',
                            t: t,
                            responsive: user?.appType == AppType.microlending,
                          );
                        }
                        return const _LoadingSkeleton();
                      },
                      error: (err, _) {
                        final scopeKey = user != null
                            ? '${user.tenantSlug}_${user.id}'
                            : null;
                        final cached =
                            DashboardRepository.cachedSummaryFor(scopeKey) ??
                                DashboardRepository.cachedSummary;
                        if (cached != null) {
                          return _DashboardBody(
                            summary: cached,
                            fmt: fmt,
                            userName: user?.name ?? '',
                            t: t,
                            responsive: user?.appType == AppType.microlending,
                          );
                        }
                        return _ErrorState(message: customerError(context, err));
                      },
                      data: (s) => _DashboardBody(
                        summary: s,
                        fmt: fmt,
                        userName: user?.name ?? '',
                        t: t,
                        responsive: user?.appType == AppType.microlending,
                      ),
                    ),
            ),
          ),
        ],
      ),
      bottomNavigationBar: const AppBottomNav(currentRoute: '/dashboard'),
    );
  }
}

class _DashboardBody extends ConsumerWidget {
  const _DashboardBody({
    required this.summary,
    required this.fmt,
    required this.userName,
    required this.t,
    required this.responsive,
    this.moduleOverview,
  });
  final DashboardSummary summary;
  final NumberFormat fmt;
  final String userName;
  final T t;
  final bool responsive;
  final Widget? moduleOverview;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final isAgent =
        ref.read(authControllerProvider).user?.role == UserRole.agent;

    return ListView(
      cacheExtent: 1500,
      physics: const AlwaysScrollableScrollPhysics(
        parent: BouncingScrollPhysics(),
      ),
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
      children: [
        _GreetingRow(name: userName, t: t),
        const SizedBox(height: 14),
        if (moduleOverview != null) ...[
          moduleOverview!,
          const SizedBox(height: 14),
        ],
        ActionCenterCard(fmt: fmt),
        const SizedBox(height: 10),
        _CollectionBreakdownSection(
          summary: summary,
          fmt: fmt,
          t: t,
          responsive: responsive,
        ),
        const SizedBox(height: 14),
        DashboardGpsWidget(
          isSubscribed:
              ref.watch(authControllerProvider).user?.gpsTrackingEnabled ??
                  false,
          onTapSubscribe: () => showGpsAddonSubscribeSheet(context, ref),
        ),
        const SizedBox(height: 14),
        if (isAgent)
          _AgentMetricsRow(summary: summary, fmt: fmt, t: t)
        else
          _MoneyFlowRow(
            summary: summary,
            fmt: fmt,
            t: t,
            responsive: responsive,
          ),
        const SizedBox(height: 14),
        _AlertsRow(
          summary: summary,
          t: t,
          isAgent: isAgent,
          fmt: fmt,
        ),
        const SizedBox(height: 18),
        if (!isAgent) ...[
          _SpotlightCards(summary: summary, fmt: fmt),
          const SizedBox(height: 18),
          InteractivePortfolioDonutCard(summary: summary, fmt: fmt),
          const SizedBox(height: 18),
          _ModeSplitCard(summary: summary, fmt: fmt),
          const SizedBox(height: 18),
          if (summary.upiManualVerification &&
              summary.pendingUpiCollections.isNotEmpty) ...[
            _PendingUpiList(summary: summary, fmt: fmt),
            const SizedBox(height: 18),
          ],
          CollectionTrendCard(responsive: responsive),
          const SizedBox(height: 18),
          if (responsive && MediaQuery.sizeOf(context).width >= 620)
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(child: DisbursementTrendCard(summary: summary)),
                const SizedBox(width: 14),
                Expanded(child: OverdueAgingCard(summary: summary, fmt: fmt)),
              ],
            )
          else ...[
            DisbursementTrendCard(summary: summary),
            const SizedBox(height: 18),
            OverdueAgingCard(summary: summary, fmt: fmt),
          ],
          const SizedBox(height: 18),
          const DailyCollectionHeatMapCard(),
          const SizedBox(height: 18),
        ] else ...[
          CollectionTrendCard(responsive: responsive),
          const SizedBox(height: 18),
          const DailyCollectionHeatMapCard(),
          const SizedBox(height: 18),
        ],
        if (moduleOverview == null) ...[
          _QuickActions(t: t, responsive: responsive),
          const SizedBox(height: 18),
        ],
        if (!isAgent) ...[
          _DefaulterAlerts(summary: summary, fmt: fmt, t: t),
          const SizedBox(height: 18),
          _RoutePerformanceList(summary: summary, fmt: fmt, t: t),
          const SizedBox(height: 18),
        ],
        _RecentActivitiesSection(summary: summary, fmt: fmt, t: t),
      ],
    );
  }
}

class _GreetingRow extends StatelessWidget {
  const _GreetingRow({required this.name, required this.t});
  final String name;
  final T t;

  @override
  Widget build(BuildContext context) {
    final hour = DateTime.now().hour;
    final IconData icon;
    if (hour < 12) {
      icon = Icons.wb_sunny_outlined;
    } else if (hour < 17) {
      icon = Icons.wb_cloudy_outlined;
    } else {
      icon = Icons.nightlight_outlined;
    }
    final dateStr = DateFormat('EEE, d MMM').format(DateTime.now());
    return Row(
      children: [
        Container(
          width: 42,
          height: 42,
          decoration: BoxDecoration(
            color: AppColors.accentSoft,
            shape: BoxShape.circle,
          ),
          alignment: Alignment.center,
          child: Icon(icon, color: AppColors.accent, size: 22),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                '${t.x('dash.hello')}, ${name.isEmpty ? '-' : name.split(' ').first}',
                style: AppTypography.nameLg.copyWith(fontSize: 19),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
              Text(dateStr, style: AppTypography.caption),
            ],
          ),
        ),
        const SizedBox(width: 6),
        ConstrainedBox(
            constraints: BoxConstraints(
                maxWidth: MediaQuery.sizeOf(context).width * .40),
            child: OwnerDailySummaryButton(
                compactLabel: t.x('dash.daily_report'))),
      ],
    );
  }
}

class _CollectionBreakdownSection extends ConsumerStatefulWidget {
  const _CollectionBreakdownSection({
    required this.summary,
    required this.fmt,
    required this.t,
    required this.responsive,
  });
  final DashboardSummary summary;
  final NumberFormat fmt;
  final T t;
  final bool responsive;

  @override
  ConsumerState<_CollectionBreakdownSection> createState() =>
      _CollectionBreakdownSectionState();
}

class _CollectionBreakdownSectionState
    extends ConsumerState<_CollectionBreakdownSection> {
  // 0 = Today's Collection, 1 = Overdue Collection, 2 = Agent GPS Live
  int _tab = 0;
  // 'all' | 'daily' | 'weekly' | 'monthly' | 'custom'
  String _frequency = 'all';

  StatusSubMetrics _todayMetrics() {
    final td = widget.summary.todayBreakdown;
    final source = _frequency == 'all'
        ? td
        : (td.breakdown[_frequency] ?? const TodayFrequencyMetrics());
    if (source is TodayCollectionBreakdown) {
      return source.total;
    }
    final fm = source as TodayFrequencyMetrics;
    return fm.total;
  }

  OverdueStatusSubMetrics _overdueMetrics() {
    final od = widget.summary.overdueBreakdown;
    final source = _frequency == 'all'
        ? od
        : (od.breakdown[_frequency] ?? const OverdueFrequencyMetrics());
    if (source is OverdueCollectionBreakdown) {
      return source.total;
    }
    final fm = source as OverdueFrequencyMetrics;
    return fm.total;
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        CollectionOverview(
          today: _todayMetrics(),
          overdue: _overdueMetrics(),
          fmt: widget.fmt,
          label: widget.t.x,
          tab: _tab,
          frequency: _frequency,
          onTab: (index, {required reset}) => setState(() {
            _tab = index;
            if (reset) _frequency = 'all';
          }),
          onFrequency: (value) => setState(() => _frequency = value),
        ),
        const SizedBox(height: 12),
        _UpNextPager(
          fmt: widget.fmt,
          t: widget.t,
          frequency: _frequency,
          tab: _tab,
          onResetFrequency: () => setState(() => _frequency = 'all'),
        ),
      ],
    );
  }
}

class _MoneyFlowRow extends StatelessWidget {
  const _MoneyFlowRow({
    required this.summary,
    required this.fmt,
    required this.t,
    required this.responsive,
  });
  final DashboardSummary summary;
  final NumberFormat fmt;
  final T t;
  final bool responsive;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Row(
          children: [
            Expanded(
              child: _StatTile(
                icon: Icons.account_balance_wallet_rounded,
                iconColor: AppColors.success,
                iconBg: AppColors.successBg,
                label: t.x('dash.active_loans'),
                value: '${summary.activeLoans}',
                sub:
                    '${summary.totalCustomers} ${t.x('dash.customers_suffix')}',
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: _StatTile(
                icon: Icons.groups_2_outlined,
                iconColor: AppColors.info,
                iconBg: AppColors.infoBg,
                label: t.x('dash.agents'),
                value: '${summary.activeAgents}',
                sub: t.x('dash.on_field'),
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),
        Row(
          children: [
            Expanded(
              child: _StatTile(
                icon: Icons.trending_up,
                iconColor: AppColors.primary,
                iconBg: AppColors.primaryLight,
                label: t.x('dash.total_disbursed'),
                value: fmt.format(summary.totalDisbursed),
                sub: t.x('dash.total_value'),
                responsive: responsive,
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: _StatTile(
                icon: Icons.assignment_turned_in_outlined,
                iconColor: AppColors.warning,
                iconBg: AppColors.warningBg,
                label: t.x('dash.total_recovered'),
                value: fmt.format(summary.totalCollectedAllTime),
                sub: t.x('dash.all_time_total'),
                responsive: responsive,
              ),
            ),
          ],
        ),
        if (summary.currentCapital != null) ...[
          const SizedBox(height: 12),
          _StatTile(
            icon: Icons.savings_outlined,
            iconColor: summary.currentCapital! >= 0
                ? AppColors.success
                : AppColors.danger,
            iconBg: summary.currentCapital! >= 0
                ? AppColors.successBg
                : AppColors.dangerBg,
            label: t.x('analytics.capitalBalance'),
            value: fmt.format(summary.currentCapital),
            sub: t.x('dash.cash_book'),
            extraSub: summary.pendingFieldFloat > 0
                ? '+ ${fmt.format(summary.pendingFieldFloat)} ${t.x('dash.pending_field_float')}'
                : null,
            extraSubColor: AppColors.warning,
            responsive: responsive,
          ),
        ],
      ],
    );
  }
}

class _StatTile extends StatelessWidget {
  const _StatTile({
    required this.icon,
    required this.iconColor,
    required this.iconBg,
    required this.label,
    required this.value,
    required this.sub,
    this.extraSub,
    this.extraSubColor,
    this.responsive = false,
  });
  final IconData icon;
  final Color iconColor, iconBg;
  final String label, value, sub;
  final String? extraSub;
  final Color? extraSubColor;
  final bool responsive;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppTokens.radius),
        boxShadow: AppTokens.shadow,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 32,
                height: 32,
                decoration: BoxDecoration(
                  color: iconBg,
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Icon(icon, color: iconColor, size: 17),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  label,
                  style: AppTypography.caption.copyWith(
                    color: AppColors.textSecondary,
                  ),
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  textAlign: TextAlign.right,
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          if (responsive)
            SizedBox(
              width: double.infinity,
              child: FittedBox(
                fit: BoxFit.scaleDown,
                alignment: Alignment.centerLeft,
                child: Text(
                  value,
                  style: AppTypography.heroNumber.copyWith(
                    fontSize: 22,
                    color: AppColors.textPrimary,
                  ),
                ),
              ),
            )
          else
            Text(
              value,
              style: AppTypography.heroNumber.copyWith(
                fontSize: 22,
                color: AppColors.textPrimary,
              ),
            ),
          Text(
            sub,
            style: AppTypography.caption,
            maxLines: responsive ? 2 : null,
            overflow: responsive ? TextOverflow.ellipsis : null,
          ),
          if (extraSub != null) ...[
            const SizedBox(height: 2),
            Text(
              extraSub!,
              style: AppTypography.caption.copyWith(
                color: extraSubColor ?? AppColors.warning,
                fontWeight: FontWeight.w600,
                fontSize: 11,
              ),
              maxLines: responsive ? 2 : null,
              overflow: responsive ? TextOverflow.ellipsis : null,
            ),
          ],
        ],
      ),
    );
  }
}

class _AlertsRow extends StatelessWidget {
  const _AlertsRow({
    required this.summary,
    required this.t,
    this.isAgent = false,
    this.fmt,
  });
  final DashboardSummary summary;
  final T t;
  final bool isAgent;
  final NumberFormat? fmt;

  @override
  Widget build(BuildContext context) {
    final penaltyFormatted = fmt != null
        ? fmt!.format(summary.pendingPenaltyTotal)
        : '₹${summary.pendingPenaltyTotal.round()}';

    final firstRow = Row(
      children: [
        Expanded(
          child: _AlertCard(
            label: t.x('dash.overdue_loans'),
            value: '${summary.overdueLoans}',
            icon: Icons.warning_amber_rounded,
            bg: AppColors.dangerBg,
            fg: AppColors.danger,
            onTap: () => context.go('/loans'),
          ),
        ),
        if (!isAgent) ...[
          const SizedBox(width: 12),
          Expanded(
            child: _AlertCard(
              label: t.x('dash.pending_penalties'),
              value: penaltyFormatted,
              icon: Icons.gavel_rounded,
              bg: AppColors.warningBg,
              fg: AppColors.warning,
              onTap: () => context.go('/penalties'),
            ),
          ),
        ],
      ],
    );
    if (isAgent) return firstRow;
    // DASH-06: same KPIs as the web dashboard, values from the server.
    return Column(
      children: [
        firstRow,
        const SizedBox(height: 12),
        Row(
          children: [
            Expanded(
              child: _AlertCard(
                label: t.x('dash.overdue_customers'),
                value: '${summary.overdueCustomerCount}',
                icon: Icons.person_off_outlined,
                bg: AppColors.dangerBg,
                fg: AppColors.danger,
                onTap: () => context.go('/collection'),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: _AlertCard(
                label: t.x('dash.pending_approvals'),
                value: '${summary.pendingApprovals}',
                icon: Icons.approval_outlined,
                bg: AppColors.primaryLight,
                fg: AppColors.primary,
                onTap: () => context.go('/approvals'),
              ),
            ),
          ],
        ),
      ],
    );
  }
}

class _AlertCard extends StatelessWidget {
  const _AlertCard({
    required this.label,
    required this.value,
    required this.icon,
    required this.bg,
    required this.fg,
    required this.onTap,
  });
  final String label, value;
  final IconData icon;
  final Color bg, fg;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: bg,
      borderRadius: BorderRadius.circular(AppTokens.radius),
      child: InkWell(
        borderRadius: BorderRadius.circular(AppTokens.radius),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Row(
            children: [
              Container(
                width: 40,
                height: 40,
                decoration: BoxDecoration(
                  color: fg.withAlpha(36),
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Icon(icon, color: fg, size: 22),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      value,
                      style: AppTypography.heroNumber.copyWith(
                        fontSize: 22,
                        color: fg,
                      ),
                    ),
                    Text(
                      label,
                      style: AppTypography.caption.copyWith(color: fg),
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _QuickActions extends StatelessWidget {
  const _QuickActions({required this.t, required this.responsive});
  final T t;
  final bool responsive;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: _CompactActionChip(
            icon: Icons.payments_rounded,
            label: t.x('coll.title'),
            color: AppColors.primary,
            onTap: () => context.go('/collection'),
          ),
        ),
        const SizedBox(width: 8),
        Expanded(
          child: _CompactActionChip(
            icon: Icons.person_add_alt_1_rounded,
            label: t.x('dash.new_customer'),
            color: AppColors.info,
            onTap: () => context.go('/customers/new'),
          ),
        ),
        const SizedBox(width: 8),
        Expanded(
          child: _CompactActionChip(
            icon: Icons.add_card_rounded,
            label: t.x('dash.new_loan'),
            color: AppColors.success,
            onTap: () => context.go(responsive ? '/loans/new' : '/loans'),
          ),
        ),
      ],
    );
  }
}

class _CompactActionChip extends StatelessWidget {
  const _CompactActionChip({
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
    return Material(
      color: color.withAlpha(20),
      borderRadius: BorderRadius.circular(12),
      child: InkWell(
        borderRadius: BorderRadius.circular(12),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 8),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(icon, color: color, size: 18),
              const SizedBox(width: 6),
              Flexible(
                child: Text(
                  label,
                  style: AppTypography.caption.copyWith(
                    color: color,
                    fontWeight: FontWeight.w700,
                  ),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _UpNextPager extends ConsumerStatefulWidget {
  const _UpNextPager({
    required this.fmt,
    required this.t,
    this.frequency = 'all',
    this.tab = 0,
    this.onResetFrequency,
  });
  final NumberFormat fmt;
  final T t;
  final String frequency;
  final int tab;
  final VoidCallback? onResetFrequency;

  @override
  ConsumerState<_UpNextPager> createState() => _UpNextPagerState();
}

class _UpNextPagerState extends ConsumerState<_UpNextPager> {
  int _idx = 0;
  @override
  void didUpdateWidget(_UpNextPager oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.tab != widget.tab ||
        oldWidget.frequency != widget.frequency) {
      _idx = 0;
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = widget.t;
    final async = ref.watch(collectionTodayProvider);
    final user = ref.watch(authControllerProvider).user;
    final isGpsSubscribed = user?.gpsTrackingEnabled == true;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 4),
          child: Row(
            children: [
              Flexible(
                  child: Text(t.x('dash.up_next'),
                      style: AppTypography.nameLg.copyWith(fontSize: 18))),
              const SizedBox(width: 8),
              GpsHeaderBadge(
                isSubscribed: isGpsSubscribed,
                onTapSubscribe: () => showGpsAddonSubscribeSheet(context, ref),
              ),
              const Spacer(),
              Flexible(
                  child: GestureDetector(
                onTap: () {
                  final freqParam = widget.frequency != 'all'
                      ? '?frequency=${widget.frequency}'
                      : '';
                  context.go('/collection$freqParam');
                },
                child: Text(
                  '${t.x('common.see_all')} →',
                  style: AppTypography.caption.copyWith(
                      color: AppColors.accent, fontWeight: FontWeight.w700),
                ),
              )),
            ],
          ),
        ),
        const SizedBox(height: 10),
        async.when(
          loading: () {
            final scopeKey =
                user != null ? '${user.tenantSlug}_${user.id}' : null;
            final cached = cachedCollectionTodayFor(scopeKey);
            if (cached != null && cached.isNotEmpty) {
              return _buildRowsContent(cached, t);
            }
            return const Skeleton(height: 156, borderRadius: 18);
          },
          error: (e, st) {
            debugPrint('[UpNextPager] collectionTodayProvider error: $e\n$st');
            final scopeKey =
                user != null ? '${user.tenantSlug}_${user.id}' : null;
            final cached = cachedCollectionTodayFor(scopeKey);
            if (cached != null && cached.isNotEmpty) {
              return _buildRowsContent(cached, t);
            }
            return Container(
              height: 110,
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: AppColors.border.withAlpha(90)),
                boxShadow: AppTokens.shadow,
              ),
              child: Row(
                children: [
                  Container(
                    width: 44,
                    height: 44,
                    decoration: BoxDecoration(
                      color: AppColors.primary.withAlpha(20),
                      shape: BoxShape.circle,
                    ),
                    child: Icon(Icons.refresh_rounded,
                        color: AppColors.primary, size: 24),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Text(
                          'Queue loading',
                          style: AppTypography.bodySmall
                              .copyWith(fontWeight: FontWeight.w600),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          'Tap reload to view today\'s visits',
                          style: AppTypography.caption
                              .copyWith(color: AppColors.textSecondary),
                        ),
                      ],
                    ),
                  ),
                  ElevatedButton(
                    onPressed: () =>
                        ref.invalidate(collectionDashboardProvider),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.primary,
                      foregroundColor: Colors.white,
                      shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(10)),
                      padding: const EdgeInsets.symmetric(
                          horizontal: 14, vertical: 8),
                      elevation: 0,
                    ),
                    child: const Text('Reload',
                        style: TextStyle(
                            fontSize: 12, fontWeight: FontWeight.w600)),
                  ),
                ],
              ),
            );
          },
          data: (rows) => _buildRowsContent(rows, t),
        ),
      ],
    );
  }

  Widget _buildRowsContent(List<CollectionRow> rows, T t) {
    // Filter by frequency if specified
    final freqFiltered = widget.frequency == 'all'
        ? rows
        : rows
            .where((r) =>
                r.cadence.toLowerCase() == widget.frequency.toLowerCase())
            .toList(growable: false);

    // One card per loan. Filter by tab: 0 = Today's scheduled queue, 1 = Overdue queue
    final pendingRows = freqFiltered.where((r) {
      if (r.isResolved || r.outstanding <= 0) return false;
      if (widget.tab == 1) return r.isOverdueBucket;
      return true;
    }).toList(growable: false);
    final byLoan = <String, _UpNextEntry>{};
    for (final r in pendingRows) {
      final todayDue = r.todayOutstanding;
      final overdueDue = r.overdueOutstanding;
      final due = todayDue + overdueDue;
      if (due <= 0) continue;
      final loanKey = r.loanId.isNotEmpty ? r.loanId : r.instalmentId;
      final existing = byLoan[loanKey];
      if (existing == null) {
        byLoan[loanKey] = _UpNextEntry(
          row: r,
          rows: [r],
          todayTotal: todayDue,
          overdueTotal: overdueDue,
          count: 1,
        );
      } else {
        existing.rows.add(r);
        existing.todayTotal += todayDue;
        existing.overdueTotal += overdueDue;
        existing.count += 1;
        // Keep the earliest-due instalment as the collect target.
        if (r.dueDate.isBefore(existing.row.dueDate)) {
          existing.row = r;
        }
      }
    }
    for (final entry in byLoan.values) {
      final loanRows = rows.where((r) => r.loanId == entry.row.loanId).toList();
      final bool hasPaidToday = loanRows.any((r) => r.isResolved);
      // When tenure reached, keep extending days only if nothing was collected today yet:
      // today's due continues as the normal installment carved out of overdue.
      if (!hasPaidToday && entry.todayTotal == 0 && entry.overdueTotal > 0) {
        final daily = math.min(entry.row.dueAmount, entry.overdueTotal);
        entry.todayTotal = daily;
        entry.overdueTotal = math.max(0, entry.overdueTotal - daily);
      }
    }
    final pending = byLoan.values.toList(growable: false);
    if (pending.isEmpty) {
      if (widget.frequency != 'all') {
        return Container(
          padding: const EdgeInsets.all(18),
          decoration: BoxDecoration(
            color: AppColors.surface,
            borderRadius: BorderRadius.circular(18),
            boxShadow: AppTokens.shadow,
          ),
          child: Row(
            children: [
              Container(
                width: 40,
                height: 40,
                decoration: BoxDecoration(
                  color: AppColors.primary.withAlpha(20),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Icon(
                  Icons.filter_alt_outlined,
                  color: AppColors.primary,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'No ${widget.frequency} collections',
                      style: AppTypography.bodyLarge
                          .copyWith(fontWeight: FontWeight.w700),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      'No pending items match ${widget.frequency} frequency.',
                      style: AppTypography.caption,
                    ),
                  ],
                ),
              ),
              if (widget.onResetFrequency != null)
                TextButton(
                  onPressed: widget.onResetFrequency,
                  child: Text(
                    'Show all',
                    style: TextStyle(
                      color: AppColors.primary,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
            ],
          ),
        );
      }
      return Container(
        padding: const EdgeInsets.all(18),
        decoration: BoxDecoration(
          color: AppColors.surface,
          borderRadius: BorderRadius.circular(18),
          boxShadow: AppTokens.shadow,
        ),
        child: Row(
          children: [
            Container(
              width: 40,
              height: 40,
              decoration: BoxDecoration(
                color: AppColors.successBg,
                borderRadius: BorderRadius.circular(12),
              ),
              child: const Icon(
                Icons.check_circle_outline,
                color: AppColors.success,
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    t.x('dash.all_done_title'),
                    style: AppTypography.bodyLarge,
                  ),
                  const SizedBox(height: 2),
                  Text(
                    t.x('dash.all_done_sub'),
                    style: AppTypography.caption,
                  ),
                ],
              ),
            ),
          ],
        ),
      );
    }
    final index = _idx.clamp(0, pending.length - 1);
    final entry = pending[index];
    void move(int delta) =>
        setState(() => _idx = (index + delta).clamp(0, pending.length - 1));
    return Column(children: [
      GestureDetector(
          onHorizontalDragEnd: (details) {
            final speed = details.primaryVelocity ?? 0;
            if (speed.abs() > 60) move(speed < 0 ? 1 : -1);
          },
          child: AnimatedSwitcher(
              duration: const Duration(milliseconds: 180),
              child: _UpNextCard(
                  key: ValueKey(entry.row.instalmentId),
                  row: entry.row,
                  scopeRows: entry.rows,
                  fmt: widget.fmt,
                  todayDue: entry.todayTotal,
                  overdueDue: entry.overdueTotal,
                  dueCount: entry.count))),
      if (pending.length > 1)
        Row(mainAxisAlignment: MainAxisAlignment.center, children: [
          IconButton(
              tooltip: MaterialLocalizations.of(context).previousPageTooltip,
              onPressed: index > 0 ? () => move(-1) : null,
              icon: const Icon(Icons.chevron_left_rounded)),
          Text('${index + 1} / ${pending.length}',
              style: AppTypography.caption),
          IconButton(
              tooltip: MaterialLocalizations.of(context).nextPageTooltip,
              onPressed: index < pending.length - 1 ? () => move(1) : null,
              icon: const Icon(Icons.chevron_right_rounded)),
        ]),
    ]);
  }
}

/// Aggregation of one loan's dues for the Up Next section.
class _UpNextEntry {
  _UpNextEntry({
    required this.row,
    required this.rows,
    required this.todayTotal,
    required this.overdueTotal,
    required this.count,
  });
  CollectionRow row;
  final List<CollectionRow> rows;
  double todayTotal;
  double overdueTotal;
  int count;
}

class _UpNextCard extends ConsumerWidget {
  const _UpNextCard({
    super.key,
    required this.row,
    required this.scopeRows,
    required this.fmt,
    required this.todayDue,
    required this.overdueDue,
    this.dueCount = 1,
  });
  final CollectionRow row;
  final List<CollectionRow> scopeRows;
  final NumberFormat fmt;
  final double todayDue;
  final double overdueDue;

  /// How many separate due rows this loan has today.
  final int dueCount;

  Future<void> _openLocation(BuildContext context) async {
    if (row.lat != null && row.lng != null && row.lat != 0 && row.lng != 0) {
      final uri = Uri.parse(
        'https://www.google.com/maps/dir/?api=1&destination=${row.lat},${row.lng}&travelmode=driving',
      );
      if (await canLaunchUrl(uri)) {
        await launchUrl(uri, mode: LaunchMode.externalApplication);
        return;
      }
    }
    final query = [
      row.customerName,
      if (row.routeName != null && row.routeName!.isNotEmpty) row.routeName,
    ].where((s) => s != null && s.isNotEmpty).join(', ');
    final uri = Uri.parse(
      'https://www.google.com/maps/search/?api=1&query=${Uri.encodeQueryComponent(query)}',
    );
    if (await canLaunchUrl(uri)) {
      await launchUrl(uri, mode: LaunchMode.externalApplication);
    } else if (context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Could not open map navigation')),
      );
    }
  }

  Future<void> _openWhatsApp(BuildContext context) async {
    if (row.customerPhone.isEmpty) return;
    final digits = row.customerPhone.replaceAll(RegExp(r'\D'), '');
    final phone = digits.length == 10 ? '91$digits' : digits;
    final text = Uri.encodeComponent(
      'Namaste ${row.customerName}, this is regarding your ZoloFund loan ${row.loanCode}.',
    );
    final uri = Uri.parse('https://wa.me/$phone?text=$text');
    if (await canLaunchUrl(uri)) {
      await launchUrl(uri, mode: LaunchMode.externalApplication);
    } else if (context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Could not open WhatsApp')),
      );
    }
  }

  Future<void> _callPhone() async {
    if (row.customerPhone.isEmpty) return;
    final uri = Uri(scheme: 'tel', path: row.customerPhone);
    if (await canLaunchUrl(uri)) {
      await launchUrl(uri, mode: LaunchMode.externalApplication);
    }
  }

  void _openCollect(BuildContext context, WidgetRef ref) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => QuickCollectSheet(row: row, scopeRows: scopeRows),
    ).then((_) => refreshCollectionViews(ref));
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = T.of(ref);
    final time = TimeOfDay.fromDateTime(row.dueDate).format(context);
    final route = row.routeName;
    final due = todayDue + overdueDue;
    return CollectionStop(
      name: row.customerName,
      avatar: _Avatar(
          name: row.customerName,
          size: 46,
          image: row.customerPhoto?.isNotEmpty == true
              ? authedImage(ref, row.customerPhoto!)
              : null),
      details: [
        time,
        if (row.loanCode.isNotEmpty) row.loanCode,
        if (route != null && route.isNotEmpty) route,
        if (dueCount > 1) '$dueCount ${t.x('dash.dues')}'
      ].join(' · '),
      amount: fmt.format(due),
      today: todayDue > 0 ? fmt.format(todayDue) : null,
      overdue: overdueDue > 0 ? fmt.format(overdueDue) : null,
      label: t.x,
      onCollect: () => _openCollect(context, ref),
      onDirections: ref.watch(authControllerProvider).user?.gpsTrackingEnabled == true ? () => _openLocation(context) : () => showGpsAddonSubscribeSheet(context, ref),
      onMessage:
          row.customerPhone.isEmpty ? null : () => _openWhatsApp(context),
      onCall: row.customerPhone.isEmpty ? null : _callPhone,
    );
  }
}

enum _ActivityCategoryTab { all, paid, pending, newLoans, newCustomers, other }

enum _ActivityDateFilter { today, yesterday, last7Days, last30Days, custom }

class _UnifiedActivityItem {
  _UnifiedActivityItem.paid(TodayPaidItem item)
      : kind = 'paid',
        paid = item,
        sortTime = item.submittedAt,
        pending = null,
        newLoan = null,
        newCustomer = null,
        other = null;

  _UnifiedActivityItem.pending(TodayPendingItem item)
      : kind = 'pending',
        pending = item,
        sortTime = item.dueDate,
        paid = null,
        newLoan = null,
        newCustomer = null,
        other = null;

  _UnifiedActivityItem.newLoan(TodayNewLoanItem item)
      : kind = 'new_loan',
        newLoan = item,
        sortTime = item.startDate ?? item.createdAt,
        paid = null,
        pending = null,
        newCustomer = null,
        other = null;

  _UnifiedActivityItem.newCustomer(TodayNewCustomerItem item)
      : kind = 'new_customer',
        newCustomer = item,
        sortTime = item.createdAt,
        paid = null,
        pending = null,
        newLoan = null,
        other = null;

  _UnifiedActivityItem.other(TodayOtherActivityItem item)
      : kind = 'other',
        other = item,
        sortTime = item.timestamp,
        paid = null,
        pending = null,
        newLoan = null,
        newCustomer = null;

  final String kind;
  final DateTime sortTime;
  final TodayPaidItem? paid;
  final TodayPendingItem? pending;
  final TodayNewLoanItem? newLoan;
  final TodayNewCustomerItem? newCustomer;
  final TodayOtherActivityItem? other;

  String get customerId {
    if (paid != null) return paid!.customerId;
    if (pending != null) return pending!.customerId;
    if (newLoan != null) return newLoan!.customerId;
    if (newCustomer != null) return newCustomer!.id;
    return '';
  }

  String get phone {
    if (paid != null) return paid!.customerPhone ?? '';
    if (pending != null) return pending!.customerPhone ?? '';
    if (newLoan != null) return newLoan!.customerPhone ?? '';
    if (newCustomer != null) return newCustomer!.phone ?? '';
    return '';
  }
}

class _RecentActivitiesSection extends ConsumerStatefulWidget {
  const _RecentActivitiesSection({
    required this.summary,
    required this.fmt,
    required this.t,
  });

  final DashboardSummary summary;
  final NumberFormat fmt;
  final T t;

  @override
  ConsumerState<_RecentActivitiesSection> createState() =>
      _RecentActivitiesSectionState();
}

class _RecentActivitiesSectionState
    extends ConsumerState<_RecentActivitiesSection> {
  _ActivityCategoryTab _activeTab = _ActivityCategoryTab.all;
  _ActivityDateFilter _dateFilter = _ActivityDateFilter.today;
  DateTimeRange? _customDateRange;
  TodaysActivityBundle? _customBundle;
  int _requestId = 0;
  bool get _multiDay =>
      _dateFilter == _ActivityDateFilter.last7Days ||
      _dateFilter == _ActivityDateFilter.last30Days ||
      (_dateFilter == _ActivityDateFilter.custom &&
          _customDateRange?.start != _customDateRange?.end);
  bool _isLoading = false;
  String? _loadError;

  final TextEditingController _searchCtrl = TextEditingController();
  String _searchQuery = '';

  @override
  void initState() {
    super.initState();
    _searchCtrl.addListener(() {
      final q = _searchCtrl.text.trim().toLowerCase();
      if (q != _searchQuery) {
        setState(() => _searchQuery = q);
      }
    });
  }

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  Future<void> _onDateFilterSelected(_ActivityDateFilter filter) async {
    if (filter == _ActivityDateFilter.custom) {
      final now = ActivityDates.day(DateTime.now());
      final picked = await showDateRangePicker(
        context: context,
        firstDate: now.subtract(const Duration(days: 365)),
        lastDate: now,
        initialDateRange: _customDateRange ??
            DateTimeRange(
              start: ActivityDates.first(now, 7),
              end: now,
            ),
        builder: (context, child) {
          return Theme(
            data: Theme.of(context).copyWith(
              colorScheme: ColorScheme.light(
                primary: AppColors.primary,
                onPrimary: Colors.white,
              ),
            ),
            child: child!,
          );
        },
      );
      if (!mounted || picked == null) return;
      setState(() {
        _dateFilter = filter;
        _customDateRange = picked;
      });
      await _fetchActivities(picked.start, picked.end);
      return;
    }

    _requestId++;
    setState(() => _dateFilter = filter);

    if (filter == _ActivityDateFilter.today) {
      setState(() {
        _customBundle = null;
        _isLoading = false;
        _loadError = null;
      });
      return;
    }

    final today = ActivityDates.day(DateTime.now());
    if (filter == _ActivityDateFilter.yesterday) {
      final yesterday = today.subtract(const Duration(days: 1));
      await _fetchActivities(yesterday, yesterday);
    } else {
      await _fetchActivities(
          ActivityDates.first(
              today, filter == _ActivityDateFilter.last7Days ? 7 : 30),
          today);
    }
  }

  Future<void> _fetchActivities(DateTime from, DateTime to) async {
    final request = ++_requestId;
    final range = ActivityDates.window(from, to);
    setState(() {
      _customBundle = null;
      _isLoading = true;
      _loadError = null;
    });
    try {
      final repo = ref.read(dashboardRepositoryProvider);
      final res = await repo.getActivities(from: range.from, to: range.to);
      if (mounted && request == _requestId) {
        setState(() {
          _customBundle = res;
          _isLoading = false;
        });
      }
    } catch (e) {
      if (mounted && request == _requestId) {
        setState(() {
          _isLoading = false;
          _loadError = customerError(context, e);
        });
      }
    }
  }

  String _getDateSubtitle() {
    final now = ActivityDates.day(DateTime.now());
    switch (_dateFilter) {
      case _ActivityDateFilter.today:
        return 'Today · ${DateFormat('EEEE, d MMMM yyyy').format(now)}';
      case _ActivityDateFilter.yesterday:
        final y = now.subtract(const Duration(days: 1));
        return 'Yesterday · ${DateFormat('EEEE, d MMMM yyyy').format(y)}';
      case _ActivityDateFilter.last7Days:
        final from = ActivityDates.first(now, 7);
        return 'Last 7 Days · ${DateFormat('d MMM').format(from)} – ${DateFormat('d MMM yyyy').format(now)}';
      case _ActivityDateFilter.last30Days:
        final from = ActivityDates.first(now, 30);
        return 'Last 30 Days · ${DateFormat('d MMM').format(from)} – ${DateFormat('d MMM yyyy').format(now)}';
      case _ActivityDateFilter.custom:
        if (_customDateRange != null) {
          return 'Custom · ${DateFormat('d MMM yyyy').format(_customDateRange!.start)} – ${DateFormat('d MMM yyyy').format(_customDateRange!.end)}';
        }
        return 'Custom Range';
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = widget.t;
    final fmt = widget.fmt;
    final bundle = _dateFilter == _ActivityDateFilter.today
        ? widget.summary.todaysActivity
        : (_customBundle ?? const TodaysActivityBundle());

    final totalPaidAmount =
        bundle.paidItems.fold<double>(0, (s, a) => s + a.receivedAmount);
    final totalPendingAmount =
        bundle.pendingItems.fold<double>(0, (s, a) => s + a.remainingAmount);
    final totalDisbursedAmount =
        bundle.newLoanItems.fold<double>(0, (s, a) => s + a.principal);

    final allItems = <_UnifiedActivityItem>[];
    for (final p in bundle.paidItems) {
      allItems.add(_UnifiedActivityItem.paid(p));
    }
    for (final p in bundle.pendingItems) {
      allItems.add(_UnifiedActivityItem.pending(p));
    }
    for (final l in bundle.newLoanItems) {
      allItems.add(_UnifiedActivityItem.newLoan(l));
    }
    for (final c in bundle.newCustomerItems) {
      allItems.add(_UnifiedActivityItem.newCustomer(c));
    }
    for (final o in bundle.otherItems) {
      allItems.add(_UnifiedActivityItem.other(o));
    }

    allItems.sort((a, b) => b.sortTime.compareTo(a.sortTime));

    final q = _searchQuery;
    final filtered = allItems.where((item) {
      switch (_activeTab) {
        case _ActivityCategoryTab.all:
          break;
        case _ActivityCategoryTab.paid:
          if (item.kind != 'paid') return false;
        case _ActivityCategoryTab.pending:
          if (item.kind != 'pending') return false;
        case _ActivityCategoryTab.newLoans:
          if (item.kind != 'new_loan') return false;
        case _ActivityCategoryTab.newCustomers:
          if (item.kind != 'new_customer') return false;
        case _ActivityCategoryTab.other:
          if (item.kind != 'other') return false;
      }

      if (q.isEmpty) return true;

      if (item.paid != null) {
        final p = item.paid!;
        return p.customerName.toLowerCase().contains(q) ||
            p.customerCode.toLowerCase().contains(q) ||
            p.loanCode.toLowerCase().contains(q) ||
            (p.agentName?.toLowerCase().contains(q) ?? false) ||
            (p.routeName?.toLowerCase().contains(q) ?? false) ||
            (p.customerPhone?.contains(q) ?? false);
      }
      if (item.pending != null) {
        final p = item.pending!;
        return p.customerName.toLowerCase().contains(q) ||
            p.customerCode.toLowerCase().contains(q) ||
            p.loanCode.toLowerCase().contains(q) ||
            (p.customerPhone?.contains(q) ?? false) ||
            (p.routeName?.toLowerCase().contains(q) ?? false);
      }
      if (item.newLoan != null) {
        final l = item.newLoan!;
        return l.customerName.toLowerCase().contains(q) ||
            l.customerCode.toLowerCase().contains(q) ||
            l.loanCode.toLowerCase().contains(q) ||
            (l.customerPhone?.contains(q) ?? false) ||
            (l.createdByName?.toLowerCase().contains(q) ?? false) ||
            (l.routeName?.toLowerCase().contains(q) ?? false);
      }
      if (item.newCustomer != null) {
        final c = item.newCustomer!;
        return c.name.toLowerCase().contains(q) ||
            c.customerCode.toLowerCase().contains(q) ||
            (c.phone?.contains(q) ?? false) ||
            (c.routeName?.toLowerCase().contains(q) ?? false);
      }
      if (item.other != null) {
        final o = item.other!;
        return o.title.toLowerCase().contains(q) ||
            o.description.toLowerCase().contains(q) ||
            (o.customerCode?.toLowerCase().contains(q) ?? false) ||
            (o.loanCode?.toLowerCase().contains(q) ?? false);
      }
      return true;
    }).toList();

    return Container(
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppTokens.radius),
        boxShadow: AppTokens.shadow,
      ),
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Header Row
          Row(
            children: [
              Container(
                width: 38,
                height: 38,
                decoration: BoxDecoration(
                  gradient: const LinearGradient(
                    colors: [Color(0xFF3B82F6), Color(0xFF1D4ED8)],
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                  ),
                  borderRadius: BorderRadius.circular(10),
                  boxShadow: [
                    BoxShadow(
                      color: const Color(0xFF3B82F6).withAlpha(60),
                      blurRadius: 8,
                      offset: const Offset(0, 3),
                    ),
                  ],
                ),
                child: const Icon(
                  Icons.history_rounded,
                  color: Colors.white,
                  size: 20,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      t.x('dash.recent_activities'),
                      style: AppTypography.sectionTitle,
                    ),
                    Text(
                      _getDateSubtitle(),
                      style: AppTypography.caption
                          .copyWith(color: AppColors.textSecondary),
                    ),
                  ],
                ),
              ),
              if (allItems.isNotEmpty)
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                  decoration: BoxDecoration(
                    color: AppColors.primary.withAlpha(24),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Text(
                    '${allItems.length}',
                    style: AppTypography.extraTiny.copyWith(
                      color: AppColors.primary,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 14),

          // Date Filter Bar (Today, Yesterday, Last 7 Days, Last 30 Days, Custom)
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                _buildDateChip(
                  _ActivityDateFilter.today,
                  t.x('dash.filter_today'),
                  Icons.today_rounded,
                ),
                const SizedBox(width: 8),
                _buildDateChip(
                  _ActivityDateFilter.yesterday,
                  t.x('dash.filter_yesterday'),
                  Icons.history_rounded,
                ),
                const SizedBox(width: 8),
                _buildDateChip(
                  _ActivityDateFilter.last7Days,
                  t.x('dash.filter_last_7_days'),
                  Icons.date_range_outlined,
                ),
                const SizedBox(width: 8),
                _buildDateChip(
                  _ActivityDateFilter.last30Days,
                  t.x('dash.filter_last_30_days'),
                  Icons.calendar_month_outlined,
                ),
                const SizedBox(width: 8),
                _buildDateChip(
                  _ActivityDateFilter.custom,
                  _customDateRange != null
                      ? '${DateFormat('d MMM').format(_customDateRange!.start)} - ${DateFormat('d MMM').format(_customDateRange!.end)}'
                      : t.x('dash.filter_custom_range'),
                  Icons.tune_rounded,
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),

          // Search Bar
          Container(
            decoration: BoxDecoration(
              color: AppColors.background,
              borderRadius: BorderRadius.circular(10),
              border: Border.all(color: AppColors.border),
            ),
            child: TextField(
              controller: _searchCtrl,
              style: AppTypography.body,
              decoration: InputDecoration(
                hintText: t.x('dash.search_activity'),
                hintStyle:
                    AppTypography.caption.copyWith(color: AppColors.textLight),
                prefixIcon: Icon(
                  Icons.search,
                  size: 20,
                  color: AppColors.textLight,
                ),
                suffixIcon: _searchQuery.isNotEmpty
                    ? IconButton(
                        icon: Icon(
                          Icons.clear,
                          size: 18,
                          color: AppColors.textLight,
                        ),
                        onPressed: () {
                          _searchCtrl.clear();
                          setState(() => _searchQuery = '');
                        },
                      )
                    : null,
                border: InputBorder.none,
                contentPadding:
                    const EdgeInsets.symmetric(horizontal: 12, vertical: 11),
                isDense: true,
              ),
            ),
          ),
          const SizedBox(height: 14),

          // KPI Summary Strip (Horizontal scrollable)
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                _buildKpiCard(
                  icon: Icons.check_circle_outline,
                  iconBg: const Color(0xFFD1FAE5),
                  iconColor: const Color(0xFF059669),
                  title: t.x('dash.paid_today'),
                  value: fmt.format(totalPaidAmount),
                  subtitle: '${bundle.paidItems.length} records',
                  isSelected: _activeTab == _ActivityCategoryTab.paid,
                  onTap: () =>
                      setState(() => _activeTab = _ActivityCategoryTab.paid),
                ),
                const SizedBox(width: 10),
                _buildKpiCard(
                  icon: Icons.hourglass_top_rounded,
                  iconBg: const Color(0xFFFEF3C7),
                  iconColor: const Color(0xFFD97706),
                  title: t.x('dash.pending_today'),
                  value: fmt.format(totalPendingAmount),
                  subtitle: '${bundle.pendingItems.length} records',
                  isSelected: _activeTab == _ActivityCategoryTab.pending,
                  onTap: () =>
                      setState(() => _activeTab = _ActivityCategoryTab.pending),
                ),
                const SizedBox(width: 10),
                _buildKpiCard(
                  icon: Icons.request_quote_outlined,
                  iconBg: const Color(0xFFDBEAFE),
                  iconColor: const Color(0xFF2563EB),
                  title: t.x('dash.new_loans'),
                  value: fmt.format(totalDisbursedAmount),
                  subtitle: '${bundle.newLoanItems.length} loans',
                  isSelected: _activeTab == _ActivityCategoryTab.newLoans,
                  onTap: () => setState(
                    () => _activeTab = _ActivityCategoryTab.newLoans,
                  ),
                ),
                const SizedBox(width: 10),
                _buildKpiCard(
                  icon: Icons.person_add_alt_1_outlined,
                  iconBg: const Color(0xFFF3E8FF),
                  iconColor: const Color(0xFF9333EA),
                  title: t.x('dash.new_customers'),
                  value: '${bundle.newCustomerItems.length}',
                  subtitle: 'registered',
                  isSelected: _activeTab == _ActivityCategoryTab.newCustomers,
                  onTap: () => setState(
                    () => _activeTab = _ActivityCategoryTab.newCustomers,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),

          // Category Filter Tabs Pills
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                _buildTabPill(
                  _ActivityCategoryTab.all,
                  '${t.x('dash.all_activity')} (${allItems.length})',
                ),
                const SizedBox(width: 8),
                _buildTabPill(
                  _ActivityCategoryTab.paid,
                  '${t.x('dash.paid_today')} (${bundle.paidItems.length})',
                ),
                const SizedBox(width: 8),
                _buildTabPill(
                  _ActivityCategoryTab.pending,
                  '${t.x('dash.pending_today')} (${bundle.pendingItems.length})',
                ),
                const SizedBox(width: 8),
                _buildTabPill(
                  _ActivityCategoryTab.newLoans,
                  '${t.x('dash.new_loans')} (${bundle.newLoanItems.length})',
                ),
                const SizedBox(width: 8),
                _buildTabPill(
                  _ActivityCategoryTab.newCustomers,
                  '${t.x('dash.new_customers')} (${bundle.newCustomerItems.length})',
                ),
                const SizedBox(width: 8),
                _buildTabPill(
                  _ActivityCategoryTab.other,
                  '${t.x('dash.other_activity')} (${bundle.otherItems.length})',
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),

          // Items List, Loading State, Error State, or Empty State
          if (_isLoading)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 24),
              child: Center(
                child: CircularProgressIndicator(
                  color: AppColors.primary,
                  strokeWidth: 2.5,
                ),
              ),
            )
          else if (_loadError != null)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 16),
              child: Center(
                child: Column(
                  children: [
                    const Icon(
                      Icons.cloud_off_rounded,
                      color: AppColors.danger,
                      size: 32,
                    ),
                    const SizedBox(height: 8),
                    Text(
                      'Failed to load activities',
                      style: AppTypography.bodySmall,
                    ),
                    const SizedBox(height: 8),
                    OutlinedButton(
                      onPressed: () => _onDateFilterSelected(_dateFilter),
                      child: const Text('Retry'),
                    ),
                  ],
                ),
              ),
            )
          else if (filtered.isEmpty)
            SizedBox(
              height: 120,
              child: EmptyState(
                icon: Icons.event_available_outlined,
                title: _searchQuery.isNotEmpty
                    ? t.x('dash.no_filtered_activity')
                    : t.x('dash.no_activity'),
              ),
            )
          else
            Column(
              children: [
                if (_multiDay)
                  for (final group in ActivityDates.sections(
                      filtered, (item) => item.sortTime).entries) ...[
                    Padding(
                        padding: const EdgeInsets.only(top: 12, bottom: 10),
                        child: Row(children: [
                          Icon(Icons.calendar_today_outlined,
                              size: 16, color: AppColors.accent),
                          const SizedBox(width: 8),
                          Flexible(
                              child: Text(
                                  DateFormat('EEE, d MMM yyyy')
                                      .format(group.key),
                                  style: AppTypography.bodyLarge)),
                          const SizedBox(width: 10),
                          Expanded(child: Divider(color: AppColors.border)),
                          const SizedBox(width: 10),
                          Text('${group.value.length}',
                              style: AppTypography.caption),
                        ])),
                    for (final item in group.value)
                      _buildSimpleActivityTile(item, fmt, t),
                  ]
                else
                  for (final item in filtered)
                    _buildSimpleActivityTile(item, fmt, t),
              ],
            ),
        ],
      ),
    );
  }

  Widget _buildDateChip(
    _ActivityDateFilter filter,
    String label,
    IconData icon,
  ) {
    final isSelected = _dateFilter == filter;
    return InkWell(
      onTap: () => _onDateFilterSelected(filter),
      borderRadius: BorderRadius.circular(20),
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 160),
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
        decoration: BoxDecoration(
          color: isSelected ? AppColors.primary : AppColors.background,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(
            color: isSelected ? AppColors.primary : AppColors.border,
            width: isSelected ? 1.5 : 1,
          ),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              icon,
              size: 14,
              color: isSelected ? Colors.white : AppColors.textSecondary,
            ),
            const SizedBox(width: 5),
            Text(
              label,
              style: AppTypography.extraTiny.copyWith(
                color: isSelected ? Colors.white : AppColors.textPrimary,
                fontWeight: isSelected ? FontWeight.w700 : FontWeight.w500,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildKpiCard({
    required IconData icon,
    required Color iconBg,
    required Color iconColor,
    required String title,
    required String value,
    required String subtitle,
    required bool isSelected,
    required VoidCallback onTap,
  }) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(12),
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 180),
        width: 145,
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: isSelected ? iconBg.withAlpha(50) : AppColors.surface,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: isSelected ? iconColor : AppColors.border,
            width: isSelected ? 1.5 : 1,
          ),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Container(
                  width: 28,
                  height: 28,
                  decoration: BoxDecoration(
                    color: iconBg,
                    borderRadius: BorderRadius.circular(7),
                  ),
                  child: Icon(icon, size: 16, color: iconColor),
                ),
                const Spacer(),
                Text(
                  title,
                  style: AppTypography.extraTiny.copyWith(
                    fontWeight: FontWeight.w700,
                    color: AppColors.textSecondary,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 8),
            Text(
              value,
              style: AppTypography.bodyLarge.copyWith(
                fontWeight: FontWeight.w800,
                color: isSelected ? iconColor : AppColors.textPrimary,
              ),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
            const SizedBox(height: 2),
            Text(
              subtitle,
              style:
                  AppTypography.extraTiny.copyWith(color: AppColors.textLight),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildTabPill(_ActivityCategoryTab tab, String label) {
    final isSelected = _activeTab == tab;
    return InkWell(
      onTap: () => setState(() => _activeTab = tab),
      borderRadius: BorderRadius.circular(20),
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 150),
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
        decoration: BoxDecoration(
          color: isSelected ? AppColors.primary : AppColors.background,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(
            color: isSelected ? AppColors.primary : AppColors.border,
          ),
        ),
        child: Text(
          label,
          style: AppTypography.caption.copyWith(
            color: isSelected ? Colors.white : AppColors.textSecondary,
            fontWeight: isSelected ? FontWeight.w700 : FontWeight.w500,
          ),
        ),
      ),
    );
  }

  Widget _buildSimpleActivityTile(
    _UnifiedActivityItem item,
    NumberFormat fmt,
    T t,
  ) {
    final IconData icon;
    final Color iconBg;
    final Color iconColor;
    final String badgeLabel;
    final Color badgeBg;
    final Color badgeColor;
    final String title;
    final String subtitle;
    final String amountText;
    final Color amountColor;

    if (item.paid != null) {
      final p = item.paid!;
      icon = Icons.arrow_downward_rounded;
      iconBg = const Color(0xFFD1FAE5);
      iconColor = const Color(0xFF059669);
      badgeLabel = 'PAID · ${p.paymentMode.toUpperCase()}';
      badgeBg = const Color(0xFFD1FAE5);
      badgeColor = const Color(0xFF065F46);
      title = p.customerName;
      final timeStr = _formatItemTime(p.submittedAt);
      subtitle =
          '${p.customerCode.isNotEmpty ? '${p.customerCode} · ' : ''}${p.routeName != null ? '${p.routeName} · ' : ''}$timeStr';
      amountText = '+${fmt.format(p.receivedAmount)}';
      amountColor = const Color(0xFF059669);
    } else if (item.pending != null) {
      final p = item.pending!;
      final isMissed = p.status == 'missed';
      final isPartial = p.status == 'partial';
      icon = Icons.hourglass_top_rounded;
      iconBg = isMissed ? const Color(0xFFFEE2E2) : const Color(0xFFFEF3C7);
      iconColor = isMissed ? const Color(0xFFDC2626) : const Color(0xFFD97706);
      badgeLabel = isMissed ? 'MISSED' : (isPartial ? 'PARTIAL' : 'DUE');
      badgeBg = iconBg;
      badgeColor = isMissed ? const Color(0xFF991B1B) : const Color(0xFF92400E);
      title = p.customerName;
      final timeStr = _formatItemTime(p.dueDate);
      subtitle =
          '${p.customerCode.isNotEmpty ? '${p.customerCode} · ' : ''}${p.routeName != null ? '${p.routeName} · ' : ''}$timeStr';
      amountText = fmt.format(p.remainingAmount);
      amountColor = isMissed ? AppColors.danger : const Color(0xFFD97706);
    } else if (item.newLoan != null) {
      final l = item.newLoan!;
      icon = Icons.receipt_long_rounded;
      iconBg = const Color(0xFFDBEAFE);
      iconColor = const Color(0xFF2563EB);
      badgeLabel = 'NEW LOAN';
      badgeBg = const Color(0xFFDBEAFE);
      badgeColor = const Color(0xFF1E40AF);
      title = l.customerName;
      subtitle = [
        l.loanCode,
        l.frequency.toUpperCase(),
        if (l.startDate == null ||
            ActivityDates.day(l.createdAt) == ActivityDates.day(l.startDate!))
          _formatItemTime(l.createdAt)
      ].join(' · ');
      amountText = fmt.format(l.principal);
      amountColor = AppColors.primary;
    } else if (item.newCustomer != null) {
      final c = item.newCustomer!;
      icon = Icons.person_add_rounded;
      iconBg = const Color(0xFFF3E8FF);
      iconColor = const Color(0xFF9333EA);
      badgeLabel = 'NEW CUSTOMER';
      badgeBg = const Color(0xFFF3E8FF);
      badgeColor = const Color(0xFF6B21A8);
      title = c.name;
      final timeStr = _formatItemTime(c.createdAt);
      subtitle =
          '${c.customerCode.isNotEmpty ? '${c.customerCode} · ' : ''}${c.routeName != null ? '${c.routeName} · ' : ''}$timeStr';
      amountText = '';
      amountColor = AppColors.textPrimary;
    } else {
      final o = item.other!;
      icon = Icons.notifications_active_outlined;
      iconBg = AppColors.rowHover;
      iconColor = const Color(0xFF475569);
      badgeLabel = o.type.replaceAll('_', ' ').toUpperCase();
      badgeBg = AppColors.rowHover;
      badgeColor = const Color(0xFF475569);
      title = o.title;
      final timeStr = _formatItemTime(o.timestamp);
      subtitle = '${o.description} · $timeStr';
      amountText = o.amount != null ? fmt.format(o.amount!) : '';
      amountColor = AppColors.textPrimary;
    }

    final custId = item.customerId;

    return Container(
      margin: const EdgeInsets.only(bottom: 8),
      decoration: BoxDecoration(
        color: AppColors.background,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.border.withAlpha(90)),
      ),
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          onTap: custId.isNotEmpty
              ? () => context.push('/customers/$custId')
              : null,
          borderRadius: BorderRadius.circular(12),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            child: Row(
              children: [
                // Icon Avatar
                Container(
                  width: 38,
                  height: 38,
                  decoration: BoxDecoration(
                    color: iconBg,
                    borderRadius: BorderRadius.circular(10),
                  ),
                  alignment: Alignment.center,
                  child: Icon(icon, size: 20, color: iconColor),
                ),
                const SizedBox(width: 10),

                // Center Info
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Flexible(
                            child: Text(
                              title,
                              style: AppTypography.bodySmall.copyWith(
                                fontWeight: FontWeight.w700,
                              ),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                          const SizedBox(width: 6),
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 6,
                              vertical: 2,
                            ),
                            decoration: BoxDecoration(
                              color: badgeBg,
                              borderRadius: BorderRadius.circular(5),
                            ),
                            child: Text(
                              badgeLabel,
                              style: AppTypography.extraTiny.copyWith(
                                fontWeight: FontWeight.w800,
                                color: badgeColor,
                                fontSize: 9,
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 3),
                      Text(
                        subtitle,
                        style: AppTypography.extraTiny.copyWith(
                          color: AppColors.textSecondary,
                        ),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ],
                  ),
                ),

                // Right Amount & Chevron
                if (amountText.isNotEmpty) ...[
                  const SizedBox(width: 8),
                  Text(
                    amountText,
                    style: AppTypography.body.copyWith(
                      fontWeight: FontWeight.w800,
                      color: amountColor,
                    ),
                  ),
                ],
                const SizedBox(width: 4),
                Icon(
                  Icons.chevron_right_rounded,
                  size: 18,
                  color: AppColors.textLight,
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  String _formatItemTime(DateTime time) =>
      DateFormat('h:mm a').format(ActivityDates.clock(time));
}

class _Section extends StatelessWidget {
  const _Section({
    required this.title,
    required this.child,
  }) : trailing = null;
  final String title;
  final Widget child;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppTokens.radius),
        boxShadow: AppTokens.shadow,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(title, style: AppTypography.sectionTitle),
              ),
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

class _Avatar extends StatelessWidget {
  const _Avatar({required this.name, this.size = 40, this.image});
  final String name;
  final double size;
  final ImageProvider? image;

  Color _color() {
    final palette = [
      AppColors.primary,
      AppColors.info,
      AppColors.purple,
      AppColors.success,
      AppColors.warning,
    ];
    if (name.isEmpty) return AppColors.textLight;
    final h = name.codeUnits.fold<int>(0, (a, b) => (a + b) & 0xFF);
    return palette[h % palette.length];
  }

  String _initials() {
    final parts = name.trim().split(RegExp(r'\s+'));
    if (parts.isEmpty || parts.first.isEmpty) return '-';
    return parts.take(2).map((p) => p.isEmpty ? '' : p[0].toUpperCase()).join();
  }

  @override
  Widget build(BuildContext context) {
    final c = _color();
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: c.withAlpha(40),
        borderRadius: BorderRadius.circular(size / 2),
        image: image != null
            ? DecorationImage(image: image!, fit: BoxFit.cover)
            : null,
      ),
      alignment: Alignment.center,
      child: image != null
          ? null
          : Text(
              _initials(),
              style: TextStyle(
                color: c,
                fontWeight: FontWeight.w800,
                fontSize: size * 0.36,
              ),
            ),
    );
  }
}

class _AgentMetricsRow extends StatelessWidget {
  const _AgentMetricsRow({
    required this.summary,
    required this.fmt,
    required this.t,
  });
  final DashboardSummary summary;
  final NumberFormat fmt;
  final T t;

  @override
  Widget build(BuildContext context) {
    final mtd = summary.monthToDate;
    return Column(
      children: [
        Row(
          children: [
            Expanded(
              child: _StatTile(
                icon: Icons.account_circle,
                iconColor: AppColors.info,
                iconBg: AppColors.infoBg,
                label: t.x('dash.customers'),
                value: '${summary.totalCustomers}',
                sub: '${summary.activeLoans} ${t.x('dash.active_loans')}',
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: _StatTile(
                icon: Icons.check_circle,
                iconColor: AppColors.success,
                iconBg: AppColors.successBg,
                label: t.x('an.hit_rate'),
                value: '${summary.hitRate.round()}%',
                sub:
                    '${fmt.format(summary.todayPending)} ${t.x('dash.remaining')}',
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),
        // DEC-05: month-to-date, server figures (same maths as today's).
        Row(
          children: [
            Expanded(
              child: _StatTile(
                icon: Icons.calendar_month,
                iconColor: AppColors.primary,
                iconBg: AppColors.primaryLight,
                label: t.x('dash.month_rate'),
                value: '${mtd.pct.round()}%',
                sub: '${t.x('dash.mtd_expected')}: ${fmt.format(mtd.expected)}',
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: _StatTile(
                icon: Icons.payments_outlined,
                iconColor: AppColors.success,
                iconBg: AppColors.successBg,
                label: t.x('dash.mtd_collected'),
                value: fmt.format(mtd.collected),
                sub: '${t.x('dash.mtd_expected')}: ${fmt.format(mtd.expected)}',
              ),
            ),
          ],
        ),
      ],
    );
  }
}

class _DefaulterAlerts extends ConsumerWidget {
  const _DefaulterAlerts({
    required this.summary,
    required this.fmt,
    required this.t,
  });
  final DashboardSummary summary;
  final NumberFormat fmt;
  final T t;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (summary.defaulterAlerts.isEmpty) return const SizedBox.shrink();

    return _Section(
      title: t.x('dash.at_risk_loans'),
      child: Column(
        children: [
          for (final alert in summary.defaulterAlerts)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: Row(
                children: [
                  _Avatar(
                    name: alert.customerName,
                    size: 36,
                    image: alert.customerPhoto != null &&
                            alert.customerPhoto!.isNotEmpty
                        ? authedImage(ref, alert.customerPhoto!)
                        : null,
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          alert.customerName,
                          style: AppTypography.bodyLarge,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                        Text(
                          [alert.customerCode, alert.loanCode]
                              .where((s) => s.isNotEmpty)
                              .join(' · '),
                          style: AppTypography.caption,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ],
                    ),
                  ),
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.end,
                    children: [
                      Text(
                        fmt.format(alert.overdueAmount),
                        style: AppTypography.label
                            .copyWith(color: AppColors.danger),
                      ),
                      Text(
                        t.x('dash.overdue_loans'),
                        style: AppTypography.extraTiny,
                      ),
                    ],
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

class _RoutePerformanceList extends ConsumerWidget {
  const _RoutePerformanceList({
    required this.summary,
    required this.fmt,
    required this.t,
  });
  final DashboardSummary summary;
  final NumberFormat fmt;
  final T t;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (summary.routePerformance.isEmpty) return const SizedBox.shrink();
    return _Section(
      title: t.x('dash.route_performance'),
      child: Column(
        children: [
          for (final rp in summary.routePerformance)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: Row(
                children: [
                  Container(
                    width: 36,
                    height: 36,
                    decoration: BoxDecoration(
                      color: AppColors.primaryLight,
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Icon(
                      Icons.route,
                      color: AppColors.primaryDark,
                      size: 20,
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          rp.name,
                          style: AppTypography.bodyLarge,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                        Text(
                          '${rp.customers} ${t.x('dash.customers_suffix')}',
                          style: AppTypography.caption,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ],
                    ),
                  ),
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.end,
                    children: [
                      Text(
                        fmt.format(summary.routeCollections[rp.id] ?? 0),
                        style: AppTypography.label
                            .copyWith(color: AppColors.success),
                      ),
                      Text(
                        t.x('dash.collected_today'),
                        style: AppTypography.extraTiny,
                      ),
                    ],
                  ),
                  const SizedBox(width: 12),
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.end,
                    children: [
                      Text(
                        fmt.format(rp.overdue),
                        style: AppTypography.label
                            .copyWith(color: AppColors.danger),
                      ),
                      Text(
                        t.x('status.overdue'),
                        style: AppTypography.extraTiny,
                      ),
                    ],
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

class _SpotlightCards extends StatelessWidget {
  const _SpotlightCards({required this.summary, required this.fmt});
  final DashboardSummary summary;
  final NumberFormat fmt;

  @override
  Widget build(BuildContext context) {
    if (summary.bestPayer == null && summary.highestBorrower == null) {
      return const SizedBox.shrink();
    }
    return Row(
      children: [
        if (summary.bestPayer != null)
          Expanded(
            child: Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                gradient: const LinearGradient(
                  colors: [Color(0xFF10B981), Color(0xFF059669)],
                ),
                borderRadius: BorderRadius.circular(AppTokens.radius),
                boxShadow: AppTokens.shadow,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Icon(Icons.star, color: Colors.white, size: 20),
                  const SizedBox(height: 8),
                  Text(
                    summary.bestPayer!,
                    style: AppTypography.bodyLarge.copyWith(
                      color: Colors.white,
                      fontWeight: FontWeight.bold,
                    ),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  const SizedBox(height: 2),
                  Text(
                    'Best Payer',
                    style:
                        AppTypography.caption.copyWith(color: Colors.white70),
                  ),
                ],
              ),
            ),
          ),
        if (summary.bestPayer != null && summary.highestBorrower != null)
          const SizedBox(width: 12),
        if (summary.highestBorrower != null)
          Expanded(
            child: Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                gradient: const LinearGradient(
                  colors: [Color(0xFFF59E0B), Color(0xFFD97706)],
                ),
                borderRadius: BorderRadius.circular(AppTokens.radius),
                boxShadow: AppTokens.shadow,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Icon(
                    Icons.trending_up_rounded,
                    color: Colors.white,
                    size: 20,
                  ),
                  const SizedBox(height: 8),
                  Text(
                    summary.highestBorrower!,
                    style: AppTypography.bodyLarge.copyWith(
                      color: Colors.white,
                      fontWeight: FontWeight.bold,
                    ),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  const SizedBox(height: 2),
                  Text(
                    'Highest Borrower',
                    style:
                        AppTypography.caption.copyWith(color: Colors.white70),
                  ),
                ],
              ),
            ),
          ),
      ],
    );
  }
}

class _ModeSplitCard extends StatelessWidget {
  const _ModeSplitCard({required this.summary, required this.fmt});
  final DashboardSummary summary;
  final NumberFormat fmt;

  @override
  Widget build(BuildContext context) {
    if (summary.todayByMode.isEmpty) return const SizedBox.shrink();

    final maxVal = summary.todayByMode.values.fold<double>(
      1.0,
      (max, v) => v > max ? v : max,
    );

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppTokens.radius),
        boxShadow: AppTokens.shadow,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Collection Split by Mode', style: AppTypography.sectionTitle),
          const SizedBox(height: 12),
          for (final entry in summary.todayByMode.entries) ...[
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        entry.key.toUpperCase(),
                        style: AppTypography.body
                            .copyWith(fontWeight: FontWeight.bold),
                      ),
                      Text(
                        fmt.format(entry.value),
                        style: AppTypography.caption,
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Stack(
                    children: [
                      Container(
                        height: 8,
                        width: double.infinity,
                        decoration: BoxDecoration(
                          color: AppColors.border,
                          borderRadius: BorderRadius.circular(4),
                        ),
                      ),
                      FractionallySizedBox(
                        widthFactor: (entry.value / maxVal).clamp(0.02, 1.0),
                        child: Container(
                          height: 8,
                          decoration: BoxDecoration(
                            color: AppColors.primary,
                            borderRadius: BorderRadius.circular(4),
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _PendingUpiList extends ConsumerWidget {
  const _PendingUpiList({required this.summary, required this.fmt});
  final DashboardSummary summary;
  final NumberFormat fmt;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final pending = summary.pendingUpiCollections;
    if (!summary.upiManualVerification || pending.isEmpty) {
      return const SizedBox.shrink();
    }

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppTokens.radius),
        boxShadow: AppTokens.shadow,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                'Pending UPI Verifications (${pending.length})',
                style: AppTypography.sectionTitle,
              ),
              TextButton(
                onPressed: () {
                  showModalBottomSheet<bool>(
                    context: context,
                    isScrollControlled: true,
                    builder: (_) => VerifyUpiSheet(pending: pending, fmt: fmt),
                  ).then((success) {
                    if (success == true) {
                      ref.invalidate(dashboardSummaryProvider);
                    }
                  });
                },
                child: const Text('Verify All'),
              ),
            ],
          ),
          const SizedBox(height: 8),
          ListView.builder(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            itemCount: pending.length.clamp(0, 5),
            itemBuilder: (_, i) {
              final p = pending[i];
              return ListTile(
                dense: true,
                contentPadding: EdgeInsets.zero,
                title: Text(
                  '${p.customerName} — ${fmt.format(p.amount)}',
                  style:
                      AppTypography.body.copyWith(fontWeight: FontWeight.bold),
                ),
                subtitle: Text('${p.loanCode} · ${p.agentName}'),
                trailing: TextButton(
                  onPressed: () {
                    showModalBottomSheet<bool>(
                      context: context,
                      isScrollControlled: true,
                      builder: (_) => VerifyUpiSheet(pending: [p], fmt: fmt),
                    ).then((success) {
                      if (success == true) {
                        ref.invalidate(dashboardSummaryProvider);
                      }
                    });
                  },
                  child: const Text('Verify'),
                ),
              );
            },
          ),
        ],
      ),
    );
  }
}

class _LoadingSkeleton extends StatelessWidget {
  const _LoadingSkeleton();

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: const [
        Skeleton(height: 50, borderRadius: AppTokens.radius),
        SizedBox(height: 14),
        Skeleton(height: 140, borderRadius: 20),
        SizedBox(height: 14),
        Skeleton(height: 90, borderRadius: AppTokens.radius),
        SizedBox(height: 14),
        Skeleton(height: 90, borderRadius: AppTokens.radius),
        SizedBox(height: 14),
        Skeleton(height: 110, borderRadius: AppTokens.radius),
        SizedBox(height: 14),
        Skeleton(height: 200, borderRadius: AppTokens.radius),
      ],
    );
  }
}

class _ErrorState extends ConsumerWidget {
  const _ErrorState({required this.message});
  final String message;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = T.of(ref);
    return ListView(
      children: [
        const SizedBox(height: 80),
        Icon(Icons.cloud_off, size: 56, color: AppColors.textLight),
        const SizedBox(height: 12),
        Text(
          t.x('err.could_not_load_dashboard'),
          textAlign: TextAlign.center,
          style: AppTypography.sectionTitle,
        ),
        const SizedBox(height: 6),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 32),
          child: Text(
            message,
            textAlign: TextAlign.center,
            style: AppTypography.body.copyWith(color: AppColors.textSecondary),
          ),
        ),
        const SizedBox(height: 16),
        Center(
          child: Wrap(
            spacing: 12,
            runSpacing: 8,
            children: [
              ElevatedButton.icon(
                onPressed: () {
                  ref.invalidate(dashboardSummaryProvider);
                },
                icon: const Icon(Icons.refresh, size: 18),
                label: const Text('Reload'),
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppColors.primary,
                  foregroundColor: Colors.white,
                ),
              ),
              if (message.contains('401') ||
                  message.toLowerCase().contains('unauthorized'))
                OutlinedButton.icon(
                  onPressed: () {
                    ref.read(authControllerProvider.notifier).logout();
                  },
                  icon: const Icon(Icons.login, size: 18),
                  label: const Text('Sign In Again'),
                ),
            ],
          ),
        ),
      ],
    );
  }
}

class _SecuredLendingHome extends ConsumerWidget {
  const _SecuredLendingHome({required this.appType});
  final String appType;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = T.of(ref);
    final auto = appType == AppType.autofinance;
    final user = ref.watch(authControllerProvider).user;
    final canManage = user?.role != UserRole.agent;
    final portfolio = ref.watch(dashboardSummaryProvider);
    final fmt = ref.watch(currencyFmtProvider);
    final shortcuts = [
      (Icons.add_circle_outline, 'title.new_loan', '/loans/new'),
      (Icons.folder_open_outlined, 'title.loans', '/loans'),
      (Icons.person_add_alt_1_rounded, 'dash.new_customer', '/customers/new'),
      (Icons.people_outline, 'title.customers', '/customers'),
      (Icons.payments_outlined, 'coll.title', '/collection'),
      if (auto) (Icons.directions_car_outlined, 'title.vehicles', '/vehicles'),
      if (auto &&
          canManage &&
          ref.watch(mobileParityProvider).asData?.value.contains('office') ==
              true)
        (
          Icons.storefront_outlined,
          'enterprise.autoOffice',
          '/vehicles/office'
        ),
      if (!auto && canManage)
        (Icons.tune_outlined, 'gold.master.title', '/gold-settings'),
      if (!auto && canManage)
        (Icons.assessment_outlined, 'gold.pledge_report', '/gold-reports'),
    ];
    final overview = SecuredOverview(
      auto: auto,
      portfolio: portfolio,
      actions: shortcuts,
      label: t.x,
      money: fmt.format,
      retry: () => ref.invalidate(dashboardSummaryProvider),
      open: (route) => context.push(route),
    );
    return PopScope(
      canPop: context.canPop() || !canManage,
      onPopInvokedWithResult: (popped, _) {
        if (!popped && canManage) context.go('/portal');
      },
      child: Scaffold(
        bottomNavigationBar: const AppBottomNav(currentRoute: '/dashboard'),
        appBar: AppBar(
          actions: [
            IconButton(
              icon: const Icon(Icons.search),
              tooltip: MaterialLocalizations.of(context).searchFieldLabel,
              onPressed: () => OmniSearchSheet.show(context),
            ),
            IconButton(
              // NOT-03: unread badge, same total as the web bell.
              icon: Badge(
                isLabelVisible:
                    (ref.watch(unreadNotificationsCountProvider).asData?.value ??
                            0) >
                        0,
                label: Text(
                    '${ref.watch(unreadNotificationsCountProvider).asData?.value ?? 0}'),
                child: const Icon(Icons.notifications_outlined),
              ),
              onPressed: () async {
                await context.push('/notifications');
                ref.invalidate(unreadNotificationsCountProvider);
              },
            ),
            IconButton(
              icon: const Icon(Icons.menu),
              tooltip: MaterialLocalizations.of(context).openAppDrawerTooltip,
              onPressed: () => context.push('/more'),
            ),
          ],
          leading: canManage
              ? BackButton(onPressed: () {
                  if (context.canPop()) {
                    context.pop();
                  } else {
                    context.go('/portal');
                  }
                })
              : null,
          title: ModuleAppBarTitle(
              title: t.x('staff.module.' + appType),
              subtitle: t.x('dash.title')),
        ),
        body: RefreshIndicator(
          onRefresh: () async {
            ref.invalidate(dailyCollectionHeatMapPointsProvider);
            ref.invalidate(mapPinsProvider);
            ref.invalidate(unreadNotificationsCountProvider);
            ref.invalidate(dashboardSummaryProvider);
            await ref.read(dashboardSummaryProvider.future);
          },
          child: SafeArea(
            top: false,
            child: Align(
              alignment: Alignment.topCenter,
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 680),
                child: portfolio.asData == null
                    ? ListView(
                        physics: const AlwaysScrollableScrollPhysics(),
                        padding: const EdgeInsets.all(16),
                        children: [
                          _GreetingRow(name: user?.name ?? '', t: t),
                          const SizedBox(height: 14),
                          overview,
                        ],
                      )
                    : _DashboardBody(
                        summary: portfolio.requireValue,
                        fmt: fmt,
                        userName: user?.name ?? '',
                        t: t,
                        responsive: true,
                        moduleOverview: overview,
                      ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
