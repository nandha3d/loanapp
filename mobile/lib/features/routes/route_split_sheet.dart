import 'package:zolofund/core/l10n/customer_error.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:zolofund/core/network/api_exception.dart';
import 'package:zolofund/core/network/dio_client.dart';
import 'package:zolofund/core/theme/app_colors.dart';
import 'package:zolofund/core/theme/app_typography.dart';
import 'package:zolofund/data/models/route_model.dart';
import 'package:zolofund/data/repositories/customer_repository.dart';
import 'package:zolofund/shared/constants/endpoints.dart';

/// Atomic Route Split & borrower reassignment wizard (`POST /api/v1/routes/split`,
/// ILP-REQ-015, SCOPE-14). Preview first, then explicit execute confirmation.
class RouteSplitSheet extends ConsumerStatefulWidget {
  const RouteSplitSheet({super.key, required this.routes});
  final List<AppRoute> routes;

  static Future<bool?> show(BuildContext context, List<AppRoute> routes) {
    return showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (_) => RouteSplitSheet(routes: routes),
    );
  }

  @override
  ConsumerState<RouteSplitSheet> createState() => _RouteSplitSheetState();
}

class _RouteSplitSheetState extends ConsumerState<RouteSplitSheet> {
  String? _sourceRouteId;
  String? _targetRouteId;
  final _newNameCtrl = TextEditingController();
  final _reasonCtrl = TextEditingController();
  final Set<String> _selectedCustomerIds = {};
  List<Map<String, dynamic>> _customers = const [];
  bool _loadingCustomers = false;
  bool _submitting = false;
  Map<String, dynamic>? _preview;
  String? _error;

  @override
  void dispose() {
    _newNameCtrl.dispose();
    _reasonCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadSourceCustomers(String routeId) async {
    setState(() {
      _sourceRouteId = routeId;
      _loadingCustomers = true;
      _selectedCustomerIds.clear();
      _preview = null;
      _error = null;
    });
    try {
      final list = await ref.read(customerRepositoryProvider).list(
            routeId: routeId,
          );
      if (!mounted) return;
      setState(() {
        _customers = list
            .map((c) => {
                  'id': c.id,
                  'name': c.name,
                  'code': c.customerCode,
                },)
            .toList(growable: false);
        _loadingCustomers = false;
      });
    } on Object catch (e) {
      if (!mounted) return;
      setState(() {
        _error = customerError(context, e);
        _loadingCustomers = false;
      });
    }
  }

  Future<void> _callSplit(String mode) async {
    if (_sourceRouteId == null || _selectedCustomerIds.isEmpty) {
      setState(() => _error = 'Pick a source route and at least one customer.');
      return;
    }
    if (_targetRouteId == null && _newNameCtrl.text.trim().isEmpty) {
      setState(() => _error = 'Select an existing target route or enter a new route name.');
      return;
    }
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final dio = ref.read(dioProvider);
      final res = await dio.post<Map<String, dynamic>>(
        Endpoints.routesSplit,
        data: {
          'mode': mode,
          'sourceRouteId': _sourceRouteId,
          if (_targetRouteId != null) 'targetRouteId': _targetRouteId,
          if (_targetRouteId == null)
            'newTargetRouteName': _newNameCtrl.text.trim(),
          'customerIds': _selectedCustomerIds.toList(),
          if (_reasonCtrl.text.trim().isNotEmpty)
            'reason': _reasonCtrl.text.trim(),
        },
      );
      final data = unwrapEnvelope<Map<String, dynamic>>(
        res,
        (dynamic d) => Map<String, dynamic>.from(d as Map),
      );
      if (!mounted) return;
      if (mode == 'preview') {
        setState(() {
          _preview = data;
          _submitting = false;
        });
      } else {
        Navigator.of(context).pop(true);
      }
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _error = customerError(context, e);
        _submitting = false;
      });
    } on Object {
      if (!mounted) return;
      setState(() {
        _error = 'Route split failed.';
        _submitting = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final targets =
        widget.routes.where((r) => r.id != _sourceRouteId).toList();
    return Padding(
      padding: EdgeInsets.fromLTRB(
        16,
        12,
        16,
        16 + MediaQuery.viewInsetsOf(context).bottom,
      ),
      child: SizedBox(
        height: MediaQuery.sizeOf(context).height * 0.8,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(Icons.call_split_rounded, color: AppColors.primary),
                const SizedBox(width: 8),
                Expanded(
                  child: Text('Split Route', style: AppTypography.sectionTitle),
                ),
                IconButton(
                  icon: const Icon(Icons.close_rounded),
                  onPressed: () => Navigator.pop(context),
                ),
              ],
            ),
            Expanded(
              child: ListView(
                children: [
                  DropdownButtonFormField<String>(
                    initialValue: _sourceRouteId,
                    decoration: const InputDecoration(
                      labelText: 'Source route',
                      border: OutlineInputBorder(),
                    ),
                    items: widget.routes
                        .map(
                          (r) => DropdownMenuItem(
                            value: r.id,
                            child: Text(r.name),
                          ),
                        )
                        .toList(),
                    onChanged: (v) {
                      if (v != null) _loadSourceCustomers(v);
                    },
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<String?>(
                    initialValue: _targetRouteId,
                    decoration: const InputDecoration(
                      labelText: 'Target route (or leave blank to create new)',
                      border: OutlineInputBorder(),
                    ),
                    items: [
                      const DropdownMenuItem<String?>(
                        value: null,
                        child: Text('Create new route'),
                      ),
                      ...targets.map(
                        (r) => DropdownMenuItem<String?>(
                          value: r.id,
                          child: Text(r.name),
                        ),
                      ),
                    ],
                    onChanged: (v) => setState(() {
                      _targetRouteId = v;
                      _preview = null;
                    }),
                  ),
                  if (_targetRouteId == null) ...[
                    const SizedBox(height: 12),
                    TextField(
                      controller: _newNameCtrl,
                      decoration: const InputDecoration(
                        labelText: 'New target route name',
                        border: OutlineInputBorder(),
                      ),
                    ),
                  ],
                  const SizedBox(height: 12),
                  TextField(
                    controller: _reasonCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Reason (optional)',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 12),
                  Text(
                    'Select customers (${_selectedCustomerIds.length})',
                    style: AppTypography.bodyLarge
                        .copyWith(fontWeight: FontWeight.w700),
                  ),
                  const SizedBox(height: 6),
                  if (_loadingCustomers)
                    const Padding(
                      padding: EdgeInsets.all(16),
                      child: Center(child: CircularProgressIndicator()),
                    )
                  else if (_customers.isEmpty)
                    Text(
                      _sourceRouteId == null
                          ? 'Choose a source route first.'
                          : 'No customers on this route.',
                      style: AppTypography.caption,
                    )
                  else
                    for (final c in _customers)
                      CheckboxListTile(
                        dense: true,
                        value: _selectedCustomerIds.contains(c['id']),
                        title: Text('${c['name']}'),
                        subtitle: Text('${c['code']}'),
                        onChanged: (checked) {
                          setState(() {
                            _preview = null;
                            if (checked == true) {
                              _selectedCustomerIds.add('${c['id']}');
                            } else {
                              _selectedCustomerIds.remove('${c['id']}');
                            }
                          });
                        },
                      ),
                  if (_preview != null) ...[
                    const SizedBox(height: 10),
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: AppColors.infoBg,
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Text(
                        'Preview ready: ${_preview!['customersToMove'] ?? _selectedCustomerIds.length} customer(s) will move atomically.',
                        style: AppTypography.body.copyWith(
                          color: AppColors.infoText,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ],
                  if (_error != null) ...[
                    const SizedBox(height: 10),
                    Text(
                      _error!,
                      style: AppTypography.caption
                          .copyWith(color: AppColors.danger),
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed: _submitting ? null : () => _callSplit('preview'),
                    child: const Text('Preview'),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: FilledButton(
                    onPressed: (_submitting || _preview == null)
                        ? null
                        : () => _callSplit('execute'),
                    style: FilledButton.styleFrom(
                      backgroundColor: AppColors.primary,
                    ),
                    child: Text(_submitting ? 'Moving...' : 'Confirm Split'),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
