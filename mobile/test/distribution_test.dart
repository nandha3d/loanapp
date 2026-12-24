import 'package:flutter_test/flutter_test.dart';
import 'package:zolofund/core/config/release_flags.dart';
import 'package:zolofund/data/models/user.dart';

void main() {
  test('only the installed product family appears in the portal', () {
    expect(
        AppType.all.where(AppType.isSupported).toSet(),
        kChitApp
            ? {AppType.chitfunds}
            : {AppType.microlending, AppType.autofinance, AppType.goldloan});
    expect(AppType.isSupported(AppType.legacyChit), kChitApp);
    expect(AppType.landingRoute(AppType.autofinance), '/dashboard');
    expect(AppType.landingRoute(AppType.goldloan), '/dashboard');
  });
}
