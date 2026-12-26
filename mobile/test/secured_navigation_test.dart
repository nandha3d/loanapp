import 'package:zolofund/features/dashboard/widgets/gps_plan_preview.dart';
import 'package:zolofund/core/l10n/customer_error.dart';
import 'package:zolofund/core/network/api_exception.dart';
import 'package:zolofund/features/billing/widgets/plan_upgrade_sheet.dart';
import 'package:zolofund/features/admin/workspace_identity.dart';
import 'package:zolofund/features/admin/team_management_screen.dart';
import 'package:dio/dio.dart';
import 'package:zolofund/core/network/dio_client.dart';
import 'package:zolofund/features/admin/portal_screen.dart';
import 'package:zolofund/data/services/notifications_service.dart';
import 'package:go_router/go_router.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/intl.dart';
import 'package:zolofund/core/auth/auth_controller.dart';
import 'package:zolofund/core/currency/currency_controller.dart';
import 'package:zolofund/core/l10n/app_strings.dart';
import 'package:zolofund/core/l10n/language_controller.dart';

import 'package:zolofund/features/dashboard/widgets/dashboard_gps_widget.dart';
import 'package:zolofund/features/dashboard/widgets/secured_overview.dart';
import 'package:zolofund/features/dashboard/dashboard_screen.dart';
import 'package:zolofund/features/admin/branch_setup_screen.dart';
import 'package:zolofund/data/models/user.dart';
import 'package:zolofund/data/models/dashboard_summary.dart';
import 'package:zolofund/data/repositories/dashboard_repository.dart';
import 'package:zolofund/data/services/mobile_parity.dart';
import 'package:zolofund/shared/widgets/bottom_nav.dart';

class _Auth extends StateNotifier<AuthState> implements AuthController {
  _Auth(String module, {UserRole role = UserRole.admin, bool gps = false})
      : super(AuthState(
            stage: AuthStage.authenticated,
            user: User(
                id: '1',
                name: 'Manager',
                phone: '',
                gpsTrackingEnabled: gps,
                username: 'manager',
                role: role,
                appType: module,
                status: 'active',
                totpEnabled: false,
                enabledModules: [module],),),);
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _Lang extends StateNotifier<AppLang> implements LanguageController {
  _Lang() : super(AppLang.en);
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

void main() {
  test('customer messages distinguish access, plans and network failures', () {
    final locked = ApiException('GPS tracking not enabled', statusCode: 403);
    expect(isPlanDenial(locked), isTrue);
    expect(isPlanDenial(ApiException('Forbidden', statusCode: 403)), isFalse);
    for (final lang in AppLang.values) {
      for (final item in {401:'auth',403:'permission',404:'missing',
        408:'timeout',409:'conflict',429:'limit',500:'server'}.entries) {
        expect(describeFailure(ApiException('Request failed', statusCode: item.key), lang),
            kStrings['feedback.${item.value}']![lang.code]);
      }
      expect(describeFailure(locked, lang), kStrings['plan.upgrade_body_staff']![lang.code]);
      expect(describeFailure(ApiException('PrismaException: private', statusCode: 500),lang),
          isNot(contains('private')));
      expect(describeFailure(DioException(requestOptions: RequestOptions(path:'/'),
          type:DioExceptionType.connectionError),lang),kStrings['feedback.offline']![lang.code]);
    }
    expect(describeFailure(ApiException('Enter a valid phone number', statusCode: 422),
        AppLang.en), 'Enter a valid phone number');
  });

  for (final role in [UserRole.superadmin, UserRole.agent]) {
    testWidgets('GPS upgrade guidance for ${role.name}', (tester) async {
      await tester.pumpWidget(ProviderScope(overrides: [
        authControllerProvider.overrideWith((_) => _Auth(AppType.goldloan, role: role)),
        languageProvider.overrideWith((_) => _Lang()),
        menuBillingProvider.overrideWith((_) async {
          expect(role, UserRole.superadmin);
          return <String,dynamic>{'planName':'Basic'};
        }),
      ], child: MaterialApp(home: Scaffold(body: Consumer(
        builder: (context, ref, _) => TextButton(
          onPressed: () => showPlanUpgradeSheet(context, ref, featureKey: 'gps_tracking'),
          child: const Text('GPS'),
        ),
      )))));
      await tester.tap(find.text('GPS'));
      await tester.pumpAndSettle();
      if (role == UserRole.superadmin) {
        expect(find.textContaining('Your Basic plan'),findsOneWidget);
        expect(find.text(kStrings['plan.upgrade_view_plans']!['en']!),findsOneWidget);
      } else {
        expect(find.textContaining('Ask your account owner'),findsOneWidget);
        expect(find.text(kStrings['plan.upgrade_view_plans']!['en']!),findsNothing);
      }
      expect(tester.takeException(),isNull);
    });
  }

  testWidgets('missing billing details do not invent a plan', (tester) async {
    await tester.pumpWidget(ProviderScope(overrides: [
      authControllerProvider.overrideWith((_) => _Auth(AppType.autofinance, role: UserRole.superadmin)),
      languageProvider.overrideWith((_) => _Lang()),
      menuBillingProvider.overrideWith((_) async => throw ApiException('offline')),
    ], child: MaterialApp(home: Scaffold(body: Consumer(
      builder: (context, ref, _) => TextButton(
        onPressed: () => showPlanUpgradeSheet(context, ref, featureKey: 'kyc'),
        child: const Text('Open'),
      ),
    )))));
    await tester.tap(find.text('Open'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Basic'), findsNothing);
    expect(find.text(kStrings['sub.upgrade_hint']!['en']!), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('locked features never build protected content', (tester) async {
    for (final key in ['gps_tracking','kyc','npa','bureau','nach','premium_accounting',
        'whatsapp_sms','receipt_pdf','foreclosure']) {
      await tester.pumpWidget(ProviderScope(overrides: [
        authControllerProvider.overrideWith((_) => _Auth(AppType.goldloan)),
        languageProvider.overrideWith((_) => _Lang()),
      ], child: MaterialApp(home: PlanGate(feature: key, child: Builder(
        builder: (_) => throw StateError('Protected view mounted: $key'),
      )))));
      expect(find.byType(LockedFeature), findsOneWidget);
      expect(tester.takeException(), isNull);
    }
  });

  testWidgets('enabled GPS opens the protected content', (tester) async {
    await tester.pumpWidget(ProviderScope(overrides: [
      authControllerProvider.overrideWith((_) => _Auth(AppType.autofinance, gps: true)),
      languageProvider.overrideWith((_) => _Lang()),
    ], child: const MaterialApp(home: PlanGate(feature: 'gps_tracking', child: Text('Map content')))));
    expect(find.text('Map content'), findsOneWidget);
    expect(find.byType(LockedFeature), findsNothing);
  });

  testWidgets('locked GPS does not request map pins', (tester) async {
    var requests = 0;
    var details = 0;
    await tester.pumpWidget(ProviderScope(overrides: [
      authControllerProvider.overrideWith((_) => _Auth(AppType.goldloan)),
      languageProvider.overrideWith((_) => _Lang()),
      mapPinsProvider.overrideWith((_) async { requests++; return <MapPin>[]; }),
    ], child: MaterialApp(home: Scaffold(body: DashboardGpsWidget(
        isSubscribed: false, onTapSubscribe: () { details++; })))));
    await tester.pump();
    expect(find.byType(GpsPlanPreview), findsOneWidget);
    expect(find.descendant(of: find.byType(GpsPlanPreview), matching: find.byType(ImageFiltered)), findsOneWidget);
    await tester.tap(find.text('View plans'));
    await tester.pump();
    expect(details, 1);
    await tester.tap(find.byTooltip('Close'));
    await tester.pumpAndSettle();
    expect(find.byType(GpsPlanPreview), findsNothing);
    expect(details, 1);
    expect(requests, 0);
  });

  testWidgets('paid menu shows catalog name and only owner can edit logo',(tester) async {
    final dio=Dio()..interceptors.add(InterceptorsWrapper(onRequest:(options,handler){
      handler.resolve(Response(requestOptions:options,data:<String,dynamic>{'data':<String,dynamic>{}}));
    }));
    await tester.pumpWidget(ProviderScope(overrides:[
      authControllerProvider.overrideWith((_)=>_Auth(AppType.goldloan)),
      languageProvider.overrideWith((_)=>_Lang()),
      dioProvider.overrideWithValue(dio),
      menuBillingProvider.overrideWith((_) async => <String,dynamic>{
        'subscription':{'plan':'pro','status':'active'},'planName':'Business Plus','inTrial':false,
      }),
    ],child:const MaterialApp(home:Scaffold(body:Column(children:[PortalLogo(),MenuPlan()])))));
    await tester.pumpAndSettle();
    expect(find.text('Business Plus'),findsOneWidget);
    expect(find.text('Upgrade'),findsNothing);
    expect(find.byTooltip('Change portal logo'),findsNothing);
  });

  testWidgets('superadmin assigns a gold admin only to a matching branch',
      (tester) async {
    tester.view.physicalSize = const Size(480, 1024);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    Map<String, dynamic>? submitted;
    final dio = Dio()
      ..interceptors.add(InterceptorsWrapper(onRequest: (options, handler) {
        if (options.method == 'POST') {
          submitted = options.data as Map<String, dynamic>;
        }
        handler
            .resolve(Response(requestOptions: options, data: <String, dynamic>{
          'data': options.path.endsWith('/branches')
              ? [
                  {
                    'id': 'er',
                    'name': 'Erode',
                    'status': 'active',
                    'enabledModules': '["goldloan"]',
                  },
                  {
                    'id': 'co',
                    'name': 'Coimbatore',
                    'status': 'active',
                    'enabledModules': ['microlending'],
                  },
                ]
              : <Map<String, dynamic>>[],
        },),);
      },),);
    await tester.pumpWidget(ProviderScope(
        overrides: [
          authControllerProvider.overrideWith(
              (_) => _Auth(AppType.goldloan, role: UserRole.superadmin),),
          languageProvider.overrideWith((_) => _Lang()),
          dioProvider.overrideWithValue(dio),
        ],
        child:
            const MaterialApp(home: TeamManagementScreen(isSuperadmin: true)),),);
    await tester.pumpAndSettle();
    await tester.tap(find.byType(FloatingActionButton));
    await tester.pumpAndSettle();
    final fields = find.descendant(
        of: find.byType(BottomSheet), matching: find.byType(TextField),);
    for (final (i, v) in [
      'Test Manager',
      '9000000000',
      'testmanager',
      'fixture-only',
    ].indexed) {
      await tester.enterText(fields.at(i), v);
    }
    await tester.tap(find.text('Agent').last);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Admin').last);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Branch').last);
    await tester.pumpAndSettle();
    expect(find.text('Coimbatore'), findsNothing);
    await tester.tap(find.text('Erode').last);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Create Member'));
    await tester.pumpAndSettle();
    expect(submitted?['role'], 'admin');
    expect(submitted?['appType'], 'goldloan');
    expect(submitted?['branchId'], 'er');
    expect(submitted?['assignModule'], true);
  });

  testWidgets('portal shows three images and no quick links on compact phones',
      (tester) async {
    tester.view.physicalSize = const Size(360, 830);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final router = GoRouter(routes: [
      GoRoute(path: '/', builder: (_, __) => const PortalScreen()),
    ],);
    addTearDown(router.dispose);
    final dio = Dio()
      ..interceptors.add(InterceptorsWrapper(onRequest: (options, handler) {
        handler.resolve(Response(requestOptions: options, data: {
          'data': {
            'verticals': ['microlending', 'autofinance', 'goldloan'],
            'subscriptionModules':['goldloan'],
            'modulePrices':{'autofinance':456,'microlending':123},
            'subscription': {'plan':'trial','status':'active'},
            'inTrial':true,
            'trialEndsAt':'2027-02-01T00:00:00Z',
          },
        },),);
      },),);
    await tester.pumpWidget(ProviderScope(overrides: [
      authControllerProvider.overrideWith(
          (_) => _Auth(AppType.goldloan, role: UserRole.superadmin),),
      languageProvider.overrideWith((_) => _Lang()),
      dioProvider.overrideWithValue(dio),
      unreadNotificationsCountProvider.overrideWith((_) async => 0),
    ], child: MaterialApp.router(routerConfig: router),),);
    await tester.pumpAndSettle();
    expect(find.text('Buy this module'), findsNWidgets(2));
    await tester.tapAt(tester.getCenter(find.text('Buy this module').last));
    await tester.pumpAndSettle();
    expect(find.textContaining('456 per month'), findsOneWidget);
    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();
    expect(find.text('Quick Access'), findsNothing);
    expect(find.text('Free trial'),findsOneWidget);
    expect(find.text('Upgrade'),findsOneWidget);
    expect(find.byTooltip('Change portal logo'),findsOneWidget);
    for (final name in ['microlending', 'autofinance', 'goldloan']) {
      expect(find.byKey(ValueKey('portal-art-$name')), findsOneWidget);
    }
    expect(tester.takeException(), isNull);
    tester.view.physicalSize = const Size(897, 1753);
    await tester.pumpAndSettle();
    final users = find.text('Master User Management');
    final branches = find.text('Branch Management');
    final billing = find.text('My Subscription');
    expect(
        tester.getTopLeft(users).dx, lessThan(tester.getTopLeft(branches).dx),);
    expect(tester.getTopLeft(branches).dx,
        lessThan(tester.getTopLeft(billing).dx),);
    expect(tester.getTopLeft(users).dy, tester.getTopLeft(billing).dy);
    expect(tester.takeException(), isNull);
  });

  for (final module in [AppType.autofinance, AppType.goldloan]) {
    testWidgets('$module dashboard keeps navigation visible', (tester) async {
      tester.view.physicalSize = const Size(360, 700);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      final router = GoRouter(routes: [
        GoRoute(path: '/', builder: (_, __) => const DashboardScreen()),
      ],);
      addTearDown(router.dispose);
      final dio = Dio()
        ..interceptors.add(InterceptorsWrapper(onRequest: (options, handler) {
          handler.resolve(Response(
            requestOptions: options,
            data: <String, dynamic>{'data': <String, dynamic>{}},
          ));
        }));
      await tester.pumpWidget(ProviderScope(overrides: [
        dioProvider.overrideWithValue(dio),
        unreadNotificationsCountProvider.overrideWith((_) async => 0),
        authControllerProvider.overrideWith((_) => _Auth(module)),
        languageProvider.overrideWith((_) => _Lang()),
        currencyFmtProvider
            .overrideWithValue(NumberFormat.decimalPattern('en')),
        mobileParityProvider.overrideWith((_) async => <String>{}),
        dashboardSummaryProvider
            .overrideWith((_) async => DashboardSummary.fromJson({})),
      ], child: MaterialApp.router(routerConfig: router),),);
      await tester.pump();
      expect(find.byType(SecuredOverview), findsOneWidget);
      expect(find.byIcon(Icons.search), findsOneWidget);
      expect(find.byIcon(Icons.notifications_outlined), findsOneWidget);
      expect(find.byType(DashboardGpsWidget, skipOffstage: false), findsOneWidget);
      expect(find.byType(GpsPlanPreview, skipOffstage: false), findsWidgets);
      expect(find.text('Full Map', skipOffstage: false), findsNothing);
      expect(find.byType(AppBottomNav), findsOneWidget);
      expect(find.byIcon(Icons.menu), findsOneWidget);
      final origin = tester.getTopLeft(find.byType(AppBottomNav));
      await tester.drag(find.byType(ListView).first, const Offset(0, -360));
      await tester.pump();
      expect(tester.getTopLeft(find.byType(AppBottomNav)), origin);
      // Dispose the map before flushing the mocked API requests.
      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pump(const Duration(milliseconds: 100));
      expect(tester.takeException(), isNull);
    });
  }
  testWidgets('branch creation requires module before name', (tester) async {
    await tester.pumpWidget(ProviderScope(
        overrides: [
          languageProvider.overrideWith((_) => _Lang()),
        ],
        child: const MaterialApp(
            home: BranchFormScreen(planModules: [
          {'key': 'goldloan', 'label': 'Gold Loan'},
          {'key': 'autofinance', 'label': 'Auto Finance'},
        ],),),),);
    expect(find.byType(TextFormField), findsNothing);
    await tester.tap(find.text('Gold Loan'));
    await tester.pump();
    expect(find.byType(TextFormField), findsWidgets);
    expect(
        tester
            .widget<CheckboxListTile>(find.byType(CheckboxListTile).last)
            .value,
        false,);
  });
}
