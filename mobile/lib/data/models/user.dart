/// User model — spec §3.1. Field names and nullability exact.
library;

import 'package:zolofund/core/config/release_flags.dart';
import 'package:zolofund/core/config/play_staff_policy.generated.dart';

enum UserRole {
  developer,
  superadmin,
  admin,
  agent;

  static UserRole fromJson(String raw) {
    return UserRole.values.firstWhere(
      (r) => r.name == raw,
      orElse: () => UserRole.agent,
    );
  }

  String toJson() => name;
}

class AppType {
  const AppType._();

  static const microlending = 'microlending';
  static const autofinance = 'autofinance';
  static const chitfunds = 'chitfunds';
  static const goldloan = 'goldloan';
  static const property = 'property';
  static const productfinance = 'productfinance';
  static const legacyChit = 'chit';

  static const all = <String>{
    microlending,
    autofinance,
    chitfunds,
    goldloan,
    property,
    productfinance,
  };

  static bool isChit(String? value) =>
      value == chitfunds || value == legacyChit;

  static bool userIsChit(User? user) => isChit(user?.appType);

  static bool userHasChits(User? user) =>
      userIsChit(user) || (user?.hasModule(chitfunds) ?? false);

  static String normalize(String module) =>
      module == legacyChit ? chitfunds : module;

  /// Known vertical allowed by this distribution's build policy.
  static bool isSupported(String module) {
    final m = normalize(module);
    return all.contains(m) &&
        (!kPlayRelease || playStaffCapabilityCeiling.containsKey(m));
  }

  static String label(String module) {
    switch (normalize(module)) {
      case microlending:
        return 'Microlending';
      case autofinance:
        return 'Auto Finance';
      case chitfunds:
        return 'Chit Funds';
      case goldloan:
        return 'Gold Loan';
      case property:
        return 'Property Loan';
      case productfinance:
        return 'Product Finance';
      default:
        return module;
    }
  }

  static String landingRoute(String module) {
    switch (normalize(module)) {
      case autofinance:
        return '/vehicles';
      case chitfunds:
        return '/chits';
      default:
        return '/dashboard';
    }
  }
}

class User {
  const User({
    required this.id,
    required this.name,
    required this.phone,
    required this.username,
    required this.role,
    required this.appType,
    required this.status,
    required this.totpEnabled,
    required this.enabledModules,
    this.email,
    this.branchId,
    this.tenantSlug,
    this.edition,
    this.productName,
    this.biometricLockRequired = false,
    this.appLockTimeoutMinutes = 1,
    this.gpsTrackingEnabled = false,
    this.npaEnabled = false,
    this.kycEnabled = false,
    this.kycMethod = 'manual_upload',
    this.phoneCountryCode = '91',
    this.bureauEnabled = false,
    this.premiumAccountingEnabled = false,
    this.whatsappSmsEnabled = false,
    this.foreclosureEnabled = false,
    this.nachEnabled = false,
    this.bypassLoanApproval = true,
    this.bulletTermEnabled = false,
    this.interestOnlyEnabled = false,
    this.receiptPdfAllowed = false,
    this.verticals = const [],
  });

  final String id;
  final String name;
  final String phone;
  final String? email;
  final String username;
  final UserRole role;
  final String? branchId;
  final String appType; // See AppType constants.
  final String status; // "active" | "suspended"
  final bool totpEnabled;
  final bool bypassLoanApproval;
  /// Tenant offers Bullet loans (feature flag bullet_term_enabled, LOAN-02).
  final bool bulletTermEnabled;
  final bool interestOnlyEnabled;
  /// SET-02: plan allows receipt / document PDFs.
  final bool receiptPdfAllowed;

  /// Server-driven module visibility list (spec §5).
  final List<String> enabledModules;

  /// Subscribed application verticals (microlending, chitfunds, autofinance, etc.)
  final List<String> verticals;

  /// Tenant slug — needed for X-Tenant-Slug header.
  final String? tenantSlug;
  final String? edition;
  final String? productName;

  bool get isNidhiSandbox => edition == 'NIDHI_CORE';

  /// Tenant security policy (Settings → Security): only when true does the
  /// app gate a stored session behind the biometric lock screen.
  final bool biometricLockRequired;

  /// Minutes the app may be backgrounded/idle before it asks to unlock again
  /// (server decides; 0 = every time the app is left).
  final int appLockTimeoutMinutes;

  /// Whether the tenant subscribed to GPS tracking add-on.
  final bool gpsTrackingEnabled;

  /// Subscription add-on flags
  final bool npaEnabled;
  final bool kycEnabled;
  final String kycMethod;
  /// Country code for wa.me links (setting phone_country_code).
  final String phoneCountryCode;
  final bool bureauEnabled;
  final bool premiumAccountingEnabled;
  final bool whatsappSmsEnabled;
  final bool foreclosureEnabled;
  final bool nachEnabled;

  bool hasModule(String module) => enabledModules.contains(module);

  bool isAddonSubscribed(String addonKey) {
    if (role == UserRole.developer) return true;
    switch (addonKey.toLowerCase()) {
      case 'npa':
      case 'npaenabled':
        return npaEnabled;
      case 'gps_tracking':
      case 'gpstrackingenabled':
        return gpsTrackingEnabled;
      case 'kyc':
      case 'kycenabled':
        return kycEnabled;
      case 'kycmethod':
        return kycMethod.isNotEmpty;
      case 'bureau':
      case 'bureauenabled':
        return bureauEnabled;
      case 'premium_accounting':
      case 'premiumaccountingenabled':
      case 'accounting':
        return premiumAccountingEnabled;
      case 'whatsapp_sms':
      case 'whatsappsmsenabled':
        return whatsappSmsEnabled;
      case 'foreclosure':
      case 'foreclosureenabled':
        return foreclosureEnabled;
      case 'nach':
      case 'nachenabled':
        return nachEnabled;
      default:
        return false;
    }
  }

  User copyWith({
    String? id,
    String? name,
    String? phone,
    String? email,
    String? username,
    UserRole? role,
    String? branchId,
    String? appType,
    String? status,
    bool? totpEnabled,
    List<String>? enabledModules,
    String? tenantSlug,
    bool? biometricLockRequired,
    int? appLockTimeoutMinutes,
    bool? gpsTrackingEnabled,
    bool? npaEnabled,
    bool? kycEnabled,
    String? kycMethod,
    String? phoneCountryCode,
    bool? bureauEnabled,
    bool? premiumAccountingEnabled,
    bool? whatsappSmsEnabled,
    bool? foreclosureEnabled,
    bool? nachEnabled,
    bool? bypassLoanApproval,
    bool? bulletTermEnabled,
    bool? interestOnlyEnabled,
    bool? receiptPdfAllowed,
    List<String>? verticals,
  }) {
    return User(
      id: id ?? this.id,
      name: name ?? this.name,
      phone: phone ?? this.phone,
      email: email ?? this.email,
      username: username ?? this.username,
      role: role ?? this.role,
      branchId: branchId ?? this.branchId,
      appType: appType ?? this.appType,
      status: status ?? this.status,
      totpEnabled: totpEnabled ?? this.totpEnabled,
      enabledModules: enabledModules ?? this.enabledModules,
      verticals: verticals ?? this.verticals,
      tenantSlug: tenantSlug ?? this.tenantSlug,
      edition: edition,
      productName: productName,
      biometricLockRequired:
          biometricLockRequired ?? this.biometricLockRequired,
      appLockTimeoutMinutes:
          appLockTimeoutMinutes ?? this.appLockTimeoutMinutes,
      gpsTrackingEnabled: gpsTrackingEnabled ?? this.gpsTrackingEnabled,
      npaEnabled: npaEnabled ?? this.npaEnabled,
      kycEnabled: kycEnabled ?? this.kycEnabled,
      kycMethod: kycMethod ?? this.kycMethod,
      phoneCountryCode: phoneCountryCode ?? this.phoneCountryCode,
      bureauEnabled: bureauEnabled ?? this.bureauEnabled,
      premiumAccountingEnabled:
          premiumAccountingEnabled ?? this.premiumAccountingEnabled,
      whatsappSmsEnabled: whatsappSmsEnabled ?? this.whatsappSmsEnabled,
      foreclosureEnabled: foreclosureEnabled ?? this.foreclosureEnabled,
      nachEnabled: nachEnabled ?? this.nachEnabled,
      bypassLoanApproval: bypassLoanApproval ?? this.bypassLoanApproval,
      bulletTermEnabled: bulletTermEnabled ?? this.bulletTermEnabled,
      interestOnlyEnabled: interestOnlyEnabled ?? this.interestOnlyEnabled,
      receiptPdfAllowed: receiptPdfAllowed ?? this.receiptPdfAllowed,
    );
  }

  factory User.fromJson(Map<String, dynamic> json) {
    return User(
      id: json['id'] as String,
      name: json['name'] as String,
      phone: json['phone'] as String,
      email: json['email'] as String?,
      username: json['username'] as String,
      role: UserRole.fromJson(json['role'] as String),
      branchId: json['branchId'] as String?,
      appType: json['appType'] as String,
      status: json['status'] as String,
      totpEnabled: (json['totpEnabled'] as bool?) ?? false,
      enabledModules:
          (json['enabledModules'] as List<dynamic>? ?? const <dynamic>[])
              .map((dynamic e) => e as String)
              .toList(growable: false),
      verticals:
          (json['verticals'] as List<dynamic>? ?? const <dynamic>[])
              .map((dynamic e) => e.toString())
              .toList(growable: false),
      tenantSlug: json['tenantSlug'] as String?,
      edition: json['edition'] as String?,
      productName: json['productName'] as String?,
      biometricLockRequired: (json['biometricLockRequired'] as bool?) ?? false,
      appLockTimeoutMinutes: (json['appLockTimeoutMinutes'] as num?)?.toInt() ?? 1,
      gpsTrackingEnabled: (json['gpsTrackingEnabled'] as bool?) ?? false,
      npaEnabled: (json['npaEnabled'] as bool?) ?? false,
      kycEnabled: (json['kycEnabled'] as bool?) ?? false,
      kycMethod: (json['kycMethod'] as String?) ?? 'manual_upload',
      phoneCountryCode: (json['phoneCountryCode'] as String?) ?? '91',
      bureauEnabled: (json['bureauEnabled'] as bool?) ?? false,
      premiumAccountingEnabled:
          (json['premiumAccountingEnabled'] as bool?) ?? false,
      whatsappSmsEnabled: (json['whatsappSmsEnabled'] as bool?) ?? false,
      foreclosureEnabled: (json['foreclosureEnabled'] as bool?) ?? false,
      nachEnabled: (json['nachEnabled'] as bool?) ?? false,
      bulletTermEnabled: json['bulletTermEnabled'] == true,
      interestOnlyEnabled: json['interestOnlyEnabled'] == true,
      receiptPdfAllowed: json['receiptPdfAllowed'] == true,
      bypassLoanApproval: (json['bypassLoanApproval'] as bool?) ??
          (json['role'] != 'agent'),
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'name': name,
        'phone': phone,
        'email': email,
        'username': username,
        'role': role.toJson(),
        'branchId': branchId,
        'appType': appType,
        'status': status,
        'totpEnabled': totpEnabled,
        'enabledModules': enabledModules,
        'verticals': verticals,
        'tenantSlug': tenantSlug,
        if (edition != null) 'edition': edition,
        if (productName != null) 'productName': productName,
        'biometricLockRequired': biometricLockRequired,
        'appLockTimeoutMinutes': appLockTimeoutMinutes,
        'gpsTrackingEnabled': gpsTrackingEnabled,
        'npaEnabled': npaEnabled,
        'kycEnabled': kycEnabled,
        'kycMethod': kycMethod,
        'phoneCountryCode': phoneCountryCode,
        'bureauEnabled': bureauEnabled,
        'bypassLoanApproval': bypassLoanApproval,
        'bulletTermEnabled': bulletTermEnabled,
        'interestOnlyEnabled': interestOnlyEnabled,
        'receiptPdfAllowed': receiptPdfAllowed,
        'premiumAccountingEnabled': premiumAccountingEnabled,
        'whatsappSmsEnabled': whatsappSmsEnabled,
        'foreclosureEnabled': foreclosureEnabled,
        'nachEnabled': nachEnabled,
      };
}
