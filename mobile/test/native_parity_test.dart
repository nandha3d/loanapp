import 'package:dio/dio.dart';
import 'package:zolofund/features/vehicles/hp_origination.dart';
import 'package:zolofund/data/models/customer.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/intl.dart';
import 'package:zolofund/core/auth/auth_controller.dart';
import 'package:zolofund/core/currency/currency_controller.dart';
import 'package:zolofund/core/l10n/app_strings.dart';
import 'package:zolofund/core/l10n/language_controller.dart';
import 'package:zolofund/core/network/dio_client.dart';
import 'package:zolofund/features/vehicles/recovery_panel.dart';
import 'package:zolofund/features/loans/gold_rates_screen.dart';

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
  testWidgets('HP keeps terms when going back and previews before submitting',
      (tester) async {
    tester.view.physicalSize = const Size(360, 680);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final requests = <RequestOptions>[];
    final dio = Dio();
    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (r, h) {
          requests.add(r);
          h.resolve(
            Response<Map<String, dynamic>>(
              requestOptions: r,
              statusCode: 200,
              data: {
                'data': r.method == 'GET'
                    ? <Object>[]
                    : <String, dynamic>{
                        'principal': 10000,
                        'totalInterest': 1000,
                        'netPayout': 10000,
                        'perInstalment': 1100,
                        'recoveredCharges': 0,
                        'totalPayable': 11000,
                        'payoutLegs': <Object>[],
                        'schedule': <Object>[],
                      },
              },
            ),
          );
        },
      ),
    );
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authControllerProvider.overrideWith((ref) => _Auth()),
          languageProvider.overrideWith((ref) => _Lang()),
          currencyFmtProvider
              .overrideWithValue(NumberFormat.decimalPattern('en')),
          dioProvider.overrideWithValue(dio),
        ],
        child: const MaterialApp(
          home: HpOrigination(
            customer: Customer(
              id: 'c',
              name: 'Customer',
              phone: '1234567890',
              customerCode: 'A',
              status: 'active',
              kycDocuments: [],
              guarantors: [],
              loans: [],
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    Future<void> next() async {
      await tester.tap(find.byType(FilledButton));
      await tester.pumpAndSettle();
    }

    final fields = find.byType(TextFormField);
    await tester.enterText(fields.first, 'TN01');
    await next();
    await tester.enterText(fields.at(0), '10000');
    await tester.enterText(fields.at(2), '10');
    await tester.enterText(fields.at(3), '10');
    await next();
    await tester.tap(find.byType(BackButton));
    await tester.pumpAndSettle();
    expect(find.text('10000'), findsOneWidget);
    await next();
    await next();
    await tester.tap(find.byType(FilledButton));
    // The busy indicator remains active behind the confirmation dialog.
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.byType(AlertDialog), findsOneWidget);
    expect(requests.last.path, '/loans/terms-preview');
    expect((requests.last.data as Map)['tenureMonths'], 10);
    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();
    expect(requests.any((r) => r.path == '/loans'), isFalse);
    expect(tester.takeException(), isNull);
  });
  for (final action in ['seize', 'release', 'settings']) {
    testWidgets('native $action validates and submits on a phone',
        (tester) async {
      tester.view.physicalSize = const Size(360, 680);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      final requests = <RequestOptions>[];
      final dio = Dio();
      dio.interceptors.add(
        InterceptorsWrapper(
          onRequest: (r, h) {
            if (r.method != 'GET') requests.add(r);
            final data = <String, dynamic>{
              'registrationNo': 'TN01',
              'status': 'active',
              'loan': {'loanCode': 'L1', 'status': 'active'},
              'updatedAt': 'v1',
              'today': '2026-12-24',
              'agents': <Object>[],
              'episodes': [
                if (action == 'release')
                  {
                    'id': 'ep',
                    'status': 'seized',
                    'seizedAt': '2026-12-23',
                    'yardLocation': 'Main',
                    'seizingCharges': '100.25',
                  },
              ],
              'goldPureRatePerGram': 5000,
              'processingFeeDefault': 0,
              'interestSchemeMonths': 1,
              'billPrefix': 'A',
              'processingFeePercentageBased': false,
              'autoRateKaratBased': false,
            };
            h.resolve(
              Response<Map<String, dynamic>>(
                requestOptions: r,
                statusCode: 200,
                data: {'data': data},
              ),
            );
          },
        ),
      );
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            authControllerProvider.overrideWith((_) => _Auth()),
            languageProvider.overrideWith((_) => _Lang()),
            currencyFmtProvider
                .overrideWithValue(NumberFormat.decimalPattern('en')),
            dioProvider.overrideWithValue(dio),
          ],
          child: MaterialApp(
            home: Scaffold(
              body: Builder(
                builder: (ctx) => action == 'settings'
                    ? TextButton(
                        onPressed: () => Navigator.push(
                          ctx,
                          MaterialPageRoute<void>(
                            builder: (_) => const GoldRatesScreen(),
                          ),
                        ),
                        child: const Text('Open'),
                      )
                    : ListView(
                        children: [
                          RecoveryPanel(id: 'car', onChanged: () {}),
                        ],
                      ),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(
        find.text(
          switch (action) {
            'seize' => 'Record seizure',
            'release' => 'Release vehicle',
            _ => 'Open'
          },
        ),
      );
      await tester.pumpAndSettle();
      final fields = find.byType(TextFormField);
      await tester.enterText(
        fields.first,
        action == 'settings'
            ? '5500'
            : action == 'seize'
                ? 'Main'
                : '99.50',
      );
      if (action == 'seize') await tester.enterText(fields.at(2), '100.25');
      final save = find.byWidgetPredicate((w) => w is FilledButton);
      await tester.pumpAndSettle();
      await tester.ensureVisible(save.last);
      await tester.pumpAndSettle();
      await tester.tap(save.last);
      await tester.pumpAndSettle();
      if (action != 'settings') {
        expect(requests, isEmpty);
        await tester.tap(find.text('Confirm'));
        await tester.pumpAndSettle();
      }
      final body = requests.single.data as Map;
      if (action == 'settings') {
        expect(requests.single.method, 'PATCH');
        expect(body, {'goldPureRatePerGram': 5500});
      } else {
        expect(requests.single.path, '/vehicles/car/recovery');
        expect(body['action'], action);
        expect(body['updatedAt'], 'v1');
        if (action == 'release') {
          expect(body['recoveryId'], 'ep');
          expect(body['chargesCollected'], '99.50');
        } else {
          expect(body['yardLocation'], 'Main');
          expect(body['seizingCharges'], '100.25');
        }
      }
      expect(tester.takeException(), isNull);
    });
  }
}
