// ignore_for_file: require_trailing_commas

import 'package:zolofund/core/l10n/customer_error.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:go_router/go_router.dart';

import 'package:zolofund/core/auth/auth_controller.dart';
import 'package:zolofund/core/currency/currency_controller.dart';
import 'package:zolofund/core/l10n/language_controller.dart';
import 'package:zolofund/core/theme/app_colors.dart';
import 'package:zolofund/core/theme/app_tokens.dart';
import 'package:zolofund/core/theme/app_typography.dart';
import 'package:zolofund/data/models/reports.dart';
import 'package:zolofund/data/services/reports_service.dart';
import 'package:zolofund/data/services/accounting_service.dart';
import 'package:zolofund/data/services/mobile_parity.dart';
import 'package:zolofund/data/models/user.dart';
import 'package:zolofund/features/accounting/journal_entry_form.dart';
import 'package:zolofund/features/accounting/budget_detail_screen.dart';
import 'package:zolofund/features/accounting/premium_settings_form.dart';
import 'package:zolofund/features/accounting/vendor_bills_view.dart';
import 'package:zolofund/features/accounting/tax_actions_view.dart';
import 'package:zolofund/features/accounting/export_actions_view.dart';
import 'package:zolofund/features/billing/widgets/plan_upgrade_sheet.dart';
import 'package:zolofund/shared/widgets/bottom_nav.dart';
import 'package:zolofund/shared/widgets/app_button.dart';
import 'package:zolofund/shared/widgets/skeleton.dart';

/// Date range for the summary KPIs (null = all time), sent to the server.
final _accountingRangeProvider = StateProvider.autoDispose<DateTimeRange?>((ref) => null);

final _accountingSummaryProvider =
    FutureProvider.autoDispose<AccountingSummary>((ref) {
  final range = ref.watch(_accountingRangeProvider);
  final f = DateFormat('yyyy-MM-dd');
  return ref.watch(reportsServiceProvider).fetchAccountingSummary(
        from: range == null ? null : f.format(range.start),
        to: range == null ? null : f.format(range.end),
      );
});

final _cashflowProvider =
    FutureProvider.autoDispose<Map<String, dynamic>>((ref) {
  return ref.watch(accountingServiceProvider).getCashflow();
});

/// ACC-03: approvals list filter (null = all statuses).
final _approvalStatusProvider =
    StateProvider.autoDispose<String?>((ref) => 'pending');

final _accountingApprovalsProvider =
    FutureProvider.autoDispose<List<Map<String, dynamic>>>((ref) {
  return ref
      .watch(accountingServiceProvider)
      .listAccountingApprovals(status: ref.watch(_approvalStatusProvider));
});

final _budgetsProvider =
    FutureProvider.autoDispose<List<Map<String, dynamic>>>((ref) {
  return ref.watch(accountingServiceProvider).listBudgets();
});

final _premiumSettingsProvider =
    FutureProvider.autoDispose<Map<String, dynamic>>((ref) {
  return ref.watch(accountingServiceProvider).getPremiumSettings();
});

class AccountingScreen extends ConsumerStatefulWidget {
  const AccountingScreen({super.key});

  @override
  ConsumerState<AccountingScreen> createState() => _AccountingScreenState();
}

class _AccountingScreenState extends ConsumerState<AccountingScreen> {
  // Navigation sub-view: dashboard, core premium views, and parity gap views.
  String _activeView = 'dashboard';

  @override
  Widget build(BuildContext context) {
    final t = T.of(ref);
    final premiumEnabled =
        ref.watch(authControllerProvider).user?.premiumAccountingEnabled ??
            false;
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        title: Text(_titleForView(t, premiumEnabled)),
        centerTitle: true,
        leading: _activeView != 'dashboard'
            ? IconButton(
                icon: const Icon(Icons.arrow_back),
                onPressed: () => setState(() => _activeView = 'dashboard'),
              )
            : IconButton(
                icon: const Icon(Icons.arrow_back),
                onPressed: () =>
                    context.canPop() ? context.pop() : context.go('/dashboard'),
              ),
        actions: [
          if (_activeView == 'dashboard')
            IconButton(
              icon: const Icon(Icons.refresh_rounded),
              onPressed: () {
                ref.invalidate(_accountingSummaryProvider);
              },
            ),
        ],
      ),
      body: SafeArea(
        child: !premiumEnabled && _activeView != 'dashboard'
            ? _buildDashboardView(context, premiumEnabled)
            : switch (_activeView) {
                'coa' => const _CoAView(),
                'journal' => const _JournalView(),
                'periods' => const _PeriodsView(),
                'statements' => const _StatementsView(),
                'cashflow' => const _CashflowView(),
                'approvals' => const _AccountingApprovalsView(),
                'budget' => const _BudgetView(),
          'tax' => const TaxActionsView(),
                'vendors' => const VendorBillsView(),
          'export' => const ExportActionsView(),
                'settings' => const _PremiumSettingsView(),
                _ => _buildDashboardView(context, premiumEnabled),
              },
      ),
      bottomNavigationBar: const AppBottomNav(currentRoute: '/accounting'),
    );
  }

  String _titleForView(T t, bool premiumEnabled) {
    if (!premiumEnabled) return t.x('title.accounting');
    return switch (_activeView) {
      'dashboard' => t.x('title.accounting'),
      'coa' => t.x('accounting.chart_of_accounts'),
      'journal' => t.x('accounting.manual_journals'),
      'periods' => t.x('accounting.fiscal_periods'),
      'statements' => t.x('accounting.financial_reports'),
      'cashflow' => t.x('accounting.cash_flow'),
      'approvals' => t.x('accounting.approvals'),
      'budget' => t.x('accounting.budget'),
      'tax' => t.x('accounting.tax_gst'),
      'vendors' => t.x('accounting.vendors_bills'),
      'export' => t.x('accounting.export_runs'),
      'settings' => t.x('accounting.premium_settings'),
      _ => t.x('title.accounting'),
    };
  }

  Widget _buildDashboardView(BuildContext context, bool premiumEnabled) {
    final t = T.of(ref);
    final summaryAsync = ref.watch(_accountingSummaryProvider);

    return RefreshIndicator(
      color: AppColors.primary,
      onRefresh: () async {
        ref.invalidate(_accountingSummaryProvider);
        await ref.read(_accountingSummaryProvider.future);
      },
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          // ACC-01: date range for the KPIs (server-computed).
          Row(
            children: [
              Expanded(
                child: OutlinedButton.icon(
                  icon: const Icon(Icons.date_range, size: 18),
                  label: Text(() {
                    final r = ref.watch(_accountingRangeProvider);
                    if (r == null) return t.x('acc.all_time');
                    final f = DateFormat('dd MMM yyyy');
                    return '${f.format(r.start)} – ${f.format(r.end)}';
                  }()),
                  onPressed: () async {
                    final now = DateTime.now();
                    final picked = await showDateRangePicker(
                      context: context,
                      firstDate: DateTime(now.year - 5),
                      lastDate: now,
                      initialDateRange: ref.read(_accountingRangeProvider),
                    );
                    if (picked != null) {
                      ref.read(_accountingRangeProvider.notifier).state = picked;
                    }
                  },
                ),
              ),
              if (ref.watch(_accountingRangeProvider) != null)
                IconButton(
                  icon: const Icon(Icons.clear),
                  onPressed: () =>
                      ref.read(_accountingRangeProvider.notifier).state = null,
                ),
            ],
          ),
          const SizedBox(height: 12),
          // Metrics Summary
          _SummarySection(summaryAsync: summaryAsync),
          const SizedBox(height: 16),
          const _QuickActions(),
          const SizedBox(height: 16),

          // Premium Operations Menu
          Text(t.x('accounting.premium_operations'),
              style: AppTypography.sectionTitle),
          const SizedBox(height: 12),
          Stack(
            children: [
              GridView.count(
                crossAxisCount: 2,
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                crossAxisSpacing: 12,
                mainAxisSpacing: 12,
                childAspectRatio: 1.4,
                children: [
                  _MenuTile(
                    title: t.x('accounting.chart_of_accounts'),
                    icon: Icons.account_tree_outlined,
                    color: Colors.blue,
                    onTap: () => setState(() => _activeView = 'coa'),
                  ),
                  _MenuTile(
                    title: t.x('accounting.manual_journals'),
                    icon: Icons.edit_note_outlined,
                    color: Colors.amber,
                    onTap: () => setState(() => _activeView = 'journal'),
                  ),
                  _MenuTile(
                    title: t.x('accounting.bank_rec'),
                    icon: Icons.account_balance_outlined,
                    color: Colors.green,
                    onTap: () => context.go('/accounting/bank-rec'),
                  ),
                  _MenuTile(
                    title: t.x('accounting.fiscal_periods'),
                    icon: Icons.lock_clock_outlined,
                    color: Colors.red,
                    onTap: () => setState(() => _activeView = 'periods'),
                  ),
                  _MenuTile(
                    title: t.x('accounting.financial_reports'),
                    icon: Icons.trending_up_outlined,
                    color: Colors.purple,
                    onTap: () => setState(() => _activeView = 'statements'),
                  ),
                  _MenuTile(
                    title: t.x('accounting.cash_flow'),
                    icon: Icons.waterfall_chart_outlined,
                    color: Colors.teal,
                    onTap: () => setState(() => _activeView = 'cashflow'),
                  ),
                  _MenuTile(
                    title: t.x('accounting.approvals'),
                    icon: Icons.task_alt_outlined,
                    color: Colors.indigo,
                    onTap: () => setState(() => _activeView = 'approvals'),
                  ),
                  _MenuTile(
                    title: t.x('accounting.budget'),
                    icon: Icons.savings_outlined,
                    color: Colors.cyan,
                    onTap: () => setState(() => _activeView = 'budget'),
                  ),
                  _MenuTile(
                    title: t.x('accounting.tax_gst'),
                    icon: Icons.receipt_long_outlined,
                    color: Colors.deepOrange,
                    onTap: () => setState(() => _activeView = 'tax'),
                  ),
                  _MenuTile(
                    title: t.x('accounting.vendors'),
                    icon: Icons.store_outlined,
                    color: Colors.brown,
                    onTap: () => setState(() => _activeView = 'vendors'),
                  ),
                  _MenuTile(
                    title: t.x('accounting.export_runs'),
                    icon: Icons.ios_share_outlined,
                    color: Colors.blueGrey,
                    onTap: () => setState(() => _activeView = 'export'),
                  ),
                  _MenuTile(
                    title: t.x('accounting.premium_settings'),
                    icon: Icons.tune_outlined,
                    color: Colors.grey,
                    onTap: () => setState(() => _activeView = 'settings'),
                  ),
                ],
              ),
              if (!premiumEnabled)
                Positioned.fill(
                  child: Material(
                    color: AppColors.background.withValues(alpha: 0.88),
                    child: Semantics(
                      button: true,
                      label: t.x('accounting.unlock_premium'),
                      child: InkWell(
                        onTap: () => showPlanUpgradeSheet(context, ref,
                            featureKey: 'premium_accounting'),
                        child: Center(
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              const Icon(Icons.lock_outline, size: 36),
                              const SizedBox(height: 12),
                              Text(t.x('accounting.premium_locked'),
                                  textAlign: TextAlign.center,
                                  style: AppTypography.sectionTitle),
                              const SizedBox(height: 8),
                              Text(t.x('accounting.unlock_premium'),
                                  textAlign: TextAlign.center),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 24),
        ],
      ),
    );
  }
}

// ── Menu Tile Widget ──────────────────────────────────────────────────────────

/// ACC-03: the web Accounting quick actions (Capital add / Withdraw / Expense).
class _QuickActions extends ConsumerWidget {
  const _QuickActions();

  Future<void> _open(BuildContext context, WidgetRef ref, String type) async {
    final t = T.of(ref);
    final amountCtrl = TextEditingController();
    final descCtrl = TextEditingController();
    var category = 'cash';
    var date = DateTime.now();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setLocal) => AlertDialog(
          title: Text(t.x(type == 'capital_add'
              ? 'acc.capital_add'
              : type == 'capital_withdraw'
                  ? 'acc.withdraw'
                  : 'acc.expense')),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  controller: amountCtrl,
                  keyboardType: const TextInputType.numberWithOptions(decimal: true),
                  decoration: InputDecoration(labelText: t.x('accounting.amount')),
                ),
                DropdownButtonFormField<String>(
                  initialValue: category,
                  decoration: InputDecoration(labelText: t.x('acc.category')),
                  items: [
                    for (final c in const ['cash', 'bank', 'upi', 'salary', 'rent', 'other'])
                      DropdownMenuItem(value: c, child: Text(t.x('acc.cat_$c'))),
                  ],
                  onChanged: (v) => setLocal(() => category = v ?? 'cash'),
                ),
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(t.x('accounting.entry_date')),
                  subtitle: Text(DateFormat('dd MMM yyyy').format(date)),
                  trailing: const Icon(Icons.calendar_today, size: 18),
                  onTap: () async {
                    final d = await showDatePicker(
                      context: ctx,
                      initialDate: date,
                      firstDate: DateTime(date.year - 5),
                      lastDate: DateTime.now(),
                    );
                    if (d != null) setLocal(() => date = d);
                  },
                ),
                TextField(
                  controller: descCtrl,
                  maxLines: 2,
                  decoration: InputDecoration(labelText: t.x('accounting.description')),
                ),
              ],
            ),
          ),
          actions: [
            TextButton(
                onPressed: () => Navigator.pop(ctx, false),
                child: Text(t.x('common.cancel'))),
            FilledButton(
                onPressed: () => Navigator.pop(ctx, true),
                child: Text(t.x('acc.add_entry'))),
          ],
        ),
      ),
    );
    final amount = double.tryParse(amountCtrl.text.trim()) ?? 0;
    final description = descCtrl.text.trim();
    amountCtrl.dispose();
    descCtrl.dispose();
    if (ok != true || amount <= 0 || !context.mounted) return;
    try {
      await ref.read(reportsServiceProvider).createAccountingEntry(
            type: type,
            amount: amount,
            category: category,
            description: description,
            entryDate: DateFormat('yyyy-MM-dd').format(date),
          );
      ref.invalidate(_accountingSummaryProvider);
    } catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text(customerError(context, e))));
      }
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = T.of(ref);
    return _Card(
      title: t.x('acc.quick_actions'),
      child: Column(
        children: [
          Row(
            children: [
              Expanded(
                child: FilledButton.icon(
                  icon: const Icon(Icons.add_circle_outline, size: 16),
                  label: Text(t.x('acc.capital_add')),
                  onPressed: () => _open(context, ref, 'capital_add'),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: FilledButton.icon(
                  style: FilledButton.styleFrom(backgroundColor: AppColors.danger),
                  icon: const Icon(Icons.remove_circle_outline, size: 16),
                  label: Text(t.x('acc.withdraw')),
                  onPressed: () => _open(context, ref, 'capital_withdraw'),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: FilledButton.icon(
                  style: FilledButton.styleFrom(backgroundColor: AppColors.warning),
                  icon: const Icon(Icons.receipt_long, size: 16),
                  label: Text(t.x('acc.expense')),
                  onPressed: () => _open(context, ref, 'expense'),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Text(t.x('acc.auto_recorded'), style: AppTypography.caption),
        ],
      ),
    );
  }
}

class _MenuTile extends StatelessWidget {
  const _MenuTile(
      {required this.title,
      required this.icon,
      required this.color,
      required this.onTap});
  final String title;
  final IconData icon;
  final Color color;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(AppTokens.radius),
      child: Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: AppColors.surface,
          borderRadius: BorderRadius.circular(AppTokens.radius),
          boxShadow: AppTokens.shadow,
          border: Border.all(color: AppColors.border),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            CircleAvatar(
              backgroundColor: color.withValues(alpha: 0.1),
              child: Icon(icon, color: color),
            ),
            Text(
              title,
              style: AppTypography.nameLg.copyWith(fontSize: 13),
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
            ),
          ],
        ),
      ),
    );
  }
}

// ── Summary Section ───────────────────────────────────────────────────────────

class _SummarySection extends ConsumerWidget {
  const _SummarySection({required this.summaryAsync});
  final AsyncValue<AccountingSummary> summaryAsync;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = T.of(ref);
    return _Card(
      title: t.x('acc.accounting_summary'),
      child: summaryAsync.when(
        loading: () => const Skeleton(height: 160),
        error: (e, _) => _InlineError(message: customerError(context, e)),
        data: (s) => _SummaryBody(summary: s),
      ),
    );
  }
}

class _SummaryBody extends ConsumerWidget {
  const _SummaryBody({required this.summary});
  final AccountingSummary summary;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = T.of(ref);
    final fmt = ref.watch(currencyFmtProvider);
    final isChit = AppType.userIsChit(ref.watch(authControllerProvider).user);
    final isProfitable = summary.netProfit >= 0;

    return Column(
      children: [
        _FinRow(
          icon: Icons.arrow_downward_rounded,
          iconColor: AppColors.success,
          iconBg: AppColors.successBg,
          label: t.x('acc.collected'),
          value: fmt.format(summary.totalCollected),
          valueColor: AppColors.success,
        ),
        if (!isChit) ...[
          const _Divider(),
          _FinRow(
            icon: Icons.arrow_upward_rounded,
            iconColor: AppColors.danger,
            iconBg: AppColors.dangerBg,
            label: t.x('acc.disbursed'),
            value: fmt.format(summary.totalDisbursed),
            valueColor: AppColors.danger,
          ),
        ],
        const _Divider(),
        _FinRow(
          icon: Icons.receipt_long_outlined,
          iconColor: AppColors.warning,
          iconBg: AppColors.warningBg,
          label: t.x('acc.expenses'),
          value: fmt.format(summary.totalExpenses),
          valueColor: AppColors.textPrimary,
        ),
        const _Divider(),
        _FinRow(
          icon: Icons.account_balance_outlined,
          iconColor: AppColors.info,
          iconBg: AppColors.infoBg,
          label: t.x('acc.capital_balance'),
          value: fmt.format(summary.currentCapital),
          valueColor: AppColors.info,
        ),
        for (final metric in <(String, double)>[
          (t.x('acc.liquid_cash'), summary.liquidCash),
          (t.x('wallet.branch_pool_balance'), summary.branchCashAvailable),
          if (!isChit) (t.x('wallet.agents_float'), summary.agentFloat),
          if (!isChit) (t.x('acc.loan_outstanding'), summary.loanOutstanding),
          (t.x('acc.net_worth'), summary.netWorth),
          (t.x('acc.capital_in'), summary.capitalIn),
          (t.x('acc.capital_out'), summary.capitalOut),
          if (!isChit) ...[
            (t.x('acc.released_to_agents'), summary.releasedToAgents),
            (t.x('acc.total_deductions'), summary.totalDeductions),
            (t.x('acc.total_interest'), summary.totalInterest),
            (t.x('acc.penalty_income'), summary.penaltyIncome),
            (t.x('acc.projected_revenue'), summary.projectedRevenue),
          ],
        ]) ...[
          const _Divider(),
          _FinRow(
            icon: Icons.account_balance_wallet_outlined,
            iconColor: AppColors.info,
            iconBg: AppColors.infoBg,
            label: metric.$1,
            value: fmt.format(metric.$2),
            valueColor: AppColors.textPrimary,
          ),
        ],
        const SizedBox(height: 12),
        Container(
          width: double.infinity,
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          decoration: BoxDecoration(
            color: isProfitable ? AppColors.successBg : AppColors.dangerBg,
            borderRadius: BorderRadius.circular(AppTokens.radiusSm),
          ),
          child: Row(
            children: [
              Icon(
                isProfitable
                    ? Icons.trending_up_rounded
                    : Icons.trending_down_rounded,
                color: isProfitable ? AppColors.success : AppColors.danger,
                size: 20,
              ),
              const SizedBox(width: 10),
              Text(
                t.x('acc.net_pl'),
                style: AppTypography.bodyLarge.copyWith(
                  color: isProfitable
                      ? AppColors.successText
                      : AppColors.dangerText,
                ),
              ),
              const Spacer(),
              Text(
                fmt.format(summary.netProfit),
                style: AppTypography.sectionTitle.copyWith(
                  color: isProfitable ? AppColors.success : AppColors.danger,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _FinRow extends StatelessWidget {
  const _FinRow({
    required this.icon,
    required this.iconColor,
    required this.iconBg,
    required this.label,
    required this.value,
    required this.valueColor,
  });
  final IconData icon;
  final Color iconColor, iconBg, valueColor;
  final String label, value;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 10),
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
          Expanded(child: Text(label, style: AppTypography.bodyLarge)),
          Text(
            value,
            style: AppTypography.bodyLarge.copyWith(color: valueColor),
          ),
        ],
      ),
    );
  }
}

class _Divider extends StatelessWidget {
  const _Divider();

  @override
  Widget build(BuildContext context) =>
      Divider(color: AppColors.border, height: 1);
}

class _Card extends StatelessWidget {
  const _Card({required this.title, required this.child});
  final String title;
  final Widget child;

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
          Text(title, style: AppTypography.sectionTitle),
          const SizedBox(height: 14),
          child,
        ],
      ),
    );
  }
}

class _InlineError extends StatelessWidget {
  const _InlineError({required this.message});
  final String message;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 12),
      child: Row(
        children: [
          const Icon(Icons.error_outline, color: AppColors.danger, size: 18),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              message,
              style: AppTypography.body.copyWith(color: AppColors.danger),
            ),
          ),
        ],
      ),
    );
  }
}

// ── Chart of Accounts View (CoA) ──────────────────────────────────────────────

class _CashflowView extends ConsumerWidget {
  const _CashflowView();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = T.of(ref);
    final fmt = ref.watch(currencyFmtProvider);
    final async = ref.watch(_cashflowProvider);
    return _AsyncMapView(
      async: async,
      title: t.x('accounting.cashflow_summary'),
      // ACC-02: the web Cash Flow statement (lib/accounting/cashflow.ts).
      rows: (data) {
        final s = Map<String, dynamic>.from(
            (data['statement'] as Map?) ?? const <String, dynamic>{});
        List<_InfoRow> section(String title, String key, String netKey) => [
              ...((s[key] as List<dynamic>?) ?? const [])
                  .map((dynamic r) => Map<String, dynamic>.from(r as Map))
                  .map((r) => _InfoRow(
                      '$title · ${r['label'] ?? ''}', fmt.format(_num(r['amount'])))),
              _InfoRow('${t.x('accounting.cf_net')} $title',
                  fmt.format(_num(s[netKey]))),
            ];
        return [
          _InfoRow(t.x('accounting.cf_opening'), fmt.format(_num(s['openingCash']))),
          ...section(t.x('accounting.cf_operating'), 'operating', 'netOperating'),
          ...section(t.x('accounting.cf_investing'), 'investing', 'netInvesting'),
          ...section(t.x('accounting.cf_financing'), 'financing', 'netFinancing'),
          _InfoRow(t.x('accounting.cf_net_change'), fmt.format(_num(s['netChange']))),
          _InfoRow(t.x('accounting.cf_closing'), fmt.format(_num(s['closingCash']))),
        ];
      },
    );
  }
}

class _AccountingApprovalsView extends ConsumerWidget {
  const _AccountingApprovalsView();

  Future<void> _review(
      BuildContext context, WidgetRef ref, String id, String action) async {
    final t = T.of(ref);
    final noteController = TextEditingController();
    final note = await showDialog<String>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(t.x('accounting.review_$action')),
        content: action == 'cancel'
            ? null
            : TextField(
                controller: noteController,
                decoration:
                    InputDecoration(labelText: t.x('accounting.review_note')),
                maxLines: 3,
              ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext),
            child: Text(t.x('common.cancel')),
          ),
          TextButton(
            onPressed: () {
              if (action == 'reject' && noteController.text.trim().isEmpty) {
                return;
              }
              Navigator.pop(dialogContext, noteController.text.trim());
            },
            child: Text(t.x('accounting.review_$action')),
          ),
        ],
      ),
    );
    noteController.dispose();
    if (note == null || !context.mounted) return;
    try {
      await ref.read(accountingServiceProvider).reviewAccountingApproval(
            approvalId: id,
            action: action,
            note: note,
          );
      ref.invalidate(_accountingApprovalsProvider);
    } catch (error) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text(customerError(context, error))));
      }
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = T.of(ref);
    final fmt = ref.watch(currencyFmtProvider);
    final async = ref.watch(_accountingApprovalsProvider);
    final user = ref.watch(authControllerProvider).user;
    final reviewer =
        user?.role == UserRole.superadmin || user?.role == UserRole.developer;
    return async.when(
      loading: () => const Center(child: CircularProgressIndicator()),
      error: (error, _) =>
          Center(child: Text(customerError(context, error))),
      data: (rows) => RefreshIndicator(
        onRefresh: () async {
          ref.invalidate(_accountingApprovalsProvider);
          await ref.read(_accountingApprovalsProvider.future);
        },
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(t.x('accounting.pending_approvals'),
                      style: AppTypography.sectionTitle),
                ),
                DropdownButton<String?>(
                  value: ref.watch(_approvalStatusProvider),
                  items: [
                    DropdownMenuItem(value: null, child: Text(t.x('status.all'))),
                    for (final s in const ['pending', 'approved', 'rejected', 'cancelled'])
                      DropdownMenuItem(value: s, child: Text(t.x('status.$s'))),
                  ],
                  onChanged: (v) =>
                      ref.read(_approvalStatusProvider.notifier).state = v,
                ),
              ],
            ),
            const SizedBox(height: 12),
            if (rows.isEmpty) Text(t.x('accounting.no_pending_approvals')),
            for (final row in rows)
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(12),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('${row['entityType'] ?? ''} · L${row['level'] ?? 1}',
                          style: AppTypography.bodyLarge),
                      Text(fmt.format(_num(row['amount']))),
                      Text(
                          '${t.x('accounting.requester')}: ${(row['requestedBy'] as Map?)?['name'] ?? ''}'),
                      Text(
                          '${t.x('accounting.status')}: ${row['status'] ?? ''}'),
                      if (row['status'] == 'pending')
                        Wrap(
                          spacing: 8,
                          children: [
                            if (reviewer) ...[
                              TextButton(
                                onPressed: () => _review(context, ref,
                                    row['id'] as String, 'approve'),
                                child: Text(t.x('accounting.review_approve')),
                              ),
                              TextButton(
                                onPressed: () => _review(context, ref,
                                    row['id'] as String, 'reject'),
                                child: Text(t.x('accounting.review_reject')),
                              ),
                            ],
                            if (row['requestedById'] == user?.id)
                              TextButton(
                                onPressed: () => _review(context, ref,
                                    row['id'] as String, 'cancel'),
                                child: Text(t.x('accounting.review_cancel')),
                              ),
                          ],
                        ),
                    ],
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _BudgetView extends ConsumerWidget {
  const _BudgetView();

  Future<void> _create(BuildContext context, WidgetRef ref) async {
    final t = T.of(ref);
    final name = TextEditingController();
    final fiscalYear = TextEditingController();
    final input = await showDialog<(String, String)>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(t.x('accounting.create_budget')),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
                controller: name,
                decoration:
                    InputDecoration(labelText: t.x('accounting.budget_name'))),
            TextField(
                controller: fiscalYear,
                decoration:
                    InputDecoration(labelText: t.x('accounting.fiscal_year'))),
          ],
        ),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(dialogContext),
              child: Text(t.x('common.cancel'))),
          TextButton(
            onPressed: () {
              if (name.text.trim().isEmpty ||
                  !RegExp(r'^\d{4}-\d{2}$').hasMatch(fiscalYear.text.trim())) {
                return;
              }
              Navigator.pop(
                  dialogContext, (name.text.trim(), fiscalYear.text.trim()));
            },
            child: Text(t.x('accounting.create_budget')),
          ),
        ],
      ),
    );
    name.dispose();
    fiscalYear.dispose();
    if (input == null || !context.mounted) return;
    try {
      await ref
          .read(accountingServiceProvider)
          .createBudget(name: input.$1, fiscalYear: input.$2);
      ref.invalidate(_budgetsProvider);
    } catch (error) {
      if (context.mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(customerError(context, error))));
      }
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = T.of(ref);
    final fmt = ref.watch(currencyFmtProvider);
    final async = ref.watch(_budgetsProvider);
    final role = ref.watch(authControllerProvider).user?.role;
    final canEdit = role == UserRole.superadmin || role == UserRole.developer;
    return async.when(
      loading: () => const Center(child: CircularProgressIndicator()),
      error: (error, _) =>
          Center(child: Text(customerError(context, error))),
      data: (rows) => RefreshIndicator(
        onRefresh: () async {
          ref.invalidate(_budgetsProvider);
          await ref.read(_budgetsProvider.future);
        },
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            if (canEdit)
              OutlinedButton.icon(
                onPressed: () => _create(context, ref),
                icon: const Icon(Icons.add),
                label: Text(t.x('accounting.create_budget')),
              ),
            if (rows.isEmpty) Text(t.x('accounting.no_budgets')),
            for (final row in rows)
              Card(
                  child: ListTile(
                title: Text(row['name']?.toString() ?? ''),
                subtitle: Text(
                    '${row['fiscalYear'] ?? ''} · ${row['status'] ?? ''} · ${fmt.format(_num(row['annualTotal']))}'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () async {
                  await Navigator.push<void>(
                      context,
                      MaterialPageRoute(
                        builder: (_) =>
                            BudgetDetailScreen(id: row['id'] as String),
                      ));
                  ref.invalidate(_budgetsProvider);
                },
              )),
          ],
        ),
      ),
    );
  }
}

class _PremiumSettingsView extends ConsumerWidget {
  const _PremiumSettingsView();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = T.of(ref);
    final fmt = ref.watch(currencyFmtProvider);
    final async = ref.watch(_premiumSettingsProvider);
    final role = ref.watch(authControllerProvider).user?.role;
    final canEdit = role == UserRole.superadmin || role == UserRole.developer;
    return Column(children: [
      if (canEdit && async.valueOrNull != null)
        Padding(
          padding: const EdgeInsets.all(16),
          child: FilledButton.icon(
            onPressed: () async {
              await Navigator.push<bool>(
                  context,
                  MaterialPageRoute(
                    builder: (_) =>
                        PremiumSettingsForm(initial: async.valueOrNull!),
                  ));
              ref.invalidate(_premiumSettingsProvider);
            },
            icon: const Icon(Icons.edit_outlined),
            label: Text(t.x('accounting.edit_settings')),
          ),
        ),
      Expanded(
          child: _AsyncMapView(
        async: async,
        title: t.x('accounting.premium_settings'),
        rows: (data) => [
          _InfoRow('Fiscal year start',
              'Month ${data['fiscalYearStartMonth'] ?? 4}'),
          _InfoRow('GSTIN', data['gstin']?.toString() ?? 'Not set'),
          _InfoRow('GST scheme', data['gstScheme']?.toString() ?? ''),
          _InfoRow('Admin JE cap', fmt.format(_num(data['adminJeCap']))),
          _InfoRow('Admin bill cap', fmt.format(_num(data['adminBillCap']))),
          _InfoRow('Two-level threshold',
              fmt.format(_num(data['twoLevelApprovalThreshold']))),
          _InfoRow('Tally connector',
              data['tallyConnectorEnabled'] == true ? 'Enabled' : 'Disabled'),
        ],
      )),
    ]);
  }
}

class _AsyncMapView extends StatelessWidget {
  const _AsyncMapView({
    required this.async,
    required this.title,
    required this.rows,
  });

  final AsyncValue<Map<String, dynamic>> async;
  final String title;
  final List<_InfoRow> Function(Map<String, dynamic>) rows;

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        async.when(
          loading: () => const Skeleton(height: 220),
          error: (e, _) => _InlineError(message: customerError(context, e)),
          data: (data) => _InfoCard(title: title, rows: rows(data)),
        ),
      ],
    );
  }
}

class _InfoCard extends StatelessWidget {
  const _InfoCard({required this.title, required this.rows});
  final String title;
  final List<_InfoRow> rows;

  @override
  Widget build(BuildContext context) {
    return _Card(
      title: title,
      child: Column(
        children: [
          for (var i = 0; i < rows.length; i++) ...[
            rows[i],
            if (i != rows.length - 1) const _Divider(),
          ],
        ],
      ),
    );
  }
}

class _InfoRow extends StatelessWidget {
  const _InfoRow(this.label, this.value);
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Row(
        children: [
          Expanded(child: Text(label, style: AppTypography.body)),
          const SizedBox(width: 12),
          Flexible(
            child: Text(
              value,
              style: AppTypography.label,
              textAlign: TextAlign.end,
              overflow: TextOverflow.ellipsis,
            ),
          ),
        ],
      ),
    );
  }
}

double _num(dynamic value) => value == null
    ? 0
    : (value is num
        ? value.toDouble()
        : double.tryParse(value.toString()) ?? 0);

class _CoAView extends ConsumerStatefulWidget {
  const _CoAView();

  @override
  ConsumerState<_CoAView> createState() => _CoAViewState();
}

class _CoAViewState extends ConsumerState<_CoAView> {
  bool _loading = true;
  List<Map<String, dynamic>> _accounts = [];
  String _error = '';

  @override
  void initState() {
    super.initState();
    _fetchAccounts();
  }

  Future<void> _fetchAccounts() async {
    setState(() => _loading = true);
    try {
      final list =
          await ref.read(accountingServiceProvider).listCoA(showInactive: true);
      setState(() {
        _accounts = list;
        _loading = false;
      });
    } catch (e) {
      setState(() {
        _error = customerError(context, e);
        _loading = false;
      });
    }
  }

  Future<void> _toggleAccount(String id) async {
    setState(() => _loading = true);
    try {
      await ref.read(accountingServiceProvider).toggleCoAAccount(id);
      await _fetchAccounts();
    } catch (e) {
      setState(() => _loading = false);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(customerError(context, e))),
      );
    }
  }

  Future<void> _reseedCoA() async {
    setState(() => _loading = true);
    try {
      await ref.read(accountingServiceProvider).reseedCoA();
      await _fetchAccounts();
    } catch (e) {
      setState(() => _loading = false);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(customerError(context, e))),
      );
    }
  }

  Future<void> _showAccountForm([Map<String, dynamic>? account]) async {
    final t = T.of(ref);
    final code =
        TextEditingController(text: account?['code']?.toString() ?? '');
    final name =
        TextEditingController(text: account?['name']?.toString() ?? '');
    final subType =
        TextEditingController(text: account?['subType']?.toString() ?? '');
    final description =
        TextEditingController(text: account?['description']?.toString() ?? '');
    String classType = account?['classType']?.toString() ?? 'asset';
    String? parentId = account?['parentId']?.toString();
    bool isCash = account?['isCash'] == true;
    bool saving = false;
    await showDialog<void>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (dialogContext, setDialogState) => AlertDialog(
          title: Text(t.x(account == null
              ? 'accounting.create_account'
              : 'accounting.edit_account')),
          content: SizedBox(
            width: 420,
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  TextField(
                    controller: code,
                    enabled: account == null,
                    decoration: InputDecoration(
                        labelText: t.x('accounting.account_code')),
                  ),
                  TextField(
                    controller: name,
                    decoration: InputDecoration(
                        labelText: t.x('accounting.account_name')),
                  ),
                  if (account == null)
                    DropdownButtonFormField<String>(
                      initialValue: classType,
                      decoration: InputDecoration(
                          labelText: t.x('accounting.account_class')),
                      items: [
                        'asset',
                        'liability',
                        'equity',
                        'income',
                        'expense'
                      ]
                          .map((value) => DropdownMenuItem(
                              value: value,
                              child: Text(t.x('accounting.class_$value'))))
                          .toList(),
                      onChanged: (value) =>
                          setDialogState(() => classType = value ?? classType),
                    ),
                  TextField(
                    controller: subType,
                    decoration: InputDecoration(
                        labelText: t.x('accounting.account_subtype')),
                  ),
                  DropdownButtonFormField<String?>(
                    initialValue: parentId,
                    decoration: InputDecoration(
                        labelText: t.x('accounting.parent_account')),
                    isExpanded: true,
                    items: [
                      DropdownMenuItem<String?>(
                          value: null,
                          child: Text(t.x('accounting.no_parent'))),
                      ..._accounts
                          .where((item) => item['id'] != account?['id'])
                          .map((item) => DropdownMenuItem<String?>(
                                value: item['id'] as String,
                                child: Text('[${item['code']}] ${item['name']}',
                                    overflow: TextOverflow.ellipsis),
                              )),
                    ],
                    onChanged: (value) =>
                        setDialogState(() => parentId = value),
                  ),
                  SwitchListTile(
                    title: Text(t.x('accounting.cash_account')),
                    value: isCash,
                    onChanged: (value) => setDialogState(() => isCash = value),
                  ),
                  TextField(
                    controller: description,
                    decoration: InputDecoration(
                        labelText: t.x('accounting.description')),
                  ),
                ],
              ),
            ),
          ),
          actions: [
            TextButton(
              onPressed: saving ? null : () => Navigator.pop(dialogContext),
              child: Text(t.x('common.cancel')),
            ),
            TextButton(
              onPressed: saving
                  ? null
                  : () async {
                      if (code.text.trim().isEmpty || name.text.trim().isEmpty) {
                        return;
                      }
                      setDialogState(() => saving = true);
                      try {
                        final service = ref.read(accountingServiceProvider);
                        if (account == null) {
                          await service.createCoAAccount(
                            code: code.text.trim(),
                            name: name.text.trim(),
                            classType: classType,
                            subType: subType.text.trim(),
                            parentId: parentId,
                            isCash: isCash,
                            description: description.text.trim(),
                          );
                        } else {
                          await service.updateCoAAccount(
                            account['id'] as String,
                            name: name.text.trim(),
                            subType: subType.text.trim(),
                            parentId: parentId,
                            clearParent: parentId == null,
                            isCash: isCash,
                            description: description.text.trim(),
                          );
                        }
                        if (!dialogContext.mounted) return;
                        Navigator.pop(dialogContext);
                        await _fetchAccounts();
                      } catch (error) {
                        if (!dialogContext.mounted) return;
                        setDialogState(() => saving = false);
                        ScaffoldMessenger.of(dialogContext).showSnackBar(
                            SnackBar(
                                content:
                                    Text(customerError(context, error))));
                      }
                    },
              child: Text(t.x('common.save')),
            ),
          ],
        ),
      ),
    );
    code.dispose();
    name.dispose();
    subType.dispose();
    description.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final canEdit = switch (ref.watch(authControllerProvider).user?.role) {
      UserRole.superadmin || UserRole.developer => true,
      _ => false,
    };
    if (_loading) return const Center(child: CircularProgressIndicator());
    if (_error.isNotEmpty) return Center(child: Text('Error: $_error'));

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.all(16),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text('${_accounts.length} Accounts in Ledger',
                  style: AppTypography.caption),
              if (canEdit) ...[
                IconButton(
                  tooltip: T.of(ref).x('accounting.create_account'),
                  icon: const Icon(Icons.add),
                  onPressed: _showAccountForm,
                ),
                TextButton.icon(
                  icon: const Icon(Icons.refresh_outlined, size: 16),
                  label: const Text('Reseed CoA'),
                  onPressed: _reseedCoA,
                ),
              ],
            ],
          ),
        ),
        Expanded(
          child: ListView.builder(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            itemCount: _accounts.length,
            itemBuilder: (context, index) {
              final a = _accounts[index];
              final code = a['code'] as String;
              final name = a['name'] as String;
              final classType = a['classType'] as String? ?? 'asset';
              final isActive = a['isActive'] as bool? ?? true;
              final balance = a['balance'];
              double balAmt = 0.0;
              if (balance != null) {
                final dr = double.tryParse('${balance['closingDr']}') ?? 0.0;
                final cr = double.tryParse('${balance['closingCr']}') ?? 0.0;
                balAmt = a['normalSide'] == 'debit' ? dr - cr : cr - dr;
              }

              return Container(
                margin: const EdgeInsets.only(bottom: 8),
                padding:
                    const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                decoration: BoxDecoration(
                  color: AppColors.surface,
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: AppColors.border),
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('[$code] $name',
                              style: AppTypography.bodyLarge
                                  .copyWith(fontWeight: FontWeight.bold)),
                          Text(
                              '${classType.toUpperCase()} · Normal: ${a['normalSide']}',
                              style: AppTypography.caption),
                        ],
                      ),
                    ),
                    if (canEdit)
                      IconButton(
                        tooltip: T.of(ref).x('accounting.edit_account'),
                        icon: const Icon(Icons.edit_outlined),
                        onPressed: () => _showAccountForm(a),
                      ),
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: [
                        Text('₹${balAmt.toStringAsFixed(2)}',
                            style:
                                const TextStyle(fontWeight: FontWeight.bold)),
                        const SizedBox(height: 4),
                        if (canEdit)
                          Switch(
                            value: isActive,
                            onChanged: (v) => _toggleAccount(a['id'] as String),
                            activeThumbColor: AppColors.success,
                          ),
                      ],
                    ),
                  ],
                ),
              );
            },
          ),
        ),
      ],
    );
  }
}

// ── Manual Journals View ──────────────────────────────────────────────────────

class _JournalView extends ConsumerStatefulWidget {
  const _JournalView();

  @override
  ConsumerState<_JournalView> createState() => _JournalViewState();
}

class _JournalViewState extends ConsumerState<_JournalView> {
  bool _loading = true;
  List<dynamic> _journals = [];
  String _error = '';
  int _page = 1;
  int _pages = 1;
  // ACC-03: same filters as the web journal list (server-side).
  String? _status;
  DateTimeRange? _journalRange;
  final _searchCtrl = TextEditingController();

  @override
  void initState() {
    super.initState();
    _fetchJournals();
  }

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  Future<void> _fetchJournals() async {
    setState(() => _loading = true);
    try {
      final res =
          await ref.read(accountingServiceProvider).listJournals(
                page: _page,
                status: _status,
                from: _journalRange == null ? null : DateFormat('yyyy-MM-dd', 'en').format(_journalRange!.start),
                to: _journalRange == null ? null : DateFormat('yyyy-MM-dd', 'en').format(_journalRange!.end),
                search: _searchCtrl.text.trim().isEmpty
                    ? null
                    : _searchCtrl.text.trim(),
              );
      if (!mounted) return;
      setState(() {
        _journals = res['rows'] as List<dynamic>? ?? [];
        _pages = (res['pages'] as num?)?.toInt() ?? 1;
        _error = '';
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = customerError(context, e);
        _loading = false;
      });
    }
  }

  Future<void> _showJournalDetails(Map<String, dynamic> summary) async {
    Map<String, dynamic> je;
    try {
      je = await ref
          .read(accountingServiceProvider)
          .getJournal(summary['id'] as String);
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(customerError(context, error))));
      }
      return;
    }
    if (!mounted) return;
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (context) {
        return SingleChildScrollView(
            child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Journal Entry: ${je['entryNo'] ?? 'Draft'}',
                  style: AppTypography.sectionTitle),
              const SizedBox(height: 8),
              Text('Date: ${je['entryDate']?.split('T')[0]}',
                  style: AppTypography.caption),
              Text('Narration: ${je['narration'] ?? 'None'}',
                  style: AppTypography.body),
              Text('Status: ${je['status']?.toUpperCase()}',
                  style: AppTypography.caption.copyWith(
                      fontWeight: FontWeight.bold, color: AppColors.primary)),
              const Divider(height: 24),
              for (final dynamic item in je['lines'] as List<dynamic>? ?? [])
                Builder(builder: (context) {
                  final line = Map<String, dynamic>.from(item as Map);
                  final account =
                      Map<String, dynamic>.from(line['account'] as Map? ?? {});
                  return ListTile(
                    dense: true,
                    title: Text(
                        '[${account['code'] ?? ''}] ${account['name'] ?? ''}'),
                    subtitle: Text(
                        '${T.of(ref).x('accounting.debit')}: ${line['debit']} · ${T.of(ref).x('accounting.credit')}: ${line['credit']}'),
                  );
                }),
              const SizedBox(height: 16),
              if (je['status'] == 'draft') ...[
                Row(children: [
                  TextButton(
                    onPressed: () async {
                      Navigator.pop(context);
                      await _runJournalAction(() => ref
                          .read(accountingServiceProvider)
                          .deleteDraftJournal(je['id'] as String));
                    },
                    child: Text(T.of(ref).x('accounting.delete_draft')),
                  ),
                  const SizedBox(width: 8),
                  FilledButton(
                    onPressed: () async {
                      Navigator.pop(context);
                      await _runJournalAction(() => ref
                          .read(accountingServiceProvider)
                          .postDraftJournal(je['id'] as String));
                    },
                    child: Text(T.of(ref).x('accounting.post_draft')),
                  ),
                ]),
              ],
              if (je['status'] == 'pending_approval') ...[
                Row(
                  mainAxisAlignment: MainAxisAlignment.end,
                  children: [
                    TextButton(
                      child: const Text('Reject',
                          style: TextStyle(color: AppColors.danger)),
                      onPressed: () async {
                        Navigator.pop(context);
                        setState(() => _loading = true);
                        try {
                          await ref
                              .read(accountingServiceProvider)
                              .rejectJournal(
                                  je['id'] as String, 'Rejected from mobile');
                          await _fetchJournals();
                        } catch (e) {
                          setState(() => _loading = false);
                        }
                      },
                    ),
                    const SizedBox(width: 8),
                    AppButton(
                      size: AppButtonSize.small,
                      label: 'Approve',
                      onPressed: () async {
                        Navigator.pop(context);
                        setState(() => _loading = true);
                        try {
                          await ref
                              .read(accountingServiceProvider)
                              .approveJournal(je['id'] as String);
                          await _fetchJournals();
                        } catch (e) {
                          setState(() => _loading = false);
                        }
                      },
                    ),
                  ],
                ),
              ],
              if (je['status'] == 'posted') ...[
                AppButton(
                  label: 'Reverse Journal Entry',
                  onPressed: () async {
                    Navigator.pop(context);
                    _showReversalReasonDialog(je['id'] as String);
                  },
                ),
              ],
            ],
          ),
        ));
      },
    );
  }

  Future<void> _runJournalAction(Future<void> Function() action) async {
    setState(() => _loading = true);
    try {
      await action();
      await _fetchJournals();
    } catch (error) {
      if (!mounted) return;
      setState(() => _loading = false);
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(customerError(context, error))));
    }
  }

  void _showReversalReasonDialog(String jeId) {
    final ctrl = TextEditingController();
    showDialog<void>(
      context: context,
      builder: (context) {
        return AlertDialog(
          title: const Text('Reverse Journal Entry'),
          content: TextField(
            controller: ctrl,
            decoration: const InputDecoration(
                labelText: 'Reason for reversal *',
                border: OutlineInputBorder()),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context),
              child: const Text('Cancel'),
            ),
            TextButton(
              onPressed: () async {
                final r = ctrl.text.trim();
                if (r.isEmpty) return;
                Navigator.pop(context);
                setState(() => _loading = true);
                try {
                  await ref
                      .read(accountingServiceProvider)
                      .reverseJournal(jeId, r);
                  await _fetchJournals();
                } catch (e) {
                  setState(() => _loading = false);
                }
              },
              child: const Text('Reverse',
                  style: TextStyle(color: AppColors.danger)),
            ),
          ],
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) return const Center(child: CircularProgressIndicator());
    if (_error.isNotEmpty) return Center(child: Text('Error: $_error'));

    final t = T.of(ref);
    final filters = ref.watch(mobileParityProvider).asData?.value.contains('journals') == true;
    final range = _journalRange;
    return Column(
      children: [
        if (filters)
          Wrap(children: [
            TextButton.icon(
              icon: const Icon(Icons.date_range),
              label: Text(range == null ? t.x('accounting.entry_date') :
                '${DateFormat.yMMMd().format(range.start)} – ${DateFormat.yMMMd().format(range.end)}'),
              onPressed: () async {
                final now = DateTime.now();
                final result = await showDateRangePicker(
                  context: context,
                  firstDate: DateTime(now.year - 5),
                  lastDate: now,
                  initialDateRange: range,
                );
                if (!mounted || result == null) return;
                _journalRange = result;
                _page = 1;
                await _fetchJournals();
              },
            ),
            if (range != null)
              IconButton(icon: const Icon(Icons.clear),
                tooltip: MaterialLocalizations.of(context).deleteButtonTooltip,
                onPressed: () {
                  _journalRange = null;
                  _page = 1;
                  _fetchJournals();
                },
              ),
          ]),
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
          child: Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _searchCtrl,
                  textInputAction: TextInputAction.search,
                  decoration: InputDecoration(
                    isDense: true,
                    prefixIcon: const Icon(Icons.search),
                    hintText: t.x('common.search'),
                  ),
                  onSubmitted: (_) {
                    _page = 1;
                    _fetchJournals();
                  },
                ),
              ),
              const SizedBox(width: 8),
              DropdownButton<String?>(
                value: _status,
                items: [
                  DropdownMenuItem(value: null, child: Text(t.x('status.all'))),
                  if (filters || _status == 'rejected')
                    DropdownMenuItem(value: 'rejected', child: Text(t.x('status.rejected'))),
                  for (final s in const ['posted', 'pending_approval', 'reversed'])
                    DropdownMenuItem(value: s, child: Text(t.x('accounting.st_$s'))),
                  DropdownMenuItem(value: 'draft', child: Text(t.x('accounting.draft'))),
                ],
                onChanged: (v) {
                  setState(() => _status = v);
                  _page = 1;
                  _fetchJournals();
                },
              ),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.all(16),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text('${_journals.length} Journal Entries found',
                  style: AppTypography.caption),
              IconButton(
                  icon: const Icon(Icons.refresh), onPressed: _fetchJournals),
              IconButton(
                tooltip: T.of(ref).x('accounting.new_journal'),
                icon: const Icon(Icons.add),
                onPressed: () async {
                  final created = await Navigator.push<bool>(
                    context,
                    MaterialPageRoute(builder: (_) => const JournalEntryForm()),
                  );
                  if (created == true && mounted) await _fetchJournals();
                },
              ),
            ],
          ),
        ),
        Expanded(
          child: ListView.builder(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            itemCount: _journals.length,
            itemBuilder: (context, index) {
              final je = Map<String, dynamic>.from(_journals[index] as Map);
              final no = je['entryNo'] as String? ?? 'Draft';
              final narration = je['narration'] as String? ?? '';
              final date = (je['entryDate'] as String).split('T')[0];
              final total = _num(je['totalDebit']);
              final status = je['status'] as String? ?? 'posted';
              final isPosted = status == 'posted';

              return InkWell(
                onTap: () => _showJournalDetails(je),
                child: Container(
                  margin: const EdgeInsets.only(bottom: 10),
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: AppColors.surface,
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: AppColors.border),
                  ),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('$no ($date)',
                                style: AppTypography.bodyLarge
                                    .copyWith(fontWeight: FontWeight.bold)),
                            Text(narration,
                                style: AppTypography.caption,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis),
                          ],
                        ),
                      ),
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.end,
                        children: [
                          Text('₹${total.toStringAsFixed(2)}',
                              style:
                                  const TextStyle(fontWeight: FontWeight.bold)),
                          const SizedBox(height: 4),
                          Container(
                            padding: const EdgeInsets.symmetric(
                                horizontal: 6, vertical: 2),
                            decoration: BoxDecoration(
                              color: isPosted
                                  ? AppColors.successBg
                                  : AppColors.warningBg,
                              borderRadius: BorderRadius.circular(8),
                            ),
                            child: Text(
                              status.toUpperCase(),
                              style: TextStyle(
                                fontSize: 8,
                                color: isPosted
                                    ? AppColors.success
                                    : AppColors.warning,
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              );
            },
          ),
        ),
        if (_pages > 1)
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              IconButton(
                tooltip: T.of(ref).x('pen.previous_page'),
                onPressed: _page > 1
                    ? () {
                        _page--;
                        _fetchJournals();
                      }
                    : null,
                icon: const Icon(Icons.chevron_left),
              ),
              Text('$_page / $_pages'),
              IconButton(
                tooltip: T.of(ref).x('pen.next_page'),
                onPressed: _page < _pages
                    ? () {
                        _page++;
                        _fetchJournals();
                      }
                    : null,
                icon: const Icon(Icons.chevron_right),
              ),
            ],
          ),
      ],
    );
  }
}

// ── Periods & Locks View ──────────────────────────────────────────────────────

class _PeriodsView extends ConsumerStatefulWidget {
  const _PeriodsView();

  @override
  ConsumerState<_PeriodsView> createState() => _PeriodsViewState();
}

class _PeriodsViewState extends ConsumerState<_PeriodsView> {
  bool _loading = true;
  List<Map<String, dynamic>> _periods = [];
  String _error = '';

  @override
  void initState() {
    super.initState();
    _fetchPeriods();
  }

  Future<void> _fetchPeriods() async {
    setState(() => _loading = true);
    try {
      final list = await ref.read(accountingServiceProvider).listPeriods();
      setState(() {
        _periods = list;
        _loading = false;
      });
    } catch (e) {
      setState(() {
        _error = customerError(context, e);
        _loading = false;
      });
    }
  }

  Future<void> _updatePeriod(String action, String periodId,
      [String? reason]) async {
    setState(() => _loading = true);
    try {
      final service = ref.read(accountingServiceProvider);
      if (action == 'soft_lock') {
        await service.softLockPeriod(periodId, reason);
      } else if (action == 'lock') {
        await service.lockPeriod(periodId, reason);
      } else if (action == 'close') {
        await service.closePeriod(periodId);
      } else if (action == 'unlock') {
        await service.unlockPeriod(periodId, reason!);
      } else if (action == 'reopen') {
        await service.reopenPeriod(periodId, reason!);
      }
      await _fetchPeriods();
    } catch (e) {
      setState(() => _loading = false);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(customerError(context, e))),
      );
    }
  }

  void _showPeriodActions(Map<String, dynamic> period) {
    showModalBottomSheet<void>(
      context: context,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (context) {
        final status = period['status'] as String? ?? 'open';
        final periodId = period['id'] as String;
        return Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text('Manage Period: ${period['periodKey']}',
                  style: AppTypography.sectionTitle),
              const SizedBox(height: 16),
              if (status == 'open') ...[
                ListTile(
                  leading:
                      const Icon(Icons.lock_open, color: AppColors.warning),
                  title: const Text('Soft Lock Period (Admins Blocked)'),
                  onTap: () {
                    Navigator.pop(context);
                    _promptReason('soft_lock', periodId);
                  },
                ),
                ListTile(
                  leading: const Icon(Icons.lock, color: AppColors.danger),
                  title: const Text('Hard Lock Period (Everyone Blocked)'),
                  onTap: () {
                    Navigator.pop(context);
                    _promptReason('lock', periodId);
                  },
                ),
                ListTile(
                  leading: const Icon(Icons.check_circle_outline,
                      color: AppColors.success),
                  title: const Text('Close Period & Transfer Profit'),
                  onTap: () {
                    Navigator.pop(context);
                    _updatePeriod('close', periodId);
                  },
                ),
              ],
              if (status == 'locked' || status == 'soft_locked') ...[
                ListTile(
                  leading: Icon(Icons.lock_open, color: AppColors.primary),
                  title: const Text('Unlock Period'),
                  onTap: () {
                    Navigator.pop(context);
                    _promptReason('unlock', periodId);
                  },
                ),
              ],
              if (status == 'closed') ...[
                ListTile(
                  leading: const Icon(Icons.replay_outlined,
                      color: AppColors.danger),
                  title: const Text('Reopen & Reverse Closing JE'),
                  onTap: () {
                    Navigator.pop(context);
                    _promptReason('reopen', periodId);
                  },
                ),
              ],
            ],
          ),
        );
      },
    );
  }

  void _promptReason(String action, String periodId) {
    final ctrl = TextEditingController();
    showDialog<void>(
      context: context,
      builder: (context) {
        return AlertDialog(
          title: Text('${action.replaceAll('_', ' ').toUpperCase()} Reason'),
          content: TextField(
            controller: ctrl,
            decoration: const InputDecoration(
              labelText: 'Enter justification (min 10 chars) *',
              border: OutlineInputBorder(),
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context),
              child: const Text('Cancel'),
            ),
            TextButton(
              onPressed: () {
                final r = ctrl.text.trim();
                if (r.length < 10) {
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(
                        content: Text(
                            'Justification must be at least 10 characters long')),
                  );
                  return;
                }
                Navigator.pop(context);
                _updatePeriod(action, periodId, r);
              },
              child: const Text('Submit'),
            ),
          ],
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) return const Center(child: CircularProgressIndicator());
    if (_error.isNotEmpty) return Center(child: Text('Error: $_error'));

    return ListView.builder(
      padding: const EdgeInsets.all(16),
      itemCount: _periods.length,
      itemBuilder: (context, index) {
        final p = _periods[index];
        final status = p['status'] as String? ?? 'open';
        final isClosed = status == 'closed';
        final profit = _num(p['netProfit']);

        return InkWell(
          onTap: () => _showPeriodActions(p),
          child: Container(
            margin: const EdgeInsets.only(bottom: 12),
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(AppTokens.radius),
              border: Border.all(color: AppColors.border),
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('Key: ${p['periodKey']} (${p['fiscalYear']})',
                        style: AppTypography.nameLg.copyWith(fontSize: 14)),
                    Text('Net P&L: ₹${profit.toStringAsFixed(2)}',
                        style: AppTypography.caption),
                  ],
                ),
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                  decoration: BoxDecoration(
                    color: isClosed
                        ? AppColors.successBg
                        : status.contains('lock')
                            ? AppColors.dangerBg
                            : AppColors.primaryLight,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Text(
                    status.toUpperCase(),
                    style: AppTypography.tiny.copyWith(
                      color: isClosed
                          ? AppColors.success
                          : status.contains('lock')
                              ? AppColors.danger
                              : AppColors.primaryDark,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }
}

// ── Financial Statements View ─────────────────────────────────────────────────

class _StatementsView extends ConsumerStatefulWidget {
  const _StatementsView();

  @override
  ConsumerState<_StatementsView> createState() => _StatementsViewState();
}

class _StatementsViewState extends ConsumerState<_StatementsView> {
  String _statementType = 'pnl'; // 'pnl', 'balance', 'trial'
  bool _loading = false;
  Map<String, dynamic>? _pnlData;
  Map<String, dynamic>? _balanceData;
  Map<String, dynamic>? _trialData;
  // ACC-03: P&L range and Balance Sheet / Trial Balance as-of date (null = server default).
  DateTimeRange? _pnlRange;
  DateTime? _asOf;

  @override
  void initState() {
    super.initState();
    _loadReport();
  }

  Future<void> _loadReport() async {
    setState(() => _loading = true);
    try {
      final service = ref.read(accountingServiceProvider);
      final f = DateFormat('yyyy-MM-dd');
      final asOf = _asOf == null ? null : f.format(_asOf!);
      if (_statementType == 'pnl') {
        final data = await service.getPnL(
          from: _pnlRange == null ? null : f.format(_pnlRange!.start),
          to: _pnlRange == null ? null : f.format(_pnlRange!.end),
        );
        setState(() => _pnlData = data);
      } else if (_statementType == 'balance') {
        final data = await service.getBalanceSheet(asOf: asOf);
        setState(() => _balanceData = data);
      } else {
        final data = await service.getTrialBalance(asOf: asOf);
        setState(() => _trialData = data);
      }
      setState(() => _loading = false);
    } catch (e) {
      setState(() => _loading = false);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(customerError(context, e))),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        // Dropdown Selector
        Padding(
          padding: const EdgeInsets.all(16),
          child: DropdownButtonFormField<String>(
            initialValue: _statementType,
            decoration: const InputDecoration(
                labelText: 'Statement Type', border: OutlineInputBorder()),
            items: const [
              DropdownMenuItem(
                  value: 'pnl', child: Text('Profit & Loss (P&L)')),
              DropdownMenuItem(value: 'balance', child: Text('Balance Sheet')),
              DropdownMenuItem(value: 'trial', child: Text('Trial Balance')),
            ],
            onChanged: (val) {
              if (val != null) {
                setState(() => _statementType = val);
                _loadReport();
              }
            },
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
          child: OutlinedButton.icon(
            icon: const Icon(Icons.date_range, size: 18),
            label: Text(() {
              final f = DateFormat('dd MMM yyyy');
              if (_statementType == 'pnl') {
                return _pnlRange == null
                    ? T.of(ref).x('acc.all_time')
                    : '${f.format(_pnlRange!.start)} – ${f.format(_pnlRange!.end)}';
              }
              return '${T.of(ref).x('accounting.as_of')} ${f.format(_asOf ?? DateTime.now())}';
            }()),
            onPressed: () async {
              final now = DateTime.now();
              if (_statementType == 'pnl') {
                final r = await showDateRangePicker(
                  context: context,
                  firstDate: DateTime(now.year - 5),
                  lastDate: now,
                  initialDateRange: _pnlRange,
                );
                if (r == null) return;
                setState(() => _pnlRange = r);
              } else {
                final d = await showDatePicker(
                  context: context,
                  initialDate: _asOf ?? now,
                  firstDate: DateTime(now.year - 5),
                  lastDate: now,
                );
                if (d == null) return;
                setState(() => _asOf = d);
              }
              _loadReport();
            },
          ),
        ),

        // Display report content
        Expanded(
          child: _loading
              ? const Center(child: CircularProgressIndicator())
              : _statementType == 'pnl'
                  ? _buildPnLReport()
                  : _statementType == 'balance'
                      ? _buildBalanceReport()
                      : _buildTrialReport(),
        ),
      ],
    );
  }

  Widget _buildPnLReport() {
    if (_pnlData == null) return const SizedBox();
    final income = _pnlData!['incomeAccounts'] as List<dynamic>? ?? [];
    final expenses = _pnlData!['expenseAccounts'] as List<dynamic>? ?? [];
    final totalIn = _num(_pnlData!['totalIncome']);
    final totalEx = _num(_pnlData!['totalExpense']);
    final net = _num(_pnlData!['netProfit']);

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        const Text('Revenue (Credit Accounts)',
            style: TextStyle(
                fontWeight: FontWeight.bold,
                color: AppColors.success,
                fontSize: 15)),
        const Divider(),
        ...income.map((i) => _ReportRow(
            name: i['name'] as String,
            code: i['code'] as String,
            amount: _num(i['amount']))),
        _ReportRow(
            name: 'TOTAL REVENUE', code: '', amount: totalIn, isBold: true),
        const SizedBox(height: 20),
        const Text('Expenses (Debit Accounts)',
            style: TextStyle(
                fontWeight: FontWeight.bold,
                color: AppColors.danger,
                fontSize: 15)),
        const Divider(),
        ...expenses.map((e) => _ReportRow(
            name: e['name'] as String,
            code: e['code'] as String,
            amount: _num(e['amount']))),
        _ReportRow(
            name: 'TOTAL EXPENSES', code: '', amount: totalEx, isBold: true),
        const Divider(height: 32, thickness: 2),
        _ReportRow(
            name: 'NET PROFIT / LOSS',
            code: '',
            amount: net,
            isBold: true,
            color: net >= 0 ? AppColors.success : AppColors.danger),
      ],
    );
  }

  Widget _buildBalanceReport() {
    if (_balanceData == null) return const SizedBox();
    final groups = _balanceData!['groups'] as Map<String, dynamic>? ?? {};
    final assets = groups['asset'] as List<dynamic>? ?? [];
    final liabilities = groups['liability'] as List<dynamic>? ?? [];
    final equity = groups['equity'] as List<dynamic>? ?? [];

    final totA = _num(_balanceData!['totalAssets']);
    final totL = _num(_balanceData!['totalLiabilities']);
    final totE = _num(_balanceData!['totalEquity']);

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        const Text('Assets',
            style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15)),
        const Divider(),
        ...assets.map((a) => _ReportRow(
            name: a['name'] as String,
            code: a['code'] as String,
            amount: _num(a['amount']))),
        _ReportRow(name: 'TOTAL ASSETS', code: '', amount: totA, isBold: true),
        const SizedBox(height: 20),
        const Text('Liabilities',
            style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15)),
        const Divider(),
        ...liabilities.map((l) => _ReportRow(
            name: l['name'] as String,
            code: l['code'] as String,
            amount: _num(l['amount']))),
        _ReportRow(
            name: 'TOTAL LIABILITIES', code: '', amount: totL, isBold: true),
        const SizedBox(height: 20),
        const Text('Equity',
            style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15)),
        const Divider(),
        ...equity.map((eq) => _ReportRow(
            name: eq['name'] as String,
            code: eq['code'] as String,
            amount: _num(eq['amount']))),
        _ReportRow(name: 'TOTAL EQUITY', code: '', amount: totE, isBold: true),
        const SizedBox(height: 16),
        _BalanceBanner(
            okLabel: T.of(ref).x('accounting.bs_balanced'),
            difference: totA - (totL + totE)),
      ],
    );
  }

  Widget _buildTrialReport() {
    if (_trialData == null) return const SizedBox();
    final rows = _trialData!['rows'] as List<dynamic>? ?? [];
    final totDr = _num(_trialData!['totalDebit']);
    final totCr = _num(_trialData!['totalCredit']);
    final fmt = ref.watch(currencyFmtProvider);

    return Column(
      children: [
        // Table Header
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
          color: AppColors.border,
          child: const Row(
            children: [
              Expanded(
                  child: Text('Account',
                      style: TextStyle(fontWeight: FontWeight.bold))),
              SizedBox(
                  width: 80,
                  child: Text('Debit',
                      textAlign: TextAlign.right,
                      style: TextStyle(fontWeight: FontWeight.bold))),
              SizedBox(
                  width: 80,
                  child: Text('Credit',
                      textAlign: TextAlign.right,
                      style: TextStyle(fontWeight: FontWeight.bold))),
            ],
          ),
        ),
        Expanded(
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              ...rows.map(
                (r) => Padding(
                  padding: const EdgeInsets.symmetric(vertical: 4),
                  child: Row(
                    children: [
                      Expanded(child: Text('[${r['code']}] ${r['name']}')),
                      SizedBox(
                          width: 80,
                          child: Text(fmt.format(_num(r['debit'])),
                              textAlign: TextAlign.right)),
                      SizedBox(
                          width: 80,
                          child: Text(fmt.format(_num(r['credit'])),
                              textAlign: TextAlign.right)),
                    ],
                  ),
                ),
              ),
              const Divider(height: 24, thickness: 2),
              Row(
                children: [
                  const Expanded(
                      child: Text('TOTALS',
                          style: TextStyle(fontWeight: FontWeight.bold))),
                  SizedBox(
                      width: 80,
                      child: Text(fmt.format(totDr),
                          textAlign: TextAlign.right,
                          style: const TextStyle(fontWeight: FontWeight.bold))),
                  SizedBox(
                      width: 80,
                      child: Text(fmt.format(totCr),
                          textAlign: TextAlign.right,
                          style: const TextStyle(fontWeight: FontWeight.bold))),
                ],
              ),
              const SizedBox(height: 16),
              _BalanceBanner(
                  okLabel: T.of(ref).x('accounting.tb_balanced'),
                  difference: totDr - totCr),
            ],
          ),
        ),
      ],
    );
  }
}

/// ACC-03: Dr = Cr / A = L + E check, as on the web statements.
class _BalanceBanner extends ConsumerWidget {
  const _BalanceBanner({required this.okLabel, required this.difference});
  final String okLabel;
  final double difference;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ok = difference.abs() < 0.01;
    final text = ok
        ? okLabel
        : '${T.of(ref).x('accounting.out_of_balance')} ${ref.watch(currencyFmtProvider).format(difference.abs())}';
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: ok ? AppColors.successBg : AppColors.dangerBg,
        borderRadius: BorderRadius.circular(8),
      ),
      child: Text(text,
          style: TextStyle(
              fontWeight: FontWeight.w600,
              color: ok ? AppColors.successText : AppColors.dangerText)),
    );
  }
}

class _ReportRow extends ConsumerWidget {
  const _ReportRow(
      {required this.name,
      required this.code,
      required this.amount,
      this.isBold = false,
      this.color});
  final String name;
  final String code;
  final num amount;
  final bool isBold;
  final Color? color;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Expanded(
            child: Text(
              code.isNotEmpty ? '[$code] $name' : name,
              style: TextStyle(
                fontWeight: isBold ? FontWeight.bold : FontWeight.normal,
                color: color ?? AppColors.textPrimary,
              ),
            ),
          ),
          Text(
            ref.watch(currencyFmtProvider).format(amount),
            style: TextStyle(
              fontWeight: isBold ? FontWeight.bold : FontWeight.normal,
              color: color ?? AppColors.textPrimary,
            ),
          ),
        ],
      ),
    );
  }
}
