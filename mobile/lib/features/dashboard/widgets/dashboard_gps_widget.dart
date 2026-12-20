import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:latlong2/latlong.dart' hide Path;
import 'package:url_launcher/url_launcher.dart';

import 'package:zolofund/core/auth/auth_controller.dart';
import 'package:zolofund/core/gps/gps_service.dart';
import 'package:zolofund/data/repositories/dashboard_repository.dart';
import 'package:zolofund/core/currency/currency_controller.dart';
import 'package:zolofund/core/l10n/language_controller.dart';
import 'package:zolofund/core/network/authed_image.dart';
import 'package:zolofund/core/theme/app_colors.dart';
import 'package:zolofund/core/theme/app_tokens.dart';
import 'package:zolofund/core/theme/app_typography.dart';
import 'package:zolofund/data/models/agent_location.dart';
import 'package:zolofund/data/models/collection_entry.dart';
import 'package:zolofund/data/models/user.dart';
import 'package:zolofund/data/services/customer_service.dart';
import 'package:zolofund/features/admin/tracking/tracking_provider.dart';
import 'package:zolofund/features/billing/widgets/plan_upgrade_sheet.dart';
import 'package:zolofund/features/collection/collection_screen.dart';
import 'package:zolofund/features/collection/quick_collect_sheet.dart';
import 'package:zolofund/features/onboarding/location_permission_overlay.dart';
import 'package:zolofund/shared/widgets/osm_attribution.dart';

// ── Map pin data ──────────────────────────────────────────────────────────────

enum PinType { agent, customer }

class MapPin {
  const MapPin({
    required this.point,
    required this.label,
    required this.subtitle,
    required this.color,
    required this.icon,
    required this.type,
    this.phone,
    this.navRoute,
    this.agentLocation,
    this.customerId,
    this.customerCode,
    this.customerPhoto,
    this.dueAmount = 0,
    this.collectedAmount = 0,
    this.outstanding = 0,
    this.isPaid = false,
    this.isOverdue = false,
    this.routeName,
    this.loanId,
    this.instalmentId,
    this.collectionRow,
    this.customerRows,
  });

  final LatLng point;
  final String label;
  final String subtitle;
  final Color color;
  final IconData icon;
  final PinType type;
  final String? phone;
  final String? navRoute;
  final AgentLocation? agentLocation;
  final String? customerId;
  final String? customerCode;
  final String? customerPhoto;
  final double dueAmount;
  final double collectedAmount;
  final double outstanding;
  final bool isPaid;
  final bool isOverdue;
  final String? routeName;
  final String? loanId;
  final String? instalmentId;
  final CollectionRow? collectionRow;
  final List<CollectionRow>? customerRows;
}

final mapPinsProvider = FutureProvider<List<MapPin>>((ref) async {
  final pins = <MapPin>[];
  // Re-run on a session or role change, not on every profile refresh.
  ref.watch(dashboardScopeKeyProvider);
  final isAgent = ref.watch(
    authControllerProvider.select((s) => s.user?.role == UserRole.agent),
  );
  final seenCustomerIds = <String>{};

  // 1. Agent live locations (admin/superadmin only)
  if (!isAgent) {
    try {
      final agents = await ref.read(liveAgentLocationsProvider.future);
      for (final a in agents) {
        if (!a.hasLocation) continue;
        pins.add(
          MapPin(
            point: LatLng(a.lat!, a.lng!),
            label: a.agentName,
            subtitle: a.online ? 'Online on field' : 'Offline',
            color: a.online ? const Color(0xFF10B981) : AppColors.textLight,
            icon: Icons.person_pin_circle_rounded,
            type: PinType.agent,
            phone: a.agentPhone,
            navRoute: '/tracking',
            agentLocation: a,
          ),
        );
      }
    } catch (_) {}
  }

  // 2. Load today's collection customers (authoritative real-time dues, collections, photos & GPS)
  try {
    final rows = await ref.watch(collectionTodayProvider.future);
    final grouped = <String, List<CollectionRow>>{};
    for (final r in rows) {
      if (r.lat != null && r.lng != null) {
        grouped.putIfAbsent(r.customerId, () => []).add(r);
      }
    }

    for (final entry in grouped.entries) {
      final customerRows = entry.value;
      final primary = customerRows.first;
      final totalDue =
          customerRows.fold<double>(0, (sum, r) => sum + r.dueAmount);
      final totalCollected =
          customerRows.fold<double>(0, (sum, r) => sum + r.receivedAmount);
      final totalOutstanding =
          customerRows.fold<double>(0, (sum, r) => sum + r.outstanding);
      final isPaid = customerRows.every((r) => r.isResolved);
      final isOverdue =
          customerRows.any((r) => r.isOverdueBucket && !r.isResolved);

      final statusColor = isPaid
          ? const Color(0xFF10B981)
          : isOverdue
              ? const Color(0xFFEF4444)
              : const Color(0xFFF59E0B);

      seenCustomerIds.add(primary.customerId);

      pins.add(
        MapPin(
          point: LatLng(primary.lat!, primary.lng!),
          label: primary.customerName,
          subtitle: isPaid
              ? 'Paid today'
              : isOverdue
                  ? 'Overdue'
                  : 'Due today',
          color: statusColor,
          icon: Icons.location_on_rounded,
          type: PinType.customer,
          phone: primary.customerPhone,
          navRoute: '/customers/${primary.customerId}',
          customerId: primary.customerId,
          customerCode: primary.customerCode,
          customerPhoto: primary.customerPhoto,
          dueAmount: totalDue,
          collectedAmount: totalCollected,
          outstanding: totalOutstanding,
          isPaid: isPaid,
          isOverdue: isOverdue,
          routeName: primary.routeName,
          loanId: primary.loanId,
          instalmentId: primary.instalmentId,
          collectionRow: primary,
          customerRows: customerRows,
        ),
      );
    }
  } catch (_) {}

  // 3. Augment with remaining geotagged customers who have active loans
  try {
    final customers = await ref.read(customerServiceProvider).list(
      limit: 100,
      hasActiveLoan: true,
    );
    for (final c in customers) {
      if (seenCustomerIds.contains(c.id)) continue;
      if (!c.hasActiveLoan) continue;

      LatLng? pt;
      String? pointLabel;
      if (c.lat != null && c.lng != null) {
        pt = LatLng(c.lat!, c.lng!);
        pointLabel = c.address ?? 'Registered address';
      } else {
        for (final cp in c.collectionPoints) {
          if (cp.latitude != null && cp.longitude != null) {
            pt = LatLng(cp.latitude!, cp.longitude!);
            pointLabel = cp.isPrimary ? '${cp.name} · Primary' : cp.name;
            break;
          }
        }
      }

      if (pt == null) continue;
      seenCustomerIds.add(c.id);

      pins.add(
        MapPin(
          point: pt,
          label: c.name,
          subtitle: pointLabel ?? c.name,
          color: AppColors.primary,
          icon: Icons.location_on_rounded,
          type: PinType.customer,
          phone: c.phone,
          navRoute: '/customers/${c.id}',
          customerId: c.id,
          customerCode: c.customerCode,
          customerPhoto: c.photoUrl,
          dueAmount: 0,
          collectedAmount: 0,
          outstanding: c.activeLoanPrincipal,
          isPaid: false,
          isOverdue: false,
          routeName: c.routeName,
        ),
      );
    }
  } catch (_) {}

  return pins;
});

// ── Header Badge (near Up Next) ───────────────────────────────────────────────

class GpsHeaderBadge extends ConsumerWidget {
  const GpsHeaderBadge({
    super.key,
    required this.isSubscribed,
    required this.onTapSubscribe,
  });

  final bool isSubscribed;
  final VoidCallback onTapSubscribe;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final isAgent = ref.watch(authControllerProvider).user?.role == UserRole.agent;

    if (isSubscribed) {
      if (isAgent) {
        return GestureDetector(
          onTap: () => context.push('/tracking'),
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
            decoration: BoxDecoration(
              color: AppColors.successBg,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: AppColors.success.withAlpha(80)),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Container(
                  width: 6,
                  height: 6,
                  decoration: const BoxDecoration(
                    color: AppColors.success,
                    shape: BoxShape.circle,
                  ),
                ),
                const SizedBox(width: 4),
                const Icon(Icons.location_on_rounded, size: 12, color: AppColors.success),
                const SizedBox(width: 4),
                Text(
                  'CUSTOMER GPS',
                  style: AppTypography.extraTiny.copyWith(
                    color: AppColors.success,
                    fontWeight: FontWeight.w800,
                    letterSpacing: 0.5,
                  ),
                ),
              ],
            ),
          ),
        );
      }

      return GestureDetector(
        onTap: () => context.push('/tracking'),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
          decoration: BoxDecoration(
            color: AppColors.successBg,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: AppColors.success.withAlpha(80)),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 6,
                height: 6,
                decoration: const BoxDecoration(
                  color: AppColors.success,
                  shape: BoxShape.circle,
                ),
              ),
              const SizedBox(width: 4),
              const Icon(Icons.gps_fixed_rounded, size: 12, color: AppColors.success),
              const SizedBox(width: 4),
              Text(
                'LIVE GPS',
                style: AppTypography.extraTiny.copyWith(
                  color: AppColors.success,
                  fontWeight: FontWeight.w800,
                  letterSpacing: 0.5,
                ),
              ),
            ],
          ),
        ),
      );
    }

    if (isAgent) return const SizedBox.shrink();

    return GestureDetector(
      onTap: onTapSubscribe,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
        decoration: BoxDecoration(
          color: AppColors.surface,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: AppColors.border),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withAlpha(8),
              blurRadius: 3,
              offset: const Offset(0, 1),
            ),
          ],
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(Icons.gps_fixed_rounded, size: 12, color: AppColors.textLight),
            const SizedBox(width: 4),
            Text(
              'GPS',
              style: AppTypography.extraTiny.copyWith(
                color: AppColors.textSecondary,
                fontWeight: FontWeight.w700,
                letterSpacing: 0.5,
              ),
            ),
            const SizedBox(width: 4),
            const Icon(Icons.lock_rounded, size: 11, color: AppColors.warning),
          ],
        ),
      ),
    );
  }
}

// ── Dashboard GPS Section ─────────────────────────────────────────────────────

class DashboardGpsWidget extends ConsumerStatefulWidget {
  const DashboardGpsWidget({
    super.key,
    required this.isSubscribed,
    required this.onTapSubscribe,
  });

  final bool isSubscribed;
  final VoidCallback onTapSubscribe;

  @override
  ConsumerState<DashboardGpsWidget> createState() => _DashboardGpsWidgetState();
}

class _DashboardGpsWidgetState extends ConsumerState<DashboardGpsWidget>
    with SingleTickerProviderStateMixin, WidgetsBindingObserver {
  // 'all' | 'agents' | 'customers'
  String _pinFilter = 'all';
  final MapController _mapController = MapController();
  late final AnimationController _pulseController;
  int? _lastPinCount;
  bool _hadAgentPoint = false;
  bool _cameraFitted = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _pulseController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1700),
    )..repeat();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      ref.invalidate(gpsStatusProvider);
      ref.invalidate(devicePositionProvider);
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _pulseController.dispose();
    _mapController.dispose();
    super.dispose();
  }

  void _checkCameraFit(List<MapPin> pins, LatLng? agentPoint) {
    final hasAgentPoint = agentPoint != null;
    if (pins.isEmpty && !hasAgentPoint) return;
    if (_cameraFitted &&
        _lastPinCount == pins.length &&
        _hadAgentPoint == hasAgentPoint) {
      return;
    }
    _lastPinCount = pins.length;
    _hadAgentPoint = hasAgentPoint;
    _cameraFitted = true;
    final center = _calcCenter(pins, agentPoint: agentPoint);
    final zoom = _calcZoom(pins, agentPoint: agentPoint);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      try {
        _mapController.move(center, zoom);
      } catch (_) {}
    });
  }

  Future<void> _activateOrFocusGps(T t) async {
    final gps = ref.read(gpsServiceProvider);
    final status = await gps.checkGpsStatus();
    if (!status.serviceEnabled) {
      await gps.openLocationSettings();
      if (!mounted) return;
      ref.invalidate(gpsStatusProvider);
      ref.invalidate(devicePositionProvider);
      return;
    }
    if (!status.isFullyEnabled) {
      final ok = await gps.ensurePermission();
      if (!mounted) return;
      ref.invalidate(gpsStatusProvider);
      ref.invalidate(devicePositionProvider);
      if (!ok) return;
    }
    final pos = await gps.passiveCurrentOrLastKnown(
      timeout: const Duration(seconds: 5),
    );
    if (!mounted) return;
    if (pos != null) {
      ref.invalidate(devicePositionProvider);
      _mapController.move(LatLng(pos.latitude, pos.longitude), 15.5);
    } else {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(t.x('map.gps_needed_hint'))),
      );
    }
  }

  Future<void> _upgradeToAlwaysGps(T t) async {
    final status = await ref.read(gpsServiceProvider).checkGpsStatus();
    if (!mounted) return;
    if (!status.isFullyEnabled) {
      await _activateOrFocusGps(t);
      return;
    }
    if (status.permission == LocationPermission.always) {
      ref.invalidate(gpsStatusProvider);
      return;
    }
    final proceed = await confirmBackgroundLocationDisclosure(context, t: t);
    if (!proceed || !mounted) return;
    await ref.read(gpsServiceProvider).requestAlwaysPermission();
    if (mounted) {
      ref.invalidate(gpsStatusProvider);
      ref.invalidate(devicePositionProvider);
    }
  }

  @override
  Widget build(BuildContext context) {
    final isAgent = ref.watch(authControllerProvider).user?.role == UserRole.agent;
    final pinsAsync = ref.watch(mapPinsProvider);
    final devicePos = ref.watch(devicePositionProvider).valueOrNull;
    final gpsStatus = ref.watch(gpsStatusProvider).valueOrNull;
    final agentPoint =
        devicePos != null ? LatLng(devicePos.latitude, devicePos.longitude) : null;
    // Agents must not call /gps/live (server returns 403 for non-admin roles).
    final agentsAsync = isAgent
        ? const AsyncValue<List<AgentLocation>>.data([])
        : ref.watch(liveAgentLocationsProvider);
    final fmt = ref.watch(currencyFmtProvider);
    final t = T.of(ref);

    final isAlways = gpsStatus?.permission == LocationPermission.always;
    final hasGps = agentPoint != null;
    final accuracyText =
        devicePos != null ? '±${devicePos.accuracy.round()}m' : null;

    return Container(
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: AppColors.border),
        boxShadow: AppTokens.shadow,
      ),
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (!widget.isSubscribed && !isAgent)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: InkWell(
                onTap: widget.onTapSubscribe,
                borderRadius: BorderRadius.circular(10),
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
                  decoration: BoxDecoration(
                    color: AppColors.primaryLight,
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: AppColors.primary.withAlpha(40)),
                  ),
                  child: Row(
                    children: [
                      Icon(Icons.gps_fixed_rounded, size: 15, color: AppColors.primary),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          'Showing customer collection map. Tap to unlock Live Agent Radar.',
                          style: AppTypography.extraTiny.copyWith(
                            color: AppColors.primaryDark,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                      Icon(Icons.chevron_right, size: 15, color: AppColors.primary),
                    ],
                  ),
                ),
              ),
            ),
          // ── Header: Title + Live Radar Badge + View Full Map ─────────
          Row(
            children: [
              Container(
                width: 36,
                height: 36,
                decoration: BoxDecoration(
                  color: (isAgent
                          ? (hasGps ? const Color(0xFF2563EB) : AppColors.warning)
                          : const Color(0xFF10B981))
                      .withAlpha(24),
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(
                    color: (isAgent
                            ? (hasGps
                                ? const Color(0xFF2563EB)
                                : AppColors.warning)
                            : const Color(0xFF10B981))
                        .withAlpha(60),
                  ),
                ),
                child: Center(
                  child: Icon(
                    isAgent
                        ? (hasGps
                            ? Icons.my_location_rounded
                            : Icons.location_searching_rounded)
                        : Icons.radar_rounded,
                    color: isAgent
                        ? (hasGps ? const Color(0xFF2563EB) : AppColors.warning)
                        : const Color(0xFF10B981),
                    size: 20,
                  ),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Flexible(
                          child: Text(
                            isAgent
                                ? t.x('map.live_field_gps')
                                : widget.isSubscribed
                                    ? 'LIVE AGENT RADAR'
                                    : 'CUSTOMER COLLECTION MAP',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: AppTypography.caption.copyWith(
                              fontWeight: FontWeight.w800,
                              letterSpacing: 0.6,
                              color: AppColors.textPrimary,
                            ),
                          ),
                        ),
                        const SizedBox(width: 6),
                        if (!isAgent && widget.isSubscribed)
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 6,
                              vertical: 2,
                            ),
                            decoration: BoxDecoration(
                              color: const Color(0xFF10B981).withAlpha(25),
                              borderRadius: BorderRadius.circular(6),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Container(
                                  width: 6,
                                  height: 6,
                                  decoration: const BoxDecoration(
                                    color: Color(0xFF10B981),
                                    shape: BoxShape.circle,
                                  ),
                                ),
                                const SizedBox(width: 4),
                                Text(
                                  'LIVE',
                                  style: AppTypography.extraTiny.copyWith(
                                    color: const Color(0xFF10B981),
                                    fontWeight: FontWeight.w800,
                                    fontSize: 8.5,
                                  ),
                                ),
                              ],
                            ),
                          )
                        else if (isAgent)
                          GestureDetector(
                            onTap: () => _activateOrFocusGps(t),
                            child: Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 6,
                                vertical: 2,
                              ),
                              decoration: BoxDecoration(
                                color: (hasGps
                                        ? const Color(0xFF10B981)
                                        : AppColors.warning)
                                    .withAlpha(25),
                                borderRadius: BorderRadius.circular(6),
                              ),
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Container(
                                    width: 6,
                                    height: 6,
                                    decoration: BoxDecoration(
                                      color: hasGps
                                          ? const Color(0xFF10B981)
                                          : AppColors.warning,
                                      shape: BoxShape.circle,
                                    ),
                                  ),
                                  const SizedBox(width: 4),
                                  Text(
                                    hasGps
                                        ? (accuracyText ?? t.x('map.gps_active'))
                                        : t.x('map.gps_off'),
                                    style: AppTypography.extraTiny.copyWith(
                                      color: hasGps
                                          ? const Color(0xFF10B981)
                                          : AppColors.warning,
                                      fontWeight: FontWeight.w800,
                                      fontSize: 8.5,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                      ],
                    ),
                    const SizedBox(height: 2),
                    Text(
                      isAgent
                          ? t.x('map.live_field_sub')
                          : 'Real-time fleet tracking & verified field visits',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: AppTypography.extraTiny.copyWith(
                        color: AppColors.textSecondary,
                        fontSize: 10.5,
                      ),
                    ),
                  ],
                ),
              ),
              InkWell(
                onTap: () => context.push('/tracking'),
                borderRadius: BorderRadius.circular(8),
                child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
                    decoration: BoxDecoration(
                      color: AppColors.primaryLight,
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          'Full Map',
                          style: AppTypography.extraTiny.copyWith(
                            color: AppColors.primary,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        const SizedBox(width: 2),
                        Icon(
                          Icons.open_in_new_rounded,
                          size: 11,
                          color: AppColors.primary,
                        ),
                      ],
                    ),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 12),

          // ── Agent Live Field Telemetry KPI Strip ────────────────────
          if (isAgent)
            pinsAsync.when(
              loading: () => const SizedBox.shrink(),
              error: (_, __) => const SizedBox.shrink(),
              data: (allPins) {
                final customerPins =
                    allPins.where((p) => p.type == PinType.customer).toList();
                int nearbyCount = 0;
                MapPin? nearestPin;
                double? nearestMeters;
                if (agentPoint != null) {
                  for (final p in customerPins) {
                    final d = GpsGeo.distanceMeters(
                      agentPoint.latitude,
                      agentPoint.longitude,
                      p.point.latitude,
                      p.point.longitude,
                    );
                    if (d <= 2000) nearbyCount++;
                    if (!p.isPaid && (nearestMeters == null || d < nearestMeters)) {
                      nearestMeters = d;
                      nearestPin = p;
                    }
                  }
                }
                return Padding(
                  padding: const EdgeInsets.only(bottom: 12),
                  child: Row(
                    children: [
                      Expanded(
                        child: GestureDetector(
                          onTap: () => isAlways
                              ? _activateOrFocusGps(t)
                              : _upgradeToAlwaysGps(t),
                          child: _GpsKpiTile(
                            icon: isAlways
                                ? Icons.verified_user_outlined
                                : Icons.gps_fixed_rounded,
                            iconColor: isAlways
                                ? const Color(0xFF10B981)
                                : (hasGps
                                    ? const Color(0xFF2563EB)
                                    : AppColors.warning),
                            label: 'GPS LOCK',
                            value: hasGps
                                ? (accuracyText ?? t.x('map.gps_active'))
                                : t.x('map.gps_off'),
                            sub: isAlways
                                ? t.x('map.gps_bg_on')
                                : (hasGps
                                    ? t.x('map.gps_fg_only')
                                    : t.x('map.enable_gps')),
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: _GpsKpiTile(
                          icon: Icons.radar_rounded,
                          iconColor: AppColors.primary,
                          label: 'NEARBY (<2KM)',
                          value: '$nearbyCount ${t.x('map.tour_stops')}',
                          sub: '${customerPins.length} geotagged',
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: GestureDetector(
                          onTap: nearestPin != null
                              ? () {
                                  _mapController.move(nearestPin!.point, 15.5);
                                  _showPinSheet(
                                    context,
                                    ref,
                                    t,
                                    nearestPin,
                                    fmt,
                                  );
                                }
                              : () => context.push('/tracking'),
                          child: _GpsKpiTile(
                            icon: Icons.near_me_rounded,
                            iconColor: const Color(0xFF2563EB),
                            label: t.x('map.nearest_stop').toUpperCase(),
                            value: nearestMeters != null
                                ? GpsGeo.formatDistance(nearestMeters)
                                : '—',
                            sub: nearestPin != null
                                ? '${GpsGeo.formatEta(nearestMeters)} · ${nearestPin.label}'
                                : t.x('map.geotag_customer'),
                          ),
                        ),
                      ),
                    ],
                  ),
                );
              },
            ),

          // ── Real-time Fleet Performance KPI Strip ────────────────────
          if (!isAgent)
            agentsAsync.when(
            loading: () => const SizedBox.shrink(),
            error: (_, __) => const SizedBox.shrink(),
            data: (agents) {
              final onlineCount = agents.where((a) => a.online).length;
              final totalCollected =
                  agents.fold<double>(0, (s, a) => s + a.todayCollected);
              final totalStops =
                  agents.fold<int>(0, (s, a) => s + a.todayEntries);

              return Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: Row(
                  children: [
                    Expanded(
                      child: _GpsKpiTile(
                        icon: Icons.people_alt_outlined,
                        iconColor: const Color(0xFF10B981),
                        label: 'AGENTS ON FIELD',
                        value: '$onlineCount / ${agents.length}',
                        sub: '$onlineCount active now',
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: _GpsKpiTile(
                        icon: Icons.payments_outlined,
                        iconColor: const Color(0xFF3B82F6),
                        label: 'FIELD COLLECTED',
                        value: fmt.format(totalCollected),
                        sub: '$totalStops stamped',
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: _GpsKpiTile(
                        icon: Icons.pin_drop_outlined,
                        iconColor: const Color(0xFF8B5CF6),
                        label: 'VERIFIED STOPS',
                        value: '$totalStops visits',
                        sub: 'GPS geotagged',
                      ),
                    ),
                  ],
                ),
              );
            },
          ),

          // ── Map Filter Chips (All, Agents, Customers) ────────────────
          if (!isAgent)
            pinsAsync.when(
              loading: () => const SizedBox.shrink(),
              error: (_, __) => const SizedBox.shrink(),
              data: (pins) {
                final agentCount = pins.where((p) => p.type == PinType.agent).length;
                final custCount = pins.where((p) => p.type == PinType.customer).length;

                return Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: Row(
                    children: [
                      _FilterChip(
                        label: 'All (${pins.length})',
                        isSelected: _pinFilter == 'all',
                        onTap: () => setState(() => _pinFilter = 'all'),
                      ),
                      const SizedBox(width: 6),
                      _FilterChip(
                        label: 'Agents ($agentCount)',
                        isSelected: _pinFilter == 'agents',
                        activeColor: const Color(0xFF10B981),
                        onTap: () => setState(() => _pinFilter = 'agents'),
                      ),
                      const SizedBox(width: 6),
                      _FilterChip(
                        label: 'Customers ($custCount)',
                        isSelected: _pinFilter == 'customers',
                        activeColor: AppColors.primary,
                        onTap: () => setState(() => _pinFilter = 'customers'),
                      ),
                    ],
                  ),
                );
              },
            ),

          // ── Interactive Map Section ──────────────────────────────────
          ClipRRect(
            borderRadius: BorderRadius.circular(14),
            child: SizedBox(
              height: 210,
              child: pinsAsync.when(
                loading: () => Container(
                  color: AppColors.background,
                  child: const Center(
                    child: CircularProgressIndicator(strokeWidth: 2),
                  ),
                ),
                error: (_, __) => Container(
                  color: AppColors.background,
                  alignment: Alignment.center,
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(Icons.map_outlined, color: AppColors.textLight, size: 28),
                      const SizedBox(height: 6),
                      Text('Map unavailable', style: AppTypography.caption),
                    ],
                  ),
                ),
                data: (allPins) {
                  final filteredPins = allPins.where((p) {
                    if (isAgent) return p.type == PinType.customer;
                    if (_pinFilter == 'agents') return p.type == PinType.agent;
                    if (_pinFilter == 'customers') return p.type == PinType.customer;
                    return true;
                  }).toList();

                  _checkCameraFit(filteredPins, agentPoint);

                  final center = _calcCenter(filteredPins, agentPoint: agentPoint);
                  final zoom = _calcZoom(filteredPins, agentPoint: agentPoint);

                  return Stack(
                    children: [
                      FlutterMap(
                        mapController: _mapController,
                        options: MapOptions(
                          initialCenter: center,
                          initialZoom: zoom,
                        ),
                        children: [
                          TileLayer(
                            urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                            userAgentPackageName: 'com.zolofund.app',
                            panBuffer: 2,
                            keepBuffer: 3,
                          ),
                          const OsmAttribution(),
                          if (agentPoint != null)
                            CircleLayer(
                              circles: [
                                CircleMarker(
                                  point: agentPoint,
                                  radius: 1000,
                                  useRadiusInMeter: true,
                                  color: const Color(0xFF2563EB).withAlpha(14),
                                  borderColor:
                                      const Color(0xFF2563EB).withAlpha(65),
                                  borderStrokeWidth: 1,
                                ),
                                CircleMarker(
                                  point: agentPoint,
                                  radius: (devicePos?.accuracy ?? 35)
                                      .clamp(18, 250)
                                      .toDouble(),
                                  useRadiusInMeter: true,
                                  color: const Color(0xFF2563EB).withAlpha(28),
                                  borderColor:
                                      const Color(0xFF2563EB).withAlpha(110),
                                  borderStrokeWidth: 1.2,
                                ),
                              ],
                            ),
                          MarkerLayer(
                            markers: [
                              for (final pin in filteredPins)
                                Marker(
                                  point: pin.point,
                                  width: pin.type == PinType.agent ? 38 : 58,
                                  height: pin.type == PinType.agent ? 38 : 66,
                                  alignment: Alignment.topCenter,
                                  child: GestureDetector(
                                    onTap: () =>
                                        _showPinSheet(context, ref, t, pin, fmt),
                                    child: pin.type == PinType.agent
                                        ? _AgentMapMarker(pin: pin)
                                        : _CustomerPhotoMapMarker(pin: pin, fmt: fmt),
                                  ),
                                ),
                              if (agentPoint != null)
                                Marker(
                                  point: agentPoint,
                                  width: 64,
                                  height: 64,
                                  alignment: Alignment.center,
                                  child: GestureDetector(
                                    onTap: () => _showSelfGpsSheet(
                                      context,
                                      t,
                                      agentPoint,
                                      devicePos,
                                      isAlways,
                                    ),
                                    child: _SelfGpsMarker(
                                      pulse: _pulseController,
                                      heading: devicePos?.heading,
                                      label: t.x('map.you_are_here'),
                                    ),
                                  ),
                                ),
                            ],
                          ),
                        ],
                      ),

                      // Re-center floating button (centers on live GPS or pins)
                      Positioned(
                        bottom: 8,
                        right: 8,
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            if (agentPoint != null && filteredPins.isNotEmpty) ...[
                              FloatingActionButton.small(
                                heroTag: 'gps_fit_all_btn',
                                backgroundColor: AppColors.surface,
                                foregroundColor: AppColors.textPrimary,
                                elevation: 2,
                                onPressed: () => _mapController.move(
                                  _calcCenter(filteredPins, agentPoint: agentPoint),
                                  _calcZoom(filteredPins, agentPoint: agentPoint),
                                ),
                                child: const Icon(Icons.crop_free_rounded, size: 17),
                              ),
                              const SizedBox(width: 6),
                            ],
                            FloatingActionButton.small(
                              heroTag: 'gps_recenter_btn',
                              backgroundColor: agentPoint != null
                                  ? const Color(0xFF2563EB)
                                  : AppColors.surface,
                              foregroundColor: agentPoint != null
                                  ? Colors.white
                                  : AppColors.textPrimary,
                              elevation: 2,
                              onPressed: () => _activateOrFocusGps(t),
                              child: const Icon(Icons.my_location_rounded, size: 18),
                            ),
                          ],
                        ),
                      ),

                      // Full map expand floating button
                      Positioned(
                        top: 8,
                        right: 8,
                        child: GestureDetector(
                          onTap: () => context.push('/tracking'),
                          child: Container(
                            padding: const EdgeInsets.all(7),
                            decoration: BoxDecoration(
                              color: AppColors.surface,
                              borderRadius: BorderRadius.circular(8),
                              boxShadow: AppTokens.shadow,
                            ),
                            child: Icon(
                              Icons.fullscreen_rounded,
                              size: 18,
                              color: AppColors.textPrimary,
                            ),
                          ),
                        ),
                      ),

                      // Non-blocking bottom status chip when agent GPS is active but 0 customer pins exist
                      if (filteredPins.isEmpty && agentPoint != null)
                        Positioned(
                          left: 8,
                          bottom: 10,
                          right: 62,
                          child: GestureDetector(
                            onTap: () => context.push('/tracking'),
                            child: Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 10,
                                vertical: 7,
                              ),
                              decoration: BoxDecoration(
                                color: AppColors.surface.withAlpha(242),
                                borderRadius: BorderRadius.circular(12),
                                border: Border.all(color: AppColors.border),
                                boxShadow: AppTokens.shadow,
                              ),
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  const Icon(
                                    Icons.my_location_rounded,
                                    size: 14,
                                    color: Color(0xFF2563EB),
                                  ),
                                  const SizedBox(width: 6),
                                  Expanded(
                                    child: Text(
                                      t.x('map.no_customer_pins_you'),
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: AppTypography.extraTiny.copyWith(
                                        color: AppColors.textPrimary,
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                  ),
                                  const SizedBox(width: 6),
                                  Text(
                                    t.x('map.geotag_customer'),
                                    style: AppTypography.extraTiny.copyWith(
                                      color: AppColors.primary,
                                      fontWeight: FontWeight.w800,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        )
                      // Empty overlay ONLY if neither customer pins nor GPS location is available
                      else if (filteredPins.isEmpty)
                        Positioned.fill(
                          child: Container(
                            color: Colors.black38,
                            alignment: Alignment.center,
                            padding: const EdgeInsets.symmetric(horizontal: 20),
                            child: Column(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                const Icon(
                                  Icons.location_off_outlined,
                                  color: Colors.white,
                                  size: 26,
                                ),
                                const SizedBox(height: 6),
                                Text(
                                  t.x('map.gps_needed_hint'),
                                  textAlign: TextAlign.center,
                                  style: AppTypography.caption.copyWith(
                                    color: Colors.white,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                                const SizedBox(height: 10),
                                FilledButton.icon(
                                  onPressed: () => _activateOrFocusGps(t),
                                  icon: const Icon(Icons.gps_fixed_rounded, size: 15),
                                  label: Text(t.x('map.enable_gps')),
                                  style: FilledButton.styleFrom(
                                    backgroundColor: const Color(0xFF2563EB),
                                    foregroundColor: Colors.white,
                                    visualDensity: VisualDensity.compact,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                    ],
                  );
                },
              ),
            ),
          ),

          // ── Agent Nearby Customers Strip (Sorted by GPS distance) ─────
          if (isAgent)
            pinsAsync.when(
              loading: () => const SizedBox.shrink(),
              error: (_, __) => const SizedBox.shrink(),
              data: (allPins) {
                final custPins = allPins
                    .where((p) => p.type == PinType.customer)
                    .toList();
                if (custPins.isEmpty) {
                  return Padding(
                    padding: const EdgeInsets.only(top: 10),
                    child: InkWell(
                      onTap: () => context.push('/tracking'),
                      borderRadius: BorderRadius.circular(12),
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 12,
                          vertical: 9,
                        ),
                        decoration: BoxDecoration(
                          color: AppColors.background,
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(color: AppColors.border),
                        ),
                        child: Row(
                          children: [
                            Icon(
                              Icons.add_location_alt_outlined,
                              size: 18,
                              color: AppColors.primary,
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                'No customer GPS pins yet — open Full Map to geotag customer addresses or capture GPS at collection.',
                                style: AppTypography.extraTiny.copyWith(
                                  color: AppColors.textSecondary,
                                ),
                              ),
                            ),
                            Icon(
                              Icons.chevron_right_rounded,
                              size: 18,
                              color: AppColors.primary,
                            ),
                          ],
                        ),
                      ),
                    ),
                  );
                }

                if (agentPoint != null) {
                  custPins.sort((a, b) {
                    final da = GpsGeo.distanceMeters(
                      agentPoint.latitude,
                      agentPoint.longitude,
                      a.point.latitude,
                      a.point.longitude,
                    );
                    final db = GpsGeo.distanceMeters(
                      agentPoint.latitude,
                      agentPoint.longitude,
                      b.point.latitude,
                      b.point.longitude,
                    );
                    return da.compareTo(db);
                  });
                }

                return Padding(
                  padding: const EdgeInsets.only(top: 10),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Text(
                            'NEAREST CUSTOMER STOPS',
                            style: AppTypography.extraTiny.copyWith(
                              color: AppColors.textSecondary,
                              fontWeight: FontWeight.w700,
                              letterSpacing: 0.5,
                            ),
                          ),
                          GestureDetector(
                            onTap: () => context.push('/tracking'),
                            child: Text(
                              '${t.x('map.smart_tour')} \u2192',
                              style: AppTypography.extraTiny.copyWith(
                                color: AppColors.primary,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 8),
                      SizedBox(
                        height: 76,
                        child: ListView.separated(
                          scrollDirection: Axis.horizontal,
                          itemCount: custPins.length.clamp(0, 10),
                          separatorBuilder: (_, __) => const SizedBox(width: 8),
                          itemBuilder: (ctx, i) {
                            final p = custPins[i];
                            final dist = agentPoint != null
                                ? GpsGeo.distanceMeters(
                                    agentPoint.latitude,
                                    agentPoint.longitude,
                                    p.point.latitude,
                                    p.point.longitude,
                                  )
                                : null;
                            return _CustomerStopMiniCard(
                              pin: p,
                              fmt: fmt,
                              distanceText: GpsGeo.formatDistance(dist),
                              etaText: GpsGeo.formatEta(dist),
                              onTap: () {
                                _mapController.move(p.point, 15.5);
                                _showPinSheet(context, ref, t, p, fmt);
                              },
                            );
                          },
                        ),
                      ),
                    ],
                  ),
                );
              },
            ),

          // ── Live Agents List Strip (Horizontal Scroll) ───────────────
          if (!isAgent) ...[
            const SizedBox(height: 12),
            agentsAsync.when(
              loading: () => const SizedBox.shrink(),
              error: (_, __) => const SizedBox.shrink(),
              data: (agents) {
                if (agents.isEmpty) {
                  return Container(
                    padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 12),
                    decoration: BoxDecoration(
                      color: AppColors.background,
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: Row(
                      children: [
                        Icon(Icons.info_outline, size: 16, color: AppColors.textLight),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            'No agents broadcasting GPS yet. Activity will appear live when visits start.',
                            style: AppTypography.extraTiny.copyWith(color: AppColors.textSecondary),
                          ),
                        ),
                      ],
                    ),
                  );
                }

                return Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          'FIELD AGENTS STATUS',
                          style: AppTypography.extraTiny.copyWith(
                            color: AppColors.textSecondary,
                            fontWeight: FontWeight.w700,
                            letterSpacing: 0.5,
                          ),
                        ),
                        GestureDetector(
                          onTap: () => context.push('/tracking'),
                          child: Text(
                            'Track routes \u2192',
                            style: AppTypography.extraTiny.copyWith(
                              color: AppColors.primary,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    SizedBox(
                      height: 80,
                      child: ListView.separated(
                        scrollDirection: Axis.horizontal,
                        itemCount: agents.length,
                        separatorBuilder: (_, __) => const SizedBox(width: 8),
                        itemBuilder: (ctx, i) {
                          final a = agents[i];
                          return _AgentMiniCard(
                            agent: a,
                            fmt: fmt,
                            onTap: () {
                              if (a.hasLocation) {
                                _mapController.move(LatLng(a.lat!, a.lng!), 15);
                              } else {
                                context.push('/tracking');
                              }
                            },
                          );
                        },
                      ),
                    ),
                  ],
                );
              },
            ),
          ],
        ],
      ),
    );
  }

  void _showSelfGpsSheet(
    BuildContext context,
    T t,
    LatLng point,
    Position? pos,
    bool isAlways,
  ) {
    final coords = GpsGeo.formatCoords(point.latitude, point.longitude);
    final speedKmh = pos != null && pos.speed > 0 ? (pos.speed * 3.6) : 0.0;
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 16, 20, 20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  CircleAvatar(
                    radius: 22,
                    backgroundColor: const Color(0xFF2563EB).withAlpha(25),
                    child: const Icon(
                      Icons.my_location_rounded,
                      color: Color(0xFF2563EB),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(t.x('map.you_are_here'), style: AppTypography.sectionTitle),
                        Text(
                          coords,
                          style: AppTypography.caption.copyWith(
                            color: AppColors.textSecondary,
                          ),
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    icon: const Icon(Icons.copy_rounded, size: 18),
                    onPressed: () {
                      Clipboard.setData(ClipboardData(text: coords));
                      Navigator.pop(ctx);
                      ScaffoldMessenger.of(context).showSnackBar(
                        SnackBar(content: Text(t.x('map.coords_copied'))),
                      );
                    },
                  ),
                ],
              ),
              const SizedBox(height: 14),
              Row(
                children: [
                  Expanded(
                    child: _GpsKpiTile(
                      icon: Icons.gps_fixed_rounded,
                      iconColor: const Color(0xFF10B981),
                      label: 'ACCURACY',
                      value: pos != null ? '±${pos.accuracy.round()} m' : '—',
                      sub: isAlways ? t.x('map.gps_bg_on') : t.x('map.gps_fg_only'),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: _GpsKpiTile(
                      icon: Icons.speed_rounded,
                      iconColor: const Color(0xFF2563EB),
                      label: 'SPEED',
                      value: '${speedKmh.toStringAsFixed(0)} km/h',
                      sub: 'Live telemetry',
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 14),
              Row(
                children: [
                  if (!isAlways) ...[
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: () {
                          Navigator.pop(ctx);
                          _upgradeToAlwaysGps(t);
                        },
                        icon: const Icon(Icons.location_on_outlined, size: 16),
                        label: Text(t.x('map.enable_gps')),
                      ),
                    ),
                    const SizedBox(width: 8),
                  ],
                  Expanded(
                    child: FilledButton.icon(
                      onPressed: () {
                        Navigator.pop(ctx);
                        context.push('/tracking');
                      },
                      icon: const Icon(Icons.map_rounded, size: 16),
                      label: Text(t.x('map.customer_map')),
                      style: FilledButton.styleFrom(
                        backgroundColor: const Color(0xFF2563EB),
                      ),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  LatLng _calcCenter(List<MapPin> pins, {LatLng? agentPoint}) {
    final pts = <LatLng>[
      ...pins.map((p) => p.point),
      if (agentPoint != null) agentPoint,
    ];
    if (pts.isEmpty) return const LatLng(20.5937, 78.9629);
    if (pins.isEmpty && agentPoint != null) return agentPoint;
    final lat = pts.map((p) => p.latitude).reduce((a, b) => a + b) / pts.length;
    final lng = pts.map((p) => p.longitude).reduce((a, b) => a + b) / pts.length;
    return LatLng(lat, lng);
  }

  double _calcZoom(List<MapPin> pins, {LatLng? agentPoint}) {
    final pts = <LatLng>[
      ...pins.map((p) => p.point),
      if (agentPoint != null) agentPoint,
    ];
    if (pts.isEmpty) return 4.5;
    if (pts.length == 1) return 15.0;
    double minLat = pts.first.latitude;
    double maxLat = minLat;
    double minLng = pts.first.longitude;
    double maxLng = minLng;
    for (final p in pts) {
      if (p.latitude < minLat) minLat = p.latitude;
      if (p.latitude > maxLat) maxLat = p.latitude;
      if (p.longitude < minLng) minLng = p.longitude;
      if (p.longitude > maxLng) maxLng = p.longitude;
    }
    final spread = (maxLat - minLat) + (maxLng - minLng);
    if (spread < 0.02) return 14.5;
    if (spread < 0.05) return 13.5;
    if (spread < 0.5) return 11.5;
    if (spread < 5) return 8.5;
    return 5.5;
  }
}

// ── Agent Mini Card ───────────────────────────────────────────────────────────

class _AgentMiniCard extends StatelessWidget {
  const _AgentMiniCard({
    required this.agent,
    required this.fmt,
    required this.onTap,
  });

  final AgentLocation agent;
  final NumberFormat fmt;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        width: 175,
        padding: const EdgeInsets.all(9),
        decoration: BoxDecoration(
          color: AppColors.background,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(
            color: agent.online
                ? const Color(0xFF10B981).withAlpha(80)
                : AppColors.border,
          ),
        ),
        child: Row(
          children: [
            Stack(
              children: [
                CircleAvatar(
                  radius: 17,
                  backgroundColor: AppColors.primaryLight,
                  child: Text(
                    agent.agentName.isNotEmpty
                        ? agent.agentName[0].toUpperCase()
                        : 'A',
                    style: TextStyle(
                      color: AppColors.primary,
                      fontSize: 13,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
                Positioned(
                  right: 0,
                  bottom: 0,
                  child: Container(
                    width: 8,
                    height: 8,
                    decoration: BoxDecoration(
                      color: agent.online ? const Color(0xFF10B981) : Colors.grey,
                      shape: BoxShape.circle,
                      border: Border.all(color: Colors.white, width: 1.5),
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(width: 8),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Text(
                    agent.agentName,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: AppTypography.caption.copyWith(
                      fontWeight: FontWeight.w700,
                      color: AppColors.textPrimary,
                    ),
                  ),
                  Text(
                    fmt.format(agent.todayCollected),
                    style: AppTypography.extraTiny.copyWith(
                      color: const Color(0xFF10B981),
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  Text(
                    agent.online ? 'Active on field' : 'Offline',
                    style: AppTypography.extraTiny.copyWith(
                      color: agent.online
                          ? const Color(0xFF10B981)
                          : AppColors.textLight,
                      fontSize: 9,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

// ── Self Live GPS Beacon & Nearby Customer Card ───────────────────────────────

class _SelfGpsMarker extends StatelessWidget {
  const _SelfGpsMarker({
    required this.pulse,
    required this.label,
    this.heading,
  });

  final Animation<double> pulse;
  final String label;
  final double? heading;

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: pulse,
      builder: (context, _) {
        final wave = pulse.value;
        return Stack(
          alignment: Alignment.center,
          children: [
            Container(
              width: 50 * wave,
              height: 50 * wave,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: const Color(0xFF2563EB).withValues(alpha: (1 - wave) * 0.45),
              ),
            ),
            Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Container(
                  width: 24,
                  height: 24,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: const Color(0xFF2563EB),
                    border: Border.all(color: Colors.white, width: 2.5),
                    boxShadow: const [
                      BoxShadow(
                        color: Colors.black38,
                        blurRadius: 5,
                        offset: Offset(0, 2),
                      ),
                    ],
                  ),
                  child: Center(
                    child: Transform.rotate(
                      angle: ((heading ?? 0) * 3.1415926535) / 180.0,
                      child: const Icon(
                        Icons.navigation_rounded,
                        size: 13,
                        color: Colors.white,
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: 2),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                  decoration: BoxDecoration(
                    color: const Color(0xFF1E3A8A),
                    borderRadius: BorderRadius.circular(6),
                    border: Border.all(color: Colors.white, width: 1),
                  ),
                  child: Text(
                    label,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 7.5,
                      fontWeight: FontWeight.w800,
                      letterSpacing: 0.2,
                    ),
                  ),
                ),
              ],
            ),
          ],
        );
      },
    );
  }
}

class _CustomerStopMiniCard extends ConsumerWidget {
  const _CustomerStopMiniCard({
    required this.pin,
    required this.fmt,
    required this.distanceText,
    required this.etaText,
    required this.onTap,
  });

  final MapPin pin;
  final NumberFormat fmt;
  final String distanceText;
  final String etaText;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final statusColor = pin.isPaid
        ? const Color(0xFF10B981)
        : (pin.isOverdue ? AppColors.danger : const Color(0xFFF59E0B));
    final amountText = pin.isPaid
        ? 'Paid'
        : fmt.format(pin.outstanding > 0 ? pin.outstanding : pin.dueAmount);

    return GestureDetector(
      onTap: onTap,
      child: Container(
        width: 192,
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
        decoration: BoxDecoration(
          color: AppColors.background,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: statusColor.withAlpha(75)),
        ),
        child: Row(
          children: [
            CircleAvatar(
              radius: 17,
              backgroundColor: statusColor.withAlpha(25),
              child: Text(
                pin.label.isNotEmpty ? pin.label[0].toUpperCase() : 'C',
                style: TextStyle(
                  color: statusColor,
                  fontSize: 13,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Text(
                    pin.label,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: AppTypography.caption.copyWith(
                      fontWeight: FontWeight.w700,
                      color: AppColors.textPrimary,
                    ),
                  ),
                  Text(
                    amountText,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: AppTypography.extraTiny.copyWith(
                      color: statusColor,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  if (distanceText.isNotEmpty)
                    Text(
                      '$distanceText · $etaText',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: AppTypography.extraTiny.copyWith(
                        color: const Color(0xFF2563EB),
                        fontWeight: FontWeight.w700,
                        fontSize: 9.5,
                      ),
                    ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

// ── Agent and Customer Map Markers ────────────────────────────────────────────

class _AgentMapMarker extends StatelessWidget {
  const _AgentMapMarker({required this.pin});
  final MapPin pin;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: const Color(0xFF10B981),
        shape: BoxShape.circle,
        border: Border.all(color: Colors.white, width: 2),
        boxShadow: const [
          BoxShadow(
            color: Colors.black26,
            blurRadius: 4,
            offset: Offset(0, 2),
          ),
        ],
      ),
      child: Center(
        child: Text(
          pin.label.isNotEmpty ? pin.label[0].toUpperCase() : 'A',
          style: const TextStyle(
            color: Colors.white,
            fontSize: 14,
            fontWeight: FontWeight.w800,
          ),
        ),
      ),
    );
  }
}

class _CustomerPhotoMapMarker extends ConsumerWidget {
  const _CustomerPhotoMapMarker({required this.pin, required this.fmt});
  final MapPin pin;
  final NumberFormat fmt;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final statusColor = pin.isPaid
        ? const Color(0xFF10B981)
        : (pin.isOverdue
            ? AppColors.danger
            : (pin.outstanding > 0 || pin.dueAmount > 0
                ? const Color(0xFFF59E0B)
                : AppColors.primary));

    final hasPhoto =
        pin.customerPhoto != null && pin.customerPhoto!.trim().isNotEmpty;

    final String amountText;
    if (pin.isPaid) {
      final amt = pin.collectedAmount > 0 ? pin.collectedAmount : pin.dueAmount;
      final k = amt >= 1000
          ? '${(amt / 1000).toStringAsFixed(amt % 1000 == 0 ? 0 : 1)}k'
          : amt.toStringAsFixed(0);
      amountText = amt > 0 ? 'Paid ₹$k' : 'Paid';
    } else if (pin.outstanding > 0) {
      final amt = pin.outstanding;
      final k = amt >= 1000
          ? '${(amt / 1000).toStringAsFixed(amt % 1000 == 0 ? 0 : 1)}k'
          : amt.toStringAsFixed(0);
      amountText = 'Due ₹$k';
    } else if (pin.collectedAmount > 0) {
      final amt = pin.collectedAmount;
      final k = amt >= 1000
          ? '${(amt / 1000).toStringAsFixed(amt % 1000 == 0 ? 0 : 1)}k'
          : amt.toStringAsFixed(0);
      amountText = 'Paid ₹$k';
    } else {
      amountText = '₹0';
    }

    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.center,
      children: [
        // Photo with status ring
        Container(
          width: 38,
          height: 38,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: Colors.white,
            border: Border.all(color: statusColor, width: 2.5),
            boxShadow: const [
              BoxShadow(
                color: Colors.black26,
                blurRadius: 4,
                offset: Offset(0, 2),
              ),
            ],
          ),
          child: ClipOval(
            child: hasPhoto
                ? Image(
                    image: authedImage(
                      ref,
                      pin.customerPhoto!,
                    ),
                    fit: BoxFit.cover,
                  )
                : Container(
                    color: statusColor.withAlpha(25),
                    alignment: Alignment.center,
                    child: Text(
                      pin.label.isNotEmpty ? pin.label[0].toUpperCase() : '?',
                      style: TextStyle(
                        color: statusColor,
                        fontWeight: FontWeight.w800,
                        fontSize: 14,
                      ),
                    ),
                  ),
          ),
        ),

        // Downward pointer
        CustomPaint(
          size: const Size(8, 4),
          painter: _PointerPainter(color: statusColor),
        ),

        const SizedBox(height: 1),

        // Compact Due/Collected Pill Tag
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1.5),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(6),
            border: Border.all(
              color: statusColor.withAlpha(150),
              width: 0.8,
            ),
            boxShadow: const [
              BoxShadow(
                color: Colors.black26,
                blurRadius: 2,
                offset: Offset(0, 1),
              ),
            ],
          ),
          child: Text(
            amountText,
            style: TextStyle(
              color: statusColor,
              fontWeight: FontWeight.w800,
              fontSize: 8.5,
              letterSpacing: 0.1,
            ),
          ),
        ),
      ],
    );
  }
}

class _PointerPainter extends CustomPainter {
  const _PointerPainter({required this.color});
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = color
      ..style = PaintingStyle.fill;
    final path = Path()
      ..moveTo(0, 0)
      ..lineTo(size.width, 0)
      ..lineTo(size.width / 2, size.height)
      ..close();
    canvas.drawPath(path, paint);
  }

  @override
  bool shouldRepaint(_PointerPainter oldDelegate) => oldDelegate.color != color;
}

// ── Filter Chip ───────────────────────────────────────────────────────────────

class _FilterChip extends StatelessWidget {
  const _FilterChip({
    required this.label,
    required this.isSelected,
    required this.onTap,
    this.activeColor,
  });

  final String label;
  final bool isSelected;
  final VoidCallback onTap;
  final Color? activeColor;

  @override
  Widget build(BuildContext context) {
    final col = activeColor ?? AppColors.primary;
    return GestureDetector(
      onTap: onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 180),
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
        decoration: BoxDecoration(
          color: isSelected ? col : AppColors.background,
          borderRadius: BorderRadius.circular(8),
          border: Border.all(
            color: isSelected ? col : AppColors.border,
            width: 1,
          ),
        ),
        child: Text(
          label,
          style: AppTypography.extraTiny.copyWith(
            color: isSelected ? Colors.white : AppColors.textSecondary,
            fontWeight: isSelected ? FontWeight.w700 : FontWeight.w600,
          ),
        ),
      ),
    );
  }
}

// ── KPI Metric Tile ───────────────────────────────────────────────────────────

class _GpsKpiTile extends StatelessWidget {
  const _GpsKpiTile({
    required this.icon,
    required this.iconColor,
    required this.label,
    required this.value,
    required this.sub,
  });

  final IconData icon;
  final Color iconColor;
  final String label;
  final String value;
  final String sub;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 8),
      decoration: BoxDecoration(
        color: AppColors.background,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(icon, size: 12, color: iconColor),
              const SizedBox(width: 4),
              Flexible(
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: AppTypography.extraTiny.copyWith(
                    color: AppColors.textLight,
                    fontWeight: FontWeight.w700,
                    fontSize: 8,
                    letterSpacing: 0.3,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 4),
          FittedBox(
            fit: BoxFit.scaleDown,
            alignment: Alignment.centerLeft,
            child: Text(
              value,
              style: AppTypography.caption.copyWith(
                fontWeight: FontWeight.w800,
                color: AppColors.textPrimary,
              ),
            ),
          ),
          const SizedBox(height: 1),
          Text(
            sub,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: AppTypography.extraTiny.copyWith(
              color: AppColors.textSecondary,
              fontSize: 8.5,
            ),
          ),
        ],
      ),
    );
  }
}

// ── Pin Bottom Sheet ──────────────────────────────────────────────────────────

void _showPinSheet(
  BuildContext context,
  WidgetRef ref,
  T t,
  MapPin pin,
  NumberFormat fmt,
) {
  final isAgent = ref.read(authControllerProvider).user?.role == UserRole.agent;
  final isCustomer = pin.type == PinType.customer;

  showModalBottomSheet<void>(
    context: context,
    backgroundColor: AppColors.surface,
    isScrollControlled: true,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
    ),
    builder: (ctx) => SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 16, 20, 20),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Center(
              child: Container(
                width: 36,
                height: 4,
                decoration: BoxDecoration(
                  color: AppColors.border,
                  borderRadius: BorderRadius.circular(2),
                ),
              ),
            ),
            const SizedBox(height: 16),
            Row(
              children: [
                if (isCustomer && pin.customerPhoto != null && pin.customerPhoto!.trim().isNotEmpty)
                  Container(
                    width: 50,
                    height: 50,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      border: Border.all(
                        color: pin.isPaid
                            ? const Color(0xFF10B981)
                            : (pin.isOverdue
                                ? AppColors.danger
                                : (pin.dueAmount > 0
                                    ? const Color(0xFFF59E0B)
                                    : AppColors.primary)),
                        width: 2.5,
                      ),
                    ),
                    child: ClipOval(
                      child: Image(
                        image: authedImage(
                          ref,
                          pin.customerPhoto!,
                        ),
                        fit: BoxFit.cover,
                      ),
                    ),
                  )
                else
                  CircleAvatar(
                    radius: 24,
                    backgroundColor: pin.type == PinType.agent
                        ? const Color(0xFF10B981).withAlpha(30)
                        : AppColors.primaryLight,
                    child: Icon(
                      pin.icon,
                      color: pin.type == PinType.agent
                          ? const Color(0xFF10B981)
                          : AppColors.primary,
                      size: 26,
                    ),
                  ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(pin.label, style: AppTypography.sectionTitle),
                      const SizedBox(height: 2),
                      Text(pin.subtitle, style: AppTypography.caption),
                    ],
                  ),
                ),
              ],
            ),
            if (pin.agentLocation != null) ...[
              const SizedBox(height: 14),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: AppColors.background,
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'TODAY COLLECTED',
                            style: AppTypography.extraTiny.copyWith(
                              color: AppColors.textLight,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            fmt.format(pin.agentLocation!.todayCollected),
                            style: AppTypography.bodyLarge.copyWith(
                              fontWeight: FontWeight.w800,
                              color: const Color(0xFF10B981),
                            ),
                          ),
                        ],
                      ),
                    ),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'ENTRIES STAMPED',
                            style: AppTypography.extraTiny.copyWith(
                              color: AppColors.textLight,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            '${pin.agentLocation!.todayEntries} visits',
                            style: AppTypography.bodyLarge.copyWith(
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ] else if (isCustomer) ...[
              const SizedBox(height: 14),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                decoration: BoxDecoration(
                  color: AppColors.background,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppColors.border),
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            t.x('map.due_label').toUpperCase(),
                            style: AppTypography.extraTiny.copyWith(
                              color: AppColors.textLight,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            fmt.format(
                              pin.outstanding > 0
                                  ? pin.outstanding
                                  : pin.dueAmount,
                            ),
                            style: AppTypography.bodyLarge.copyWith(
                              fontWeight: FontWeight.w800,
                              color: pin.isPaid
                                  ? AppColors.textSecondary
                                  : (pin.isOverdue
                                      ? AppColors.danger
                                      : const Color(0xFFF59E0B)),
                            ),
                          ),
                        ],
                      ),
                    ),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            t.x('map.collected_label').toUpperCase(),
                            style: AppTypography.extraTiny.copyWith(
                              color: AppColors.textLight,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            fmt.format(pin.collectedAmount),
                            style: AppTypography.bodyLarge.copyWith(
                              fontWeight: FontWeight.w800,
                              color: const Color(0xFF10B981),
                            ),
                          ),
                        ],
                      ),
                    ),
                    if (pin.outstanding > 0 && pin.collectedAmount > 0)
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'TOTAL DUE',
                              style: AppTypography.extraTiny.copyWith(
                                color: AppColors.textLight,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              fmt.format(pin.dueAmount),
                              style: AppTypography.bodyLarge.copyWith(
                                fontWeight: FontWeight.w800,
                                color: AppColors.textPrimary,
                              ),
                            ),
                          ],
                        ),
                      ),
                  ],
                ),
              ),
            ],
            const SizedBox(height: 18),
            Row(
              children: [
                if (pin.phone != null && pin.phone!.isNotEmpty) ...[
                  OutlinedButton.icon(
                    icon: const Icon(Icons.phone_rounded, size: 16),
                    label: const Text('Call'),
                    style: OutlinedButton.styleFrom(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(AppTokens.radiusSm),
                      ),
                    ),
                    onPressed: () async {
                      final uri = Uri.parse('tel:${pin.phone}');
                      if (await canLaunchUrl(uri)) {
                        await launchUrl(uri);
                      }
                    },
                  ),
                  const SizedBox(width: 8),
                ],
                // Directions button (Google Maps)
                OutlinedButton.icon(
                  icon: const Icon(Icons.directions_rounded, size: 16, color: Color(0xFF2563EB)),
                  label: Text(
                    t.x('map.directions'),
                    style: const TextStyle(color: Color(0xFF2563EB), fontWeight: FontWeight.w700),
                  ),
                  style: OutlinedButton.styleFrom(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
                    side: const BorderSide(color: Color(0xFF2563EB)),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(AppTokens.radiusSm),
                    ),
                  ),
                  onPressed: () async {
                    final url = Uri.parse(
                      'https://www.google.com/maps/dir/?api=1&destination=${pin.point.latitude},${pin.point.longitude}',
                    );
                    if (await canLaunchUrl(url)) {
                      await launchUrl(url, mode: LaunchMode.externalApplication);
                    }
                  },
                ),
                const SizedBox(width: 8),
                if (isCustomer && isAgent && pin.collectionRow != null) ...[
                  Expanded(
                    child: FilledButton.icon(
                      icon: const Icon(Icons.payments_rounded, size: 16),
                      label: const Text('Collect'),
                      style: FilledButton.styleFrom(
                        backgroundColor: const Color(0xFF10B981),
                        padding: const EdgeInsets.symmetric(vertical: 12),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(AppTokens.radiusSm),
                        ),
                      ),
                      onPressed: () async {
                        Navigator.pop(ctx);
                        await showModalBottomSheet<void>(
                          context: context,
                          isScrollControlled: true,
                          backgroundColor: Colors.transparent,
                          builder: (_) => QuickCollectSheet(
                            row: pin.collectionRow!,
                            scopeRows: pin.customerRows,
                          ),
                        );
                        ref.invalidate(collectionDashboardProvider);
                        ref.invalidate(mapPinsProvider);
                      },
                    ),
                  ),
                ] else if (pin.navRoute != null) ...[
                  Expanded(
                    child: FilledButton(
                      style: FilledButton.styleFrom(
                        backgroundColor: AppColors.primary,
                        padding: const EdgeInsets.symmetric(vertical: 12),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(AppTokens.radiusSm),
                        ),
                      ),
                      onPressed: () {
                        Navigator.pop(ctx);
                        context.push(pin.navRoute!);
                      },
                      child: Text(
                        pin.type == PinType.agent
                            ? 'Track Live Route'
                            : t.x('btn.view_details'),
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ],
        ),
      ),
    ),
  );
}


// ── Locked-feature notice ─────────────────────────────────────────────────────

/// GPS tracking is bundled into higher plans (no separate purchase).
void showGpsAddonSubscribeSheet(BuildContext context, WidgetRef ref) {
  showPlanUpgradeSheet(context, ref, featureKey: 'gps_tracking');
}
