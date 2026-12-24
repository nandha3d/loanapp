import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:zolofund/core/network/dio_client.dart';
import 'package:zolofund/data/models/vehicle.dart';
import 'package:zolofund/shared/constants/endpoints.dart';

class VehiclesService {
  VehiclesService(this._dio);
  final Dio _dio;

  Future<List<Map<String, dynamic>>> unlinkedLoans(String customerId) async {
    final res = await _dio.get<Map<String, dynamic>>(Endpoints.vehicles,
        queryParameters: {'unlinkedFor': customerId});
    return unwrapEnvelope(res, (d) => (d as List).cast<Map<String, dynamic>>());
  }

  Future<List<Vehicle>> fetchVehicles({String? q, int page = 1}) async =>
      (await vehiclePage(q: q)).vehicles;

  Future<({List<Vehicle> vehicles, String? next})> vehiclePage(
      {String? q, String? cursor, String? filter}) async {
    final res = await _dio.get<Map<String, dynamic>>(
      Endpoints.vehicles,
      queryParameters: {
        if (q != null && q.isNotEmpty) 'q': q,
        if (cursor != null) 'cursor': cursor,
        if (filter != null) 'filter': filter,
      },
    );
    final vehicles = unwrapEnvelope(res, (dynamic d) {
      return (d as List<dynamic>)
          .map((dynamic e) => Vehicle.fromJson(e as Map<String, dynamic>))
          .toList(growable: false);
    });
    return (
      vehicles: vehicles,
      next: res.data?['pagination']?['nextCursor'] as String?
    );
  }

  Future<Vehicle> fetchVehicle(String id) async {
    final res = await _dio.get<Map<String, dynamic>>(Endpoints.vehicle(id));
    return unwrapEnvelope(
      res,
      (dynamic d) => Vehicle.fromJson(d as Map<String, dynamic>),
    );
  }

  Future<Vehicle> create(Map<String, dynamic> data) async {
    final res =
        await _dio.post<Map<String, dynamic>>(Endpoints.vehicles, data: data);
    return unwrapEnvelope(
      res,
      (dynamic d) => Vehicle.fromJson(d as Map<String, dynamic>),
    );
  }

  Future<Vehicle> update(String id, Map<String, dynamic> data) async {
    final res = await _dio.patch<Map<String, dynamic>>(Endpoints.vehicle(id),
        data: data);
    return unwrapEnvelope(
      res,
      (dynamic d) => Vehicle.fromJson(d as Map<String, dynamic>),
    );
  }
}

final vehiclesServiceProvider = Provider<VehiclesService>(
  (ref) => VehiclesService(ref.watch(dioProvider)),
);
