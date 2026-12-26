import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:zolofund/core/theme/app_colors.dart';
import 'package:zolofund/data/models/dashboard_summary.dart';
import 'package:zolofund/shared/widgets/finance_surfaces.dart';

typedef FinanceAction = (IconData, String, String);

class SecuredOverview extends StatelessWidget {
  const SecuredOverview(
      {super.key,
      required this.auto,
      required this.portfolio,
      required this.actions,
      required this.label,
      required this.money,
      required this.retry,
      required this.open});
  final bool auto;
  final AsyncValue<DashboardSummary> portfolio;
  final List<FinanceAction> actions;
  final String Function(String) label;
  final String Function(num) money;
  final VoidCallback retry;
  final ValueChanged<String> open;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final main =
        actions.where((a) => a.$3 == '/loans/new' || a.$3 == '/collection');
    final links = actions.where((a) => !main.contains(a));
    final colors = Theme.of(context).colorScheme;
    Widget button(FinanceAction a) {
      final primary = a.$3 == '/loans/new';
      return FilledButton.icon(
          style: FilledButton.styleFrom(
              textStyle: text.titleSmall?.copyWith(fontWeight: FontWeight.w700),
              backgroundColor: primary ? colors.primary : AppColors.accentSoft,
              foregroundColor: primary ? colors.onPrimary : AppColors.accent,
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 14),
              shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(16))),
          onPressed: () => open(a.$3),
          icon: Icon(a.$1, size: 21),
          label: Text(label(a.$2), textAlign: TextAlign.center));
    }

    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      FinanceBanner(
          auto: auto,
          child: portfolio.when(
            loading: () => const Padding(
                padding: EdgeInsets.fromLTRB(0, 42, 120, 42),
                child: LinearProgressIndicator()),
            error: (_, __) => Align(
                alignment: Alignment.centerLeft,
                child: TextButton.icon(
                    style:
                        TextButton.styleFrom(foregroundColor: AppColors.onInk),
                    onPressed: retry,
                    icon: const Icon(Icons.refresh),
                    label: Text(label('common.retry')))),
            data: (d) =>
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Padding(
                  padding: const EdgeInsets.only(right: 96),
                  child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(label('dash.collected_today'),
                            style:
                                const TextStyle(fontWeight: FontWeight.w600)),
                        const SizedBox(height: 5),
                        FittedBox(
                            fit: BoxFit.scaleDown,
                            child: Text(money(d.todayCollected),
                                style: const TextStyle(
                                    fontSize: 34,
                                    letterSpacing: -1,
                                    fontWeight: FontWeight.w800))),
                      ])),
              const SizedBox(height: 12),
              Text(
                  '${label('dash.today_expected')}  ·  ${money(d.todayExpected)}'),
              Divider(height: 32, color: AppColors.onInk.withAlpha(52)),
              Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                for (final (key, count, icon) in [
                  ('dash.active_loans', d.activeLoans, Icons.layers_outlined),
                  (
                    'dash.overdue_loans',
                    d.overdueLoans,
                    Icons.schedule_rounded
                  ),
                ])
                  Expanded(
                      child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                        Row(children: [
                          Icon(icon,
                              size: 18,
                              color: key == 'dash.active_loans'
                                  ? AppColors.onInk
                                  : AppColors.brandYellow),
                          const SizedBox(width: 8),
                          Flexible(
                              child: Text(count.toString(),
                                  style: const TextStyle(
                                      fontSize: 21,
                                      fontWeight: FontWeight.w700)))
                        ]),
                        const SizedBox(height: 3),
                        Text(label(key), style: const TextStyle(fontSize: 13)),
                      ])),
              ]),
            ]),
          )),
      const SizedBox(height: 16),
      LayoutBuilder(
          builder: (context, c) => c.maxWidth < 310 ||
                  MediaQuery.textScalerOf(context).scale(14) > 18
              ? Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                      button(main.first),
                      const SizedBox(height: 8),
                      button(main.last)
                    ])
              : Row(children: [
                  Expanded(child: button(main.first)),
                  const SizedBox(width: 10),
                  Expanded(child: button(main.last))
                ])),
      const SizedBox(height: 26),
      Text(label('acc.quick_actions'),
          style: text.titleMedium?.copyWith(fontWeight: FontWeight.w800)),
      const SizedBox(height: 12),
      Material(
          color: AppColors.surface,
          borderRadius: BorderRadius.circular(22),
          clipBehavior: Clip.antiAlias,
          child: Column(children: [
            for (final a in links) ...[
              if (a != links.first)
                Divider(
                    height: 1,
                    indent: 76,
                    endIndent: 18,
                    color: AppColors.border),
              ListTile(
                  contentPadding:
                      const EdgeInsets.symmetric(horizontal: 16, vertical: 5),
                  leading: FinanceIcon(a.$1,
                      tone: a.$3 == '/customers' ? AppColors.info : null),
                  title: Text(label(a.$2),
                      style: text.titleSmall
                          ?.copyWith(fontWeight: FontWeight.w700)),
                  trailing: Icon(Icons.arrow_forward_ios_rounded,
                      size: 15, color: AppColors.textSecondary),
                  onTap: () => open(a.$3)),
            ],
          ])),
    ]);
  }
}
