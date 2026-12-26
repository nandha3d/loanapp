import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:zolofund/core/theme/app_colors.dart';
import 'package:zolofund/core/theme/app_tokens.dart';
import 'package:zolofund/features/admin/tracking/route_map_provider.dart';

class FleetOverview extends StatefulWidget {
  const FleetOverview({
    super.key,
    required this.data,
    required this.fmt,
    required this.label,
    required this.live,
    required this.onLive,
    required this.view,
    required this.onView,
    required this.filter,
    required this.onFilter,
    required this.onAgents,
    required this.onReset,
  });
  final RouteMapData data;
  final NumberFormat fmt;
  final String Function(String) label;
  final bool live;
  final String view;
  final RouteMapFilter filter;
  final ValueChanged<String> onView;
  final VoidCallback onLive, onFilter, onAgents, onReset;
  @override
  State<FleetOverview> createState() => _FleetOverviewState();
}

class _FleetOverviewState extends State<FleetOverview> {
  bool? collapsed;
  @override
  Widget build(BuildContext context) {
    final s = widget.data.summary;
    final t = widget.label;
    final filtered = widget.filter != const RouteMapFilter();
    const gold = AppColors.brandYellow;
    final small = MediaQuery.sizeOf(context).height < 580;
    Widget metric(String key, double value, int count) {
      return Expanded(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            FittedBox(
              fit: BoxFit.scaleDown,
              child: Text(
                '${t(key)} · $count',
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w500,
                  color: Colors.white,
                ),
              ),
            ),
            const SizedBox(height: 4),
            FittedBox(
              fit: BoxFit.scaleDown,
              child: Text(
                widget.fmt.format(value),
                style: const TextStyle(
                  fontSize: 18,
                  height: 1.1,
                  fontWeight: FontWeight.w800,
                  color: Colors.white,
                ),
              ),
            ),
          ],
        ),
      );
    }

    final expanded = !(collapsed ?? small);
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          margin: const EdgeInsets.fromLTRB(12, 10, 12, 4),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(22),
            boxShadow: AppTokens.shadow,
            gradient: LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [
                Color.alphaBlend(
                  AppColors.primary.withAlpha(232),
                  AppColors.ink,
                ),
                AppColors.ink,
              ],
            ),
          ),
          child: Column(
            children: [
              Padding(
                padding: const EdgeInsets.only(left: 14, right: 4),
                child: Row(
                  children: [
                    Expanded(
                      child: InkWell(
                        onTap: widget.onAgents,
                        child: ConstrainedBox(
                          constraints: const BoxConstraints(minHeight: 44),
                          child: Row(
                            children: [
                              const Icon(
                                Icons.support_agent_rounded,
                                color: gold,
                                size: 20,
                              ),
                              const SizedBox(width: 6),
                              Expanded(
                                child: FittedBox(
                                  fit: BoxFit.scaleDown,
                                  alignment: Alignment.centerLeft,
                                  child: Text(
                                    '${t('dash.agents')}   ${s.onlineAgents}/${s.totalAgents}',
                                    style: const TextStyle(
                                      fontSize: 14,
                                      fontWeight: FontWeight.bold,
                                      color: Colors.white,
                                    ),
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                    TextButton.icon(
                      onPressed: widget.onLive,
                      style: TextButton.styleFrom(
                        foregroundColor: gold,
                        minimumSize: const Size(48, 44),
                        padding: const EdgeInsets.symmetric(horizontal: 8),
                      ),
                      icon: Icon(
                        widget.live
                            ? Icons.sensors_rounded
                            : Icons.timer_outlined,
                        size: 17,
                      ),
                      label: Text(
                        widget.live ? '${t('dash.live')}  5s' : '30s',
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                    IconButton(
                      tooltip: t('an.collected'),
                      onPressed: () => setState(() => collapsed = expanded),
                      color: Colors.white,
                      icon: Icon(
                        expanded
                            ? Icons.keyboard_arrow_up_rounded
                            : Icons.keyboard_arrow_down_rounded,
                      ),
                    ),
                  ],
                ),
              ),
              if (expanded)
                Padding(
                  padding: const EdgeInsets.fromLTRB(15, 5, 15, 14),
                  child: Column(
                    children: [
                      Row(
                        children: [
                          metric(
                            'an.collected',
                            s.totalCollected,
                            s.totalCustomersCollected,
                          ),
                          const SizedBox(width: 10),
                          metric(
                            'status.pending',
                            s.totalPendingAmount,
                            s.totalCustomersPending,
                          ),
                          const SizedBox(width: 10),
                          metric(
                            'status.overdue',
                            s.totalOverdueAmount,
                            s.totalCustomersOverdue,
                          ),
                        ],
                      ),
                      const SizedBox(height: 14),
                      Row(
                        children: [
                          Expanded(
                            child: LinearProgressIndicator(
                              value: (s.collectionProgressPct / 100)
                                  .clamp(0.0, 1.0),
                              minHeight: 6,
                              borderRadius: BorderRadius.circular(8),
                              backgroundColor: Colors.white.withAlpha(52),
                              color: gold,
                            ),
                          ),
                          const SizedBox(width: 10),
                          Text(
                            '${s.totalCustomersCollected}/${s.totalCustomersCount}  ·  ${s.collectionProgressPct}%',
                            style: const TextStyle(
                              color: gold,
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(10, 2, 8, 6),
          child: Row(
            children: [
              Expanded(
                child: Material(
                  color: AppColors.surface,
                  borderRadius: BorderRadius.circular(16),
                  child: Padding(
                    padding: const EdgeInsets.all(3),
                    child: Row(
                      children: [
                        for (final item in [
                          ('map', 'fleet.map', Icons.map_outlined),
                          (
                            'customers',
                            'nav.customers',
                            Icons.people_outline_rounded
                          ),
                          ('routes', 'set.routes', Icons.route_outlined),
                        ])
                          Expanded(
                            flex: item.$1 == 'customers' ? 5 : 4,
                            child: Semantics(
                              selected: widget.view == item.$1,
                              button: true,
                              child: Material(
                                color: item.$1 == widget.view
                                    ? AppColors.accentSoft
                                    : Colors.transparent,
                                borderRadius: BorderRadius.circular(13),
                                child: InkWell(
                                  borderRadius: BorderRadius.circular(13),
                                  onTap: () => widget.onView(item.$1),
                                  child: Container(
                                    alignment: Alignment.center,
                                    constraints: const BoxConstraints(
                                      minHeight: 44,
                                    ),
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: 4,
                                    ),
                                    child: Column(
                                      mainAxisSize: MainAxisSize.min,
                                      children: [
                                        if (!small)
                                          Icon(
                                            item.$3,
                                            size: 18,
                                            color: item.$1 == widget.view
                                                ? AppColors.accent
                                                : AppColors.textSecondary,
                                          ),
                                        FittedBox(
                                          fit: BoxFit.scaleDown,
                                          child: Text(
                                            t(item.$2),
                                            style: TextStyle(
                                              fontSize: 12,
                                              fontWeight: FontWeight.w700,
                                              color: item.$1 == widget.view
                                                  ? AppColors.accent
                                                  : AppColors.textSecondary,
                                            ),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                ),
                              ),
                            ),
                          ),
                      ],
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 5),
              IconButton.filled(
                tooltip: t('fleet.filter'),
                style: IconButton.styleFrom(
                  backgroundColor: AppColors.primary,
                  foregroundColor: Colors.white,
                  minimumSize: const Size.square(44),
                ),
                onPressed: widget.onFilter,
                icon: Badge(
                  isLabelVisible: filtered,
                  backgroundColor: gold,
                  child: const Icon(Icons.tune_rounded),
                ),
              ),
            ],
          ),
        ),
        if (filtered)
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12),
            child: Row(
              children: [
                Expanded(
                  child: InkWell(
                    onTap: widget.onFilter,
                    child: Text(
                      [
                        if (widget.filter.paymentStatus != 'all')
                          t(
                            {
                                  'paid': 'loan.paid',
                                  'unpaid': 'fleet.unpaid',
                                  'overdue': 'status.overdue',
                                }[widget.filter.paymentStatus] ??
                                'fleet.filter',
                          ),
                        if (widget.filter.frequency != 'all')
                          t('plan.${widget.filter.frequency}'),
                        '${widget.data.customers.length} ${t('nav.customers')}',
                      ].join(' · '),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        color: AppColors.accent,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ),
                Flexible(
                  child: TextButton.icon(
                    icon: const Icon(Icons.close_rounded, size: 16),
                    onPressed: widget.onReset,
                    label: FittedBox(
                      fit: BoxFit.scaleDown,
                      child: Text(t('fleet.reset')),
                    ),
                  ),
                ),
              ],
            ),
          ),
      ],
    );
  }
}
