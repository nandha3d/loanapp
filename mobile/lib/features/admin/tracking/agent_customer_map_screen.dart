import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:latlong2/latlong.dart' hide Path;
import 'package:url_launcher/url_launcher.dart';

import 'package:zolofund/core/currency/currency_controller.dart';
import 'package:zolofund/core/gps/gps_service.dart';
import 'package:zolofund/core/l10n/language_controller.dart';
import 'package:zolofund/core/network/authed_image.dart';
import 'package:zolofund/core/theme/app_colors.dart';
import 'package:zolofund/core/theme/app_tokens.dart';
import 'package:zolofund/core/theme/app_typography.dart';
import 'package:zolofund/data/models/collection_entry.dart';
import 'package:zolofund/data/models/customer.dart';
import 'package:zolofund/data/services/customer_service.dart';
import 'package:zolofund/features/collection/collection_screen.dart';
import 'package:zolofund/features/collection/quick_collect_sheet.dart';
import 'package:zolofund/features/dashboard/widgets/dashboard_gps_widget.dart';
import 'package:zolofund/features/location/location_picker_screen.dart';
import 'package:zolofund/features/onboarding/location_permission_overlay.dart';
import 'package:zolofund/shared/widgets/bottom_nav.dart';
import 'package:zolofund/shared/widgets/empty_state.dart';
import 'package:zolofund/shared/widgets/osm_attribution.dart';

/// Aggregated customer map pin model for field agents.
class CustomerMapPin {
  const CustomerMapPin({
    required this.customerId,
    required this.customerName,
    required this.customerCode,
    required this.point,
    required this.status,
    required this.dueAmount,
    required this.collectedAmount,
    required this.outstanding,
    required this.isPaid,
    required this.isOverdue,
    this.customerPhoto,
    this.phone,
    this.routeName,
    this.loanId,
    this.instalmentId,
    this.primaryRow,
    this.allRows = const [],
  });

  final String customerId;
  final String customerName;
  final String customerCode;
  final LatLng point;
  final String status; // 'paid' | 'due' | 'overdue'
  final double dueAmount;
  final double collectedAmount;
  final double outstanding;
  final bool isPaid;
  final bool isOverdue;
  final String? customerPhoto;
  final String? phone;
  final String? routeName;
  final String? loanId;
  final String? instalmentId;
  final CollectionRow? primaryRow;
  final List<CollectionRow> allRows;

  Color get statusColor {
    if (isPaid) return const Color(0xFF10B981);
    if (isOverdue) return const Color(0xFFEF4444);
    return const Color(0xFFF59E0B);
  }
}

/// Provider that aggregates all customers with valid GPS coordinates for the agent.
final agentCustomerPinsProvider =
    FutureProvider.autoDispose<List<CustomerMapPin>>((ref) async {
  final pins = <CustomerMapPin>[];
  final seenCustomerIds = <String>{};

  // 1. Fetch today's collection rows (primary source: real-time dues, collections, photos & GPS)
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

      final statusStr = isPaid
          ? 'paid'
          : isOverdue
              ? 'overdue'
              : 'due';

      seenCustomerIds.add(primary.customerId);

      pins.add(
        CustomerMapPin(
          customerId: primary.customerId,
          customerName: primary.customerName,
          customerCode: primary.customerCode,
          point: LatLng(primary.lat!, primary.lng!),
          status: statusStr,
          dueAmount: totalDue,
          collectedAmount: totalCollected,
          outstanding: totalOutstanding,
          isPaid: isPaid,
          isOverdue: isOverdue,
          customerPhoto: primary.customerPhoto,
          phone: primary.customerPhone,
          routeName: primary.routeName,
          loanId: primary.loanId,
          instalmentId: primary.instalmentId,
          primaryRow: primary,
          allRows: customerRows,
        ),
      );
    }
  } catch (_) {}

  // 2. Fetch remaining geotagged customers belonging to the agent who borrowed and currently have an active loan
  try {
    final customers = await ref.read(customerServiceProvider).list(
      limit: 100,
      hasActiveLoan: true,
    );
    for (final c in customers) {
      if (seenCustomerIds.contains(c.id)) continue;
      // Strictly filter: only include customers who borrowed and currently have an active loan. Never show closed loan customers.
      if (!c.hasActiveLoan) continue;

      LatLng? pt;
      if (c.lat != null && c.lng != null) {
        pt = LatLng(c.lat!, c.lng!);
      } else {
        for (final cp in c.collectionPoints) {
          if (cp.latitude != null && cp.longitude != null) {
            pt = LatLng(cp.latitude!, cp.longitude!);
            break;
          }
        }
      }

      if (pt == null) continue;
      seenCustomerIds.add(c.id);

      pins.add(
        CustomerMapPin(
          customerId: c.id,
          customerName: c.name,
          customerCode: c.customerCode,
          point: pt,
          status: 'none',
          dueAmount: 0,
          collectedAmount: 0,
          outstanding: c.activeLoanPrincipal,
          isPaid: false,
          isOverdue: false,
          customerPhoto: c.photoUrl,
          phone: c.phone,
          routeName: c.routeName,
        ),
      );
    }
  } catch (_) {}

  return pins;
});

/// Active-loan customers without GPS coordinates yet (used by quick geotagger).
final unpinnedActiveCustomersProvider =
    FutureProvider.autoDispose<List<Customer>>((ref) async {
  final customers = await ref.read(customerServiceProvider).list(
    limit: 100,
    hasActiveLoan: true,
  );
  return customers.where((c) {
    if (c.lat != null && c.lng != null) return false;
    return !c.collectionPoints.any((cp) => cp.latitude != null && cp.longitude != null);
  }).toList(growable: false);
});

/// Dedicated, ultra-rich field GPS command map for agents.
class AgentCustomerMapScreen extends ConsumerStatefulWidget {
  const AgentCustomerMapScreen({super.key});

  @override
  ConsumerState<AgentCustomerMapScreen> createState() =>
      _AgentCustomerMapScreenState();
}

class _AgentCustomerMapScreenState extends ConsumerState<AgentCustomerMapScreen>
    with SingleTickerProviderStateMixin, WidgetsBindingObserver {
  final MapController _mapController = MapController();
  late final AnimationController _pulseController;

  CustomerMapPin? _selectedCustomer;
  LatLng? _agentLocation;
  double? _accuracyM;
  double? _speedMps;
  double? _headingDeg;
  bool _locatingAgent = false;
  bool _followAgent = false;
  bool _satelliteMode = false;
  bool _showRadarRings = true;
  bool _showSmartTour = false;
  String _filter = 'all'; // 'all' | 'nearby' | 'due' | 'overdue' | 'paid'
  String _searchQuery = '';
  bool _searchOpen = false;
  final TextEditingController _searchCtrl = TextEditingController();

  bool _initialFitted = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _pulseController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1600),
    )..repeat();
    WidgetsBinding.instance.addPostFrameCallback((_) => _fetchAgentLocation());
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      ref.invalidate(gpsStatusProvider);
      ref.invalidate(devicePositionProvider);
      _fetchAgentLocation();
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _pulseController.dispose();
    _mapController.dispose();
    _searchCtrl.dispose();
    super.dispose();
  }

  void _applyPosition(Position pos, {bool moveCamera = false}) {
    final pt = LatLng(pos.latitude, pos.longitude);
    setState(() {
      _agentLocation = pt;
      _accuracyM = pos.accuracy;
      _speedMps = pos.speed;
      _headingDeg = pos.heading;
      _locatingAgent = false;
    });
    if (moveCamera || _followAgent) {
      try {
        _mapController.move(pt, _followAgent ? 16.0 : 15.0);
      } catch (_) {}
    }
  }

  Future<void> _fetchAgentLocation({bool promptIfDisabled = false}) async {
    if (_locatingAgent) return;
    setState(() => _locatingAgent = true);
    try {
      final gps = ref.read(gpsServiceProvider);
      if (promptIfDisabled) {
        final status = await gps.checkGpsStatus();
        if (!status.serviceEnabled) {
          await gps.openLocationSettings();
          if (mounted) setState(() => _locatingAgent = false);
          ref.invalidate(gpsStatusProvider);
          ref.invalidate(devicePositionProvider);
          return;
        }
        if (!status.isFullyEnabled) {
          await gps.ensurePermission();
        }
        ref.invalidate(gpsStatusProvider);
        ref.invalidate(devicePositionProvider);
      }
      final pos = await gps.passiveCurrentOrLastKnown();
      if (mounted && pos != null) {
        _applyPosition(pos, moveCamera: promptIfDisabled || !_initialFitted);
      } else if (mounted) {
        setState(() => _locatingAgent = false);
      }
    } catch (_) {
      if (mounted) setState(() => _locatingAgent = false);
    }
  }

  /// Greedy nearest-neighbor collection tour starting from agent location.
  ({List<CustomerMapPin> stops, double totalMeters}) _computeSmartTour(
    List<CustomerMapPin> candidates,
  ) {
    final start = _agentLocation;
    if (start == null) return (stops: const [], totalMeters: 0);
    final remaining = candidates.where((p) => !p.isPaid).toList();
    if (remaining.isEmpty) return (stops: const [], totalMeters: 0);

    final ordered = <CustomerMapPin>[];
    var cursor = start;
    double totalMeters = 0;

    while (remaining.isNotEmpty) {
      var bestIdx = 0;
      var bestDist = double.infinity;
      for (var i = 0; i < remaining.length; i++) {
        final d = GpsGeo.distanceMeters(
          cursor.latitude,
          cursor.longitude,
          remaining[i].point.latitude,
          remaining[i].point.longitude,
        );
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      final next = remaining.removeAt(bestIdx);
      ordered.add(next);
      totalMeters += bestDist;
      cursor = next.point;
    }
    return (stops: ordered, totalMeters: totalMeters);
  }

  Future<void> _upgradeToAlwaysGps(T t) async {
    final status = await ref.read(gpsServiceProvider).checkGpsStatus();
    if (!mounted) return;
    if (!status.isFullyEnabled) {
      await _fetchAgentLocation(promptIfDisabled: true);
      return;
    }
    if (status.permission == LocationPermission.always) return;
    final proceed = await confirmBackgroundLocationDisclosure(context, t: t);
    if (!proceed || !mounted) return;
    await ref.read(gpsServiceProvider).requestAlwaysPermission();
    if (mounted) {
      ref.invalidate(gpsStatusProvider);
      ref.invalidate(devicePositionProvider);
    }
  }

  Future<void> _openGeotaggerSheet(T t) async {
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => _GeotagCustomerSheet(
        agentLocation: _agentLocation,
        t: t,
        onSaved: (bool pendingApproval) {
          ref.invalidate(agentCustomerPinsProvider);
          ref.invalidate(unpinnedActiveCustomersProvider);
          ref.invalidate(mapPinsProvider);
          if (mounted) {
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(
                content: Text(
                  pendingApproval
                      ? t.x('map.geotag_pending')
                      : t.x('map.geotag_saved'),
                ),
              ),
            );
          }
        },
      ),
    );
  }

  void _fitAllPins(List<CustomerMapPin> pins) {
    final points = <LatLng>[];
    if (_agentLocation != null) points.add(_agentLocation!);
    for (final p in pins) {
      points.add(p.point);
    }
    if (points.isEmpty) return;
    if (points.length == 1) {
      _mapController.move(points.first, 15);
      return;
    }
    final bounds = LatLngBounds.fromPoints(points);
    _mapController.fitCamera(
      CameraFit.bounds(
        bounds: bounds,
        padding: const EdgeInsets.fromLTRB(40, 60, 40, 160),
      ),
    );
  }

  void _selectCustomer(CustomerMapPin pin) {
    setState(() => _selectedCustomer = pin);

    // Fit camera to both agent and customer if agent location is available
    if (_agentLocation != null) {
      final bounds = LatLngBounds.fromPoints([_agentLocation!, pin.point]);
      _mapController.fitCamera(
        CameraFit.bounds(
          bounds: bounds,
          padding: const EdgeInsets.fromLTRB(50, 70, 50, 240),
        ),
      );
    } else {
      _mapController.move(pin.point, 15.5);
    }
  }

  void _clearSelectedCustomer() {
    setState(() => _selectedCustomer = null);
  }

  double? _calculateDistance(LatLng target) {
    if (_agentLocation == null) return null;
    return Geolocator.distanceBetween(
      _agentLocation!.latitude,
      _agentLocation!.longitude,
      target.latitude,
      target.longitude,
    );
  }

  String _formatDistance(double? meters) {
    if (meters == null) return '';
    if (meters < 1000) {
      return '${meters.round()} m';
    }
    return '${(meters / 1000).toStringAsFixed(1)} km';
  }

  String _formatTravelTime(double? meters) {
    if (meters == null) return '';
    // Assume average 25 km/h urban speed
    final minutes = math.max(1, (meters / (25 * 1000 / 60)).round());
    return '~$minutes min';
  }

  Future<void> _launchDirections(CustomerMapPin pin) async {
    final url = Uri.parse(
      'https://www.google.com/maps/dir/?api=1&destination=${pin.point.latitude},${pin.point.longitude}&travelmode=driving',
    );
    if (await canLaunchUrl(url)) {
      await launchUrl(url, mode: LaunchMode.externalApplication);
    }
  }

  Future<void> _callPhone(String? phone) async {
    if (phone == null || phone.isEmpty) return;
    final uri = Uri.parse('tel:$phone');
    if (await canLaunchUrl(uri)) {
      await launchUrl(uri);
    }
  }

  void _openQuickCollect(CustomerMapPin pin) {
    if (pin.primaryRow != null) {
      showModalBottomSheet<void>(
        context: context,
        isScrollControlled: true,
        backgroundColor: Colors.transparent,
        builder: (_) => QuickCollectSheet(
          row: pin.primaryRow!,
          scopeRows: pin.allRows,
        ),
      ).then((_) {
        ref.invalidate(collectionDashboardProvider);
        ref.invalidate(agentCustomerPinsProvider);
      });
    } else {
      context.push('/customers/${pin.customerId}');
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = T.of(ref);
    final fmt = ref.watch(currencyFmtProvider);
    final pinsAsync = ref.watch(agentCustomerPinsProvider);
    final gpsStatus = ref.watch(gpsStatusProvider).valueOrNull;
    final isAlways = gpsStatus?.permission == LocationPermission.always;

    ref.listen<AsyncValue<Position?>>(devicePositionProvider, (_, next) {
      final p = next.valueOrNull;
      if (p != null && mounted) {
        _applyPosition(p, moveCamera: !_initialFitted);
      }
    });

    final speedKmh =
        _speedMps != null && _speedMps! > 0 ? (_speedMps! * 3.6) : 0.0;

    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        title: _searchOpen
            ? TextField(
                controller: _searchCtrl,
                autofocus: true,
                style: const TextStyle(color: Colors.white, fontSize: 16),
                decoration: InputDecoration(
                  hintText: t.x('map.search_customer'),
                  hintStyle: TextStyle(color: Colors.white.withAlpha(160)),
                  border: InputBorder.none,
                ),
                onChanged: (val) => setState(() => _searchQuery = val.trim()),
              )
            : Text(t.x('map.customer_map')),
        centerTitle: true,
        leading: IconButton(
          icon: const Icon(Icons.arrow_back),
          onPressed: () {
            if (_searchOpen) {
              setState(() {
                _searchOpen = false;
                _searchQuery = '';
                _searchCtrl.clear();
              });
            } else {
              context.canPop() ? context.pop() : context.go('/dashboard');
            }
          },
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.add_location_alt_outlined),
            tooltip: t.x('map.geotag_customer'),
            onPressed: () => _openGeotaggerSheet(t),
          ),
          IconButton(
            icon: Icon(_searchOpen ? Icons.close : Icons.search_rounded),
            onPressed: () {
              setState(() {
                _searchOpen = !_searchOpen;
                if (!_searchOpen) {
                  _searchQuery = '';
                  _searchCtrl.clear();
                }
              });
            },
          ),
          IconButton(
            icon: const Icon(Icons.refresh_rounded),
            tooltip: 'Refresh',
            onPressed: () {
              ref.invalidate(collectionDashboardProvider);
              ref.invalidate(agentCustomerPinsProvider);
              ref.invalidate(gpsStatusProvider);
              ref.invalidate(devicePositionProvider);
              _fetchAgentLocation();
            },
          ),
        ],
      ),
      body: pinsAsync.when(
        loading: () => Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const CircularProgressIndicator(strokeWidth: 2.5),
              const SizedBox(height: 12),
              Text(
                'Loading customer locations...',
                style: TextStyle(color: AppColors.textSecondary, fontSize: 13),
              ),
            ],
          ),
        ),
        error: (err, _) => Center(
          child: EmptyState(
            icon: Icons.cloud_off,
            title: t.x('err.could_not_load'),
            subtitle: err.toString(),
          ),
        ),
        data: (allPins) {
          // Apply filters and search query (NEVER hide the map on empty pins)
          final nearbyCount = _agentLocation == null
              ? 0
              : allPins.where((p) {
                  final d = GpsGeo.distanceMeters(
                    _agentLocation!.latitude,
                    _agentLocation!.longitude,
                    p.point.latitude,
                    p.point.longitude,
                  );
                  return d <= 2000;
                }).length;

          final filteredPins = allPins.where((p) {
            if (_filter == 'nearby') {
              if (_agentLocation == null) return false;
              final d = GpsGeo.distanceMeters(
                _agentLocation!.latitude,
                _agentLocation!.longitude,
                p.point.latitude,
                p.point.longitude,
              );
              if (d > 2000) return false;
            }
            if (_filter == 'due' && (p.isPaid || !p.status.contains('due'))) {
              return false;
            }
            if (_filter == 'paid' && !p.isPaid) return false;
            if (_filter == 'overdue' && !p.isOverdue) return false;

            if (_searchQuery.isNotEmpty) {
              final q = _searchQuery.toLowerCase();
              final matchesName = p.customerName.toLowerCase().contains(q);
              final matchesCode = p.customerCode.toLowerCase().contains(q);
              final matchesRoute =
                  p.routeName?.toLowerCase().contains(q) ?? false;
              if (!matchesName && !matchesCode && !matchesRoute) return false;
            }
            return true;
          }).toList();

          if (_agentLocation != null && filteredPins.length > 1) {
            filteredPins.sort((a, b) {
              final da = GpsGeo.distanceMeters(
                _agentLocation!.latitude,
                _agentLocation!.longitude,
                a.point.latitude,
                a.point.longitude,
              );
              final db = GpsGeo.distanceMeters(
                _agentLocation!.latitude,
                _agentLocation!.longitude,
                b.point.latitude,
                b.point.longitude,
              );
              return da.compareTo(db);
            });
          }

          // Auto-fit on first load (fits pins + agent, or zooms onto agent)
          if (!_initialFitted && (filteredPins.isNotEmpty || _agentLocation != null)) {
            _initialFitted = true;
            WidgetsBinding.instance.addPostFrameCallback((_) {
              if (!mounted) return;
              if (filteredPins.isNotEmpty) {
                _fitAllPins(filteredPins);
              } else if (_agentLocation != null) {
                _mapController.move(_agentLocation!, 15.5);
              }
            });
          }

          // Compute KPI totals
          final totalDue = allPins.fold<double>(0, (s, p) => s + p.dueAmount);
          final totalCollected =
              allPins.fold<double>(0, (s, p) => s + p.collectedAmount);
          final paidCount = allPins.where((p) => p.isPaid).length;
          final dueCount =
              allPins.where((p) => !p.isPaid && p.dueAmount > 0).length;
          final overdueCount = allPins.where((p) => p.isOverdue).length;

          // Compute Smart Route Tour
          final tour = _showSmartTour
              ? _computeSmartTour(filteredPins)
              : (stops: const <CustomerMapPin>[], totalMeters: 0.0);
          final tourIndexByCustomerId = <String, int>{
            for (var i = 0; i < tour.stops.length; i++)
              tour.stops[i].customerId: i + 1,
          };

          // Polyline routes (selected direct route + smart multi-stop tour)
          final routePoints = <LatLng>[];
          if (_selectedCustomer != null && _agentLocation != null) {
            routePoints.add(_agentLocation!);
            routePoints.add(_selectedCustomer!.point);
          }
          final tourPoints = <LatLng>[
            if (_showSmartTour && _agentLocation != null && tour.stops.isNotEmpty)
              _agentLocation!,
            if (_showSmartTour) ...tour.stops.map((s) => s.point),
          ];

          final tileUrl = _satelliteMode
              ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
              : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

          return Stack(
            children: [
              // ── FlutterMap ────────────────────────────────────────────────
              FlutterMap(
                mapController: _mapController,
                options: MapOptions(
                  initialCenter: _agentLocation ??
                      (filteredPins.isNotEmpty
                          ? filteredPins.first.point
                          : const LatLng(20.5937, 78.9629)),
                  initialZoom: 13.5,
                  onTap: (_, __) {
                    if (_selectedCustomer != null) {
                      _clearSelectedCustomer();
                    }
                  },
                ),
                children: [
                  TileLayer(
                    urlTemplate: tileUrl,
                    userAgentPackageName: 'com.zolofund.app',
                    panBuffer: 2,
                    keepBuffer: 3,
                  ),
                  const OsmAttribution(),

                  // Proximity Radar Rings (500m, 1km, 2km) & GPS accuracy circle
                  if (_agentLocation != null && _showRadarRings)
                    CircleLayer(
                      circles: [
                        CircleMarker(
                          point: _agentLocation!,
                          radius: 2000,
                          useRadiusInMeter: true,
                          color: const Color(0xFF2563EB).withAlpha(8),
                          borderColor: const Color(0xFF2563EB).withAlpha(45),
                          borderStrokeWidth: 1,
                        ),
                        CircleMarker(
                          point: _agentLocation!,
                          radius: 1000,
                          useRadiusInMeter: true,
                          color: const Color(0xFF2563EB).withAlpha(12),
                          borderColor: const Color(0xFF2563EB).withAlpha(65),
                          borderStrokeWidth: 1,
                        ),
                        CircleMarker(
                          point: _agentLocation!,
                          radius: 500,
                          useRadiusInMeter: true,
                          color: const Color(0xFF2563EB).withAlpha(18),
                          borderColor: const Color(0xFF2563EB).withAlpha(85),
                          borderStrokeWidth: 1,
                        ),
                        if (_accuracyM != null)
                          CircleMarker(
                            point: _agentLocation!,
                            radius: _accuracyM!.clamp(18, 250).toDouble(),
                            useRadiusInMeter: true,
                            color: const Color(0xFF2563EB).withAlpha(32),
                            borderColor: const Color(0xFF2563EB).withAlpha(130),
                            borderStrokeWidth: 1.5,
                          ),
                      ],
                    ),

                  // Smart Collection Tour Polyline
                  if (tourPoints.length >= 2)
                    PolylineLayer(
                      polylines: [
                        Polyline(
                          points: tourPoints,
                          color: AppColors.primary.withAlpha(80),
                          strokeWidth: 7,
                          strokeCap: StrokeCap.round,
                          strokeJoin: StrokeJoin.round,
                        ),
                        Polyline(
                          points: tourPoints,
                          color: AppColors.primary,
                          strokeWidth: 3.5,
                          strokeCap: StrokeCap.round,
                          strokeJoin: StrokeJoin.round,
                        ),
                      ],
                    ),

                  // Selected Customer Direct Route Polyline
                  if (routePoints.length >= 2)
                    PolylineLayer(
                      polylines: [
                        // Soft glow underlay
                        Polyline(
                          points: routePoints,
                          color: const Color(0xFF2563EB).withAlpha(80),
                          strokeWidth: 8,
                          strokeCap: StrokeCap.round,
                          strokeJoin: StrokeJoin.round,
                        ),
                        // Main direct route line
                        Polyline(
                          points: routePoints,
                          color: const Color(0xFF2563EB),
                          strokeWidth: 4,
                          strokeCap: StrokeCap.round,
                          strokeJoin: StrokeJoin.round,
                        ),
                      ],
                    ),

                  // Markers
                  MarkerLayer(
                    markers: [
                      // Agent's live location marker (with heading cone)
                      if (_agentLocation != null)
                        Marker(
                          point: _agentLocation!,
                          width: 68,
                          height: 68,
                          alignment: Alignment.center,
                          child: AnimatedBuilder(
                            animation: _pulseController,
                            builder: (ctx, child) {
                              final wave = _pulseController.value;
                              return Stack(
                                alignment: Alignment.center,
                                children: [
                                  Container(
                                    width: 56 * wave,
                                    height: 56 * wave,
                                    decoration: BoxDecoration(
                                      shape: BoxShape.circle,
                                      color: const Color(0xFF2563EB)
                                          .withValues(alpha: (1 - wave) * 0.5),
                                    ),
                                  ),
                                  Column(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      Container(
                                        width: 26,
                                        height: 26,
                                        decoration: BoxDecoration(
                                          shape: BoxShape.circle,
                                          color: const Color(0xFF2563EB),
                                          border: Border.all(
                                            color: Colors.white,
                                            width: 2.5,
                                          ),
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
                                            angle: ((_headingDeg ?? 0) * math.pi) /
                                                180.0,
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
                                        padding: const EdgeInsets.symmetric(
                                          horizontal: 6,
                                          vertical: 1.5,
                                        ),
                                        decoration: BoxDecoration(
                                          color: const Color(0xFF1E3A8A),
                                          borderRadius: BorderRadius.circular(8),
                                          border: Border.all(
                                            color: Colors.white,
                                            width: 1,
                                          ),
                                        ),
                                        child: Text(
                                          t.x('map.you_are_here'),
                                          style: const TextStyle(
                                            color: Colors.white,
                                            fontSize: 8,
                                            fontWeight: FontWeight.w800,
                                          ),
                                        ),
                                      ),
                                    ],
                                  ),
                                ],
                              );
                            },
                          ),
                        ),

                      // Customer Photo Pins (with optional Smart Tour stop number)
                      for (final pin in filteredPins)
                        Marker(
                          point: pin.point,
                          width: _selectedCustomer?.customerId == pin.customerId
                              ? 74
                              : 64,
                          height:
                              _selectedCustomer?.customerId == pin.customerId
                                  ? 82
                                  : 72,
                          alignment: Alignment.topCenter,
                          child: GestureDetector(
                            onTap: () => _selectCustomer(pin),
                            child: Stack(
                              clipBehavior: Clip.none,
                              alignment: Alignment.topCenter,
                              children: [
                                _CustomerMapPinWidget(
                                  pin: pin,
                                  fmt: fmt,
                                  isSelected: _selectedCustomer?.customerId ==
                                      pin.customerId,
                                ),
                                if (tourIndexByCustomerId
                                    .containsKey(pin.customerId))
                                  Positioned(
                                    top: 0,
                                    right: 4,
                                    child: Container(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 5,
                                        vertical: 1.5,
                                      ),
                                      decoration: BoxDecoration(
                                        color: AppColors.primary,
                                        borderRadius: BorderRadius.circular(10),
                                        border: Border.all(
                                          color: Colors.white,
                                          width: 1.5,
                                        ),
                                      ),
                                      child: Text(
                                        '#${tourIndexByCustomerId[pin.customerId]}',
                                        style: const TextStyle(
                                          color: Colors.white,
                                          fontSize: 9,
                                          fontWeight: FontWeight.w900,
                                        ),
                                      ),
                                    ),
                                  ),
                              ],
                            ),
                          ),
                        ),
                    ],
                  ),
                ],
              ),

              // ── Top Bar: KPI Summary & Filter Chips ──────────────────────
              Positioned(
                top: 10,
                left: 12,
                right: 12,
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    // Dynamic KPI summary strip
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 14,
                        vertical: 8,
                      ),
                      decoration: BoxDecoration(
                        color: Colors.white.withAlpha(240),
                        borderRadius: BorderRadius.circular(14),
                        boxShadow: AppTokens.shadow,
                        border: Border.all(color: AppColors.border),
                      ),
                      child: Row(
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Text(
                                  t.x('map.active_customers'),
                                  style: AppTypography.extraTiny.copyWith(
                                    color: AppColors.textLight,
                                    fontWeight: FontWeight.w700,
                                    fontSize: 9,
                                  ),
                                ),
                                const SizedBox(height: 1),
                                Text(
                                  '${filteredPins.length} ${t.x('admin.points')}',
                                  style: AppTypography.bodySmall.copyWith(
                                    fontWeight: FontWeight.w800,
                                    color: AppColors.textPrimary,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          Container(
                            width: 1,
                            height: 26,
                            color: AppColors.border,
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Text(
                                  t.x('map.total_due'),
                                  style: AppTypography.extraTiny.copyWith(
                                    color: AppColors.textLight,
                                    fontWeight: FontWeight.w700,
                                    fontSize: 9,
                                  ),
                                ),
                                const SizedBox(height: 1),
                                Text(
                                  fmt.format(totalDue),
                                  style: AppTypography.bodySmall.copyWith(
                                    fontWeight: FontWeight.w800,
                                    color: const Color(0xFFEF4444),
                                  ),
                                ),
                              ],
                            ),
                          ),
                          Container(
                            width: 1,
                            height: 26,
                            color: AppColors.border,
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Text(
                                  t.x('map.total_collected'),
                                  style: AppTypography.extraTiny.copyWith(
                                    color: AppColors.textLight,
                                    fontWeight: FontWeight.w700,
                                    fontSize: 9,
                                  ),
                                ),
                                const SizedBox(height: 1),
                                Text(
                                  fmt.format(totalCollected),
                                  style: AppTypography.bodySmall.copyWith(
                                    fontWeight: FontWeight.w800,
                                    color: const Color(0xFF10B981),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 8),

                    // Filter Chips Row + Smart Tour / Telemetry strip
                    SingleChildScrollView(
                      scrollDirection: Axis.horizontal,
                      child: Row(
                        children: [
                          _FilterPill(
                            label: '${t.x('map.all_filter')} (${allPins.length})',
                            selected: _filter == 'all',
                            onTap: () => setState(() => _filter = 'all'),
                          ),
                          const SizedBox(width: 6),
                          _FilterPill(
                            label: '${t.x('map.nearby_filter')} ($nearbyCount)',
                            selected: _filter == 'nearby',
                            activeColor: const Color(0xFF2563EB),
                            onTap: () => setState(() => _filter = 'nearby'),
                          ),
                          const SizedBox(width: 6),
                          _FilterPill(
                            label: '${t.x('map.due_filter')} ($dueCount)',
                            selected: _filter == 'due',
                            activeColor: const Color(0xFFF59E0B),
                            onTap: () => setState(() => _filter = 'due'),
                          ),
                          const SizedBox(width: 6),
                          _FilterPill(
                            label: '${t.x('map.overdue_filter')} ($overdueCount)',
                            selected: _filter == 'overdue',
                            activeColor: const Color(0xFFEF4444),
                            onTap: () => setState(() => _filter = 'overdue'),
                          ),
                          const SizedBox(width: 6),
                          _FilterPill(
                            label: '${t.x('map.paid_filter')} ($paidCount)',
                            selected: _filter == 'paid',
                            activeColor: const Color(0xFF10B981),
                            onTap: () => setState(() => _filter = 'paid'),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 6),
                    // Live GPS Telemetry & Smart Tour Summary Bar
                    Row(
                      children: [
                        Expanded(
                          child: GestureDetector(
                            onTap: () {
                              if (_agentLocation != null) {
                                final coords = GpsGeo.formatCoords(
                                  _agentLocation!.latitude,
                                  _agentLocation!.longitude,
                                );
                                Clipboard.setData(ClipboardData(text: coords));
                                ScaffoldMessenger.of(context).showSnackBar(
                                  SnackBar(content: Text(t.x('map.coords_copied'))),
                                );
                              } else {
                                _fetchAgentLocation(promptIfDisabled: true);
                              }
                            },
                            child: Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 10,
                                vertical: 5,
                              ),
                              decoration: BoxDecoration(
                                color: AppColors.surface.withAlpha(238),
                                borderRadius: BorderRadius.circular(10),
                                border: Border.all(color: AppColors.border),
                                boxShadow: AppTokens.shadow,
                              ),
                              child: Row(
                                children: [
                                  Icon(
                                    _agentLocation != null
                                        ? Icons.gps_fixed_rounded
                                        : Icons.gps_off_rounded,
                                    size: 13,
                                    color: _agentLocation != null
                                        ? const Color(0xFF10B981)
                                        : AppColors.warning,
                                  ),
                                  const SizedBox(width: 6),
                                  Expanded(
                                    child: Text(
                                      _agentLocation != null
                                          ? '${t.x('map.you_are_here')} · ±${(_accuracyM ?? 0).round()}m · ${speedKmh.toStringAsFixed(0)} km/h'
                                          : t.x('map.gps_needed_hint'),
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: AppTypography.extraTiny.copyWith(
                                        color: AppColors.textPrimary,
                                        fontWeight: FontWeight.w700,
                                        fontSize: 10,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(width: 6),
                        GestureDetector(
                          onTap: () => isAlways
                              ? null
                              : _upgradeToAlwaysGps(t),
                          child: Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 8,
                              vertical: 5,
                            ),
                            decoration: BoxDecoration(
                              color: (isAlways
                                      ? const Color(0xFF10B981)
                                      : AppColors.warning)
                                  .withAlpha(24),
                              borderRadius: BorderRadius.circular(10),
                              border: Border.all(
                                color: (isAlways
                                        ? const Color(0xFF10B981)
                                        : AppColors.warning)
                                    .withAlpha(90),
                              ),
                            ),
                            child: Text(
                              isAlways
                                  ? t.x('map.gps_bg_on')
                                  : t.x('map.gps_fg_only'),
                              style: AppTypography.extraTiny.copyWith(
                                color: isAlways
                                    ? const Color(0xFF10B981)
                                    : AppColors.warning,
                                fontWeight: FontWeight.w800,
                                fontSize: 9.5,
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                    if (_showSmartTour && tour.stops.isNotEmpty) ...[
                      const SizedBox(height: 6),
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 10,
                          vertical: 6,
                        ),
                        decoration: BoxDecoration(
                          color: AppColors.primary,
                          borderRadius: BorderRadius.circular(10),
                          boxShadow: AppTokens.shadow,
                        ),
                        child: Row(
                          children: [
                            const Icon(
                              Icons.route_rounded,
                              size: 14,
                              color: Colors.white,
                            ),
                            const SizedBox(width: 6),
                            Expanded(
                              child: Text(
                                '${t.x('map.smart_tour')}: ${tour.stops.length} ${t.x('map.tour_stops')} · ${GpsGeo.formatDistance(tour.totalMeters)} · ${GpsGeo.formatEta(tour.totalMeters)}',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  color: Colors.white,
                                  fontSize: 10.5,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ),
                            GestureDetector(
                              onTap: () => _selectCustomer(tour.stops.first),
                              child: Text(
                                t.x('map.nearest_stop'),
                                style: const TextStyle(
                                  color: Colors.white,
                                  fontSize: 10.5,
                                  fontWeight: FontWeight.w900,
                                  decoration: TextDecoration.underline,
                                  decorationColor: Colors.white,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ],
                ),
              ),

              // ── Floating Field Controls Stack (Right side) ────────────────
              Positioned(
                bottom: _selectedCustomer != null
                    ? 245
                    : (allPins.isEmpty ? 156 : 18),
                right: 14,
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.end,
                  children: [
                    if (_selectedCustomer != null)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: FloatingActionButton.small(
                          heroTag: 'clear_route_btn',
                          backgroundColor: Colors.white,
                          foregroundColor: const Color(0xFFEF4444),
                          elevation: 3,
                          onPressed: _clearSelectedCustomer,
                          tooltip: t.x('map.clear_route'),
                          child: const Icon(Icons.close_rounded, size: 20),
                        ),
                      ),
                    // Street / Satellite Switcher
                    Padding(
                      padding: const EdgeInsets.only(bottom: 8),
                      child: _MapToolPill(
                        icon: _satelliteMode
                            ? Icons.map_outlined
                            : Icons.satellite_alt_rounded,
                        label: _satelliteMode
                            ? t.x('map.street_view')
                            : t.x('map.satellite_view'),
                        active: _satelliteMode,
                        onTap: () =>
                            setState(() => _satelliteMode = !_satelliteMode),
                      ),
                    ),
                    // Radar Rings toggle
                    if (_agentLocation != null)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: _MapToolPill(
                          icon: Icons.radar_rounded,
                          label: t.x('map.radar_rings'),
                          active: _showRadarRings,
                          onTap: () =>
                              setState(() => _showRadarRings = !_showRadarRings),
                        ),
                      ),
                    // Smart Route Tour toggle
                    if (_agentLocation != null &&
                        filteredPins.any((p) => !p.isPaid))
                      Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: _MapToolPill(
                          icon: Icons.alt_route_rounded,
                          label: t.x('map.smart_tour'),
                          active: _showSmartTour,
                          onTap: () =>
                              setState(() => _showSmartTour = !_showSmartTour),
                        ),
                      ),
                    // Nearest Stop quick jump
                    if (_agentLocation != null &&
                        filteredPins.any((p) => !p.isPaid))
                      Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: FloatingActionButton.small(
                          heroTag: 'nearest_stop_btn',
                          backgroundColor: Colors.white,
                          foregroundColor: const Color(0xFF2563EB),
                          elevation: 3,
                          onPressed: () {
                            final stops =
                                _computeSmartTour(filteredPins).stops;
                            if (stops.isNotEmpty) {
                              _selectCustomer(stops.first);
                            }
                          },
                          tooltip: t.x('map.nearest_stop'),
                          child: const Icon(Icons.near_me_rounded, size: 19),
                        ),
                      ),
                    // Fit All Pins button
                    if (filteredPins.isNotEmpty)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: FloatingActionButton.small(
                          heroTag: 'fit_all_pins_btn',
                          backgroundColor: Colors.white,
                          foregroundColor: AppColors.textPrimary,
                          elevation: 3,
                          onPressed: () {
                            setState(() => _followAgent = false);
                            _fitAllPins(filteredPins);
                          },
                          tooltip: 'Fit All Customers',
                          child: const Icon(Icons.crop_free_rounded, size: 20),
                        ),
                      ),
                    // My Location / Follow-Me button
                    FloatingActionButton(
                      heroTag: 'my_location_btn',
                      backgroundColor: _followAgent
                          ? const Color(0xFF2563EB)
                          : AppColors.primary,
                      foregroundColor: Colors.white,
                      elevation: 4,
                      onPressed: () async {
                        await _fetchAgentLocation(promptIfDisabled: true);
                        if (_agentLocation != null && mounted) {
                          setState(() => _followAgent = !_followAgent);
                          _mapController.move(_agentLocation!, 16);
                        }
                      },
                      tooltip: _followAgent
                          ? t.x('map.follow_me')
                          : t.x('map.my_location'),
                      child: _locatingAgent
                          ? const SizedBox(
                              width: 22,
                              height: 22,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: Colors.white,
                              ),
                            )
                          : Icon(
                              _followAgent
                                  ? Icons.gps_fixed_rounded
                                  : Icons.my_location_rounded,
                              size: 22,
                            ),
                    ),
                  ],
                ),
              ),

              // ── Bottom Empty-Pins Guide (Never hides the live map!) ───────
              if (allPins.isEmpty && _selectedCustomer == null)
                Positioned(
                  bottom: 14,
                  left: 12,
                  right: 12,
                  child: Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: AppColors.surface,
                      borderRadius: BorderRadius.circular(18),
                      border: Border.all(color: AppColors.border),
                      boxShadow: AppTokens.shadowLg,
                    ),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Container(
                              width: 36,
                              height: 36,
                              decoration: BoxDecoration(
                                color: const Color(0xFF2563EB).withAlpha(24),
                                borderRadius: BorderRadius.circular(10),
                              ),
                              child: const Icon(
                                Icons.my_location_rounded,
                                color: Color(0xFF2563EB),
                                size: 20,
                              ),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    _agentLocation != null
                                        ? t.x('map.no_customer_pins_you')
                                        : t.x('map.no_customers_found'),
                                    style: AppTypography.caption.copyWith(
                                      fontWeight: FontWeight.w800,
                                      color: AppColors.textPrimary,
                                    ),
                                  ),
                                  const SizedBox(height: 2),
                                  Text(
                                    _agentLocation != null
                                        ? GpsGeo.formatCoords(
                                            _agentLocation!.latitude,
                                            _agentLocation!.longitude,
                                          )
                                        : t.x('map.gps_needed_hint'),
                                    style: AppTypography.extraTiny.copyWith(
                                      color: AppColors.textSecondary,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        Row(
                          children: [
                            Expanded(
                              child: FilledButton.icon(
                                onPressed: () => _openGeotaggerSheet(t),
                                icon: const Icon(
                                  Icons.add_location_alt_rounded,
                                  size: 16,
                                ),
                                label: Text(t.x('map.geotag_customer')),
                                style: FilledButton.styleFrom(
                                  backgroundColor: AppColors.primary,
                                  padding: const EdgeInsets.symmetric(
                                    vertical: 10,
                                  ),
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            OutlinedButton.icon(
                              onPressed: () => context.go('/collection'),
                              icon: const Icon(Icons.list_alt_rounded, size: 16),
                              label: Text(t.x('nav.collection')),
                              style: OutlinedButton.styleFrom(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 12,
                                  vertical: 10,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),

              // ── Bottom Selected Customer Card ─────────────────────────────
              if (_selectedCustomer != null)
                Positioned(
                  bottom: 12,
                  left: 12,
                  right: 12,
                  child: _SelectedCustomerCard(
                    pin: _selectedCustomer!,
                    distance: _calculateDistance(_selectedCustomer!.point),
                    distanceStr: _formatDistance(
                      _calculateDistance(_selectedCustomer!.point),
                    ),
                    travelTimeStr: _formatTravelTime(
                      _calculateDistance(_selectedCustomer!.point),
                    ),
                    fmt: fmt,
                    t: t,
                    onDirections: () => _launchDirections(_selectedCustomer!),
                    onCall: () => _callPhone(_selectedCustomer!.phone),
                    onCollect: () => _openQuickCollect(_selectedCustomer!),
                    onClose: _clearSelectedCustomer,
                  ),
                ),
            ],
          );
        },
      ),
      bottomNavigationBar: const AppBottomNav(currentRoute: '/tracking'),
    );
  }
}

class _MapToolPill extends StatelessWidget {
  const _MapToolPill({
    required this.icon,
    required this.label,
    required this.active,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final bool active;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Material(
        elevation: 3,
        borderRadius: BorderRadius.circular(20),
        color: active ? AppColors.primary : AppColors.surface,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(
                icon,
                size: 14,
                color: active ? Colors.white : AppColors.textPrimary,
              ),
              const SizedBox(width: 5),
              Text(
                label,
                style: TextStyle(
                  fontSize: 10.5,
                  fontWeight: FontWeight.w700,
                  color: active ? Colors.white : AppColors.textPrimary,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Bottom sheet allowing field agents to drop GPS pins onto active customers
/// who don't have coordinates yet — either at the agent's current GPS spot
/// or via [LocationPickerScreen].
class _GeotagCustomerSheet extends ConsumerStatefulWidget {
  const _GeotagCustomerSheet({
    required this.agentLocation,
    required this.t,
    required this.onSaved,
  });

  final LatLng? agentLocation;
  final T t;
  final void Function(bool pendingApproval) onSaved;

  @override
  ConsumerState<_GeotagCustomerSheet> createState() =>
      _GeotagCustomerSheetState();
}

class _GeotagCustomerSheetState extends ConsumerState<_GeotagCustomerSheet> {
  String _query = '';
  String? _savingCustomerId;

  Future<void> _saveLatLng(Customer c, double lat, double lng) async {
    setState(() => _savingCustomerId = c.id);
    try {
      final updated = await ref.read(customerServiceProvider).update(c.id, {
        'lat': lat,
        'lng': lng,
      });
      if (!mounted) return;
      Navigator.pop(context);
      widget.onSaved(updated == null);
    } catch (e) {
      if (!mounted) return;
      setState(() => _savingCustomerId = null);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.toString())),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final async = ref.watch(unpinnedActiveCustomersProvider);
    final t = widget.t;

    return SafeArea(
      child: DraggableScrollableSheet(
        initialChildSize: 0.62,
        minChildSize: 0.4,
        maxChildSize: 0.9,
        expand: false,
        builder: (ctx, scrollCtrl) => Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
          child: Column(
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
              const SizedBox(height: 12),
              Text(t.x('map.geotag_customer'), style: AppTypography.sectionTitle),
              const SizedBox(height: 8),
              TextField(
                decoration: InputDecoration(
                  hintText: t.x('map.search_customer'),
                  prefixIcon: const Icon(Icons.search_rounded, size: 18),
                  isDense: true,
                  border: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                ),
                onChanged: (v) => setState(() => _query = v.trim().toLowerCase()),
              ),
              const SizedBox(height: 10),
              Expanded(
                child: async.when(
                  loading: () => const Center(child: CircularProgressIndicator()),
                  error: (e, _) => Center(child: Text(e.toString())),
                  data: (customers) {
                    final filtered = _query.isEmpty
                        ? customers
                        : customers
                            .where(
                              (c) =>
                                  c.name.toLowerCase().contains(_query) ||
                                  c.customerCode.toLowerCase().contains(_query),
                            )
                            .toList();
                    if (filtered.isEmpty) {
                      return Center(
                        child: Text(
                          t.x('map.all_customers_pinned'),
                          style: AppTypography.caption.copyWith(
                            color: AppColors.textSecondary,
                          ),
                          textAlign: TextAlign.center,
                        ),
                      );
                    }
                    return ListView.separated(
                      controller: scrollCtrl,
                      itemCount: filtered.length,
                      separatorBuilder: (_, __) => const SizedBox(height: 8),
                      itemBuilder: (_, i) {
                        final c = filtered[i];
                        final saving = _savingCustomerId == c.id;
                        return Container(
                          padding: const EdgeInsets.all(10),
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
                                      c.name,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: AppTypography.bodySmall.copyWith(
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                    Text(
                                      '${c.customerCode}${c.routeName != null ? ' · ${c.routeName}' : ''}',
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: AppTypography.extraTiny.copyWith(
                                        color: AppColors.textSecondary,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              if (saving)
                                const SizedBox(
                                  width: 22,
                                  height: 22,
                                  child: CircularProgressIndicator(strokeWidth: 2),
                                )
                              else ...[
                                if (widget.agentLocation != null)
                                  TextButton.icon(
                                    onPressed: () => _saveLatLng(
                                      c,
                                      widget.agentLocation!.latitude,
                                      widget.agentLocation!.longitude,
                                    ),
                                    icon: const Icon(
                                      Icons.my_location_rounded,
                                      size: 14,
                                    ),
                                    label: Text(
                                      t.x('map.set_gps_here'),
                                      style: const TextStyle(fontSize: 11),
                                    ),
                                  ),
                                IconButton(
                                  tooltip: t.x('map.pick_on_map'),
                                  icon: Icon(
                                    Icons.map_outlined,
                                    color: AppColors.primary,
                                    size: 20,
                                  ),
                                  onPressed: () async {
                                    final picked =
                                        await Navigator.push<PickedLocation>(
                                      context,
                                      MaterialPageRoute(
                                        builder: (_) => LocationPickerScreen(
                                          initialLat: widget.agentLocation?.latitude,
                                          initialLng: widget.agentLocation?.longitude,
                                          title: c.name,
                                        ),
                                      ),
                                    );
                                    if (picked != null && mounted) {
                                      await _saveLatLng(c, picked.lat, picked.lng);
                                    }
                                  },
                                ),
                              ],
                            ],
                          ),
                        );
                      },
                    );
                  },
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

// ── Customer Map Marker Widget ────────────────────────────────────────────────
class _CustomerMapPinWidget extends ConsumerWidget {
  const _CustomerMapPinWidget({
    required this.pin,
    required this.fmt,
    required this.isSelected,
  });

  final CustomerMapPin pin;
  final NumberFormat fmt;
  final bool isSelected;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final hasPhoto =
        pin.customerPhoto != null && pin.customerPhoto!.trim().isNotEmpty;
    final statusColor = pin.statusColor;

    final amountText = pin.isPaid
        ? 'PAID'
        : pin.dueAmount > 0
            ? fmt.format(pin.dueAmount)
            : '₹0';

    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        // Avatar circle with border
        AnimatedContainer(
          duration: const Duration(milliseconds: 200),
          width: isSelected ? 44 : 38,
          height: isSelected ? 44 : 38,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: Colors.white,
            border: Border.all(
              color: statusColor,
              width: isSelected ? 3.5 : 2.5,
            ),
            boxShadow: [
              BoxShadow(
                color: isSelected
                    ? statusColor.withAlpha(120)
                    : Colors.black.withAlpha(50),
                blurRadius: isSelected ? 8 : 4,
                spreadRadius: isSelected ? 2 : 0,
                offset: const Offset(0, 2),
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
                    color: statusColor.withAlpha(30),
                    alignment: Alignment.center,
                    child: Text(
                      pin.customerName.isNotEmpty
                          ? pin.customerName[0].toUpperCase()
                          : '?',
                      style: TextStyle(
                        color: statusColor,
                        fontWeight: FontWeight.w800,
                        fontSize: isSelected ? 18 : 15,
                      ),
                    ),
                  ),
          ),
        ),

        // Downward pointer tail
        CustomPaint(
          size: const Size(10, 5),
          painter: _PointerPainter(color: statusColor),
        ),

        const SizedBox(height: 2),

        // Compact Amount Pill Tag
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(8),
            border: Border.all(
              color: statusColor.withAlpha(140),
              width: 1,
            ),
            boxShadow: const [
              BoxShadow(
                color: Colors.black26,
                blurRadius: 3,
                offset: Offset(0, 1),
              ),
            ],
          ),
          child: Text(
            amountText,
            style: TextStyle(
              color: statusColor,
              fontWeight: FontWeight.w800,
              fontSize: 9.5,
              letterSpacing: 0.2,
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

// ── Filter Pill ───────────────────────────────────────────────────────────────
class _FilterPill extends StatelessWidget {
  const _FilterPill({
    required this.label,
    required this.selected,
    required this.onTap,
    this.activeColor,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;
  final Color? activeColor;

  @override
  Widget build(BuildContext context) {
    final col = activeColor ?? AppColors.primary;
    return GestureDetector(
      onTap: onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 160),
        padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 5),
        decoration: BoxDecoration(
          color: selected ? col : Colors.white.withAlpha(235),
          borderRadius: BorderRadius.circular(20),
          border: Border.all(
            color: selected ? col : AppColors.border,
            width: 1,
          ),
          boxShadow: selected
              ? [
                  BoxShadow(
                    color: col.withAlpha(80),
                    blurRadius: 6,
                    offset: const Offset(0, 2),
                  ),
                ]
              : AppTokens.shadow,
        ),
        child: Text(
          label,
          style: AppTypography.extraTiny.copyWith(
            color: selected ? Colors.white : AppColors.textPrimary,
            fontWeight: selected ? FontWeight.w800 : FontWeight.w600,
            fontSize: 10.5,
          ),
        ),
      ),
    );
  }
}

// ── Selected Customer Bottom Card ─────────────────────────────────────────────
class _SelectedCustomerCard extends ConsumerWidget {
  const _SelectedCustomerCard({
    required this.pin,
    required this.distance,
    required this.distanceStr,
    required this.travelTimeStr,
    required this.fmt,
    required this.t,
    required this.onDirections,
    required this.onCall,
    required this.onCollect,
    required this.onClose,
  });

  final CustomerMapPin pin;
  final double? distance;
  final String distanceStr;
  final String travelTimeStr;
  final NumberFormat fmt;
  final T t;
  final VoidCallback onDirections;
  final VoidCallback onCall;
  final VoidCallback onCollect;
  final VoidCallback onClose;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final hasPhoto =
        pin.customerPhoto != null && pin.customerPhoto!.trim().isNotEmpty;
    final statusColor = pin.statusColor;

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(20),
        boxShadow: AppTokens.shadowLg,
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Header: Avatar, Name, Code, Close button
          Row(
            children: [
              // Avatar
              Container(
                width: 50,
                height: 50,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: AppColors.background,
                  border: Border.all(color: statusColor, width: 2.5),
                ),
                child: ClipOval(
                  child: hasPhoto
                      ? Image(
                          image: authedImage(ref, pin.customerPhoto!),
                          fit: BoxFit.cover,
                        )
                      : Container(
                          color: statusColor.withAlpha(30),
                          alignment: Alignment.center,
                          child: Text(
                            pin.customerName.isNotEmpty
                                ? pin.customerName[0].toUpperCase()
                                : '?',
                            style: TextStyle(
                              color: statusColor,
                              fontWeight: FontWeight.w800,
                              fontSize: 20,
                            ),
                          ),
                        ),
                ),
              ),
              const SizedBox(width: 12),

              // Customer details
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      pin.customerName,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: AppTypography.sectionTitle.copyWith(fontSize: 16),
                    ),
                    const SizedBox(height: 2),
                    Row(
                      children: [
                        Text(
                          pin.customerCode,
                          style: AppTypography.extraTiny.copyWith(
                            color: AppColors.textSecondary,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        if (pin.routeName != null &&
                            pin.routeName!.isNotEmpty) ...[
                          const SizedBox(width: 6),
                          Container(
                            width: 3,
                            height: 3,
                            decoration: BoxDecoration(
                              shape: BoxShape.circle,
                              color: AppColors.textLight,
                            ),
                          ),
                          const SizedBox(width: 6),
                          Flexible(
                            child: Text(
                              pin.routeName!,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: AppTypography.extraTiny.copyWith(
                                color: AppColors.primary,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ),
                        ],
                      ],
                    ),
                  ],
                ),
              ),

              // Close button
              IconButton(
                icon: Icon(
                  Icons.close_rounded,
                  size: 20,
                  color: AppColors.textLight,
                ),
                onPressed: onClose,
                padding: EdgeInsets.zero,
                constraints: const BoxConstraints(),
              ),
            ],
          ),

          const SizedBox(height: 12),

          // Distance and status pill row
          Row(
            children: [
              // Status Badge
              Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(
                  color: statusColor.withAlpha(25),
                  borderRadius: BorderRadius.circular(6),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Container(
                      width: 6,
                      height: 6,
                      decoration: BoxDecoration(
                        color: statusColor,
                        shape: BoxShape.circle,
                      ),
                    ),
                    const SizedBox(width: 5),
                    Text(
                      pin.isPaid
                          ? t.x('map.paid_filter').toUpperCase()
                          : pin.isOverdue
                              ? t.x('map.overdue_filter').toUpperCase()
                              : t.x('map.due_filter').toUpperCase(),
                      style: AppTypography.extraTiny.copyWith(
                        color: statusColor,
                        fontWeight: FontWeight.w800,
                        fontSize: 9.5,
                      ),
                    ),
                  ],
                ),
              ),

              const SizedBox(width: 8),

              // Distance & Travel Time Chip
              if (distanceStr.isNotEmpty) ...[
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                  decoration: BoxDecoration(
                    color: const Color(0xFF2563EB).withAlpha(20),
                    borderRadius: BorderRadius.circular(6),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Icon(
                        Icons.near_me_rounded,
                        size: 11,
                        color: Color(0xFF2563EB),
                      ),
                      const SizedBox(width: 4),
                      Text(
                        '$distanceStr · $travelTimeStr',
                        style: AppTypography.extraTiny.copyWith(
                          color: const Color(0xFF2563EB),
                          fontWeight: FontWeight.w800,
                          fontSize: 9.5,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ],
          ),

          const SizedBox(height: 12),

          // Dues & Collection Balance Strip
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            decoration: BoxDecoration(
              color: AppColors.background,
              borderRadius: BorderRadius.circular(10),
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
                          fontSize: 9,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        fmt.format(pin.dueAmount),
                        style: AppTypography.bodyLarge.copyWith(
                          fontWeight: FontWeight.w800,
                          color: pin.isPaid
                              ? AppColors.textSecondary
                              : const Color(0xFFEF4444),
                        ),
                      ),
                    ],
                  ),
                ),
                Container(width: 1, height: 28, color: AppColors.border),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        t.x('map.collected_label').toUpperCase(),
                        style: AppTypography.extraTiny.copyWith(
                          color: AppColors.textLight,
                          fontWeight: FontWeight.w700,
                          fontSize: 9,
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
              ],
            ),
          ),

          const SizedBox(height: 14),

          // Action Buttons: Directions, Call, Collect
          Row(
            children: [
              // Directions button (Google Maps Navigation)
              Expanded(
                flex: 3,
                child: FilledButton.icon(
                  onPressed: onDirections,
                  icon: const Icon(Icons.navigation_rounded, size: 16),
                  label: Text(t.x('map.start_navigation')),
                  style: FilledButton.styleFrom(
                    backgroundColor: const Color(0xFF2563EB),
                    foregroundColor: Colors.white,
                    padding: const EdgeInsets.symmetric(vertical: 11),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(AppTokens.radiusSm),
                    ),
                  ),
                ),
              ),

              if (pin.phone != null && pin.phone!.isNotEmpty) ...[
                const SizedBox(width: 8),
                IconButton(
                  onPressed: onCall,
                  icon: const Icon(Icons.phone_rounded),
                  color: AppColors.primary,
                  style: IconButton.styleFrom(
                    backgroundColor: AppColors.primaryLight,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(AppTokens.radiusSm),
                    ),
                    padding: const EdgeInsets.all(11),
                  ),
                ),
              ],

              const SizedBox(width: 8),

              // Collect Now button
              IconButton(
                onPressed: onCollect,
                icon: const Icon(Icons.payments_rounded),
                color: Colors.white,
                style: IconButton.styleFrom(
                  backgroundColor: AppColors.success,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(AppTokens.radiusSm),
                  ),
                  padding: const EdgeInsets.all(11),
                ),
                tooltip: 'Collect Payment',
              ),
            ],
          ),
        ],
      ),
    );
  }
}
