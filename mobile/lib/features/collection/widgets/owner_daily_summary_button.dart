import 'package:zolofund/core/l10n/customer_error.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';

import 'package:zolofund/core/auth/auth_controller.dart';
import 'package:zolofund/core/network/api_exception.dart';
import 'package:zolofund/core/network/dio_client.dart';
import 'package:zolofund/core/theme/app_colors.dart';
import 'package:zolofund/core/theme/app_typography.dart';
import 'package:zolofund/data/models/user.dart';
import 'package:zolofund/shared/constants/endpoints.dart';

/// Button that previews and shares the non-PII Owner Daily Collection Summary
/// (`GET/POST /api/v1/collection/owner-summary`, ILP-REQ-014).
class OwnerDailySummaryButton extends ConsumerWidget {
  const OwnerDailySummaryButton({super.key, this.compactLabel});
  final String? compactLabel;

  Future<void> _openSheet(BuildContext context, WidgetRef ref) async {
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (_) => const _OwnerSummarySheet(),
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(authControllerProvider).user;
    if (user == null || user.role == UserRole.agent) {
      return const SizedBox.shrink();
    }
    if (compactLabel != null) {
      return FilledButton.tonalIcon(
        onPressed: () => _openSheet(context, ref),
        style: FilledButton.styleFrom(
            backgroundColor: AppColors.accentSoft,
            foregroundColor: AppColors.accent,
            padding: const EdgeInsets.symmetric(horizontal: 12)),
        icon: const Icon(Icons.summarize_outlined, size: 19),
        label: Text(compactLabel!, textAlign: TextAlign.center),
      );
    }
    return OutlinedButton.icon(
      onPressed: () => _openSheet(context, ref),
      icon: const Icon(Icons.summarize_outlined, size: 18),
      label: const Text('Owner Daily Summary'),
    );
  }
}

class _OwnerSummarySheet extends ConsumerStatefulWidget {
  const _OwnerSummarySheet();

  @override
  ConsumerState<_OwnerSummarySheet> createState() => _OwnerSummarySheetState();
}

class _OwnerSummarySheetState extends ConsumerState<_OwnerSummarySheet> {
  bool _loading = true;
  bool _dispatching = false;
  String? _error;
  Map<String, dynamic>? _summary;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final dio = ref.read(dioProvider);
      final res =
          await dio.get<Map<String, dynamic>>(Endpoints.ownerDailySummary);
      final data = unwrapEnvelope<Map<String, dynamic>>(
        res,
        (dynamic d) => Map<String, dynamic>.from(d as Map),
      );
      if (!mounted) return;
      setState(() {
        _summary = data;
        _loading = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _error = customerError(context, e);
        _loading = false;
      });
    } on Object {
      if (!mounted) return;
      setState(() {
        _error = 'Failed to load daily summary.';
        _loading = false;
      });
    }
  }

  Future<void> _shareWhatsApp() async {
    final text = '${_summary?['whatsappText'] ?? ''}';
    if (text.isEmpty) return;
    setState(() => _dispatching = true);
    try {
      final dio = ref.read(dioProvider);
      await dio.post<Map<String, dynamic>>(
        Endpoints.ownerDailySummary,
        data: {'date': _summary?['date']},
      );
      final uri = Uri.parse('https://wa.me/?text=${Uri.encodeComponent(text)}');
      if (await canLaunchUrl(uri)) {
        await launchUrl(uri, mode: LaunchMode.externalApplication);
      }
    } on Object {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Could not open WhatsApp.')),
        );
      }
    } finally {
      if (mounted) setState(() => _dispatching = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final text = '${_summary?['whatsappText'] ?? ''}';
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(Icons.summarize_outlined, color: AppColors.primary),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    'Owner Daily Summary',
                    style: AppTypography.sectionTitle,
                  ),
                ),
                IconButton(
                  icon: const Icon(Icons.close_rounded),
                  onPressed: () => Navigator.pop(context),
                ),
              ],
            ),
            Text(
              'Zero-PII snapshot with totals & payment mode shares.',
              style: AppTypography.caption,
            ),
            const SizedBox(height: 12),
            if (_loading)
              const Padding(
                padding: EdgeInsets.all(24),
                child: Center(child: CircularProgressIndicator()),
              )
            else if (_error != null)
              Row(
                children: [
                  Expanded(
                    child: Text(
                      _error!,
                      style:
                          AppTypography.body.copyWith(color: AppColors.danger),
                    ),
                  ),
                  TextButton(onPressed: _load, child: const Text('Retry')),
                ],
              )
            else ...[
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: AppColors.background,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppColors.border),
                ),
                child: SelectableText(
                  text,
                  style: AppTypography.caption.copyWith(
                    color: AppColors.textPrimary,
                    height: 1.45,
                  ),
                ),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: () async {
                        await Clipboard.setData(ClipboardData(text: text));
                        if (context.mounted) {
                          ScaffoldMessenger.of(context).showSnackBar(
                            const SnackBar(content: Text('Summary copied')),
                          );
                        }
                      },
                      icon: const Icon(Icons.copy_rounded, size: 17),
                      label: const Text('Copy'),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: FilledButton.icon(
                      onPressed: _dispatching ? null : _shareWhatsApp,
                      style: FilledButton.styleFrom(
                        backgroundColor: AppColors.success,
                      ),
                      icon: const Icon(Icons.share_rounded, size: 17),
                      label: Text(_dispatching ? 'Saving...' : 'WhatsApp'),
                    ),
                  ),
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }
}
