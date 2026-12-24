import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:zolofund/core/network/dio_client.dart';
import 'package:zolofund/shared/constants/endpoints.dart';

/// Gold pledge module API client — master data, config, servicing, reports.
/// Reads the same /api/v1/gold/* endpoints the web uses, so web + mobile stay
/// in sync. No business math on the client; the server computes it.

class GoldMaster {
  GoldMaster(
      {required this.ornamentTypes,
      required this.ornamentSpecs,
      required this.bankNames});
  final List<Map<String, dynamic>> ornamentTypes;
  final List<Map<String, dynamic>> ornamentSpecs;
  final List<Map<String, dynamic>> bankNames;

  static List<Map<String, dynamic>> _list(dynamic v) =>
      (v as List<dynamic>? ?? [])
          .map((e) => (e as Map).cast<String, dynamic>())
          .toList();

  factory GoldMaster.fromJson(Map<String, dynamic> j) => GoldMaster(
        ornamentTypes: _list(j['ornamentTypes']),
        ornamentSpecs: _list(j['ornamentSpecs']),
        bankNames: _list(j['bankNames']),
      );
}

class GoldServicingSummary {
  GoldServicingSummary({
    required this.loanCode,
    required this.status,
    required this.outstandingPrincipal,
    required this.monthlyInterest,
    required this.monthsDue,
    required this.interestDue,
    required this.redemptionAmount,
    required this.payments,
    this.canManage = false,
    this.canRelease = false,
    this.canRepledge = false,
    this.custodyEnabled = true,
    this.bankCustody = const [],
  });
  final bool custodyEnabled;
  final bool canManage, canRelease, canRepledge;
  final List<Map<String, dynamic>> bankCustody;
  final String loanCode;
  final String status;
  final num outstandingPrincipal;
  final num monthlyInterest;
  final num monthsDue;
  final num interestDue;
  final num redemptionAmount;
  final List<Map<String, dynamic>> payments;

  bool get isClosed => status == 'closed';

  factory GoldServicingSummary.fromJson(Map<String, dynamic> j) {
    num toNum(dynamic v) =>
        v is num ? v : num.tryParse(v?.toString() ?? '') ?? 0;
    return GoldServicingSummary(
      custodyEnabled: j['custodyEnabled'] != false,
      canManage: j['canManage'] == true,
      canRelease: j['canRelease'] == true,
      canRepledge: j['canRepledge'] == true,
      bankCustody: GoldMaster._list(j['bankCustody']),
      loanCode: (j['loanCode'] ?? '') as String,
      status: (j['status'] ?? '') as String,
      outstandingPrincipal: toNum(j['outstandingPrincipal']),
      monthlyInterest: toNum(j['monthlyInterest']),
      monthsDue: toNum(j['monthsDue']),
      interestDue: toNum(j['interestDue']),
      redemptionAmount: toNum(j['redemptionAmount']),
      payments: (j['payments'] as List<dynamic>? ?? [])
          .map((e) => (e as Map).cast<String, dynamic>())
          .toList(),
    );
  }
}

class GoldService {
  GoldService(this._dio);
  final Dio _dio;

  Future<GoldMaster> master({String? metal}) async {
    final res = await _dio.get<Map<String, dynamic>>(
      Endpoints.goldMaster,
      queryParameters: metal == null ? null : {'metal': metal},
    );
    return unwrapEnvelope(
        res, (d) => GoldMaster.fromJson((d as Map).cast<String, dynamic>()));
  }

  Future<void> saveMaster(Map<String, dynamic> data) async {
    final response = await _dio.request<Map<String, dynamic>>(
      Endpoints.goldMaster,
      data: data,
      options: Options(method: data.containsKey('id') ? 'PATCH' : 'POST'),
    );
    unwrapEnvelope(response, (_) => null);
  }

  Future<Map<String, dynamic>> config() async {
    final res = await _dio.get<Map<String, dynamic>>(Endpoints.goldConfig);
    return unwrapEnvelope(res, (d) => (d as Map).cast<String, dynamic>());
  }

  Future<void> updateConfig(Map<String, dynamic> changes) async {
    final res = await _dio.patch<Map<String, dynamic>>(Endpoints.goldConfig,
        data: changes);
    unwrapEnvelope(res, (_) => true);
  }

  Future<String> receipt(String id) async {
    final response = await _dio.get<String>(Endpoints.goldReceipt(id),
        options:
            Options(responseType: ResponseType.plain, followRedirects: false));
    if (response.statusCode != 200 ||
        !(response.headers.value('content-type') ?? '')
            .startsWith('text/html')) {
      throw const FormatException();
    }
    return response.data!;
  }

  Future<void> recordBankCustody(
      String loanId, Map<String, dynamic> data) async {
    final res = await _dio
        .post<Map<String, dynamic>>(Endpoints.goldRepledge(loanId), data: data);
    unwrapEnvelope(res, (_) => null);
  }

  Future<GoldServicingSummary> servicing(String loanId) async {
    final res =
        await _dio.get<Map<String, dynamic>>(Endpoints.goldServicing(loanId));
    return unwrapEnvelope(
      res,
      (d) => GoldServicingSummary.fromJson((d as Map).cast<String, dynamic>()),
    );
  }

  /// action: 'interest' | 'part' | 'redeem'.
  Future<void> recordServicing(
    String loanId,
    String action,
    double amount, {
    String paymentMode = 'cash',
  }) async {
    await _dio.post<Map<String, dynamic>>(
      Endpoints.goldServicing(loanId),
      data: {'action': action, 'amount': amount, 'paymentMode': paymentMode},
    );
  }

  /// type: 'summary' | 'pending' | 'ornaments'.
  Future<Map<String, dynamic>> reports(String type) async {
    final res = await _dio.get<Map<String, dynamic>>(
      Endpoints.goldReports,
      queryParameters: {'type': type},
    );
    return unwrapEnvelope(res, (d) => (d as Map).cast<String, dynamic>());
  }
}

final goldServiceProvider = Provider<GoldService>(
  (ref) => GoldService(ref.watch(dioProvider)),
);
