import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:zolofund/core/network/dio_client.dart';
import 'package:zolofund/shared/constants/endpoints.dart';

/// Filter parameters for GET /api/v1/gps/route-map (server-computed, STABLE-8).
class RouteMapFilter {
  const RouteMapFilter({
    this.datePreset = 'today',
    this.customFrom,
    this.customTo,
    this.routeId,
    this.agentId,
    this.status = 'all',
    this.locationStatus = 'all',
    this.paymentMode = 'all',
    this.frequency = 'all',
    this.paymentStatus = 'all',
    this.q = '',
  });

  final String datePreset; // today | yesterday | 7d | 30d | custom
  final DateTime? customFrom;
  final DateTime? customTo;
  final String? routeId;
  final String? agentId;
  final String status; // all | online | offline | alerts
  final String locationStatus; // all | verified | mismatch | not_captured
  final String paymentMode; // all | cash | upi | bank
  final String frequency; // all | daily | weekly | biweekly | monthly
  final String paymentStatus; // all | paid | unpaid | overdue
  final String q;

  RouteMapFilter copyWith({
    String? datePreset,
    DateTime? customFrom,
    DateTime? customTo,
    String? routeId,
    bool clearRoute = false,
    String? agentId,
    bool clearAgent = false,
    String? status,
    String? locationStatus,
    String? paymentMode,
    String? frequency,
    String? paymentStatus,
    String? q,
  }) =>
      RouteMapFilter(
        datePreset: datePreset ?? this.datePreset,
        customFrom: customFrom ?? this.customFrom,
        customTo: customTo ?? this.customTo,
        routeId: clearRoute ? null : (routeId ?? this.routeId),
        agentId: clearAgent ? null : (agentId ?? this.agentId),
        status: status ?? this.status,
        locationStatus: locationStatus ?? this.locationStatus,
        paymentMode: paymentMode ?? this.paymentMode,
        frequency: frequency ?? this.frequency,
        paymentStatus: paymentStatus ?? this.paymentStatus,
        q: q ?? this.q,
      );

  ({DateTime from, DateTime to}) resolveRange() {
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    final tomorrow = today.add(const Duration(days: 1));
    switch (datePreset) {
      case 'yesterday':
        return (from: today.subtract(const Duration(days: 1)), to: today);
      case '7d':
        return (from: today.subtract(const Duration(days: 6)), to: tomorrow);
      case '30d':
        return (from: today.subtract(const Duration(days: 29)), to: tomorrow);
      case 'custom':
        if (customFrom != null && customTo != null) {
          final f = DateTime(customFrom!.year, customFrom!.month, customFrom!.day);
          final t = DateTime(customTo!.year, customTo!.month, customTo!.day)
              .add(const Duration(days: 1));
          return (from: f, to: t);
        }
        return (from: today, to: tomorrow);
      case 'today':
      default:
        return (from: today, to: tomorrow);
    }
  }

  Map<String, dynamic> toQueryParams() {
    final r = resolveRange();
    return {
      'from': r.from.toUtc().toIso8601String(),
      'to': r.to.toUtc().toIso8601String(),
      if (routeId != null && routeId!.isNotEmpty) 'routeId': routeId,
      if (agentId != null && agentId!.isNotEmpty) 'agentId': agentId,
      'status': status,
      'locationStatus': locationStatus,
      'paymentMode': paymentMode,
      'customerOverview': '1',
      'frequency': frequency,
      'paymentStatus': paymentStatus,
      if (q.trim().isNotEmpty) 'q': q.trim(),
    };
  }

  @override
  bool operator ==(Object other) =>
      identical(this, other) ||
      other is RouteMapFilter &&
          datePreset == other.datePreset &&
          customFrom == other.customFrom &&
          customTo == other.customTo &&
          routeId == other.routeId &&
          agentId == other.agentId &&
          status == other.status &&
          locationStatus == other.locationStatus &&
          paymentMode == other.paymentMode &&
          frequency == other.frequency &&
          paymentStatus == other.paymentStatus &&
          q == other.q;

  @override
  int get hashCode => Object.hash(
        datePreset,
        customFrom,
        customTo,
        routeId,
        agentId,
        status,
        locationStatus,
        paymentMode,
        frequency,
        paymentStatus,
        q,
      );
}

Color parseRouteHex(String? hex) {
  if (hex == null || hex.isEmpty) return const Color(0xFF7C3AED);
  final clean = hex.replaceFirst('#', '').trim();
  if (clean.length != 6) return const Color(0xFF7C3AED);
  final val = int.tryParse(clean, radix: 16);
  if (val == null) return const Color(0xFF7C3AED);
  return Color(0xFF000000 | val);
}

double _toDouble(dynamic v) =>
    v == null ? 0 : (v is num ? v.toDouble() : double.tryParse('$v') ?? 0);

double? _toDoubleOrNull(dynamic v) =>
    v == null ? null : (v is num ? v.toDouble() : double.tryParse('$v'));

class RouteMapSummary {
  const RouteMapSummary({
    this.totalAgents = 0,
    this.onlineAgents = 0,
    this.alertAgents = 0,
    this.totalRoutes = 0,
    this.totalCollected = 0,
    this.totalCollectionsCount = 0,
    this.verifiedCount = 0,
    this.mismatchCount = 0,
    this.noGpsCount = 0,
    this.verifiedPct = 0,
    this.totalDistanceKm = 0,
    this.totalStopsCount = 0,
    this.totalPendingCustomers = 0,
    this.totalCustomersCount = 0,
    this.totalCustomersCollected = 0,
    this.totalCustomersPending = 0,
    this.totalCustomersOverdue = 0,
    this.collectionProgressPct = 0,
    this.totalPendingAmount = 0,
    this.totalOverdueAmount = 0,
    this.frequencyCounts = const {},
    this.mockedPings = 0,
  });

  final int totalAgents;
  final int onlineAgents;
  final int alertAgents;
  final int totalRoutes;
  final double totalCollected;
  final int totalCollectionsCount;
  final int verifiedCount;
  final int mismatchCount;
  final int noGpsCount;
  final int verifiedPct;
  final double totalDistanceKm;
  final int totalStopsCount;
  final int totalPendingCustomers;
  final int totalCustomersCount;
  final int totalCustomersCollected;
  final int totalCustomersPending;
  final int totalCustomersOverdue;
  final int collectionProgressPct;
  final double totalPendingAmount;
  final double totalOverdueAmount;
  final Map<String, int> frequencyCounts;
  final int mockedPings;

  factory RouteMapSummary.fromJson(Map<String, dynamic> j) => RouteMapSummary(
        totalAgents: (j['totalAgents'] as num?)?.toInt() ?? 0,
        onlineAgents: (j['onlineAgents'] as num?)?.toInt() ?? 0,
        alertAgents: (j['alertAgents'] as num?)?.toInt() ?? 0,
        totalRoutes: (j['totalRoutes'] as num?)?.toInt() ?? 0,
        totalCollected: _toDouble(j['totalCollected']),
        totalCollectionsCount: (j['totalCollectionsCount'] as num?)?.toInt() ?? 0,
        verifiedCount: (j['verifiedCount'] as num?)?.toInt() ?? 0,
        mismatchCount: (j['mismatchCount'] as num?)?.toInt() ?? 0,
        noGpsCount: (j['noGpsCount'] as num?)?.toInt() ?? 0,
        verifiedPct: (j['verifiedPct'] as num?)?.toInt() ?? 0,
        totalDistanceKm: _toDouble(j['totalDistanceKm']),
        totalStopsCount: (j['totalStopsCount'] as num?)?.toInt() ?? 0,
        totalPendingCustomers: (j['totalPendingCustomers'] as num?)?.toInt() ?? 0,
        totalCustomersCount: (j['totalCustomersCount'] as num?)?.toInt() ?? 0,
        totalCustomersCollected:
            (j['totalCustomersCollected'] as num?)?.toInt() ?? 0,
        totalCustomersPending:
            (j['totalCustomersPending'] as num?)?.toInt() ?? 0,
        totalCustomersOverdue:
            (j['totalCustomersOverdue'] as num?)?.toInt() ?? 0,
        collectionProgressPct:
            (j['collectionProgressPct'] as num?)?.toInt() ?? 0,
        totalPendingAmount: _toDouble(j['totalPendingAmount']),
        totalOverdueAmount: _toDouble(j['totalOverdueAmount']),
        frequencyCounts: (j['frequencyCounts'] is Map)
            ? (j['frequencyCounts'] as Map).map(
                (k, v) => MapEntry('$k', (v as num?)?.toInt() ?? 0),
              )
            : const {},
        mockedPings: (j['mockedPings'] as num?)?.toInt() ?? 0,
      );
}

class RouteRollupItem {
  const RouteRollupItem({
    required this.routeId,
    required this.routeName,
    required this.color,
    this.agentNames = const [],
    this.collectedCount = 0,
    this.pendingCount = 0,
    this.collectedAmount = 0,
    this.verifiedCount = 0,
    this.mismatchCount = 0,
    this.noGpsCount = 0,
    this.completionPct = 0,
    this.centerLat,
    this.centerLng,
  });

  final String routeId;
  final String routeName;
  final Color color;
  final List<String> agentNames;
  final int collectedCount;
  final int pendingCount;
  final double collectedAmount;
  final int verifiedCount;
  final int mismatchCount;
  final int noGpsCount;
  final int completionPct;
  final double? centerLat;
  final double? centerLng;

  factory RouteRollupItem.fromJson(Map<String, dynamic> j) => RouteRollupItem(
        routeId: '${j['routeId'] ?? ''}',
        routeName: '${j['routeName'] ?? ''}',
        color: parseRouteHex(j['color'] as String?),
        agentNames: (j['agents'] as List<dynamic>? ?? const [])
            .whereType<Map<dynamic, dynamic>>()
            .map((a) => '${a['agentName'] ?? ''}')
            .where((s) => s.isNotEmpty)
            .toList(growable: false),
        collectedCount: (j['collectedCount'] as num?)?.toInt() ?? 0,
        pendingCount: (j['pendingCount'] as num?)?.toInt() ?? 0,
        collectedAmount: _toDouble(j['collectedAmount']),
        verifiedCount: (j['verifiedCount'] as num?)?.toInt() ?? 0,
        mismatchCount: (j['mismatchCount'] as num?)?.toInt() ?? 0,
        noGpsCount: (j['noGpsCount'] as num?)?.toInt() ?? 0,
        completionPct: (j['completionPct'] as num?)?.toInt() ?? 0,
        centerLat: _toDoubleOrNull(j['centerLat']),
        centerLng: _toDoubleOrNull(j['centerLng']),
      );
}

class RouteMapData {
  const RouteMapData({
    this.geofenceRadiusM = 200,
    this.summary = const RouteMapSummary(),
    this.routes = const [],
    this.agents = const [],
    this.collections = const [],
    this.pendingCustomers = const [],
    this.customers = const [],
    this.stops = const [],
    this.availableRoutes = const [],
    this.availableAgents = const [],
  });

  final int geofenceRadiusM;
  final RouteMapSummary summary;
  final List<RouteRollupItem> routes;
  final List<Map<String, dynamic>> agents;
  final List<Map<String, dynamic>> collections;
  final List<Map<String, dynamic>> pendingCustomers;
  final List<Map<String, dynamic>> customers;
  final List<Map<String, dynamic>> stops;
  final List<({String id, String name, Color color})> availableRoutes;
  final List<({String id, String name})> availableAgents;

  factory RouteMapData.fromJson(Map<String, dynamic> j) => RouteMapData(
        geofenceRadiusM: (j['geofenceRadiusM'] as num?)?.toInt() ?? 200,
        summary: j['summary'] is Map
            ? RouteMapSummary.fromJson(
                Map<String, dynamic>.from(j['summary'] as Map),
              )
            : const RouteMapSummary(),
        routes: (j['routes'] as List<dynamic>? ?? const [])
            .whereType<Map<dynamic, dynamic>>()
            .map((e) => RouteRollupItem.fromJson(Map<String, dynamic>.from(e)))
            .toList(growable: false),
        agents: (j['agents'] as List<dynamic>? ?? const [])
            .whereType<Map<dynamic, dynamic>>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList(growable: false),
        collections: (j['collections'] as List<dynamic>? ?? const [])
            .whereType<Map<dynamic, dynamic>>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList(growable: false),
        pendingCustomers: (j['pendingCustomers'] as List<dynamic>? ?? const [])
            .whereType<Map<dynamic, dynamic>>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList(growable: false),
        customers: (j['customers'] as List<dynamic>? ?? const [])
            .whereType<Map<dynamic, dynamic>>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList(growable: false),
        stops: (j['stops'] as List<dynamic>? ?? const [])
            .whereType<Map<dynamic, dynamic>>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList(growable: false),
        availableRoutes: (j['availableRoutes'] as List<dynamic>? ?? const [])
            .whereType<Map<dynamic, dynamic>>()
            .map((e) => (
                  id: '${e['id'] ?? ''}',
                  name: '${e['name'] ?? ''}',
                  color: parseRouteHex(e['color'] as String?),
                ),)
            .toList(growable: false),
        availableAgents: (j['availableAgents'] as List<dynamic>? ?? const [])
            .whereType<Map<dynamic, dynamic>>()
            .map((e) => (id: '${e['id'] ?? ''}', name: '${e['name'] ?? ''}'))
            .toList(growable: false),
      );
}

final routeMapFilterProvider = StateProvider<RouteMapFilter>(
  (ref) => const RouteMapFilter(),
);

final routeMapDataProvider = FutureProvider.autoDispose<RouteMapData>((ref) async {
  final filter = ref.watch(routeMapFilterProvider);
  final dio = ref.watch(dioProvider);
  final res = await dio.get<Map<String, dynamic>>(
    Endpoints.gpsRouteMap,
    queryParameters: filter.toQueryParams(),
  );
  return unwrapEnvelope<RouteMapData>(
    res,
    (dynamic d) => RouteMapData.fromJson(Map<String, dynamic>.from(d as Map)),
  );
});
