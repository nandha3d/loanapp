import 'package:zolofund/features/billing/widgets/plan_upgrade_sheet.dart';
import 'dart:io';

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:zolofund/core/auth/auth_controller.dart';
import 'package:zolofund/core/config/release_flags.dart';
import 'package:zolofund/features/auth/vertical_unavailable_screen.dart';
import 'package:zolofund/data/models/customer.dart';
import 'package:zolofund/data/models/loan.dart';
import 'package:zolofund/data/models/user.dart';
import 'package:zolofund/features/accounting/accounting_screen.dart';
import 'package:zolofund/features/accounting/bank_reconciliation_screen.dart';
import 'package:zolofund/features/analytics/analytics_screen.dart';
import 'package:zolofund/features/approvals/approvals_screen.dart';
import 'package:zolofund/features/auth/biometric_lock_screen.dart';
import 'package:zolofund/features/admin/tracking/agent_tracking_screen.dart';
import 'package:zolofund/features/auth/forgot_password_screen.dart';
import 'package:zolofund/features/auth/login_screen.dart';
import 'package:zolofund/features/auth/registration_screen.dart';
import 'package:zolofund/features/auth/splash_screen.dart';
import 'package:zolofund/features/auth/totp_screen.dart';
import 'package:zolofund/features/chits/chits_screen.dart';
import 'package:zolofund/features/chits/chit_detail_screen.dart';
import 'package:zolofund/features/chits/chit_form_screen.dart';
import 'package:zolofund/features/chits/chit_offline_queue_screen.dart';
import 'package:zolofund/features/borrower/borrower_login_screen.dart';
import 'package:zolofund/features/borrower/borrower_dashboard_screen.dart';
import 'package:zolofund/features/borrower/borrower_pay_screen.dart';
import 'package:zolofund/features/collection/collection_screen.dart';
import 'package:zolofund/features/collection/collection_runs_screen.dart';
import 'package:zolofund/features/collection/run_sheet_screen.dart';
import 'package:zolofund/features/settings/payment_gateway_screen.dart';
import 'package:zolofund/features/settings/branding_settings_screen.dart';
import 'package:zolofund/features/settings/integrations_settings_screen.dart';
import 'package:zolofund/features/settings/security_settings_screen.dart';
import 'package:zolofund/features/settings/settings_detail_screen.dart';
import 'package:zolofund/features/customers/customer_detail_screen.dart';
import 'package:zolofund/features/customers/customers_screen.dart';
import 'package:zolofund/features/customers/new_customer_screen.dart';
import 'package:zolofund/data/repositories/dashboard_repository.dart';
import 'package:zolofund/data/repositories/customer_repository.dart';
import 'package:zolofund/features/dashboard/dashboard_screen.dart';
import 'package:zolofund/features/loans/edit_loan_screen.dart';
import 'package:zolofund/features/loans/gold_reports_screen.dart';
import 'package:zolofund/features/loans/gold_master_screen.dart';
import 'package:zolofund/features/loans/nach_review.dart';
import 'package:zolofund/features/loans/loan_detail_screen.dart';
import 'package:zolofund/features/loans/loans_screen.dart';
import 'package:zolofund/features/loans/new_loan_screen.dart';
import 'package:zolofund/features/loans/route_customers_screen.dart';
import 'package:zolofund/features/more/more_screen.dart';
import 'package:zolofund/features/notifications/notifications_screen.dart';
import 'package:zolofund/features/npa/npa_screen.dart';
import 'package:zolofund/features/penalties/penalties_screen.dart';
import 'package:zolofund/features/profile/superadmin_profile_screen.dart';
import 'package:zolofund/features/profile/account_profile_screen.dart';
import 'package:zolofund/features/reports/reports_screen.dart';
import 'package:zolofund/features/wallet/wallet_screen.dart';
import 'package:zolofund/features/settings/settings_screen.dart';
import 'package:zolofund/features/vehicles/vehicles_screen.dart';
import 'package:zolofund/features/vehicles/auto_office_screen.dart';
import 'package:zolofund/features/vehicles/vehicle_detail_screen.dart';
import 'package:zolofund/features/vehicles/new_vehicle_screen.dart';
import 'package:zolofund/features/kyc/kyc_review_screen.dart';
import 'package:zolofund/features/settings/system_settings_screen.dart';
import 'package:zolofund/features/settings/penalty_settings_screen.dart';
import 'package:zolofund/features/settings/payment_settings_screen.dart';
import 'package:zolofund/features/settings/notification_settings_screen.dart';
import 'package:zolofund/features/admin/developer_admin_screen.dart';
import 'package:zolofund/features/admin/portal_screen.dart';
import 'package:zolofund/features/admin/team_management_screen.dart';
import 'package:zolofund/features/admin/branch_management_screen.dart';
import 'package:zolofund/features/admin/branch_setup_screen.dart';
import 'package:zolofund/features/admin/tenant_billing_screen.dart';
import 'package:zolofund/features/admin/pricing_catalog_screen.dart';
import 'package:zolofund/features/admin/affiliate_admin_screen.dart';
import 'package:zolofund/features/admin/affiliate_partner_screen.dart';
import 'package:zolofund/features/admin/admin_requests_screen.dart';

/// Module keys — server returns these in `User.enabledModules` (spec §5).
class ModuleKey {
  ModuleKey._();
  static const dashboard = 'dashboard';
  static const customers = 'customers';
  static const loans = 'loans';
  static const collection = 'collection';
  static const penalties = 'penalties';
  static const approvals = 'approvals';
  static const analytics = 'analytics';
  static const chits = 'chits';
  static const reports = 'reports';
  static const vehicles = 'vehicles';
  static const notifications = 'notifications';
  static const accounting = 'accounting';
  static const settings = 'settings';
}

final splashReadyProvider = StateProvider<bool>((ref) {
  if (!kIsWeb && Platform.environment.containsKey('FLUTTER_TEST')) {
    return true;
  }
  return false;
});

final rootNavigatorKey = GlobalKey<NavigatorState>();

final appRouterProvider = Provider<GoRouter>((ref) {
  return GoRouter(
    navigatorKey: rootNavigatorKey,
    // Start at the branded splash so the role-based entry redirect always runs
    // on cold start (admins/superadmins → /portal, agents → /dashboard,
    // developer → /admin). Starting directly at /dashboard skipped that
    // redirect, stranding admins on the lending dashboard instead of the portal.
    initialLocation: '/splash',
    refreshListenable: _AuthListenable(ref),
    redirect: (context, state) {
      // NOT-01: notification / FCM links use web paths (/microlending/loans/X,
      // /route-tracker); map them onto the mobile routes first.
      final webMapped = mobilePathForWebLink(state.uri);
      if (webMapped != null) return webMapped;
      final loc = state.matchedLocation;
      final auth = ref.read(authControllerProvider);
      final stage = auth.stage;
      final splashReady = ref.read(splashReadyProvider);

      // Session bootstrap or branded splash in progress
      if (!splashReady || stage == AuthStage.unknown) {
        return loc == '/splash' ? null : '/splash';
      }

      final atLogin = loc == '/login';
      final atRegister = loc == '/register';
      final atBorrower = loc.startsWith('/borrower');
      final atTotp = loc == '/2fa';
      final atLock = loc == '/lock';
      final atSplash = loc == '/splash';

      if (stage == AuthStage.unauthenticated) {
        if ((atRegister || atBorrower) && !kPlayRelease) return null;
        return atLogin ? null : '/login';
      }
      if (stage == AuthStage.pendingTotp) {
        return atTotp ? null : '/2fa';
      }
      if (stage == AuthStage.locked) {
        return atLock ? null : '/lock';
      }
      // Authenticated redirect.
      final user = auth.user;
      if (user != null) {
        if (user.role != UserRole.developer &&
            !AppType.isSupported(user.appType)) {
          if (user.role == UserRole.agent) {
            return loc == '/unavailable' || loc == '/profile' ? null : '/unavailable';
          }
          return loc == '/portal' || loc == '/profile' ? null : '/portal';
        }
        if (!kChitApp && (loc == '/chits' || loc.startsWith('/chits/'))) {
          return user.role == UserRole.agent ? '/dashboard' : '/portal';
        }
        if (atLogin ||
            atRegister ||
            atTotp ||
            atLock ||
            atSplash ||
            loc == '/') {
          if (user.role == UserRole.developer) return '/admin';
          if (user.role == UserRole.superadmin || user.role == UserRole.admin) {
            return '/portal';
          }
          return '/dashboard';
        }
        // Redirect developer from dashboard to admin
        if (loc == '/dashboard' && user.role == UserRole.developer) {
          return '/admin';
        }
        // Module-level guard.
        final blocked = _moduleBlocked(loc, user);
        if (blocked) {
          if (user.role == UserRole.developer) return '/admin';
          if (user.role == UserRole.superadmin || user.role == UserRole.admin) {
            return '/portal';
          }
          return '/dashboard';
        }
      }
      return null;
    },
    routes: [
      GoRoute(path: '/login', builder: (_, __) => const LoginScreen()),
      GoRoute(
        path: '/unavailable',
        builder: (_, __) => const VerticalUnavailableScreen(),
      ),
      GoRoute(
        path: '/forgot-password',
        builder: (_, __) => const ForgotPasswordScreen(),
      ),
      GoRoute(
        path: '/register',
        builder: (_, state) {
          final googleEmail = state.uri.queryParameters['googleEmail'];
          final googleName = state.uri.queryParameters['googleName'];
          final googleId = state.uri.queryParameters['googleId'];
          final googleIdToken = state.uri.queryParameters['googleIdToken'];
          final whatsappPhone = state.uri.queryParameters['whatsappPhone'];
          final whatsappToken = state.uri.queryParameters['whatsappToken'];
          final referralCode = state.uri.queryParameters['ref'] ??
              state.uri.queryParameters['referralCode'];
          return RegistrationScreen(
            googleEmail: googleEmail,
            googleName: googleName,
            googleId: googleId,
            googleIdToken: googleIdToken,
            whatsappPhone: whatsappPhone,
            whatsappToken: whatsappToken,
            referralCode: referralCode,
          );
        },
      ),
      GoRoute(path: '/2fa', builder: (_, __) => const TotpScreen()),
      GoRoute(path: '/splash', builder: (_, __) => const SplashScreen()),
      GoRoute(path: '/lock', builder: (_, __) => const BiometricLockScreen()),
      GoRoute(path: '/dashboard', builder: (_, __) => const DashboardScreen()),
      GoRoute(
        path: '/nach-review',
        builder: (_, state) => PlanGate(feature: 'nach', child: NachReview(cursor: state.uri.queryParameters['cursor'])),
      ),
      GoRoute(
        path: '/gold-settings',
        builder: (_, __) => const GoldMasterScreen(),
      ),
      GoRoute(
        path: '/gold-reports',
        builder: (_, __) => const GoldReportsScreen(),
      ),
      GoRoute(path: '/admin', builder: (_, __) => const DeveloperAdminScreen()),
      GoRoute(
        path: '/profile',
        builder: (_, __) {
          final user = ref.read(authControllerProvider).user;
          if (user?.role == UserRole.superadmin) {
            return const SuperadminProfileScreen();
          }
          return const AccountProfileScreen();
        },
      ),
      GoRoute(path: '/portal', builder: (_, __) => const PortalScreen()),
      GoRoute(
        path: '/admin/team',
        builder: (_, __) => const TeamManagementScreen(),
      ),
      GoRoute(
        path: '/admin/users',
        builder: (_, __) => const TeamManagementScreen(isSuperadmin: true),
      ),
      GoRoute(
        path: '/admin/branches',
        builder: (_, __) => const BranchManagementScreen(),
      ),
      GoRoute(
        path: '/admin/billing',
        builder: (_, __) => const TenantBillingScreen(),
      ),
      GoRoute(
        path: '/portal/billing',
        builder: (_, __) => const TenantBillingScreen(),
      ),
      GoRoute(
        path: '/microlending/subscription',
        builder: (_, state) => TenantBillingScreen(
          isSubscriptionOnly: true,
          highlightFeature: state.uri.queryParameters['feature'],
        ),
      ),
      GoRoute(
        path: '/admin/billing/pricing',
        builder: (_, __) => const PricingCatalogScreen(),
      ),
      GoRoute(
        path: '/admin/affiliates',
        builder: (_, __) => const AffiliateAdminScreen(),
      ),
      GoRoute(
        path: '/admin/module-requests',
        builder: (_, __) => const AdminRequestsScreen(canReview: true),
      ),
      GoRoute(
        path: '/microlending/affiliate',
        builder: (_, __) => const AffiliatePartnerScreen(),
      ),
      // Superadmin creates branches directly, within the plan's limit. The
      // retired branch-request path redirects here for old links.
      GoRoute(
        path: '/microlending/branches',
        builder: (_, __) => const BranchSetupScreen(),
      ),
      GoRoute(
        path: '/microlending/branch-requests',
        redirect: (_, __) => '/microlending/branches',
      ),
      GoRoute(
        path: '/customers',
        builder: (_, __) => const CustomersScreen(),
        routes: [
          GoRoute(
            path: 'new',
            builder: (_, state) {
              final returnTo = state.uri.queryParameters['returnTo'];
              return NewCustomerScreen(returnTo: returnTo);
            },
          ),
          GoRoute(
            path: ':id',
            builder: (_, state) =>
                CustomerDetailScreen(id: state.pathParameters['id']!),
            routes: [
              GoRoute(
                path: 'edit',
                builder: (_, state) => NewCustomerScreen(
                  editCustomer: state.extra as Customer?,
                ),
              ),
            ],
          ),
        ],
      ),
      GoRoute(
        path: '/loans',
        builder: (_, __) => const LoansScreen(),
        routes: [
          GoRoute(
            path: 'new',
            builder: (_, state) => NewLoanScreen(
              initialCustomer:
                  state.extra is Customer ? state.extra as Customer : null,
            ),
          ),
          // Auto Finance route/area manager — accounts grouped by beat.
          GoRoute(
            path: 'routes',
            builder: (_, __) => const RouteCustomersScreen(),
          ),
          GoRoute(
            path: ':id',
            builder: (_, state) =>
                LoanDetailScreen(id: state.pathParameters['id']!),
            routes: [
              GoRoute(
                path: 'edit',
                builder: (_, state) => EditLoanScreen(
                  loan: state.extra as Loan,
                ),
              ),
            ],
          ),
        ],
      ),
      GoRoute(
        path: '/collection',
        builder: (_, state) {
          final user = ref.read(authControllerProvider).user;
          if (AppType.userIsChit(user)) return const ChitsScreen();
          final freq = state.uri.queryParameters['frequency'];
          return CollectionScreen(initialFrequency: freq);
        },
        routes: [
          GoRoute(
            path: 'runs',
            builder: (_, __) => const CollectionRunsScreen(),
          ),
          GoRoute(
            path: 'runs/:id',
            builder: (_, state) =>
                RunSheetScreen(runId: state.pathParameters['id'] ?? ''),
          ),
        ],
      ),
      GoRoute(path: '/penalties', builder: (_, __) => const PenaltiesScreen()),
      GoRoute(
        path: '/wallet',
        builder: (_, s) => WalletScreen(
            prefill: WalletPrefill.fromQuery(s.uri.queryParameters)),
      ),
      GoRoute(
        path: '/approvals',
        builder: (_, state) => ApprovalsScreen(
          initialId: state.uri.queryParameters['id'],
          initialAction: state.uri.queryParameters['action'],
        ),
      ),
      GoRoute(path: '/kyc-review', builder: (_, __) => const PlanGate(feature: 'kyc', child: KycReviewScreen())),
      GoRoute(path: '/analytics', builder: (_, __) => const AnalyticsScreen()),
      GoRoute(
        path: '/chits',
        builder: (_, __) => const ChitsScreen(),
        routes: [
          GoRoute(
            path: 'new',
            builder: (_, __) => const ChitGroupFormScreen(),
          ),
          GoRoute(
            path: 'offline-queue',
            builder: (_, __) => const ChitOfflineQueueScreen(),
          ),
          GoRoute(
            path: ':id',
            builder: (_, state) =>
                ChitDetailScreen(id: state.pathParameters['id']!),
            routes: [
              GoRoute(
                path: 'edit',
                builder: (_, state) => ChitGroupFormScreen(
                  editData: state.extra as Map<String, dynamic>?,
                ),
              ),
            ],
          ),
        ],
      ),
      GoRoute(
        path: '/borrower/login',
        builder: (_, __) => const BorrowerLoginScreen(),
      ),
      GoRoute(
        path: '/borrower/dashboard',
        builder: (_, __) => const BorrowerDashboardScreen(),
      ),
      GoRoute(
        path: '/borrower/pay',
        builder: (_, __) => const BorrowerPayScreen(),
      ),
      GoRoute(path: '/npa', builder: (_, __) => const PlanGate(feature: 'npa', child: NpaScreen())),
      GoRoute(
        path: '/accounting',
        builder: (_, __) => const AccountingScreen(),
      ),
      GoRoute(
        path: '/accounting/bank-rec',
        builder: (_, __) => const PlanGate(feature: 'premium_accounting', child: BankReconciliationScreen()),
      ),
      GoRoute(
        path: '/settings',
        builder: (_, __) => const SettingsScreen(),
        routes: [
          GoRoute(
            path: 'system',
            builder: (_, __) => const SystemSettingsScreen(),
          ),
          GoRoute(
            path: 'penalty',
            builder: (_, __) => const PenaltySettingsScreen(),
          ),
          GoRoute(
            path: 'payment',
            builder: (_, __) => const PaymentSettingsScreen(),
          ),
          GoRoute(
            path: 'payment-gateway',
            builder: (_, __) => const PaymentGatewayScreen(),
          ),
          GoRoute(
            path: 'integrations',
            builder: (_, __) => const IntegrationsSettingsScreen(),
          ),
          GoRoute(
            path: 'notifications',
            builder: (_, __) => const NotificationSettingsScreen(),
          ),
          GoRoute(
            path: 'packages',
            builder: (_, __) => const SettingsDetailScreen(
              title: 'Loan Packages',
              type: 'packages',
            ),
          ),
          GoRoute(
            path: 'bureau',
            builder: (_, __) => const PlanGate(feature: 'bureau', child: SettingsDetailScreen(
              title: 'Bureau Configuration',
              type: 'bureau',
            )),
          ),
          GoRoute(
            path: 'npa',
            builder: (_, __) =>
                const PlanGate(feature: 'npa', child: SettingsDetailScreen(title: 'NPA Settings', type: 'npa')),
          ),
          GoRoute(
            path: 'security',
            builder: (_, __) => const SecuritySettingsScreen(),
          ),
          GoRoute(
            path: 'branding',
            builder: (_, __) => const BrandingSettingsScreen(),
          ),
        ],
      ),
      GoRoute(path: '/more', builder: (_, __) => const MoreScreen()),
      GoRoute(
        path: '/tracking',
        builder: (_, __) => const PlanGate(feature: 'gps_tracking', child: AgentTrackingScreen()),
      ),
      GoRoute(
        path: '/admin/tracking',
        redirect: (_, __) => '/tracking',
      ),
      GoRoute(path: '/reports', builder: (_, __) => const ReportsScreen()),
      GoRoute(
        path: '/notifications',
        builder: (_, __) => const NotificationsScreen(),
      ),
      GoRoute(
        path: '/vehicles',
        builder: (_, __) => const VehiclesScreen(),
        routes: [
          GoRoute(path: 'new', builder: (_, __) => const NewVehicleScreen()),
          GoRoute(path: 'office', builder: (_, __) => const AutoOfficeScreen()),
          GoRoute(
            path: ':id',
            builder: (_, state) =>
                VehicleDetailScreen(id: state.pathParameters['id']!),
          ),
        ],
      ),
    ],
    errorBuilder: (_, __) =>
        const Scaffold(body: Center(child: Text('Route not found'))),
  );
});

bool _moduleBlocked(String location, User user) {
  if (location == '/nach-review') {
    return !user.nachEnabled || AppType.userIsChit(user) || user.role == UserRole.agent;
  }
  if (location.startsWith('/vehicles') && user.appType != AppType.autofinance) {
    return true;
  }
  if ((location == '/gold-reports' || location == '/gold-settings') &&
      (user.appType != AppType.goldloan || user.role == UserRole.agent)) {
    return true;
  }
  if (AppType.userIsChit(user)) {
    const blockedForChits = [
      '/loans',
      '/wallet',
      '/penalties',
      '/npa',
      '/vehicles',
      '/gold-reports',
      '/collection/runs',
      '/tracking',
      '/admin/tracking',
      '/approvals',
      '/analytics',
      '/settings/penalty',
      '/settings/packages',
      '/settings/bureau',
      '/settings/npa',
    ];
    if (blockedForChits
        .any((p) => location == p || location.startsWith('$p/'))) {
      return true;
    }
    if (location.startsWith('/chits')) {
      return false;
    }
  }

  // First, check administrative / developer routes.
  // /admin (root developer dashboard)
  if (location == '/admin') {
    return user.role != UserRole.developer;
  }

  // /admin/team (team management)
  if (location == '/admin/team') {
    return user.role != UserRole.admin &&
        user.role != UserRole.superadmin &&
        user.role != UserRole.developer;
  }

  // /admin/users (user management)
  if (location == '/admin/users') {
    return user.role != UserRole.superadmin && user.role != UserRole.developer;
  }

  // /admin/branches (branch management)
  if (location == '/admin/branches') {
    return user.role != UserRole.superadmin && user.role != UserRole.developer;
  }

  // /admin/billing and subroutes (developer billing/pricing)
  if (location.startsWith('/admin/billing')) {
    return user.role != UserRole.developer;
  }

  // /admin/affiliates (developer affiliates)
  if (location == '/admin/affiliates') {
    return user.role != UserRole.developer;
  }

  // /admin/module-requests (developer review)
  if (location == '/admin/module-requests') {
    return user.role != UserRole.developer;
  }

  // /portal (app selector/hub)
  if (location == '/portal') {
    return user.role != UserRole.superadmin && user.role != UserRole.admin;
  }

  // /profile — superadmin gets the richer account/subscription/security
  // screen; every other authenticated role gets the generic account
  // profile (see the GoRoute builder below). No role block here.

  // /portal/billing
  if (location == '/portal/billing') {
    return user.role != UserRole.superadmin &&
        user.role != UserRole.admin &&
        user.role != UserRole.developer;
  }

  // /microlending/subscription
  if (location == '/microlending/subscription') {
    return user.role != UserRole.superadmin &&
        user.role != UserRole.admin &&
        user.role != UserRole.developer;
  }

  // /microlending/affiliate
  if (location == '/microlending/affiliate') {
    return user.role != UserRole.superadmin;
  }

  // /microlending/branches (and the retired /microlending/branch-requests)
  if (location.startsWith('/microlending/branch-requests') ||
      location.startsWith('/microlending/branches')) {
    return user.role != UserRole.superadmin;
  }

  if (location.startsWith('/npa')) {
    return user.role != UserRole.admin &&
        user.role != UserRole.superadmin &&
        user.role != UserRole.developer;
  }

  // /settings/system mirrors the developer-only web system tab.
  if (location == '/settings/system') {
    return user.role != UserRole.developer;
  }

  // Branding & documents is the business owner's call, not an admin's.
  if (location == '/settings/branding') {
    return user.role != UserRole.superadmin && user.role != UserRole.developer;
  }

  // Privileged roles always have full access to business modules.
  if (user.role == UserRole.admin ||
      user.role == UserRole.superadmin ||
      user.role == UserRole.developer) {
    return false;
  }
  String? required;
  // APR-01: agents open Approvals to follow their own requests (read-only).
  if (location.startsWith('/approvals')) return false;
  if (location.startsWith('/analytics')) required = ModuleKey.analytics;
  if (location.startsWith('/chits')) required = ModuleKey.chits;
  if (location.startsWith('/accounting')) required = ModuleKey.accounting;
  if (location.startsWith('/settings')) required = ModuleKey.settings;
  if (location.startsWith('/reports')) required = ModuleKey.reports;
  if (location.startsWith('/vehicles')) required = ModuleKey.vehicles;
  if (required == null) return false;

  if (user.enabledModules.isNotEmpty) {
    return !user.hasModule(required);
  }
  // Fallback RBAC when server omits the list.
  switch (required) {
    case ModuleKey.analytics:
    case ModuleKey.settings:
      return user.role == UserRole.agent;
    default:
      return false;
  }
}

class _AuthListenable extends ChangeNotifier {
  _AuthListenable(this._ref) {
    _ref.listen<AuthState>(
      authControllerProvider,
      (prev, next) {
        // The main list/dashboard providers are cached (no autoDispose) for
        // instant navigation. Clear them when the session ends so the next
        // user never sees the previous user's cached data.
        if (prev?.stage == AuthStage.authenticated &&
            next.stage != AuthStage.authenticated) {
          _ref.invalidate(dashboardSummaryProvider);
          _ref.invalidate(customerListProvider);
          _ref.invalidate(loansProvider);
          _ref.invalidate(collectionDashboardProvider);
        }
        notifyListeners();
      },
    );
    _ref.listen<bool>(
      splashReadyProvider,
      (_, __) => notifyListeners(),
    );
  }
  final Ref _ref;
}

/// NOT-01: maps a web link onto the mobile route table, or null when [uri]
/// is already a mobile path. Web staff URLs are module-prefixed
/// (`/microlending/loans/X`); the explicit `/microlending/...` mobile routes
/// are kept; `/route-tracker` is `/tracking` on mobile.
String? mobilePathForWebLink(Uri uri) {
  const explicitMobile = [
    '/microlending/subscription',
    '/microlending/affiliate',
    '/microlending/branch-requests',
    '/microlending/branches',
  ];
  final path = uri.path;
  if (explicitMobile.any((p) => path == p || path.startsWith('$p/')))
    return null;
  var segments = uri.pathSegments.where((s) => s.isNotEmpty).toList();
  var changed = false;
  if (segments.isNotEmpty && AppType.all.contains(segments.first)) {
    segments = segments.sublist(1);
    changed = true;
  }
  if (segments.isNotEmpty && segments.first == 'route-tracker') {
    segments = ['tracking', ...segments.sublist(1)];
    changed = true;
  }
  if (!changed) return null;
  final mapped = '/${segments.join('/')}';
  return uri.hasQuery ? '$mapped?${uri.query}' : mapped;
}
