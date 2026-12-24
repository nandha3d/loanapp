import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:zolofund/core/l10n/language_controller.dart';
import 'package:zolofund/core/network/dio_client.dart';
import 'package:zolofund/data/models/user.dart';
import 'package:zolofund/data/services/mobile_parity.dart';
import 'package:zolofund/shared/constants/endpoints.dart';

class ModuleRequestsScreen extends ConsumerStatefulWidget {
  const ModuleRequestsScreen({super.key});

  @override
  ConsumerState<ModuleRequestsScreen> createState() => _RequestsState();
}

class _RequestsState extends ConsumerState<ModuleRequestsScreen> {
  final reason = TextEditingController();
  String? selected;
  Map<String, dynamic>? book;
  bool busy = false;
  bool failed = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    reason.dispose();
    super.dispose();
  }

  Future<void> _load({bool submit = false}) async {
    if (busy) return;
    setState(() => busy = true);
    try {
      final dio = ref.read(dioProvider);
      final response = submit
          ? await dio.post<Map<String, dynamic>>(Endpoints.moduleRequests,
              data: {'appType': selected, 'reason': reason.text.trim()})
          : await dio.get<Map<String, dynamic>>(Endpoints.moduleRequests);
      if (!mounted) return;
      book = unwrapEnvelope(
          response, (dynamic d) => Map<String, dynamic>.from(d as Map));
      failed = false;
      selected = null;
      reason.clear();
    } catch (_) {
      failed = true;
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = T.of(ref);
    final allowed =
        ref.watch(mobileParityProvider).asData?.value.contains('requests') ==
            true;
    final history = (book?['history'] as List? ?? []).whereType<Map<dynamic, dynamic>>();
    final modules = (book?['available'] as List? ?? [])
        .whereType<String>()
        .where(AppType.isSupported);
    return Scaffold(
      appBar: AppBar(title: Text(t.x('enterprise.moduleRequests')), actions: [
        IconButton(
            tooltip:
                MaterialLocalizations.of(context).refreshIndicatorSemanticLabel,
            onPressed: busy || !allowed ? null : () => _load(),
            icon: const Icon(Icons.refresh)),
      ]),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        if (busy) const LinearProgressIndicator(),
        if (failed || !allowed) ...[
          Text(t.x('enterprise.refreshFailed')),
          if (allowed)
            TextButton(
                onPressed: busy ? null : () => _load(),
                child: Text(t.x('common.retry'))),
        ] else if (book != null) ...[
          if (modules.isNotEmpty) ...[
            Wrap(spacing: 8, children: [
              for (final key in modules)
                ChoiceChip(
                    label: Text(t.x('staff.module.$key')),
                    selected: selected == key,
                    onSelected:
                        busy ? null : (_) => setState(() => selected = key)),
            ]),
            TextField(
                controller: reason,
                enabled: !busy,
                decoration: InputDecoration(
                    labelText: t.x('enterprise.requestReason'))),
            const SizedBox(height: 12),
            FilledButton(
                onPressed:
                    selected == null || busy ? null : () => _load(submit: true),
                child: Text(t.x('btn.submit'))),
            const Divider(),
          ],
          if (history.isEmpty) Text(t.x('enterprise.noRequests')),
          for (final row in history)
            ListTile(
                title: Text(t.x("staff.module.${row['appType']}")),
                subtitle: Text(
                    "${row['createdAt'].toString().split('T').first} · ${t.x("status.${row['status']}")}")),
        ],
      ]),
    );
  }
}
