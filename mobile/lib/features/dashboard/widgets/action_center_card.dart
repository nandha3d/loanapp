import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';

import 'package:zolofund/core/auth/auth_controller.dart';
import 'package:zolofund/core/network/dio_client.dart';
import 'package:zolofund/core/theme/app_colors.dart';
import 'package:zolofund/core/theme/app_tokens.dart';
import 'package:zolofund/core/theme/app_typography.dart';
import 'package:zolofund/data/models/user.dart';
import 'package:zolofund/shared/constants/endpoints.dart';

final _actionCenterDismissedDayProvider = StateProvider<String?>((ref) => null);

final _actionCenterProvider =
    FutureProvider.autoDispose<Map<String, dynamic>>((ref) async {
  final dio = ref.watch(dioProvider);
  final res = await dio.get<Map<String, dynamic>>(Endpoints.actionCenter);
  return unwrapEnvelope<Map<String, dynamic>>(
    res,
    (dynamic d) => Map<String, dynamic>.from(d as Map),
  );
});

/// Daily Operations & Collection Action Center card (ILP-REQ-023).
/// Server-computed KPIs only; fails cleanly with Retry rather than fake zeros.
class ActionCenterCard extends ConsumerWidget {
  const ActionCenterCard({super.key, required this.fmt});
  final NumberFormat fmt;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(authControllerProvider).user;
    if (user == null || user.role == UserRole.agent) {
      return const SizedBox.shrink();
    }
    final todayKey = DateFormat('yyyy-MM-dd').format(DateTime.now());
    if (ref.watch(_actionCenterDismissedDayProvider) == todayKey) {
      return const SizedBox.shrink();
    }

    final async = ref.watch(_actionCenterProvider);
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
            Icon(Icons.bolt_rounded, color: AppColors.warning, size: 20),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                'Could not load Action Center metrics.',
                style: AppTypography.caption.copyWith(
                  color: AppColors.textSecondary,
                ),
              ),
            ),
            TextButton(
              onPressed: () => ref.invalidate(_actionCenterProvider),
              child: const Text('Retry'),
            ),
          ],
        ),
      ),
      data: (data) {
        final overdue = (data['overdueLoansCount'] as num?)?.toInt() ?? 0;
        final approvals = (data['pendingApprovalsCount'] as num?)?.toInt() ?? 0;
        final openRuns = (data['unreconciledRunsCount'] as num?)?.toInt() ?? 0;
        final kyc = (data['pendingKycCount'] as num?)?.toInt() ?? 0;
        final collected = (data['todayCollected'] as num?)?.toDouble() ?? 0;
        final target = (data['todayTargetDue'] as num?)?.toDouble() ?? 0;
        final modeRows = (data['modeBreakdown'] as List<dynamic>? ?? const []);

        return Container(
          padding: const EdgeInsets.all(14),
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
                    width: 34,
                    height: 34,
                    decoration: BoxDecoration(
                      color: AppColors.primaryLight,
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: Icon(
                      Icons.dashboard_customize_rounded,
                      color: AppColors.primaryDark,
                      size: 18,
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Action Center',
                          style: AppTypography.bodyLarge.copyWith(
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        Text(
                          '${fmt.format(collected)} of ${fmt.format(target)} collected today',
                          style: AppTypography.caption,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    tooltip: 'Hide for today',
                    visualDensity: VisualDensity.compact,
                    icon: Icon(
                      Icons.close_rounded,
                      size: 18,
                      color: AppColors.textLight,
                    ),
                    onPressed: () => ref
                        .read(_actionCenterDismissedDayProvider.notifier)
                        .state = todayKey,
                  ),
                ],
              ),
              const SizedBox(height: 12),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  _ActionPill(
                    icon: Icons.warning_amber_rounded,
                    label: 'Overdue',
                    count: overdue,
                    color: AppColors.danger,
                    onTap: () => context.push('/loans'),
                  ),
                  _ActionPill(
                    icon: Icons.approval_outlined,
                    label: 'Approvals',
                    count: approvals,
                    color: AppColors.warning,
                    onTap: () => context.push('/approvals'),
                  ),
                  _ActionPill(
                    icon: Icons.route_outlined,
                    label: 'Open Runs',
                    count: openRuns,
                    color: AppColors.info,
                    onTap: () => context.push('/collection/runs'),
                  ),
                  _ActionPill(
                    icon: Icons.verified_user_outlined,
                    label: 'Pending KYC',
                    count: kyc,
                    color: AppColors.primary,
                    onTap: () => context.push('/kyc-review'),
                  ),
                ],
              ),
              if (modeRows.isNotEmpty) ...[
                const SizedBox(height: 10),
                Divider(height: 1, color: AppColors.border),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 12,
                  runSpacing: 4,
                  children: [
                    for (final raw in modeRows)
                      if (raw is Map)
                        Text(
                          '${'${raw['mode'] ?? ''}'.toUpperCase()}: ${fmt.format((raw['amount'] as num?)?.toDouble() ?? 0)}'
                          '${raw['sharePct'] != null ? ' (${(raw['sharePct'] as num).toStringAsFixed(0)}%)' : ''}',
                          style: AppTypography.extraTiny.copyWith(
                            color: AppColors.textSecondary,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                  ],
                ),
              ],
            ],
          ),
        );
      },
    );
  }
}

class _ActionPill extends StatelessWidget {
  const _ActionPill({
    required this.icon,
    required this.label,
    required this.count,
    required this.color,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final int count;
  final Color color;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AppColors.background,
      borderRadius: BorderRadius.circular(10),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(10),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(10),
            border: Border.all(color: AppColors.border),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(icon, size: 15, color: color),
              const SizedBox(width: 6),
              Text(
                '$count $label',
                style: AppTypography.caption.copyWith(
                  color: AppColors.textPrimary,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
