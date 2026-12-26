import 'package:dio/dio.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:zolofund/core/l10n/app_strings.dart';
import 'package:zolofund/core/l10n/language_controller.dart';
import 'package:zolofund/core/network/api_exception.dart';

ApiException? _api(Object? error) => switch (error) {
      ApiException e => e,
      DioException e => ApiException.fromDio(e),
      _ => null,
    };

/// Only explicit feature denials warrant an upgrade prompt.
bool isPlanDenial(Object? error) {
  final api = _api(error);
  if (api == null || api.statusCode != 403) return false;
  final message = api.message.toLowerCase();
  return message == 'gps tracking not enabled' ||
      message.contains('not enabled for your subscription') ||
      message.contains('not included in your plan') ||
      message.contains('upgrade your plan') ||
      message.contains('requires a higher plan');
}

String customerError(BuildContext context, Object? error,
    {bool signingIn = false}) {
  final lang = context.mounted
      ? ProviderScope.containerOf(context, listen: false).read(languageProvider)
      : AppLang.en;
  if (signingIn && _api(error)?.statusCode == 401) {
    return kStrings['feedback.login']![lang.code]!;
  }
  return describeFailure(error, lang);
}

String describeFailure(Object? error, AppLang lang) {
  final api = _api(error);
  final status = api?.statusCode;
  final message = api?.message.trim() ?? '';
  String tr(String key) => kStrings[key]![lang.code]!;
  if (isPlanDenial(error)) return tr('plan.upgrade_body_staff');
  if (error is DioException && error.type == DioExceptionType.cancel) {
    return tr('feedback.unknown');
  }
  if (status == 408 || status == 504 || message == 'Connection timed out') {
    return tr('feedback.timeout');
  }
  if (api?.code == 'network') return tr('feedback.offline');
  if (status == 401) return tr('feedback.auth');
  if (status == 403) return tr('feedback.permission');
  if (status == 404) return tr('feedback.missing');
  if (status == 429) return tr('feedback.limit');
  if (status != null && status >= 500) return tr('feedback.server');

  // Keep short validation guidance, never dump transport errors or payloads.
  final detail = api != null
      ? message
      : error is Exception && error.toString().startsWith('Exception: ')
          ? error.toString().substring(11).trim()
          : '';
  if (detail.isNotEmpty &&
      detail.length <= 220 &&
      !RegExp(r'exception|stack trace|prisma|https?://|[{}<>]|request failed|malformed response|sql|token|password=|[\r\n]|^\w+_\w+$',
              caseSensitive: false)
          .hasMatch(detail)) {
    return detail;
  }
  if (status == 400 || status == 422) return tr('feedback.invalid');
  if (status == 409) return tr('feedback.conflict');
  return tr('feedback.unknown');
}
