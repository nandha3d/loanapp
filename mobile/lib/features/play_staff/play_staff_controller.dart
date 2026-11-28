import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:zolofund/core/config/play_staff_policy.generated.dart';
import 'package:zolofund/core/config/release_flags.dart';

typedef PlayJson = Map<String, dynamic>;

String _staffBaseUrl() {
  const production = 'https://app.zolofunds.com/api/v1/play';
  if (kPlayRelease || !kPlayStaffInternal) return production;
  const staging = String.fromEnvironment('PLAY_STAFF_STAGING_API');
  final uri = Uri.tryParse(staging);
  if (uri == null ||
      uri.scheme != 'https' ||
      uri.host.isEmpty ||
      uri.host == 'app.zolofunds.com' ||
      uri.userInfo.isNotEmpty ||
      uri.path != '/api/v1/play' ||
      uri.hasQuery ||
      uri.hasFragment) {
    throw StateError('Invalid Play staff staging API URL');
  }
  return uri.toString();
}

class PlayWorkspace {
  const PlayWorkspace(this.module, this.branchId, this.branchName);

  final String module;
  final String branchId;
  final String branchName;

  bool sameScope(PlayWorkspace other) =>
      module == other.module && branchId == other.branchId;

  static PlayWorkspace? fromJson(PlayJson json) {
    final module = json['appType'];
    final branchId = json['branchId'];
    final branchName = json['branchName'];
    final grants = json['capabilities'];
    if (module is! String ||
        !playStaffKnownModules.contains(module) ||
        branchId is! String ||
        branchId.isEmpty ||
        branchId == 'all' ||
        branchName is! String ||
        grants is! List ||
        grants.isEmpty) {
      return null;
    }
    final ceiling = playStaffCapabilityCeiling[module];
    if (ceiling == null || !grants.every(ceiling.contains)) return null;
    return PlayWorkspace(module, branchId, branchName);
  }
}

class PlayStaffController extends ChangeNotifier {
  PlayStaffController([Dio? client])
      : _client = client ??
            Dio(
              BaseOptions(
                baseUrl: _staffBaseUrl(),
                followRedirects: false,
                connectTimeout: const Duration(seconds: 10),
                receiveTimeout: const Duration(seconds: 15),
              ),
            );

  final Dio _client;
  CancelToken _scope = CancelToken();
  String? _token;
  Timer? _expiry;
  bool _disposed = false;
  bool busy = false;
  bool requiresTotp = false;
  bool failed = false;
  String organisation = '';
  String name = '';
  String? _tenantSlug;
  List<PlayWorkspace> workspaces = const [];
  PlayWorkspace? active;

  bool get signedIn => _token != null;

  Future<PlayJson> _request(
    String path, {
    PlayJson? body,
    PlayWorkspace? workspace,
  }) async {
    final headers = {
      if (_token case final token?) 'Authorization': 'Bearer $token',
      if (_tenantSlug case final tenant?) 'X-Tenant-Slug': tenant,
      if (workspace != null) 'X-App-Type': workspace.module,
      if (workspace != null) 'X-Branch-Id': workspace.branchId,
    };
    final response = await _client.request<PlayJson>(
      path,
      data: body,
      cancelToken: _scope,
      options: Options(method: body == null ? 'GET' : 'POST', headers: headers),
    );
    return response.data?['data'] as PlayJson? ??
        (throw const FormatException());
  }

  Future<void> signIn(
    String organisation,
    String username,
    String password, {
    String? code,
  }) async {
    busy = true;
    failed = false;
    notifyListeners();
    final scope = _scope;
    try {
      final result = await _request(
        '/auth/login',
        body: {
          'organisation': organisation,
          'username': username,
          'password': password,
          if (code != null) 'code': code,
        },
      );
      if (scope.isCancelled) return;
      requiresTotp = result['requiresTotp'] == true;
      if (requiresTotp) return;
      if (result['policyVersion'] != playStaffPolicyVersion) {
        throw const FormatException();
      }
      final expiry = DateTime.parse(result['expiresAt'] as String);
      final token = result['token'] as String;
      if (!token.startsWith('play_staff_') || !expiry.isAfter(DateTime.now())) {
        throw const FormatException();
      }
      _token = token;
      _expiry = Timer(expiry.difference(DateTime.now()), () => signOut());
      await _loadWorkspaces(scope, null, selectOnly: true);
    } on Object {
      if (!scope.isCancelled) failed = true;
    } finally {
      if (!scope.isCancelled) {
        busy = false;
        notifyListeners();
      }
    }
  }

  Future<void> refresh({PlayWorkspace? select}) async {
    if (!signedIn) return;
    final previous = select ?? active;
    final scope = _resetScope();
    busy = true;
    active = null;
    workspaces = const [];
    notifyListeners();
    try {
      await _loadWorkspaces(scope, previous, selectOnly: select == null);
    } on Object catch (error) {
      if (scope.isCancelled) return;
      if (error is DioException && error.response?.statusCode == 401) {
        await signOut();
      } else {
        failed = true;
      }
    } finally {
      if (!scope.isCancelled) {
        busy = false;
        notifyListeners();
      }
    }
  }

  Future<void> _loadWorkspaces(
    CancelToken scope,
    PlayWorkspace? previous, {
    required bool selectOnly,
  }) async {
    final data = await _request('/workspaces');
    if (scope.isCancelled) return;
    if (data['policyVersion'] != playStaffPolicyVersion) {
      throw const FormatException();
    }
    organisation = data['organisation'] as String;
    name = data['staffName'] as String;
    _tenantSlug = data['tenantSlug'] as String;
    workspaces = (data['workspaces'] as List)
        .whereType<PlayJson>()
        .map(PlayWorkspace.fromJson)
        .whereType<PlayWorkspace>()
        .toList(growable: false);
    active = previous == null
        ? (selectOnly && workspaces.length == 1 ? workspaces.single : null)
        : workspaces.where(previous.sameScope).firstOrNull;
    failed = previous != null && active == null;
  }

  Future<PlayJson> portfolio({String? record, String? before}) async {
    final workspace = active;
    if (workspace == null) throw StateError('No active workspace');
    final scope = _scope;
    try {
      final query = Uri(
        queryParameters: {
          if (record != null) 'record': record,
          if (before != null) 'before': before,
        },
      ).query;
      final data = await _request(
        query.isEmpty ? '/portfolio' : '/portfolio?$query',
        workspace: workspace,
      );
      if (scope.isCancelled) throw StateError('Workspace changed');
      return data;
    } on DioException catch (error) {
      if (!scope.isCancelled) {
        if (error.response?.statusCode == 401) {
          unawaited(signOut());
        } else if (error.response?.statusCode == 403) {
          unawaited(refresh());
        }
      }
      rethrow;
    }
  }

  void suspend() {
    if (!signedIn) return;
    _resetScope();
    busy = true;
    notifyListeners();
  }

  Future<void> signOut() async {
    final token = _token;
    _resetScope();
    _expiry?.cancel();
    _token = null;
    _tenantSlug = null;
    organisation = '';
    name = '';
    active = null;
    workspaces = const [];
    requiresTotp = false;
    busy = false;
    failed = false;
    if (!_disposed) notifyListeners();
    if (token == null) return;
    try {
      await _client.post<PlayJson>(
        '/auth/logout',
        data: const <String, dynamic>{},
        options: Options(headers: {'Authorization': 'Bearer $token'}),
      );
    } on DioException {
      // Local session is gone. An unreachable server keeps the original expiry.
    }
  }

  CancelToken _resetScope() {
    _scope.cancel();
    return _scope = CancelToken();
  }

  @override
  void dispose() {
    _disposed = true;
    _scope.cancel();
    _expiry?.cancel();
    _client.close(force: true);
    super.dispose();
  }
}
