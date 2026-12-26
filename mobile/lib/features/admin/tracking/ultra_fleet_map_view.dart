import 'package:zolofund/core/l10n/customer_error.dart';
import 'dart:async';
import 'package:zolofund/features/admin/tracking/visit_map.dart';
import 'package:zolofund/core/network/dio_client.dart';
import 'package:zolofund/shared/constants/endpoints.dart';
import 'package:zolofund/data/services/settings_service.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:zolofund/core/l10n/language_controller.dart';
import 'package:zolofund/core/network/authed_image.dart';
import 'package:zolofund/features/admin/tracking/fleet_overview.dart';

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
  String _view = 'map';
  bool _replay = false;
  List<AgentPing>? _trip;
  String? _tripName;
  LatLng? _eventPin;
  LatLng? _focus;
  void _changeView(String view, {LatLng? focus}) {
    setState(() {
      _trip = null;
      _view = view;
      _selectedPopup = null;
      _eventPin = focus;
      _focus = focus;
      _fittedOnce = false;
      _replay = false;
      _replayTravelled = const [];
      _replayPing = null;
    });
  }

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
    if (!mounted || _view != 'map') return;
    if (_focus != null) {
      _mapCtrl.move(_focus!, 16);
      _focus = null;
      return;
    }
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
    for (final p in [...data.customers, ...data.pendingCustomers]) {
      final lat = (p['lat'] as num?)?.toDouble();
      final lng = (p['lng'] as num?)?.toDouble();
      if (lat != null && lng != null) pts.add(LatLng(lat, lng));
    }
    if (pts.isEmpty) {
      _fittedOnce = false;
      return;
    }
    if (pts.toSet().length == 1) {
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

  Future<void> _openFilterSheet(RouteMapData data, T t) async {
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
                      child: Text(
                        t.x('fleet.filter'),
                        style: AppTypography.sectionTitle,
                      ),
                    ),
                    Flexible(
                      child: TextButton(
                        onPressed: () {
                          setSheet(() {
                            next = const RouteMapFilter();
                            searchCtrl.clear();
                          });
                        },
                        child: Text(t.x('fleet.reset')),
                      ),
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
                Text(t.x('loan.status'), style: AppTypography.caption),
                Wrap(
                  spacing: 6,
                  children: [
                    for (final item in [
                      ('all', 'status.all', data.summary.totalCustomersCount),
                      (
                        'paid',
                        'loan.paid',
                        data.summary.totalCustomersCollected
                      ),
                      (
                        'unpaid',
                        'fleet.unpaid',
                        data.summary.totalCustomersPending
                      ),
                      (
                        'overdue',
                        'status.overdue',
                        data.summary.totalCustomersOverdue
                      ),
                    ])
                      ChoiceChip(
                        label: Text('${t.x(item.$2)} · ${item.$3}'),
                        selected: next.paymentStatus == item.$1,
                        onSelected: (_) => setSheet(
                          () => next = next.copyWith(paymentStatus: item.$1),
                        ),
                      ),
                  ],
                ),
                const SizedBox(height: 10),
                Text(t.x('loan.lbl_frequency'), style: AppTypography.caption),
                Wrap(
                  spacing: 6,
                  children: [
                    for (final key in [
                      'all',
                      'daily',
                      'weekly',
                      'biweekly',
                      'monthly',
                    ])
                      ChoiceChip(
                        label: Text(
                          "${t.x(key == 'all' ? 'status.all' : 'plan.$key')} · ${data.summary.frequencyCounts[key] ?? 0}",
                        ),
                        selected: next.frequency == key,
                        onSelected: (_) => setSheet(
                          () => next = next.copyWith(frequency: key),
                        ),
                      ),
                  ],
                ),
                const SizedBox(height: 10),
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
                        onSelected: (_) => setSheet(
                          () => next = next.copyWith(datePreset: entry.$1),
                        ),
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
                  isExpanded: true,
                  key: ValueKey(('route', next.routeId)),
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
                  isExpanded: true,
                  key: ValueKey(('agent', next.agentId)),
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
                    for (final s in const [
                      'all',
                      'online',
                      'offline',
                      'alerts',
                    ])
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
                        onSelected: (_) => setSheet(
                          () => next = next.copyWith(paymentMode: m),
                        ),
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
                      _changeView(_view);
                      Navigator.pop(ctx);
                    },
                    child: Text(t.x('rep.apply')),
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
                    Text(
                      'Map Style & Layers',
                      style: AppTypography.sectionTitle,
                    ),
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
                    toggle(
                      'Movement Trails',
                      _showTrails,
                      (v) => _showTrails = v,
                    ),
                    toggle(
                      'Collection Pins',
                      _showCollections,
                      (v) => _showCollections = v,
                    ),
                    toggle(
                      'Pending Customer Stops',
                      _showPending,
                      (v) => _showPending = v,
                    ),
                    toggle(
                      'Idle / Visit Stops',
                      _showStops,
                      (v) => _showStops = v,
                    ),
                    toggle(
                      'Mismatch Connector Lines',
                      _showMismatchLines,
                      (v) => _showMismatchLines = v,
                    ),
                    toggle(
                      'Geofence Radius Rings',
                      _showGeofence,
                      (v) => _showGeofence = v,
                    ),
                    toggle(
                      'Collection Heatmap',
                      _showHeatmap,
                      (v) => _showHeatmap = v,
                    ),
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
        .map(
          (p) => AgentPing(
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
          ),
        )
        .toList(growable: false);
  }

  @override
  Widget build(BuildContext context) {
    final t = T.of(ref);
    final async = ref.watch(routeMapDataProvider);
    final fmt = ref.watch(currencyFmtProvider);
    final filter = ref.watch(routeMapFilterProvider);

    return async.when(
      loading: () => const Center(child: CircularProgressIndicator()),
      error: (error, _) => Center(
        child: EmptyState(
          icon: Icons.cloud_off,
          title: t.x('admin.agent_tracking'),
          subtitle: customerError(context, error),
        ),
      ),
      data: (data) {
        if (_view == 'map' && !_fittedOnce) {
          _fittedOnce = true;
          WidgetsBinding.instance.addPostFrameCallback((_) {
            if (mounted) _fitBounds(data);
          });
        }
        final replayPings = _trip ?? _pingsForReplay(data);
        final missing = data.customers.isNotEmpty &&
            !data.customers.any((c) => c['hasGps'] == true) &&
            !data.collections.any((c) => c['lat'] != null && c['lng'] != null);

        return Column(
          children: [
            ConstrainedBox(
              constraints: BoxConstraints(
                maxHeight: MediaQuery.sizeOf(context).height * .39,
              ),
              child: SingleChildScrollView(
                child: FleetOverview(
                  data: data,
                  fmt: fmt,
                  label: t.x,
                  live: _liveMode,
                  view: _view,
                  filter: filter,
                  onView: _changeView,
                  onLive: () {
                    setState(() => _liveMode = !_liveMode);
                    _restartPolling();
                  },
                  onAgents: () => _showAgentsSheet(data, t),
                  onFilter: () => _openFilterSheet(data, t),
                  onReset: () {
                    ref.read(routeMapFilterProvider.notifier).state =
                        const RouteMapFilter();
                    _changeView(_view);
                  },
                ),
              ),
            ),
            if (_view != 'map')
              Expanded(child: _visits(data, filter, fmt, t))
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
                              onTap: (_, __) =>
                                  setState(() => _selectedPopup = null),
                            ),
                            children: [
                              TileLayer(
                                urlTemplate: _style.url,
                                userAgentPackageName: 'com.zolofund.app',
                              ),
                              const Align(
                                alignment: Alignment.bottomRight,
                                child: FittedBox(
                                  fit: BoxFit.scaleDown,
                                  child: OsmAttribution(),
                                ),
                              ),
                              if (_showHeatmap) _buildHeatmapLayer(data),
                              if (_showGeofence) _buildGeofenceLayer(data),
                              if (_showTrails && _trip == null)
                                _buildTrailsLayer(data),
                              if (_replayTravelled.length >= 2)
                                PolylineLayer(
                                  polylines: [
                                    for (final segment
                                        in trailSegments(_replayTravelled))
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
                                  tooltip: t.x('admin.fit_all'),
                                  onTap: () => _fitBounds(data),
                                ),
                                const SizedBox(height: 6),
                                _MapFab(
                                  icon: Icons.layers_outlined,
                                  tooltip: t.x('fleet.layers'),
                                  onTap: _openLayersSheet,
                                ),
                                if (data.agents.isNotEmpty) ...[
                                  const SizedBox(height: 6),
                                  _MapFab(
                                    icon: _replay
                                        ? Icons.close_rounded
                                        : Icons.play_circle_outline_rounded,
                                    tooltip: t.x('fleet.replay'),
                                    onTap: () => setState(() {
                                      _trip = null;
                                      _replay = !_replay;
                                      _replayPing = null;
                                      _replayTravelled = const [];
                                    }),
                                  ),
                                ],
                              ],
                            ),
                          ),
                          if (missing && _selectedPopup == null)
                            Positioned(
                              bottom: 26,
                              left: 12,
                              right: 12,
                              child: Material(
                                elevation: 3,
                                color: AppColors.surface,
                                borderRadius: BorderRadius.circular(18),
                                child: ListTile(
                                  leading: Icon(
                                    Icons.location_off_outlined,
                                    color: AppColors.accent,
                                  ),
                                  title: Text(
                                    t.x('fleet.pins'),
                                    style: AppTypography.body,
                                  ),
                                  subtitle: Text(
                                    '${t.x('nav.customers')} · ${data.customers.length}',
                                    style: AppTypography.caption,
                                  ),
                                  trailing: Icon(
                                    Icons.arrow_forward_rounded,
                                    color: AppColors.accent,
                                  ),
                                  onTap: () => _changeView('customers'),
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
                                onClose: () =>
                                    setState(() => _selectedPopup = null),
                                onOpenAgent: widget.onSelectAgentId,
                              ),
                            ),
                        ],
                      ),
                    ),
                    if (_replay &&
                        (_trip != null || data.agents.isNotEmpty)) ...[
                      if (_trip != null)
                        Row(
                          children: [
                            Expanded(
                              child: Text(
                                _tripName ?? '',
                                textAlign: TextAlign.center,
                              ),
                            ),
                            IconButton(
                              icon: const Icon(Icons.close),
                              onPressed: () => _changeView('customers'),
                            ),
                          ],
                        )
                      else
                        Padding(
                          padding: const EdgeInsets.fromLTRB(12, 4, 12, 0),
                          child: Row(
                            children: [
                              Text(
                                t.x('fleet.replay'),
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
                                      (a) =>
                                          '${a['agentId']}' == _replayAgentId,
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
                          _mapCtrl.move(
                            LatLng(p.lat, p.lng),
                            _mapCtrl.camera.zoom,
                          );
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

  void _activity(Map<String, dynamic> agent, T t) {
    final activity = agent['activity'] as Map? ?? {};
    final events = activity['events'] as List? ?? [];
    final stats = agent['stats'] as Map? ?? {};
    final fmt = ref.read(currencyFmtProvider);
    final min = t.x('journey.min');
    String clock(dynamic value) => DateFormat('dd MMM · HH:mm')
        .format(DateTime.parse(value as String).toLocal());
    final icons = {
      'travel': Icons.directions_car_outlined,
      'halt': Icons.pause_circle_outline,
      'payment': Icons.receipt_long_outlined,
      'gap': Icons.gps_off,
      'collection': Icons.storefront_outlined
    };
    showModalBottomSheet<void>(
        context: context,
        showDragHandle: true,
        isScrollControlled: true,
        useSafeArea: true,
        builder: (sheet) => FractionallySizedBox(
            heightFactor: .82,
            child: ListView.builder(
                padding: const EdgeInsets.fromLTRB(18, 0, 18, 30),
                itemCount: events.length + 1,
                itemBuilder: (_, i) {
                  if (i == 0)
                    return Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                              "${agent['agentName']} · ${t.x('journey.activity')}",
                              style: AppTypography.sectionTitle),
                          if (activity['first'] != null)
                            Text(
                                "${clock(activity['first'])} – ${clock(activity['last'])}"),
                          const SizedBox(height: 12),
                          if (activity['first'] != null)
                            Wrap(spacing: 8, runSpacing: 6, children: [
                              for (final k in [
                                'travel',
                                'collection',
                                'halt',
                                'gap'
                              ])
                                Chip(
                                    avatar: Icon(icons[k], size: 17),
                                    label: Text(
                                        "${t.x('journey.$k')} · ${activity[k]} $min")),
                            ]),
                          if (stats['totalDistanceKm'] != null)
                            Padding(
                                padding:
                                    const EdgeInsets.symmetric(vertical: 10),
                                child: Text(
                                    "${stats['totalDistanceKm']} km  ·  ${t.x('journey.speed')} ${stats['avgSpeedKmh']} / ${stats['maxSpeedKmh']} km/h  ·  ${t.x('fleet.mock')} ${stats['mockedCount']}")),
                          Text(t.x('journey.note'),
                              style: Theme.of(context).textTheme.bodySmall),
                          if (events.isEmpty) Text(t.x('fleet.empty')),
                        ]);
                  final e = events[i - 1] as Map;
                  final k = e['kind'];
                  final p = k == 'gap'
                      ? null
                      : visitPoint(e['lat'] as num?, e['lng'] as num?);
                  final color = k == 'payment' || k == 'collection'
                      ? AppColors.success
                      : k == 'gap'
                          ? AppColors.warning
                          : AppColors.primary;
                  return ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading: CircleAvatar(
                          backgroundColor: color.withValues(alpha: .1),
                          child: Icon(icons[k], color: color)),
                      title: Text(k == 'payment'
                          ? "${e['customer']} · ${fmt.format(e['amount'])}"
                          : "${t.x('journey.$k')} · ${e['minutes']} $min"),
                      subtitle: Text([
                        clock(e['startAt']),
                        if (e['endAt'] != null) clock(e['endAt']),
                        if (k == 'travel') "${e['metres']} m",
                        if (e['route'] != null) e['route'],
                        if (k == 'payment') e['loan']
                      ].join(' · ')),
                      trailing:
                          p == null ? null : const Icon(Icons.map_outlined),
                      onTap: p == null
                          ? null
                          : () {
                              Navigator.pop(sheet);
                              _changeView('map', focus: p);
                            });
                })));
  }

  void _showAgentsSheet(RouteMapData data, T t) {
    final s = data.summary;
    showModalBottomSheet<void>(
      context: context,
      useSafeArea: true,
      showDragHandle: true,
      backgroundColor: AppColors.surface,
      builder: (sheet) => ListView(
        shrinkWrap: true,
        padding: const EdgeInsets.fromLTRB(18, 0, 18, 24),
        children: [
          Text(t.x('dash.agents'), style: AppTypography.sectionTitle),
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final metric in [
                ('fleet.distance', '${s.totalDistanceKm} km'),
                ('fleet.verified', '${s.verifiedPct}%'),
                ('fleet.mismatch', '${s.mismatchCount}'),
                ('fleet.stops', '${s.totalStopsCount}'),
                ('fleet.mock', '${s.mockedPings}'),
              ])
                Chip(label: Text('${t.x(metric.$1)} · ${metric.$2}')),
            ],
          ),
          for (final a in data.agents)
            ListTile(
              contentPadding: EdgeInsets.zero,
              leading: Icon(
                Icons.support_agent_rounded,
                color: a['online'] == true
                    ? AppColors.success
                    : AppColors.textSecondary,
              ),
              title: Text('${a['agentName']}'),
              subtitle: Text(
                t.x(
                  a['online'] == true ? 'admin.online' : 'admin.offline',
                ),
              ),
              trailing: TextButton.icon(
                  icon: const Icon(Icons.timeline),
                  label: Text(t.x('journey.activity')),
                  onPressed: () {
                    Navigator.pop(sheet);
                    _activity(a, t);
                  }),
              onTap: () {
                Navigator.pop(sheet);
                widget.onSelectAgentId?.call('${a['agentId']}');
              },
            ),
        ],
      ),
    );
  }

  Future<void> _assign(RouteMapData data, String route, T t) async {
    final id = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      builder: (ctx) => SafeArea(
        child: ListView(
          shrinkWrap: true,
          children: [
            ListTile(
              title: Text(t.x('visit.shared')),
              subtitle: Text(
                data.routes
                        .where((r) => r.routeId == route)
                        .firstOrNull
                        ?.routeName ??
                    '',
              ),
            ),
            for (final a in data.availableAgents)
              ListTile(
                leading: const Icon(Icons.person_add_alt),
                title: Text(a.name),
                onTap: () => Navigator.pop(ctx, a.id),
              ),
          ],
        ),
      ),
    );
    if (id == null || !mounted) return;
    final agent = data.availableAgents.firstWhere((a) => a.id == id);
    final routeName =
        data.availableRoutes.where((r) => r.id == route).firstOrNull?.name ??
            '';
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(t.x('visit.shared')),
        content: Text('$routeName · ${agent.name}'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: Text(t.x('common.cancel')),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: Text(t.x('set.assign_agent')),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    try {
      await ref.read(settingsServiceProvider).assignRouteAgent(route, id);
      if (mounted) {
        ref
            .read(routeMapFilterProvider.notifier)
            .update((f) => f.copyWith(agentId: id));
        ref.invalidate(routeMapDataProvider);
      }
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(t.x('common.error'))));
      }
    }
  }

  Future<void> _playVisits(
    List<Map<String, dynamic>> entries,
    String name,
    T t,
  ) async {
    final entry = entries.length == 1
        ? entries.first
        : await showModalBottomSheet<Map<String, dynamic>>(
            context: context,
            showDragHandle: true,
            builder: (ctx) => ListView(
              shrinkWrap: true,
              children: [
                for (final e in entries)
                  ListTile(
                    leading: const Icon(Icons.play_circle_outline),
                    title: Text('${e['agentName']} · ${e['loanCode']}'),
                    subtitle: Text(
                      DateFormat('dd MMM yyyy, h:mm a').format(
                        DateTime.parse(e['submittedAt'] as String).toLocal(),
                      ),
                    ),
                    onTap: () => Navigator.pop(ctx, e),
                  ),
              ],
            ),
          );
    if (entry == null || !mounted) return;
    try {
      final res = await ref.read(dioProvider).get<Map<String, dynamic>>(
        Endpoints.visitReplay,
        queryParameters: {'entryId': entry['id']},
      );
      final points = unwrapEnvelope(
        res,
        (dynamic d) => (d['path'] as List)
            .map((p) => AgentPing.fromJson(p as Map<String, dynamic>))
            .toList(),
      );
      if (!mounted) return;
      if (points.length < 2) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(t.x('visit.noTrip'))));
        return;
      }
      _changeView('map', focus: LatLng(points.first.lat, points.first.lng));
      setState(() {
        _trip = points;
        _tripName = '$name · ${entry['agentName']}';
        _replay = true;
        _replayPing = points.first;
      });
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(t.x('common.error'))));
      }
    }
  }

  Widget _visits(
    RouteMapData data,
    RouteMapFilter filter,
    NumberFormat fmt,
    T t,
  ) {
    final route = filter.routeId;
    final r = data.routes.where((r) => r.routeId == route).firstOrNull;
    final visitsByCustomer = <String, List<Map<String, dynamic>>>{};
    for (final entry in data.collections) {
      (visitsByCustomer[entry['customerId'].toString()] ??= []).add(entry);
    }
    final agent = data.agents
        .where(
          (a) =>
              a['online'] == true &&
              (filter.agentId != null
                  ? a['agentId'] == filter.agentId
                  : route != null &&
                      (a['routes'] as List? ?? [])
                          .any((r) => r['id'] == route)),
        )
        .firstOrNull;
    Visit visit(Map<String, dynamic> c) {
      final entries =
          visitsByCustomer[c['id']] ?? const <Map<String, dynamic>>[];
      final name = '${c['name']}';
      final pending = (c['pendingAmount'] as num? ?? 0) > 0;
      return Visit(
        id: c['id'] as String,
        name: name,
        route: c['routeId'] as String? ?? '',
        routeName: c['routeName'] as String? ?? '',
        photo: c['profilePhoto'] as String?,
        phone: c['phone'] as String?,
        point: visitPoint(c['lat'] as num?, c['lng'] as num?),
        pending: pending,
        overdue: c['hasOverdue'] == true,
        detail: [
          if (pending)
            "${t.x('status.pending')} ${fmt.format(c['pendingAmount'])}",
          if (c['isPaid'] == true)
            "${t.x('loan.paid')} ${fmt.format(c['paidAmount'])}",
          if (c['hasOverdue'] == true)
            "${t.x('status.overdue')} ${fmt.format(c['overdueAmount'] ?? 0)}",
        ].join(' · '),
        onReplay: entries.isEmpty ? null : () => _playVisits(entries, name, t),
      );
    }

    return VisitMap(
      visits: [
        ...data.customers.map(visit),
        // A final payment can close a loan and remove it from the active list.
        for (final e in visitsByCustomer.values)
          if (!data.customers.any((c) => c['id'] == e.first['customerId']))
            Visit(
              id: e.first['customerId'].toString(),
              name: e.first['customerName'].toString(),
              route: e.first['routeId'] as String? ?? '',
              routeName: e.first['routeName'] as String? ?? '',
              point: visitPoint(
                e.first['customerLat'] as num?,
                e.first['customerLng'] as num?,
              ),
              pending: false,
              photo: e.first['customerPhoto'] as String?,
              detail: t.x('loan.paid'),
              onReplay: () =>
                  _playVisits(e, e.first['customerName'].toString(), t),
            ),
      ],
      route: route,
      routes: {for (final r in data.availableRoutes) r.id: r.name},
      origin: visitPoint(agent?['lat'] as num?, agent?['lng'] as num?),
      agents: r == null
          ? ''
          : r.agentNames.isEmpty
              ? t.x('coll.unassigned')
              : r.agentNames.join(', '),
      onAssign: route == null ? null : () => _assign(data, route, t),
      select: (id) {
        ref.read(routeMapFilterProvider.notifier).state = filter.copyWith(
          routeId: id,
          clearRoute: id == null,
          clearAgent: true,
        );
        _changeView('routes');
      },
      onSaved: () => ref.invalidate(routeMapDataProvider),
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
              color:
                  (((c['receivedAmount'] as num?)?.toDouble() ?? 0) / maxAmt) >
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

    for (final p
        in data.customers.isEmpty ? data.pendingCustomers : data.customers) {
      final paid = p['isPaid'] == true;
      if (paid ? !_showCollections : !_showPending) continue;
      if (p['lat'] == null || p['lng'] == null) continue;
      final photo = '${p['profilePhoto'] ?? ''}';
      final overdue = p['hasOverdue'] == true;
      final color = overdue
          ? AppColors.warning
          : paid
              ? AppColors.success
              : AppColors.danger;
      markers.add(
        Marker(
          point: LatLng(
            (p['lat'] as num).toDouble(),
            (p['lng'] as num).toDouble(),
          ),
          width: 40,
          height: 40,
          child: GestureDetector(
            onTap: () => setState(
              () => _selectedPopup = {
                '_kind': paid ? 'customer_paid' : 'pending',
                ...p,
              },
            ),
            child: CircleAvatar(
              backgroundColor: color,
              radius: 20,
              child: CircleAvatar(
                radius: 17,
                backgroundColor: AppColors.surface,
                foregroundImage: photo.isEmpty ? null : authedImage(ref, photo),
                child: Icon(
                  paid ? Icons.check_rounded : Icons.person_rounded,
                  color: color,
                ),
              ),
            ),
          ),
        ),
      );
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
              color:
                  _replayPing!.isMocked ? AppColors.danger : AppColors.primary,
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

    if (_eventPin != null)
      markers.add(Marker(
          point: _eventPin!,
          width: 50,
          height: 50,
          child: IgnorePointer(
              child: Icon(Icons.location_on,
                  size: 44, color: AppColors.primary))));
    return markers;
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
            width: 44,
            height: 44,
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
