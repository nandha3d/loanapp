import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:printing/printing.dart';
import 'package:zolofund/core/l10n/app_strings.dart' show AppLangX;
import 'package:zolofund/core/l10n/language_controller.dart';
import 'package:zolofund/core/theme/app_colors.dart';
import 'package:zolofund/core/theme/app_tokens.dart';
import 'package:zolofund/core/theme/app_typography.dart';
import 'package:zolofund/data/services/chit_service.dart';

/// Opens a full-height modal bottom sheet rendering the server-side themed
/// Period Settlement Report PDF with an inline 6-language pill switcher before
/// downloading or sharing.
Future<void> showChitPeriodReportPreviewSheet(
  BuildContext context, {
  required String groupId,
  required String auctionId,
  required int periodNumber,
}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    backgroundColor: Theme.of(context).colorScheme.surface,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
    ),
    builder: (_) => FractionallySizedBox(
      heightFactor: 0.92,
      child: ChitPeriodReportPreviewSheet(
        groupId: groupId,
        auctionId: auctionId,
        periodNumber: periodNumber,
      ),
    ),
  );
}

class ChitPeriodReportPreviewSheet extends ConsumerStatefulWidget {
  const ChitPeriodReportPreviewSheet({
    super.key,
    required this.groupId,
    required this.auctionId,
    required this.periodNumber,
  });

  final String groupId;
  final String auctionId;
  final int periodNumber;

  @override
  ConsumerState<ChitPeriodReportPreviewSheet> createState() =>
      _ChitPeriodReportPreviewSheetState();
}

class _ChitPeriodReportPreviewSheetState
    extends ConsumerState<ChitPeriodReportPreviewSheet> {
  late String _langCode;
  Future<Uint8List>? _pdfFuture;

  static const _languages = <({String code, String label})>[
    (code: 'en', label: 'English'),
    (code: 'ta', label: 'தமிழ்'),
    (code: 'hi', label: 'हिन्दी'),
    (code: 'te', label: 'తెలుగు'),
    (code: 'kn', label: 'ಕನ್ನಡ'),
    (code: 'ml', label: 'മലയാളം'),
  ];

  @override
  void initState() {
    super.initState();
    _langCode = ref.read(languageProvider).code;
    _loadPdf();
  }

  void _loadPdf() {
    _pdfFuture = ref.read(chitServiceProvider).downloadPeriodReportPdf(
          widget.groupId,
          widget.auctionId,
          lang: _langCode,
        );
  }

  void _selectLang(String code) {
    if (_langCode == code) return;
    setState(() {
      _langCode = code;
      _loadPdf();
    });
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final t = T.of(ref);

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 8, 8),
          child: Row(
            children: [
              Icon(Icons.picture_as_pdf_rounded, color: scheme.primary),
              const SizedBox(width: 8),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '${t.x('chit.live.period')} ${widget.periodNumber} · '
                      '${t.x('chit.report.title')}',
                      style: AppTypography.sectionTitle,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                    Text(
                      t.x('chit.report.select_language'),
                      style: AppTypography.caption,
                    ),
                  ],
                ),
              ),
              IconButton(
                onPressed: () => Navigator.of(context).pop(),
                icon: const Icon(Icons.close_rounded),
                tooltip: MaterialLocalizations.of(context).closeButtonTooltip,
              ),
            ],
          ),
        ),
        // Oval capsule 6-language pill selector
        Container(
          margin: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
          padding: const EdgeInsets.all(5),
          decoration: BoxDecoration(
            color: scheme.primary.withAlpha(18),
            borderRadius: BorderRadius.circular(999),
            border: Border.all(color: scheme.outlineVariant),
          ),
          child: SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: _languages.map((lang) {
                final selected = lang.code == _langCode;
                return Padding(
                  padding: const EdgeInsets.only(right: 6),
                  child: InkWell(
                    borderRadius: BorderRadius.circular(999),
                    onTap: () => _selectLang(lang.code),
                    child: AnimatedContainer(
                      duration: const Duration(milliseconds: 180),
                      padding: const EdgeInsets.symmetric(
                        horizontal: 14,
                        vertical: 7,
                      ),
                      decoration: BoxDecoration(
                        color: selected ? scheme.primary : scheme.surface,
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(
                          color: selected
                              ? scheme.primary
                              : scheme.outlineVariant,
                          width: 1.2,
                        ),
                      ),
                      child: Text(
                        lang.label,
                        style: AppTypography.caption.copyWith(
                          color: selected ? scheme.onPrimary : scheme.onSurface,
                          fontWeight:
                              selected ? FontWeight.w700 : FontWeight.w600,
                        ),
                      ),
                    ),
                  ),
                );
              }).toList(growable: false),
            ),
          ),
        ),
        const SizedBox(height: 8),
        Expanded(
          child: FutureBuilder<Uint8List>(
            future: _pdfFuture,
            builder: (context, snapshot) {
              if (snapshot.connectionState == ConnectionState.waiting) {
                return const Center(child: CircularProgressIndicator());
              }
              if (snapshot.hasError || !snapshot.hasData) {
                return Center(
                  child: Padding(
                    padding: const EdgeInsets.all(24),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(
                          Icons.error_outline_rounded,
                          size: 40,
                          color: AppColors.danger,
                        ),
                        const SizedBox(height: 10),
                        Text(
                          snapshot.error?.toString() ??
                              t.x('chit.report.load_failed'),
                          textAlign: TextAlign.center,
                          style: AppTypography.body,
                        ),
                        const SizedBox(height: 12),
                        OutlinedButton.icon(
                          onPressed: () => setState(_loadPdf),
                          icon: const Icon(Icons.refresh_rounded),
                          label: Text(t.x('common.retry')),
                        ),
                      ],
                    ),
                  ),
                );
              }
              final bytes = snapshot.data!;
              return Container(
                margin: const EdgeInsets.fromLTRB(12, 0, 12, 12),
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(AppTokens.radius),
                  border: Border.all(color: scheme.outlineVariant),
                ),
                clipBehavior: Clip.antiAlias,
                child: PdfPreview(
                  build: (_) async => bytes,
                  canChangePageFormat: false,
                  canChangeOrientation: false,
                  canDebug: false,
                  allowPrinting: true,
                  allowSharing: true,
                  pdfFileName:
                      'period-${widget.periodNumber}-$_langCode-report.pdf',
                ),
              );
            },
          ),
        ),
      ],
    );
  }
}
