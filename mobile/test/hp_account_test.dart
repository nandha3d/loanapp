import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/intl.dart';
import 'package:zolofund/core/auth/auth_controller.dart';
import 'package:zolofund/core/currency/currency_controller.dart';
import 'package:zolofund/core/l10n/app_strings.dart';
import 'package:zolofund/core/l10n/language_controller.dart';
import 'package:zolofund/core/network/dio_client.dart';
import 'package:zolofund/features/vehicles/hire_purchase_screen.dart';

class _Auth extends StateNotifier<AuthState> implements AuthController {
  _Auth() : super(const AuthState(stage: AuthStage.authenticated));
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _Lang extends StateNotifier<AppLang> implements LanguageController {
  _Lang() : super(AppLang.en);
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

void main() {
  test('vehicle, HP and Gold labels are available in all six languages', () {
    for (final entry in kStrings.entries) {
      if (!RegExp(r'^(veh|hp|gold)\.').hasMatch(entry.key)) continue;
      for (final language in AppLang.values) {
        final value = entry.value[language.code];
        expect(value, isNotNull, reason: entry.key);
        expect(value, isNot(contains('???')), reason: entry.key);
      }
    }
  });
  testWidgets('HP ledger, guarantors and documents stay in the app',
      (tester) async {
    tester.view.physicalSize = const Size(360, 680);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final paths = <String>[];
    final dio = Dio();
    dio.interceptors.add(InterceptorsWrapper(
      onRequest: (request, handler) {
        paths.add(request.path);
        handler.resolve(Response<Map<String, dynamic>>(
          requestOptions: request,
          statusCode: 200,
          data: {
            'data': {
              'loanCode': 'HP12345',
              'canPay': false,
              'totals': {
                'totalDue': 100,
                'totalPaid': 0,
                'totalOverdue': 100,
                'totalUpcoming': 0,
                'totalPenalty': 1
              },
              'rows': [
                {
                  'instalmentNo': 1,
                  'dueDate': '2026-12-20',
                  'tone': 'overdue',
                  'amount': 100,
                  'principal': 90,
                  'interest': 10,
                  'penalty': 1,
                  'runningBalance': 100
                }
              ],
              'guarantors': [
                {'name': 'Test guarantor', 'phone': '1234567890'}
              ],
              'photos': <Object>[],
            },
          },
        ));
      },
    ));
    await tester.pumpWidget(ProviderScope(
      overrides: [
        authControllerProvider.overrideWith((_) => _Auth()),
        languageProvider.overrideWith((_) => _Lang()),
        currencyFmtProvider
            .overrideWithValue(NumberFormat.decimalPattern('en')),
        dioProvider.overrideWithValue(dio),
      ],
      child: const MaterialApp(home: HirePurchaseScreen(loanId: 'hp1')),
    ));
    await tester.pumpAndSettle();
    expect(find.text('HP12345'), findsOneWidget);
    expect(find.text('Bulk payment on website'), findsNothing);
    await tester.tap(find.byType(Tab).at(1));
    await tester.pumpAndSettle();
    expect(find.text('Test guarantor'), findsOneWidget);
    await tester.tap(find.byType(Tab).at(2));
    await tester.pumpAndSettle();
    expect(find.byIcon(Icons.print_outlined), findsNWidgets(4));
    expect(paths, ['/loans/hp1/print/account']);
    expect(tester.takeException(), isNull);
  });
}
