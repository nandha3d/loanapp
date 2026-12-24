import 'package:flutter/material.dart';
import 'package:zolofund/features/loans/gold_rates_screen.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:zolofund/core/auth/auth_controller.dart';
import 'package:zolofund/core/l10n/language_controller.dart';
import 'package:zolofund/data/services/gold_service.dart';

final _goldMasterProvider = FutureProvider.autoDispose((ref) {
  ref.watch(authControllerProvider);
  return ref.watch(goldServiceProvider).master();
});

class GoldMasterScreen extends ConsumerWidget {
  const GoldMasterScreen({super.key});

  Future<void> _edit(BuildContext context, WidgetRef ref, String kind,
      String label, Map<String, dynamic>? row) async {
    final t = T.of(ref);
    var name = row?['name']?.toString() ?? '';
    var purity = row?['purityKarat']?.toString() ?? '';
    var metal = row?['metal']?.toString() ?? 'gold';
    final sortOrder = row?['sortOrder'] as int?;
    final form = GlobalKey<FormState>();
    final data = await showDialog<Map<String, dynamic>>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: Text(label),
        content: Form(
          key: form,
          child: SingleChildScrollView(
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              TextFormField(
                initialValue: name,
                autofocus: true,
                decoration: InputDecoration(labelText: t.x('gold.master.name')),
                validator: (value) => value?.trim().isNotEmpty == true
                    ? null
                    : t.x('gold.master.name'),
                onSaved: (value) => name = value!.trim(),
              ),
              if (kind == 'type')
                DropdownButtonFormField<String>(
                  initialValue: metal,
                  items: [
                    DropdownMenuItem(
                        value: 'gold', child: Text(t.x('gold.metal'))),
                    DropdownMenuItem(
                        value: 'silver', child: Text(t.x('gold.silver'))),
                  ],
                  onChanged: (v) => metal = v ?? metal,
                ),
              if (kind == 'spec')
                TextFormField(
                  initialValue: purity,
                  decoration:
                      InputDecoration(labelText: t.x('gold.field.purity')),
                  onSaved: (value) => purity = value?.trim() ?? '',
                ),
            ]),
          ),
        ),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(dialog),
              child: Text(t.x('common.cancel'))),
          if (row != null)
            IconButton(
              tooltip: MaterialLocalizations.of(dialog).deleteButtonTooltip,
              onPressed: () => Navigator.pop(dialog, {
                'kind': kind,
                'id': row['id'],
                'isActive': false,
              }),
              icon: const Icon(Icons.archive_outlined),
            ),
          FilledButton(
            onPressed: () {
              if (!form.currentState!.validate()) return;
              form.currentState!.save();
              Navigator.pop(dialog, {
                'kind': kind,
                if (kind == 'type') 'metal': metal,
                if (kind == 'spec') 'purityKarat': purity,
                if (sortOrder != null) 'sortOrder': sortOrder,
                if (row != null) 'id': row['id'],
                'name': name,
              });
            },
            child: Text(t.x('common.save')),
          ),
        ],
      ),
    );
    if (data == null || !context.mounted) return;
    try {
      await ref.read(goldServiceProvider).saveMaster(data);
      if (context.mounted) ref.invalidate(_goldMasterProvider);
    } catch (_) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(t.x('common.error'))),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = T.of(ref);
    return Scaffold(
      appBar: AppBar(title: Text(t.x('gold.master.title'))),
      body: ref.watch(_goldMasterProvider).when(
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (_, __) => Center(
                child: TextButton.icon(
              onPressed: () => ref.invalidate(_goldMasterProvider),
              icon: const Icon(Icons.refresh),
              label: Text(t.x('common.error')),
            )),
            data: (master) => ListView(
              padding: const EdgeInsets.all(16),
              children: [
                ListTile(
                  leading: const Icon(Icons.tune),
                  title: Text(t.x('gold.rates')),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () =>
                      Navigator.of(context).push(MaterialPageRoute<void>(
                    builder: (_) => const GoldRatesScreen(),
                  )),
                ),
                for (final (kind, labelKey, rows) in [
                  ('type', 'gold.master.types', master.ornamentTypes),
                  ('spec', 'gold.master.specs', master.ornamentSpecs),
                  ('bank', 'gold.master.banks', master.bankNames),
                ])
                  Card(
                      child: ExpansionTile(
                    title: Text(t.x(labelKey)),
                    children: [
                      for (final row in rows)
                        ListTile(
                          title: Text(row['name']?.toString() ?? ''),
                          subtitle: kind == 'type'
                              ? Text(t.x(row['metal'] == 'silver'
                                  ? 'gold.silver'
                                  : 'gold.metal'))
                              : null,
                          trailing: const Icon(Icons.edit_outlined),
                          onTap: () =>
                              _edit(context, ref, kind, t.x(labelKey), row),
                        ),
                      ListTile(
                        leading: const Icon(Icons.add),
                        title: Text(t.x(labelKey)),
                        onTap: () =>
                            _edit(context, ref, kind, t.x(labelKey), null),
                      ),
                    ],
                  )),
              ],
            ),
          ),
    );
  }
}
