import 'dart:async';
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart' show PlatformException;

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:local_auth/local_auth.dart';

import 'package:zolofund/core/network/api_exception.dart';
import 'package:zolofund/core/network/dio_client.dart';
import 'package:zolofund/data/models/user.dart';
import 'package:zolofund/data/repositories/auth_repository.dart';
import 'package:zolofund/data/services/auth_service.dart';
import 'package:zolofund/data/services/fcm_service.dart';
import 'package:zolofund/data/repositories/dashboard_repository.dart'
    show DashboardRepository;
import 'package:zolofund/features/collection/collection_screen.dart'
    show clearCollectionTodayCache;

enum AuthStage { unknown, unauthenticated, pendingTotp, locked, authenticated }

class AuthState {
  const AuthState({
    required this.stage,
    this.user,
    this.error,
    this.tenantChoices = const [],
    this.cacheEpoch = 0,
  });

  final AuthStage stage;
  final User? user;
  final String? error;
  final List<Map<String, String>> tenantChoices;
  final int cacheEpoch;

  AuthState copyWith({
    AuthStage? stage,
    User? user,
    String? error,
    List<Map<String, String>>? tenantChoices,
    int? cacheEpoch,
    bool clearError = false,
  }) {
    return AuthState(
      stage: stage ?? this.stage,
      user: user ?? this.user,
      error: clearError ? null : (error ?? this.error),
      tenantChoices:
          clearError ? const [] : (tenantChoices ?? this.tenantChoices),
      cacheEpoch: cacheEpoch ?? this.cacheEpoch,
    );
  }
}

class AuthController extends StateNotifier<AuthState> {
  AuthController(
    this._repo,
    this._fcm,
    Stream<void> unauthorizedStream,
  ) : super(const AuthState(stage: AuthStage.unknown)) {
    _unauthorizedSub = unauthorizedStream.listen((_) => logout());
    _bootstrap();
  }

  final AuthRepository _repo;
  final FcmService _fcm;
  final LocalAuthentication _localAuth = LocalAuthentication();
  late final StreamSubscription<void> _unauthorizedSub;
  bool _loggingOut = false;
  String? _pendingTotpTenantSlug;
  int _cacheEpoch = 0;

  /// Clears in-memory/disk domain caches and bumps [_cacheEpoch] so dependent
  /// providers refetch reactively without calling `ref.invalidate` back into
  /// providers that watch [authControllerProvider] (which throws
  /// `CircularDependencyError` in Riverpod 2.x).
  int clearDomainCaches() {
    DashboardRepository.clearCache();
    clearCollectionTodayCache();
    return ++_cacheEpoch;
  }

  Future<void> _bootstrap() async {
    try {
      // The repo resolves fast even offline (cached-user fallback); this outer
      // timeout is only a last-resort guard against secure-storage hangs.
      final user =
          await _repo.currentUser().timeout(const Duration(seconds: 12));
      if (user == null) {
        state = const AuthState(stage: AuthStage.unauthenticated);
      } else {
        // Lock screen is opt-in: the tenant must enable it (Settings →
        // Security) AND the device must be able to show a biometric prompt.
        final canLock = user.biometricLockRequired && await _canUseBiometrics();
        state = AuthState(
          stage: canLock ? AuthStage.locked : AuthStage.authenticated,
          user: user,
        );
        _fcm.startTokenSync();
      }
    } on Object catch (e) {
      debugPrint('Bootstrap error or timeout: $e');
      state = const AuthState(stage: AuthStage.unauthenticated);
    }
  }

  /// True when the phone can show an unlock prompt: a fingerprint/face, or at
  /// least a screen lock (PIN / pattern / password), which the prompt falls back
  /// to. Requiring enrolled *biometrics* made the lock silently never apply on
  /// phones that only have a screen lock.
  Future<bool> _canUseBiometrics() async {
    try {
      return await _localAuth.isDeviceSupported();
    } on Object {
      return false;
    }
  }

  /// For the Security settings screen: can this phone enforce the app lock?
  Future<bool> canUseDeviceLock() => _canUseBiometrics();

  Future<void> login(String username, String password, {String? tenantSlug}) async {
    state = state.copyWith(clearError: true);
    try {
      final user = await _repo.login(
        username: username,
        password: password,
        tenantSlug: tenantSlug,
      );
      if (user == null) {
        _pendingTotpTenantSlug = tenantSlug;
        state = state.copyWith(stage: AuthStage.pendingTotp);
      } else {
        _pendingTotpTenantSlug = null;
        final epoch = clearDomainCaches();
        state = AuthState(
          stage: AuthStage.authenticated,
          user: user,
          cacheEpoch: epoch,
        );
        _fcm.startTokenSync();
        unawaited(refreshUser());
      }
    } on Object catch (e) {
      state = state.copyWith(
        error: _readable(e),
        tenantChoices: _extractTenantChoices(e),
      );
    }
  }

  Future<String> sendWhatsAppOtp(
    String phone, {
    String purpose = 'login_or_register',
    String? tenantSlug,
  }) async {
    state = state.copyWith(clearError: true);
    try {
      final res = await _repo.sendWhatsAppOtp(
        phone: phone,
        purpose: purpose,
        tenantSlug: tenantSlug,
      );
      return res['challengeToken'] as String;
    } on Object catch (e) {
      state = state.copyWith(error: _readable(e));
      rethrow;
    }
  }

  Future<WhatsAppAuthResult?> loginWithWhatsAppOtp({
    required String phone,
    required String otp,
    required String challengeToken,
    String? tenantSlug,
  }) async {
    state = state.copyWith(clearError: true);
    try {
      final res = await _repo.loginWithWhatsAppOtp(
        phone: phone,
        otp: otp,
        challengeToken: challengeToken,
        tenantSlug: tenantSlug,
      );
      if (res.requiresTenant || res.needsRegistration) {
        return res;
      }
      if (res.user != null) {
        final epoch = clearDomainCaches();
        state = AuthState(
          stage: AuthStage.authenticated,
          user: res.user,
          cacheEpoch: epoch,
        );
        _fcm.startTokenSync();
        unawaited(refreshUser());
      }
      return res;
    } on Object catch (e) {
      state = state.copyWith(error: _readable(e));
      rethrow;
    }
  }

  Future<void> verifyTotp(String code) async {
    state = state.copyWith(clearError: true);
    try {
      final user = await _repo.verify2fa(code, tenantSlug: _pendingTotpTenantSlug);
      _pendingTotpTenantSlug = null;
      final epoch = clearDomainCaches();
      state = AuthState(
        stage: AuthStage.authenticated,
        user: user,
        cacheEpoch: epoch,
      );
      _fcm.startTokenSync();
      unawaited(refreshUser());
    } on Object catch (e) {
      state = state.copyWith(error: _readable(e));
    }
  }

  Future<GoogleAuthResult?> loginWithGoogle(String idToken, {String? tenantSlug}) async {
    state = state.copyWith(clearError: true);
    try {
      final res = await _repo.authenticateWithGoogle(
        idToken: idToken,
        tenantSlug: tenantSlug,
      );
      if (res.requiresTenant) {
        state = state.copyWith(
          error: 'Multiple organizations found for this Google email. Please select your organization.',
          tenantChoices: res.tenants,
        );
        return res;
      }
      if (!res.needsRegistration && res.user != null) {
        final epoch = clearDomainCaches();
        state = AuthState(
          stage: AuthStage.authenticated,
          user: res.user,
          cacheEpoch: epoch,
        );
        _fcm.startTokenSync();
        unawaited(refreshUser());
      }
      return res;
    } on Object catch (e) {
      state = state.copyWith(
        error: _readable(e),
        tenantChoices: _extractTenantChoices(e),
      );
      return null;
    }
  }

  Future<void> registerWithGoogle({
    required String idToken,
    required String businessName,
    required String ownerPhone,
    required String selectedPlan,
    required List<String> selectedModules,
    required List<String> selectedAddons,
    String? referralCode,
  }) async {
    state = state.copyWith(clearError: true);
    try {
      final res = await _repo.authenticateWithGoogle(
        idToken: idToken,
        businessName: businessName,
        ownerPhone: ownerPhone,
        selectedPlan: selectedPlan,
        selectedModules: selectedModules,
        selectedAddons: selectedAddons,
        referralCode: referralCode,
      );
      if (res.user != null) {
        final epoch = clearDomainCaches();
        state = AuthState(
          stage: AuthStage.authenticated,
          user: res.user,
          cacheEpoch: epoch,
        );
        _fcm.startTokenSync();
      } else {
        throw Exception('Failed to register Google account');
      }
    } on Object catch (e) {
      state = state.copyWith(error: _readable(e));
    }
  }

  Future<void> registerWithEmail({
    required String businessName,
    required String ownerName,
    required String ownerPhone,
    String? ownerEmail,
    required String ownerUsername,
    String? ownerPassword,
    required String selectedPlan,
    required List<String> selectedModules,
    required List<String> selectedAddons,
    String? referralCode,
    String? whatsappVerificationToken,
  }) async {
    state = state.copyWith(clearError: true);
    try {
      final user = await _repo.registerWithEmail(
        businessName: businessName,
        ownerName: ownerName,
        ownerPhone: ownerPhone,
        ownerEmail: ownerEmail,
        ownerUsername: ownerUsername,
        ownerPassword: ownerPassword,
        selectedPlan: selectedPlan,
        selectedModules: selectedModules,
        selectedAddons: selectedAddons,
        referralCode: referralCode,
        whatsappVerificationToken: whatsappVerificationToken,
      );
      final epoch = clearDomainCaches();
      state = AuthState(
        stage: AuthStage.authenticated,
        user: user,
        cacheEpoch: epoch,
      );
      _fcm.startTokenSync();
      unawaited(refreshUser());
    } on Object catch (e) {
      state = state.copyWith(error: _readable(e));
    }
  }

  Future<void> lock() async {
    // Lock screen is opt-in (tenant security setting) and needs a working
    // biometric prompt — otherwise it would just trap the user.
    if (state.stage == AuthStage.authenticated &&
        (state.user?.biometricLockRequired ?? false) &&
        await _canUseBiometrics()) {
      state = state.copyWith(stage: AuthStage.locked);
    }
  }

  Future<void> setActiveAppType(String appType) async {
    final user = state.user;
    if (user == null || user.role == UserRole.agent || user.appType == appType ||
        !AppType.isSupported(appType)) return;
    await _repo.setActiveAppType(appType);
    final epoch = clearDomainCaches();
    state = state.copyWith(
      user: user.copyWith(appType: appType),
      cacheEpoch: epoch,
    );
  }

  /// Superadmin branch switcher. Every request then carries the new
  /// `X-Branch-Id`; caches are dropped and a fresh [AuthState] is emitted so
  /// every provider watching auth refetches for the selected branch.
  Future<void> setActiveBranch(String branchId) async {
    final user = state.user;
    if (user == null) return;
    await _repo.setActiveBranch(branchId);
    final epoch = clearDomainCaches();
    state = AuthState(stage: state.stage, user: user, cacheEpoch: epoch);
  }

  /// Refreshes user profile and tenant subscription from server (/auth/me).
  Future<void> refreshProfile() async {
    try {
      final user = await _repo.currentUser();
      if (user != null && mounted) {
        state = state.copyWith(user: user);
      }
    } on Object catch (e) {
      debugPrint('Failed to refresh user profile: $e');
    }
  }

  /// Alias for refreshProfile.
  Future<void> refreshUser() => refreshProfile();

  Future<bool> unlockWithBiometrics() async {
    try {
      final available = await _canUseBiometrics();
      if (!available) {
        state = state.copyWith(stage: AuthStage.authenticated);
        return true;
      }
      final ok = await _localAuth.authenticate(
        localizedReason: 'Unlock ZoloFund',
        options: const AuthenticationOptions(stickyAuth: true),
      );
      if (ok) {
        state = state.copyWith(stage: AuthStage.authenticated);
      }
      return ok;
    } on PlatformException catch (e) {
      // The phone cannot show a prompt at all (screen lock removed since the
      // lock was switched on): do not trap the user outside their own session.
      if (const {'NotAvailable', 'NotEnrolled', 'PasscodeNotSet'}
          .contains(e.code)) {
        state = state.copyWith(stage: AuthStage.authenticated);
        return true;
      }
      state = state.copyWith(error: _readable(e));
      return false;
    } on Object catch (e) {
      state = state.copyWith(error: _readable(e));
      return false;
    }
  }

  Future<void> logout() async {
    if (_loggingOut) return;
    _loggingOut = true;
    try {
      _pendingTotpTenantSlug = null;
      final oldToken = await _repo.readStoredToken();
      await _repo.clearLocalSession();
      // Transition to unauthenticated and bump cacheEpoch atomically so
      // dependent providers reset without circular invalidation or 401 storms.
      final epoch = clearDomainCaches();
      state = AuthState(stage: AuthStage.unauthenticated, cacheEpoch: epoch);
      try {
        await _fcm.dispose();
      } on Object catch (_) {}
      if (!kIsWeb &&
          (defaultTargetPlatform == TargetPlatform.android ||
              defaultTargetPlatform == TargetPlatform.iOS)) {
        try {
          await GoogleSignIn().signOut();
        } on Object catch (_) {}
      }
      unawaited(_repo.revokeToken(oldToken));
    } finally {
      _loggingOut = false;
    }
  }

  List<Map<String, String>> _extractTenantChoices(Object e) {
    if (e is ApiException && e.code == 'TENANT_REQUIRED' && e.data is Map) {
      final raw = (e.data as Map)['tenants'];
      if (raw is List) {
        return raw
            .whereType<Map<dynamic, dynamic>>()
            .map(
              (m) => {
                'slug': (m['slug'] ?? '').toString(),
                'name': (m['name'] ?? m['slug'] ?? '').toString(),
              },
            )
            .where((m) => m['slug']!.isNotEmpty)
            .toList(growable: false);
      }
    }
    return const [];
  }

  @override
  void dispose() {
    _unauthorizedSub.cancel();
    super.dispose();
  }

  String _sanitizeAuthError(String raw) {
    final lower = raw.toLowerCase();
    if (lower.contains('failed to load chunk') ||
        lower.contains('server/chunks/') ||
        lower.contains('chunkloaderror') ||
        lower.contains('cannot find module')) {
      return 'Service is updating. Please wait a moment and try again.';
    }
    if (lower.contains('prismaclient') ||
        lower.contains('econnrefused') ||
        lower.contains('internal server error') ||
        lower.contains('circulardependencyerror')) {
      return 'Unable to sign in right now. Please try again shortly.';
    }
    return raw;
  }

  String _readable(Object e) {
    if (e is ApiException) {
      return _sanitizeAuthError(e.message);
    }
    // Turn raw Dio network failures into a short, actionable message instead
    // of the developer-facing "DioException [connection timeout]: ..." dump.
    if (e is DioException) {
      switch (e.type) {
        case DioExceptionType.connectionTimeout:
        case DioExceptionType.sendTimeout:
        case DioExceptionType.receiveTimeout:
          return 'Could not reach the server. Check your internet and try again.';
        case DioExceptionType.connectionError:
          return 'No connection to the server. Check your internet and try again.';
        default:
          final msg = e.response?.data is Map
              ? (e.response?.data['error']?.toString())
              : null;
          return msg != null
              ? _sanitizeAuthError(msg)
              : 'Login failed. Please try again.';
      }
    }
    final s = e.toString();
    return _sanitizeAuthError(s.startsWith('Exception: ') ? s.substring(11) : s);
  }
}

final authControllerProvider =
    StateNotifierProvider<AuthController, AuthState>((ref) {
  return AuthController(
    ref.watch(authRepositoryProvider),
    ref.watch(fcmServiceProvider),
    ref.watch(unauthorizedStreamProvider),
  );
});

/// Monotonic epoch bumped whenever auth session/module/branch caches must
/// refetch. Watching this avoids circular `ref.invalidate` calls from inside
/// [AuthController].
final authCacheEpochProvider = Provider<int>((ref) {
  return ref.watch(authControllerProvider.select((s) => s.cacheEpoch));
});
