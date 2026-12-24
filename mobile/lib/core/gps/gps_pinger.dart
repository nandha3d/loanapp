import 'dart:async';
import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:dio/dio.dart';
import 'package:zolofund/core/auth/auth_controller.dart';
import 'package:zolofund/data/models/user.dart';
import 'package:zolofund/shared/constants/endpoints.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';
import 'package:hive_flutter/hive_flutter.dart';
import 'package:zolofund/core/network/dio_client.dart';
import 'package:zolofund/core/gps/gps_service.dart';

const _kQueueBox = 'gps_ping_queue';
const _kQueueCap = 1000;

bool trackingAllowed(User? user) =>
    user != null &&
    user.status == 'active' &&
    user.role == UserRole.agent &&
    user.gpsTrackingEnabled &&
    !AppType.userIsChit(user);

// A reply must account for every submitted point. Rejections are terminal
// (invalid or outside duty); an ambiguous reply leaves the full batch on disk.
bool batchConfirmed(dynamic data, int size) {
  if (data is! Map || data['accepted'] is! int || data['rejected'] is! List)
    return false;
  final rejected = data['rejected'] as List;
  return rejected.every((i) => i is int && i >= 0 && i < size) &&
      rejected.toSet().length == rejected.length &&
      data['accepted'] == size - rejected.length;
}

enum TrackingNotice { paused, retrying, full }

bool gpsQueueFull(int length) => length >= _kQueueCap;

class GpsPinger {
  GpsPinger(this._ref);
  final Ref _ref;
  final notice = ValueNotifier<TrackingNotice?>(null);
  StreamSubscription<Position>? _sub;
  Timer? _timer;
  int _generation = 0;

  Future<void> stop() async {
    _generation++;
    notice.value = null;
    _timer?.cancel();
    final sub = _sub;
    _sub = null;
    await sub?.cancel();
    // Never flush with credentials that may have changed during logout.
  }

  Future<void> start({String? routeId, int distanceFilterM = 20}) async {
    final pendingStop = stop();
    final generation = _generation;
    await pendingStop;
    if (generation != _generation) return;
    final user = _ref.read(authControllerProvider).user;
    if (!trackingAllowed(user)) return;
    final gps = _ref.read(gpsServiceProvider);
    final dio = _ref.read(dioProvider);
    String? owner;

    Future<void> renew() async {
      if (generation != _generation) return;
      try {
        final status = await gps.checkGpsStatus();
        if (generation != _generation) return;
        if (!status.isFullyEnabled) {
          notice.value = TrackingNotice.paused;
          return;
        }
        final elapsed = Stopwatch()..start();
        final response = await dio.get<Map<String, dynamic>>(Endpoints.gpsPing);
        if (generation != _generation) return;
        final data = response.data?['data'] as Map?;
        final key = data?['owner'];
        final ms = data?['leaseMs'];
        if (key is! String ||
            key.isEmpty ||
            data?['userId'] != user!.id ||
            (owner != null && owner != key) ||
            ms is! int ||
            ms <= 0) {
          notice.value = TrackingNotice.paused;
          return;
        }
        owner = key;
        final box = await Hive.openBox<dynamic>(_kQueueBox);
        // Legacy queues lack provenance. They must never be attributed to a login.
        // Leave the unowned legacy key quarantined pending a retention decision.
        if (generation != _generation) return;
        final raw = box.get(key);
        final pending = raw is String
            ? (jsonDecode(raw) as List).cast<Map<String, dynamic>>().toList()
            : <Map<String, dynamic>>[];
        if (pending.isNotEmpty) {
          final ack = await dio.post<Map<String, dynamic>>(Endpoints.gpsPing,
              data: {'owner': key, 'pings': pending});
          if (generation != _generation) return;
          if (!batchConfirmed(ack.data?['data'], pending.length)) {
            notice.value = TrackingNotice.retrying;
            _timer = Timer(const Duration(seconds: 30), renew);
            return;
          }
          await box.delete(key);
          if (generation != _generation) return;
          pending.clear();
        }
        if (generation != _generation) return;
        final remaining = ms - elapsed.elapsedMilliseconds;
        if (remaining <= 0) {
          _timer = Timer(Duration.zero, renew);
          return;
        }
        notice.value = null;
        _sub = gps.trackStream(distanceFilterM: distanceFilterM).listen((p) {
          if (generation != _generation || elapsed.elapsedMilliseconds >= ms)
            return;
          if (gpsQueueFull(pending.length)) return;
          pending.add({
            'lat': p.latitude,
            'lng': p.longitude,
            'accuracyM': p.accuracy,
            'speedMps': p.speed,
            'capturedAt': p.timestamp.toUtc().toIso8601String(),
            'isMocked': p.isMocked,
            if (routeId != null) 'routeId': routeId,
          });
          // Pause acquisition at capacity. Never evict an unacknowledged point.
          if (gpsQueueFull(pending.length)) {
            notice.value = TrackingNotice.full;
            _sub?.pause();
          }
          unawaited(
              box.put(key, jsonEncode(pending)).catchError((Object _) async {
            if (generation == _generation) await stop();
          }));
        }, onError: (Object _) {
          if (generation == _generation) unawaited(stop());
        });
        _timer = Timer(Duration(milliseconds: remaining), () async {
          if (generation != _generation) return;
          final sub = _sub;
          _sub = null;
          await sub?.cancel();
          await renew();
        });
      } catch (error) {
        if (generation != _generation) return;
        if (error is DioException &&
            [401, 403].contains(error.response?.statusCode)) {
          notice.value = TrackingNotice.paused;
          return;
        }
        notice.value = TrackingNotice.retrying;
        _timer = Timer(const Duration(seconds: 30), renew);
      }
    }

    await renew();
  }
}

final gpsPingerProvider = Provider<GpsPinger>((ref) {
  final pinger = GpsPinger(ref);
  ref.listen(authControllerProvider.select((s) => s.user), (before, after) {
    if (!trackingAllowed(after) ||
        before?.id != after?.id ||
        before?.tenantSlug != after?.tenantSlug ||
        before?.branchId != after?.branchId ||
        before?.appType != after?.appType) {
      unawaited(pinger.stop());
    }
  });
  ref.onDispose(() {
    unawaited(pinger.stop());
    pinger.notice.dispose();
  });
  return pinger;
});
