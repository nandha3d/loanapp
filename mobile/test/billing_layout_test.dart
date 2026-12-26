import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:zolofund/core/auth/auth_controller.dart';
import 'package:zolofund/core/l10n/app_strings.dart';
import 'package:zolofund/core/l10n/language_controller.dart';
import 'package:zolofund/core/network/dio_client.dart';
import 'package:zolofund/data/models/user.dart';
import 'package:zolofund/features/admin/tenant_billing_screen.dart';

class _Auth extends StateNotifier<AuthState> implements AuthController {
  _Auth()
      : super(AuthState(
            stage: AuthStage.authenticated,
            user: User(
                id: '1',
                name: 'Owner',
                phone: '',
                username: 'owner',
                role: UserRole.superadmin,
                appType: AppType.microlending,
                status: 'active',
                totpEnabled: false,
                enabledModules: [AppType.microlending])));
  @override
  Future<void> refreshProfile() async {}
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _Lang extends StateNotifier<AppLang> implements LanguageController {
  _Lang(super.state);
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

void main() {
  test('billing and feedback translations retain their characters', () {
    for (final key in kStrings.keys
        .where((k) => k.startsWith('feedback.') || k == 'sub.choose_plan')) {
      for (final lang in AppLang.values) {
        expect(kStrings[key]![lang.code]!, isNot(contains('??')),
            reason: '$key / ${lang.code}');
      }
    }
  });

  for (final (width, lang) in [
    (360.0, AppLang.ta),
    (530.0, AppLang.en),
    (1120.0, AppLang.en)
  ]) {
    testWidgets('Billing at $width with ${lang.name}', (tester) async {
      tester.view.physicalSize = Size(width, 980);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      final dio = Dio()
        ..interceptors.add(InterceptorsWrapper(onRequest: (options, handler) {
          handler.resolve(
              Response<Map<String, dynamic>>(requestOptions: options, data: {
            'data': {
              'role': 'superadmin',
              'subscription': {
                'plan': 'basic',
                'status': 'active',
                'currentPeriodEnd': '2027-11-08',
                'enabledModules': [
                  'microlending',
                  'autofinance',
                  'goldloan',
                  'property',
                  'chitfunds',
                  'productfinance'
                ]
              },
              'plans': [
                for (final name in ['Free', 'Basic', 'Plus'])
                  {
                    'displayName': name,
                    'plan': name.toLowerCase(),
                    'isCurrent': name == 'Basic',
                    'monthlyPrice': name == 'Free' ? 0 : 799,
                    'yearlyPrice': name == 'Free' ? null : 7689,
                    'maxBranches': 2,
                    'maxAgents': 5,
                    'maxActiveLoans': 200,
                    'features': ['Reports'],
                    'description': 'Business tools',
                  }
              ],
            }
          }));
        }));
      await tester.pumpWidget(ProviderScope(
          overrides: [
            authControllerProvider.overrideWith((_) => _Auth()),
            languageProvider.overrideWith((_) => _Lang(lang)),
            dioProvider.overrideWithValue(dio),
          ],
          child: const MaterialApp(
              home: TenantBillingScreen(isSubscriptionOnly: true))));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      expect(find.text('Basic'), findsWidgets);
      for (final module in AppType.all) {
        expect(find.text(kStrings['staff.module.$module']![lang.code]!),
            AppType.isSupported(module) ? findsOneWidget : findsNothing);
      }
      expect(find.text('Upgrade to Free'), findsNothing);
      expect(find.textContaining('799'), findsWidgets);
      final cycle = find.text(kStrings['sub.cycle_yearly']![lang.code]!);
      await tester.ensureVisible(cycle);
      await tester.tap(cycle);
      await tester.pumpAndSettle();
      expect(find.textContaining('7,689'), findsWidgets);
      expect(tester.takeException(), isNull);
    });
  }
}
