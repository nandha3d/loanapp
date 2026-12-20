import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:zolofund/core/network/dio_client.dart';
import 'package:zolofund/data/models/user.dart';
import 'package:zolofund/shared/constants/endpoints.dart';

class LoginResult {
  const LoginResult({this.token, this.refreshToken, this.user, this.requiresTotp = false});
  final String? token;
  final String? refreshToken;
  final User? user;
  final bool requiresTotp;
}

/// Plain Dio-based service (no Retrofit codegen).
/// Calls only endpoints listed in `Endpoints` (spec §2.4).
class AuthService {
  AuthService(this._dio);

  final Dio _dio;

  Future<LoginResult> login({
    required String username,
    required String password,
    String? tenantSlug,
  }) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.login,
      data: {
        'username': username,
        'password': password,
        if (tenantSlug != null && tenantSlug.isNotEmpty) 'tenantSlug': tenantSlug,
      },
    );
    return unwrapEnvelope(res, (dynamic d) {
      final map = d as Map<String, dynamic>;
      if (map['requiresTotp'] == true) {
        return const LoginResult(requiresTotp: true);
      }
      return LoginResult(
        token: map['token'] as String,
        refreshToken: map['refreshToken'] as String?,
        user: User.fromJson(map['user'] as Map<String, dynamic>),
      );
    });
  }

  Future<LoginResult> verify2fa({
    required String username,
    required String code,
    String? tenantSlug,
  }) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.verify2fa,
      data: {
        'username': username,
        'code': code,
        if (tenantSlug != null && tenantSlug.isNotEmpty) 'tenantSlug': tenantSlug,
      },
    );
    return unwrapEnvelope(res, (dynamic d) {
      final map = d as Map<String, dynamic>;
      return LoginResult(
        token: map['token'] as String,
        refreshToken: map['refreshToken'] as String?,
        user: User.fromJson(map['user'] as Map<String, dynamic>),
      );
    });
  }

  Future<Map<String, dynamic>> sendWhatsAppOtp({
    required String phone,
    String purpose = 'login_or_register',
    String? tenantSlug,
  }) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.whatsappSendOtp,
      data: {
        'phone': phone,
        'purpose': purpose,
        if (tenantSlug != null && tenantSlug.isNotEmpty) 'tenantSlug': tenantSlug,
      },
    );
    return unwrapEnvelope(res, (dynamic d) => d as Map<String, dynamic>);
  }

  Future<WhatsAppAuthResult> loginWithWhatsAppOtp({
    required String phone,
    required String otp,
    required String challengeToken,
    String? tenantSlug,
  }) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.whatsappVerifyOtp,
      data: {
        'phone': phone,
        'otp': otp,
        'challengeToken': challengeToken,
        if (tenantSlug != null && tenantSlug.isNotEmpty) 'tenantSlug': tenantSlug,
      },
    );
    return unwrapEnvelope(res, (dynamic d) {
      final map = d as Map<String, dynamic>;
      if (map['needsRegistration'] == true) {
        return WhatsAppAuthResult(
          needsRegistration: true,
          phone: map['phone'] as String?,
          registrationToken: map['registrationToken'] as String?,
          message: map['message'] as String?,
        );
      }
      if (map['requiresTenant'] == true) {
        final rawTenants = map['tenants'] as List<dynamic>? ?? const [];
        return WhatsAppAuthResult(
          requiresTenant: true,
          phone: map['phone'] as String?,
          tenants: rawTenants
              .whereType<Map<String, dynamic>>()
              .map((t) => {
                    'slug': (t['slug'] ?? '').toString(),
                    'name': (t['name'] ?? t['slug'] ?? '').toString(),
                  })
              .toList(growable: false),
        );
      }
      return WhatsAppAuthResult(
        token: map['token'] as String?,
        refreshToken: map['refreshToken'] as String?,
        user: map['user'] != null
            ? User.fromJson(map['user'] as Map<String, dynamic>)
            : null,
        phone: map['phone'] as String?,
      );
    });
  }

  Future<LoginResult> registerWithEmail({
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
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.register,
      data: {
        'businessName': businessName,
        'ownerName': ownerName,
        'ownerPhone': ownerPhone,
        if (ownerEmail != null && ownerEmail.trim().isNotEmpty)
          'ownerEmail': ownerEmail.trim().toLowerCase(),
        'ownerUsername': ownerUsername,
        if (ownerPassword != null && ownerPassword.isNotEmpty)
          'ownerPassword': ownerPassword,
        'selectedPlan': selectedPlan,
        'selectedModules': selectedModules,
        'selectedAddons': selectedAddons,
        if (referralCode != null && referralCode.isNotEmpty)
          'referralCode': referralCode,
        if (whatsappVerificationToken != null &&
            whatsappVerificationToken.isNotEmpty)
          'whatsappVerificationToken': whatsappVerificationToken,
      },
    );
    return unwrapEnvelope(res, (dynamic d) {
      final map = d as Map<String, dynamic>;
      return LoginResult(
        token: map['token'] as String,
        refreshToken: map['refreshToken'] as String?,
        user: User.fromJson(map['user'] as Map<String, dynamic>),
      );
    });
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
    final data = <String, dynamic>{
      'idToken': idToken,
    };
    if (tenantSlug != null && tenantSlug.isNotEmpty) data['tenantSlug'] = tenantSlug;
    if (businessName != null) data['businessName'] = businessName;
    if (ownerPhone != null) data['ownerPhone'] = ownerPhone;
    if (selectedPlan != null) data['selectedPlan'] = selectedPlan;
    if (selectedModules != null) data['selectedModules'] = selectedModules;
    if (selectedAddons != null) data['selectedAddons'] = selectedAddons;
    if (referralCode != null && referralCode.isNotEmpty) {
      data['referralCode'] = referralCode;
    }

    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.googleAuth,
      data: data,
    );

    return unwrapEnvelope(res, (dynamic d) {
      final map = d as Map<String, dynamic>;
      if (map['needsRegistration'] == true) {
        return GoogleAuthResult(
          needsRegistration: true,
          email: map['email'] as String?,
          name: map['name'] as String?,
        );
      }
      if (map['requiresTenant'] == true) {
        final rawTenants = map['tenants'] as List<dynamic>? ?? const [];
        return GoogleAuthResult(
          requiresTenant: true,
          email: map['email'] as String?,
          name: map['name'] as String?,
          tenants: rawTenants
              .whereType<Map<String, dynamic>>()
              .map((t) => {
                    'slug': (t['slug'] ?? '').toString(),
                    'name': (t['name'] ?? t['slug'] ?? '').toString(),
                  })
              .toList(growable: false),
        );
      }
      return GoogleAuthResult(
        token: map['token'] as String?,
        refreshToken: map['refreshToken'] as String?,
        user: map['user'] != null
            ? User.fromJson(map['user'] as Map<String, dynamic>)
            : null,
      );
    });
  }

  Future<User> me() async {
    final res = await _dio.get<Map<String, dynamic>>(Endpoints.me);
    return unwrapEnvelope(
      res,
      (dynamic d) => User.fromJson(d as Map<String, dynamic>),
    );
  }

  Future<void> logout({String? bearerToken}) async {
    await _dio.post<Map<String, dynamic>>(
      Endpoints.logout,
      options: bearerToken != null && bearerToken.isNotEmpty
          ? Options(
              headers: {'Authorization': 'Bearer $bearerToken'},
              sendTimeout: const Duration(seconds: 4),
              receiveTimeout: const Duration(seconds: 4),
            )
          : null,
    );
  }

  Future<void> forgotPassword(String email) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.forgotPassword,
      data: {'email': email},
    );
    unwrapEnvelope(res, (_) => null);
  }

  Future<void> resetPassword({
    required String email,
    required String otp,
    required String newPassword,
  }) async {
    final res = await _dio.post<Map<String, dynamic>>(
      Endpoints.resetPassword,
      data: {'email': email, 'otp': otp, 'newPassword': newPassword},
    );
    unwrapEnvelope(res, (_) => null);
  }
}

class WhatsAppAuthResult {
  const WhatsAppAuthResult({
    this.token,
    this.refreshToken,
    this.user,
    this.needsRegistration = false,
    this.requiresTenant = false,
    this.tenants = const [],
    this.phone,
    this.registrationToken,
    this.message,
  });

  final String? token;
  final String? refreshToken;
  final User? user;
  final bool needsRegistration;
  final bool requiresTenant;
  final List<Map<String, String>> tenants;
  final String? phone;
  final String? registrationToken;
  final String? message;
}

class GoogleAuthResult {
  const GoogleAuthResult({
    this.token,
    this.refreshToken,
    this.user,
    this.needsRegistration = false,
    this.requiresTenant = false,
    this.tenants = const [],
    this.email,
    this.name,
  });

  final String? token;
  final String? refreshToken;
  final User? user;
  final bool needsRegistration;
  final bool requiresTenant;
  final List<Map<String, String>> tenants;
  final String? email;
  final String? name;
}

final authServiceProvider = Provider<AuthService>(
  (ref) => AuthService(ref.watch(dioProvider)),
);
