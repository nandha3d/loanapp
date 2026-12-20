import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hive/hive.dart';

import 'package:zolofund/app.dart';
import 'package:zolofund/core/a11y/ui_prefs.dart';
import 'package:zolofund/core/currency/currency_controller.dart';
import 'package:zolofund/core/network/dio_client.dart';
import 'package:zolofund/features/borrower/borrower_pay_screen.dart';
import 'package:zolofund/shared/widgets/app_button.dart';

class _EnvelopeAdapter implements HttpClientAdapter {
  _EnvelopeAdapter({this.onRequest});

  final void Function(RequestOptions options)? onRequest;

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    onRequest?.call(options);
    return ResponseBody.fromString(
      '{"data": {}, "error": null}',
      200,
      headers: {
        Headers.contentTypeHeader: [Headers.jsonContentType],
      },
    );
  }

  @override
  void close({bool force = false}) {}
}

class _UnauthorizedBorrowerAdapter implements HttpClientAdapter {
  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    return ResponseBody.fromString(
      '{"data": null, "error": "Unauthorized"}',
      401,
      headers: {
        Headers.contentTypeHeader: [Headers.jsonContentType],
      },
    );
  }

  @override
  void close({bool force = false}) {}
}

class _FixedApiBaseUrlController extends ApiBaseUrlController {
  _FixedApiBaseUrlController(String initial) : super() {
    state = initial;
  }
}

Future<void> _mockSecureStorage() async {
  const channel = MethodChannel('plugins.it_nomads.com/flutter_secure_storage');
  TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
      .setMockMethodCallHandler(channel, (_) async => null);
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUpAll(() async {
    Hive.init(Directory.systemTemp.createTempSync().path);
    await _mockSecureStorage();
  });

  testWidgets('MOB-AUTH-UI-001 login renders simplified WhatsApp OTP first',
      (tester) async {
    final requestedPaths = <String>[];
    final dio = Dio(BaseOptions(baseUrl: 'http://localhost/api/v1'));
    dio.httpClientAdapter = _EnvelopeAdapter(
      onRequest: (opts) => requestedPaths.add(opts.path),
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [dioProvider.overrideWithValue(dio)],
        child: const App(),
      ),
    );
    await tester.pumpAndSettle(const Duration(seconds: 2));

    expect(find.byType(App), findsOneWidget);
    expect(find.text('Sign in or Register'), findsOneWidget);
    expect(find.text('WhatsApp Mobile Number'), findsOneWidget);
    expect(find.text('Get WhatsApp OTP'), findsOneWidget);
    expect(find.text('Continue with Google'), findsOneWidget);
    expect(find.text('Use Password'), findsOneWidget);
    // Unauthenticated login must not call staff /settings via currencySymbolProvider.
    expect(requestedPaths.any((p) => p.contains('/settings')), isFalse);
  });

  testWidgets('MOB-AUTH-UI-002 switching to Use Password shows credentials',
      (tester) async {
    final dio = Dio(BaseOptions(baseUrl: 'http://localhost/api/v1'));
    dio.httpClientAdapter = _EnvelopeAdapter();

    await tester.pumpWidget(
      ProviderScope(
        overrides: [dioProvider.overrideWithValue(dio)],
        child: const App(),
      ),
    );
    await tester.pumpAndSettle(const Duration(seconds: 2));

    await tester.tap(find.text('Use Password'));
    await tester.pumpAndSettle();

    expect(find.byType(AppButton), findsWidgets);
    expect(find.byType(TextField), findsAtLeastNWidgets(2));
    expect(find.text('Username / Phone / Email'), findsOneWidget);
    expect(find.text('Sign In'), findsOneWidget);
  });

  testWidgets('MOB-AUTH-UI-003 unauthenticated currency provider defaults to rupee',
      (tester) async {
    final requestedPaths = <String>[];
    final dio = Dio(BaseOptions(baseUrl: 'http://localhost/api/v1'));
    dio.httpClientAdapter = _EnvelopeAdapter(
      onRequest: (opts) => requestedPaths.add(opts.path),
    );

    final container = ProviderContainer(
      overrides: [dioProvider.overrideWithValue(dio)],
    );
    addTearDown(container.dispose);

    expect(container.read(currencySymbolProvider), '₹');
    await tester.pump(const Duration(milliseconds: 50));
    expect(requestedPaths.any((p) => p.contains('/settings')), isFalse);
  });

  testWidgets('MOB-AUTH-UI-004 borrower pay shows friendly message on 401',
      (tester) async {
    final dio = Dio(BaseOptions(baseUrl: 'http://localhost/api/v1'));
    dio.httpClientAdapter = _UnauthorizedBorrowerAdapter();

    await tester.pumpWidget(
      ProviderScope(
        overrides: [dioProvider.overrideWithValue(dio)],
        child: const MaterialApp(home: BorrowerPayScreen()),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Your session has expired. Please sign in again.'), findsOneWidget);
    expect(find.text('Sign In Again'), findsOneWidget);
    expect(find.textContaining('DioException'), findsNothing);
  });

  testWidgets('MOB-AUTH-UI-005 loan.samuraibuiness.in keeps classic password login unchanged',
      (tester) async {
    final dio = Dio(BaseOptions(baseUrl: 'https://loan.samuraibuiness.in/api/v1'));
    dio.httpClientAdapter = _EnvelopeAdapter();

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          dioProvider.overrideWithValue(dio),
          apiBaseUrlProvider.overrideWith(
            (_) => _FixedApiBaseUrlController('https://loan.samuraibuiness.in/api/v1'),
          ),
        ],
        child: const App(),
      ),
    );
    await tester.pumpAndSettle(const Duration(seconds: 2));

    expect(find.text('Username / Phone / Email'), findsOneWidget);
    expect(find.text('Sign In'), findsOneWidget);
    expect(find.text('Forgot Password?'), findsOneWidget);
    expect(find.text('Get WhatsApp OTP'), findsNothing);
    expect(find.text('Sign in or Register'), findsNothing);
    expect(find.text('Use WhatsApp OTP'), findsNothing);
  });
}
