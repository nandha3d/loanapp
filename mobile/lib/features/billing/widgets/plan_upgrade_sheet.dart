import 'package:flutter/material.dart';
import 'package:zolofund/features/admin/workspace_identity.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:zolofund/core/auth/auth_controller.dart';
import 'package:zolofund/core/config/release_flags.dart';
import 'package:zolofund/core/l10n/language_controller.dart';
import 'package:zolofund/core/theme/app_colors.dart';
import 'package:zolofund/core/theme/app_typography.dart';
import 'package:zolofund/data/models/user.dart';

/// In-app route of the plan / subscription screen (superadmin + admin only).
String planSubscriptionRoute(String featureKey) =>
    '/microlending/subscription?feature=$featureKey';

/// Small "lock + Plan" chip for entries that are locked on the current plan.
class PlanLockBadge extends ConsumerWidget {
  const PlanLockBadge({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: AppColors.warningBg,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: AppColors.warning.withAlpha(120)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icon(Icons.lock_rounded, size: 11, color: AppColors.warning),
          const SizedBox(width: 3),
          Text(
            T.of(ref).x('plan.locked_badge'),
            style: AppTypography.extraTiny.copyWith(
              color: AppColors.warning,
              fontWeight: FontWeight.w800,
            ),
          ),
        ],
      ),
    );
  }
}

/// Shown when a feature is locked on the tenant's current plan.
///
/// Premium features are bundled into subscription plans and are no longer sold
/// as separate add-ons, so there is nothing to purchase here — only a path to
/// the plans. What the viewer can do depends on role, mirroring the route
/// guards: superadmin / admin can open the in-app plans screen, only superadmin
/// can start Razorpay checkout; everyone else is told to ask the owner.
/// [onActivated] is accepted for call-site compatibility and is never invoked
/// (nothing activates from this sheet).
Future<void> showPlanUpgradeSheet(
  BuildContext context,
  WidgetRef ref, {
  required String featureKey,
  VoidCallback? onActivated,
}) {
  final t = T.read(ref);
  final featureName = t.x('plan.feature.$featureKey');
  final user = ref.read(authControllerProvider).user;
  // Play build is consumption-only (Payments policy): no plan screen, no web
  // checkout link — everyone gets the "ask your account owner" text.
  final canViewPlans = !kPlayRelease &&
      (user?.role == UserRole.superadmin || user?.role == UserRole.admin);
  final isOwner = !kPlayRelease && user?.role == UserRole.superadmin;
  final bodyKey = kPlayRelease
      ? 'play.plan_feature_locked'
      : (isOwner ? 'sub.upgrade_hint' : 'plan.upgrade_body_staff');
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: AppColors.surface,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (ctx) => SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(22, 18, 22, 24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                const Icon(Icons.lock_outline, color: AppColors.warning),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(t.x('plan.upgrade_title'),
                      style: AppTypography.sectionTitle),
                ),
              ],
            ),
            const SizedBox(height: 12),
            Text(featureName, style: AppTypography.bodyLarge),
            const SizedBox(height: 8),
            Consumer(builder: (_, sheetRef, __) {
              final info = canViewPlans
                  ? sheetRef.watch(menuBillingProvider).asData?.value
                  : null;
              final current = (info?['plans'] as List<dynamic>? ?? const [])
                  .whereType<Map<String, dynamic>>()
                  .where((p) => p['isCurrent'] == true)
                  .firstOrNull;
              final name = (info?['planName'] ?? current?['displayName'])
                  ?.toString()
                  .trim();
              final named = name != null && name.isNotEmpty;
              final reason = named && isOwner
                  ? t
                      .x('feedback.plan')
                      .replaceAll('{plan}', name)
                      .replaceAll('{feature}', featureName)
                  : t.x(bodyKey);
              return Text(
                named && !isOwner ? '$name\n$reason' : reason,
                style: AppTypography.body
                    .copyWith(color: AppColors.textPrimary, height: 1.4),
              );
            }),
            const SizedBox(height: 18),
            if (canViewPlans) ...[
              SizedBox(
                width: double.infinity,
                child: FilledButton(
                  onPressed: () {
                    Navigator.of(ctx).pop();
                    GoRouter.of(context)
                        .push(planSubscriptionRoute(featureKey));
                  },
                  child: Text(t.x('plan.upgrade_view_plans')),
                ),
              ),
              const SizedBox(height: 8),
              SizedBox(
                width: double.infinity,
                child: TextButton(
                  onPressed: () => Navigator.of(ctx).pop(),
                  child: Text(t.x('plan.upgrade_ok')),
                ),
              ),
            ] else
              SizedBox(
                width: double.infinity,
                child: FilledButton(
                  onPressed: () => Navigator.of(ctx).pop(),
                  child: Text(t.x('plan.upgrade_ok')),
                ),
              ),
          ],
        ),
      ),
    ),
  );
}

/// A locked feature never mounts its protected child or subscribes to its data.
class PlanGate extends ConsumerWidget {
  const PlanGate({super.key, required this.feature, required this.child});
  final String feature;
  final Widget child;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(authControllerProvider).user;
    final allowed = feature == 'gps_tracking'
        ? user?.gpsTrackingEnabled == true
        : user?.isAddonSubscribed(feature) == true;
    if (allowed) return child;
    return Scaffold(
      appBar: AppBar(title: Text(T.of(ref).x('plan.feature.$feature'))),
      body: Center(
          child: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 480),
            child: LockedFeature(feature)),
      )),
    );
  }
}

class LockedFeature extends ConsumerWidget {
  const LockedFeature(this.feature, {super.key, this.detail});
  final String? detail;
  final String feature;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = T.of(ref);
    return Material(
      color: AppColors.accentSoft,
      borderRadius: BorderRadius.circular(16),
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: () => showPlanUpgradeSheet(context, ref, featureKey: feature),
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Row(children: [
            Icon(Icons.lock_outline_rounded, color: AppColors.accent),
            const SizedBox(width: 12),
            Expanded(
                child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                  Text(t.x('plan.feature.$feature'),
                      style: AppTypography.bodyLarge
                          .copyWith(color: AppColors.accent)),
                  const SizedBox(height: 4),
                  Text(detail ?? t.x('plan.upgrade_title'),
                      style: AppTypography.bodySmall),
                ])),
            Icon(Icons.chevron_right, color: AppColors.accent),
          ]),
        ),
      ),
    );
  }
}
