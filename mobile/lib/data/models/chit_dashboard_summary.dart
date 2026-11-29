double _toNum(dynamic v) => v == null
    ? 0
    : (v is num ? v.toDouble() : double.tryParse(v.toString()) ?? 0);

/// Payload of GET /api/v1/dashboard/chits — the chit-funds home dashboard.
/// Chit tenants land here instead of the lending DashboardSummary.
class ChitDashboardSummary {
  const ChitDashboardSummary({
    required this.activeGroups,
    required this.totalMembers,
    required this.auctionsThisMonth,
    required this.pendingApprovals,
    required this.todayExpected,
    required this.todayCollected,
    required this.todayGap,
    required this.hitRate,
    required this.totalOverdueAmount,
    required this.overdueMembersCount,
    this.overdueSubscriptions = const [],
    this.liveAuctions = const [],
    this.upcomingAuctions = const [],
    this.groups = const [],
    this.executive,
  });

  final int activeGroups;
  final int totalMembers;
  final int auctionsThisMonth;
  final int pendingApprovals;
  final double todayExpected;
  final double todayCollected;
  final double todayGap;
  final double hitRate;
  final double totalOverdueAmount;
  final int overdueMembersCount;
  final List<ChitOverdueSubscription> overdueSubscriptions;
  final List<ChitAuctionBrief> liveAuctions;
  final List<ChitAuctionBrief> upcomingAuctions;
  final List<ChitGroupBrief> groups;
  final ChitExecutiveDashboard? executive;

  factory ChitDashboardSummary.fromJson(Map<String, dynamic> json) {
    final execRaw = json['executive'];
    return ChitDashboardSummary(
      activeGroups: (json['activeGroups'] as num?)?.toInt() ?? 0,
      totalMembers: (json['totalMembers'] as num?)?.toInt() ?? 0,
      auctionsThisMonth: (json['auctionsThisMonth'] as num?)?.toInt() ?? 0,
      pendingApprovals: (json['pendingApprovals'] as num?)?.toInt() ?? 0,
      todayExpected: _toNum(json['todayExpected']),
      todayCollected: _toNum(json['todayCollected']),
      todayGap: _toNum(json['todayGap']),
      hitRate: _toNum(json['hitRate']),
      totalOverdueAmount: _toNum(json['totalOverdueAmount']),
      overdueMembersCount: (json['overdueMembersCount'] as num?)?.toInt() ?? 0,
      overdueSubscriptions:
          (json['overdueSubscriptions'] as List<dynamic>? ?? const [])
              .map((dynamic e) =>
                  ChitOverdueSubscription.fromJson(e as Map<String, dynamic>),)
              .toList(growable: false),
      liveAuctions: (json['liveAuctions'] as List<dynamic>? ?? const [])
          .map((dynamic e) =>
              ChitAuctionBrief.fromJson(e as Map<String, dynamic>),)
          .toList(growable: false),
      upcomingAuctions: (json['upcomingAuctions'] as List<dynamic>? ?? const [])
          .map((dynamic e) =>
              ChitAuctionBrief.fromJson(e as Map<String, dynamic>),)
          .toList(growable: false),
      groups: (json['groups'] as List<dynamic>? ?? const [])
          .map(
              (dynamic e) => ChitGroupBrief.fromJson(e as Map<String, dynamic>),)
          .toList(growable: false),
      executive: execRaw is Map<String, dynamic>
          ? ChitExecutiveDashboard.fromJson(execRaw)
          : null,
    );
  }
}

class ChitOverdueSubscription {
  const ChitOverdueSubscription({
    required this.id,
    required this.customerId,
    required this.customerName,
    required this.customerCode,
    required this.chitGroupId,
    required this.chitGroupName,
    required this.periodNumber,
    required this.overdueAmount,
    required this.daysOverdue,
    this.customerPhoto,
    this.dueDate,
  });

  final String id;
  final String customerId;
  final String customerName;
  final String customerCode;
  final String? customerPhoto;
  final String chitGroupId;
  final String chitGroupName;
  final int periodNumber;
  final double overdueAmount;
  final int daysOverdue;
  final DateTime? dueDate;

  factory ChitOverdueSubscription.fromJson(Map<String, dynamic> json) {
    return ChitOverdueSubscription(
      id: json['id'] as String? ?? '',
      customerId: json['customerId'] as String? ?? '',
      customerName: json['customerName'] as String? ?? '—',
      customerCode: json['customerCode'] as String? ?? '',
      customerPhoto: json['customerPhoto'] as String?,
      chitGroupId: json['chitGroupId'] as String? ?? '',
      chitGroupName: json['chitGroupName'] as String? ?? '',
      periodNumber: (json['periodNumber'] as num?)?.toInt() ?? 0,
      overdueAmount: _toNum(json['overdueAmount']),
      daysOverdue: (json['daysOverdue'] as num?)?.toInt() ?? 0,
      dueDate: json['dueDate'] == null
          ? null
          : DateTime.tryParse(json['dueDate'] as String),
    );
  }
}

class ChitAuctionBrief {
  const ChitAuctionBrief({
    required this.id,
    required this.chitGroupId,
    required this.chitGroupName,
    required this.chitValue,
    required this.periodNumber,
    required this.roomStatus,
    this.auctionDate,
    this.scheduledAt,
  });

  final String id;
  final String chitGroupId;
  final String chitGroupName;
  final double chitValue;
  final int periodNumber;
  final String roomStatus;
  final DateTime? auctionDate;
  final DateTime? scheduledAt;

  bool get isLive =>
      roomStatus == 'live' ||
      roomStatus == 'open' ||
      roomStatus == 'extended' ||
      roomStatus == 'paused';
  bool get isPaused => roomStatus == 'paused';

  factory ChitAuctionBrief.fromJson(Map<String, dynamic> json) {
    return ChitAuctionBrief(
      id: json['id'] as String? ?? '',
      chitGroupId: json['chitGroupId'] as String? ?? '',
      chitGroupName: json['chitGroupName'] as String? ?? '',
      chitValue: _toNum(json['chitValue']),
      periodNumber: (json['periodNumber'] as num?)?.toInt() ?? 0,
      roomStatus: json['roomStatus'] as String? ?? 'scheduled',
      auctionDate: json['auctionDate'] == null
          ? null
          : DateTime.tryParse(json['auctionDate'] as String),
      scheduledAt: json['scheduledAt'] == null
          ? null
          : DateTime.tryParse(json['scheduledAt'] as String),
    );
  }
}

class ChitGroupBrief {
  const ChitGroupBrief({
    required this.id,
    required this.name,
    required this.chitValue,
    required this.monthlyContrib,
    required this.totalMembers,
    required this.membersCount,
    required this.durationMonths,
    required this.currentPeriod,
    this.groupCode,
    this.startDate,
  });

  final String id;
  final String name;
  final String? groupCode;
  final double chitValue;
  final double monthlyContrib;
  final int totalMembers;
  final int membersCount;
  final int durationMonths;

  /// Highest completed auction period — 0 when no auction has run yet.
  final int currentPeriod;
  final DateTime? startDate;

  double get progress =>
      durationMonths > 0 ? (currentPeriod / durationMonths).clamp(0, 1).toDouble() : 0;

  factory ChitGroupBrief.fromJson(Map<String, dynamic> json) {
    return ChitGroupBrief(
      id: json['id'] as String? ?? '',
      name: json['name'] as String? ?? '',
      groupCode: json['groupCode'] as String?,
      chitValue: _toNum(json['chitValue']),
      monthlyContrib: _toNum(json['monthlyContrib']),
      totalMembers: (json['totalMembers'] as num?)?.toInt() ?? 0,
      membersCount: (json['membersCount'] as num?)?.toInt() ?? 0,
      durationMonths: (json['durationMonths'] as num?)?.toInt() ?? 0,
      currentPeriod: (json['currentPeriod'] as num?)?.toInt() ?? 0,
      startDate: json['startDate'] == null
          ? null
          : DateTime.tryParse(json['startDate'] as String),
    );
  }
}

class ChitExecutiveDashboard {
  const ChitExecutiveDashboard({
    required this.liveAuctionsCount,
    required this.upcomingAuctionsCount,
    this.heroAuction,
    this.groupOverview = const [],
    this.settlementSummary,
    this.collectionPerformance,
    this.payoutSummary,
    this.recentActivity = const [],
  });

  final int liveAuctionsCount;
  final int upcomingAuctionsCount;
  final ChitFeaturedAuction? heroAuction;
  final List<ChitGroupOverviewRow> groupOverview;
  final ChitSettlementSummary? settlementSummary;
  final ChitCollectionPerformance? collectionPerformance;
  final ChitPayoutSummary? payoutSummary;
  final List<ChitRecentActivityItem> recentActivity;

  factory ChitExecutiveDashboard.fromJson(Map<String, dynamic> json) {
    final kpis = json['kpis'] as Map<String, dynamic>? ?? const {};
    return ChitExecutiveDashboard(
      liveAuctionsCount: (kpis['liveAuctionsCount'] as num?)?.toInt() ?? 0,
      upcomingAuctionsCount:
          (kpis['upcomingAuctionsCount'] as num?)?.toInt() ?? 0,
      heroAuction: json['heroAuction'] is Map<String, dynamic>
          ? ChitFeaturedAuction.fromJson(
              json['heroAuction'] as Map<String, dynamic>,
            )
          : null,
      groupOverview: (json['groupOverview'] as List<dynamic>? ?? const [])
          .whereType<Map<String, dynamic>>()
          .map(ChitGroupOverviewRow.fromJson)
          .toList(growable: false),
      settlementSummary: json['settlementSummary'] is Map<String, dynamic>
          ? ChitSettlementSummary.fromJson(
              json['settlementSummary'] as Map<String, dynamic>,
            )
          : null,
      collectionPerformance:
          json['collectionPerformance'] is Map<String, dynamic>
              ? ChitCollectionPerformance.fromJson(
                  json['collectionPerformance'] as Map<String, dynamic>,
                )
              : null,
      payoutSummary: json['payoutSummary'] is Map<String, dynamic>
          ? ChitPayoutSummary.fromJson(
              json['payoutSummary'] as Map<String, dynamic>,
            )
          : null,
      recentActivity: (json['recentActivity'] as List<dynamic>? ?? const [])
          .whereType<Map<String, dynamic>>()
          .map(ChitRecentActivityItem.fromJson)
          .toList(growable: false),
    );
  }
}

class ChitFeaturedAuction {
  const ChitFeaturedAuction({
    required this.auctionId,
    required this.chitGroupId,
    required this.groupName,
    required this.chitValue,
    required this.periodNumber,
    required this.totalMembers,
    required this.enrolledMembers,
    required this.roomStatus,
    required this.status,
    required this.isLive,
    required this.isPaused,
    required this.currentHighestPrize,
    required this.bidDiscount,
    required this.discountPct,
    this.groupCode,
    this.leadingMemberName,
    this.leadingTicketNo,
  });

  final String auctionId;
  final String chitGroupId;
  final String? groupCode;
  final String groupName;
  final double chitValue;
  final int periodNumber;
  final int totalMembers;
  final int enrolledMembers;
  final String roomStatus;
  final String status;
  final bool isLive;
  final bool isPaused;
  final double currentHighestPrize;
  final double bidDiscount;
  final double discountPct;
  final String? leadingMemberName;
  final String? leadingTicketNo;

  factory ChitFeaturedAuction.fromJson(Map<String, dynamic> json) =>
      ChitFeaturedAuction(
        auctionId: json['auctionId'] as String? ?? '',
        chitGroupId: json['chitGroupId'] as String? ?? '',
        groupCode: json['groupCode'] as String?,
        groupName: json['groupName'] as String? ?? '',
        chitValue: _toNum(json['chitValue']),
        periodNumber: (json['periodNumber'] as num?)?.toInt() ?? 1,
        totalMembers: (json['totalMembers'] as num?)?.toInt() ?? 0,
        enrolledMembers: (json['enrolledMembers'] as num?)?.toInt() ?? 0,
        roomStatus: json['roomStatus'] as String? ?? 'scheduled',
        status: json['status'] as String? ?? 'pending',
        isLive: json['isLive'] == true,
        isPaused: json['isPaused'] == true,
        currentHighestPrize: _toNum(json['currentHighestPrize']),
        bidDiscount: _toNum(json['bidDiscount']),
        discountPct: _toNum(json['discountPct']),
        leadingMemberName: json['leadingMemberName'] as String?,
        leadingTicketNo: json['leadingTicketNo'] as String?,
      );
}

class ChitGroupOverviewRow {
  const ChitGroupOverviewRow({
    required this.id,
    required this.name,
    required this.enrolledMembers,
    required this.totalMembers,
    required this.chitValue,
    required this.currentPeriod,
    required this.status,
    this.groupCode,
  });

  final String id;
  final String? groupCode;
  final String name;
  final int enrolledMembers;
  final int totalMembers;
  final double chitValue;
  final int currentPeriod;
  final String status;

  factory ChitGroupOverviewRow.fromJson(Map<String, dynamic> json) =>
      ChitGroupOverviewRow(
        id: json['id'] as String? ?? '',
        groupCode: json['groupCode'] as String?,
        name: json['name'] as String? ?? '',
        enrolledMembers: (json['enrolledMembers'] as num?)?.toInt() ?? 0,
        totalMembers: (json['totalMembers'] as num?)?.toInt() ?? 0,
        chitValue: _toNum(json['chitValue']),
        currentPeriod: (json['currentPeriod'] as num?)?.toInt() ?? 1,
        status: json['status'] as String? ?? 'active',
      );
}

class ChitSettlementSummary {
  const ChitSettlementSummary({
    required this.auctionId,
    required this.periodNumber,
    required this.groupName,
    required this.chitValue,
    required this.bidDiscount,
    required this.discountPct,
    required this.commission,
    required this.commissionPct,
    required this.dividendPerTicket,
    required this.eligibleTickets,
    required this.netInstallmentPerMember,
    required this.netPayableToWinner,
    this.winnerName,
    this.winnerTicketNo,
  });

  final String auctionId;
  final int periodNumber;
  final String groupName;
  final double chitValue;
  final double bidDiscount;
  final double discountPct;
  final double commission;
  final double commissionPct;
  final double dividendPerTicket;
  final int eligibleTickets;
  final double netInstallmentPerMember;
  final double netPayableToWinner;
  final String? winnerName;
  final String? winnerTicketNo;

  factory ChitSettlementSummary.fromJson(Map<String, dynamic> json) =>
      ChitSettlementSummary(
        auctionId: json['auctionId'] as String? ?? '',
        periodNumber: (json['periodNumber'] as num?)?.toInt() ?? 1,
        groupName: json['groupName'] as String? ?? '',
        chitValue: _toNum(json['chitValue']),
        bidDiscount: _toNum(json['bidDiscount']),
        discountPct: _toNum(json['discountPct']),
        commission: _toNum(json['commission']),
        commissionPct: _toNum(json['commissionPct']),
        dividendPerTicket: _toNum(json['dividendPerTicket']),
        eligibleTickets: (json['eligibleTickets'] as num?)?.toInt() ?? 1,
        netInstallmentPerMember: _toNum(json['netInstallmentPerMember']),
        netPayableToWinner: _toNum(json['netPayableToWinner']),
        winnerName: json['winnerName'] as String?,
        winnerTicketNo: json['winnerTicketNo'] as String?,
      );
}

class ChitCollectionPoint {
  const ChitCollectionPoint({
    required this.periodNumber,
    required this.label,
    required this.expected,
    required this.collected,
  });

  final int periodNumber;
  final String label;
  final double expected;
  final double collected;

  factory ChitCollectionPoint.fromJson(Map<String, dynamic> json) =>
      ChitCollectionPoint(
        periodNumber: (json['periodNumber'] as num?)?.toInt() ?? 1,
        label: json['label'] as String? ?? 'P1',
        expected: _toNum(json['expected']),
        collected: _toNum(json['collected']),
      );
}

class ChitCollectionPerformance {
  const ChitCollectionPerformance({
    required this.collectedTotal,
    required this.expectedTotal,
    required this.collectionPct,
    required this.peakCollected,
    this.groupName,
    this.peakPeriodLabel,
    this.points = const [],
  });

  final String? groupName;
  final double collectedTotal;
  final double expectedTotal;
  final double collectionPct;
  final String? peakPeriodLabel;
  final double peakCollected;
  final List<ChitCollectionPoint> points;

  factory ChitCollectionPerformance.fromJson(Map<String, dynamic> json) =>
      ChitCollectionPerformance(
        groupName: json['groupName'] as String?,
        collectedTotal: _toNum(json['collectedTotal']),
        expectedTotal: _toNum(json['expectedTotal']),
        collectionPct: _toNum(json['collectionPct']),
        peakPeriodLabel: json['peakPeriodLabel'] as String?,
        peakCollected: _toNum(json['peakCollected']),
        points: (json['points'] as List<dynamic>? ?? const [])
            .whereType<Map<String, dynamic>>()
            .map(ChitCollectionPoint.fromJson)
            .toList(growable: false),
      );
}

class ChitCashDenomLine {
  const ChitCashDenomLine({
    required this.denomination,
    required this.count,
    required this.amount,
  });

  final int denomination;
  final int count;
  final double amount;

  factory ChitCashDenomLine.fromJson(Map<String, dynamic> json) =>
      ChitCashDenomLine(
        denomination: (json['denomination'] as num?)?.toInt() ?? 0,
        count: (json['count'] as num?)?.toInt() ?? 0,
        amount: _toNum(json['amount']),
      );
}

class ChitPayoutSummary {
  const ChitPayoutSummary({
    required this.payoutStatus,
    required this.grossPrize,
    required this.disbursedAmount,
    required this.arrearsAndPenaltyOffset,
    required this.netTargetAfterArrears,
    required this.balancePending,
    required this.payoutProgressPct,
    required this.totalCashPayout,
    this.auctionId,
    this.periodNumber,
    this.groupName,
    this.denominations = const [],
  });

  final String? auctionId;
  final int? periodNumber;
  final String? groupName;
  final String payoutStatus;
  final double grossPrize;
  final double disbursedAmount;
  final double arrearsAndPenaltyOffset;
  final double netTargetAfterArrears;
  final double balancePending;
  final int payoutProgressPct;
  final List<ChitCashDenomLine> denominations;
  final double totalCashPayout;

  factory ChitPayoutSummary.fromJson(Map<String, dynamic> json) =>
      ChitPayoutSummary(
        auctionId: json['auctionId'] as String?,
        periodNumber: (json['periodNumber'] as num?)?.toInt(),
        groupName: json['groupName'] as String?,
        payoutStatus: json['payoutStatus'] as String? ?? 'not_ready',
        grossPrize: _toNum(json['grossPrize']),
        disbursedAmount: _toNum(json['disbursedAmount']),
        arrearsAndPenaltyOffset: _toNum(json['arrearsAndPenaltyOffset']),
        netTargetAfterArrears: _toNum(json['netTargetAfterArrears']),
        balancePending: _toNum(json['balancePending']),
        payoutProgressPct:
            (json['payoutProgressPct'] as num?)?.toInt() ?? 0,
        denominations: (json['denominations'] as List<dynamic>? ?? const [])
            .whereType<Map<String, dynamic>>()
            .map(ChitCashDenomLine.fromJson)
            .toList(growable: false),
        totalCashPayout: _toNum(json['totalCashPayout']),
      );
}

class ChitRecentActivityItem {
  const ChitRecentActivityItem({
    required this.id,
    required this.actorName,
    required this.action,
    required this.entityType,
    required this.minutesAgo,
  });

  final String id;
  final String actorName;
  final String action;
  final String entityType;
  final int minutesAgo;

  factory ChitRecentActivityItem.fromJson(Map<String, dynamic> json) =>
      ChitRecentActivityItem(
        id: json['id'] as String? ?? '',
        actorName: json['actorName'] as String? ?? 'System',
        action: json['action'] as String? ?? '',
        entityType: json['entityType'] as String? ?? '',
        minutesAgo: (json['minutesAgo'] as num?)?.toInt() ?? 0,
      );
}
