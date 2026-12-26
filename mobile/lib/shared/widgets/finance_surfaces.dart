import 'package:flutter/material.dart';
import 'package:zolofund/core/theme/app_colors.dart';

/// The illustration is decorative. All financial content is supplied by the caller.
class FinanceBanner extends StatelessWidget {
  const FinanceBanner({super.key, required this.auto, required this.child});
  final bool auto;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final brand = AppColors.primary;
    final deep = Color.lerp(AppColors.ink, brand, .28)!;
    final highlight = Color.lerp(deep, brand, .65)!;
    final accent = Color.lerp(AppColors.onInk, brand, .38)!;
    return DecoratedBox(
      decoration: BoxDecoration(
          gradient: LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [highlight, deep, AppColors.ink]),
          borderRadius: BorderRadius.circular(26),
          boxShadow: [
            BoxShadow(
                color: brand.withAlpha(38),
                blurRadius: 24,
                offset: const Offset(0, 10))
          ]),
      child: Stack(children: [
        Positioned(
            right: 8,
            top: 10,
            child: ExcludeSemantics(
                child: CustomPaint(
                    size: const Size(108, 74),
                    painter: _FinanceArt(auto, accent)))),
        Padding(
            padding: const EdgeInsets.all(20),
            child: DefaultTextStyle(
                style: Theme.of(context)
                    .textTheme
                    .bodyMedium!
                    .copyWith(color: AppColors.onInk),
                child: child)),
      ]),
    );
  }
}

class _FinanceArt extends CustomPainter {
  const _FinanceArt(this.auto, this.tint);
  final bool auto;
  final Color tint;
  @override
  void paint(Canvas canvas, Size size) {
    final stroke = Paint()
      ..color = tint
      ..strokeWidth = 1.7
      ..style = PaintingStyle.stroke
      ..strokeJoin = StrokeJoin.round
      ..strokeCap = StrokeCap.round;
    void fill(Path path, int alpha) =>
        canvas.drawPath(path, Paint()..color = tint.withAlpha(alpha));
    for (final r in [22.0, 29.0, 36.0]) {
      canvas.drawCircle(
          const Offset(54, 37),
          r,
          Paint()
            ..style = PaintingStyle.stroke
            ..color = tint.withAlpha(36));
    }
    if (auto) {
      final body = Path()
        ..moveTo(6, 48)
        ..lineTo(9, 34)
        ..lineTo(21, 32)
        ..lineTo(34, 22)
        ..quadraticBezierTo(43, 17, 59, 21)
        ..lineTo(78, 33)
        ..quadraticBezierTo(98, 34, 100, 44)
        ..lineTo(100, 50)
        ..lineTo(91, 51)
        ..arcToPoint(const Offset(71, 51),
            radius: const Radius.circular(10), clockwise: false)
        ..lineTo(37, 51)
        ..arcToPoint(const Offset(17, 51),
            radius: const Radius.circular(10), clockwise: false)
        ..close();
      fill(body, 42);
      canvas.drawPath(body, stroke);
      canvas.drawPath(
          Path()
            ..moveTo(29, 33)
            ..lineTo(39, 25)
            ..lineTo(56, 25)
            ..lineTo(69, 33)
            ..close()
            ..moveTo(48, 25)
            ..lineTo(48, 33)
            ..moveTo(91, 40)
            ..lineTo(98, 41)
            ..moveTo(10, 38)
            ..lineTo(16, 38),
          stroke);
      for (final x in [27.0, 81.0]) {
        canvas.drawCircle(Offset(x, 51), 7, stroke);
        canvas.drawCircle(Offset(x, 51), 2.5, Paint()..color = tint);
      }
      canvas.drawLine(const Offset(12, 61), const Offset(97, 61),
          stroke..color = tint.withAlpha(100));
    } else {
      void bar(double x, double y) {
        canvas.save();
        canvas.translate(x, y);
        final top = Path()
          ..moveTo(5, 8)
          ..lineTo(22, 0)
          ..lineTo(44, 0)
          ..lineTo(28, 8)
          ..close();
        final front = Path()
          ..moveTo(5, 8)
          ..lineTo(28, 8)
          ..lineTo(32, 21)
          ..lineTo(0, 21)
          ..close();
        final side = Path()
          ..moveTo(28, 8)
          ..lineTo(44, 0)
          ..lineTo(48, 13)
          ..lineTo(32, 21)
          ..close();
        fill(top, 235);
        fill(front, 112);
        fill(side, 50);
        for (final p in [top, front, side]) {
          canvas.drawPath(p, stroke..strokeWidth = 1.25);
        }
        canvas.restore();
      }

      bar(56, 39);
      bar(4, 39);
      bar(30, 14);
      for (final o in [const Offset(19, 24), const Offset(85, 16)]) {
        canvas.drawLine(o.translate(-4, 0), o.translate(4, 0), stroke);
        canvas.drawLine(o.translate(0, -5), o.translate(0, 5), stroke);
      }
    }
  }

  @override
  bool shouldRepaint(_FinanceArt old) => old.auto != auto || old.tint != tint;
}

class FinanceIcon extends StatelessWidget {
  const FinanceIcon(this.icon, {super.key, this.tone});
  final IconData icon;
  final Color? tone;
  @override
  Widget build(BuildContext context) {
    final color = tone ?? AppColors.accent;
    return Container(
        width: 44,
        height: 44,
        decoration: BoxDecoration(
            color: color.withAlpha(26),
            borderRadius: BorderRadius.circular(15)),
        child: Icon(icon, color: color, size: 23));
  }
}

class FinanceMetrics extends StatelessWidget {
  const FinanceMetrics({super.key, required this.items});
  final List<(String, String)> items;
  @override
  Widget build(BuildContext context) => LayoutBuilder(builder: (context, c) {
        final narrow =
            c.maxWidth < 270 || MediaQuery.textScalerOf(context).scale(14) > 19;
        final cols = narrow
            ? 1
            : c.maxWidth >= 620 && items.length == 6
                ? 3
                : 2;
        final text = Theme.of(context).textTheme;
        return Padding(
            padding: const EdgeInsets.only(bottom: 16),
            child: Material(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(22),
                child: Column(children: [
                  for (var i = 0; i < items.length; i += cols) ...[
                    if (i != 0)
                      Divider(
                          height: 1,
                          indent: 16,
                          endIndent: 16,
                          color: AppColors.border),
                    Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          for (final (label, value) in items.skip(i).take(cols))
                            Expanded(
                                child: Padding(
                                    padding: const EdgeInsets.symmetric(
                                        vertical: 14, horizontal: 14),
                                    child: Column(
                                        crossAxisAlignment:
                                            CrossAxisAlignment.start,
                                        children: [
                                          Text(label,
                                              style: text.labelMedium?.copyWith(
                                                  color:
                                                      AppColors.textSecondary)),
                                          const SizedBox(height: 5),
                                          FittedBox(
                                              fit: BoxFit.scaleDown,
                                              child: Text(value,
                                                  style: text.titleMedium
                                                      ?.copyWith(
                                                          color: AppColors
                                                              .textPrimary,
                                                          fontWeight:
                                                              FontWeight.w800,
                                                          fontFeatures: const [
                                                        FontFeature
                                                            .tabularFigures()
                                                      ]))),
                                        ]))),
                        ]),
                  ]
                ])));
      });
}
