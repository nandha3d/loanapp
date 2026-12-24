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
                (user.id, user.tenantSlug, user.branchId, user.appType),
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
    String name = row?['name'] as String? ?? '';
    final result = await showDialog<String>(
      context: context,
      builder: (dialog) => AlertDialog(
        scrollable: true,
        title: Text(t.x('enterprise.$type')),
        content: TextFormField(
          initialValue: name,
          maxLength: 190,
          onChanged: (value) => name = value.trim(),
          decoration: InputDecoration(labelText: t.x('enterprise.partnerName')),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialog),
            child: Text(t.x('common.cancel')),
          ),
          FilledButton(
            onPressed: () {
              if (name.isNotEmpty) Navigator.pop(dialog, name);
            },
            child: Text(t.x('common.save')),
          ),
        ],
      ),
    );
    if (mounted && result != null) {
      await load(change: {
        'name': result,
        if (row == null) ...{
          'action': 'partner',
          'type': type
        } else ...{
          'action': 'rename',
          'id': row['id'],
          'updatedAt': row['updatedAt']
        },
      });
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
                'gps',
                'termination',
                'dormant',
                'partners',
              ])
                ChoiceChip(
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
        const Divider(height: 24),
        Text(
          row['name'] as String,
          style: Theme.of(context).textTheme.titleMedium,
        ),
        Text(
          kind == 'partners'
              ? t.x('enterprise.${row['type']}')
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
