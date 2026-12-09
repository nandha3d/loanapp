import 'dart:async';
import 'dart:math' as math;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';
import 'package:permission_handler/permission_handler.dart' hide ServiceStatus;

/// GPS-04/05: low-overhead location helper.
/// Battery-friendly: explicit one-shot reads + opt-in stream during collection.
class GpsService {
  GpsService();

  Future<bool> ensurePermission() async {
    if (!await Geolocator.isLocationServiceEnabled()) return false;
    var perm = await Geolocator.checkPermission();
    if (perm == LocationPermission.denied) {
      perm = await Geolocator.requestPermission();
    }
    if (perm == LocationPermission.deniedForever) {
      await openAppSettings();
      return false;
    }
    return perm == LocationPermission.whileInUse ||
        perm == LocationPermission.always;
  }

  /// Requests foreground location first, then follows up with the
  /// "Allow all the time" (background) prompt — Android only shows the
  /// always-allow option as a separate, second request after while-in-use is
  /// already granted. Returns true only if background ("always") was granted.
  Future<bool> requestAlwaysPermission() async {
    if (!await Geolocator.isLocationServiceEnabled()) return false;
    final whileInUse = await Permission.locationWhenInUse.request();
    if (!whileInUse.isGranted) return false;
    final always = await Permission.locationAlways.request();
    return always.isGranted;
  }

  /// Current permission tier, for banners/status checks — does not prompt.
  Future<LocationPermission> currentPermission() =>
      Geolocator.checkPermission();

  /// Detailed status check for GPS enforcement: checks both hardware service
  /// and app permission status.
  Future<({bool serviceEnabled, LocationPermission permission, bool isFullyEnabled})>
      checkGpsStatus() async {
    final serviceEnabled = await Geolocator.isLocationServiceEnabled();
    final perm = await Geolocator.checkPermission();
    final isFullyEnabled = serviceEnabled &&
        (perm == LocationPermission.whileInUse ||
            perm == LocationPermission.always);
    return (
      serviceEnabled: serviceEnabled,
      permission: perm,
      isFullyEnabled: isFullyEnabled,
    );
  }

  Future<bool> isLocationServiceEnabled() =>
      Geolocator.isLocationServiceEnabled();

  Future<bool> openLocationSettings() => Geolocator.openLocationSettings();

  Future<bool> openAppSettingsScreen() => openAppSettings();

  Stream<ServiceStatus> serviceStatusStream() =>
      Geolocator.getServiceStatusStream();

  Future<Position?> currentPosition({
    LocationAccuracy accuracy = LocationAccuracy.high,
    Duration timeout = const Duration(seconds: 10),
  }) async {
    if (!await ensurePermission()) return null;
    try {
      return await Geolocator.getCurrentPosition(
        locationSettings: LocationSettings(
          accuracy: accuracy,
          timeLimit: timeout,
        ),
      );
    } catch (_) {
      return null;
    }
  }

  /// Best-effort location for capture-at-creation flows: try a live fix
  /// first, then fall back to the device's last cached fix (works even with
  /// GPS off / indoors — the OS keeps a network-based last-known location)
  /// so a customer's location still gets saved instead of staying blank.
  Future<Position?> currentOrLastKnown({
    LocationAccuracy accuracy = LocationAccuracy.high,
    Duration timeout = const Duration(seconds: 10),
  }) async {
    final live = await currentPosition(accuracy: accuracy, timeout: timeout);
    if (live != null) return live;
    if (!await ensurePermission()) return null;
    try {
      return await Geolocator.getLastKnownPosition();
    } catch (_) {
      return null;
    }
  }

  /// GPS-05: stream during active collection session only.
  /// `distanceFilter` reduces ping count (m).
  Stream<Position> trackStream({
    LocationAccuracy accuracy = LocationAccuracy.high,
    int distanceFilterM = 20,
  }) {
    return Geolocator.getPositionStream(
      locationSettings: LocationSettings(
        accuracy: accuracy,
        distanceFilter: distanceFilterM,
      ),
    );
  }

  /// Passive read (never opens OS permission prompts/settings).
  /// Returns live fix first, or cached last-known position if permitted.
  Future<Position?> passiveCurrentOrLastKnown({
    LocationAccuracy accuracy = LocationAccuracy.high,
    Duration timeout = const Duration(seconds: 6),
  }) async {
    final status = await checkGpsStatus();
    if (!status.isFullyEnabled) return null;
    try {
      return await Geolocator.getCurrentPosition(
        locationSettings: LocationSettings(
          accuracy: accuracy,
          timeLimit: timeout,
        ),
      );
    } catch (_) {
      try {
        return await Geolocator.getLastKnownPosition();
      } catch (_) {
        return null;
      }
    }
  }
}

/// Spatial formatting & geometry helpers shared across map widgets.
class GpsGeo {
  GpsGeo._();

  static double distanceMeters(
    double lat1,
    double lng1,
    double lat2,
    double lng2,
  ) =>
      Geolocator.distanceBetween(lat1, lng1, lat2, lng2);

  static double bearingDeg(
    double lat1,
    double lng1,
    double lat2,
    double lng2,
  ) =>
      Geolocator.bearingBetween(lat1, lng1, lat2, lng2);

  static String formatDistance(double? meters) {
    if (meters == null) return '';
    if (meters < 1000) return '${meters.round()} m';
    return '${(meters / 1000).toStringAsFixed(1)} km';
  }

  static String formatEta(double? meters, {double speedKmh = 25}) {
    if (meters == null) return '';
    final mins = math.max(1, (meters / (speedKmh * 1000 / 60)).round());
    if (mins < 60) return '~$mins min';
    final hrs = mins ~/ 60;
    final rem = mins % 60;
    return rem == 0 ? '~${hrs}h' : '~${hrs}h ${rem}m';
  }

  static String formatCoords(double lat, double lng) =>
      '${lat.toStringAsFixed(5)}, ${lng.toStringAsFixed(5)}';
}

final gpsServiceProvider = Provider<GpsService>((_) => GpsService());

/// Passive hardware + permission status snapshot (never prompts OS).
final gpsStatusProvider = FutureProvider.autoDispose<
    ({bool serviceEnabled, LocationPermission permission, bool isFullyEnabled})>(
  (ref) => ref.read(gpsServiceProvider).checkGpsStatus(),
);

/// Reactive device GPS stream: immediately emits cached/quick fix when
/// permission & location service are active, then streams movement every 12m.
final devicePositionProvider = StreamProvider.autoDispose<Position?>((ref) async* {
  final gps = ref.read(gpsServiceProvider);
  final status = await gps.checkGpsStatus();
  if (!status.isFullyEnabled) {
    yield null;
    return;
  }

  // Emit fast last-known position immediately so map doesn't sit over India
  // while GPS satellite lock warms up.
  try {
    final last = await Geolocator.getLastKnownPosition();
    if (last != null) yield last;
  } catch (_) {}

  final initial = await gps.passiveCurrentOrLastKnown(
    timeout: const Duration(seconds: 6),
  );
  if (initial != null) yield initial;

  try {
    await for (final pos in gps.trackStream(distanceFilterM: 12)) {
      yield pos;
    }
  } catch (_) {
    // Stream aborted (service disabled mid-session) — keep last emitted value.
  }
});
