import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:zolofund/core/auth/auth_storage.dart';
import 'package:zolofund/core/network/api_exception.dart';
import 'package:zolofund/data/models/user.dart';
import 'package:zolofund/data/services/auth_service.dart';

class AuthRepository {
  AuthRepository(this._service, this._storage);

  final AuthService _service;
  final AuthStorage _storage;

  /// Returns `null` if 2FA required. Caller then routes to TOTP screen.
  Future<User?> login({
    required String username,
    required String password,
    String? tenantSlug,
  }) async {
    final result = await _service.login(
      username: username,
      password: password,
      tenantSlug: tenantSlug,
    );
    if (result.requiresTotp) {
      await _storage.savePendingTotpUser(username);
      return null;
    }
    await _persist(
      result.token!,
      result.user!,
      refreshToken: result.refreshToken,
    );
    return result.user;
  }

  Future<User> verify2fa(String code, {String? tenantSlug}) async {
    final username = await _storage.readPendingTotpUser();
    if (username == null) {
      throw StateError('No pending TOTP user');
    }
    final result = await _service.verify2fa(
      username: username,
      code: code,
      tenantSlug: tenantSlug,
    );
    await _persist(
      result.token!,
      result.user!,
      refreshToken: result.refreshToken,
    );
    await _storage.clearPendingTotpUser();
    return result.user!;
  }

  Future<Map<String, dynamic>> sendWhatsAppOtp({
    required String phone,
    String purpose = 'login_or_register',
    String? tenantSlug,
  }) {
    return _service.sendWhatsAppOtp(
      phone: phone,
      purpose: purpose,
      tenantSlug: tenantSlug,
    );
  }

  Future<WhatsAppAuthResult> loginWithWhatsAppOtp({
    required String phone,
    required String otp,
    required String challengeToken,
    String? tenantSlug,
  }) async {
    final result = await _service.loginWithWhatsAppOtp(
      phone: phone,
      otp: otp,
      challengeToken: challengeToken,
      tenantSlug: tenantSlug,
    );
    if (!result.needsRegistration &&
        !result.requiresTenant &&
        result.token != null &&
        result.user != null) {
      await _persist(
        result.token!,
        result.user!,
        refreshToken: result.refreshToken,
      );
    }
    return result;
  }

  /// Session bootstrap. A stored token + cached profile mean the user IS
  /// logged in — a slow or dead network must never bounce them to the login
  /// screen. Only an explicit server rejection (401/403 after the dio
  /// interceptor's refresh attempt failed) ends the session.
  Future<User?> currentUser() async {
    final token = await _storage.readToken();
    if (token == null) return null;
    try {
      final serverUser = await _service.me().timeout(const Duration(seconds: 8));
      final savedAppType = await _storage.readAppType();
      final user = (savedAppType != null &&
              savedAppType.isNotEmpty &&
              serverUser.role != UserRole.agent &&
              serverUser.verticals.contains(savedAppType))
          ? serverUser.copyWith(appType: savedAppType)
          : serverUser;
      await _storage.saveActiveAppType(user.appType);
      await _storage.saveUserJson(jsonEncode(user.toJson()));
      return user;
    } on ApiException catch (e) {
      if (e.statusCode == 401 || e.statusCode == 403) return null;
      return _cachedUser();
    } on Object {
      // Network error / timeout — trust the stored session, refresh later.
      return _cachedUser();
    }
  }

  Future<User?> _cachedUser() async {
    try {
      final json = await _storage.readUserJson();
      if (json == null) return null;
      return User.fromJson(jsonDecode(json) as Map<String, dynamic>);
    } on Object {
      return null;
    }
  }

  Future<void> revokeToken(String? token) async {
    if (token == null || token.isEmpty) return;
    try {
      await _service.logout(bearerToken: token);
    } on Object {
      // ignore network failure — local state is already cleared
    }
  }

  Future<String?> readStoredToken() => _storage.readToken();

  Future<void> clearLocalSession() => _storage.clear();

  Future<void> logout() async {
    final token = await _storage.readToken();
    await _storage.clear();
    await revokeToken(token);
  }

  Future<void> setActiveAppType(String appType) {
    return _storage.saveActiveAppType(appType);
  }

  Future<void> setActiveBranch(String branchId) {
    return _storage.saveActiveBranchId(branchId);
  }

  Future<User> registerWithEmail({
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
    final result = await _service.registerWithEmail(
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
    await _persist(
      result.token!,
      result.user!,
      refreshToken: result.refreshToken,
    );
    return result.user!;
  }

  Future<GoogleAuthResult> authenticateWithGoogle({
    required String idToken,
    String? tenantSlug,
    String? businessName,
    String? ownerPhone,
    String? selectedPlan,
    List<String>? selectedModules,
    List<String>? selectedAddons,
    String? referralCode,
  }) async {
    final result = await _service.authenticateWithGoogle(
      idToken: idToken,
      tenantSlug: tenantSlug,
      businessName: businessName,
      ownerPhone: ownerPhone,
      selectedPlan: selectedPlan,
      selectedModules: selectedModules,
      selectedAddons: selectedAddons,
      referralCode: referralCode,
    );
    if (!result.needsRegistration &&
        !result.requiresTenant &&
        result.token != null &&
        result.user != null) {
      await _persist(
        result.token!,
        result.user!,
        refreshToken: result.refreshToken,
      );
    }
    return result;
  }

  Future<void> _persist(String token, User user, {String? refreshToken}) async {
    await _storage.saveSession(
      token: token,
      tenantSlug: user.tenantSlug ?? '',
      appType: user.appType,
      branchId: user.branchId,
      refreshToken: refreshToken,
    );
    await _storage.saveUserJson(jsonEncode(user.toJson()));
  }
}

final authRepositoryProvider = Provider<AuthRepository>((ref) {
  return AuthRepository(
    ref.watch(authServiceProvider),
    ref.watch(authStorageProvider),
  );
});
