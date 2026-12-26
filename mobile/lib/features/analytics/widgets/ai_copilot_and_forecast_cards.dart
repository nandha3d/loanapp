import 'package:zolofund/core/l10n/customer_error.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import 'package:zolofund/core/network/api_exception.dart';
import 'package:zolofund/core/network/dio_client.dart';
import 'package:zolofund/core/theme/app_colors.dart';
import 'package:zolofund/core/theme/app_tokens.dart';
import 'package:zolofund/core/theme/app_typography.dart';
import 'package:zolofund/shared/constants/endpoints.dart';

final recoveryForecastProvider =
    FutureProvider.autoDispose<Map<String, dynamic>>((ref) async {
  final dio = ref.watch(dioProvider);
  final res = await dio.get<Map<String, dynamic>>(Endpoints.analyticsForecast);
  return unwrapEnvelope<Map<String, dynamic>>(
    res,
    (dynamic d) => Map<String, dynamic>.from(d as Map),
  );
});

/// Grounded, read-only, zero-PII Operations Copilot card (`POST /api/v1/analytics/copilot`).
class OpsCopilotCard extends ConsumerStatefulWidget {
  const OpsCopilotCard({super.key});

  @override
  ConsumerState<OpsCopilotCard> createState() => _OpsCopilotCardState();
}

class _OpsCopilotCardState extends ConsumerState<OpsCopilotCard> {
  final _ctrl = TextEditingController();
  bool _loading = false;
  String? _answer;
  String? _error;
  List<String> _citations = const [];

  static const _quickPrompts = [
    "Today's collection summary",
    'Highest pending route',
    'High risk & overdue count',
    'Payment mode split',
  ];

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  Future<void> _ask(String question) async {
    final q = question.trim();
    if (q.isEmpty) return;
    _ctrl.text = q;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final dio = ref.read(dioProvider);
      final res = await dio.post<Map<String, dynamic>>(
        Endpoints.analyticsCopilot,
        data: {'question': q},
      );
      final data = unwrapEnvelope<Map<String, dynamic>>(
        res,
        (dynamic d) => Map<String, dynamic>.from(d as Map),
      );
      if (!mounted) return;
      setState(() {
        _answer = '${data['answer'] ?? ''}';
        _citations = (data['citations'] as List<dynamic>? ?? const [])
            .map((dynamic e) => '$e')
            .toList(growable: false);
        _loading = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _error = customerError(context, e);
        _loading = false;
      });
    } on Object {
      if (!mounted) return;
      setState(() {
        _error = 'Copilot request failed.';
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppTokens.radius),
        border: Border.all(color: AppColors.border),
        boxShadow: AppTokens.shadow,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 36,
                height: 36,
                decoration: BoxDecoration(
                  color: AppColors.primaryLight,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Icon(
                  Icons.auto_awesome_rounded,
                  color: AppColors.primaryDark,
                  size: 19,
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('Ops Copilot', style: AppTypography.sectionTitle),
                    Text(
                      'Read-only · Zero-PII live insights',
                      style: AppTypography.caption,
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              for (final p in _quickPrompts)
                ActionChip(
                  label: Text(
                    p,
                    style: AppTypography.extraTiny.copyWith(
                      fontWeight: FontWeight.w600,
                      color: AppColors.textPrimary,
                    ),
                  ),
                  backgroundColor: AppColors.background,
                  side: BorderSide(color: AppColors.border),
                  onPressed: _loading ? null : () => _ask(p),
                ),
            ],
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _ctrl,
                  textInputAction: TextInputAction.send,
                  onSubmitted: _ask,
                  decoration: InputDecoration(
                    hintText: 'Ask about collections, routes, overdue...',
                    isDense: true,
                    filled: true,
                    fillColor: AppColors.background,
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(12),
                      borderSide: BorderSide(color: AppColors.border),
                    ),
                    enabledBorder: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(12),
                      borderSide: BorderSide(color: AppColors.border),
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              FilledButton(
                onPressed: _loading ? null : () => _ask(_ctrl.text),
                style: FilledButton.styleFrom(
                  backgroundColor: AppColors.primary,
                  padding: const EdgeInsets.symmetric(
                    horizontal: 14,
                    vertical: 12,
                  ),
                ),
                child: _loading
                    ? const SizedBox(
                        width: 16,
                        height: 16,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          color: Colors.white,
                        ),
                      )
                    : const Icon(Icons.send_rounded, size: 18),
              ),
            ],
          ),
          if (_error != null) ...[
            const SizedBox(height: 10),
            Text(
              _error!,
              style: AppTypography.caption.copyWith(color: AppColors.danger),
            ),
          ],
          if (_answer != null && _answer!.isNotEmpty) ...[
            const SizedBox(height: 12),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: AppColors.background,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: AppColors.border),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(_answer!, style: AppTypography.body),
                  if (_citations.isNotEmpty) ...[
                    const SizedBox(height: 6),
                    Text(
                      'Sources: ${_citations.join(', ')}',
                      style: AppTypography.extraTiny.copyWith(
                        color: AppColors.textSecondary,
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// Calibrated 30-day recovery forecast & probability radar (`GET /api/v1/analytics/forecast`).
class RecoveryForecastCard extends ConsumerWidget {
  const RecoveryForecastCard({super.key, required this.fmt});
  final NumberFormat fmt;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final async = ref.watch(recoveryForecastProvider);
    return async.when(
      loading: () => const SizedBox.shrink(),
      error: (_, __) => Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: AppColors.surface,
          borderRadius: BorderRadius.circular(AppTokens.radius),
          border: Border.all(color: AppColors.border),
        ),
        child: Row(
          children: [
            Icon(Icons.trending_up_rounded, color: AppColors.info, size: 20),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                'Could not load 30-day forecast.',
                style: AppTypography.caption,
              ),
            ),
            TextButton(
              onPressed: () => ref.invalidate(recoveryForecastProvider),
              child: const Text('Retry'),
            ),
          ],
        ),
      ),
      data: (data) {
        final insufficient = data['insufficientData'] == true;
        final scheduled = (data['totalScheduled30d'] as num?)?.toDouble() ?? 0;
        final projected = (data['totalProjected30d'] as num?)?.toDouble();
        final rate = (data['historicalRecoveryRate'] as num?)?.toDouble();
        final weeks = (data['weeks'] as List<dynamic>? ?? const []);
        final radar = (data['probabilityRadar'] as Map?) ?? const {};

        return Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: AppColors.surface,
            borderRadius: BorderRadius.circular(AppTokens.radius),
            border: Border.all(color: AppColors.border),
            boxShadow: AppTokens.shadow,
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Container(
                    width: 36,
                    height: 36,
                    decoration: BoxDecoration(
                      color: AppColors.infoBg,
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: const Icon(
                      Icons.trending_up_rounded,
                      color: AppColors.info,
                      size: 19,
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          '30-Day Recovery Forecast',
                          style: AppTypography.sectionTitle,
                        ),
                        Text(
                          insufficient
                              ? 'Building baseline (${data['observedSamples'] ?? 0}/${data['minSampleFloor'] ?? 30} samples)'
                              : 'Historical rate: ${((rate ?? 0) * 100).toStringAsFixed(0)}%',
                          style: AppTypography.caption,
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: _ForecastStat(
                      label: 'Scheduled 30d',
                      value: fmt.format(scheduled),
                      color: AppColors.textPrimary,
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: _ForecastStat(
                      label: 'Projected Recovery',
                      value: insufficient || projected == null
                          ? 'Insufficient data'
                          : fmt.format(projected),
                      color: insufficient
                          ? AppColors.textSecondary
                          : AppColors.success,
                    ),
                  ),
                ],
              ),
              if (weeks.isNotEmpty) ...[
                const SizedBox(height: 12),
                for (final raw in weeks)
                  if (raw is Map)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 6),
                      child: Row(
                        children: [
                          SizedBox(
                            width: 68,
                            child: Text(
                              '${raw['label'] ?? 'Week ${raw['week']}'}',
                              style: AppTypography.caption.copyWith(
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ),
                          Expanded(
                            child: Text(
                              fmt.format(
                                (raw['scheduledDue'] as num?)?.toDouble() ?? 0,
                              ),
                              style: AppTypography.caption,
                            ),
                          ),
                          Text(
                            raw['projectedRecovery'] == null
                                ? '—'
                                : fmt.format(
                                    (raw['projectedRecovery'] as num)
                                        .toDouble(),
                                  ),
                            style: AppTypography.caption.copyWith(
                              color: AppColors.success,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ],
                      ),
                    ),
              ],
              const SizedBox(height: 8),
              Wrap(
                spacing: 8,
                runSpacing: 6,
                children: [
                  _RadarBadge(
                    label: 'High',
                    count: (radar['high'] as num?)?.toInt() ?? 0,
                    color: AppColors.success,
                  ),
                  _RadarBadge(
                    label: 'Medium',
                    count: (radar['medium'] as num?)?.toInt() ?? 0,
                    color: AppColors.warning,
                  ),
                  _RadarBadge(
                    label: 'Low',
                    count: (radar['low'] as num?)?.toInt() ?? 0,
                    color: AppColors.danger,
                  ),
                ],
              ),
            ],
          ),
        );
      },
    );
  }
}

class _ForecastStat extends StatelessWidget {
  const _ForecastStat({
    required this.label,
    required this.value,
    required this.color,
  });

  final String label;
  final String value;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: AppColors.background,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: AppTypography.extraTiny),
          const SizedBox(height: 2),
          Text(
            value,
            style: AppTypography.bodyLarge.copyWith(
              color: color,
              fontWeight: FontWeight.w800,
            ),
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
          ),
        ],
      ),
    );
  }
}

class _RadarBadge extends StatelessWidget {
  const _RadarBadge({
    required this.label,
    required this.count,
    required this.color,
  });

  final String label;
  final int count;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: color.withAlpha(22),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: color.withAlpha(55)),
      ),
      child: Text(
        '$label: $count',
        style: AppTypography.extraTiny.copyWith(
          color: color,
          fontWeight: FontWeight.w700,
        ),
      ),
    );
  }
}
