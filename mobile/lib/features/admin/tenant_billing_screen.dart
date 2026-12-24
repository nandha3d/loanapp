import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:url_launcher/url_launcher.dart';

import 'package:zolofund/core/auth/auth_controller.dart';
import 'package:zolofund/core/l10n/language_controller.dart';
import 'package:zolofund/core/network/api_exception.dart';
import 'package:zolofund/core/network/dio_client.dart';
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

class _TenantBillingScreenState extends ConsumerState<TenantBillingScreen> {
  bool _isLoading = true;
  String _error = '';
  Map<String, dynamic> _billingData = {};
  bool _yearlyView = false;
  final GlobalKey _highlightKey = GlobalKey();

  @override
  void initState() {
    super.initState();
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

  String _readableBillingError(Object e) {
    if (e is ApiException) return e.message;
    if (e is DioException) {
      if (e.response?.statusCode == 401) {
        return 'Your session has expired. Please sign in again.';
      }
      final serverMsg = e.response?.data is Map
          ? (e.response?.data['error']?.toString())
          : null;
      if (serverMsg != null && serverMsg.trim().isNotEmpty) return serverMsg;
      return 'Unable to load billing info. Check your connection and try again.';
    }
    final s = e.toString();
    return s.startsWith('Exception: ') ? s.substring(11) : s;
  }

  Future<void> _openWebUri(Uri uri) async {
    try {
      final opened = await launchUrl(uri, mode: LaunchMode.externalApplication);
      if (!opened && mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Could not open browser. Visit: $uri')),
        );
      }
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Could not open browser. Visit: $uri')),
        );
      }
    }
  }

  Future<void> _fetchBilling() async {
    setState(() {
      _isLoading = true;
      _error = '';
    });
    try {
      final data = await ref.read(adminServiceProvider).getBilling();
      setState(() {
        _billingData = data;
        _isLoading = false;
      });
      unawaited(ref.read(authControllerProvider.notifier).refreshProfile());
      _scrollToHighlight();
    } catch (e) {
      setState(() {
        _error = _readableBillingError(e);
        _isLoading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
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
                          Text('Error loading billing: $_error',
                              style: const TextStyle(color: AppColors.danger)),
                          const SizedBox(height: 16),
                          AppButton(label: 'Retry', onPressed: _fetchBilling),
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
              const Divider(height: 24),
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
    final scheme = Theme.of(context).colorScheme;
    final current = (_billingData['plans'] as List? ?? const [])
        .whereType<Map<String, dynamic>>()
        .where((p) => p['isCurrent'] == true)
        .firstOrNull;
    final trial = sub?['status'] == 'trial';
    final end = DateTime.tryParse(
        sub?[trial ? 'trialEndsAt' : 'currentPeriodEnd']?.toString() ?? '');
    final user = ref.watch(authControllerProvider).user;
    final role = _billingData['role'] as String? ?? 'admin';
    final isDev = role == 'developer' || user?.role == UserRole.developer;

    return ListView(
      padding: const EdgeInsets.all(16),
      // Keep the feature cards built so a highlighted one can be scrolled to.
      cacheExtent: 4000,
      children: [
        Container(
          padding: const EdgeInsets.all(20),
          decoration: BoxDecoration(
            color: scheme.primaryContainer,
            borderRadius: BorderRadius.circular(20),
          ),
          child:
              Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(t.x('sub.current_plan_badge'),
                style: Theme.of(context)
                    .textTheme
                    .labelLarge
                    ?.copyWith(color: scheme.onPrimaryContainer)),
            const SizedBox(height: 6),
            Text(current?['displayName']?.toString() ?? plan.toUpperCase(),
                style: Theme.of(context)
                    .textTheme
                    .headlineSmall
                    ?.copyWith(color: scheme.onPrimaryContainer)),
            if (end != null && (trial || sub?['status'] == 'active')) ...[
              const SizedBox(height: 10),
              Text(
                  [
                    t.x(trial ? 'sub.trial_ends' : 'sub.renews_on'),
                    MaterialLocalizations.of(context)
                        .formatMediumDate(end.toLocal())
                  ].join(' · '),
                  style: TextStyle(color: scheme.onPrimaryContainer)),
            ],
          ]),
        ),
        const SizedBox(height: 24),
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
                          SnackBar(
                              content: Text(
                                  'Failed to update subscription config: $e')),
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
    final yearlyOffered = plans.any((p) => p['yearlyPrice'] != null);
    final isOwner = user?.role == UserRole.superadmin;
    final webUri = Uri.parse(
      '${ref.read(mediaBaseUrlProvider)}'
      '/${AppType.normalize(user?.appType ?? AppType.microlending)}/subscription',
    );

    return [
      Text(t.x('sub.available_plans'), style: AppTypography.sectionTitle),
      const SizedBox(height: 4),
      Text(t.x('sub.available_plans_desc'), style: AppTypography.caption),
      const SizedBox(height: 12),
      if (yearlyOffered) ...[
        SegmentedButton<bool>(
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
        for (final p in plans) ...[
          _PlanCard(
            plan: p,
            yearlyView: _yearlyView,
            isOwner: isOwner,
            t: t,
            onUpgrade: () => _openWebUri(webUri.replace(queryParameters: {
              'plan': p['plan'] as String,
              'cycle': _yearlyView && p['yearlyPrice'] != null
                  ? 'yearly'
                  : 'monthly',
            })),
          ),
          const SizedBox(height: 12),
        ],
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
        name: 'NPA Monitoring & Provisioning',
        desc:
            'Overdue classification (SMA 0/1/2/NPA) & RBI provisioning engine',
        icon: Icons.health_and_safety_outlined,
        isSubscribed: flag('npaEnabled', user?.npaEnabled),
      ),
      _BillingAddonItem(
        key: 'gps_tracking',
        name: 'GPS Live Tracking',
        desc: 'Real-time agent location, geotagged collections & route audit',
        icon: Icons.gps_fixed_rounded,
        isSubscribed: flag('gpsTrackingEnabled', user?.gpsTrackingEnabled),
      ),
      _BillingAddonItem(
        key: 'kyc',
        name: 'KYC Verification Suite',
        desc: 'Instant Aadhaar OTP verification, document OCR & Video KYC',
        icon: Icons.verified_user_outlined,
        isSubscribed: flag('kycEnabled', user?.kycEnabled),
      ),
      _BillingAddonItem(
        key: 'bureau',
        name: 'Credit Bureau Integration',
        desc: 'Instant CRIF High Mark credit reports and risk scoring',
        icon: Icons.assignment_ind_outlined,
        isSubscribed: flag('bureauEnabled', user?.bureauEnabled),
      ),
      _BillingAddonItem(
        key: 'premium_accounting',
        name: 'Premium Ledger & Accounting',
        desc: 'Automated double-entry journals, trial balance & P&L exports',
        icon: Icons.account_balance_outlined,
        isSubscribed:
            flag('premiumAccountingEnabled', user?.premiumAccountingEnabled),
      ),
      _BillingAddonItem(
        key: 'whatsapp_sms',
        name: 'WhatsApp & SMS Notifications',
        desc: 'Instant collection receipts and automated repayment reminders',
        icon: Icons.chat_bubble_outline_rounded,
        isSubscribed: flag('whatsappSmsEnabled', user?.whatsappSmsEnabled),
      ),
      _BillingAddonItem(
        key: 'foreclosure',
        name: t.x('plan.feature.foreclosure'),
        desc: '',
        icon: Icons.lock_open_outlined,
        isSubscribed: flag('foreclosureEnabled', user?.foreclosureEnabled),
      ),
      _BillingAddonItem(
        key: 'receipt_pdf',
        name: t.x('plan.feature.receipt_pdf'),
        desc: '',
        icon: Icons.picture_as_pdf_outlined,
        isSubscribed: flag('receiptPdfAllowed', user?.receiptPdfAllowed),
      ),
      _BillingAddonItem(
        key: 'nach',
        name: t.x('plan.feature.nach'),
        desc: '',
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
      return Container(
        key: highlighted ? _highlightKey : null,
        margin: const EdgeInsets.only(bottom: 12),
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: AppColors.surface,
          borderRadius: BorderRadius.circular(14),
          border: Border.all(
            color: highlighted
                ? AppColors.primary
                : addon.isSubscribed
                    ? AppColors.success.withAlpha(80)
                    : AppColors.border,
            width: highlighted ? 2 : 1,
          ),
          boxShadow: AppTokens.shadow,
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Container(
                  width: 42,
                  height: 42,
                  decoration: BoxDecoration(
                    color: addon.isSubscribed
                        ? AppColors.successBg
                        : AppColors.warningBg,
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Icon(
                    addon.icon,
                    color: addon.isSubscribed
                        ? AppColors.success
                        : AppColors.warning,
                    size: 22,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Flexible(
                            child: Text(
                              addon.name,
                              style: AppTypography.bodySmall.copyWith(
                                fontWeight: FontWeight.w700,
                              ),
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                          const SizedBox(width: 6),
                          if (!addon.isSubscribed)
                            const Icon(
                              Icons.lock_rounded,
                              size: 14,
                              color: AppColors.warning,
                            ),
                        ],
                      ),
                      const SizedBox(height: 2),
                      Text(
                        addon.isSubscribed
                            ? 'Active · Included in your plan'
                            : includedIn != null
                                ? t
                                    .x('plan.included_in')
                                    .replaceAll('{plan}', includedIn)
                                : addon.desc.isEmpty
                                    ? t.x('plan.upgrade_title')
                                    : 'Included in a higher plan · ${addon.desc}',
                        style: AppTypography.extraTiny.copyWith(
                          color: AppColors.textSecondary,
                        ),
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 8,
                    vertical: 4,
                  ),
                  decoration: BoxDecoration(
                    color: addon.isSubscribed
                        ? AppColors.successBg
                        : AppColors.warningBg,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(
                      color: addon.isSubscribed
                          ? AppColors.success
                          : AppColors.warning,
                    ),
                  ),
                  child: Text(
                    addon.isSubscribed ? 'ACTIVE' : 'LOCKED',
                    style: TextStyle(
                      fontSize: 10,
                      fontWeight: FontWeight.w800,
                      color: addon.isSubscribed
                          ? AppColors.success
                          : AppColors.warning,
                    ),
                  ),
                ),
              ],
            ),
          ],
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
    required this.t,
    required this.onUpgrade,
  });

  final Map<String, dynamic> plan;
  final bool yearlyView;
  final bool isOwner;
  final T t;
  final VoidCallback onUpgrade;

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
        color: isCurrent
            ? colorScheme.primaryContainer.withValues(alpha: 0.42)
            : colorScheme.surface,
        borderRadius: BorderRadius.circular(AppTokens.radius),
        boxShadow: AppTokens.shadow,
        border: Border.all(
          color: isCurrent ? colorScheme.primary : colorScheme.outlineVariant,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(child: Text(name, style: AppTypography.nameLg)),
              if (isCurrent)
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                  decoration: BoxDecoration(
                    color: AppColors.primaryLight,
                    borderRadius: BorderRadius.circular(AppTokens.radiusBadge),
                  ),
                  child: Text(
                    t.x('sub.current_plan_badge'),
                    style: AppTypography.tiny.copyWith(
                      color: AppColors.primaryDark,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
            ],
          ),
          if (description.isNotEmpty) ...[
            const SizedBox(height: 4),
            Text(description, style: AppTypography.caption),
          ],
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
                    padding:
                        const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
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
          if (yearlyView && !isFree && !showYearly) ...[
            const SizedBox(height: 2),
            Text(t.x('sub.monthly_only'), style: AppTypography.caption),
          ],
          const SizedBox(height: 12),
          _limitRow(Icons.storefront_outlined, t.x('br.title'),
              limit('branches', 'maxBranches')),
          _limitRow(Icons.badge_outlined, t.x('dash.agents'),
              limit('agents', 'maxAgents')),
          if (plan['chitLimits'] case final Map<String, dynamic> limits) ...[
            _limitRow(Icons.groups_outlined, t.x('chit.dash.active_groups'),
                limits['groups']?.toString() ?? t.x('sub.unlimited')),
            _limitRow(Icons.person_outline, t.x('chit.plan.members_per_group'),
                limits['members']?.toString() ?? t.x('sub.unlimited')),
          ] else
            _limitRow(Icons.payments_outlined, t.x('dash.active_loans'),
                limit('activeLoans', 'maxActiveLoans')),
          if (includesPlan != null ||
              featureKeys.isNotEmpty ||
              bullets.isNotEmpty) ...[
            const Divider(height: 24),
            Text(
              t.x('sub.included_features'),
              style:
                  AppTypography.bodySmall.copyWith(fontWeight: FontWeight.w700),
            ),
            if (includesPlan != null) ...[
              const SizedBox(height: 4),
              Text(
                t.x('sub.includes_all_in').replaceAll('{plan}', includesPlan),
                style: AppTypography.caption.copyWith(
                  color: AppColors.primary,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
            const SizedBox(height: 8),
            for (final b in bullets) _featureRow(b),
            for (final k in featureKeys) _featureRow(t.x('plan.feature.$k')),
          ],
          if (!isCurrent) ...[
            const SizedBox(height: 14),
            if (isOwner)
              AppButton(
                label: t.x('sub.upgrade_to').replaceAll('{plan}', name),
                leading: const Icon(Icons.open_in_new),
                onPressed: onUpgrade,
                expand: true,
              )
            else
              Text(t.x('plan.upgrade_body_staff'),
                  style: AppTypography.caption),
          ],
        ],
      ),
    );
  }

  Widget _limitRow(IconData icon, String label, String value) => Padding(
        padding: const EdgeInsets.only(bottom: 6),
        child: Row(
          children: [
            Icon(icon, size: 16, color: AppColors.textSecondary),
            const SizedBox(width: 8),
            Expanded(child: Text(label, style: AppTypography.caption)),
            Text(value,
                style: AppTypography.bodySmall
                    .copyWith(fontWeight: FontWeight.w700)),
          ],
        ),
      );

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

class _BillingAddonItem {
  const _BillingAddonItem({
    required this.key,
    required this.name,
    required this.desc,
    required this.icon,
    required this.isSubscribed,
  });
  final String key;
  final String name;
  final String desc;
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
