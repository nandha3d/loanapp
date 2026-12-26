import 'package:zolofund/features/billing/widgets/plan_upgrade_sheet.dart';
import 'package:zolofund/core/l10n/customer_error.dart';
import 'package:zolofund/features/admin/workspace_identity.dart';
import 'package:zolofund/features/admin/module_keys.dart';
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:url_launcher/url_launcher.dart';

import 'package:zolofund/core/auth/auth_controller.dart';
import 'package:zolofund/core/l10n/language_controller.dart';
import 'package:zolofund/core/network/api_exception.dart';
import 'package:zolofund/core/config/release_flags.dart';
import 'package:zolofund/core/theme/app_colors.dart';
import 'package:zolofund/core/theme/app_tokens.dart';
import 'package:zolofund/core/theme/app_typography.dart';
import 'package:zolofund/data/models/user.dart';
import 'package:zolofund/data/services/admin_service.dart';
import 'package:zolofund/shared/widgets/app_button.dart';

class TenantBillingScreen extends ConsumerStatefulWidget {
  const TenantBillingScreen({
    super.key,
    this.isSubscriptionOnly = false,
    this.highlightFeature,
  });
  final bool isSubscriptionOnly;

  /// Plan-feature key (e.g. `gps_tracking`) to scroll to and highlight, set
  /// when the user arrives from a locked-feature sheet.
  final String? highlightFeature;

  @override
  ConsumerState<TenantBillingScreen> createState() =>
      _TenantBillingScreenState();
}

class _TenantBillingScreenState extends ConsumerState<TenantBillingScreen>
    with WidgetsBindingObserver {
  bool _isLoading = true;
  String _error = '';
  Map<String, dynamic> _billingData = {};
  bool _yearlyView = false;
  final GlobalKey _highlightKey = GlobalKey();

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _fetchBilling();
  }

  void _scrollToHighlight() {
    if (widget.highlightFeature == null) return;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final ctx = _highlightKey.currentContext;
      if (ctx == null) return;
      Scrollable.ensureVisible(
        ctx,
        duration: const Duration(milliseconds: 350),
        alignment: 0.15,
      );
    });
  }

  String _readableBillingError(Object e) => customerError(context, e);

  String? _openingPlan;
  String? _waitingPlan;
  Timer? _retry;

  @override
  void dispose() {
    _retry?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed &&
        _waitingPlan != null &&
        !kPlayRelease) {
      _retry?.cancel();
      unawaited(_refreshAfterCheckout(_waitingPlan!, 0));
    }
  }

  // Returning from Razorpay is not proof of payment. Wait for the webhook.
  Future<void> _refreshAfterCheckout(String plan, int attempt) async {
    if (!mounted || plan != _waitingPlan) return;
    try {
      final data = await ref.read(adminServiceProvider).getBilling();
      if (!mounted || plan != _waitingPlan) return;
      final sub = data['subscription'] as Map<String, dynamic>?;
      if (sub?['plan'] == plan && sub?['status'] == 'active') {
        _waitingPlan = null;
        ref.invalidate(menuBillingProvider);
        setState(() => _billingData = data);
        await ref.read(authControllerProvider.notifier).refreshProfile();
        return;
      }
    } on Object {
      // A later refresh can recover from a short network interruption.
    }
    if (mounted && plan == _waitingPlan && attempt < 4) {
      _retry = Timer(const Duration(seconds: 3),
          () => _refreshAfterCheckout(plan, attempt + 1));
    }
  }

  Future<void> _checkout(String plan, String cycle) async {
    if (kPlayRelease ||
        _openingPlan != null ||
        ref.read(authControllerProvider).user?.role != UserRole.superadmin)
      return;
    setState(() => _openingPlan = plan);
    _retry?.cancel();
    try {
      final url = await ref
          .read(adminServiceProvider)
          .startCheckout(plan: plan, cycle: cycle);
      if (!mounted) return;
      _waitingPlan = plan;
      if (!await launchUrl(url, mode: LaunchMode.externalApplication)) {
        throw StateError('checkout');
      }
    } catch (error) {
      _waitingPlan = null;
      if (!mounted) return;
      final key = error is ApiException && error.statusCode == 409
          ? 'sub.checkout_existing'
          : 'sub.checkout_failed';
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(T.of(ref).x(key))));
    } finally {
      if (mounted) setState(() => _openingPlan = null);
    }
  }

  Future<void> _fetchBilling() async {
    setState(() {
      _isLoading = true;
      _error = '';
    });
    try {
      final data = await ref.read(adminServiceProvider).getBilling();
      if (!mounted) return;
      setState(() {
        _billingData = data;
        _isLoading = false;
      });
      unawaited(ref.read(authControllerProvider.notifier).refreshProfile());
      _scrollToHighlight();
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = _readableBillingError(e);
        _isLoading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    if (kPlayRelease &&
        ref.watch(authControllerProvider).user?.role != UserRole.developer) {
      return Scaffold(
          appBar: AppBar(),
          body: Center(child: Text(T.of(ref).x('play.plan_feature_locked'))));
    }
    final role = _billingData['role'] as String? ?? 'admin';
    final isDev = role == 'developer';

    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        title: Text(T.of(ref).x('sub.billing')),
        centerTitle: true,
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh),
            onPressed: _fetchBilling,
          ),
        ],
      ),
      body: SafeArea(
        child: _isLoading
            ? const Center(child: CircularProgressIndicator())
            : _error.isNotEmpty
                ? Center(
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Text(_error,
                              style: const TextStyle(color: AppColors.danger)),
                          const SizedBox(height: 16),
                          AppButton(
                              label: T.of(ref).x('common.retry'),
                              onPressed: _fetchBilling),
                        ],
                      ),
                    ),
                  )
                : isDev
                    ? _buildDeveloperBillingView()
                    : _buildStandardBillingView(),
      ),
    );
  }

  Widget _buildDeveloperBillingView() {
    final tenants = _billingData['tenants'] as List<dynamic>? ?? [];
    return ListView.builder(
      padding: const EdgeInsets.all(16),
      itemCount: tenants.length,
      itemBuilder: (context, index) {
        final t = Map<String, dynamic>.from(tenants[index] as Map);
        final sub = t['subscription'] as Map<String, dynamic>?;
        final name = t['name'] as String? ?? 'Tenant';
        final slug = t['slug'] as String? ?? '';
        final plan = (sub?['plan'] as String? ?? 'trial').toUpperCase();
        final status = (sub?['status'] as String? ?? 'active').toUpperCase();

        return Container(
          margin: const EdgeInsets.only(bottom: 12),
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: AppColors.surface,
            borderRadius: BorderRadius.circular(AppTokens.radius),
            boxShadow: AppTokens.shadow,
            border: Border.all(color: AppColors.border, width: 1),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Expanded(
                    child: Text(name,
                        style: AppTypography.nameLg.copyWith(fontSize: 16)),
                  ),
                  Container(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                    decoration: BoxDecoration(
                      color: AppColors.primaryLight,
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: Text(plan,
                        style: AppTypography.tiny.copyWith(
                            color: AppColors.primaryDark,
                            fontWeight: FontWeight.bold)),
                  ),
                ],
              ),
              const SizedBox(height: 4),
              Text('Slug: $slug · Status: $status',
                  style: AppTypography.caption),
              if (sub != null) ...[
                const SizedBox(height: 8),
                Text(
                  'Limits: maxBranches: ${sub['maxBranches']} · maxAgents: ${sub['maxAgents']} · maxActiveLoans: ${sub['maxActiveLoans']}',
                  style: AppTypography.caption,
                ),
              ],
              const SizedBox(height: 4),
              Row(
                mainAxisAlignment: MainAxisAlignment.end,
                children: [
                  AppButton(
                    size: AppButtonSize.small,
                    label: 'Edit Limits / Sub',
                    onPressed: () => _showEditLimitsSheet(context, t),
                  ),
                ],
              ),
            ],
          ),
        );
      },
    );
  }

  Widget _buildStandardBillingView() {
    final sub = _billingData['subscription'] as Map<String, dynamic>?;
    final invoices = _billingData['invoices'] as List<dynamic>? ?? [];

    final plan = sub?['plan'] as String? ?? 'trial';
    final t = T.of(ref);

    final current = (_billingData['plans'] as List? ?? const [])
        .whereType<Map<String, dynamic>>()
        .where((p) => p['isCurrent'] == true)
        .firstOrNull;
    final modules =
        moduleKeys(sub?['enabledModules']).where(AppType.isSupported).toList();
    final trial = _billingData['inTrial'] as bool? ??
        (sub?['status'] == 'trial' || plan == 'trial');
    final end = DateTime.tryParse((trial
                ? (_billingData['trialEndsAt'] ?? sub?['trialEndsAt'])
                : sub?['currentPeriodEnd'])
            ?.toString() ??
        '');
    final user = ref.watch(authControllerProvider).user;
    final role = _billingData['role'] as String? ?? 'admin';
    final isDev = role == 'developer' || user?.role == UserRole.developer;

    return Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 1160),
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 14, 16, 32),
          // Keep the feature cards built so a highlighted one can be scrolled to.
          cacheExtent: 4000,
          children: [
            Container(
              padding: const EdgeInsets.all(20),
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  colors: [AppColors.primary, AppColors.primaryDark],
                ),
                borderRadius: BorderRadius.circular(22),
                boxShadow: [
                  BoxShadow(
                      color: AppColors.primary.withAlpha(42),
                      offset: const Offset(0, 7),
                      blurRadius: 18),
                ],
              ),
              child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(children: [
                      Container(
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: AppColors.onPrimary.withAlpha(35),
                          borderRadius: BorderRadius.circular(16),
                        ),
                        child: const Icon(Icons.workspace_premium_outlined,
                            color: AppColors.onPrimary, size: 28),
                      ),
                      const SizedBox(width: 14),
                      Expanded(
                          child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                            Text(t.x('sub.current_plan_badge'),
                                style: AppTypography.bodySmall.copyWith(
                                    color: AppColors.onPrimary.withAlpha(225))),
                            Text(
                                trial
                                    ? t.x('portal.trial')
                                    : current?['displayName']?.toString() ??
                                        plan.toUpperCase(),
                                style: Theme.of(context)
                                    .textTheme
                                    .headlineMedium
                                    ?.copyWith(
                                        color: AppColors.onPrimary,
                                        fontWeight: FontWeight.w800)),
                          ])),
                    ]),
                    if (end != null &&
                        (trial || sub?['status'] == 'active')) ...[
                      const SizedBox(height: 14),
                      Row(children: [
                        const Icon(Icons.event_repeat_rounded,
                            size: 18, color: AppColors.onPrimary),
                        const SizedBox(width: 8),
                        Expanded(
                            child: Text(
                                [
                                  t.x(trial
                                      ? 'sub.trial_ends'
                                      : 'sub.renews_on'),
                                  MaterialLocalizations.of(context)
                                      .formatMediumDate(end.toLocal())
                                ].join('  '),
                                style: AppTypography.bodySmall
                                    .copyWith(color: AppColors.onPrimary))),
                      ]),
                    ],
                    if (modules.isNotEmpty) ...[
                      Divider(
                          height: 28, color: AppColors.onPrimary.withAlpha(56)),
                      LayoutBuilder(builder: (context, box) {
                        final textSize =
                            MediaQuery.textScalerOf(context).scale(12);
                        final cols = (box.maxWidth / (textSize * 10))
                            .floor()
                            .clamp(1, modules.length);
                        return Wrap(spacing: 8, runSpacing: 8, children: [
                          for (final key in modules)
                            SizedBox(
                              width: (box.maxWidth - (cols - 1) * 8) / cols,
                              child: DecoratedBox(
                                decoration: BoxDecoration(
                                  color: AppColors.onPrimary.withAlpha(32),
                                  borderRadius: BorderRadius.circular(10),
                                ),
                                child: Padding(
                                    padding: const EdgeInsets.symmetric(
                                        horizontal: 11, vertical: 7),
                                    child: Text(t.x('staff.module.$key'),
                                        textAlign: TextAlign.center,
                                        style: AppTypography.bodySmall.copyWith(
                                            fontWeight: FontWeight.w600,
                                            color: AppColors.onPrimary))),
                              ),
                            ),
                        ]);
                      }),
                    ],
                  ]),
            ),
            const SizedBox(height: 26),
            // Every plan the developer offers (prices/limits/features from the catalog).
            ..._buildPlansSection(user),

            // Plan features (bundled into plans; no separate purchase)
            if (!AppType.userIsChit(user)) ...[
              Text(t.x('sub.plan_features'), style: AppTypography.sectionTitle),
              const SizedBox(height: 12),
              ..._buildAddonList(user, isDev),
            ],
            const SizedBox(height: 16),

            if (!widget.isSubscriptionOnly) ...[
              Text('Billing Statements', style: AppTypography.sectionTitle),
              const SizedBox(height: 12),
              if (invoices.isEmpty)
                const Center(child: Text('No billing invoices found.'))
              else
                ...invoices.map((inv) {
                  final id = inv['id'] as String? ?? '';
                  final amt = num.tryParse('${inv['amount']}') ?? 0;
                  final invStatus = inv['status'] as String? ?? 'paid';
                  final createdAtStr = inv['createdAt'] as String?;
                  final invDate = createdAtStr != null
                      ? DateTime.parse(createdAtStr)
                          .toLocal()
                          .toString()
                          .split(' ')[0]
                      : 'N/A';
                  return _InvoiceRow(
                    invoiceId: id.substring(0, Math.min(id.length, 12)),
                    date: invDate,
                    amount: '₹$amt',
                    status: invStatus,
                  );
                }),
            ],
          ],
        ),
      ),
    );
  }

  void _showEditLimitsSheet(BuildContext context, Map<String, dynamic> tenant) {
    final sub = tenant['subscription'] as Map<String, dynamic>?;

    final planController =
        TextEditingController(text: sub?['plan'] as String? ?? 'trial');
    final statusController =
        TextEditingController(text: sub?['status'] as String? ?? 'active');
    final maxLoansController =
        TextEditingController(text: (sub?['maxActiveLoans'] ?? 100).toString());
    final maxAgentsController =
        TextEditingController(text: (sub?['maxAgents'] ?? 5).toString());
    final maxBranchesController =
        TextEditingController(text: (sub?['maxBranches'] ?? 3).toString());

    bool whatsapp = sub?['whatsappSmsEnabled'] == true;
    bool pdf = sub?['receiptPdfAllowed'] == true;
    bool kyc = sub?['kycEnabled'] == true;
    bool gps = sub?['gpsTrackingEnabled'] == true;
    bool acct = sub?['premiumAccountingEnabled'] == true;
    bool npa = sub?['npaEnabled'] == true;
    bool bureau = sub?['bureauEnabled'] == true;

    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (context) {
        return StatefulBuilder(
          builder: (context, setModalState) {
            return Padding(
              padding: EdgeInsets.fromLTRB(
                  20, 20, 20, MediaQuery.of(context).viewInsets.bottom + 20),
              child: ListView(
                shrinkWrap: true,
                children: [
                  Text('Update Subscription Limits',
                      style: AppTypography.sectionTitle),
                  const SizedBox(height: 16),
                  TextField(
                    controller: planController,
                    decoration: const InputDecoration(
                        labelText: 'Plan (trial, monthly, yearly)',
                        border: OutlineInputBorder()),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: statusController,
                    decoration: const InputDecoration(
                        labelText: 'Status (active, suspended)',
                        border: OutlineInputBorder()),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: maxLoansController,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(
                        labelText: 'Max Active Loans',
                        border: OutlineInputBorder()),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: maxAgentsController,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(
                        labelText: 'Max Agents', border: OutlineInputBorder()),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: maxBranchesController,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(
                        labelText: 'Max Branches',
                        border: OutlineInputBorder()),
                  ),
                  const SizedBox(height: 12),
                  CheckboxListTile(
                    title: const Text('NPA Monitoring & Provisioning Engine'),
                    value: npa,
                    onChanged: (v) => setModalState(() => npa = v ?? false),
                  ),
                  CheckboxListTile(
                    title: const Text('Credit Bureau Integration (CRIF)'),
                    value: bureau,
                    onChanged: (v) => setModalState(() => bureau = v ?? false),
                  ),
                  CheckboxListTile(
                    title: const Text('WhatsApp/SMS Enabled'),
                    value: whatsapp,
                    onChanged: (v) =>
                        setModalState(() => whatsapp = v ?? false),
                  ),
                  CheckboxListTile(
                    title: const Text('Receipt PDF Allowed'),
                    value: pdf,
                    onChanged: (v) => setModalState(() => pdf = v ?? false),
                  ),
                  CheckboxListTile(
                    title: const Text('KYC Verification Suite'),
                    value: kyc,
                    onChanged: (v) => setModalState(() => kyc = v ?? false),
                  ),
                  CheckboxListTile(
                    title: const Text('GPS Live Tracking'),
                    value: gps,
                    onChanged: (v) => setModalState(() => gps = v ?? false),
                  ),
                  CheckboxListTile(
                    title: const Text('Premium Ledger Accounting'),
                    value: acct,
                    onChanged: (v) => setModalState(() => acct = v ?? false),
                  ),
                  const SizedBox(height: 16),
                  AppButton(
                    label: 'Save Subscription Configuration',
                    onPressed: () async {
                      Navigator.pop(context);
                      setState(() => _isLoading = true);
                      final messenger = ScaffoldMessenger.of(this.context);
                      try {
                        await ref.read(adminServiceProvider).updateBilling({
                          'tenantId': tenant['id'] as String,
                          'plan': planController.text.trim(),
                          'status': statusController.text.trim(),
                          'maxActiveLoans':
                              int.tryParse(maxLoansController.text.trim()) ??
                                  100,
                          'maxAgents':
                              int.tryParse(maxAgentsController.text.trim()) ??
                                  5,
                          'maxBranches':
                              int.tryParse(maxBranchesController.text.trim()) ??
                                  3,
                          'npaEnabled': npa,
                          'bureauEnabled': bureau,
                          'whatsappSmsEnabled': whatsapp,
                          'receiptPdfAllowed': pdf,
                          'kycEnabled': kyc,
                          'gpsTrackingEnabled': gps,
                          'premiumAccountingEnabled': acct,
                        });
                        await _fetchBilling();
                      } catch (e) {
                        setState(() => _isLoading = false);
                        if (!mounted) return;
                        messenger.showSnackBar(
                          SnackBar(content: Text(customerError(context, e))),
                        );
                      }
                    },
                  ),
                ],
              ),
            );
          },
        );
      },
    );
  }

  /// "Available plans": one card per catalog plan. Prices, limits, savings and
  /// the unlimited flags are all server values (STABLE-8); the only local choice
  /// is which billing cycle the viewer is looking at.
  List<Widget> _buildPlansSection(User? user) {
    final raw = _billingData['plans'];
    // Older servers do not send the list: show nothing rather than an empty state.
    if (raw is! List) return const [];
    final t = T.of(ref);
    final plans = [
      for (final e in raw) Map<String, dynamic>.from(e as Map),
    ];
    final upgrades = _billingData['upgradeOptions'] as List<dynamic>?;
    final next = plans
        .where((p) =>
            p['plan'] == _billingData['nextPlan'] && p['isCurrent'] != true)
        .firstOrNull;
    if (next != null) {
      plans.remove(next);
      plans.insert(0, next);
    }
    final yearlyOffered = plans.any((p) => p['yearlyPrice'] != null);
    final isOwner = user?.role == UserRole.superadmin;
    if (kPlayRelease) return const [];

    return [
      Text(t.x('sub.available_plans'), style: AppTypography.sectionTitle),
      const SizedBox(height: 4),
      Text(t.x('sub.available_plans_desc'), style: AppTypography.caption),
      const SizedBox(height: 12),
      if (yearlyOffered) ...[
        SegmentedButton<bool>(
          style: SegmentedButton.styleFrom(
            minimumSize: const Size(0, 46),
            textStyle:
                AppTypography.bodySmall.copyWith(fontWeight: FontWeight.w700),
            backgroundColor: AppColors.surface,
            foregroundColor: AppColors.textSecondary,
            selectedBackgroundColor: AppColors.primary,
            selectedForegroundColor: AppColors.onPrimary,
            side: BorderSide(color: AppColors.border),
            shape:
                RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
          ),
          segments: [
            ButtonSegment(value: false, label: Text(t.x('sub.cycle_monthly'))),
            ButtonSegment(value: true, label: Text(t.x('sub.cycle_yearly'))),
          ],
          selected: {_yearlyView},
          showSelectedIcon: false,
          onSelectionChanged: (s) => setState(() => _yearlyView = s.first),
        ),
        const SizedBox(height: 12),
      ],
      if (plans.isEmpty)
        Padding(
          padding: const EdgeInsets.symmetric(vertical: 16),
          child: Center(
              child: Text(t.x('sub.no_plans'), style: AppTypography.caption)),
        )
      else
        LayoutBuilder(builder: (context, box) {
          final columns = box.maxWidth >= 1050
              ? 3
              : box.maxWidth >= 700
                  ? 2
                  : 1;
          const gap = 14.0;
          final width = (box.maxWidth - gap * (columns - 1)) / columns;
          return Wrap(spacing: gap, runSpacing: gap, children: [
            for (final p in plans)
              SizedBox(
                width: width,
                child: _PlanCard(
                  recommended: identical(p, next),
                  plan: p,
                  isUpgrade: upgrades?.contains(p['plan']) ?? true,
                  yearlyView: _yearlyView,
                  isOwner: isOwner,
                  t: t,
                  loading: _openingPlan == p['plan'],
                  onUpgrade: _openingPlan != null
                      ? null
                      : () => _checkout(
                            p['plan'] as String,
                            _yearlyView && p['yearlyPrice'] != null
                                ? 'yearly'
                                : 'monthly',
                          ),
                ),
              ),
          ]);
        }),
      const SizedBox(height: 12),
      const SizedBox(height: 12),
    ];
  }

  List<Widget> _buildAddonList(User? user, bool isDev) {
    final t = T.of(ref);
    final sub = (_billingData['subscription'] as Map?)?.cast<String, dynamic>();
    bool flag(String subKey, bool? userFlag) {
      if (isDev) return true;
      if (sub != null && sub.containsKey(subKey)) return sub[subKey] == true;
      return userFlag == true;
    }

    final addons = [
      _BillingAddonItem(
        key: 'npa',
        icon: Icons.health_and_safety_outlined,
        isSubscribed: flag('npaEnabled', user?.npaEnabled),
      ),
      _BillingAddonItem(
        key: 'gps_tracking',
        icon: Icons.gps_fixed_rounded,
        isSubscribed: flag('gpsTrackingEnabled', user?.gpsTrackingEnabled),
      ),
      _BillingAddonItem(
        key: 'kyc',
        icon: Icons.verified_user_outlined,
        isSubscribed: flag('kycEnabled', user?.kycEnabled),
      ),
      _BillingAddonItem(
        key: 'bureau',
        icon: Icons.assignment_ind_outlined,
        isSubscribed: flag('bureauEnabled', user?.bureauEnabled),
      ),
      _BillingAddonItem(
        key: 'premium_accounting',
        icon: Icons.account_balance_outlined,
        isSubscribed:
            flag('premiumAccountingEnabled', user?.premiumAccountingEnabled),
      ),
      _BillingAddonItem(
        key: 'whatsapp_sms',
        icon: Icons.chat_bubble_outline_rounded,
        isSubscribed: flag('whatsappSmsEnabled', user?.whatsappSmsEnabled),
      ),
      _BillingAddonItem(
        key: 'foreclosure',
        icon: Icons.lock_open_outlined,
        isSubscribed: flag('foreclosureEnabled', user?.foreclosureEnabled),
      ),
      _BillingAddonItem(
        key: 'receipt_pdf',
        icon: Icons.picture_as_pdf_outlined,
        isSubscribed: flag('receiptPdfAllowed', user?.receiptPdfAllowed),
      ),
      _BillingAddonItem(
        key: 'nach',
        icon: Icons.account_balance_outlined,
        isSubscribed: flag('nachEnabled', user?.nachEnabled),
      ),
    ];

    // Server-computed: cheapest paid plan that includes each feature (STABLE-8).
    final featurePlans =
        (_billingData['featurePlans'] as Map?)?.cast<String, dynamic>() ??
            const {};

    return addons.map((addon) {
      final highlighted = addon.key == widget.highlightFeature;
      final includedIn = featurePlans[addon.key] as String?;
      if (!addon.isSubscribed) {
        return Padding(
          key: highlighted ? _highlightKey : null,
          padding: const EdgeInsets.only(bottom: 12),
          child: LockedFeature(addon.key,
              detail: includedIn == null
                  ? null
                  : t.x('plan.included_in').replaceAll('{plan}', includedIn)),
        );
      }
      return Padding(
        key: highlighted ? _highlightKey : null,
        padding: const EdgeInsets.only(bottom: 12),
        child: Material(
          color: AppColors.surface,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(16),
            side: BorderSide(
                color: highlighted ? AppColors.accent : AppColors.border),
          ),
          child: ListTile(
            leading: Icon(addon.icon, color: AppColors.accent),
            title: Text(t.x('plan.feature.${addon.key}'),
                style: AppTypography.bodyLarge),
            subtitle: Text(t.x('status.active'),
                style: AppTypography.bodySmall
                    .copyWith(color: AppColors.successText)),
            trailing: const Icon(Icons.check_circle_outline,
                color: AppColors.success),
          ),
        ),
      );
    }).toList();
  }
}

/// One catalog plan. Pure rendering of the server's plan object.
class _PlanCard extends StatelessWidget {
  const _PlanCard({
    required this.plan,
    required this.yearlyView,
    required this.isOwner,
    required this.recommended,
    required this.isUpgrade,
    required this.t,
    required this.loading,
    required this.onUpgrade,
  });

  final Map<String, dynamic> plan;
  final bool yearlyView;
  final bool isOwner;
  final bool recommended;
  final bool isUpgrade;
  final T t;
  final bool loading;
  final VoidCallback? onUpgrade;

  static final _money = NumberFormat.currency(
    locale: 'en_IN',
    symbol: '₹',
    decimalDigits: 0,
  );

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final name = plan['displayName'] as String? ?? '';
    final description = (plan['description'] as String?)?.trim() ?? '';
    final isCurrent = plan['isCurrent'] == true;
    final monthly = (plan['monthlyPrice'] as num?) ?? 0;
    final yearly = plan['yearlyPrice'] as num?;
    // A plan with no yearly option stays monthly even in the yearly view.
    final showYearly = yearlyView && yearly != null;
    final price = showYearly ? yearly : monthly;
    final isFree = monthly == 0;
    final savings = (plan['yearlySavingsPercent'] as num?)?.toInt() ?? 0;
    final includesPlan = plan['includesPlan'] as String?;
    final unlimited =
        (plan['unlimited'] as Map?)?.cast<String, dynamic>() ?? const {};
    final featureKeys =
        (plan['includedFeatures'] as List<dynamic>? ?? const <dynamic>[])
            .map((dynamic e) => '$e')
            .toList();
    final bullets = (plan['features'] as List<dynamic>? ?? const <dynamic>[])
        .map((dynamic e) => '$e')
        .where((e) => e.trim().isNotEmpty)
        .toList();

    String limit(String key, String raw) =>
        unlimited[key] == true ? t.x('sub.unlimited') : '${plan[raw]}';

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [
              if (recommended || isCurrent)
                AppColors.accentSoft
              else
                colorScheme.surface,
              colorScheme.surface
            ],
            stops: const [
              0,
              .65
            ]),
        borderRadius: BorderRadius.circular(20),
        boxShadow: recommended
            ? [
                BoxShadow(
                    color: AppColors.accent.withAlpha(24),
                    blurRadius: 20,
                    offset: const Offset(0, 6))
              ]
            : AppTokens.shadow,
        border: Border.all(
            color: recommended || isCurrent
                ? AppColors.accent.withAlpha(110)
                : AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(children: [
            CircleAvatar(
                radius: 21,
                backgroundColor: AppColors.accentSoft,
                foregroundColor: AppColors.accent,
                child: Icon(isCurrent
                    ? Icons.verified_outlined
                    : recommended
                        ? Icons.trending_up_rounded
                        : Icons.layers_outlined)),
            const SizedBox(width: 12),
            Expanded(
                child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                  if (recommended || isCurrent)
                    Text(
                        t.x(recommended
                            ? 'sub.next_plan'
                            : 'sub.current_plan_badge'),
                        style: AppTypography.caption.copyWith(
                            color: AppColors.accent,
                            fontWeight: FontWeight.w700)),
                  Text(name,
                      style: Theme.of(context)
                          .textTheme
                          .titleLarge
                          ?.copyWith(fontWeight: FontWeight.w800)),
                ])),
          ]),
          if (description.isNotEmpty) ...[
            const SizedBox(height: 4),
            Text(description, style: AppTypography.caption),
          ],
          if (!isFree || name != t.x('sub.free')) ...[
            const SizedBox(height: 12),
            Wrap(
              crossAxisAlignment: WrapCrossAlignment.end,
              spacing: 6,
              children: [
                Text(
                  isFree ? t.x('sub.free') : _money.format(price),
                  style: Theme.of(context).textTheme.headlineMedium?.copyWith(
                        fontWeight: FontWeight.w700,
                        color: colorScheme.onSurface,
                      ),
                ),
                if (!isFree)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 3),
                    child: Text(
                      t.x(showYearly ? 'sub.per_year' : 'sub.per_month'),
                      style: AppTypography.caption,
                    ),
                  ),
                if (showYearly && savings > 0)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 2),
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 8, vertical: 2),
                      decoration: BoxDecoration(
                        color: AppColors.successBg,
                        borderRadius:
                            BorderRadius.circular(AppTokens.radiusBadge),
                      ),
                      child: Text(
                        t
                            .x('sub.save_percent')
                            .replaceAll('{percent}', '$savings'),
                        style: AppTypography.tiny.copyWith(
                          color: AppColors.successText,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          ],
          if (yearlyView && !isFree && !showYearly) ...[
            const SizedBox(height: 2),
            Text(t.x('sub.monthly_only'), style: AppTypography.caption),
          ],
          const SizedBox(height: 12),
          _LimitStrip(items: [
            (
              Icons.storefront_outlined,
              t.x('br.title'),
              limit('branches', 'maxBranches')
            ),
            (
              Icons.badge_outlined,
              t.x('dash.agents'),
              limit('agents', 'maxAgents')
            ),
            if (plan['chitLimits'] case final Map<String, dynamic> limits) ...[
              (
                Icons.groups_outlined,
                t.x('chit.dash.active_groups'),
                limits['groups']?.toString() ?? t.x('sub.unlimited')
              ),
              (
                Icons.person_outline,
                t.x('chit.plan.members_per_group'),
                limits['members']?.toString() ?? t.x('sub.unlimited')
              ),
            ] else
              (
                Icons.payments_outlined,
                t.x('dash.active_loans'),
                limit('activeLoans', 'maxActiveLoans')
              ),
          ]),
          if (includesPlan != null ||
              featureKeys.isNotEmpty ||
              bullets.isNotEmpty) ...[
            const SizedBox(height: 4),
            ExpansionTile(
              key: PageStorageKey<String>('features-${plan['plan']}'),
              tilePadding: EdgeInsets.zero,
              childrenPadding: EdgeInsets.zero,
              shape: const Border(),
              collapsedShape: const Border(),
              initiallyExpanded: recommended,
              title: Text(t.x('sub.included_features'),
                  style: AppTypography.bodySmall
                      .copyWith(fontWeight: FontWeight.w700)),
              children: [
                if (includesPlan != null)
                  _featureRow(t
                      .x('sub.includes_all_in')
                      .replaceAll('{plan}', includesPlan)),
                for (final b in bullets) _featureRow(b),
                for (final k in featureKeys)
                  _featureRow(t.x('plan.feature.$k')),
              ],
            ),
          ],
          if (!isCurrent && isUpgrade) ...[
            const SizedBox(height: 14),
            if (isOwner)
              SizedBox(
                width: double.infinity,
                child: FilledButton.icon(
                  style: FilledButton.styleFrom(
                    minimumSize: const Size(0, 48),
                    backgroundColor:
                        isFree ? AppColors.accentSoft : AppColors.primary,
                    foregroundColor:
                        isFree ? AppColors.accent : AppColors.onPrimary,
                    shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(14)),
                  ),
                  icon: loading
                      ? const SizedBox.square(
                          dimension: 16,
                          child: CircularProgressIndicator(strokeWidth: 2))
                      : const Icon(Icons.open_in_new_rounded, size: 18),
                  label: Text(
                      t
                          .x(isFree ? 'sub.choose_plan' : 'sub.upgrade_to')
                          .replaceAll('{plan}', name),
                      textAlign: TextAlign.center),
                  onPressed: loading ? null : onUpgrade,
                ),
              )
            else
              Text(t.x('plan.upgrade_body_staff'),
                  style: AppTypography.caption),
          ],
        ],
      ),
    );
  }

  Widget _featureRow(String text) => Padding(
        padding: const EdgeInsets.only(bottom: 6),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Padding(
              padding: EdgeInsets.only(top: 2),
              child:
                  Icon(Icons.check_circle, size: 16, color: AppColors.success),
            ),
            const SizedBox(width: 8),
            Expanded(child: Text(text, style: AppTypography.bodySmall)),
          ],
        ),
      );
}

class _LimitStrip extends StatelessWidget {
  const _LimitStrip({required this.items});
  final List<(IconData, String, String)> items;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 12),
      decoration: BoxDecoration(
        color: AppColors.background,
        borderRadius: BorderRadius.circular(14),
      ),
      child: LayoutBuilder(builder: (context, box) {
        final scaled = MediaQuery.textScalerOf(context).scale(12);
        final count = box.maxWidth >= items.length * scaled * 7
            ? items.length
            : box.maxWidth >= scaled * 10
                ? 2
                : 1;
        return Wrap(runSpacing: 14, children: [
          for (final item in items)
            SizedBox(
                width: box.maxWidth / count,
                child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 4),
                    child: Column(children: [
                      Icon(item.$1, color: AppColors.accent, size: 18),
                      const SizedBox(height: 5),
                      Text(item.$3,
                          textAlign: TextAlign.center,
                          style: AppTypography.bodyLarge
                              .copyWith(fontWeight: FontWeight.w800)),
                      const SizedBox(height: 2),
                      Text(item.$2,
                          textAlign: TextAlign.center,
                          style: AppTypography.caption),
                    ]))),
        ]);
      }),
    );
  }
}

class _BillingAddonItem {
  const _BillingAddonItem({
    required this.key,
    required this.icon,
    required this.isSubscribed,
  });
  final String key;
  final IconData icon;
  final bool isSubscribed;
}

class _InvoiceRow extends StatelessWidget {
  const _InvoiceRow({
    required this.invoiceId,
    required this.date,
    required this.amount,
    required this.status,
  });

  final String invoiceId;
  final String date;
  final String amount;
  final String status;

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppTokens.radius),
        boxShadow: AppTokens.shadow,
        border: Border.all(color: AppColors.border, width: 1),
      ),
      child: Row(
        children: [
          Icon(Icons.receipt_outlined,
              color: AppColors.textSecondary, size: 24),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(invoiceId,
                    style: AppTypography.nameLg.copyWith(fontSize: 14)),
                Text(date, style: AppTypography.caption),
              ],
            ),
          ),
          Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Text(amount, style: AppTypography.nameLg.copyWith(fontSize: 14)),
              const SizedBox(height: 2),
              Text(status.toUpperCase(),
                  style: AppTypography.tiny.copyWith(
                      color: AppColors.success, fontWeight: FontWeight.bold)),
            ],
          ),
        ],
      ),
    );
  }
}

// Math.min helper
class Math {
  static int min(int a, int b) => a < b ? a : b;
}
