import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:zolofund/core/auth/auth_controller.dart';
import 'package:zolofund/core/l10n/language_controller.dart';
import 'package:zolofund/core/network/dio_client.dart';
import 'package:zolofund/data/services/mobile_parity.dart';
import 'package:zolofund/shared/constants/endpoints.dart';

class AutoOfficeScreen extends ConsumerWidget {
  const AutoOfficeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(authControllerProvider).user;
    final enabled =
        ref.watch(mobileParityProvider).asData?.value.contains('office') ==
            true;
    return Scaffold(
      appBar: AppBar(title: Text(T.of(ref).x('enterprise.autoOffice'))),
      body: !enabled || user == null
          ? const SizedBox.shrink()
          : _Book(
              key: ValueKey(
                (user.id, user.tenantSlug, user.branchId, user.appType, user.gpsTrackingEnabled),
              ),
            ),
    );
  }
}

class _Book extends ConsumerStatefulWidget {
  const _Book({super.key});
  @override
  ConsumerState<_Book> createState() => _BookState();
}

class _BookState extends ConsumerState<_Book> {
  final rows = <Map<String, dynamic>>[];
  String kind = 'documents';
  String? next;
  int months = 6;
  bool busy = false, failed = false, blocked = false;

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load({bool more = false, Map<String, dynamic>? change}) async {
    if (busy || !mounted) return;
    setState(() {
      busy = true;
      failed = false;
    });
    try {
      final dio = ref.read(dioProvider);
      if (change != null) {
        final saved = await dio.post<Map<String, dynamic>>(
          Endpoints.autoOffice,
          data: change,
        );
        unwrapEnvelope(saved, (_) => null);
        if (!mounted) return;
      }
      final response = await dio.get<Map<String, dynamic>>(
        Endpoints.autoOffice,
        queryParameters: {
          'kind': kind,
          'months': months,
          if (more) 'cursor': next,
        },
      );
      if (!mounted) return;
      final book = unwrapEnvelope(response, (dynamic value) => value as Map);
      if (!more) rows.clear();
      rows.addAll((book['rows'] as List).cast<Map<String, dynamic>>());
      next = book['next'] as String?;
      blocked = book['blocked'] == true;
    } catch (_) {
      failed = true;
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> partner(String type, [Map<String, dynamic>? row]) async {
    final t = T.of(ref);
    final form = GlobalKey<FormState>();
    final values = <String, dynamic>{'type': type};
    final result = await showDialog<String>(
      context: context,
      builder: (dialog) => AlertDialog(
        scrollable: true,
        title: Text(t.x('enterprise.partners')),
        content: Form(
          key: form,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              DropdownButtonFormField<String>(
                initialValue: type,
                items: [
                  for (final v in ['broker', 'dealer'])
                    DropdownMenuItem(
                      value: v,
                      child: Text(t.x('enterprise.$v')),
                    ),
                ],
                onChanged: (v) => values['type'] = v,
              ),
              for (final (key, label) in [
                ('name', 'enterprise.partnerName'),
                ('phone', 'fld.phone'),
                ('address', 'fld.address'),
                ('commissionRate', 'hp.commission'),
                ('notes', 'loan.remarks'),
              ])
                TextFormField(
                  initialValue: row?[key]?.toString() ?? '',
                  keyboardType: key == 'commissionRate'
                      ? const TextInputType.numberWithOptions(
                          decimal: true,
                        )
                      : key == 'phone'
                          ? TextInputType.phone
                          : null,
                  maxLength: key == 'name'
                      ? 190
                      : key == 'phone'
                          ? 40
                          : 2000,
                  decoration: InputDecoration(
                    labelText: t.x(label),
                    counterText: '',
                  ),
                  validator: (s) {
                    final raw = s!.trim();
                    if (key == 'name' && raw.isEmpty) return t.x(label);
                    if (key == 'commissionRate' && raw.isNotEmpty) {
                      final n = num.tryParse(raw);
                      if (n == null || !n.isFinite || n < 0 || n > 100) {
                        return t.x('err.enter_valid_amount');
                      }
                    }
                    return null;
                  },
                  onSaved: (s) => values[key] = key == 'commissionRate'
                      ? num.tryParse(s!.trim())
                      : s!.trim().isEmpty
                          ? null
                          : s.trim(),
                ),
              if (row != null)
                DropdownButtonFormField<String>(
                  initialValue: row['status'] as String,
                  items: [
                    for (final v in ['active', 'inactive'])
                      DropdownMenuItem(
                        value: v,
                        child: Text(t.x('status.$v')),
                      ),
                  ],
                  onChanged: (v) => values['status'] = v,
                ),
            ],
          ),
        ),
        actions: [
          if (row != null)
            IconButton(
              tooltip: t.x('act.delete'),
              icon: const Icon(Icons.delete_outline),
              onPressed: () async {
                final confirmed = await showDialog<bool>(
                  context: dialog,
                  builder: (c) => AlertDialog(
                    title: Text(t.x('act.delete')),
                    content: Text(row['name'].toString()),
                    actions: [
                      TextButton(
                        onPressed: () => Navigator.pop(c, false),
                        child: Text(t.x('common.cancel')),
                      ),
                      FilledButton(
                        onPressed: () => Navigator.pop(c, true),
                        child: Text(t.x('coll.confirm')),
                      ),
                    ],
                  ),
                );
                if (confirmed == true && dialog.mounted) {
                  Navigator.pop(dialog, 'archive');
                }
              },
            ),
          TextButton(
            onPressed: () => Navigator.pop(dialog),
            child: Text(t.x('common.cancel')),
          ),
          FilledButton(
            onPressed: () {
              if (!form.currentState!.validate()) return;
              form.currentState!.save();
              Navigator.pop(
                dialog,
                row == null ? 'partner' : 'rename',
              );
            },
            child: Text(t.x('common.save')),
          ),
        ],
      ),
    );
    if (mounted && result != null) {
      await load(
        change: {
          if (result != 'archive') ...values,
          'action': result,
          if (row != null) ...{'id': row['id'], 'updatedAt': row['updatedAt']},
        },
      );
    }
  }

  Future<void> follow(Map<String, dynamic> row, {bool finish = false}) async {
    final task = row['task'] as Map?;
    String? due = task?['due'] as String?;
    final tab = kind;
    if (!finish) {
      final date = await showDatePicker(
        context: context,
        firstDate: DateTime.now(),
        lastDate: DateTime(9999, 12, 31),
      );
      if (!mounted || date == null) return;
      due = date.toIso8601String().split('T').first;
    }
    await load(
      change: {
        'action': 'follow',
        'kind': tab,
        'subjectId': row['id'],
        'due': due,
        'done': finish,
        'months': months,
        'revision': task?['revision'] ?? 0,
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final t = T.of(ref);
    return RefreshIndicator(
      onRefresh: () => load(),
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.all(16),
        children: [
          Wrap(
            spacing: 8,
            runSpacing: 4,
            children: [
              for (final tab in [
                'documents',
                if (ref.watch(authControllerProvider).user?.gpsTrackingEnabled == true) 'gps',
                'termination',
                'dormant',
                'partners',
              ])
                ChoiceChip(
                  avatar: Icon(
                      switch (tab) {
                        'documents' => Icons.folder_open_outlined,
                        'gps' => Icons.gps_fixed_rounded,
                        'termination' => Icons.task_alt,
                        'dormant' => Icons.pause_circle_outline,
                        _ => Icons.groups_outlined
                      },
                      size: 18),
                  showCheckmark: false,
                  shape: const StadiumBorder(),
                  label: Text(t.x('enterprise.$tab')),
                  selected: tab == kind,
                  onSelected: busy
                      ? null
                      : (_) {
                          if (tab == kind) return;
                          setState(() {
                            kind = tab;
                            rows.clear();
                            next = null;
                            blocked = false;
                          });
                          load();
                        },
                ),
            ],
          ),
          if (kind == 'dormant')
            Wrap(
              spacing: 8,
              children: [
                for (final n in [6, 12])
                  ChoiceChip(
                    label: Text('$n ${t.x('enterprise.officeMonths')}'),
                    selected: months == n,
                    onSelected: busy
                        ? null
                        : (_) {
                            setState(() {
                              months = n;
                              rows.clear();
                            });
                            load();
                          },
                  ),
              ],
            ),
          if (kind == 'partners')
            Wrap(
              spacing: 8,
              children: [
                for (final type in ['dealer', 'broker'])
                  OutlinedButton.icon(
                    icon: const Icon(Icons.add),
                    label: Text(t.x('enterprise.$type')),
                    onPressed: busy ? null : () => partner(type),
                  ),
              ],
            ),
          if (busy) const LinearProgressIndicator(),
          if (blocked) Text(t.x('enterprise.dayBlocked')),
          if (failed)
            TextButton.icon(
              icon: const Icon(Icons.refresh),
              onPressed: () => load(),
              label: Text('${t.x('common.error')} · ${t.x('common.retry')}'),
            )
          else ...[
            if (!busy && rows.isEmpty)
              Padding(
                padding: const EdgeInsets.all(24),
                child: Center(child: Text(t.x('common.no_data'))),
              ),
            for (final row in rows) item(row),
            if (next != null)
              OutlinedButton(
                onPressed: busy ? null : () => load(more: true),
                child: Text(t.x('pen.next_page')),
              ),
          ],
        ],
      ),
    );
  }

  Widget item(Map<String, dynamic> row) {
    final t = T.of(ref);
    final task = row['task'] as Map?;
    final done = task?['done'] == true;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Divider(
            height: 32, color: Theme.of(context).colorScheme.outlineVariant),
        Text(
          row['name'] as String,
          style: Theme.of(context).textTheme.titleMedium,
        ),
        Text(
          kind == 'partners'
              ? [
                  t.x('enterprise.${row['type']}'),
                  t.x('status.${row['status']}'),
                  row['phone'],
                  if (row['commissionRate'] != null)
                    '${row['commissionRate']}%',
                ].whereType<String>().join(' · ')
              : row['code'].toString(),
        ),
        if (kind == 'partners')
          IconButton(
            tooltip: t.x('enterprise.partnerName'),
            icon: const Icon(Icons.edit_outlined),
            onPressed: busy ? null : () => partner(row['type'] as String, row),
          ),
        if (task != null)
          Text(
            [
              task['owner'],
              task['due'],
              t.x(done ? 'enterprise.taskDone' : 'enterprise.taskOpen'),
            ].whereType<String>().join(' · '),
          ),
        if (row['canEdit'] == true)
          Wrap(
            spacing: 8,
            children: [
              TextButton(
                onPressed: busy ? null : () => follow(row),
                child: Text(t.x('enterprise.taskClaim')),
              ),
              if (task != null && !done)
                FilledButton.tonal(
                  onPressed: busy ? null : () => follow(row, finish: true),
                  child: Text(t.x('enterprise.taskClose')),
                ),
            ],
          ),
      ],
    );
  }
}
