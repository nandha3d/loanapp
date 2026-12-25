import 'package:flutter_test/flutter_test.dart';
import 'package:zolofund/features/admin/tracking/route_map_provider.dart';

void main() {
  group('RouteMapFilter', () {
    test('includes frequency and paymentStatus in query params and equality', () {
      const base = RouteMapFilter();
      expect(base.frequency, 'all');
      expect(base.paymentStatus, 'all');

      final filtered = base.copyWith(
        frequency: 'daily',
        paymentStatus: 'overdue',
        routeId: 'route-1',
      );
      expect(filtered, isNot(equals(base)));
      final params = filtered.toQueryParams();
      expect(params['frequency'], 'daily');
      expect(params['paymentStatus'], 'overdue');
      expect(params['routeId'], 'route-1');

      final resetRoute = filtered.copyWith(clearRoute: true);
      expect(resetRoute.routeId, isNull);
      expect(resetRoute.toQueryParams().containsKey('routeId'), isFalse);
    });
  });

  group('RouteMapData.fromJson', () {
    test('parses server-computed customer totals, frequencyCounts, and customers list', () {
      final data = RouteMapData.fromJson({
        'geofenceRadiusM': 250,
        'summary': {
          'totalAgents': 3,
          'onlineAgents': 2,
          'totalCollected': 12500.5,
          'totalCustomersCount': 20,
          'totalCustomersCollected': 8,
          'totalCustomersPending': 12,
          'totalCustomersOverdue': 5,
          'collectionProgressPct': 40,
          'totalPendingAmount': 34000,
          'totalOverdueAmount': 18000,
          'frequencyCounts': {
            'all': 20,
            'overdue': 5,
            'daily': 10,
            'weekly': 6,
            'biweekly': 1,
            'monthly': 3,
          },
        },
        'customers': [
          {
            'id': 'c1',
            'name': 'Kumar',
            'isPaid': false,
            'hasOverdue': true,
            'pendingAmount': 27000,
            'overdueAmount': 26700,
            'frequencies': ['daily'],
          },
        ],
      });

      expect(data.geofenceRadiusM, 250);
      expect(data.summary.totalCustomersCount, 20);
      expect(data.summary.totalCustomersCollected, 8);
      expect(data.summary.totalCustomersPending, 12);
      expect(data.summary.totalCustomersOverdue, 5);
      expect(data.summary.collectionProgressPct, 40);
      expect(data.summary.totalPendingAmount, 34000);
      expect(data.summary.totalOverdueAmount, 18000);
      expect(data.summary.frequencyCounts['daily'], 10);
      expect(data.summary.frequencyCounts['overdue'], 5);
      expect(data.customers.length, 1);
      expect(data.customers.first['name'], 'Kumar');
      expect(data.customers.first['hasOverdue'], isTrue);
    });
  });
}
