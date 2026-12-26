import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:zolofund/core/config/release_flags.dart';
import 'package:zolofund/data/services/admin_service.dart';

void main() {
  test('checkout sends only plan and cycle, and never calls billing in Play', () async {
    final dio = Dio();
    var calls = 0;
    var link = 'https://rzp.io/i/test';
    dio.interceptors.add(InterceptorsWrapper(onRequest: (options, handler) {
      calls++;
      expect(options.method, 'POST');
      if (options.path == '/admin/billing/modules') {
        expect(options.data, {'module':'goldloan', 'quotedMonthlyPrice':450});
      } else {
        expect(options.path, '/admin/billing/checkout');
        expect(options.data, {'plan': 'pro', 'cycle': 'yearly'});
      }
      handler.resolve(Response(requestOptions: options, data: <String, dynamic>{
        'data': {'checkoutUrl': link},
      }));
    }));
    final service = AdminService(dio);
    Future<Uri> start() => service.startCheckout(plan: 'pro', cycle: 'yearly');
    Future<Uri> module() => service.startModuleCheckout('goldloan',450);
    if (kPlayRelease) {
      await expectLater(start(), throwsUnsupportedError);
      await expectLater(module(), throwsUnsupportedError);
      expect(calls, 0);
      return;
    }
    expect(await start(), Uri.parse(link));
    expect(await module(), Uri.parse(link));
    for (final invalid in [
      'https://app.zolofunds.com/login',
      'https://rzp.io.bad.example/path',
      'http://rzp.io/id',
      'https://example.org@rzp.io/id',
      'https://rzp.io:8080/id',
    ]) {
      link = invalid;
      await expectLater(start(), throwsFormatException);
      await expectLater(module(), throwsFormatException);
    }
  });
}
