import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:zolofund/core/network/dio_client.dart';
import 'package:zolofund/data/models/collection_entry.dart';
import 'package:zolofund/shared/constants/endpoints.dart';

class CollectionService {
  CollectionService(this._dio);
  final Dio _dio;

  /// Today's + overdue worklist with server totals — same endpoint as web
  /// Collection Entry (COL-01).
  Future<CollectionDashboard> dashboard({void Function(Map<String, dynamic> raw)? onRawData}) async {
    final res =
        await _dio.get<Map<String, dynamic>>(Endpoints.collectionDashboard);
    return unwrapEnvelope(
      res,
      (dynamic d) {
        final map = d as Map<String, dynamic>;
        onRawData?.call(map);
        return CollectionDashboard.fromJson(map);
      },
    );
  }

  Future<List<CollectionRow>> today() async => (await dashboard()).rows;

  /// Admin direct payment correction — PATCH /collection/entry, the same
  /// correctInstalmentPayment() web admins use (LD-04, ROLE-7).
  Future<void> correctPayment({
    required String instalmentId,
    required double correctedAmount,
    String? paymentMode,
    String? remarks,
  }) async {
    final res = await _dio.patch<Map<String, dynamic>>(
      Endpoints.collectionEntry,
      data: {
        'instalmentId': instalmentId,
        'correctedAmount': correctedAmount,
        if (paymentMode != null) 'paymentMode': paymentMode,
        if (remarks != null) 'remarks': remarks,
      },
    );
    unwrapEnvelope(res, (_) => null);
  }

  /// End-of-day cash handover — same POST /collection/handover as web (COL-03).
  Future<void> requestDailyHandover() async {
    final res =
        await _dio.post<Map<String, dynamic>>(Endpoints.collectionHandover);
    unwrapEnvelope(res, (_) => null);
  }

  Future<List<SelfPayQueueItem>> selfPayQueue() async {
    final res = await _dio.get<Map<String, dynamic>>(Endpoints.selfPayQueue);
    return unwrapEnvelope(res, (dynamic d) {
      final map = d as Map<String, dynamic>;
      final rows = map['data'] as List<dynamic>? ?? const <dynamic>[];
      return rows
          .map(
            (dynamic e) => SelfPayQueueItem.fromJson(e as Map<String, dynamic>),
          )
          .toList(growable: false);
    });
  }

  Future<void> reviewSelfPay({
    required String token,
    required String action,
  }) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.selfPayQueue,
      data: {'token': token, 'action': action},
    );
    unwrapEnvelope(res, (_) => null);
  }

  /// Submits a collection. Idempotent via `idempotencyKey`.
  Future<CollectionEntry> submit({
    required String instalmentId,
    required double receivedAmount,
    required String paymentMode,
    required String idempotencyKey,
    String? remarks,
    DateTime? collectionDate,
    // Device location captured at collection time. The server reads body.gps
    // (lat/lng/accuracy/altitude/timestamp/status) to geo-stamp + verify the
    // entry — identical handling to the web's GPS capture.
    Map<String, dynamic>? gps,
  }) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.collectionEntry,
      data: {
        'instalmentId': instalmentId,
        'receivedAmount': receivedAmount,
        'paymentMode': paymentMode,
        'idempotencyKey': idempotencyKey,
        if (remarks != null) 'remarks': remarks,
        if (collectionDate != null)
          'collectionDate': collectionDate.toUtc().toIso8601String(),
        if (gps != null) 'gps': gps,
      },
    );
    return unwrapEnvelope(
      res,
      (dynamic d) => CollectionEntry.fromJson(d as Map<String, dynamic>),
    );
  }

  /// Loan-level collection: the server records the amount on the date row for
  /// Actual. Distributed remains a display-only projection.
  /// When `idempotencyKey` is omitted the server derives a stable key from the
  /// date-row instalment. Returns the applied amount.
  Future<double> collectLoan({
    String? expectedLoanVersion,
    String? expectedCollectorId,
    required String loanId,
    required double amount,
    required String paymentMode,
    String? idempotencyKey,
    String? remarks,
    DateTime? collectionDate,
    Map<String, dynamic>? gps,
  }) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.collectionCollect,
      data: {
        if (expectedLoanVersion != null) 'expectedLoanVersion': expectedLoanVersion,
        if (expectedCollectorId != null) 'expectedCollectorId': expectedCollectorId,
        'loanId': loanId,
        'amount': amount,
        'paymentMode': paymentMode,
        if (idempotencyKey != null) 'idempotencyKey': idempotencyKey,
        if (remarks != null) 'remarks': remarks,
        if (collectionDate != null)
          'collectionDate': collectionDate.toUtc().toIso8601String(),
        if (gps != null) 'gps': gps,
      },
    );
    return unwrapEnvelope(res, (dynamic d) {
      final m = d as Map<String, dynamic>;
      final v = m['applied'];
      return v is num ? v.toDouble() : double.tryParse('${v ?? 0}') ?? 0;
    });
  }

  /// Photo proof: files a pending request that the client must approve.
  /// Returns the approval id.
  Future<String> submitPhotoProof({
    required String instalmentId,
    required double amount,
    required String paymentMode,
    String? photoUrl,
  }) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.collectionProofPhoto,
      data: {
        'instalmentId': instalmentId,
        'amount': amount,
        'paymentMode': paymentMode,
        if (photoUrl != null) 'photoUrl': photoUrl,
      },
    );
    return unwrapEnvelope(
      res,
      (dynamic d) => (d as Map<String, dynamic>)['id'] as String,
    );
  }

  /// Receipt PDF: returns raw PDF bytes for a collection entry.
  /// Server gates on subscription + admin setting; throws on 403/404.
  Future<List<int>> receiptPdf(String entryId) async {
    final res = await _dio.get<List<int>>(
      Endpoints.receipt(entryId),
      options: Options(responseType: ResponseType.bytes),
    );
    return unwrapPdfBytes(res);
  }

  /// QR proof: scanned token auto-confirms. Returns the applied amount.
  Future<double> submitQrProof(String token) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.collectionProofQr,
      data: {'token': token},
    );
    return unwrapEnvelope(res, (dynamic d) {
      final m = d as Map<String, dynamic>;
      final v = m['applied'];
      return v is num ? v.toDouble() : double.tryParse('${v ?? 0}') ?? 0;
    });
  }
}

final collectionServiceProvider = Provider<CollectionService>(
  (ref) => CollectionService(ref.watch(dioProvider)),
);
