import 'dart:async';
import 'package:url_launcher/url_launcher.dart';
import 'package:zolofund/data/services/admin_service.dart';
import 'package:zolofund/data/services/notifications_service.dart';
import 'package:zolofund/core/theme/module_colors.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:zolofund/data/models/user.dart';

import 'package:zolofund/core/config/release_flags.dart';
import 'package:zolofund/core/auth/auth_controller.dart';
import 'package:zolofund/core/l10n/language_controller.dart';
import 'package:zolofund/core/network/dio_client.dart';
import 'package:zolofund/core/theme/app_typography.dart';
import 'package:zolofund/shared/constants/endpoints.dart';
import 'package:zolofund/features/admin/workspace_identity.dart';

typedef _Access = ({
  Set<String> allowed,
  Set<String> included,
  Map<String, String> branches,
  Map<String, dynamic> prices
});

final _verticalsProvider = FutureProvider.autoDispose<_Access>((ref) async {
  final user = ref.watch(authControllerProvider.select((s) => s.user));
  final res = await ref
      .watch(dioProvider)
      .get<Map<String, dynamic>>(Endpoints.me, queryParameters: {
    if (!kPlayRelease && !kChitApp && user?.role == UserRole.superadmin)
      'modulePrices': '1'
  });
  final data = res.data!['data'] as Map;
  final allowed = (data['verticals'] as List).whereType<String>().toSet();
  final included =
      (data['subscriptionModules'] as List?)?.whereType<String>().toSet() ??
          allowed;
  return (
    allowed: allowed.intersection(included),
    included: included,
    branches: Map<String, String>.from(data['moduleBranches'] as Map? ?? {}),
    prices: Map<String, dynamic>.from(data['modulePrices'] as Map? ?? {})
  );
});

// Portal palette — rich ZoloFund brand purple gradient and modern glassmorphic surfaces
const _kPortalTop = Color(0xFF17052F); // Deep brand night purple
const _kPortalMid = Color(0xFF270B47); // Brand rich plum purple
const _kPortalBottom = Color(0xFF19052F); // Deepest velvet purple
const _kGlass = Color(0x14FFFFFF); // white @ 8%
const _kGlassHi = Color(0x24FFFFFF); // white @ 14%
const _kGlassBorder = Color(0x24FFFFFF); // white @ 14%
const _kWhite70 = Color(0xB3FFFFFF);
const _kWhite50 = Color(0x80FFFFFF);

class _VerticalDef {
  const _VerticalDef(
    this.key,
    this.title,
    this.description,
    this.icon,
    this.color,
  );
  final String key;
  final String title;
  final String description;
  final IconData icon;
  final Color color;
}

// App cards — same order, copy, icons and accent colors as appConfig.ts.
final _verticalDefs = <_VerticalDef>[
  const _VerticalDef(
    AppType.microlending,
    'Micro Lending',
    'Manage micro-loans, collections, penalties, and customer portfolios.',
    Icons.account_balance_rounded,
    Color(0xFFE67E22),
  ),
  _VerticalDef(
    AppType.autofinance,
    'Auto Finance',
    'Vehicle financing, EMI management, and auto loan tracking.',
    Icons.directions_car_rounded,
    ModuleColors.forModule(AppType.autofinance)?.primary ?? Colors.blue,
  ),
  const _VerticalDef(
    AppType.chitfunds,
    'Chit Funds',
    'Chit fund management, auctions, and member tracking.',
    Icons.savings_rounded,
    Color(0xFF27AE60),
  ),
  _VerticalDef(
    AppType.goldloan,
    'Gold Loan',
    'Gold-backed lending, valuation, LTV, packets, pledges, and release tracking.',
    Icons.workspace_premium_rounded,
    ModuleColors.forModule(AppType.goldloan)?.primary ?? Colors.amber,
  ),
  const _VerticalDef(
    AppType.property,
    'Property Loan',
    'Property-backed lending with mortgage document management and release tracking.',
    Icons.home_work_rounded,
    Color(0xFF7D3C98),
  ),
  const _VerticalDef(
    AppType.productfinance,
    'Product Finance',
    'Consumer-durable and product financing with dealer and EMI tracking.',
    Icons.shopping_bag_rounded,
    Color(0xFF16A085),
  ),
];

class PortalScreen extends ConsumerStatefulWidget {
  const PortalScreen({super.key});
  @override
  ConsumerState<PortalScreen> createState() => _PortalState();
}

class _PortalState extends ConsumerState<PortalScreen>
    with WidgetsBindingObserver {
  bool opening = false;
  Timer? polling;
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    polling?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && mounted)
      ref.invalidate(_verticalsProvider);
  }

  Future<void> buy(_VerticalDef def, dynamic price, T t) async {
    if (kPlayRelease ||
        opening ||
        ref.read(authControllerProvider).user?.role != UserRole.superadmin)
      return;
    final messenger = ScaffoldMessenger.of(context);
    if (price is! int || price <= 0) {
      messenger
          .showSnackBar(SnackBar(content: Text(t.x('sub.checkout_failed'))));
      ref.invalidate(_verticalsProvider);
      return;
    }
    final confirmed = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
              title: Text(def.title),
              content: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                        t
                            .x('module.rate')
                            .replaceAll('{price}', price.toString()),
                        style: Theme.of(ctx).textTheme.headlineSmall),
                    const SizedBox(height: 12),
                    Text(t.x('module.terms')),
                  ]),
              actions: [
                TextButton(
                    onPressed: () => Navigator.pop(ctx),
                    child: Text(t.x('common.cancel'))),
                FilledButton(
                    onPressed: () => Navigator.pop(ctx, true),
                    child: Text(t.x('module.buy'))),
              ],
            ));
    if (!mounted || confirmed != true || opening) return;
    setState(() => opening = true);
    try {
      final url = await ref
          .read(adminServiceProvider)
          .startModuleCheckout(def.key, price);
      if (!mounted) return;
      if (!await launchUrl(url, mode: LaunchMode.externalApplication))
        throw StateError('checkout');
      if (!mounted) return;
      polling?.cancel();
      polling = Timer.periodic(const Duration(seconds: 5), (timer) {
        final access = ref.read(_verticalsProvider);
        if (timer.tick >= 24 ||
            access.valueOrNull?.included.contains(def.key) == true)
          timer.cancel();
        if (!timer.isActive || access.isLoading) return;
        ref.invalidate(_verticalsProvider);
      });
    } catch (_) {
      if (mounted) {
        messenger
            .showSnackBar(SnackBar(content: Text(t.x('sub.checkout_failed'))));
        ref.invalidate(_verticalsProvider);
      }
    } finally {
      if (mounted) setState(() => opening = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(authControllerProvider).user;
    final verticalsAsync = ref.watch(_verticalsProvider);

    final role = user?.role;
    final isAdminish = role == UserRole.superadmin ||
        role == UserRole.admin ||
        role == UserRole.developer;

    return Scaffold(
      body: Container(
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [_kPortalTop, _kPortalMid, _kPortalBottom],
          ),
        ),
        child: SafeArea(
          child: LayoutBuilder(
            builder: (context, box) {
              // 2-up grid on wider phones/tablets, single column on compact.
              final cols = box.maxWidth >= 980 ? 2 : 1;
              return CustomScrollView(
                slivers: [
                  SliverToBoxAdapter(child: _TopBar(ref: ref)),
                  SliverToBoxAdapter(
                    child: _Header(
                      userName: user?.name ?? 'Admin',
                      owner: role == UserRole.superadmin,
                    ),
                  ),
                  const SliverToBoxAdapter(child: MenuPlan(portal: true)),
                  SliverPadding(
                    padding: const EdgeInsets.fromLTRB(20, 8, 20, 0),
                    sliver: _appGrid(
                        context, ref, verticalsAsync.valueOrNull, cols),
                  ),
                  if (isAdminish)
                    SliverToBoxAdapter(
                      child: _Section(
                        title: 'System Administration',
                        children: [
                          _ActionTile(
                            icon: Icons.groups_rounded,
                            color: const Color(0xFFA34AF4),
                            title: role == UserRole.admin
                                ? 'User Management'
                                : 'Master User Management',
                            subtitle: role == UserRole.admin
                                ? 'Manage agents for your branch'
                                : 'Manage roles across all apps',
                            onTap: () => context.push(
                              role == UserRole.developer ||
                                      role == UserRole.superadmin
                                  ? '/admin/users'
                                  : '/admin/team',
                            ),
                          ),
                          if (role == UserRole.developer ||
                              role == UserRole.superadmin)
                            _ActionTile(
                              icon: Icons.account_balance_rounded,
                              color: const Color(0xFF27ABEA),
                              title: 'Branch Management',
                              subtitle: 'Branches and module access',
                              onTap: () async {
                                await context.push('/admin/branches');
                                if (mounted) ref.invalidate(_verticalsProvider);
                              },
                            ),
                          // Play build: no subscription screen (Payments policy).
                          if (!kPlayRelease || role == UserRole.developer)
                            _ActionTile(
                              icon: Icons.event_available_rounded,
                              color: const Color(0xFF31C479),
                              title: role == UserRole.developer
                                  ? 'Billing & Subscriptions'
                                  : 'My Subscription',
                              subtitle: role == UserRole.developer
                                  ? 'Manage tenant plans and limits'
                                  : 'View plan details and usage',
                              onTap: () => context.push(
                                role == UserRole.developer
                                    ? '/admin/billing'
                                    : '/portal/billing',
                              ),
                            ),
                        ],
                      ),
                    ),
                  const SliverToBoxAdapter(
                    child: CustomPaint(
                      painter: _PortalWaves(),
                      child: SizedBox(height: 84),
                    ),
                  ),
                ],
              );
            },
          ),
        ),
      ),
    );
  }

  Widget _appGrid(
    BuildContext context,
    WidgetRef ref,
    _Access? access,
    int cols,
  ) {
    final owner =
        ref.watch(authControllerProvider).user?.role == UserRole.superadmin;
    final t = T.of(ref);
    final defs = _verticalDefs
        .where((d) =>
            AppType.isSupported(d.key) &&
            (!kChitApp || access?.allowed.contains(d.key) == true))
        .toList();
    if (defs.isEmpty) {
      return SliverToBoxAdapter(
        child: _EmptyApps(),
      );
    }
    return SliverGrid(
      gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: cols,
        mainAxisSpacing: 12,
        crossAxisSpacing: 16,
        mainAxisExtent: (MediaQuery.sizeOf(context).width / cols * .32)
                .clamp(154.0, 300.0) +
            (MediaQuery.textScalerOf(context).scale(14) - 14).clamp(0.0, 60.0) *
                6,
      ),
      delegate: SliverChildBuilderDelegate(
        (context, i) {
          final def = defs[i];
          if (access?.allowed.contains(def.key) != true) {
            final included = access?.included.contains(def.key) == true;
            final canBuy = owner && !kPlayRelease && !kChitApp;
            return _AppCard(
              def: def,
              label: access == null
                  ? MaterialLocalizations.of(context)
                      .refreshIndicatorSemanticLabel
                  : included && canBuy
                      ? t.x('module.assign')
                      : canBuy
                          ? t.x('module.buy')
                          : t.x('module.locked'),
              onTap: access == null
                  ? () => ref.invalidate(_verticalsProvider)
                  : !canBuy || opening
                      ? null
                      : included
                          ? () async {
                              await context.push('/admin/branches');
                              if (mounted) ref.invalidate(_verticalsProvider);
                            }
                          : () => buy(def, access.prices[def.key], t),
            );
          }
          return _AppCard(
            def: def,
            onTap: () async {
              final controller = ref.read(authControllerProvider.notifier);
              final branch = access?.branches[def.key];
              if (owner && branch != null && branch.isNotEmpty) {
                await controller.setActiveBranch(branch);
                if (!mounted) return;
              }
              await controller.setActiveAppType(def.key);
              if (context.mounted) {
                context.push(AppType.landingRoute(def.key));
              }
            },
          );
        },
        childCount: defs.length,
      ),
    );
  }
}

class _TopBar extends StatelessWidget {
  const _TopBar({required this.ref});
  final WidgetRef ref;

  @override
  Widget build(BuildContext context) {
    final t = T.of(ref);
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 12, 16, 0),
      child: Row(
        children: [
          if (context.canPop()) ...[
            IconButton(
              icon: const Icon(Icons.arrow_back, color: Colors.white),
              onPressed: () => context.pop(),
            ),
            const SizedBox(width: 4),
          ],
          const Expanded(child: PortalLogo()),
          if (MediaQuery.sizeOf(context).width > 560)
            const Chip(
              label: Text(
                'Portal \u00b7 Hub',
                style: TextStyle(color: Colors.white),
              ),
              backgroundColor: _kGlassHi,
              side: BorderSide(color: _kGlassBorder),
            ),
          IconButton(
            icon: Badge(
              isLabelVisible:
                  (ref.watch(unreadNotificationsCountProvider).valueOrNull ??
                          0) >
                      0,
              child: const Icon(
                Icons.notifications_none_rounded,
                color: Colors.white,
              ),
            ),
            onPressed: () async {
              await context.push('/notifications');
              if (context.mounted) {
                ref.invalidate(unreadNotificationsCountProvider);
              }
            },
          ),
          TextButton.icon(
            style: TextButton.styleFrom(
              foregroundColor: Colors.white,
              backgroundColor: _kGlassHi,
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(10),
                side: const BorderSide(color: _kGlassBorder),
              ),
            ),
            icon: const Icon(Icons.logout_rounded, size: 18),
            label: Text(t.x('set.logout')),
            onPressed: () => ref.read(authControllerProvider.notifier).logout(),
          ),
        ],
      ),
    );
  }
}

class _Header extends StatelessWidget {
  const _Header({required this.userName, required this.owner});
  final bool owner;
  final String userName;

  @override
  Widget build(BuildContext context) {
    final narrow = MediaQuery.sizeOf(context).width < 390;
    return CustomPaint(
      painter: const _PortalWaves(),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(22, 24, 18, 20),
        child: Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Welcome,',
                    style: AppTypography.body
                        .copyWith(color: _kWhite70, fontSize: 17),
                  ),
                  const SizedBox(height: 5),
                  ShaderMask(
                    blendMode: BlendMode.srcIn,
                    shaderCallback: (rect) =>
                        const LinearGradient(colors: [_lavender, _peach])
                            .createShader(rect),
                    child: Text(
                      owner ? '$userName  \u265B' : userName,
                      style: AppTypography.heroNumber
                          .copyWith(fontSize: narrow ? 23 : 30),
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    'Select an application to manage',
                    style: AppTypography.body.copyWith(color: _kWhite70),
                  ),
                ],
              ),
            ),
            SizedBox.square(
              dimension:
                  (MediaQuery.sizeOf(context).width * .30).clamp(90.0, 220.0),
              child: ShaderMask(
                blendMode: BlendMode.dstIn,
                shaderCallback: (rect) => const RadialGradient(
                  radius: .67,
                  colors: [Colors.white, Colors.transparent],
                  stops: [.69, 1],
                ).createShader(rect),
                child: const _ArtWindow(Rect.fromLTWH(570, 116, 300, 274)),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

const _lavender = Color(0xFFADADFF);
const _peach = Color(0xFFFFBD94);
const _violet = Color(0xFF913AE4);

class _PortalWaves extends CustomPainter {
  const _PortalWaves();
  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width, h = size.height;
    for (final flip in [false, true]) {
      canvas.save();
      if (flip) {
        canvas.translate(w, h);
        canvas.scale(-1, -1);
      }
      final path = Path()
        ..moveTo(0, h * .18)
        ..cubicTo(w * .24, h * .05, w * .32, h * .75, w * .77, 0)
        ..lineTo(0, 0)
        ..close();
      canvas.drawPath(
        path,
        Paint()
          ..shader = LinearGradient(
            begin: Alignment.bottomLeft,
            end: Alignment.topRight,
            colors: [_violet.withAlpha(170), _violet.withAlpha(0)],
          ).createShader(Offset.zero & size),
      );
      canvas.restore();
    }
  }

  @override
  bool shouldRepaint(_PortalWaves old) => false;
}

/// Render just the artwork region of the supplied 897 x 1753 asset.
/// The portal's text, account details and controls are native Flutter widgets.
class _ArtWindow extends StatelessWidget {
  const _ArtWindow(this.region, {super.key});
  final Rect region;
  @override
  Widget build(BuildContext context) => ExcludeSemantics(
        child: FittedBox(
          fit: BoxFit.fill,
          child: SizedBox(
            width: region.width,
            height: region.height,
            child: Stack(
              clipBehavior: Clip.hardEdge,
              children: [
                Positioned(
                  left: -region.left,
                  top: -region.top,
                  width: 897,
                  height: 1753,
                  child: Image.asset(
                    'assets/images/portal_artwork.png',
                    fit: BoxFit.fill,
                    filterQuality: FilterQuality.medium,
                  ),
                ),
              ],
            ),
          ),
        ),
      );
}

class _PhotoCurve extends CustomClipper<Path> {
  const _PhotoCurve();
  @override
  Path getClip(Size size) => Path()
    ..moveTo(size.width * .32, 0)
    ..lineTo(size.width, 0)
    ..lineTo(size.width, size.height)
    ..lineTo(0, size.height)
    ..quadraticBezierTo(
      size.width * .13,
      size.height * .76,
      size.width * .32,
      0,
    )
    ..close();
  @override
  bool shouldReclip(_PhotoCurve oldClipper) => false;
}

class _AppCard extends StatelessWidget {
  const _AppCard({required this.def, required this.onTap, this.label});
  final _VerticalDef def;
  final VoidCallback? onTap;
  final String? label;
  @override
  Widget build(BuildContext context) {
    final photo = switch (def.key) {
      AppType.microlending => const Rect.fromLTWH(454, 410, 411, 260),
      AppType.autofinance => const Rect.fromLTWH(451, 707, 413, 256),
      AppType.goldloan => const Rect.fromLTWH(455, 1001, 409, 256),
      _ => null,
    };
    final accent = def.color;
    final edge = Color.lerp(accent, Colors.white, .45)!;
    return Material(
      color: _kPortalMid,
      clipBehavior: Clip.antiAlias,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(19),
        side: BorderSide(color: edge, width: 1.2),
      ),
      child: Stack(
        fit: StackFit.expand,
        children: [
          DecoratedBox(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: [
                  accent.withAlpha(200),
                  accent.withAlpha(42),
                  _kPortalTop,
                  accent,
                ],
                stops: const [
                  0,
                  .28,
                  .57,
                  1,
                ],
              ),
            ),
          ),
          Align(
            alignment: Alignment.centerRight,
            child: FractionallySizedBox(
              widthFactor: .52,
              heightFactor: 1,
              child: photo == null
                  ? Icon(def.icon, color: edge, size: 72)
                  : ClipPath(
                      clipper: const _PhotoCurve(),
                      child: ColoredBox(
                        color: edge,
                        child: Padding(
                          padding: const EdgeInsets.only(left: 5),
                          child: ClipPath(
                            clipper: const _PhotoCurve(),
                            child: _ArtWindow(
                              photo,
                              key: ValueKey(
                                'portal-art-${def.key}',
                              ),
                            ),
                          ),
                        ),
                      ),
                    ),
            ),
          ),
          LayoutBuilder(
            builder: (context, box) {
              final compact = box.maxWidth < 400;
              return Align(
                alignment: Alignment.centerLeft,
                child: SizedBox(
                  width: box.maxWidth * .56,
                  child: Padding(
                    padding: EdgeInsets.only(left: compact ? 14 : 24, right: 6),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        FittedBox(
                          fit: BoxFit.scaleDown,
                          child: Text(
                            def.title,
                            style: AppTypography.sectionTitle.copyWith(
                              color: Colors.white,
                              fontSize: (box.maxWidth * .052).clamp(19.0, 36.0),
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ),
                        const SizedBox(height: 7),
                        Flexible(
                          child: Text(
                            def.description,
                            maxLines: compact ? 5 : 4,
                            overflow: TextOverflow.ellipsis,
                            style: AppTypography.body.copyWith(
                              color: Colors.white,
                              fontSize: (box.maxWidth * .029).clamp(12.0, 21.0),
                              height: 1.22,
                            ),
                          ),
                        ),
                        const SizedBox(height: 9),
                        if (label != null)
                          FittedBox(
                              fit: BoxFit.scaleDown,
                              child: DecoratedBox(
                                decoration: BoxDecoration(
                                    color: Colors.white,
                                    borderRadius: BorderRadius.circular(22)),
                                child: Padding(
                                    padding: const EdgeInsets.symmetric(
                                        horizontal: 12, vertical: 7),
                                    child: Text(label!,
                                        style: AppTypography.body.copyWith(
                                            color: _kPortalTop,
                                            fontWeight: FontWeight.w800))),
                              ))
                        else
                          CircleAvatar(
                            radius: compact ? 14 : 18,
                            backgroundColor: Color.lerp(accent, _lavender, .4)!
                                .withAlpha(175),
                            child: const Icon(
                              Icons.chevron_right_rounded,
                              color: Colors.white,
                            ),
                          ),
                      ],
                    ),
                  ),
                ),
              );
            },
          ),
          Semantics(
            label: def.title,
            button: true,
            child: Material(
              color: Colors.transparent,
              child: InkWell(onTap: onTap),
            ),
          ),
        ],
      ),
    );
  }
}

class _EmptyApps extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 28),
      decoration: BoxDecoration(
        color: _kGlass,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: _kGlassBorder),
      ),
      child: Column(
        children: [
          const Icon(Icons.apps_rounded, color: _kWhite70, size: 36),
          const SizedBox(height: 10),
          Text(
            'No application access assigned',
            textAlign: TextAlign.center,
            style: AppTypography.sectionTitle.copyWith(color: Colors.white),
          ),
          const SizedBox(height: 8),
          Text(
            'Ask an administrator to assign this user to an active branch and module.',
            textAlign: TextAlign.center,
            style: AppTypography.caption.copyWith(color: _kWhite50),
          ),
        ],
      ),
    );
  }
}

class _Section extends StatelessWidget {
  const _Section({required this.title, required this.children});
  final String title;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 32, 20, 0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Text(
              title,
              style: AppTypography.sectionTitle.copyWith(
                color: Colors.white,
                fontSize: 21,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
          const SizedBox(height: 8),
          LayoutBuilder(
            builder: (context, box) {
              if (box.maxWidth < 288) {
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    for (final item in children)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: item,
                      ),
                  ],
                );
              }
              return IntrinsicHeight(
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    for (var i = 0; i < children.length; i++) ...[
                      if (i > 0) const SizedBox(width: 10),
                      Expanded(child: children[i]),
                    ],
                  ],
                ),
              );
            },
          ),
        ],
      ),
    );
  }
}

class _ActionTile extends StatelessWidget {
  const _ActionTile({
    required this.icon,
    required this.color,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });
  final IconData icon;
  final Color color;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      hint: subtitle,
      button: true,
      child: Material(
        color: _kGlass,
        clipBehavior: Clip.antiAlias,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(15),
          side: BorderSide(color: _lavender.withAlpha(130)),
        ),
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 13),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Container(
                  width: 42,
                  height: 42,
                  decoration: BoxDecoration(
                    gradient: LinearGradient(
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                      colors: [
                        Color.lerp(color, Colors.white, .35)!,
                        color,
                        Color.lerp(color, _kPortalBottom, .45)!,
                      ],
                    ),
                    borderRadius: BorderRadius.circular(13),
                    border: Border.all(color: _kGlassBorder),
                    boxShadow: [
                      BoxShadow(
                        color: color.withAlpha(65),
                        blurRadius: 14,
                      ),
                    ],
                  ),
                  child: Icon(icon, color: Colors.white, size: 26),
                ),
                const SizedBox(height: 9),
                Text(
                  title,
                  textAlign: TextAlign.center,
                  style: AppTypography.body.copyWith(
                    fontSize: MediaQuery.sizeOf(context).width < 410 ? 12 : 14,
                    height: 1.17,
                    fontWeight: FontWeight.w700,
                    color: Colors.white,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
