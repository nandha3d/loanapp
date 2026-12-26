import 'package:zolofund/core/l10n/customer_error.dart';
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:zolofund/core/network/api_exception.dart';
import 'package:zolofund/core/network/dio_client.dart';
import 'package:zolofund/core/theme/app_colors.dart';
import 'package:zolofund/core/theme/app_typography.dart';
import 'package:zolofund/shared/constants/endpoints.dart';

/// Global scoped omni-search bottom sheet (`GET /api/v1/search`, ILP-REQ-018).
/// Plaintext 12-digit Aadhaar numbers are rejected cleanly server-side without echoing.
class OmniSearchSheet extends ConsumerStatefulWidget {
  const OmniSearchSheet({super.key});

  static Future<void> show(BuildContext context) {
    return showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (_) => const OmniSearchSheet(),
    );
  }

  @override
  ConsumerState<OmniSearchSheet> createState() => _OmniSearchSheetState();
}

class _OmniSearchSheetState extends ConsumerState<OmniSearchSheet> {
  final _ctrl = TextEditingController();
  Timer? _debounce;
  bool _loading = false;
  String? _error;
  List<Map<String, dynamic>> _results = const [];

  @override
  void dispose() {
    _debounce?.cancel();
    _ctrl.dispose();
    super.dispose();
  }

  void _onChanged(String value) {
    _debounce?.cancel();
    final q = value.trim();
    if (q.length < 2) {
      setState(() {
        _loading = false;
        _error = null;
        _results = const [];
      });
      return;
    }
    _debounce = Timer(const Duration(milliseconds: 280), () => _search(q));
  }

  Future<void> _search(String q) async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final dio = ref.read(dioProvider);
      final res = await dio.get<Map<String, dynamic>>(
        Endpoints.omniSearch,
        queryParameters: {'q': q, 'limit': 12},
      );
      final data = unwrapEnvelope<Map<String, dynamic>>(
        res,
        (dynamic d) => Map<String, dynamic>.from(d as Map),
      );
      final rawList = (data['results'] as List<dynamic>? ?? const []);
      if (!mounted) return;
      setState(() {
        _results = rawList
            .whereType<Map<dynamic, dynamic>>()
            .map((m) => Map<String, dynamic>.from(m))
            .toList(growable: false);
        _loading = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _error = customerError(context, e);
        _results = const [];
        _loading = false;
      });
    } on Object {
      if (!mounted) return;
      setState(() {
        _error = 'Search failed. Please try again.';
        _loading = false;
      });
    }
  }

  void _openItem(Map<String, dynamic> item) {
    final type = '${item['type'] ?? ''}';
    final id = '${item['id'] ?? ''}';
    if (id.isEmpty) return;
    Navigator.of(context).pop();
    switch (type) {
      case 'customer':
        context.push('/customers/$id');
      case 'loan':
        context.push('/loans/$id');
      case 'vehicle':
        context.push('/vehicles/$id');
      default:
        break;
    }
  }

  IconData _iconFor(String type) => switch (type) {
        'customer' => Icons.person_outline_rounded,
        'loan' => Icons.account_balance_wallet_outlined,
        'vehicle' => Icons.directions_car_outlined,
        _ => Icons.search_rounded,
      };

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.viewInsetsOf(context).bottom;
    return Padding(
      padding: EdgeInsets.fromLTRB(16, 12, 16, 16 + bottomInset),
      child: SizedBox(
        height: MediaQuery.sizeOf(context).height * 0.72,
        child: Column(
          children: [
            Container(
              width: 36,
              height: 4,
              decoration: BoxDecoration(
                color: AppColors.border,
                borderRadius: BorderRadius.circular(2),
              ),
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                Icon(Icons.search_rounded, color: AppColors.primary, size: 22),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    'Quick Search',
                    style: AppTypography.sectionTitle,
                  ),
                ),
                IconButton(
                  icon: const Icon(Icons.close_rounded),
                  onPressed: () => Navigator.of(context).pop(),
                ),
              ],
            ),
            const SizedBox(height: 8),
            TextField(
              controller: _ctrl,
              autofocus: true,
              textInputAction: TextInputAction.search,
              onChanged: _onChanged,
              onSubmitted: (v) {
                if (v.trim().length >= 2) _search(v.trim());
              },
              decoration: InputDecoration(
                hintText: 'Name, code, phone, loan #, vehicle #',
                prefixIcon: const Icon(Icons.search_rounded),
                suffixIcon: _ctrl.text.isNotEmpty
                    ? IconButton(
                        icon: const Icon(Icons.clear_rounded),
                        onPressed: () {
                          _ctrl.clear();
                          _onChanged('');
                        },
                      )
                    : null,
                filled: true,
                fillColor: AppColors.background,
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(14),
                  borderSide: BorderSide(color: AppColors.border),
                ),
                enabledBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(14),
                  borderSide: BorderSide(color: AppColors.border),
                ),
              ),
            ),
            const SizedBox(height: 12),
            Expanded(
              child: _loading
                  ? const Center(child: CircularProgressIndicator())
                  : _error != null
                      ? Center(
                          child: Container(
                            padding: const EdgeInsets.all(14),
                            decoration: BoxDecoration(
                              color: AppColors.dangerBg,
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(
                                color: AppColors.danger.withAlpha(60),
                              ),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                const Icon(
                                  Icons.shield_outlined,
                                  color: AppColors.dangerText,
                                  size: 18,
                                ),
                                const SizedBox(width: 8),
                                Flexible(
                                  child: Text(
                                    _error!,
                                    style: AppTypography.body.copyWith(
                                      color: AppColors.dangerText,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        )
                      : _results.isEmpty
                          ? Center(
                              child: Text(
                                _ctrl.text.trim().length < 2
                                    ? 'Type at least 2 characters to search customers, loans, or vehicles.'
                                    : 'No matching records found.',
                                textAlign: TextAlign.center,
                                style: AppTypography.caption.copyWith(
                                  color: AppColors.textSecondary,
                                ),
                              ),
                            )
                          : ListView.separated(
                              itemCount: _results.length,
                              separatorBuilder: (_, __) => Divider(
                                height: 1,
                                color: AppColors.border,
                              ),
                              itemBuilder: (_, i) {
                                final item = _results[i];
                                final type = '${item['type'] ?? ''}';
                                final title = '${item['title'] ?? '—'}';
                                final subtitle = '${item['subtitle'] ?? ''}';
                                final badge = '${item['badge'] ?? type}';
                                return ListTile(
                                  contentPadding: const EdgeInsets.symmetric(
                                    horizontal: 4,
                                    vertical: 4,
                                  ),
                                  leading: Container(
                                    width: 40,
                                    height: 40,
                                    decoration: BoxDecoration(
                                      color: AppColors.primaryLight,
                                      borderRadius: BorderRadius.circular(12),
                                    ),
                                    child: Icon(
                                      _iconFor(type),
                                      color: AppColors.primaryDark,
                                      size: 20,
                                    ),
                                  ),
                                  title: Text(
                                    title,
                                    style: AppTypography.bodyLarge.copyWith(
                                      fontWeight: FontWeight.w700,
                                    ),
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                  subtitle: subtitle.isEmpty
                                      ? null
                                      : Text(
                                          subtitle,
                                          style: AppTypography.caption,
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                        ),
                                  trailing: Container(
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: 8,
                                      vertical: 3,
                                    ),
                                    decoration: BoxDecoration(
                                      color: AppColors.background,
                                      borderRadius: BorderRadius.circular(999),
                                      border: Border.all(
                                        color: AppColors.border,
                                      ),
                                    ),
                                    child: Text(
                                      badge.toUpperCase(),
                                      style: AppTypography.extraTiny.copyWith(
                                        color: AppColors.textSecondary,
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                  ),
                                  onTap: () => _openItem(item),
                                );
                              },
                            ),
            ),
          ],
        ),
      ),
    );
  }
}
