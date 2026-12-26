import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:zolofund/core/auth/auth_controller.dart';
import 'package:zolofund/core/config/release_flags.dart';
import 'package:zolofund/core/l10n/language_controller.dart';
import 'package:zolofund/core/network/dio_client.dart';
import 'package:zolofund/core/theme/app_colors.dart';
import 'package:zolofund/data/models/user.dart';
import 'package:zolofund/shared/constants/endpoints.dart';
import 'package:zolofund/shared/widgets/app_logo.dart';

const _logoPath = '${Endpoints.theme}/logo';

final _logo = FutureProvider.autoDispose<Uint8List?>((ref) async {
  ref.watch(
      authControllerProvider.select((s) => (s.user?.id, s.user?.tenantSlug)));
  final dio = ref.watch(dioProvider);
  final res = await dio.get<Map<String, dynamic>>(_logoPath);
  final path = res.data?['data']?['logoUrl'] as String?;
  if (path == null || !path.startsWith('/api/files/')) return null;
  final base = Uri.parse(dio.options.baseUrl).origin;
  final image = await dio.get<List<int>>('$base$path',
      options:
          Options(responseType: ResponseType.bytes, followRedirects: false));
  return image.statusCode == 200 ? Uint8List.fromList(image.data!) : null;
});

class PortalLogo extends ConsumerStatefulWidget {
  const PortalLogo({super.key});
  @override
  ConsumerState<PortalLogo> createState() => _PortalLogoState();
}

class _PortalLogoState extends ConsumerState<PortalLogo> {
  bool _saving = false;

  Future<void> _edit(bool hasLogo) async {
    final t = T.of(ref);
    final actor = ref.read(authControllerProvider).user;
    if (_saving || actor?.role != UserRole.superadmin) return;
    final reset = await showModalBottomSheet<bool>(
        context: context,
        useSafeArea: true,
        builder: (sheet) => SafeArea(
                child: Column(mainAxisSize: MainAxisSize.min, children: [
              ListTile(
                  leading: const Icon(Icons.image_outlined),
                  title: Text(t.x('portal.change_logo')),
                  subtitle: Text(t.x('portal.logo_hint')),
                  onTap: () => Navigator.pop(sheet, false)),
              if (hasLogo)
                ListTile(
                    leading: const Icon(Icons.restore),
                    title: Text(t.x('portal.restore_logo')),
                    onTap: () => Navigator.pop(sheet, true)),
            ])));
    if (!mounted || reset == null) return;
    setState(() => _saving = true);
    try {
      final data = FormData();
      if (reset) {
        data.fields.add(const MapEntry('reset', 'true'));
      } else {
        final choice = await FilePicker.platform.pickFiles(
            type: FileType.custom,
            allowedExtensions: const ['png', 'jpg', 'jpeg', 'webp'],
            withData: true);
        if (choice == null || !mounted) return;
        final file = choice.files.single;
        if (file.bytes == null || file.size > 5 * 1024 * 1024)
          throw const FormatException();
        data.files.add(MapEntry(
            'logo', MultipartFile.fromBytes(file.bytes!, filename: file.name)));
      }
      final current = ref.read(authControllerProvider).user;
      if (current?.id != actor?.id ||
          current?.tenantSlug != actor?.tenantSlug ||
          current?.role != UserRole.superadmin) return;
      final res = await ref
          .read(dioProvider)
          .post<Map<String, dynamic>>(_logoPath, data: data);
      unwrapEnvelope(res, (dynamic data) => data);
      if (mounted) ref.invalidate(_logo);
    } catch (_) {
      if (mounted)
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(t.x('portal.logo_error'))));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final owner =
        ref.watch(authControllerProvider).user?.role == UserRole.superadmin;
    final bytes = ref.watch(_logo).asData?.value;
    const fallback = AppLogo.horizontal(isDark: true, height: 32);
    return Row(children: [
      Expanded(
          child: Align(
              alignment: Alignment.centerLeft,
              child: SizedBox(
                  height: 44,
                  child: bytes == null
                      ? const FittedBox(fit: BoxFit.scaleDown, child: fallback)
                      : ClipRRect(
                          borderRadius: BorderRadius.circular(8),
                          child: Image.memory(bytes,
                              fit: BoxFit.contain,
                              errorBuilder: (_, __, ___) => fallback))))),
      if (owner)
        IconButton(
            tooltip: T.of(ref).x('portal.change_logo'),
            onPressed: _saving ? null : () => _edit(bytes != null),
            icon: _saving
                ? const SizedBox.square(
                    dimension: 18,
                    child: CircularProgressIndicator(strokeWidth: 2))
                : const Icon(Icons.edit_outlined,
                    size: 18, color: Colors.white)),
    ]);
  }
}

final menuBillingProvider =
    FutureProvider.autoDispose<Map<String, dynamic>>((ref) {
  ref.watch(authControllerProvider
      .select((s) => (s.user?.id, s.user?.tenantSlug, s.user?.role)));
  return ref.watch(dioProvider).get<Map<String, dynamic>>(
      Endpoints.adminBilling,
      queryParameters: const {
        'view': 'menu'
      }).then((response) => unwrapEnvelope(
      response, (dynamic data) => Map<String, dynamic>.from(data as Map)));
});

class MenuPlan extends ConsumerWidget {
  const MenuPlan({super.key, this.portal = false});
  final bool portal;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final role = ref.watch(authControllerProvider).user?.role;
    if (kPlayRelease || (role != UserRole.superadmin && role != UserRole.admin))
      return const SizedBox.shrink();
    final info = ref.watch(menuBillingProvider).asData?.value;
    final sub = info?['subscription'] as Map<String, dynamic>?;
    if (sub == null) return const SizedBox.shrink();
    final t = T.of(ref);
    final trial = info?['inTrial'] as bool? ??
        (sub['status'] == 'trial' || sub['plan'] == 'trial');
    final current = (info?['plans'] as List<dynamic>? ?? const [])
        .whereType<Map<String, dynamic>>()
        .where((p) => p['isCurrent'] == true)
        .firstOrNull;
    final name = info?['planName']?.toString() ??
        current?['displayName']?.toString() ??
        sub['plan']?.toString().toUpperCase();
    if (!trial && (name == null || name.isEmpty))
      return const SizedBox.shrink();
    final date = DateTime.tryParse(
        (info?['trialEndsAt'] ?? sub['trialEndsAt'])?.toString() ?? '');
    final accent = portal ? Colors.white : AppColors.accent;
    final owner = role == UserRole.superadmin;
    return Padding(
        padding: EdgeInsets.fromLTRB(portal ? 20 : 0, 0, portal ? 20 : 0, 12),
        child: Material(
            color: portal ? Colors.white.withAlpha(26) : AppColors.accentSoft,
            shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(18),
                side: BorderSide(color: accent.withAlpha(52))),
            clipBehavior: Clip.antiAlias,
            child: InkWell(
                onTap: () async {
                  await context.push('/portal/billing');
                  if (context.mounted) ref.invalidate(menuBillingProvider);
                },
                child: Padding(
                    padding: const EdgeInsets.symmetric(
                        horizontal: 14, vertical: 12),
                    child: Row(children: [
                      Icon(
                          trial
                              ? Icons.hourglass_top_rounded
                              : Icons.verified_outlined,
                          color: accent),
                      const SizedBox(width: 10),
                      Expanded(
                          child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                            Text(
                                trial
                                    ? t.x('portal.trial')
                                    : t.x('sub.current_plan_badge'),
                                style: TextStyle(
                                    color: accent,
                                    fontSize: trial ? 16 : 12,
                                    fontWeight: FontWeight.w600)),
                            if (!trial)
                              Text(name!,
                                  style: TextStyle(
                                      color: accent,
                                      fontSize: 18,
                                      fontWeight: FontWeight.w800))
                            else if (date != null)
                              Text(
                                  '${t.x('sub.trial_ends')} ${MaterialLocalizations.of(context).formatMediumDate(date.toLocal())}',
                                  style:
                                      TextStyle(color: accent, fontSize: 12)),
                          ])),
                      if (owner && trial)
                        Flexible(
                            child: Container(
                                padding: const EdgeInsets.symmetric(
                                    horizontal: 12, vertical: 9),
                                decoration: BoxDecoration(
                                    color: portal
                                        ? Colors.white
                                        : AppColors.primary,
                                    borderRadius: BorderRadius.circular(24)),
                                child: Text(t.x('portal.upgrade'),
                                    textAlign: TextAlign.center,
                                    style: TextStyle(
                                        color: portal
                                            ? AppColors.primaryDark
                                            : AppColors.onPrimary,
                                        fontWeight: FontWeight.bold))))
                      else
                        Icon(Icons.chevron_right_rounded, color: accent),
                    ])))));
  }
}
