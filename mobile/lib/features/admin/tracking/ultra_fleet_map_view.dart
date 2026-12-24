import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:latlong2/latlong.dart';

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
  bool _routeView = false;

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
      final lat = (c['lat'] as num?)?.toDouble();
      final lng = (c['lng'] as num?)?.toDouble();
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

        return Column(
          children: [
            // Compact Telemetry KPI Strip
            SizedBox(
              height: 62,
              child: ListView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.fromLTRB(12, 6, 12, 6),
                children: [
                  _MiniKpi('Online', '${s.onlineAgents}/${s.totalAgents}', AppColors.success),
                  _MiniKpi('Collected', fmt.format(s.totalCollected), AppColors.primary),
                  _MiniKpi('Distance', '${s.totalDistanceKm} km', AppColors.info),
                  _MiniKpi('Verified', '${s.verifiedPct}%', AppColors.success),
                  _MiniKpi('Mismatch', '${s.mismatchCount}', s.mismatchCount > 0 ? AppColors.danger : AppColors.textSecondary),
                  _MiniKpi('Pending', '${s.totalPendingCustomers}', AppColors.warning),
                  _MiniKpi('Stops', '${s.totalStopsCount}', AppColors.warning),
                  _MiniKpi('Mock GPS', '${s.mockedPings}', s.mockedPings > 0 ? AppColors.danger : AppColors.textSecondary),
                ],
              ),
            ),

            // View toggle + filter + layers + live mode
            Padding(
              padding: const EdgeInsets.fromLTRB(12, 0, 12, 6),
              child: SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: [
                    ChoiceChip(
                      label: const Text('Map'),
                      selected: !_routeView,
                      onSelected: (_) => setState(() => _routeView = false),
                    ),
                    const SizedBox(width: 6),
                    ChoiceChip(
                      label: Text('Routes (${data.routes.length})'),
                      selected: _routeView,
                      onSelected: (_) => setState(() => _routeView = true),
                    ),
                    const SizedBox(width: 6),
                    ActionChip(
                      avatar: const Icon(Icons.filter_list_rounded, size: 16),
                      label: Text(
                        filter.routeId != null ||
                                filter.agentId != null ||
                                filter.status != 'all' ||
                                filter.locationStatus != 'all' ||
                                filter.paymentMode != 'all' ||
                                filter.q.isNotEmpty
                            ? 'Filters •'
                            : 'Filters',
                      ),
                      onPressed: () => _openFilterSheet(data),
                    ),
                    const SizedBox(width: 6),
                    ActionChip(
                      avatar: const Icon(Icons.layers_outlined, size: 16),
                      label: const Text('Layers'),
                      onPressed: _openLayersSheet,
                    ),
                    const SizedBox(width: 6),
                    ActionChip(
                      avatar: Icon(
                        Icons.circle,
                        size: 10,
                        color: _liveMode ? AppColors.success : AppColors.textLight,
                      ),
                      label: Text(_liveMode ? '5s Live' : '30s'),
                      onPressed: () {
                        setState(() => _liveMode = !_liveMode);
                        _restartPolling();
                      },
                    ),
                  ],
                ),
              ),
            ),

            if (_routeView)
              Expanded(child: _buildRoutesList(data, fmt))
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
                    if (data.agents.isNotEmpty) ...[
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
            setState(() => _routeView = false);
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
        final col = parseRouteHex(p['routeColor'] as String?);
        markers.add(
          Marker(
            point: LatLng(
              (p['lat'] as num).toDouble(),
              (p['lng'] as num).toDouble(),
            ),
            width: 18,
            height: 18,
            child: GestureDetector(
              onTap: () => setState(
                () => _selectedPopup = {'_kind': 'pending', ...p},
              ),
              child: Container(
                decoration: BoxDecoration(
                  color: col.withValues(alpha: 0.85),
                  shape: BoxShape.circle,
                  border: Border.all(color: Colors.white, width: 2),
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
        if (c['lat'] == null || c['lng'] == null) continue;
        final status = '${c['locationStatus'] ?? ''}';
        final color = status == 'mismatch'
            ? AppColors.danger
            : status == 'verified'
                ? AppColors.success
                : AppColors.warning;
        markers.add(
          Marker(
            point: LatLng(
              (c['lat'] as num).toDouble(),
              (c['lng'] as num).toDouble(),
            ),
            width: 26,
            height: 26,
            child: GestureDetector(
              onTap: () => setState(
                () => _selectedPopup = {'_kind': 'collection', ...c},
              ),
              child: Container(
                decoration: BoxDecoration(
                  color: color,
                  shape: BoxShape.circle,
                  border: Border.all(color: Colors.white, width: 2),
                  boxShadow: const [
                    BoxShadow(color: Colors.black26, blurRadius: 4),
                  ],
                ),
                child: const Icon(
                  Icons.payments_rounded,
                  color: Colors.white,
                  size: 13,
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
                ? AppColors.success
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

class _MiniKpi extends StatelessWidget {
  const _MiniKpi(this.label, this.value, this.color);
  final String label;
  final String value;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(right: 8),
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: AppTypography.extraTiny),
          Text(
            value,
            style: AppTypography.caption.copyWith(
              color: color,
              fontWeight: FontWeight.w800,
              fontFeatures: const [FontFeature.tabularFigures()],
            ),
          ),
        ],
      ),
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
    Color accent = AppColors.primary;
    String? agentId;

    if (kind == 'agent') {
      title = '${data['agentName'] ?? '—'}';
      final stats = (data['stats'] as Map?) ?? const {};
      subtitle =
          '${data['online'] == true ? 'Online' : 'Offline'} · ${fmt.format((data['collectedAmount'] as num?)?.toDouble() ?? 0)} · ${stats['totalDistanceKm'] ?? 0} km';
      accent = data['online'] == true ? AppColors.success : AppColors.textSecondary;
      agentId = '${data['agentId'] ?? ''}';
    } else if (kind == 'collection') {
      title =
          '${fmt.format((data['receivedAmount'] as num?)?.toDouble() ?? 0)} · ${data['customerName'] ?? ''}';
      subtitle =
          '${data['locationStatus'] ?? ''} · ${data['agentName'] ?? ''} · ${data['distanceMeters'] != null ? '${data['distanceMeters']}m' : ''}';
      accent = data['locationStatus'] == 'mismatch'
          ? AppColors.danger
          : AppColors.success;
    } else if (kind == 'stop') {
      title = 'Idle Stop · ${data['durationMinutes'] ?? 0} min';
      subtitle = '${data['agentName'] ?? ''} · ${data['pingCount'] ?? 0} pings';
      accent = AppColors.warning;
    } else if (kind == 'pending') {
      title = 'Pending Stop · ${data['name'] ?? ''}';
      subtitle = '${data['routeName'] ?? 'Unassigned'} · ${data['customerCode'] ?? ''}';
      accent = parseRouteHex(data['routeColor'] as String?);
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
            Icon(Icons.location_on_rounded, color: accent),
            const SizedBox(width: 8),
            Expanded(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: AppTypography.bodyLarge
                        .copyWith(fontWeight: FontWeight.w800),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  Text(
                    subtitle,
                    style: AppTypography.caption,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                  ),
                ],
              ),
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
