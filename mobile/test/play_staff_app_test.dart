import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:zolofund/core/config/play_staff_policy.generated.dart';
import 'package:zolofund/core/l10n/app_strings.dart';
import 'package:zolofund/features/play_staff/play_staff_app.dart';
import 'package:zolofund/features/play_staff/play_staff_controller.dart';
import 'package:zolofund/features/play_staff/play_staff_prefs.dart';

void main() {
  test('server cannot add a module capability to the reviewed ceiling', () {
    expect(playStaffKnownModules, {'microlending'});
    expect(
      PlayWorkspace.fromJson({
        'appType': 'microlending',
        'branchId': 'all',
        'branchName': 'All branches',
        'capabilities': ['portfolio.read'],
      }),
      isNull,
    );
    expect(
      PlayWorkspace.fromJson({
        'appType': 'property',
        'branchId': 'branch-1',
        'branchName': 'Branch 1',
        'capabilities': ['portfolio.read'],
      }),
      isNull,
    );
    expect(
      PlayWorkspace.fromJson({
        'appType': 'microlending',
        'branchId': 'branch-1',
        'branchName': 'Branch 1',
        'capabilities': ['billing.purchase'],
      }),
      isNull,
    );
  });

  testWidgets('restricted routes and empty workspace show no purchase flow',
      (tester) async {
    final dio = Dio();
    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) {
          final data = switch (options.path) {
            '/auth/login' => {
                'token': 'play_staff_test',
                'expiresAt': DateTime.now()
                    .add(const Duration(minutes: 5))
                    .toIso8601String(),
                'policyVersion': playStaffPolicyVersion,
              },
            '/workspaces' => {
                'organisation': 'Synthetic organisation',
                'tenantSlug': 'synthetic',
                'staffName': 'Synthetic staff',
                'policyVersion': playStaffPolicyVersion,
                'workspaces': <Object>[],
              },
            _ => <String, Object>{},
          };
          handler
              .resolve(Response(requestOptions: options, data: {'data': data}));
        },
      ),
    );
    final controller = PlayStaffController(dio);
    addTearDown(controller.dispose);
    await tester.pumpWidget(PlayStaffApp(controller: controller));
    await tester.pumpAndSettle();

    final signIn = find.text(kStrings['login.sign_in']!['en']!);
    final signOut = find.text(kStrings['set.logout']!['en']!);
    final router = GoRouter.of(tester.element(signIn));
    for (final path in [
      '/register',
      '/borrower',
      '/portal/billing',
      '/admin',
    ]) {
      router.go(path);
      await tester.pumpAndSettle();
      expect(signIn, findsOneWidget);
    }

    await tester.enterText(find.byType(TextFormField).at(0), 'synthetic');
    await tester.enterText(find.byType(TextFormField).at(1), 'staff');
    await tester.enterText(find.byType(TextFormField).at(2), 'test password');
    await tester.tap(signIn);
    await tester.pumpAndSettle();
    expect(find.text('Synthetic organisation'), findsOneWidget);
    expect(
      find.text(
        'Your organisation’s access is unavailable. Contact your administrator.',
      ),
      findsOneWidget,
    );

    router.go('/microlending/subscription');
    await tester.pumpAndSettle();
    expect(find.text('Synthetic organisation'), findsOneWidget);
    expect(signOut, findsOneWidget);
    await tester.tap(signOut);
    await tester.pumpAndSettle();
    expect(signIn, findsOneWidget);
  });

  testWidgets('approved workspace switch loads new scope at narrow text scale',
      (tester) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(320, 640);
    tester.binding.platformDispatcher.textScaleFactorTestValue = 1.6;
    tester.binding.platformDispatcher.platformBrightnessTestValue =
        Brightness.dark;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    addTearDown(
      tester.binding.platformDispatcher.clearTextScaleFactorTestValue,
    );
    addTearDown(
      tester.binding.platformDispatcher.clearPlatformBrightnessTestValue,
    );
    final controller = _ApprovedWorkspaceFixture();
    addTearDown(controller.dispose);
    await tester.pumpWidget(PlayStaffApp(controller: controller));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Branch A'));
    await tester.pumpAndSettle();
    expect(find.text('Contract branch-a'), findsOneWidget);
    await tester.tap(find.text(kStrings['portal.modules']!['en']!));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Branch B'));
    await tester.pumpAndSettle();
    expect(find.text('Contract branch-b'), findsOneWidget);
    expect(find.text('Contract branch-a'), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('language and theme preferences persist across app restarts',
      (tester) async {
    final store = _InMemoryPrefsStore();
    final first = _ApprovedWorkspaceFixture();
    addTearDown(first.dispose);
    await tester.pumpWidget(PlayStaffApp(controller: first, prefsStore: store));
    await tester.pumpAndSettle();

    await tester.tap(find.byIcon(Icons.language));
    await tester.pumpAndSettle();
    await tester.tap(find.text(AppLang.ta.nativeName));
    await tester.pumpAndSettle();
    expect(find.text(kStrings['staff.module.microlending']!['ta']!), findsNWidgets(2));

    await tester.tap(find.byIcon(Icons.dark_mode_outlined));
    await tester.pumpAndSettle();
    expect(store.savedThemeMode, ThemeMode.dark);
    expect(store.savedLanguage, AppLang.ta);

    // Simulate process restart with a fresh PlayStaffApp reading the same store.
    final second = _ApprovedWorkspaceFixture();
    addTearDown(second.dispose);
    await tester.pumpWidget(PlayStaffApp(controller: second, prefsStore: store));
    await tester.pumpAndSettle();
    expect(find.text(kStrings['staff.module.microlending']!['ta']!), findsNWidgets(2));
    expect(find.byIcon(Icons.light_mode_outlined), findsOneWidget);
  });
}

class _InMemoryPrefsStore implements PlayStaffPrefsStore {
  AppLang? savedLanguage;
  ThemeMode? savedThemeMode;

  @override
  Future<PlayStaffUiPrefs> load() async => PlayStaffUiPrefs(
        languageCode: savedLanguage?.code,
        themeMode: savedThemeMode,
      );

  @override
  Future<void> save({
    required AppLang language,
    required ThemeMode themeMode,
  }) async {
    savedLanguage = language;
    savedThemeMode = themeMode;
  }
}

class _ApprovedWorkspaceFixture extends PlayStaffController {
  _ApprovedWorkspaceFixture() {
    organisation = 'Synthetic organisation';
    workspaces = const [
      PlayWorkspace('microlending', 'branch-a', 'Branch A'),
      PlayWorkspace('microlending', 'branch-b', 'Branch B'),
    ];
  }

  @override
  bool get signedIn => true;

  @override
  Future<void> refresh({PlayWorkspace? select}) async {
    active = select;
    notifyListeners();
  }

  @override
  Future<PlayJson> portfolio({String? record, String? before}) async => {
        'records': [
          {'id': 'loan-1', 'loanCode': 'Contract ${active!.branchId}'},
        ],
      };
}
