import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:zolofund/core/theme/app_colors.dart';
import 'package:zolofund/core/theme/app_tokens.dart';
import 'package:zolofund/data/models/dashboard_summary.dart';

/// Controlled view. The queue and summary share the same period and cadence.
class CollectionOverview extends StatelessWidget {
  const CollectionOverview({
    super.key,
    required this.today,
    required this.overdue,
    required this.fmt,
    required this.label,
    required this.tab,
    required this.frequency,
    required this.onTab,
    required this.onFrequency,
  });
  final StatusSubMetrics today;
  final OverdueStatusSubMetrics overdue;
  final NumberFormat fmt;
  final String Function(String) label;
  final int tab;
  final String frequency;
  final void Function(int, {required bool reset}) onTab;
  final ValueChanged<String> onFrequency;

  @override
  Widget build(BuildContext context) {
    final lateMode = tab == 1;
    final pct = lateMode ? overdue.pct : today.pct;
    final accent = lateMode ? AppColors.dangerText : AppColors.primary;
    final ink = Color.alphaBlend(accent.withAlpha(145), AppColors.ink);
    const highlight = AppColors.brandYellow;
    const options = ['all', 'daily', 'weekly', 'monthly', 'custom'];
    Widget amount(String title, num value, double size) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label(title),
            style: const TextStyle(
              fontSize: 13,
              color: Colors.white,
              fontWeight: FontWeight.w500,
            ),
          ),
          const SizedBox(height: 3),
          FittedBox(
            fit: BoxFit.scaleDown,
            alignment: Alignment.centerLeft,
            child: Text(
              fmt.format(value),
              style: TextStyle(
                fontSize: size,
                height: 1.14,
                letterSpacing: -0.5,
                fontWeight: FontWeight.w800,
                color: Colors.white,
              ),
            ),
          ),
        ],
      );
    }

    return Column(
      children: [
        Container(
          padding: const EdgeInsets.all(4),
          decoration: BoxDecoration(
            color: AppColors.surface,
            borderRadius: BorderRadius.circular(18),
            boxShadow: AppTokens.shadow,
          ),
          child: Row(
            children: [
              for (final i in [0, 1])
                Expanded(
                  child: Semantics(
                    selected: tab == i,
                    button: true,
                    child: Material(
                      color: tab == i ? accent : Colors.transparent,
                      borderRadius: BorderRadius.circular(14),
                      child: InkWell(
                        borderRadius: BorderRadius.circular(14),
                        onTap: () => onTab(i, reset: true),
                        child: Container(
                          constraints: const BoxConstraints(minHeight: 44),
                          padding: const EdgeInsets.symmetric(
                            horizontal: 5,
                            vertical: 6,
                          ),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              Icon(
                                i == 0
                                    ? Icons.calendar_today_rounded
                                    : Icons.history_rounded,
                                size: 16,
                                color: i == tab
                                    ? Colors.white
                                    : AppColors.textSecondary,
                              ),
                              const SizedBox(width: 6),
                              Flexible(
                                child: Text(
                                  label(
                                    i == 0
                                        ? 'dash.today_collected'
                                        : 'dash.overdue_collection',
                                  ),
                                  textAlign: TextAlign.center,
                                  style: TextStyle(
                                    fontSize: 12,
                                    fontWeight: FontWeight.w700,
                                    color: i == tab
                                        ? Colors.white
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
        const SizedBox(height: 12),
        GestureDetector(
          onHorizontalDragEnd: (d) {
            final v = d.primaryVelocity ?? 0;
            if ((v < -60 && tab == 0) || (v > 60 && tab == 1))
              onTab(1 - tab, reset: false);
          },
          child: Container(
            clipBehavior: Clip.antiAlias,
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: [
                  Color.alphaBlend(accent.withAlpha(220), AppColors.ink),
                  ink,
                  AppColors.ink,
                ],
              ),
              borderRadius: BorderRadius.circular(24),
              boxShadow: AppTokens.shadowLg,
            ),
            child: CustomPaint(
              painter: const _Contours(),
              child: Padding(
                padding: const EdgeInsets.fromLTRB(18, 18, 18, 14),
                child: Column(
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              amount(
                                lateMode
                                    ? 'dash.collected_today'
                                    : 'an.collected',
                                lateMode
                                    ? overdue.collectedToday
                                    : today.collected,
                                34,
                              ),
                              const SizedBox(height: 7),
                              Text(
                                [
                                  '${lateMode ? overdue.loanCount : today.loanCount} ${label('nav.loans')}',
                                  if (lateMode)
                                    '${overdue.customerCount} ${label('nav.customers')}',
                                ].join(' · '),
                                style: TextStyle(
                                  color: highlight,
                                  fontWeight: FontWeight.w600,
                                  fontSize: 12,
                                ),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(width: 10),
                        SizedBox.square(
                          dimension: 80,
                          child: Stack(
                            fit: StackFit.expand,
                            children: [
                              CircularProgressIndicator(
                                value: (pct / 100).clamp(0.0, 1.0),
                                strokeWidth: 7,
                                strokeCap: StrokeCap.round,
                                color: highlight,
                                backgroundColor: Colors.white.withAlpha(50),
                              ),
                              Center(
                                child: Padding(
                                  padding: const EdgeInsets.all(8),
                                  child: FittedBox(
                                    fit: BoxFit.scaleDown,
                                    child: Text(
                                      '${pct.round()}%',
                                      style: const TextStyle(
                                        color: Colors.white,
                                        fontSize: 19,
                                        fontWeight: FontWeight.w800,
                                      ),
                                    ),
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(width: 5),
                      ],
                    ),
                    const SizedBox(height: 17),
                    Divider(height: 1, color: Colors.white.withAlpha(50)),
                    const SizedBox(height: 13),
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Expanded(
                          child: amount(
                            lateMode ? 'dash.total_overdue' : 'an.expected',
                            lateMode ? overdue.totalOverdue : today.expected,
                            20,
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: amount(
                            'dash.remaining',
                            lateMode ? overdue.remaining : today.remaining,
                            20,
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
        const SizedBox(height: 8),
        LayoutBuilder(
          builder: (context, box) => SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: ConstrainedBox(
              constraints: BoxConstraints(minWidth: box.maxWidth),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  for (final key in options)
                    Semantics(
                      selected: key == frequency,
                      child: TextButton(
                        style: TextButton.styleFrom(
                          minimumSize: const Size(44, 36),
                          padding: const EdgeInsets.symmetric(
                            horizontal: 10,
                          ),
                          backgroundColor: key == frequency
                              ? AppColors.accentSoft
                              : Colors.transparent,
                          foregroundColor: key == frequency
                              ? AppColors.accent
                              : AppColors.textSecondary,
                        ),
                        onPressed: () => onFrequency(key),
                        child: Text(
                          label(
                            key == 'all' ? 'status.all' : 'plan.$key',
                          ),
                          style: const TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }
}

class _Contours extends CustomPainter {
  const _Contours();
  @override
  void paint(Canvas canvas, Size size) {
    final pen = Paint()
      ..color = Colors.white.withAlpha(22)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1;
    final w = size.width;
    for (int i = 0; i < 15; i++) {
      final y = i * 7.0;
      canvas.drawPath(
        Path()
          ..moveTo(w * .32, -104 + y)
          ..cubicTo(w * .67, -70 + y, w * .48, 80 + y, w + 5, 25 + y),
        pen,
      );
    }
  }

  @override
  bool shouldRepaint(_Contours oldDelegate) => false;
}

class CollectionStop extends StatelessWidget {
  const CollectionStop({
    super.key,
    required this.avatar,
    required this.name,
    required this.details,
    required this.amount,
    required this.today,
    required this.overdue,
    required this.label,
    required this.onCollect,
    required this.onDirections,
    this.onMessage,
    this.onCall,
  });
  final Widget avatar;
  final String name, details, amount;
  final String? today, overdue;
  final String Function(String) label;
  final VoidCallback onCollect, onDirections;
  final VoidCallback? onMessage, onCall;

  @override
  Widget build(BuildContext context) {
    Widget action(String key, IconData icon, VoidCallback tap) =>
        IconButton.filledTonal(
          tooltip: label(key),
          onPressed: tap,
          icon: Icon(icon, size: 20),
          style: IconButton.styleFrom(
            backgroundColor: AppColors.accentSoft,
            foregroundColor: AppColors.accent,
            minimumSize: const Size.square(44),
          ),
        );
    Widget metric(String key, String value, Color color) => Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                label(key),
                style: TextStyle(fontSize: 12, color: AppColors.textSecondary),
              ),
              FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(
                  value,
                  style: TextStyle(
                    fontSize: 17,
                    fontWeight: FontWeight.w800,
                    color: color,
                  ),
                ),
              ),
            ],
          ),
        );
    return Container(
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(22),
        boxShadow: AppTokens.shadow,
      ),
      padding: const EdgeInsets.all(14),
      child: Column(
        children: [
          Row(
            children: [
              avatar,
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      name,
                      style: TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textPrimary,
                      ),
                    ),
                    Text(
                      details,
                      style: TextStyle(
                        fontSize: 12,
                        color: AppColors.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: AppColors.background,
              borderRadius: BorderRadius.circular(14),
            ),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                metric('coll.amount_due', amount, AppColors.textPrimary),
                if (today != null && overdue != null) ...[
                  const SizedBox(width: 8),
                  metric('dash.filter_today', today!, AppColors.accent),
                ],
                const SizedBox(width: 8),
                if (overdue != null)
                  metric(
                    'status.overdue',
                    overdue!,
                    AppColors.isDark
                        ? AppColors.readableOnDark(AppColors.danger)
                        : AppColors.dangerText,
                  )
                else if (today != null)
                  metric('dash.filter_today', today!, AppColors.accent),
              ],
            ),
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: FilledButton(
                  onPressed: onCollect,
                  style: FilledButton.styleFrom(
                    backgroundColor: AppColors.primary,
                    foregroundColor: Colors.white,
                    minimumSize: const Size(0, 46),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 6,
                      vertical: 8,
                    ),
                  ),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      const Icon(Icons.payments_outlined, size: 19),
                      const SizedBox(width: 6),
                      Flexible(
                        child: Text(
                          label('dash.collect_now'),
                          textAlign: TextAlign.center,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(width: 6),
              action('cust.directions', Icons.near_me_outlined, onDirections),
              if (onMessage != null)
                action(
                  'cust.whatsapp',
                  Icons.chat_bubble_outline_rounded,
                  onMessage!,
                ),
              if (onCall != null)
                action('dash.call_customer', Icons.call_outlined, onCall!),
            ],
          ),
        ],
      ),
    );
  }
}
