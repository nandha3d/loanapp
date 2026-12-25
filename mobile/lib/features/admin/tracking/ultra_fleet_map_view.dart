import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:latlong2/latlong.dart';
import 'package:url_launcher/url_launcher.dart';

import 'package:zolofund/core/currency/currency_controller.dart';
import 'package:zolofund/core/theme/app_colors.dart';
import 'package:zolofund/core/theme/app_typography.dart';
import 'package:zolofund/data/models/agent_location.dart';
import 'package:zolofund/features/admin/tracking/route_map_provider.dart';
import 'package:zolofund/features/admin/tracking/route_playback_bar.dart';
import 'package:zolofund/shared/widgets/empty_state.dart';
import 'package:zolofund/shared/widgets/osm_attribution.dart';

/// Base map styles matching web LiveMapClient.
enum _BaseMapStyle {
  street(
    'Street',
    'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  ),
  light(
    'Light',
    'https://a.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png',
  ),
  satellite(
    'Satellite',
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  ),
  dark(
    'Dark',
    'https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png',
  );

  const _BaseMapStyle(this.label, this.url);
  final String label;
  final String url;
}

/// Ultra Fleet & Route-Wise Collection Map for mobile admins.
class UltraFleetMapView extends ConsumerStatefulWidget {
  const UltraFleetMapView({super.key, this.onSelectAgentId});
  final ValueChanged<String>? onSelectAgentId;

  @override
  ConsumerState<UltraFleetMapView> createState() => _UltraFleetMapViewState();
}

class _UltraFleetMapViewState extends ConsumerState<UltraFleetMapView> {
  final _mapCtrl = MapController();
  Timer? _pollTimer;
  _BaseMapStyle _style = _BaseMapStyle.street;
  bool _liveMode = true;
  bool _fittedOnce = false;
  String _viewMode = 'map'; // map | customers | routes
  String _filterSection = 'customers'; // customers | agents

  // Layer toggles
  bool _showAgents = true;
  bool _showTrails = true;
  bool _showCollections = true;
  bool _showPending = true;
  bool _showStops = true;
  bool _showMismatchLines = true;
  bool _showGeofence = false;
  bool _showHeatmap = false;

  // Optional replay overlay for a chosen agent
  String? _replayAgentId;
  AgentPing? _replayPing;
  List<AgentPing> _replayTravelled = const [];
  Map<String, dynamic>? _selectedPopup;

  @override
  void initState() {
    super.initState();
    _restartPolling();
  }

  void _restartPolling() {
    _pollTimer?.cancel();
    final sec = _liveMode ? 5 : 30;
    _pollTimer = Timer.periodic(Duration(seconds: sec), (_) {
      if (mounted) ref.invalidate(routeMapDataProvider);
    });
  }

  @override
  void dispose() {
    _pollTimer?.cancel();
    _mapCtrl.dispose();
    super.dispose();
  }

  void _fitBounds(RouteMapData data) {
    final pts = <LatLng>[];
    for (final a in data.agents) {
      final lat = (a['lat'] as num?)?.toDouble();
      final lng = (a['lng'] as num?)?.toDouble();
      if (lat != null && lng != null) pts.add(LatLng(lat, lng));
    }
    for (final c in data.collections) {
      final lat = (c['lat'] as num?)?.toDouble() ??
          (c['customerLat'] as num?)?.toDouble();
      final lng = (c['lng'] as num?)?.toDouble() ??
          (c['customerLng'] as num?)?.toDouble();
      if (lat != null && lng != null) pts.add(LatLng(lat, lng));
    }
    for (final p in data.pendingCustomers) {
      final lat = (p['lat'] as num?)?.toDouble();
      final lng = (p['lng'] as num?)?.toDouble();
      if (lat != null && lng != null) pts.add(LatLng(lat, lng));
    }
    if (pts.isEmpty) return;
    if (pts.length == 1) {
      _mapCtrl.move(pts.first, 15);
      return;
    }
    _mapCtrl.fitCamera(
      CameraFit.bounds(
        bounds: LatLngBounds.fromPoints(pts),
        padding: const EdgeInsets.all(44),
      ),
    );
  }

  Future<void> _openFilterSheet(RouteMapData data) async {
    final current = ref.read(routeMapFilterProvider);
    var next = current;
    final searchCtrl = TextEditingController(text: current.q);

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheet) => Padding(
          padding: EdgeInsets.fromLTRB(
            16,
            12,
            16,
            16 + MediaQuery.viewInsetsOf(ctx).bottom,
          ),
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Icon(Icons.filter_list_rounded, color: AppColors.primary),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text('Map Filters', style: AppTypography.sectionTitle),
                    ),
                    TextButton(
                      onPressed: () {
                        setSheet(() {
                          next = const RouteMapFilter();
                          searchCtrl.clear();
                        });
                      },
                      child: const Text('Reset'),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: searchCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Search agent, borrower, route',
                    prefixIcon: Icon(Icons.search_rounded),
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 12),
                Text('Date range', style: AppTypography.caption),
                const SizedBox(height: 6),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: [
                    for (final entry in const [
                      ('today', 'Today'),
                      ('yesterday', 'Yesterday'),
                      ('7d', '7 Days'),
                      ('30d', '30 Days'),
                    ])
                      ChoiceChip(
                        label: Text(entry.$2),
                        selected: next.datePreset == entry.$1,
                        onSelected: (_) =>
                            setSheet(() => next = next.copyWith(datePreset: entry.$1)),
                      ),
                    ActionChip(
                      label: const Text('Custom'),
                      onPressed: () async {
                        final now = DateTime.now();
                        final picked = await showDateRangePicker(
                          context: ctx,
                          firstDate: DateTime(now.year - 1),
                          lastDate: now,
                        );
                        if (picked != null) {
                          setSheet(
                            () => next = next.copyWith(
                              datePreset: 'custom',
                              customFrom: picked.start,
                              customTo: picked.end,
                            ),
                          );
                        }
                      },
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                DropdownButtonFormField<String?>(
                  initialValue: next.routeId,
                  decoration: const InputDecoration(
                    labelText: 'Route',
                    border: OutlineInputBorder(),
                  ),
                  items: [
                    const DropdownMenuItem<String?>(
                      value: null,
                      child: Text('All Routes'),
                    ),
                    ...data.availableRoutes.map(
                      (r) => DropdownMenuItem<String?>(
                        value: r.id,
                        child: Text(r.name),
                      ),
                    ),
                  ],
                  onChanged: (v) => setSheet(
                    () => next = v == null
                        ? next.copyWith(clearRoute: true)
                        : next.copyWith(routeId: v),
                  ),
                ),
                const SizedBox(height: 12),
                DropdownButtonFormField<String?>(
                  initialValue: next.agentId,
                  decoration: const InputDecoration(
                    labelText: 'Agent',
                    border: OutlineInputBorder(),
                  ),
                  items: [
                    const DropdownMenuItem<String?>(
                      value: null,
                      child: Text('All Agents'),
                    ),
                    ...data.availableAgents.map(
                      (a) => DropdownMenuItem<String?>(
                        value: a.id,
                        child: Text(a.name),
                      ),
                    ),
                  ],
                  onChanged: (v) => setSheet(
                    () => next = v == null
                        ? next.copyWith(clearAgent: true)
                        : next.copyWith(agentId: v),
                  ),
                ),
                const SizedBox(height: 12),
                Text('Agent Status', style: AppTypography.caption),
                const SizedBox(height: 4),
                Wrap(
                  spacing: 6,
                  children: [
                    for (final s in const ['all', 'online', 'offline', 'alerts'])
                      ChoiceChip(
                        label: Text(s.toUpperCase()),
                        selected: next.status == s,
                        onSelected: (_) =>
                            setSheet(() => next = next.copyWith(status: s)),
                      ),
                  ],
                ),
                const SizedBox(height: 10),
                Text('GPS Verification', style: AppTypography.caption),
                const SizedBox(height: 4),
                Wrap(
                  spacing: 6,
                  children: [
                    for (final s in const [
                      ('all', 'All'),
                      ('verified', 'Verified'),
                      ('mismatch', 'Mismatch'),
                      ('not_captured', 'No GPS'),
                    ])
                      ChoiceChip(
                        label: Text(s.$2),
                        selected: next.locationStatus == s.$1,
                        onSelected: (_) => setSheet(
                          () => next = next.copyWith(locationStatus: s.$1),
                        ),
                      ),
                  ],
                ),
                const SizedBox(height: 10),
                Text('Payment Mode', style: AppTypography.caption),
                const SizedBox(height: 4),
                Wrap(
                  spacing: 6,
                  children: [
                    for (final m in const ['all', 'cash', 'upi', 'bank'])
                      ChoiceChip(
                        label: Text(m.toUpperCase()),
                        selected: next.paymentMode == m,
                        onSelected: (_) =>
                            setSheet(() => next = next.copyWith(paymentMode: m)),
                      ),
                  ],
                ),
                const SizedBox(height: 16),
                SizedBox(
                  width: double.infinity,
                  child: FilledButton(
                    style: FilledButton.styleFrom(
                      backgroundColor: AppColors.primary,
                    ),
                    onPressed: () {
                      ref.read(routeMapFilterProvider.notifier).state =
                          next.copyWith(q: searchCtrl.text.trim());
                      _fittedOnce = false;
                      Navigator.pop(ctx);
                    },
                    child: const Text('Apply Filters'),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
    searchCtrl.dispose();
  }

  Future<void> _openLayersSheet() async {
    await showModalBottomSheet<void>(
      context: context,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheet) {
          Widget toggle(String label, bool val, ValueChanged<bool> onChanged) =>
              SwitchListTile(
                dense: true,
                title: Text(label, style: AppTypography.body),
                value: val,
                onChanged: (v) {
                  onChanged(v);
                  setSheet(() {});
                  setState(() {});
                },
              );
          return SafeArea(
            child: SingleChildScrollView(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('Map Style & Layers', style: AppTypography.sectionTitle),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 6,
                      children: [
                        for (final s in _BaseMapStyle.values)
                          ChoiceChip(
                            label: Text(s.label),
                            selected: _style == s,
                            onSelected: (_) {
                              setSheet(() {});
                              setState(() => _style = s);
                            },
                          ),
                      ],
                    ),
                    const Divider(),
                    toggle('Live Agents', _showAgents, (v) => _showAgents = v),
                    toggle('Movement Trails', _showTrails, (v) => _showTrails = v),
                    toggle('Collection Pins', _showCollections, (v) => _showCollections = v),
                    toggle('Pending Customer Stops', _showPending, (v) => _showPending = v),
                    toggle('Idle / Visit Stops', _showStops, (v) => _showStops = v),
                    toggle('Mismatch Connector Lines', _showMismatchLines, (v) => _showMismatchLines = v),
                    toggle('Geofence Radius Rings', _showGeofence, (v) => _showGeofence = v),
                    toggle('Collection Heatmap', _showHeatmap, (v) => _showHeatmap = v),
                  ],
                ),
              ),
            ),
          );
        },
      ),
    );
  }

  List<AgentPing> _pingsForReplay(RouteMapData data) {
    if (data.agents.isEmpty) return const [];
    final chosen = data.agents.firstWhere(
      (a) => '${a['agentId']}' == _replayAgentId,
      orElse: () => data.agents.first,
    );
    final rawPath = (chosen['path'] as List<dynamic>? ?? const []);
    return rawPath
        .whereType<Map<dynamic, dynamic>>()
        .map((p) => AgentPing(
              lat: (p['lat'] as num).toDouble(),
              lng: (p['lng'] as num).toDouble(),
              capturedAt:
                  DateTime.tryParse('${p['capturedAt'] ?? ''}')?.toLocal() ??
                      DateTime.now(),
              speedMps: (p['speedMps'] as num?)?.toDouble(),
              accuracyM: (p['accuracyM'] as num?)?.toDouble(),
              isMocked: p['isMocked'] == true,
              breakBefore: p['breakBefore'] == true,
              pingType: p['pingType'] as String?,
            ),)
        .toList(growable: false);
  }

  @override
  Widget build(BuildContext context) {
    final async = ref.watch(routeMapDataProvider);
    final fmt = ref.watch(currencyFmtProvider);
    final filter = ref.watch(routeMapFilterProvider);

    return async.when(
      loading: () => const Center(child: CircularProgressIndicator()),
      error: (_, __) => Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const EmptyState(
              icon: Icons.cloud_off,
              title: 'Could not load fleet map',
              subtitle: 'Unable to fetch live tracking data. Please try again.',
            ),
            const SizedBox(height: 4),
            OutlinedButton.icon(
              icon: const Icon(Icons.refresh, size: 16),
              label: const Text('Retry'),
              onPressed: () => ref.invalidate(routeMapDataProvider),
            ),
          ],
        ),
      ),
      data: (data) {
        if (!_fittedOnce) {
          _fittedOnce = true;
          WidgetsBinding.instance.addPostFrameCallback((_) {
            if (mounted) _fitBounds(data);
          });
        }
        final replayPings = _pingsForReplay(data);
        final s = data.summary;
        final hasAnyMapPins = data.agents.any((a) => a['lat'] != null && a['lng'] != null) ||
            data.pendingCustomers.isNotEmpty ||
            data.collections.any(
              (c) =>
                  (c['lat'] != null && c['lng'] != null) ||
                  (c['customerLat'] != null && c['customerLng'] != null),
            );
        final hasActiveFilter = filter.routeId != null ||
            filter.agentId != null ||
            filter.status != 'all' ||
            filter.locationStatus != 'all' ||
            filter.paymentMode != 'all' ||
            filter.frequency != 'all' ||
            filter.paymentStatus != 'all' ||
            filter.q.isNotEmpty;

        return Column(
          children: [
            // ── Ultra-Detailed Collection Progress Summary Strip ──────────
            Container(
              margin: const EdgeInsets.fromLTRB(12, 8, 12, 6),
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: AppColors.border),
                boxShadow: [
                  BoxShadow(
                    color: Colors.black.withValues(alpha: 0.04),
                    blurRadius: 10,
                    offset: const Offset(0, 3),
                  ),
                ],
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: _SummaryStatPill(
                          label: 'COLLECTED',
                          countText: '${s.totalCustomersCollected} paid',
                          amountText: fmt.format(s.totalCollected),
                          color: const Color(0xFF16A34A),
                          bgColor: const Color(0xFFDCFCE7),
                          icon: Icons.check_circle_rounded,
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: _SummaryStatPill(
                          label: 'TO COLLECT',
                          countText: '${s.totalCustomersPending} pending',
                          amountText: fmt.format(s.totalPendingAmount),
                          color: const Color(0xFFDC2626),
                          bgColor: const Color(0xFFFEE2E2),
                          icon: Icons.schedule_rounded,
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: _SummaryStatPill(
                          label: 'OVERDUE',
                          countText: '${s.totalCustomersOverdue} due',
                          amountText: fmt.format(s.totalOverdueAmount),
                          color: const Color(0xFFD97706),
                          bgColor: const Color(0xFFFEF3C7),
                          icon: Icons.warning_amber_rounded,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Expanded(
                        child: ClipRRect(
                          borderRadius: BorderRadius.circular(999),
                          child: LinearProgressIndicator(
                            value: (s.collectionProgressPct / 100).clamp(0.0, 1.0),
                            minHeight: 6,
                            backgroundColor: AppColors.border,
                            valueColor: const AlwaysStoppedAnimation(Color(0xFF16A34A)),
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Text(
                        '${s.totalCustomersCollected}/${s.totalCustomersCount} (${s.collectionProgressPct}%) · Agents ${s.onlineAgents}/${s.totalAgents}',
                        style: AppTypography.extraTiny.copyWith(
                          fontWeight: FontWeight.w700,
                          color: AppColors.textSecondary,
                          fontFeatures: const [FontFeature.tabularFigures()],
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),

            // ── Primary 2-Section Filter Switch (Customers | Agents) + View Modes ──
            Padding(
              padding: const EdgeInsets.fromLTRB(12, 0, 12, 6),
              child: Row(
                children: [
                  Expanded(
                    child: Container(
                      padding: const EdgeInsets.all(3),
                      decoration: BoxDecoration(
                        color: AppColors.surface,
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(color: AppColors.border),
                      ),
                      child: Row(
                        children: [
                          Expanded(
                            child: _SegmentButton(
                              label: 'Customers (${s.totalCustomersCount})',
                              icon: Icons.groups_rounded,
                              selected: _filterSection == 'customers',
                              onTap: () => setState(() => _filterSection = 'customers'),
                            ),
                          ),
                          Expanded(
                            child: _SegmentButton(
                              label: 'Agents (${s.onlineAgents}/${s.totalAgents})',
                              icon: Icons.person_pin_circle_rounded,
                              selected: _filterSection == 'agents',
                              onTap: () => setState(() => _filterSection = 'agents'),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  _MapFab(
                    icon: Icons.filter_list_rounded,
                    tooltip: hasActiveFilter ? 'Filters (active)' : 'More Filters',
                    onTap: () => _openFilterSheet(data),
                  ),
                  const SizedBox(width: 6),
                  _MapFab(
                    icon: Icons.layers_outlined,
                    tooltip: 'Map Style & Layers',
                    onTap: _openLayersSheet,
                  ),
                ],
              ),
            ),

            // ── Section-Specific Ultra Filters ────────────────────────────
            if (_filterSection == 'customers')
              _buildCustomerFilters(data, filter)
            else
              _buildAgentFilters(data, filter),

            // ── View Mode Bar (Map | Customer List | Routes | Live) ───────
            Padding(
              padding: const EdgeInsets.fromLTRB(12, 2, 12, 6),
              child: SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: [
                    ChoiceChip(
                      avatar: const Icon(Icons.map_outlined, size: 15),
                      label: const Text('Map'),
                      selected: _viewMode == 'map',
                      onSelected: (_) => setState(() => _viewMode = 'map'),
                    ),
                    const SizedBox(width: 6),
                    ChoiceChip(
                      avatar: const Icon(Icons.list_alt_rounded, size: 15),
                      label: Text('Customers (${data.customers.length})'),
                      selected: _viewMode == 'customers',
                      onSelected: (_) => setState(() => _viewMode = 'customers'),
                    ),
                    const SizedBox(width: 6),
                    ChoiceChip(
                      avatar: const Icon(Icons.route_outlined, size: 15),
                      label: Text('Routes (${data.routes.length})'),
                      selected: _viewMode == 'routes',
                      onSelected: (_) => setState(() => _viewMode = 'routes'),
                    ),
                    const SizedBox(width: 6),
                    ActionChip(
                      avatar: Icon(
                        Icons.circle,
                        size: 9,
                        color: _liveMode ? AppColors.success : AppColors.textLight,
                      ),
                      label: Text(_liveMode ? '5s Live' : '30s'),
                      onPressed: () {
                        setState(() => _liveMode = !_liveMode);
                        _restartPolling();
                      },
                    ),
                    if (hasActiveFilter) ...[
                      const SizedBox(width: 6),
                      ActionChip(
                        avatar: const Icon(Icons.close_rounded, size: 15),
                        label: const Text('Reset'),
                        onPressed: () {
                          ref.read(routeMapFilterProvider.notifier).state =
                              const RouteMapFilter();
                          setState(() => _fittedOnce = false);
                        },
                      ),
                    ],
                  ],
                ),
              ),
            ),

            if (_viewMode == 'routes')
              Expanded(child: _buildRoutesList(data, fmt))
            else if (_viewMode == 'customers')
              Expanded(child: _buildCustomersList(data, fmt))
            else
              Expanded(
                child: Column(
                  children: [
                    Expanded(
                      child: Stack(
                        children: [
                          FlutterMap(
                            mapController: _mapCtrl,
                            options: MapOptions(
                              initialCenter: const LatLng(20.5937, 78.9629),
                              initialZoom: 5,
                              onTap: (_, __) => setState(() => _selectedPopup = null),
                            ),
                            children: [
                              TileLayer(
                                urlTemplate: _style.url,
                                userAgentPackageName: 'com.zolofund.app',
                              ),
                              const OsmAttribution(),
                              if (_showHeatmap) _buildHeatmapLayer(data),
                              if (_showGeofence) _buildGeofenceLayer(data),
                              if (_showTrails) _buildTrailsLayer(data),
                              if (_replayTravelled.length >= 2)
                                PolylineLayer(
                                  polylines: [
                                    for (final segment in trailSegments(_replayTravelled))
                                      Polyline(
                                      points: [
                                        for (final p in segment)
                                          LatLng(p.lat, p.lng),
                                      ],
                                      strokeWidth: 5,
                                      color: AppColors.primary,
                                    ),
                                  ],
                                ),
                              if (_showMismatchLines) _buildMismatchLines(data),
                              MarkerLayer(markers: _buildMarkers(data, fmt)),
                            ],
                          ),
                          // Floating Legend Pill
                          Positioned(
                            left: 10,
                            top: 10,
                            child: Container(
                              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                              decoration: BoxDecoration(
                                color: AppColors.surface.withValues(alpha: 0.94),
                                borderRadius: BorderRadius.circular(999),
                                border: Border.all(color: AppColors.border),
                                boxShadow: const [
                                  BoxShadow(color: Colors.black12, blurRadius: 6),
                                ],
                              ),
                              child: const Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  _LegendDot(Color(0xFF16A34A), 'Paid'),
                                  SizedBox(width: 8),
                                  _LegendDot(Color(0xFFDC2626), 'Unpaid'),
                                  SizedBox(width: 8),
                                  _LegendDot(Color(0xFFD97706), 'Overdue'),
                                  SizedBox(width: 8),
                                  _LegendDot(Color(0xFF2563EB), 'Agent'),
                                ],
                              ),
                            ),
                          ),
                          Positioned(
                            right: 10,
                            top: 10,
                            child: Column(
                              children: [
                                _MapFab(
                                  icon: Icons.my_location_rounded,
                                  tooltip: 'Fit Bounds',
                                  onTap: () => _fitBounds(data),
                                ),
                                const SizedBox(height: 6),
                                _MapFab(
                                  icon: Icons.refresh_rounded,
                                  tooltip: 'Refresh',
                                  onTap: () => ref.invalidate(routeMapDataProvider),
                                ),
                              ],
                            ),
                          ),
                          if (_selectedPopup == null && !hasAnyMapPins && data.customers.isNotEmpty)
                            Positioned(
                              left: 12,
                              right: 12,
                              bottom: 12,
                              child: Material(
                                elevation: 4,
                                borderRadius: BorderRadius.circular(12),
                                color: AppColors.surface.withValues(alpha: 0.96),
                                child: Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                                  decoration: BoxDecoration(
                                    borderRadius: BorderRadius.circular(12),
                                    border: Border.all(color: AppColors.border),
                                  ),
                                  child: Row(
                                    children: [
                                      const Icon(Icons.location_off_outlined, size: 18, color: AppColors.warning),
                                      const SizedBox(width: 8),
                                      Expanded(
                                        child: Text(
                                          'No GPS pins captured yet for ${data.customers.length} customers',
                                          style: AppTypography.caption.copyWith(fontWeight: FontWeight.w600),
                                          maxLines: 2,
                                          overflow: TextOverflow.ellipsis,
                                        ),
                                      ),
                                      TextButton(
                                        onPressed: () => setState(() => _viewMode = 'customers'),
                                        child: const Text('View List'),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            ),
                          if (_selectedPopup != null)
                            Positioned(
                              left: 12,
                              right: 12,
                              bottom: 12,
                              child: _PopupCard(
                                data: _selectedPopup!,
                                fmt: fmt,
                                onClose: () => setState(() => _selectedPopup = null),
                                onOpenAgent: widget.onSelectAgentId,
                              ),
                            ),
                        ],
                      ),
                    ),
                    if (_filterSection == 'agents' && data.agents.isNotEmpty) ...[
                      Padding(
                        padding: const EdgeInsets.fromLTRB(12, 4, 12, 0),
                        child: Row(
                          children: [
                            Text(
                              'Replay:',
                              style: AppTypography.caption
                                  .copyWith(fontWeight: FontWeight.w700),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: DropdownButtonHideUnderline(
                                child: DropdownButton<String>(
                                  isDense: true,
                                  isExpanded: true,
                                  value: data.agents.any(
                                    (a) => '${a['agentId']}' == _replayAgentId,
                                  )
                                      ? _replayAgentId
                                      : '${data.agents.first['agentId']}',
                                  items: [
                                    for (final a in data.agents)
                                      DropdownMenuItem<String>(
                                        value: '${a['agentId']}',
                                        child: Text(
                                          '${a['agentName']} (${(a['path'] as List?)?.length ?? 0} pts)',
                                          style: AppTypography.caption,
                                          overflow: TextOverflow.ellipsis,
                                        ),
                                      ),
                                  ],
                                  onChanged: (v) {
                                    setState(() {
                                      _replayAgentId = v;
                                      _replayPing = null;
                                      _replayTravelled = const [];
                                    });
                                  },
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                      RoutePlaybackBar(
                        pings: replayPings,
                        onFrame: (p) {
                          setState(() => _replayPing = p);
                          _mapCtrl.move(LatLng(p.lat, p.lng), _mapCtrl.camera.zoom);
                        },
                        onTravelled: (list) =>
                            setState(() => _replayTravelled = list),
                      ),
                    ],
                  ],
                ),
              ),
          ],
        );
      },
    );
  }

  Widget _buildCustomerFilters(RouteMapData data, RouteMapFilter filter) {
    final fc = data.summary.frequencyCounts;
    return Padding(
      padding: const EdgeInsets.fromLTRB(12, 0, 12, 4),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Row 1: Payment status (All / Paid Green / Unpaid Red) + Route selector
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                ChoiceChip(
                  label: Text('All (${data.summary.totalCustomersCount})'),
                  selected: filter.paymentStatus == 'all',
                  onSelected: (_) => ref.read(routeMapFilterProvider.notifier).update(
                        (f) => f.copyWith(paymentStatus: 'all'),
                      ),
                ),
                const SizedBox(width: 6),
                ChoiceChip(
                  avatar: const Icon(Icons.circle, size: 9, color: Color(0xFF16A34A)),
                  label: Text('Paid (${data.summary.totalCustomersCollected})'),
                  selected: filter.paymentStatus == 'paid',
                  onSelected: (_) => ref.read(routeMapFilterProvider.notifier).update(
                        (f) => f.copyWith(paymentStatus: 'paid'),
                      ),
                ),
                const SizedBox(width: 6),
                ChoiceChip(
                  avatar: const Icon(Icons.circle, size: 9, color: Color(0xFFDC2626)),
                  label: Text('Unpaid (${data.summary.totalCustomersPending})'),
                  selected: filter.paymentStatus == 'unpaid',
                  onSelected: (_) => ref.read(routeMapFilterProvider.notifier).update(
                        (f) => f.copyWith(paymentStatus: 'unpaid'),
                      ),
                ),
                const SizedBox(width: 6),
                ChoiceChip(
                  avatar: const Icon(Icons.warning_amber_rounded, size: 14, color: Color(0xFFD97706)),
                  label: Text('Overdue (${fc['overdue'] ?? data.summary.totalCustomersOverdue})'),
                  selected: filter.paymentStatus == 'overdue',
                  onSelected: (_) => ref.read(routeMapFilterProvider.notifier).update(
                        (f) => f.copyWith(
                          paymentStatus: filter.paymentStatus == 'overdue' ? 'all' : 'overdue',
                        ),
                      ),
                ),
                if (data.availableRoutes.isNotEmpty) ...[
                  const SizedBox(width: 10),
                  Container(height: 22, width: 1, color: AppColors.border),
                  const SizedBox(width: 8),
                  ChoiceChip(
                    label: const Text('All Routes'),
                    selected: filter.routeId == null,
                    onSelected: (_) => ref.read(routeMapFilterProvider.notifier).update(
                          (f) => f.copyWith(clearRoute: true),
                        ),
                  ),
                  for (final r in data.availableRoutes) ...[
                    const SizedBox(width: 6),
                    ChoiceChip(
                      avatar: Icon(Icons.circle, size: 9, color: r.color),
                      label: Text(r.name),
                      selected: filter.routeId == r.id,
                      onSelected: (_) {
                        ref.read(routeMapFilterProvider.notifier).update(
                              (f) => f.copyWith(routeId: r.id),
                            );
                        setState(() => _fittedOnce = false);
                      },
                    ),
                  ],
                ],
              ],
            ),
          ),
          const SizedBox(height: 4),
          // Row 2: Cadence pills (All / Daily / Weekly / Biweekly / Monthly)
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                for (final entry in const [
                  ('all', 'All Cadences'),
                  ('daily', 'Daily'),
                  ('weekly', 'Weekly'),
                  ('biweekly', 'Biweekly'),
                  ('monthly', 'Monthly'),
                ]) ...[
                  ChoiceChip(
                    visualDensity: VisualDensity.compact,
                    label: Text('${entry.$2} (${fc[entry.$1] ?? 0})'),
                    selected: filter.frequency == entry.$1,
                    onSelected: (_) => ref.read(routeMapFilterProvider.notifier).update(
                          (f) => f.copyWith(frequency: entry.$1),
                        ),
                  ),
                  const SizedBox(width: 6),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildAgentFilters(RouteMapData data, RouteMapFilter filter) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(12, 0, 12, 4),
      child: SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: Row(
          children: [
            for (final entry in const [
              ('all', 'All Agents'),
              ('online', 'Online'),
              ('offline', 'Offline'),
              ('alerts', 'Alerts'),
            ]) ...[
              ChoiceChip(
                label: Text(entry.$2),
                selected: filter.status == entry.$1,
                onSelected: (_) => ref.read(routeMapFilterProvider.notifier).update(
                      (f) => f.copyWith(status: entry.$1),
                    ),
              ),
              const SizedBox(width: 6),
            ],
            if (data.availableRoutes.isNotEmpty) ...[
              Container(height: 22, width: 1, color: AppColors.border),
              const SizedBox(width: 8),
              for (final r in data.availableRoutes) ...[
                ChoiceChip(
                  avatar: Icon(Icons.circle, size: 9, color: r.color),
                  label: Text(r.name),
                  selected: filter.routeId == r.id,
                  onSelected: (_) => ref.read(routeMapFilterProvider.notifier).update(
                        (f) => f.routeId == r.id
                            ? f.copyWith(clearRoute: true)
                            : f.copyWith(routeId: r.id),
                      ),
                ),
                const SizedBox(width: 6),
              ],
            ],
          ],
        ),
      ),
    );
  }

  Widget _buildCustomersList(RouteMapData data, NumberFormat fmt) {
    if (data.customers.isEmpty) {
      return const EmptyState(
        icon: Icons.groups_outlined,
        title: 'No customers match selected filters',
        subtitle: 'Try switching route, cadence, or payment filter.',
      );
    }
    return ListView.separated(
      padding: const EdgeInsets.all(12),
      itemCount: data.customers.length,
      separatorBuilder: (_, __) => const SizedBox(height: 8),
      itemBuilder: (_, i) {
        final c = data.customers[i];
        final isPaid = c['isPaid'] == true;
        final hasOverdue = c['hasOverdue'] == true;
        final statusColor = isPaid
            ? const Color(0xFF16A34A)
            : hasOverdue
                ? const Color(0xFFD97706)
                : const Color(0xFFDC2626);
        final statusBg = isPaid
            ? const Color(0xFFDCFCE7)
            : hasOverdue
                ? const Color(0xFFFEF3C7)
                : const Color(0xFFFEE2E2);
        final statusLabel = isPaid
            ? 'PAID'
            : hasOverdue
                ? 'OVERDUE'
                : 'UNPAID';
        final lat = (c['lat'] as num?)?.toDouble();
        final lng = (c['lng'] as num?)?.toDouble();
        final phone = '${c['phone'] ?? ''}'.trim();
        final freqs = (c['frequencies'] as List<dynamic>? ?? const [])
            .map((e) => '$e'.toUpperCase())
            .join(', ');
        final routeColor = parseRouteHex(c['routeColor'] as String?);
        final amountLabel = isPaid
            ? fmt.format((c['paidAmount'] as num?)?.toDouble() ?? 0)
            : fmt.format((c['pendingAmount'] as num?)?.toDouble() ?? 0);

        return Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: AppColors.surface,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: AppColors.border),
          ),
          child: Row(
            children: [
              Container(
                width: 40,
                height: 40,
                decoration: BoxDecoration(
                  color: statusBg,
                  shape: BoxShape.circle,
                ),
                child: Icon(
                  isPaid
                      ? Icons.check_circle_rounded
                      : hasOverdue
                          ? Icons.warning_amber_rounded
                          : Icons.schedule_rounded,
                  color: statusColor,
                  size: 22,
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            '${c['name'] ?? '—'}',
                            style: AppTypography.bodyLarge
                                .copyWith(fontWeight: FontWeight.w700),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                          decoration: BoxDecoration(
                            color: statusBg,
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: Text(
                            statusLabel,
                            style: TextStyle(
                              color: statusColor,
                              fontSize: 10,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 3),
                    Row(
                      children: [
                        Container(
                          width: 7,
                          height: 7,
                          decoration: BoxDecoration(
                            color: routeColor,
                            shape: BoxShape.circle,
                          ),
                        ),
                        const SizedBox(width: 5),
                        Expanded(
                          child: Text(
                            '${c['routeName'] ?? 'No route'} · ${c['customerCode'] ?? ''}${freqs.isNotEmpty ? ' · $freqs' : ''}',
                            style: AppTypography.caption,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 4),
                    Text(
                      isPaid
                          ? 'Collected: $amountLabel'
                          : 'To collect: $amountLabel${((c['overdueAmount'] as num?)?.toDouble() ?? 0) > 0 ? ' (Overdue ${fmt.format((c['overdueAmount'] as num).toDouble())})' : ''}',
                      style: AppTypography.caption.copyWith(
                        color: statusColor,
                        fontWeight: FontWeight.w700,
                        fontFeatures: const [FontFeature.tabularFigures()],
                      ),
                    ),
                  ],
                ),
              ),
              Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  if (lat != null && lng != null)
                    IconButton(
                      visualDensity: VisualDensity.compact,
                      tooltip: 'Show on Map',
                      icon: Icon(Icons.location_on_rounded, color: AppColors.primary, size: 20),
                      onPressed: () {
                        setState(() {
                          _viewMode = 'map';
                          _selectedPopup = {
                            '_kind': isPaid ? 'customer_paid' : 'pending',
                            ...c,
                          };
                        });
                        Future.microtask(() => _mapCtrl.move(LatLng(lat, lng), 16));
                      },
                    ),
                  if (phone.isNotEmpty)
                    IconButton(
                      visualDensity: VisualDensity.compact,
                      tooltip: 'Call',
                      icon: const Icon(Icons.call_rounded, color: Color(0xFF16A34A), size: 19),
                      onPressed: () => launchUrl(Uri.parse('tel:$phone')),
                    ),
                ],
              ),
            ],
          ),
        );
      },
    );
  }

  Widget _buildRoutesList(RouteMapData data, NumberFormat fmt) {
    if (data.routes.isEmpty) {
      return const EmptyState(
        icon: Icons.route_outlined,
        title: 'No routes match filters',
      );
    }
    return ListView.separated(
      padding: const EdgeInsets.all(12),
      itemCount: data.routes.length,
      separatorBuilder: (_, __) => const SizedBox(height: 10),
      itemBuilder: (_, i) {
        final r = data.routes[i];
        return InkWell(
          borderRadius: BorderRadius.circular(14),
          onTap: () {
            ref.read(routeMapFilterProvider.notifier).update(
                  (f) => f.copyWith(routeId: r.routeId),
                );
            setState(() => _viewMode = 'map');
            if (r.centerLat != null && r.centerLng != null) {
              Future.microtask(
                () => _mapCtrl.move(LatLng(r.centerLat!, r.centerLng!), 14),
              );
            }
          },
          child: Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: AppColors.border),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Container(
                      width: 12,
                      height: 12,
                      decoration: BoxDecoration(
                        color: r.color,
                        shape: BoxShape.circle,
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        r.routeName,
                        style: AppTypography.bodyLarge
                            .copyWith(fontWeight: FontWeight.w800),
                      ),
                    ),
                    Text(
                      '${r.completionPct}%',
                      style: AppTypography.label.copyWith(
                        color: r.color,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 4),
                Text(
                  'Agents: ${r.agentNames.isEmpty ? 'Unassigned' : r.agentNames.join(', ')}',
                  style: AppTypography.caption,
                ),
                const SizedBox(height: 8),
                ClipRRect(
                  borderRadius: BorderRadius.circular(999),
                  child: LinearProgressIndicator(
                    value: (r.completionPct / 100).clamp(0.0, 1.0),
                    backgroundColor: AppColors.border,
                    valueColor: AlwaysStoppedAnimation(r.color),
                    minHeight: 6,
                  ),
                ),
                const SizedBox(height: 8),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      fmt.format(r.collectedAmount),
                      style: AppTypography.bodyLarge
                          .copyWith(fontWeight: FontWeight.w800),
                    ),
                    Text(
                      '${r.collectedCount} done · ${r.pendingCount} pending',
                      style: AppTypography.caption,
                    ),
                  ],
                ),
                const SizedBox(height: 4),
                Text(
                  '${r.verifiedCount} verified · ${r.mismatchCount} mismatch · ${r.noGpsCount} no GPS',
                  style: AppTypography.extraTiny.copyWith(
                    color: r.mismatchCount > 0
                        ? AppColors.danger
                        : AppColors.textSecondary,
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  Widget _buildHeatmapLayer(RouteMapData data) {
    final maxAmt = data.collections.fold<double>(
      1,
      (m, c) => ((c['receivedAmount'] as num?)?.toDouble() ?? 0) > m
          ? (c['receivedAmount'] as num).toDouble()
          : m,
    );
    return CircleLayer(
      circles: [
        for (final c in data.collections)
          if (c['lat'] != null && c['lng'] != null)
            CircleMarker(
              point: LatLng(
                (c['lat'] as num).toDouble(),
                (c['lng'] as num).toDouble(),
              ),
              useRadiusInMeter: true,
              radius: 90 +
                  (((c['receivedAmount'] as num?)?.toDouble() ?? 0) / maxAmt) *
                      150,
              color: (((c['receivedAmount'] as num?)?.toDouble() ?? 0) / maxAmt) >
                      0.65
                  ? AppColors.danger.withValues(alpha: 0.24)
                  : AppColors.success.withValues(alpha: 0.24),
              borderStrokeWidth: 0,
            ),
      ],
    );
  }

  Widget _buildGeofenceLayer(RouteMapData data) {
    final r = data.geofenceRadiusM.toDouble();
    return CircleLayer(
      circles: [
        for (final p in data.pendingCustomers)
          CircleMarker(
            point: LatLng(
              (p['lat'] as num).toDouble(),
              (p['lng'] as num).toDouble(),
            ),
            useRadiusInMeter: true,
            radius: r,
            color: parseRouteHex(p['routeColor'] as String?)
                .withValues(alpha: 0.08),
            borderColor: parseRouteHex(p['routeColor'] as String?)
                .withValues(alpha: 0.45),
            borderStrokeWidth: 1,
          ),
      ],
    );
  }

  Widget _buildTrailsLayer(RouteMapData data) {
    return PolylineLayer(
      polylines: [
        for (final a in data.agents)
          for (final segment in trailSegments(
            (a['path'] as List<dynamic>? ?? const [])
                .whereType<Map<dynamic, dynamic>>()
                .map((p) => AgentPing.fromJson(Map<String, dynamic>.from(p))),
          ))
            Polyline(
              points: [for (final p in segment) LatLng(p.lat, p.lng)],
              strokeWidth: 3.2,
              color: ((a['routes'] as List<dynamic>? ?? const []).isNotEmpty)
                  ? parseRouteHex(
                      ((a['routes'] as List).first as Map)['color'] as String?,
                    ).withValues(alpha: 0.8)
                  : AppColors.info.withValues(alpha: 0.8),
            ),
      ],
    );
  }

  Widget _buildMismatchLines(RouteMapData data) {
    return PolylineLayer(
      polylines: [
        for (final c in data.collections)
          if (c['locationStatus'] == 'mismatch' &&
              c['lat'] != null &&
              c['lng'] != null &&
              c['customerLat'] != null &&
              c['customerLng'] != null)
            Polyline(
              points: [
                LatLng(
                  (c['lat'] as num).toDouble(),
                  (c['lng'] as num).toDouble(),
                ),
                LatLng(
                  (c['customerLat'] as num).toDouble(),
                  (c['customerLng'] as num).toDouble(),
                ),
              ],
              strokeWidth: 2,
              color: AppColors.danger.withValues(alpha: 0.85),
            ),
      ],
    );
  }

  List<Marker> _buildMarkers(RouteMapData data, NumberFormat fmt) {
    final markers = <Marker>[];

    if (_showPending) {
      for (final p in data.pendingCustomers) {
        final hasOverdue = p['hasOverdue'] == true;
        markers.add(
          Marker(
            point: LatLng(
              (p['lat'] as num).toDouble(),
              (p['lng'] as num).toDouble(),
            ),
            width: hasOverdue ? 30 : 26,
            height: hasOverdue ? 30 : 26,
            child: GestureDetector(
              onTap: () => setState(
                () => _selectedPopup = {'_kind': 'pending', ...p},
              ),
              child: Container(
                decoration: BoxDecoration(
                  color: const Color(0xFFDC2626),
                  shape: BoxShape.circle,
                  border: Border.all(
                    color: hasOverdue ? const Color(0xFFF59E0B) : Colors.white,
                    width: hasOverdue ? 3 : 2,
                  ),
                  boxShadow: [
                    BoxShadow(
                      color: (hasOverdue
                              ? const Color(0xFFF59E0B)
                              : const Color(0xFFDC2626))
                          .withValues(alpha: 0.45),
                      blurRadius: hasOverdue ? 8 : 4,
                    ),
                  ],
                ),
                child: Icon(
                  hasOverdue ? Icons.priority_high_rounded : Icons.schedule_rounded,
                  color: Colors.white,
                  size: 14,
                ),
              ),
            ),
          ),
        );
      }
    }

    if (_showStops) {
      for (final st in data.stops) {
        markers.add(
          Marker(
            point: LatLng(
              (st['lat'] as num).toDouble(),
              (st['lng'] as num).toDouble(),
            ),
            width: 24,
            height: 24,
            child: GestureDetector(
              onTap: () => setState(
                () => _selectedPopup = {'_kind': 'stop', ...st},
              ),
              child: Container(
                decoration: BoxDecoration(
                  color: AppColors.warning,
                  shape: BoxShape.circle,
                  border: Border.all(color: Colors.white, width: 2),
                ),
                child: const Icon(
                  Icons.pause_rounded,
                  color: Colors.white,
                  size: 13,
                ),
              ),
            ),
          ),
        );
      }
    }

    if (_showCollections) {
      for (final c in data.collections) {
        final rawLat = (c['lat'] as num?)?.toDouble() ??
            (c['customerLat'] as num?)?.toDouble();
        final rawLng = (c['lng'] as num?)?.toDouble() ??
            (c['customerLng'] as num?)?.toDouble();
        if (rawLat == null || rawLng == null) continue;
        final status = '${c['locationStatus'] ?? ''}';
        final isMismatch = status == 'mismatch';
        markers.add(
          Marker(
            point: LatLng(rawLat, rawLng),
            width: 28,
            height: 28,
            child: GestureDetector(
              onTap: () => setState(
                () => _selectedPopup = {'_kind': 'collection', ...c},
              ),
              child: Container(
                decoration: BoxDecoration(
                  color: const Color(0xFF16A34A),
                  shape: BoxShape.circle,
                  border: Border.all(
                    color: isMismatch ? const Color(0xFFF59E0B) : Colors.white,
                    width: isMismatch ? 2.5 : 2,
                  ),
                  boxShadow: [
                    BoxShadow(
                      color: const Color(0xFF16A34A).withValues(alpha: 0.4),
                      blurRadius: 5,
                    ),
                  ],
                ),
                child: const Icon(
                  Icons.check_rounded,
                  color: Colors.white,
                  size: 15,
                ),
              ),
            ),
          ),
        );
      }
    }

    if (_showAgents) {
      for (final a in data.agents) {
        if (a['lat'] == null || a['lng'] == null) continue;
        final online = a['online'] == true;
        final alerts = (a['alerts'] as List<dynamic>? ?? const []);
        final color = alerts.contains('mock_gps_detected')
            ? AppColors.danger
            : online
                ? const Color(0xFF2563EB)
                : AppColors.textSecondary;
        markers.add(
          Marker(
            point: LatLng(
              (a['lat'] as num).toDouble(),
              (a['lng'] as num).toDouble(),
            ),
            width: 32,
            height: 32,
            child: GestureDetector(
              onTap: () => setState(
                () => _selectedPopup = {'_kind': 'agent', ...a},
              ),
              child: Container(
                decoration: BoxDecoration(
                  color: color,
                  shape: BoxShape.circle,
                  border: Border.all(color: Colors.white, width: 2.5),
                  boxShadow: const [
                    BoxShadow(color: Colors.black38, blurRadius: 5),
                  ],
                ),
                child: const Icon(
                  Icons.person_pin_circle_rounded,
                  color: Colors.white,
                  size: 18,
                ),
              ),
            ),
          ),
        );
      }
    }

    if (_replayPing != null) {
      markers.add(
        Marker(
          point: LatLng(_replayPing!.lat, _replayPing!.lng),
          width: 28,
          height: 28,
          child: Container(
            decoration: BoxDecoration(
              color: _replayPing!.isMocked ? AppColors.danger : AppColors.primary,
              shape: BoxShape.circle,
              border: Border.all(color: Colors.white, width: 3),
              boxShadow: const [
                BoxShadow(color: Colors.black45, blurRadius: 6),
              ],
            ),
            child: const Icon(
              Icons.navigation_rounded,
              color: Colors.white,
              size: 14,
            ),
          ),
        ),
      );
    }

    return markers;
  }
}

class _SummaryStatPill extends StatelessWidget {
  const _SummaryStatPill({
    required this.label,
    required this.countText,
    required this.amountText,
    required this.color,
    required this.bgColor,
    required this.icon,
  });
  final String label;
  final String countText;
  final String amountText;
  final Color color;
  final Color bgColor;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 7),
      decoration: BoxDecoration(
        color: bgColor.withValues(alpha: 0.55),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: color.withValues(alpha: 0.25)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(icon, size: 12, color: color),
              const SizedBox(width: 4),
              Expanded(
                child: Text(
                  label,
                  style: TextStyle(
                    fontSize: 9,
                    fontWeight: FontWeight.w800,
                    color: color,
                  ),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
              ),
            ],
          ),
          const SizedBox(height: 2),
          Text(
            amountText,
            style: TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w800,
              color: color,
              fontFeatures: const [FontFeature.tabularFigures()],
            ),
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
          ),
          Text(
            countText,
            style: AppTypography.extraTiny.copyWith(color: AppColors.textSecondary),
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
          ),
        ],
      ),
    );
  }
}

class _SegmentButton extends StatelessWidget {
  const _SegmentButton({
    required this.label,
    required this.icon,
    required this.selected,
    required this.onTap,
  });
  final String label;
  final IconData icon;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: selected ? AppColors.primary : Colors.transparent,
      borderRadius: BorderRadius.circular(999),
      child: InkWell(
        borderRadius: BorderRadius.circular(999),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(
                icon,
                size: 14,
                color: selected ? Colors.white : AppColors.textSecondary,
              ),
              const SizedBox(width: 5),
              Flexible(
                child: Text(
                  label,
                  style: TextStyle(
                    fontSize: 11.5,
                    fontWeight: FontWeight.w700,
                    color: selected ? Colors.white : AppColors.textPrimary,
                  ),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _LegendDot extends StatelessWidget {
  const _LegendDot(this.color, this.label);
  final Color color;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          width: 8,
          height: 8,
          decoration: BoxDecoration(color: color, shape: BoxShape.circle),
        ),
        const SizedBox(width: 4),
        Text(
          label,
          style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w700),
        ),
      ],
    );
  }
}

class _MapFab extends StatelessWidget {
  const _MapFab({
    required this.icon,
    required this.tooltip,
    required this.onTap,
  });
  final IconData icon;
  final String tooltip;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Tooltip(
      message: tooltip,
      child: Material(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(10),
        elevation: 3,
        child: InkWell(
          borderRadius: BorderRadius.circular(10),
          onTap: onTap,
          child: SizedBox(
            width: 38,
            height: 38,
            child: Icon(icon, size: 19, color: AppColors.textPrimary),
          ),
        ),
      ),
    );
  }
}

class _PopupCard extends StatelessWidget {
  const _PopupCard({
    required this.data,
    required this.fmt,
    required this.onClose,
    this.onOpenAgent,
  });
  final Map<String, dynamic> data;
  final NumberFormat fmt;
  final VoidCallback onClose;
  final ValueChanged<String>? onOpenAgent;

  @override
  Widget build(BuildContext context) {
    final kind = '${data['_kind'] ?? ''}';
    String title = '—';
    String subtitle = '';
    String badge = '';
    Color accent = AppColors.primary;
    String? agentId;
    final phone = '${data['phone'] ?? data['agentPhone'] ?? ''}'.trim();

    if (kind == 'agent') {
      final online = data['online'] == true;
      badge = online ? 'ONLINE' : 'OFFLINE';
      title = '${data['agentName'] ?? '—'}';
      final stats = (data['stats'] as Map?) ?? const {};
      subtitle = [
        fmt.format((data['collectedAmount'] as num?)?.toDouble() ?? 0),
        '${stats['totalDistanceKm'] ?? 0} km',
        '${data['collectedCount'] ?? 0} stops',
      ].join(' · ');
      accent = online ? const Color(0xFF2563EB) : AppColors.textSecondary;
      agentId = '${data['agentId'] ?? ''}';
    } else if (kind == 'collection' || kind == 'customer_paid') {
      badge = 'PAID';
      final amt = fmt.format(
        (data['receivedAmount'] as num?)?.toDouble() ??
            (data['paidAmount'] as num?)?.toDouble() ??
            0,
      );
      title = '$amt · ${data['customerName'] ?? data['name'] ?? ''}';
      final parts = <String>[
        '${data['routeName'] ?? 'No route'}',
        if ('${data['locationStatus'] ?? ''}'.isNotEmpty)
          '${data['locationStatus']}',
        if ('${data['agentName'] ?? ''}'.isNotEmpty) '${data['agentName']}',
        if (data['distanceMeters'] != null) '${data['distanceMeters']}m',
      ];
      subtitle = parts.join(' · ');
      accent = const Color(0xFF16A34A);
    } else if (kind == 'stop') {
      badge = 'STOP';
      title = 'Idle Stop · ${data['durationMinutes'] ?? 0} min';
      subtitle = '${data['agentName'] ?? ''} · ${data['pingCount'] ?? 0} pings';
      accent = AppColors.warning;
    } else if (kind == 'pending') {
      final hasOverdue = data['hasOverdue'] == true;
      badge = hasOverdue ? 'OVERDUE' : 'UNPAID';
      final amt = fmt.format((data['pendingAmount'] as num?)?.toDouble() ?? 0);
      title = '$amt · ${data['name'] ?? ''}';
      final parts = <String>[
        '${data['routeName'] ?? 'Unassigned'}',
        if ('${data['customerCode'] ?? ''}'.isNotEmpty)
          '${data['customerCode']}',
        if (((data['overdueAmount'] as num?)?.toDouble() ?? 0) > 0)
          'Overdue ${fmt.format((data['overdueAmount'] as num).toDouble())}',
      ];
      subtitle = parts.join(' · ');
      accent = hasOverdue ? const Color(0xFFD97706) : const Color(0xFFDC2626);
    }

    return Material(
      elevation: 6,
      borderRadius: BorderRadius.circular(14),
      color: AppColors.surface,
      child: Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: AppColors.border),
        ),
        child: Row(
          children: [
            Container(
              width: 36,
              height: 36,
              decoration: BoxDecoration(
                color: accent.withValues(alpha: 0.12),
                shape: BoxShape.circle,
              ),
              child: Icon(
                kind == 'agent'
                    ? Icons.person_pin_circle_rounded
                    : Icons.location_on_rounded,
                color: accent,
                size: 20,
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      if (badge.isNotEmpty) ...[
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 6,
                            vertical: 1.5,
                          ),
                          decoration: BoxDecoration(
                            color: accent.withValues(alpha: 0.14),
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: Text(
                            badge,
                            style: TextStyle(
                              fontSize: 9.5,
                              fontWeight: FontWeight.w800,
                              color: accent,
                            ),
                          ),
                        ),
                        const SizedBox(width: 6),
                      ],
                      Expanded(
                        child: Text(
                          title,
                          style: AppTypography.bodyLarge
                              .copyWith(fontWeight: FontWeight.w800),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 2),
                  Text(
                    subtitle,
                    style: AppTypography.caption,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                  ),
                ],
              ),
            ),
            if (phone.isNotEmpty)
              IconButton(
                tooltip: 'Call',
                icon: const Icon(
                  Icons.call_rounded,
                  size: 19,
                  color: Color(0xFF16A34A),
                ),
                onPressed: () => launchUrl(Uri.parse('tel:$phone')),
              ),
            if (agentId != null && agentId.isNotEmpty && onOpenAgent != null)
              TextButton(
                onPressed: () => onOpenAgent!(agentId!),
                child: const Text('Details'),
              ),
            IconButton(
              icon: const Icon(Icons.close_rounded, size: 18),
              onPressed: onClose,
            ),
          ],
        ),
      ),
    );
  }
}
