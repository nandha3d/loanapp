import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import 'package:zolofund/core/auth/auth_controller.dart';
import 'package:zolofund/core/l10n/app_strings.dart';
import 'package:zolofund/core/l10n/language_controller.dart';
import 'package:zolofund/data/services/settings_service.dart';

class CurrencyController extends StateNotifier<String> {
  CurrencyController(this._settings, {bool isAuthenticated = false})
      : super('₹') {
    if (isAuthenticated) {
      _load();
    }
  }

  final SettingsService _settings;
  bool _loaded = false;

  Future<void> _load() async {
    if (_loaded) return;
    _loaded = true;
    try {
      final rows = await _settings.all();
      final sym = rows
          .firstWhere(
            (r) => r['key'] == 'currency_symbol',
            orElse: () => {'value': '₹'},
          )['value'] as String? ?? '₹';
      if (sym.isNotEmpty && mounted) state = sym;
    } catch (_) {
      _loaded = false;
    }
  }

  void syncAuth(AuthStage stage) {
    if (stage == AuthStage.authenticated) {
      _load();
    } else if (stage == AuthStage.unauthenticated) {
      _loaded = false;
      if (mounted && state != '₹') state = '₹';
    }
  }
}

/// Holds the active currency symbol (e.g. '₹', '$', '€').
/// Defaults to '₹' and loads the tenant setting only when staff auth is active
/// so borrower sessions never hit the staff-only `/settings` endpoint.
final currencySymbolProvider =
    StateNotifierProvider<CurrencyController, String>(
  (ref) {
    final stage = ref.read(authControllerProvider).stage;
    final ctrl = CurrencyController(
      ref.read(settingsServiceProvider),
      isAuthenticated: stage == AuthStage.authenticated,
    );
    ref.listen<AuthStage>(
      authControllerProvider.select((s) => s.stage),
      (_, next) => ctrl.syncAuth(next),
    );
    return ctrl;
  },
);

/// Ready-to-use [NumberFormat] for currency display.
/// Reacts to both symbol changes and language changes.
final currencyFmtProvider = Provider<NumberFormat>((ref) {
  final sym = ref.watch(currencySymbolProvider);
  final lang = ref.watch(languageProvider);
  return NumberFormat.currency(
    locale: lang.formatLocale,
    symbol: sym,
    decimalDigits: 0,
  );
});

/// Keep minor units visible on pledge and recovery receipts.
final receiptCurrencyProvider = Provider<NumberFormat>((ref) {
  final format = ref.watch(currencyFmtProvider);
  return NumberFormat.currency(locale: format.locale, symbol: format.currencySymbol, decimalDigits: 2);
});
