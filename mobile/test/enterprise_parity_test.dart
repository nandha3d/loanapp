import 'package:flutter_test/flutter_test.dart';
import 'package:zolofund/core/gps/gps_pinger.dart';
import 'package:zolofund/data/models/user.dart';
import 'package:zolofund/data/models/agent_location.dart';
import 'package:zolofund/features/settings/customer_import_screen.dart';

void main() {
  test('playback does not connect separate trail segments', () {
    final segments = trailSegments([
      for (var i = 0; i < 4; i++)
        AgentPing(lat: 1, lng: 2, capturedAt: DateTime.utc(2026, 1, 1, i), breakBefore: i == 2),
    ]);
    expect(segments.map((s) => s.length), [2, 2]);
  });
  test('continuous tracking needs an entitled active agent', () {
    const user = User(
        id: 'test',
        name: '',
        phone: '',
        username: '',
        role: UserRole.agent,
        appType: AppType.microlending,
        status: 'active',
        totpEnabled: false,
        enabledModules: [],
        gpsTrackingEnabled: true);
    expect(trackingAllowed(null), isFalse);
    expect(trackingAllowed(user), isTrue);
    expect(trackingAllowed(user.copyWith(gpsTrackingEnabled: false)), isFalse);
    expect(trackingAllowed(user.copyWith(status: 'suspended')), isFalse);
    expect(trackingAllowed(user.copyWith(appType: AppType.chitfunds)), isFalse);
  });
  test('incomplete or duplicate acknowledgements retain pending GPS data', () {
    expect(
        batchConfirmed({
          'accepted': 1,
          'rejected': [1]
        }, 2),
        isTrue);
    expect(batchConfirmed({'accepted': 1}, 2), isFalse);
    expect(
        batchConfirmed({
          'accepted': 0,
          'rejected': [1, 1]
        }, 2),
        isFalse);
    expect(
        batchConfirmed({
          'accepted': 1,
          'rejected': [2]
        }, 2),
        isFalse);
  });
  test('customer import retry excludes successful rows', () {
    expect(
        failedImportRows([
          'a',
          'b',
          'c'
        ], [
          {'row': 2},
          {'row': 2},
          {'row': 9}
        ]),
        ['b']);
    expect(failedImportRows(['a'], <dynamic>[]), isEmpty);
  });
}
