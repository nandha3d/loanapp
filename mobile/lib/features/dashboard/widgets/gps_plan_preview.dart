import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:zolofund/core/auth/auth_controller.dart';
import 'package:zolofund/core/config/release_flags.dart';
import 'package:zolofund/core/l10n/language_controller.dart';
import 'package:zolofund/core/theme/app_colors.dart';
import 'package:zolofund/core/theme/app_typography.dart';
import 'package:zolofund/data/models/user.dart';

/// Decorative streets only. No map tiles, device positions or borrower data.
class GpsPlanPreview extends ConsumerWidget {
  const GpsPlanPreview(
      {super.key, required this.onClose, required this.onDetails});
  final VoidCallback onClose;
  final VoidCallback onDetails;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = T.of(ref);
    final role = ref.watch(authControllerProvider).user?.role;
    final plans = !kPlayRelease &&
        (role == UserRole.superadmin || role == UserRole.admin);
    return Material(
      borderRadius: BorderRadius.circular(20),
      clipBehavior: Clip.antiAlias,
      color: AppColors.surface,
      child: Stack(children: [
        Positioned.fill(
            child: ExcludeSemantics(
                child: IgnorePointer(
          child: ImageFiltered(
            imageFilter: ui.ImageFilter.blur(
                sigmaX: 3.2, sigmaY: 3.2, tileMode: TileMode.clamp),
            child: CustomPaint(
                painter: _StreetIllustration(
                    AppColors.accent, AppColors.surface, AppColors.border)),
          ),
        ))),
        Positioned.fill(
            child: DecoratedBox(
                decoration: BoxDecoration(
          gradient: LinearGradient(colors: [
            AppColors.surface,
            AppColors.surface.withAlpha(230),
            AppColors.surface.withAlpha(22),
          ], stops: const [
            0,
            .42,
            .92
          ]),
        ))),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 20, 60, 20),
          child:
              Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Icon(Icons.lock_outline_rounded,
                  color: AppColors.accent, size: 21),
              const SizedBox(width: 8),
              Flexible(
                  child: Text(t.x('plan.feature.gps_tracking'),
                      style: AppTypography.sectionTitle
                          .copyWith(color: AppColors.textPrimary))),
            ]),
            const SizedBox(height: 6),
            Text(t.x('plan.upgrade_title'),
                style:
                    AppTypography.body.copyWith(color: AppColors.textPrimary)),
            const SizedBox(height: 16),
            FilledButton.icon(
              style: FilledButton.styleFrom(
                backgroundColor: AppColors.primary,
                foregroundColor: AppColors.onPrimary,
                minimumSize: const Size(0, 44),
                padding:
                    const EdgeInsets.symmetric(horizontal: 17, vertical: 10),
              ),
              onPressed: onDetails,
              icon: Icon(
                  plans ? Icons.workspace_premium_outlined : Icons.info_outline,
                  size: 19),
              label: Text(
                  t.x(plans ? 'plan.upgrade_view_plans' : 'dash.view_details'),
                  textAlign: TextAlign.center),
            ),
          ]),
        ),
        Positioned(
            top: 4,
            right: 4,
            child: IconButton(
              tooltip: t.x('common.close'),
              onPressed: onClose,
              icon: CircleAvatar(
                  radius: 16,
                  backgroundColor: AppColors.surface,
                  child: Icon(Icons.close_rounded,
                      color: AppColors.textPrimary, size: 19)),
            )),
      ]),
    );
  }
}

class _StreetIllustration extends CustomPainter {
  const _StreetIllustration(this.accent, this.surface, this.block);
  final Color accent, surface, block;
  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width, h = size.height;
    final paint = Paint();
    canvas.drawColor(block, BlendMode.srcOver);
    canvas.drawOval(Rect.fromLTWH(w * .52, h * .58, w * .22, h * .54),
        paint..color = AppColors.success.withAlpha(100));
    canvas.drawOval(Rect.fromLTWH(w * .86, -h * .18, w * .2, h * .62), paint);
    paint
      ..color = surface
      ..strokeWidth = 6;
    for (double x = -h; x < w + h; x += 40) {
      canvas.drawLine(Offset(x, 0), Offset(x - h * .45, h), paint);
    }
    for (double y = -w * .3; y < h; y += 32) {
      canvas.drawLine(Offset(0, y), Offset(w, y + w * .3), paint);
    }
    final river = Path()
      ..moveTo(w * .81, -12)
      ..cubicTo(w * .6, h * .4, w * 1.12, h * .6, w * .9, h + 18);
    canvas.drawPath(
        river,
        paint
          ..style = PaintingStyle.stroke
          ..color = AppColors.info.withAlpha(120)
          ..strokeWidth = 17);
    final end = Offset(w * .84, h * .62);
    final route = Path()
      ..moveTo(w * .4, h)
      ..lineTo(w * .57, h * .32)
      ..lineTo(w * .71, h * .45)
      ..lineTo(w * .68, h * .7)
      ..lineTo(w * .81, h * .85)
      ..lineTo(end.dx, end.dy);
    canvas.drawPath(
        route,
        paint
          ..strokeJoin = StrokeJoin.round
          ..color = surface
          ..strokeWidth = 11);
    canvas.drawPath(
        route,
        paint
          ..color = accent
          ..strokeWidth = 5);
    for (final p in [end, Offset(w * .62, h * .37)]) {
      canvas.drawCircle(
          p,
          20,
          paint
            ..style = PaintingStyle.fill
            ..color = accent.withAlpha(55));
      canvas.drawCircle(p, 13, paint..color = surface);
      canvas.drawCircle(p, 10, paint..color = accent);
    }
  }

  @override
  bool shouldRepaint(_StreetIllustration old) =>
      old.accent != accent || old.surface != surface || old.block != block;
}
