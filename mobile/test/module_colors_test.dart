import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:zolofund/core/theme/app_colors.dart';
import 'package:zolofund/core/theme/module_colors.dart';
import 'package:zolofund/core/theme/theme_controller.dart';
import 'package:zolofund/data/models/user.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('Microlending Purple uses the logo after a tenant theme refresh',
      () async {
    await ModuleColors.load();
    final dio = Dio();
    dio.interceptors.add(InterceptorsWrapper(onRequest: (options, handler) {
      handler.resolve(
        Response<Map<String, dynamic>>(
          requestOptions: options,
          data: {
            'data': {
              'preset': 'purple',
              'primary': '#9C27B0',
              'primaryDark': '#6A1B9A',
              'primaryLight': '#F3E5F5',
            },
          },
        ),
      );
    }));
    final controller = ThemeController(dio);
    addTearDown(controller.dispose);
    for (final module in [
      AppType.autofinance,
      AppType.goldloan,
      AppType.microlending,
    ]) {
      controller.selectModule(module);
      await controller.refresh();
      expect(
        AppColors.primary,
        ModuleColors.forModule(module)?.primary ?? AppColors.brandPurple,
      );
    }
    expect(AppColors.primaryLight, AppColors.brandPurpleLight);
    expect(
        ThemeController.usesLogoPurple(AppType.microlending, 'blue'), isFalse);
    expect(
        ThemeController.usesLogoPurple(AppType.chitfunds, 'purple'), isFalse);
  });

  test('lending layouts and offline palettes follow the active module',
      () async {
    await ModuleColors.load();
    final controller = ThemeController(Dio());
    addTearDown(controller.dispose);
    for (final key in [AppType.autofinance, AppType.goldloan]) {
      expect(AppType.usesLendingLayout(key), isTrue);
      controller.selectModule(key);
      expect(AppColors.primary, ModuleColors.forModule(key)!.primary);
      expect(1.05 / (AppColors.primary.computeLuminance() + .05),
          greaterThanOrEqualTo(4.5));
    }
    expect(ModuleColors.forModule(AppType.autofinance)!.primary,
        isNot(ModuleColors.forModule(AppType.goldloan)!.primary));
    controller.selectModule(AppType.microlending);
    expect(AppColors.primary, AppColors.defaultPrimary);
    expect(AppType.usesLendingLayout(AppType.chitfunds), isFalse);
  });
}
