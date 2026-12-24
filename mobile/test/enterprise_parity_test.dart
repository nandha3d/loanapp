import 'package:zolofund/data/services/gold_service.dart';
import 'package:zolofund/data/local/collection_queue.dart';
import 'package:zolofund/data/models/collection_entry.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:zolofund/core/gps/gps_pinger.dart';
import 'package:zolofund/data/models/user.dart';
import 'package:zolofund/data/models/agent_location.dart';
import 'package:zolofund/features/settings/customer_import_screen.dart';

void main() {
  test('gold custody follows server eligibility and keeps return authority separate', () {
    final summary = GoldServicingSummary.fromJson({
      'canManage': true, 'canRelease': false, 'canRepledge': false,
      'bankCustody': [{'id': 'b1', 'canReturn': true}],
    });
    expect(summary.canRelease, isFalse);
    expect(summary.canRepledge, isFalse);
    expect(summary.bankCustody.single['canReturn'], isTrue);
    expect(GoldServicingSummary.fromJson({}).canManage, isFalse);
  });
  test('offline collection keeps the original server version and action key', () {
    final row = CollectionRow.fromJson({
      'id': 'inst', 'loan': {'id': 'loan', 'updatedAt': '2026-12-24T12:00:00.000Z'},
    });
    final q = QueuedCollection(idempotencyKey: 'action', instalmentId: row.instalmentId,
      loanId: row.loanId, loanVersion: row.loanVersion, receivedAmount: 250,
      paymentMode: 'cash', collectionDate: DateTime.utc(2026, 12, 24), status: 'pending');
    final restored = QueuedCollection.fromJson(q.toJson());
    expect(restored.loanVersion, '2026-12-24T12:00:00.000Z');
    expect(restored.idempotencyKey, 'action');
  });
  test('full GPS queue pauses before any persisted point is evicted', () {
    expect(gpsQueueFull(999), isFalse);
    expect(gpsQueueFull(1000), isTrue);
    expect(gpsQueueFull(1001), isTrue);
  });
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
