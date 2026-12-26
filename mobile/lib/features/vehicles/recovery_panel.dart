import 'package:zolofund/shared/widgets/finance_surfaces.dart';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:zolofund/core/auth/auth_controller.dart';
import 'package:zolofund/core/currency/currency_controller.dart';
import 'package:zolofund/core/l10n/language_controller.dart';
import 'package:zolofund/core/network/dio_client.dart';
import 'package:zolofund/shared/constants/endpoints.dart';

typedef _Row = Map<String, dynamic>;
final _recovery = FutureProvider.autoDispose.family((ref, String id) async {
  ref.watch(authControllerProvider);
  final res = await ref.watch(dioProvider).get<_Row>(Endpoints.recovery(id));
  return unwrapEnvelope(res, (d) => d as _Row);
});

class RecoveryPanel extends ConsumerWidget {
  const RecoveryPanel({super.key, required this.id, required this.onChanged});
  final String id;
  final VoidCallback onChanged;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = T.of(ref);
    final fmt = ref.watch(receiptCurrencyProvider);
    final theme = Theme.of(context);
    void refresh() {
      ref.invalidate(_recovery(id));
      onChanged();
    }

    return Card(
      elevation: 0,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
      color: theme.colorScheme.surfaceContainerLow,
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                const FinanceIcon(Icons.local_shipping_outlined),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    t.x('veh.recovery'),
                    style: theme.textTheme.titleMedium,
                  ),
                ),
                IconButton(
                  onPressed: refresh,
                  icon: const Icon(Icons.refresh),
                  tooltip: MaterialLocalizations.of(context)
                      .refreshIndicatorSemanticLabel,
                ),
              ],
            ),
            ref.watch(_recovery(id)).when(
                  loading: () => const LinearProgressIndicator(),
                  error: (_, __) => TextButton(
                    onPressed: refresh,
                    child: Text(t.x('common.retry')),
                  ),
                  data: (d) {
                    final episodes = (d['episodes'] as List).cast<_Row>();
                    final open = episodes
                        .where((e) => e['status'] == 'seized')
                        .firstOrNull;
                    Widget action(
                      String key,
                      IconData icon, {
                      bool primary = false,
                    }) {
                      final label = Text(t.x('veh.$key'));
                      Future<void> show() async {
                        final result = await Navigator.of(context).push<bool>(
                          MaterialPageRoute(
                            builder: (_) => _RecoveryForm(
                              id: id,
                              data: d,
                              action: key,
                              open: open,
                            ),
                          ),
                        );
                        if (context.mounted && result == true) refresh();
                      }

                      return primary
                          ? FilledButton.icon(
                              onPressed: show,
                              icon: Icon(icon),
                              label: label,
                            )
                          : OutlinedButton.icon(
                              onPressed: show,
                              icon: Icon(icon),
                              label: label,
                            );
                    }

                    String date(dynamic v) => DateFormat.yMMMd()
                        .format(DateTime.parse(v.toString()).toUtc());
                    String money(dynamic v) =>
                        fmt.format(num.parse(v.toString()));
                    return Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        if (open != null) ...[
                          Text(
                            open['yardLocation'].toString(),
                            style: theme.textTheme.titleLarge,
                          ),
                          Text(
                            [
                              date(open['seizedAt']),
                              money(open['seizingCharges']),
                            ].join(' · '),
                          ),
                          action(
                            'release',
                            Icons.lock_open,
                            primary: true,
                          ),
                        ] else if (d['status'] == 'active') ...[
                          if (d['loan'] == null)
                            if ((d['loans'] as List).isEmpty)
                              Text(t.x('veh.noLoan'))
                            else
                              action('link', Icons.link, primary: true)
                          else if (const {'active', 'overdue', 'npa'}
                              .contains(d['loan']['status']))
                            action(
                              'seize',
                              Icons.garage_outlined,
                              primary: true,
                            ),
                          if (d['repoFlag'] == true)
                            action('clear', Icons.flag_outlined)
                          else
                            action('flag', Icons.flag_outlined),
                        ],
                        for (final e in episodes)
                          ExpansionTile(
                            tilePadding: EdgeInsets.zero,
                            title: Text(
                              [
                                t.x(
                                  e['status'] == 'seized'
                                      ? 'veh.seized'
                                      : e['status'] == 'released'
                                          ? 'gold.status.released'
                                          : 'veh.recovery',
                                ),
                                date(e['seizedAt']),
                              ].join(' · '),
                            ),
                            expandedAlignment: Alignment.centerLeft,
                            expandedCrossAxisAlignment:
                                CrossAxisAlignment.start,
                            children: [
                              Text(e['yardLocation'].toString()),
                              Text(
                                '${t.x('veh.fee')} · ${money(e['seizingCharges'])}',
                              ),
                              for (final value in [
                                e['seizedBy']?['name'],
                                e['seizedByName'],
                                e['remarks'],
                              ])
                                if (value != null) Text(value.toString()),
                              if (e['releasedAt'] != null)
                                Text(
                                  [
                                    date(e['releasedAt']),
                                    e['releasedBy']?['name'],
                                  ].whereType<String>().join(' · '),
                                ),
                              if (e['payment'] != null)
                                Text(
                                  [
                                    t.x('veh.collected'),
                                    money(e['payment']['amount']),
                                    t.x("pen.mode_${e['payment']['paymentMode']}"),
                                  ].join(' · '),
                                ),
                              if (e['releaseRemarks'] != null)
                                Text(e['releaseRemarks'].toString()),
                              const SizedBox(height: 12),
                            ],
                          ),
                      ],
                    );
                  },
                ),
          ],
        ),
      ),
    );
  }
}

class _RecoveryForm extends ConsumerStatefulWidget {
  const _RecoveryForm({
    required this.id,
    required this.data,
    required this.action,
    required this.open,
  });
  final String id, action;
  final _Row data;
  final _Row? open;
  @override
  ConsumerState<_RecoveryForm> createState() => _RecoveryFormState();
}

class _RecoveryFormState extends ConsumerState<_RecoveryForm> {
  final form = GlobalKey<FormState>();
  late final _Row fields = {
    'action': widget.action,
    'updatedAt': widget.data['updatedAt'],
    if (widget.open != null) ...{
      'recoveryId': widget.open!['id'],
      'paymentMode': 'cash',
    },
  };
  late final today = DateTime.parse(widget.data['today'] as String);
  late DateTime day = today;
  bool saving = false;
  String? error;
  bool get release => widget.action == 'release';
  Future<void> save() async {
    if (saving || !form.currentState!.validate()) return;
    form.currentState!.save();
    final t = T.of(ref);
    final title = t.x('veh.${widget.action}');
    if (release || widget.action == 'seize') {
      fields[release ? 'releasedAt' : 'seizedAt'] =
          day.toIso8601String().substring(0, 10);
    }
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        scrollable: true,
        title: Text(title),
        content: Text(
          [
            widget.data['registrationNo'],
            widget.data['loan']?['loanCode'],
            fields['reason'],
            fields['yardLocation'],
            fields['seizedAt'],
            fields['releasedAt'],
            if (release || widget.action == 'seize')
              t.x(release ? 'veh.collected' : 'veh.fee') +
                  ' · ' +
                  (fields[release ? 'chargesCollected' : 'seizingCharges']
                      as String),
            if (release) t.x("pen.mode_${fields['paymentMode']}"),
            if (fields['loanId'] != null)
              (widget.data['loans'] as List).firstWhere(
                (l) => l['id'] == fields['loanId'],
              )['loanCode'],
          ].whereType<String>().join('\n'),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: Text(t.x('common.cancel')),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: Text(t.x('coll.confirm')),
          ),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    setState(() {
      saving = true;
      error = null;
    });
    try {
      final r = await ref
          .read(dioProvider)
          .post<_Row>(Endpoints.recovery(widget.id), data: fields);
      unwrapEnvelope(r, (_) => true);
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (!mounted) return;
      final stale = e is DioException && e.response?.statusCode == 409;
      if (stale) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(t.x('veh.stale'))));
        Navigator.pop(context, true);
      } else {
        setState(() {
          saving = false;
          error = t.x('common.error');
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = T.of(ref);
    Widget field(
      String key,
      String label, {
      bool required = false,
      bool money = false,
      bool notes = false,
    }) =>
        TextFormField(
          initialValue: money ? '0' : null,
          keyboardType: money
              ? const TextInputType.numberWithOptions(decimal: true)
              : null,
          maxLength: money
              ? 13
              : notes
                  ? 4000
                  : 191,
          maxLines: notes ? 3 : 1,
          decoration: InputDecoration(
            labelText: t.x(label),
            counterText: '',
            border: const OutlineInputBorder(),
          ),
          validator: (value) {
            final v = value?.trim() ?? '';
            if (money && !RegExp(r'^\d{1,10}(\.\d{1,2})?$').hasMatch(v)) {
              return t.x('err.enter_valid_amount');
            }
            return required && v.isEmpty ? t.x(label) : null;
          },
          onSaved: (v) => fields[key] = v?.trim(),
        );
    final title = t.x('veh.${widget.action}');
    return PopScope(
      canPop: !saving,
      child: Scaffold(
        appBar: AppBar(title: Text(title)),
        body: SafeArea(
          child: AbsorbPointer(
            absorbing: saving,
            child: Form(
              key: form,
              child: SingleChildScrollView(
                padding: const EdgeInsets.all(20),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      [
                        widget.data['registrationNo'],
                        widget.data['loan']?['loanCode'],
                      ].whereType<String>().join(' · '),
                      style: Theme.of(context).textTheme.titleLarge,
                    ),
                    if (widget.action == 'link')
                      DropdownButtonFormField<String>(
                        isExpanded: true,
                        decoration: InputDecoration(
                          labelText: t.x('veh.loan'),
                        ),
                        items: [
                          for (final loan in widget.data['loans'] as List)
                            DropdownMenuItem(
                              value: loan['id'] as String,
                              child: Text(
                                loan['loanCode'].toString(),
                              ),
                            ),
                        ],
                        onChanged: (v) => fields['loanId'] = v,
                        validator: (v) => v == null ? t.x('veh.loan') : null,
                      ),
                    if (widget.action == 'flag')
                      field(
                        'reason',
                        'preclose.reason',
                        required: true,
                      ),
                    if (release || widget.action == 'seize') ...[
                      ListTile(
                        contentPadding: EdgeInsets.zero,
                        leading: const Icon(
                          Icons.calendar_month_outlined,
                        ),
                        title: Text(DateFormat.yMMMd().format(day)),
                        trailing: const Icon(
                          Icons.edit_calendar_outlined,
                        ),
                        onTap: () async {
                          final first = release
                              ? DateTime.parse(
                                  widget.open!['seizedAt']
                                      .toString()
                                      .substring(0, 10),
                                )
                              : DateTime(1900);
                          if (first.isAfter(today)) return;
                          final date = await showDatePicker(
                            context: context,
                            firstDate: first,
                            lastDate: today,
                            initialDate: day,
                          );
                          if (mounted && date != null) {
                            setState(() => day = date);
                          }
                        },
                      ),
                      if (!release) ...[
                        field(
                          'yardLocation',
                          'veh.yard',
                          required: true,
                        ),
                        DropdownButtonFormField<String>(
                          isExpanded: true,
                          decoration: InputDecoration(
                            labelText: t.x('fld.agent'),
                          ),
                          items: [
                            DropdownMenuItem(
                              value: '',
                              child: Text(t.x('veh.not_set')),
                            ),
                            for (final a in widget.data['agents'] as List)
                              DropdownMenuItem(
                                value: a['id'] as String,
                                child: Text(a['name'].toString()),
                              ),
                          ],
                          onChanged: (v) => fields['seizedById'] = v,
                        ),
                        field('seizedByName', 'veh.agency'),
                        field(
                          'seizingCharges',
                          'veh.fee',
                          money: true,
                        ),
                      ] else ...[
                        Text(
                          [
                            widget.open!['yardLocation'],
                            t.x('veh.fee'),
                            ref.watch(receiptCurrencyProvider).format(
                                  num.parse(
                                    widget.open!['seizingCharges'].toString(),
                                  ),
                                ),
                          ].join(' · '),
                        ),
                        field(
                          'chargesCollected',
                          'veh.collected',
                          money: true,
                        ),
                        DropdownButtonFormField<String>(
                          initialValue: 'cash',
                          decoration: InputDecoration(
                            labelText: t.x('coll.payment_mode'),
                          ),
                          items: [
                            for (final m in [
                              'cash',
                              'upi',
                              'bank_transfer',
                              'cheque',
                            ])
                              DropdownMenuItem(
                                value: m,
                                child: Text(t.x('pen.mode_$m')),
                              ),
                          ],
                          onChanged: (v) => fields['paymentMode'] = v,
                        ),
                      ],
                      field(
                        release ? 'releaseRemarks' : 'remarks',
                        'loan.remarks',
                        notes: true,
                      ),
                    ],
                    if (error != null)
                      Text(
                        error!,
                        style: TextStyle(
                          color: Theme.of(context).colorScheme.error,
                        ),
                      ),
                    if (saving)
                      const LinearProgressIndicator()
                    else
                      FilledButton(
                        onPressed: save,
                        child: Text(title),
                      ),
                  ]
                      .map(
                        (w) => Padding(
                          padding: const EdgeInsets.only(bottom: 16),
                          child: w,
                        ),
                      )
                      .toList(),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
