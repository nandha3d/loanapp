import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:zolofund/core/network/dio_client.dart';
import 'package:zolofund/data/local/chit_offline_cache.dart';
import 'package:zolofund/data/models/chit.dart';
import 'package:zolofund/data/models/chit_contribution.dart';
import 'package:zolofund/data/models/chit_live.dart';
import 'package:zolofund/shared/constants/endpoints.dart';

class ChitService {
  ChitService(this._dio);
  final Dio _dio;
  final ChitOfflineCache _cache = ChitOfflineCache();

  Future<List<ChitGroup>> list() async {
    try {
      final res = await _dio.get<Map<String, dynamic>>(Endpoints.chits);
      return unwrapEnvelope<List<ChitGroup>>(res, (dynamic d) {
        final rawList = (d as List<dynamic>)
            .whereType<Map<String, dynamic>>()
            .toList(growable: false);
        _cache.saveGroups(rawList);
        return rawList.map(ChitGroup.fromJson).toList(growable: false);
      });
    } on DioException catch (e) {
      if (e.response == null) {
        final cached = await _cache.loadGroups();
        if (cached.isNotEmpty) {
          return cached.map(ChitGroup.fromJson).toList(growable: false);
        }
      }
      rethrow;
    }
  }

  Future<Map<String, dynamic>> getById(String id) async {
    try {
      final res = await _dio.get<Map<String, dynamic>>(Endpoints.chit(id));
      return unwrapEnvelope<Map<String, dynamic>>(res, (dynamic d) {
        final map = d as Map<String, dynamic>;
        _cache.saveGroupSnapshot(id, detail: map);
        return map;
      });
    } on DioException catch (e) {
      if (e.response == null) {
        final cached = await _cache.loadDetail(id);
        if (cached != null) return cached;
      }
      rethrow;
    }
  }

  Future<List<ChitMember>> members(String id) async {
    try {
      final res = await _dio.get<Map<String, dynamic>>(Endpoints.chitMembers(id));
      return unwrapEnvelope<List<ChitMember>>(res, (dynamic d) {
        final rawList = (d as List<dynamic>)
            .whereType<Map<String, dynamic>>()
            .toList(growable: false);
        _cache.saveGroupSnapshot(id, members: rawList);
        return rawList.map(ChitMember.fromJson).toList(growable: false);
      });
    } on DioException catch (e) {
      if (e.response == null) {
        final cached = await _cache.loadMembers(id);
        if (cached != null) {
          return cached.map(ChitMember.fromJson).toList(growable: false);
        }
      }
      rethrow;
    }
  }

  Future<List<ChitAuction>> auctions(String id) async {
    final res =
        await _dio.get<Map<String, dynamic>>(Endpoints.chitAuctions(id));
    return unwrapEnvelope(res, (dynamic d) {
      return (d as List<dynamic>)
          .map((dynamic e) => ChitAuction.fromJson(e as Map<String, dynamic>))
          .toList(growable: false);
    });
  }

  /// Retired legacy result recording path.
  ///
  /// Mobile winner resolution must submit bids, then call [confirmAuction] or
  /// [drawWinner] so the shared finalization/dividend flow runs.
  Future<void> recordAuction(
    String groupId, {
    required int periodNumber,
    String? winnerMemberId,
    double? prizeAmount,
    double? bidDiscount,
  }) async {
    throw UnsupportedError(
      'Legacy auction result recording is retired. Use bids plus confirm/draw.',
    );
  }

  Future<ChitBid> addBid(
    String groupId,
    String auctionId, {
    required String memberId,
    required double bidAmount,
    double? bidDiscount,
    String? remarks,
    String source = 'tap',
    String? transcript,
    String? idempotencyKey,
  }) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.chitAuctionBids(groupId, auctionId),
      data: {
        'memberId': memberId,
        // The bids route reads `prizeAmount` (the prize the winner accepts) and
        // derives the discount server-side. Sending `bidAmount` alone made every
        // bid 400 with "prizeAmount required".
        'prizeAmount': bidAmount,
        if (bidDiscount != null) 'bidDiscount': bidDiscount,
        if (remarks != null && remarks.trim().isNotEmpty)
          'remarks': remarks.trim(),
        'source': source,
        if (transcript != null && transcript.trim().isNotEmpty)
          'transcript': transcript.trim(),
        if (idempotencyKey != null && idempotencyKey.trim().isNotEmpty)
          'idempotencyKey': idempotencyKey.trim(),
      },
    );
    return unwrapEnvelope(
      res,
      (dynamic d) => ChitBid.fromJson(d as Map<String, dynamic>),
    );
  }

  Future<void> markAttendance(
    String groupId,
    String auctionId, {
    required String memberId,
    String status = 'present',
    String? proxyName,
    String? remarks,
  }) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.chitAuctionAttendance(groupId, auctionId),
      data: {
        'memberId': memberId,
        'status': status,
        if (proxyName != null && proxyName.trim().isNotEmpty)
          'proxyName': proxyName.trim(),
        if (remarks != null && remarks.trim().isNotEmpty)
          'remarks': remarks.trim(),
      },
    );
    unwrapEnvelope(res, (_) => null);
  }

  Future<void> confirmAuction(
    String groupId,
    String auctionId, {
    String? winningBidId,
    String? minutesText,
  }) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.chitAuctionConfirm(groupId, auctionId),
      data: {
        if (winningBidId != null) 'winningBidId': winningBidId,
        if (minutesText != null && minutesText.trim().isNotEmpty)
          'minutesText': minutesText.trim(),
      },
    );
    unwrapEnvelope(res, (_) => null);
  }

  Future<void> submitSecurity(
    String groupId,
    String auctionId, {
    required String securityType,
    double? securityValue,
    String? guarantorName,
    String? guarantorPhone,
    String? details,
  }) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.chitAuctionSecurity(groupId, auctionId),
      data: {
        'action': 'submit',
        'securityType': securityType,
        if (securityValue != null) 'securityValue': securityValue,
        if (guarantorName != null && guarantorName.trim().isNotEmpty)
          'guarantorName': guarantorName.trim(),
        if (guarantorPhone != null && guarantorPhone.trim().isNotEmpty)
          'guarantorPhone': guarantorPhone.trim(),
        if (details != null && details.trim().isNotEmpty)
          'details': details.trim(),
      },
    );
    unwrapEnvelope(res, (_) => null);
  }

  Future<void> reviewSecurity(
    String groupId,
    String auctionId, {
    required String action,
    String? reason,
  }) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.chitAuctionSecurity(groupId, auctionId),
      data: {
        'action': action,
        if (reason != null && reason.trim().isNotEmpty) 'reason': reason.trim(),
      },
    );
    unwrapEnvelope(res, (_) => null);
  }

  /// Live bidding room state — poll every 2-3 seconds while the room is open.
  /// Countdown must use the returned secondsRemaining, never the device clock.
  Future<List<ChitSecurityDocument>> securityDocuments(
      String groupId, String auctionId,) async {
    final res = await _dio.get<Map<String, dynamic>>(
      Endpoints.chitAuctionSecurityDocuments(groupId, auctionId),
    );
    return unwrapEnvelope(res, (dynamic d) {
      return (d as List<dynamic>)
          .map((dynamic e) =>
              ChitSecurityDocument.fromJson(e as Map<String, dynamic>),)
          .toList(growable: false);
    });
  }

  Future<ChitSecurityDocument> uploadSecurityDocument(
    String groupId,
    String auctionId, {
    required String documentType,
    required String fileName,
    required String fileUrl,
    String? mimeType,
    int? sizeBytes,
  }) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.chitAuctionSecurityDocuments(groupId, auctionId),
      data: {
        'documentType': documentType,
        'fileName': fileName,
        'fileUrl': fileUrl,
        if (mimeType != null && mimeType.trim().isNotEmpty)
          'mimeType': mimeType.trim(),
        if (sizeBytes != null) 'sizeBytes': sizeBytes,
      },
    );
    return unwrapEnvelope(
      res,
      (dynamic d) => ChitSecurityDocument.fromJson(d as Map<String, dynamic>),
    );
  }

  Future<ChitSecurityDocument> reviewSecurityDocument(
    String groupId,
    String auctionId, {
    required String documentId,
    required String action,
  }) async {
    final res = await _dio.patch<Map<String, dynamic>>(
      Endpoints.chitAuctionSecurityDocument(groupId, auctionId, documentId),
      data: {'action': action},
    );
    return unwrapEnvelope(
      res,
      (dynamic d) => ChitSecurityDocument.fromJson(d as Map<String, dynamic>),
    );
  }

  Future<Map<String, dynamic>> liveState(
      String groupId, String auctionId,) async {
    final res = await _dio.get<Map<String, dynamic>>(
      Endpoints.chitAuctionLive(groupId, auctionId),
    );
    return unwrapEnvelope(res, (dynamic d) => d as Map<String, dynamic>);
  }

  /// Full chronological auction activity feed (bids, bells, open/extend/
  /// close, passes, winner) — staff audience. Fetched on-demand, not part of
  /// the hot room poll.
  Future<Map<String, dynamic>> timeline(String groupId, String auctionId) async {
    final res = await _dio.get<Map<String, dynamic>>(
      Endpoints.chitAuctionTimeline(groupId, auctionId),
    );
    return unwrapEnvelope(res, (dynamic d) => d as Map<String, dynamic>);
  }

  /// Post-win summary (prize/discount/commission/GST/dividend breakdown +
  /// every member's dividend) — staff audience. 404 (thrown) until the
  /// auction is confirmed.
  Future<Map<String, dynamic>> summary(String groupId, String auctionId) async {
    final res = await _dio.get<Map<String, dynamic>>(
      Endpoints.chitAuctionSummary(groupId, auctionId),
    );
    return unwrapEnvelope(res, (dynamic d) => d as Map<String, dynamic>);
  }

  /// Manage the live bidding room: 'open' | 'close' | 'ring' | 'pause' |
  /// 'resume' | 'bell_interval'.
  Future<Map<String, dynamic>> roomAction(
    String groupId,
    String auctionId, {
    required String action,
    int? durationMinutes,
    int? autoExtendSeconds,
    int? bellIntervalSeconds,
  }) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.chitAuctionRoom(groupId, auctionId),
      data: {
        'action': action,
        if (durationMinutes != null) 'durationMinutes': durationMinutes,
        if (autoExtendSeconds != null) 'autoExtendSeconds': autoExtendSeconds,
        if (bellIntervalSeconds != null)
          'bellIntervalSeconds': bellIntervalSeconds,
      },
    );
    return unwrapEnvelope(res, (dynamic d) => d as Map<String, dynamic>);
  }

  Future<Map<String, dynamic>> pauseRoom(String groupId, String auctionId) =>
      roomAction(groupId, auctionId, action: 'pause');

  Future<Map<String, dynamic>> resumeRoom(String groupId, String auctionId) =>
      roomAction(groupId, auctionId, action: 'resume');

  Future<Map<String, dynamic>> updateBellInterval(
    String groupId,
    String auctionId,
    int seconds,
  ) =>
      roomAction(
        groupId,
        auctionId,
        action: 'bell_interval',
        bellIntervalSeconds: seconds,
      );

  /// Organizer admit/deny for a customer waiting in the room lobby.
  Future<void> decideAdmission(
    String groupId,
    String auctionId, {
    required String memberId,
    required String decision, // 'admit' | 'deny'
  }) async {
    await _dio.post<Map<String, dynamic>>(
      Endpoints.chitAuctionAdmission(groupId, auctionId),
      data: {'memberId': memberId, 'decision': decision},
    );
  }

  /// Resolve a lottery/fixed_rotation period via the audited draw.
  Future<Map<String, dynamic>> drawWinner(
      String groupId, String auctionId,) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.chitAuctionDraw(groupId, auctionId),
    );
    return unwrapEnvelope(res, (dynamic d) => d as Map<String, dynamic>);
  }

  Future<void> releasePayout(
    String groupId,
    String auctionId, {
    String paymentMode = 'cash',
    String? referenceNo,
    String? notes,
    Map<String, int>? cashDenominations,
    Map<String, dynamic>? denominationBreakdown,
    double? disburseNowAmount,
    bool? deductArrears,
    double? customArrearsAmount,
    bool? waivePenalties,
    String? idempotencyKey,
  }) async {
    final cleanDenoms = cashDenominations == null
        ? null
        : Map<String, int>.fromEntries(
            cashDenominations.entries.where((e) => e.value > 0),
          );
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.chitAuctionPayout(groupId, auctionId),
      data: {
        'paymentMode': paymentMode,
        if (referenceNo != null && referenceNo.trim().isNotEmpty)
          'referenceNo': referenceNo.trim(),
        if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
        if (cleanDenoms != null && cleanDenoms.isNotEmpty)
          'cashDenominations': cleanDenoms,
        if (denominationBreakdown != null)
          'denominationBreakdown': denominationBreakdown,
        if (disburseNowAmount != null && disburseNowAmount > 0)
          'disburseNowAmount': disburseNowAmount,
        if (deductArrears != null) 'deductArrears': deductArrears,
        if (customArrearsAmount != null)
          'customArrearsAmount': customArrearsAmount,
        if (waivePenalties != null) 'waivePenalties': waivePenalties,
        if (idempotencyKey != null && idempotencyKey.trim().isNotEmpty)
          'idempotencyKey': idempotencyKey.trim(),
      },
    );
    unwrapEnvelope(res, (_) => null);
  }

  Future<Map<String, dynamic>> payoutSummary(
    String groupId,
    String auctionId, {
    bool deductArrears = true,
    double? customArrearsAmount,
    bool waivePenalties = false,
  }) async {
    final res = await _dio.get<Map<String, dynamic>>(
      Endpoints.chitAuctionPayout(groupId, auctionId),
      queryParameters: {
        'deductArrears': deductArrears.toString(),
        'waivePenalties': waivePenalties.toString(),
        if (customArrearsAmount != null)
          'customArrearsAmount': customArrearsAmount.toString(),
      },
    );
    return unwrapEnvelope(res, (dynamic d) => d as Map<String, dynamic>);
  }

  Future<String> cashDenominationMode() async {
    try {
      final res = await _dio.get<Map<String, dynamic>>(Endpoints.chitsSettings);
      final data = unwrapEnvelope(res, (dynamic d) => d as Map<String, dynamic>);
      final mode = data['cashDenominationMode'] as String?;
      if (mode != null && mode.isNotEmpty) return mode;
    } catch (_) {
      // Fallback to OPTIONAL when setting endpoint is unreachable/offline
    }
    return 'OPTIONAL';
  }

  Future<Map<String, dynamic>> quickAddMembers(
    String groupId,
    List<Map<String, dynamic>> entries, {
    bool expandCapacity = false,
  }) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.chitMembersQuickAdd(groupId),
      data: {
        'members': entries,
        'expandGroupCapacity': expandCapacity,
      },
    );
    return unwrapEnvelope(res, (dynamic d) => d as Map<String, dynamic>);
  }

  Future<Map<String, dynamic>> groupRoomState(
    String groupId, {
    String? sinceMessageId,
  }) async {
    final res = await _dio.get<Map<String, dynamic>>(
      Endpoints.chitGroupRoom(groupId),
      queryParameters: sinceMessageId == null ? null : {'since': sinceMessageId},
    );
    return unwrapEnvelope(res, (dynamic d) => d as Map<String, dynamic>);
  }

  Future<void> sendGroupRoomMessage(
    String groupId, {
    required String body,
    bool toOrganizer = false,
    String? replyToId,
  }) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.chitGroupRoom(groupId),
      data: {
        'action': 'message',
        'body': body,
        'visibility': toOrganizer ? 'organizer' : 'public',
        if (replyToId != null && replyToId.isNotEmpty) 'replyToId': replyToId,
      },
    );
    unwrapEnvelope(res, (_) => null);
  }

  Future<void> sendGroupRoomReminder(String groupId, String body) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.chitGroupRoom(groupId),
      data: {'action': 'reminder', 'body': body},
    );
    unwrapEnvelope(res, (_) => null);
  }

  Future<void> updateGroupRoomSettings(
    String groupId, {
    required String roomChatMode,
    String? pinnedAnnouncement,
    bool? hideOtherMembersInMobile,
  }) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.chitGroupRoom(groupId),
      data: {
        'action': 'settings',
        'roomChatMode': roomChatMode,
        'pinnedAnnouncement': pinnedAnnouncement,
        if (hideOtherMembersInMobile != null)
          'hideOtherMembersInMobile': hideOtherMembersInMobile,
      },
    );
    unwrapEnvelope(res, (_) => null);
  }

  Future<Uint8List> downloadPeriodReportPdf(
    String groupId,
    String auctionId, {
    String lang = 'en',
  }) async {
    final res = await _dio.get<List<int>>(
      Endpoints.chitAuctionReport(groupId, auctionId),
      queryParameters: {'lang': lang},
      options: Options(responseType: ResponseType.bytes),
    );
    return Uint8List.fromList(res.data ?? const <int>[]);
  }

  Future<void> collectContribution(
    String groupId, {
    required String memberId,
    required int periodNumber,
    required double amount,
    required String paymentMode,
    String mode = 'ADD_PAYMENT',
    String? idempotencyKey,
    String? referenceNo,
    String? note,
    Map<String, dynamic>? denominationBreakdown,
  }) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.chitPayments(groupId),
      data: {
        'memberId': memberId,
        'periodNumber': periodNumber,
        'amount': amount,
        'mode': mode,
        'paymentMode': paymentMode,
        if (idempotencyKey != null && idempotencyKey.trim().isNotEmpty)
          'idempotencyKey': idempotencyKey.trim(),
        if (referenceNo != null && referenceNo.trim().isNotEmpty)
          'referenceNo': referenceNo.trim(),
        if (note != null && note.trim().isNotEmpty) 'note': note.trim(),
        if (denominationBreakdown != null)
          'denominationBreakdown': denominationBreakdown,
      },
    );
    unwrapEnvelope(res, (_) => null);
  }

  /// Create a new chit group.
  Future<Map<String, dynamic>> create({
    required String name,
    required double chitValue,
    required double monthlyContrib,
    required int totalMembers,
    required double commissionPct,
    required String startDate,
    required List<String> memberIds,
    String chitType = 'unregistered',
    String auctionType = 'open_manual',
    String auctionFrequency = 'monthly',
    String commissionBasis = 'BID_DISCOUNT',
    String dividendPolicy = 'ALL_MEMBERS',
    String dividendDistribution = 'ADJUST_NEXT_DUE',
    String tieBreakRule = 'EARLIEST_BID',
    double? fixedDiscountPct,
    double? gstPct,
    double? minDiscountPct,
    double? maxDiscountPct,
    double? bidIncrement,
    int? dividendRounding,
    bool? hasForemanTicket,
    Map<String, dynamic>? compliance,
  }) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.chits,
      data: {
        'name': name,
        'chitValue': chitValue,
        'monthlyContrib': monthlyContrib,
        'totalMembers': totalMembers,
        'commissionPct': commissionPct,
        'startDate': startDate,
        'memberIds': memberIds,
        'chitType': chitType,
        'auctionType': auctionType,
        'auctionFrequency': auctionFrequency,
        'commissionBasis': commissionBasis,
        'dividendPolicy': dividendPolicy,
        'dividendDistribution': dividendDistribution,
        'tieBreakRule': tieBreakRule,
        if (fixedDiscountPct != null) 'fixedDiscountPct': fixedDiscountPct,
        if (gstPct != null) 'gstPct': gstPct,
        if (minDiscountPct != null) 'minDiscountPct': minDiscountPct,
        if (maxDiscountPct != null) 'maxDiscountPct': maxDiscountPct,
        if (bidIncrement != null) 'bidIncrement': bidIncrement,
        if (dividendRounding != null) 'dividendRounding': dividendRounding,
        if (hasForemanTicket != null) 'hasForemanTicket': hasForemanTicket,
        if (compliance != null) ...compliance,
      },
    );
    return unwrapEnvelope(res, (dynamic d) => d as Map<String, dynamic>);
  }

  /// Update an existing chit group.
  Future<void> update(
    String id, {
    String? name,
    double? chitValue,
    double? monthlyContrib,
    int? totalMembers,
    double? commissionPct,
    String? startDate,
    String? chitType,
    String? auctionType,
    String? commissionBasis,
    String? dividendPolicy,
    String? dividendDistribution,
    String? tieBreakRule,
    double? fixedDiscountPct,
    double? gstPct,
    double? minDiscountPct,
    double? maxDiscountPct,
    double? bidIncrement,
    int? dividendRounding,
    bool? hasForemanTicket,
    Map<String, dynamic>? compliance,
  }) async {
    final res = await _dio.put<Map<String, dynamic>>(
      Endpoints.chit(id),
      data: {
        if (name != null) 'name': name,
        if (chitValue != null) 'chitValue': chitValue,
        if (monthlyContrib != null) 'monthlyContrib': monthlyContrib,
        if (totalMembers != null) 'totalMembers': totalMembers,
        if (commissionPct != null) 'commissionPct': commissionPct,
        if (startDate != null) 'startDate': startDate,
        if (chitType != null) 'chitType': chitType,
        if (auctionType != null) 'auctionType': auctionType,
        if (commissionBasis != null) 'commissionBasis': commissionBasis,
        if (dividendPolicy != null) 'dividendPolicy': dividendPolicy,
        if (dividendDistribution != null)
          'dividendDistribution': dividendDistribution,
        if (tieBreakRule != null) 'tieBreakRule': tieBreakRule,
        if (fixedDiscountPct != null) 'fixedDiscountPct': fixedDiscountPct,
        if (gstPct != null) 'gstPct': gstPct,
        if (minDiscountPct != null) 'minDiscountPct': minDiscountPct,
        if (maxDiscountPct != null) 'maxDiscountPct': maxDiscountPct,
        if (bidIncrement != null) 'bidIncrement': bidIncrement,
        if (dividendRounding != null) 'dividendRounding': dividendRounding,
        if (hasForemanTicket != null) 'hasForemanTicket': hasForemanTicket,
        if (compliance != null) ...compliance,
      },
    );
    unwrapEnvelope(res, (_) => null);
  }

  Future<void> activate(String id) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.chitActivate(id),
    );
    unwrapEnvelope(res, (_) => null);
  }

  Future<void> updateMember(
    String groupId,
    String memberId, {
    String? ticketNo,
    String? fractionNo,
    double? ticketShare,
    String? subscriberStatus,
    String? nomineeName,
    String? nomineeRelation,
    String? nomineePhone,
    String? introducedBy,
    bool? isForemanTicket,
  }) async {
    final res = await _dio.patch<Map<String, dynamic>>(
      Endpoints.chitMember(groupId, memberId),
      data: {
        if (ticketNo != null) 'ticketNo': ticketNo,
        if (fractionNo != null) 'fractionNo': fractionNo,
        if (ticketShare != null) 'ticketShare': ticketShare,
        if (subscriberStatus != null) 'subscriberStatus': subscriberStatus,
        if (nomineeName != null) 'nomineeName': nomineeName,
        if (nomineeRelation != null) 'nomineeRelation': nomineeRelation,
        if (nomineePhone != null) 'nomineePhone': nomineePhone,
        if (introducedBy != null) 'introducedBy': introducedBy,
        if (isForemanTicket != null) 'isForemanTicket': isForemanTicket,
      },
    );
    unwrapEnvelope(res, (_) => null);
  }

  Future<void> updateAgreement(
    String groupId,
    String memberId, {
    required String status,
    String? reason,
  }) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.chitMemberAgreement(groupId, memberId),
      data: {
        'status': status,
        if (reason != null && reason.trim().isNotEmpty) 'reason': reason.trim(),
      },
    );
    unwrapEnvelope(res, (_) => null);
  }

  /// Cancel a chit group.
  Future<void> cancel(String id) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.chitCancel(id),
    );
    unwrapEnvelope(res, (_) => null);
  }

  /// Fetch subscription payments for a group (falls back to Hive cache offline).
  Future<List<ChitSubscription>> subscriptions(String groupId) async {
    try {
      final res = await _dio.get<Map<String, dynamic>>(
        Endpoints.chitSubscriptions(groupId),
      );
      return unwrapEnvelope<List<ChitSubscription>>(res, (dynamic d) {
        final rawList = (d as List<dynamic>)
            .whereType<Map<String, dynamic>>()
            .toList(growable: false);
        _cache.saveGroupSnapshot(groupId, subscriptions: rawList);
        return rawList.map(ChitSubscription.fromJson).toList(growable: false);
      });
    } on DioException catch (e) {
      if (e.response == null) {
        final cached = await _cache.loadSubscriptions(groupId);
        if (cached != null) {
          return cached.map(ChitSubscription.fromJson).toList(growable: false);
        }
      }
      rethrow;
    }
  }

  /// Mark a subscription period as missed.
  Future<void> markMissed(String subscriptionId) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.chitSubscriptionMiss(subscriptionId),
    );
    unwrapEnvelope(res, (_) => null);
  }

  Future<void> reverseReceipt(
    String receiptId, {
    required String reason,
  }) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.chitReceiptReverse(receiptId),
      data: {'reason': reason},
    );
    unwrapEnvelope(res, (_) => null);
  }

  Future<List<Map<String, dynamic>>> penalties(String groupId) async {
    final res = await _dio.get<Map<String, dynamic>>(
      Endpoints.chitPenalties(groupId),
    );
    return unwrapEnvelope(
      res,
      (dynamic d) => (d as List<dynamic>)
          .map((dynamic e) => e as Map<String, dynamic>)
          .toList(growable: false),
    );
  }

  Future<void> createPenalty(
    String groupId, {
    String? subscriptionId,
    String? memberId,
    required double amount,
    required String reason,
    int? periodNumber,
  }) async {
    assert(
      (subscriptionId != null && subscriptionId.trim().isNotEmpty) ||
          (memberId != null && memberId.trim().isNotEmpty),
      'subscriptionId or memberId is required',
    );
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.chitPenalties(groupId),
      data: {
        if (subscriptionId != null && subscriptionId.trim().isNotEmpty)
          'subscriptionId': subscriptionId.trim(),
        if (memberId != null && memberId.trim().isNotEmpty)
          'memberId': memberId.trim(),
        'amount': amount,
        'reason': reason,
        if (periodNumber != null) 'periodNumber': periodNumber,
      },
    );
    unwrapEnvelope(res, (_) => null);
  }

  Future<void> payPenalty(
    String groupId,
    String penaltyId, {
    required double amountPaid,
    String paymentMode = 'cash',
    String? referenceNo,
    String? remarks,
  }) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.chitPenaltyPay(groupId, penaltyId),
      data: {
        // Server reads `amount` on POST /chits/:id/penalties/:penaltyId/pay.
        'amount': amountPaid,
        'paymentMode': paymentMode,
        if (referenceNo != null) 'referenceNo': referenceNo,
        if (remarks != null) 'remarks': remarks,
      },
    );
    unwrapEnvelope(res, (_) => null);
  }

  Future<void> waivePenalty(
    String groupId,
    String penaltyId, {
    required String reason,
  }) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.chitPenaltyWaive(groupId, penaltyId),
      data: {'reason': reason},
    );
    unwrapEnvelope(res, (_) => null);
  }

  // ── Live auction ─────────────────────────────────────────────────────────
  LiveAuctionState _state(Response<Map<String, dynamic>> res) => unwrapEnvelope(
      res, (dynamic d) => LiveAuctionState.fromJson(d as Map<String, dynamic>),);

  /// Start a live auction for a period. Optionally override the clock/step.
  Future<LiveAuctionState> openAuction(
    String groupId,
    int period, {
    int? countdownSeconds,
    double? minBidDecrement,
  }) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.chitAuctionOpen(groupId, period),
      data: {
        if (countdownSeconds != null) 'countdownSeconds': countdownSeconds,
        if (minBidDecrement != null) 'minBidDecrement': minBidDecrement,
      },
    );
    return _state(res);
  }

  /// Place a bid (reverse auction — prizeAmount lower than the current best).
  /// Voice bids may attach the push-to-talk audio proof: pass the uploaded
  /// file's URL + metadata and the server persists the bid_audio ChitDocument.
  Future<LiveAuctionState> submitBid(
    String groupId,
    int period, {
    required String memberId,
    required double prizeAmount,
    String source = 'tap',
    String? transcript,
    String? audioUrl,
    String? audioFileName,
    String? audioMime,
    int? audioSize,
  }) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.chitAuctionBid(groupId, period),
      data: {
        'memberId': memberId,
        'prizeAmount': prizeAmount,
        'source': source,
        if (transcript != null) 'transcript': transcript,
        if (audioUrl != null) 'audioUrl': audioUrl,
        if (audioFileName != null) 'audioFileName': audioFileName,
        if (audioMime != null) 'audioMime': audioMime,
        if (audioSize != null) 'audioSize': audioSize,
      },
    );
    return _state(res);
  }

  // ── Live-room chat + admission (M2) ─────────────────────────────────────
  Future<List<RoomMessage>> roomMessages(
    String groupId,
    String auctionId, {
    String? sinceMessageId,
  }) async {
    final res = await _dio.get<Map<String, dynamic>>(
      Endpoints.chitAuctionMessages(groupId, auctionId),
      queryParameters: {
        if (sinceMessageId != null) 'since': sinceMessageId,
      },
    );
    return unwrapEnvelope(res, (dynamic d) {
      return (d as List<dynamic>)
          .map((dynamic e) => RoomMessage.fromJson(e as Map<String, dynamic>))
          .toList(growable: false);
    });
  }

  Future<RoomMessage> sendRoomMessage(
    String groupId,
    String auctionId, {
    required String body,
    bool toOrganizer = false,
  }) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.chitAuctionMessages(groupId, auctionId),
      data: {
        'body': body,
        'visibility': toOrganizer ? 'organizer' : 'public',
      },
    );
    return unwrapEnvelope(
        res, (dynamic d) => RoomMessage.fromJson(d as Map<String, dynamic>),);
  }

  /// Enter the live room. Staff may pass [memberId] to seat a subscriber who is
  /// present in the hall; policy 'approval' parks them in the waiting lobby.
  Future<String> joinRoom(String groupId, int period, {String? memberId}) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.chitAuctionJoin(groupId, period),
      data: {if (memberId != null) 'memberId': memberId},
    );
    return unwrapEnvelope(res, (dynamic d) {
      final map = d as Map<String, dynamic>;
      return (map['admissionStatus'] as String?) ?? 'admitted';
    });
  }

  /// Organizer decision on a waiting member: decision 'admit' | 'deny'.
  Future<LiveAuctionState> admitMember(
    String groupId,
    int period, {
    required String memberId,
    required String decision,
  }) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.chitAuctionAdmit(groupId, period),
      data: {'memberId': memberId, 'decision': decision},
    );
    return _state(res);
  }

  /// A member sits out this round.
  Future<LiveAuctionState> passMember(
    String groupId,
    int period, {
    required String memberId,
    String source = 'tap',
  }) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.chitAuctionPass(groupId, period),
      data: {'memberId': memberId, 'source': source},
    );
    return _state(res);
  }

  /// Retract the last bid/pass.
  Future<LiveAuctionState> undoBid(String groupId, int period) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.chitAuctionUndo(groupId, period),
    );
    return _state(res);
  }

  Future<LiveAuctionState> retractMemberBid(
    String groupId,
    int period, {
    required String memberId,
  }) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.chitAuctionRetract(groupId, period),
      data: {'memberId': memberId},
    );
    return _state(res);
  }

  Future<Map<String, dynamic>> rescheduleAuction(
    String groupId,
    String auctionId,
    DateTime scheduledAt,
  ) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.chitAuctionReschedule(groupId, auctionId),
      data: {'scheduledAt': scheduledAt.toUtc().toIso8601String()},
    );
    return unwrapEnvelope(res, (dynamic d) => d as Map<String, dynamic>);
  }

  // ─── Customer payment-proof review queue (audit 03 parity) ────────────

  Future<List<ChitStaffPaymentIntent>> paymentIntents({
    String status = 'pending',
    String? groupId,
  }) async {
    final res = await _dio.get<Map<String, dynamic>>(
      Endpoints.chitPaymentIntents,
      queryParameters: {
        'status': status,
        if (groupId != null) 'groupId': groupId,
      },
    );
    return unwrapEnvelope(res, (dynamic d) {
      final map = d as Map<String, dynamic>;
      return ((map['intents'] as List<dynamic>?) ?? [])
          .map((dynamic e) => ChitStaffPaymentIntent.fromJson(e as Map<String, dynamic>))
          .toList(growable: false);
    });
  }

  /// Approving posts through the same collectChitSubscriptionPayment path as
  /// a manual collection (idempotency key `chit-intent:<id>` server-side).
  Future<String?> approvePaymentIntent(String intentId, double confirmedAmount) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.chitPaymentIntent(intentId),
      data: {'action': 'approve', 'confirmedAmount': confirmedAmount},
    );
    return unwrapEnvelope(
      res,
      (dynamic d) => (d as Map<String, dynamic>)['receiptNo'] as String?,
    );
  }

  Future<void> rejectPaymentIntent(String intentId, String reason) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.chitPaymentIntent(intentId),
      data: {'action': 'reject', 'rejectionReason': reason},
    );
    unwrapEnvelope(res, (_) => null);
  }

  /// Poll the live state (hot path). Named liveAuctionState to avoid clashing
  /// with the Map-based liveState used by the room-style screen.
  Future<LiveAuctionState> liveAuctionState(String groupId, int period) async {
    final res = await _dio.get<Map<String, dynamic>>(
      Endpoints.chitAuctionState(groupId, period),
    );
    return _state(res);
  }

  /// Retired legacy close-and-settle path.
  ///
  /// Mobile auction completion must use [confirmAuction] or [drawWinner],
  /// followed by security approval and payout release.
  Future<LiveAuctionState> closeAuction(
    String groupId,
    int period, {
    String? winnerMemberId,
    double? prizeAmount,
  }) async {
    throw UnsupportedError(
      'Legacy auction close is retired. Use confirm/draw plus security approval and payout release.',
    );
  }
}

final chitServiceProvider = Provider<ChitService>(
  (ref) => ChitService(ref.watch(dioProvider)),
);

/// Live-auction state, polled by the screen via `ref.invalidate` on a timer.
/// Keyed by (groupId, period). autoDispose so polling stops when the screen goes.
final liveAuctionStateProvider = FutureProvider.autoDispose
    .family<LiveAuctionState, ({String groupId, int period})>((ref, key) {
  return ref
      .watch(chitServiceProvider)
      .liveAuctionState(key.groupId, key.period);
});
