import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:latlong2/latlong.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:zolofund/core/l10n/language_controller.dart';
import 'package:zolofund/core/theme/app_colors.dart';
import 'package:zolofund/core/network/authed_image.dart';
import 'package:zolofund/core/network/dio_client.dart';
import 'package:zolofund/data/services/customer_service.dart';
import 'package:zolofund/features/location/location_picker_screen.dart';
import 'package:zolofund/shared/constants/endpoints.dart';
import 'package:zolofund/shared/widgets/osm_attribution.dart';

LatLng? visitPoint(num? lat, num? lng) {
  if (lat == null ||
      lng == null ||
      !lat.isFinite ||
      !lng.isFinite ||
      lat.abs() > 90 ||
      lng.abs() > 180 ||
      (lat == 0 && lng == 0)) {
    return null;
  }
  return LatLng(lat.toDouble(), lng.toDouble());
}

class Visit {
  const Visit({
    required this.id,
    required this.name,
    required this.route,
    required this.routeName,
    required this.point,
    required this.pending,
    this.photo,
    this.detail = '',
    this.overdue = false,
    this.onOpen,
    this.onReplay,
    this.phone,
  });
  final String id, name, route, routeName, detail;
  final String? photo, phone;
  final LatLng? point;
  final bool pending, overdue;
  final VoidCallback? onOpen, onReplay;
}

class VisitMap extends ConsumerStatefulWidget {
  const VisitMap({
    super.key,
    required this.visits,
    required this.routes,
    required this.route,
    required this.select,
    required this.onSaved,
    this.baseLayer,
    this.origin,
    this.onAssign,
    this.agents = '',
    this.canPin = true,
  });
  final Widget? baseLayer;
  final List<Visit> visits;
  final Map<String, String> routes;
  final String? route;
  final ValueChanged<String?> select;
  final VoidCallback onSaved;
  final VoidCallback? onAssign;
  final String agents;
  final LatLng? origin;
  final bool canPin;
  @override
  ConsumerState<VisitMap> createState() => _VisitMapState();
}

class _VisitMapState extends ConsumerState<VisitMap> {
  late T labels;
  final controller = MapController();
  List<String> order = [];
  List<LatLng> line = [];
  bool road = false, exact = true, busy = false, failed = false;
  final legs = <String, String>{};
  String estimate = '';
  bool custom = false;
  int revision = 0;
  String? selected;
  List<Visit> get stops => widget.visits
      .where((v) => widget.route == null || v.route == widget.route)
      .toList();
  String get signature => [
        widget.route,
        widget.agents,
        for (final v in stops) (v.id, v.point, v.pending),
      ].join('|');
  String? last;
  @override
  void dispose() {
    controller.dispose();
    super.dispose();
  }

  @override
  void initState() {
    super.initState();
    _schedule();
  }

  @override
  void didUpdateWidget(VisitMap old) {
    super.didUpdateWidget(old);
    if (signature != last || (old.origin == null) != (widget.origin == null)) {
      _schedule();
    }
  }

  void _schedule() {
    last = signature;
    revision++;
    custom = false;
    estimate = '';
    legs.clear();
    order = [];
    line = [];
    busy = false;
    failed = false;
    selected = null;
    final token = revision;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted || token != revision) return;
      _fit();
      if (widget.route != null) _plan();
    });
  }

  void _fit() {
    final pts = <LatLng>{
      if (widget.origin != null) widget.origin!,
      for (final v in stops)
        if (v.point != null) v.point!,
      ...line,
    };
    if (pts.isEmpty) return;
    if (pts.length == 1) {
      controller.move(pts.first, 16);
      return;
    }
    controller.fitCamera(
      CameraFit.bounds(
        bounds: LatLngBounds.fromPoints(pts.toList()),
        padding: const EdgeInsets.fromLTRB(38, 42, 48, 48),
        maxZoom: 17,
      ),
    );
  }

  Future<void> _customize(List<Visit> ordered, T t) async {
    final token = revision;
    final rows = ordered.where((v) => v.pending && v.point != null).toList();
    final saved = await showModalBottomSheet<bool>(
        context: context,
        showDragHandle: true,
        useSafeArea: true,
        isScrollControlled: true,
        builder: (ctx) => FractionallySizedBox(
            heightFactor: .72,
            child: Column(children: [
              Text(t.x('journey.edit'),
                  style: Theme.of(ctx).textTheme.titleLarge),
              Expanded(
                  child: StatefulBuilder(
                      builder: (context, update) => ReorderableListView.builder(
                            buildDefaultDragHandles: false,
                            itemCount: rows.length,
                            onReorder: (from, to) => update(() {
                              if (to > from) to--;
                              rows.insert(to, rows.removeAt(from));
                            }),
                            itemBuilder: (_, i) => ListTile(
                                key: ValueKey(rows[i].id),
                                leading: CircleAvatar(child: Text('${i + 1}')),
                                title: Text(rows[i].name),
                                subtitle: Text(rows[i].routeName),
                                trailing: ReorderableDragStartListener(
                                    index: i,
                                    child: const Padding(
                                        padding: EdgeInsets.all(12),
                                        child:
                                            Icon(Icons.drag_handle_rounded)))),
                          ))),
              SafeArea(
                  child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: FilledButton.icon(
                          onPressed: () => Navigator.pop(ctx, true),
                          icon: const Icon(Icons.route_outlined),
                          label: Text(t.x('common.save')))))
            ])));
    if (mounted && saved == true && token == revision) await _plan(rows);
  }

  Future<void> _plan([List<Visit>? manual]) async {
    final list =
        manual ?? stops.where((v) => v.pending && v.point != null).toList();
    if (list.isEmpty) return;
    final token = ++revision;
    setState(() {
      busy = true;
      line = [];
      estimate = '';
      legs.clear();
      custom = manual != null;
      order = manual?.map((v) => v.id).toList() ?? [];
      selected = null;
      failed = false;
    });
    List<double> pair(LatLng p) => [p.latitude, p.longitude];
    try {
      final res = await ref.read(dioProvider).post<Map<String, dynamic>>(
        Endpoints.visitOrder,
        data: {
          'manual': manual != null,
          'stops': [for (final v in list) pair(v.point!)],
          if (widget.origin != null) 'origin': pair(widget.origin!),
        },
      );
      final result =
          unwrapEnvelope(res, (dynamic d) => d as Map<String, dynamic>);
      if (!mounted || token != revision) return;
      final ids = [for (final i in result['order'] as List) list[i as int].id];
      final path = [
        for (final p in result['line'] as List)
          LatLng((p[0] as num).toDouble(), (p[1] as num).toDouble()),
      ];
      setState(() {
        order = ids;
        line = result['road'] == true ? path : [];
        failed = line.isEmpty && (list.length > 1 || widget.origin != null);
        final t = labels;
        String metrics(Map<dynamic, dynamic> x) =>
            "${x['metres']} m · ≈ ${x['minutes']} ${t.x('journey.min')}";
        if (line.isNotEmpty && result['metres'] != null) {
          estimate = metrics(result);
          for (final leg in result['legs'] as List) {
            legs[list[leg['stop'] as int].id] =
                metrics(leg as Map<dynamic, dynamic>);
          }
        }
        road = result['road'] == true;
        exact = result['exact'] == true;
      });
      _fit();
    } catch (_) {
      if (mounted && token == revision) setState(() => failed = true);
    } finally {
      if (mounted && token == revision) setState(() => busy = false);
    }
  }

  Future<void> _pin(Visit v, T t) async {
    final picked = await Navigator.push<PickedLocation>(
      context,
      MaterialPageRoute(
        builder: (_) => LocationPickerScreen(
          title: v.name,
          initialLat: widget.origin?.latitude,
          initialLng: widget.origin?.longitude,
        ),
      ),
    );
    if (!mounted ||
        picked == null ||
        !widget.canPin ||
        !stops.any((s) => s.id == v.id)) {
      return;
    }
    try {
      final updated = await ref
          .read(customerServiceProvider)
          .update(v.id, {'lat': picked.lat, 'lng': picked.lng});
      if (!mounted) return;
      widget.onSaved();
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            t.x(
              updated == null ? 'map.geotag_pending' : 'map.geotag_saved',
            ),
          ),
        ),
      );
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(t.x('common.error'))));
      }
    }
  }

  void _focus(Visit v) {
    setState(() => selected = v.id);
    if (v.point != null) controller.move(v.point!, 17);
  }

  Widget _avatar(Visit v) {
    final color = v.overdue
        ? AppColors.danger
        : v.pending
            ? AppColors.warning
            : AppColors.success;
    final i = order.indexOf(v.id);
    return Stack(
      clipBehavior: Clip.none,
      children: [
        CircleAvatar(
          radius: 21,
          backgroundColor: color,
          child: CircleAvatar(
            radius: 18,
            foregroundImage:
                v.photo?.isNotEmpty == true ? authedImage(ref, v.photo!) : null,
            backgroundColor: AppColors.surface,
            child: Icon(Icons.person_rounded, color: color),
          ),
        ),
        if (i >= 0)
          Positioned(
            right: -4,
            bottom: -4,
            child: CircleAvatar(
              radius: 10,
              backgroundColor: AppColors.primary,
              child: FittedBox(
                child: Text(
                  '${i + 1}',
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 12,
                    fontWeight: FontWeight.bold,
                  ),
                ),
              ),
            ),
          ),
      ],
    );
  }

  Widget _row(Visit v, T t, {BuildContext? sheet}) {
    void go(VoidCallback action) {
      if (sheet != null) Navigator.pop(sheet);
      _focus(v);
      action();
    }

    return Row(
      children: [
        Expanded(
          child: ListTile(
            contentPadding: const EdgeInsets.only(left: 10),
            leading: _avatar(v),
            title: Text(v.name, maxLines: 1, overflow: TextOverflow.ellipsis),
            subtitle: Text(
              [
                if (legs.containsKey(v.id)) legs[v.id]!,
                v.routeName,
                v.detail,
                if (v.point == null) t.x('rte.loc_not_captured'),
              ].where((x) => x.isNotEmpty).join(' · '),
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
            ),
            onTap: () => go(v.onOpen ?? () {}),
          ),
        ),
        if (v.point == null && widget.canPin)
          IconButton.filledTonal(
            tooltip: t.x('map.geotag_customer'),
            onPressed: () => go(() => _pin(v, t)),
            icon: const Icon(Icons.add_location_alt_outlined),
          ),
        if (v.point != null)
          IconButton(
            tooltip: t.x('cust.directions'),
            icon: const Icon(Icons.near_me_outlined),
            onPressed: () => go(
              () => launchUrl(
                Uri.https('www.google.com', '/maps/dir/', {
                  'api': '1',
                  'destination': '${v.point!.latitude},${v.point!.longitude}',
                }),
                mode: LaunchMode.externalApplication,
              ),
            ),
          ),
        if (v.onReplay != null)
          IconButton(
            tooltip: t.x('fleet.replay'),
            icon: const Icon(Icons.play_circle_outline),
            onPressed: () => go(v.onReplay!),
          ),
        if ((sheet != null || v.onOpen == null) && v.phone?.isNotEmpty == true)
          IconButton(
            tooltip: t.x('cust.call'),
            icon: const Icon(Icons.call_outlined),
            onPressed: () => launchUrl(Uri(scheme: 'tel', path: v.phone)),
          ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final t = labels = T.of(ref);
    final items = stops;
    final byId = {for (final v in items) v.id: v};
    final sorted = [
      for (final id in order)
        if (byId[id] != null) byId[id]!,
      for (final v in items)
        if (!order.contains(v.id)) v,
    ];
    final current = byId[selected] ?? sorted.firstOrNull;
    final missing = items.where((v) => v.point == null).length;
    final origin = widget.origin;
    return Column(
      children: [
        if (widget.routes.isNotEmpty)
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 10),
            child: Row(
              children: [
                for (final key in <String?>[null, ...widget.routes.keys])
                  Padding(
                    padding: const EdgeInsets.only(right: 6),
                    child: ChoiceChip(
                      showCheckmark: false,
                      selected: widget.route == key,
                      label: Text(
                        key == null
                            ? t.x('coll.all_routes')
                            : widget.routes[key]!,
                      ),
                      onSelected: (_) => widget.select(key),
                    ),
                  ),
              ],
            ),
          ),
        Expanded(
          child: Stack(
            children: [
              FlutterMap(
                mapController: controller,
                options: MapOptions(
                  initialCenter: origin ?? const LatLng(20.5937, 78.9629),
                  initialZoom: origin == null ? 5 : 15,
                ),
                children: [
                  widget.baseLayer ??
                      TileLayer(
                        urlTemplate:
                            'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                        userAgentPackageName: 'com.zolofund.app',
                      ),
                  if (line.length > 1)
                    PolylineLayer(
                      polylines: [
                        Polyline(
                          points: line,
                          color: AppColors.primary,
                          strokeWidth: 5,
                          borderColor: AppColors.surface,
                          borderStrokeWidth: 2,
                        ),
                      ],
                    ),
                  MarkerLayer(
                    markers: [
                      if (origin != null)
                        Marker(
                          point: origin,
                          child: Icon(Icons.my_location, color: AppColors.info),
                        ),
                      for (final v in items)
                        if (v.point != null)
                          Marker(
                            point: v.point!,
                            width: 46,
                            height: 46,
                            child: Semantics(
                              label: v.name,
                              button: true,
                              child: GestureDetector(
                                onTap: () => _focus(v),
                                child: _avatar(v),
                              ),
                            ),
                          ),
                    ],
                  ),
                  const Align(
                    alignment: Alignment.bottomRight,
                    child: FittedBox(
                      fit: BoxFit.scaleDown,
                      child: OsmAttribution(),
                    ),
                  ),
                ],
              ),
              Positioned(
                top: 6,
                right: 8,
                child: IconButton.filledTonal(
                  tooltip: t.x('admin.fit_all'),
                  onPressed: _fit,
                  icon: const Icon(Icons.center_focus_strong_rounded),
                ),
              ),
              if (items.isEmpty || missing == items.length)
                Center(
                  child: Material(
                    color: AppColors.surface,
                    borderRadius: BorderRadius.circular(16),
                    child: TextButton.icon(
                      onPressed: current != null && widget.canPin
                          ? () => _pin(current, t)
                          : null,
                      icon: const Icon(Icons.add_location_alt_outlined),
                      label: Text(
                        t.x(items.isEmpty ? 'fleet.empty' : 'fleet.pins'),
                      ),
                    ),
                  ),
                ),
              if (busy) const LinearProgressIndicator(),
            ],
          ),
        ),
        Material(
          color: AppColors.surface,
          child: ConstrainedBox(
            constraints: BoxConstraints(
              maxHeight: MediaQuery.sizeOf(context).height * .24,
            ),
            child: SingleChildScrollView(
              child: Column(
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: TextButton.icon(
                          icon: const Icon(Icons.format_list_numbered_rounded),
                          onPressed: () => showModalBottomSheet<void>(
                            context: context,
                            showDragHandle: true,
                            isScrollControlled: true,
                            useSafeArea: true,
                            builder: (ctx) => FractionallySizedBox(
                              heightFactor: .78,
                              child: ListView.builder(
                                itemCount: sorted.length,
                                itemBuilder: (_, i) =>
                                    _row(sorted[i], t, sheet: ctx),
                              ),
                            ),
                          ),
                          label: Text(
                            "${t.x('nav.customers')} · ${items.length}${missing > 0 ? '  /  $missing ${t.x('rte.loc_not_captured')}' : ''}",
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                      ),
                      if (items
                              .where((v) => v.pending && v.point != null)
                              .length >
                          1)
                        TextButton.icon(
                            onPressed:
                                busy ? null : () => _customize(sorted, t),
                            icon: const Icon(Icons.reorder_rounded),
                            label: Text(t.x('journey.edit'))),
                      if (items.any((v) => v.pending && v.point != null))
                        IconButton(
                          tooltip:
                              t.x(failed ? 'common.retry' : 'map.smart_tour'),
                          onPressed: busy
                              ? null
                              : () => _plan(failed && custom
                                  ? sorted
                                      .where(
                                          (v) => v.pending && v.point != null)
                                      .toList()
                                  : null),
                          icon: Icon(
                            failed ? Icons.refresh : Icons.alt_route_rounded,
                          ),
                        ),
                      if (widget.onAssign != null && widget.route != null)
                        IconButton.filledTonal(
                          tooltip: t.x('set.assign_agent'),
                          onPressed: widget.onAssign,
                          icon: const Icon(Icons.person_add_alt_1_rounded),
                        ),
                    ],
                  ),
                  if (widget.agents.isNotEmpty || order.isNotEmpty || failed)
                    Text(
                      [
                        widget.agents,
                        if (failed) t.x('journey.unavailable'),
                        if (estimate.isNotEmpty) estimate,
                        if (!exact && road && !custom && estimate.isNotEmpty)
                          t.x('visit.estimated'),
                      ].where((v) => v.isNotEmpty).join(' · '),
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                  if (current != null) _row(current, t),
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }
}
