import 'package:flutter_test/flutter_test.dart';
import 'package:zolofund/data/models/chit_dashboard_summary.dart';
import 'package:zolofund/data/models/chit_live.dart';

void main() {
  group('Chit Executive Dashboard & Paused Bell models', () {
    test('ChitDashboardSummary keeps backwards compatibility when executive is absent', () {
      final summary = ChitDashboardSummary.fromJson(<String, dynamic>{
        'activeGroups': 2,
        'totalMembers': 30,
        'auctionsThisMonth': 1,
        'pendingApprovals': 0,
        'todayExpected': 10000,
        'todayCollected': 8500,
        'todayGap': 1500,
        'hitRate': 85,
        'totalOverdueAmount': 0,
        'overdueMembersCount': 0,
      });

      expect(summary.activeGroups, 2);
      expect(summary.executive, isNull);
    });

    test('ChitDashboardSummary parses full executive payload safely', () {
      final summary = ChitDashboardSummary.fromJson(<String, dynamic>{
        'activeGroups': 2,
        'totalMembers': 40,
        'auctionsThisMonth': 1,
        'pendingApprovals': 0,
        'todayExpected': 10000,
        'todayCollected': 9525,
        'todayGap': 475,
        'hitRate': 95,
        'totalOverdueAmount': 0,
        'overdueMembersCount': 0,
        'executive': {
          'kpis': {
            'liveAuctionsCount': 1,
            'upcomingAuctionsCount': 7,
          },
          'heroAuction': {
            'auctionId': 'a1',
            'chitGroupId': 'g1',
            'groupName': '50L Chit',
            'chitValue': 5000000,
            'periodNumber': 6,
            'totalMembers': 20,
            'enrolledMembers': 20,
            'roomStatus': 'paused',
            'status': 'in_progress',
            'isLive': false,
            'isPaused': true,
            'currentHighestPrize': 4750000,
            'bidDiscount': 250000,
            'discountPct': 5,
            'leadingMemberName': 'Ilango Perumal',
            'leadingTicketNo': '6',
          },
          'settlementSummary': {
            'auctionId': 'a1',
            'periodNumber': 6,
            'groupName': '50L Chit',
            'chitValue': 5000000,
            'bidDiscount': 250000,
            'discountPct': 5,
            'commission': 250000,
            'commissionPct': 5,
            'dividendPerTicket': 0,
            'eligibleTickets': 20,
            'netInstallmentPerMember': 250000,
            'netPayableToWinner': 4500250,
          },
          'collectionPerformance': {
            'collectedTotal': 85725,
            'expectedTotal': 85975,
            'collectionPct': 99.71,
            'peakCollected': 85725,
            'points': [
              {'periodNumber': 1, 'label': 'P1', 'expected': 85000, 'collected': 40000},
              {'periodNumber': 2, 'label': 'P2', 'expected': 85000, 'collected': 85725},
            ],
          },
          'payoutSummary': {
            'payoutStatus': 'partial',
            'grossPrize': 95000,
            'disbursedAmount': 65950,
            'arrearsAndPenaltyOffset': 29050,
            'netTargetAfterArrears': 65950,
            'balancePending': 0,
            'payoutProgressPct': 100,
            'totalCashPayout': 65950,
            'denominations': [
              {'denomination': 500, 'count': 50, 'amount': 25000},
              {'denomination': 200, 'count': 200, 'amount': 40000},
            ],
          },
          'recentActivity': [
            {
              'id': 'log1',
              'actorName': 'Admin',
              'action': 'pause_live_room',
              'entityType': 'chit_auction',
              'minutesAgo': 2,
            },
          ],
        },
      });

      expect(summary.executive, isNotNull);
      expect(summary.executive!.heroAuction!.isPaused, isTrue);
      expect(summary.executive!.settlementSummary!.netPayableToWinner, 4500250);
      expect(summary.executive!.collectionPerformance!.points.length, 2);
      expect(summary.executive!.payoutSummary!.denominations.first.denomination, 500);
      expect(summary.executive!.recentActivity.first.action, 'pause_live_room');
    });

    test('ChitBellState parses paused and nextBellAt cleanly', () {
      final bell = ChitBellState.fromJson(<String, dynamic>{
        'enabled': true,
        'bellsRung': 1,
        'bellCount': 3,
        'intervalSeconds': 45,
        'autoClose': true,
        'paused': true,
        'nextBellAt': '2026-11-29T09:00:00.000Z',
      });
      expect(bell.paused, isTrue);
      expect(bell.intervalSeconds, 45);
      expect(bell.nextBellAt, isNotNull);
    });
  });
}
