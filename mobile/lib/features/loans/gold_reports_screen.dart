import 'package:zolofund/core/l10n/customer_error.dart';
import 'package:zolofund/shared/widgets/bottom_nav.dart';
import 'package:zolofund/shared/widgets/finance_surfaces.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:zolofund/core/currency/currency_controller.dart';

import 'package:zolofund/core/l10n/language_controller.dart';
import 'package:zolofund/core/theme/app_colors.dart';
import 'package:zolofund/core/theme/app_typography.dart';
import 'package:zolofund/data/services/gold_service.dart';

/// Gold pledge reports (summary KPIs + pending interests) — mobile read-only,
/// no accounting. Money is computed server-side via lib/gold.
class GoldReportsScreen extends ConsumerStatefulWidget {
  const GoldReportsScreen({super.key});

  @override
  ConsumerState<GoldReportsScreen> createState() => _GoldReportsScreenState();
}

class _GoldReportsScreenState extends ConsumerState<GoldReportsScreen> {
  Map<String, dynamic>? _summary;
  Map<String, dynamic>? _pending;
  List<Map<String, dynamic>> _ornaments = const [];
  bool _loading = true;
  String? _error;
  late final _money = () => ref.read(receiptCurrencyProvider);

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final svc = ref.read(goldServiceProvider);
      final s = await svc.reports('summary');
      final p = await svc.reports('pending');
      final items = await svc.reports('ornaments');
      if (mounted) {
        setState(() {
          _summary = s;
          _pending = p;
          _ornaments = (items['rows'] as List).cast<Map<String, dynamic>>();
          _loading = false;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = customerError(context, e);
          _loading = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = T.of(ref);
    return Scaffold(
      bottomNavigationBar: const AppBottomNav(currentRoute: '/gold-reports'),
      appBar: AppBar(
        title: Text(t.x('gold.pledge_report')),
        centerTitle: true,
        leading: IconButton(
          icon: const Icon(Icons.arrow_back),
          onPressed: () =>
              context.canPop() ? context.pop() : context.go('/dashboard'),
        ),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? Center(child: Text(_error!, style: AppTypography.body))
              : RefreshIndicator(onRefresh: _load, child: _body()),
    );
  }

  Widget _body() {
    final t = T.of(ref);
    final s = _summary ?? {};
    final rows = (_pending?['rows'] as List<dynamic>? ?? []);
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        FinanceBanner(
            auto: false,
            child:
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Padding(
                  padding: const EdgeInsets.only(right: 96),
                  child: Text(t.x('loan.principal'))),
              Padding(
                  padding: const EdgeInsets.only(right: 96),
                  child: FittedBox(
                      fit: BoxFit.scaleDown,
                      child: Text(_money().format(s['totalLoanAmount'] ?? 0),
                          style: const TextStyle(
                              fontSize: 30, fontWeight: FontWeight.w800)))),
              const SizedBox(height: 20),
              Text("${t.x('gold.active')}  ·  ${s['activePledges'] ?? 0}",
                  style: const TextStyle(fontWeight: FontWeight.w600)),
            ])),
        const SizedBox(height: 14),
        FinanceMetrics(
          items: [
            (
              t.x('gold.interest_due'),
              _money().format(s['totalPendingInterest'] ?? 0),
            ),
            (
              t.x('gold.gram'),
              s['storeRatePerGram'] == null
                  ? '—'
                  : _money().format(s['storeRatePerGram']),
            ),
            (
              t.x('status.closed') + ' · ' + t.x('gold.field.netWeight'),
              '${((s['closedOrnamentWeight'] as Map?)?['net'] ?? 0)} g',
            ),
            (
              t.x('status.active') + ' · ' + t.x('gold.field.netWeight'),
              '${((s['activeOrnamentWeight'] as Map?)?['net'] ?? 0)} g',
            ),
          ],
        ),
        if (_ornaments.isNotEmpty)
          ExpansionTile(
            leading: const FinanceIcon(Icons.diamond_outlined),
            title: Text(t.x('gold.master.types')),
            children: [
              for (final item in _ornaments)
                ListTile(
                  title: Text('${item['ornamentType']} × ${item['quantity']}'),
                  subtitle: Text(
                    [
                      '${t.x('gold.field.grossWeight')}  ${item['grossWeight']} g',
                      '${t.x('gold.wastage')}  ${item['wastage']} g',
                      '${t.x('gold.field.netWeight')}  ${item['netWeight']} g',
                      '${t.x('gold.field.assessedValue')}  ${_money().format(item['value'])}',
                    ].join('\n'),
                  ),
                ),
            ],
          ),
        const SizedBox(height: 18),
        Text(
          '${t.x('gold.interest_due')} (${rows.length})',
          style: AppTypography.label.copyWith(color: AppColors.textSecondary),
        ),
        const SizedBox(height: 8),
        if (rows.isEmpty)
          Padding(
            padding: const EdgeInsets.all(20),
            child: Center(child: Text(t.x('gold.no_active_pledges'))),
          )
        else
          ...rows.map((r) {
            final m = (r as Map).cast<String, dynamic>();
            return Material(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(18),
                child: InkWell(
                  borderRadius: BorderRadius.circular(18),
                  onTap: () => context.push('/loans/${m['loanId']}'),
                  child: Container(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Row(children: [
                            Expanded(
                                child: Text("${m['customer'] ?? ''}",
                                    style: AppTypography.bodyLarge.copyWith(
                                        fontWeight: FontWeight.w700))),
                            Icon(Icons.chevron_right,
                                color: AppColors.textSecondary)
                          ]),
                          Text(
                              "${m['loanCode']} · ${m['monthsDue']} ${t.x('loan.val_months')}",
                              style: AppTypography.caption),
                          if (m['phone'] != null)
                            Text(m['phone'].toString(),
                                style: AppTypography.caption),
                          Divider(height: 22, color: AppColors.border),
                          for (final field in [
                            ('gold.outstanding', 'outstandingPrincipal'),
                            ('gold.redemption', 'redemptionAmount'),
                            ('gold.interest_due', 'interestDue')
                          ])
                            Padding(
                                padding:
                                    const EdgeInsets.symmetric(vertical: 3),
                                child: Row(children: [
                                  Expanded(child: Text(t.x(field.$1))),
                                  Flexible(
                                      child: FittedBox(
                                          fit: BoxFit.scaleDown,
                                          child: Text(
                                              _money().format(m[field.$2] ?? 0),
                                              style: TextStyle(
                                                  fontWeight: FontWeight.w700,
                                                  color:
                                                      field.$2 == 'interestDue'
                                                          ? AppColors.accent
                                                          : AppColors
                                                              .textPrimary)))),
                                ]))
                        ]),
                  ),
                ));
          }).expand((row) => <Widget>[row, const SizedBox(height: 10)]),
      ],
    );
  }
}
