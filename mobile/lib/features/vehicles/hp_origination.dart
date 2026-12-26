import 'package:zolofund/shared/widgets/finance_surfaces.dart';
import 'dart:io';
import 'package:dio/dio.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:zolofund/core/auth/auth_controller.dart';
import 'package:zolofund/core/currency/currency_controller.dart';
import 'package:zolofund/core/l10n/language_controller.dart';
import 'package:zolofund/core/network/dio_client.dart';
import 'package:zolofund/data/models/customer.dart';
import 'package:zolofund/data/models/loan_funding.dart';
import 'package:zolofund/data/services/upload_service.dart';
import 'package:zolofund/features/loans/loans_screen.dart' show loansProvider;
import 'package:zolofund/shared/constants/endpoints.dart';
import 'package:zolofund/shared/widgets/funding_dialog.dart';

typedef _Map = Map<String, dynamic>;
final _partners = FutureProvider.autoDispose((ref) async {
  ref.watch(authControllerProvider);
  final res = await ref.watch(dioProvider).get<_Map>(Endpoints.termsPreview);
  return unwrapEnvelope(res, (d) => (d as List).cast<_Map>());
});

class HpOrigination extends ConsumerStatefulWidget {
  const HpOrigination({super.key, required this.customer});
  final Customer customer;
  @override
  ConsumerState<HpOrigination> createState() => _OriginationState();
}

class _OriginationState extends ConsumerState<HpOrigination> {
  final form = GlobalKey<FormState>();
  final terms = <_Map>[];
  final vehicle = <String, dynamic>{'vehicleType': 'two_wheeler'};
  final hp = <String, dynamic>{'interestMethod': 'flat', 'roundOffEmi': true};
  final main = <String, dynamic>{
    'startDate': DateTime.now().toIso8601String().substring(0, 10),
  };
  final files = <String, PlatformFile>{};
  final uploads = <String, String>{};
  bool busy = false;
  int step = 0;
  void back() {
    if (busy) return;
    if (step == 0) {
      Navigator.pop(context);
      return;
    }
    setState(() => step--);
  }

  Future<_Map> post(String path, _Map args) async {
    final r = await ref.read(dioProvider).post<_Map>(path, data: args);
    return unwrapEnvelope(r, (d) => d as _Map);
  }

  Future<void> review() async {
    if (busy || !form.currentState!.validate()) return;
    final t = T.of(ref);
    final fmt = ref.read(receiptCurrencyProvider);
    setState(() => busy = true);
    try {
      final payload = <String, dynamic>{
        ...hp,
        'startDate': main['startDate'],
        'tenureMonths': main['tenure'],
        if (main['dueDay'] != null) 'dueDay': main['dueDay'],
      };
      final quote = await post(Endpoints.termsPreview, payload);
      if (!mounted) return;
      final warnings = <String>[];
      for (final g in terms) {
        if (g['aadharNumber'] == null) continue;
        final check = await post(
          Endpoints.guarantorCheck,
          {'aadhaar': g['aadharNumber']},
        );
        if (!mounted) return;
        if (check['found'] == true) {
          warnings.add(
            [
              g['name'],
              check['aadhaarMasked'],
              t.x(check['hasDefaults'] == true ? 'hp.defaults' : 'hp.match'),
            ].join(' · '),
          );
        }
      }
      final confirmed = await showDialog<bool>(
        context: context,
        builder: (c) => AlertDialog(
          scrollable: true,
          title: Text(t.x('btn.review')),
          content: SizedBox(
            width: double.maxFinite,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  [
                    widget.customer.name,
                    vehicle['registrationNo'],
                  ].join(' · '),
                ),
                for (final note in warnings)
                  Text(
                    note,
                    style: TextStyle(
                      color: Theme.of(c).colorScheme.error,
                    ),
                  ),
                for (final (k, label) in [
                  ('principal', 'loan.principal'),
                  ('totalInterest', 'hp.interest'),
                  ('totalPayable', 'rev.total_payable'),
                  ('perInstalment', 'plan.emi'),
                  ('recoveredCharges', 'hp.charges'),
                  ('netPayout', 'hp.net'),
                ])
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    dense: true,
                    title: Text(t.x(label)),
                    subtitle: Text(fmt.format(quote[k])),
                  ),
                for (final leg in quote['payoutLegs'] as List)
                  Text(
                    [
                      t.x("pen.mode_${leg['mode']}"),
                      fmt.format(leg['amount']),
                    ].join(' · '),
                  ),
                ExpansionTile(
                  title: Text(t.x('hp.due-card')),
                  children: [
                    for (final row in quote['schedule'] as List)
                      ListTile(
                        dense: true,
                        title: Text(
                          row['dueDate'].toString().substring(0, 10),
                        ),
                        subtitle: Text(fmt.format(row['dueAmount'])),
                      ),
                  ],
                ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(c, false),
              child: Text(t.x('common.cancel')),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(c, true),
              child: Text(t.x('btn.create_loan')),
            ),
          ],
        ),
      );
      if (!mounted || confirmed != true) return;
      for (final e in files.entries) {
        if (uploads[e.key] != null) continue;
        final upload = await ref
            .read(uploadServiceProvider)
            .uploadFile(File(e.value.path!));
        if (!mounted) return;
        uploads[e.key] = upload.url;
      }
      final created = await post(Endpoints.loans, {
        ...main,
        'customerId': widget.customer.id,
        'loanType': 'cheque',
        'frequency': 'monthly',
        'autoFinance': hp,
        'vehicle': {
          ...vehicle,
          'rcDocPath': uploads['rc'],
          'insurancePath': uploads['insurance'],
          'photos': [
            for (final kind in ['customer', 'vehicle', 'rc'])
              if (uploads[kind] != null) {'kind': kind, 'path': uploads[kind]},
          ],
        },
        if (terms.isNotEmpty) 'guarantor': terms.first,
        'additionalGuarantors': terms.skip(1).toList(),
      });
      if (!mounted) return;
      ref.invalidate(loansProvider);
      final pending = created['status'] == 'pending_review';
      final funding = LoanFunding.tryParse(created['funding']);
      if (pending && funding != null && !funding.sufficient) {
        await showFundingDialog(
          context,
          ref,
          funding,
          canAct: false,
          submitted: true,
        );
        if (!mounted) return;
      }
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            pending
                ? t.x('msg.loan_request_submitted')
                : '${t.x('msg.created_prefix')} ${created['loanCode']}',
          ),
        ),
      );
      context.go(pending ? '/approvals' : '/loans');
    } catch (e) {
      if (!mounted) return;
      final body = e is DioException ? e.response?.data : null;
      final blocked = body is Map && body['data'] is Map
          ? LoanFunding.tryParse(body['data']['funding'])
          : null;
      if (blocked != null) {
        await showFundingDialog(context, ref, blocked, canAct: false);
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              body is Map && body['error'] is String
                  ? body['error'] as String
                  : t.x('common.error'),
            ),
          ),
        );
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = T.of(ref);
    final partners = ref.watch(_partners);
    Widget input(
      _Map dest,
      String key,
      String label, {
      bool required = false,
      bool numeric = false,
      bool integer = false,
    }) =>
        TextFormField(
          key: ValueKey((dest, key)),
          initialValue: dest[key]?.toString(),
          keyboardType: integer || numeric
              ? TextInputType.numberWithOptions(decimal: !integer)
              : null,
          decoration: InputDecoration(
            labelText: t.x(label) + (required ? ' *' : ''),
            border: const OutlineInputBorder(),
          ),
          onChanged: (value) {
            final v = value.trim();
            if (v.isEmpty) {
              dest.remove(key);
              return;
            }
            dest[key] = integer
                ? int.tryParse(v)
                : numeric
                    ? num.tryParse(v)
                    : v;
          },
          validator: (value) {
            final v = value?.trim() ?? '';
            if (v.isEmpty) return required ? t.x(label) : null;
            if (key == 'aadharNumber' && !RegExp(r'^\d{12}$').hasMatch(v)) {
              return t.x('err.aadhar_invalid');
            }
            if (numeric || integer) {
              final n = dest[key] as num?;
              if (n == null ||
                  !n.isFinite ||
                  n < 0 ||
                  key == 'vehicleValue' && n <= 0 ||
                  key == 'tenure' && (n < 1 || n > 1200) ||
                  key == 'dueDay' && (n < 1 || n > 31)) {
                return t.x('err.enter_valid_amount');
              }
            }
            return null;
          },
        );
    Widget date(_Map dest, String key, String label) => ListTile(
          leading: const Icon(Icons.event_outlined),
          title: Text(t.x(label)),
          subtitle: Text(dest[key]?.toString() ?? t.x('veh.not_set')),
          trailing: key != 'startDate' && dest[key] != null
              ? IconButton(
                  onPressed: () => setState(() => dest.remove(key)),
                  icon: const Icon(Icons.close),
                )
              : null,
          onTap: () async {
            final day = await showDatePicker(
              context: context,
              initialDate: DateTime.tryParse(dest[key]?.toString() ?? '') ??
                  DateTime.now(),
              firstDate: DateTime(1900),
              lastDate: DateTime(2200),
            );
            if (day != null && mounted) {
              setState(
                  () => dest[key] = day.toIso8601String().substring(0, 10));
            }
          },
        );
    Widget select(
      _Map dest,
      String key,
      String label,
      Map<String, String> options,
    ) =>
        DropdownButtonFormField<String>(
          isExpanded: true,
          initialValue: dest[key] as String?,
          decoration: InputDecoration(labelText: t.x(label)),
          items: [
            for (final e in options.entries)
              DropdownMenuItem(value: e.key, child: Text(e.value)),
          ],
          onChanged: (v) {
            if (v == null || v.isEmpty) {
              dest.remove(key);
            } else {
              dest[key] = v;
            }
          },
        );
    Widget header(String key) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 14),
        child: Row(children: [
          FinanceIcon(switch (key) {
            'veh.detail' => Icons.directions_car_outlined,
            'hp.terms' => Icons.description_outlined,
            'hp.charges' => Icons.receipt_long_outlined,
            'hp.net' => Icons.payments_outlined,
            _ => Icons.people_outline
          }),
          const SizedBox(width: 12),
          Expanded(
              child: Text(t.x(key),
                  style: Theme.of(context)
                      .textTheme
                      .titleMedium
                      ?.copyWith(fontWeight: FontWeight.w700)))
        ]));
    return PopScope(
      canPop: !busy && step == 0,
      onPopInvokedWithResult: (popped, result) {
        if (!popped && !busy && step > 0) back();
      },
      child: Scaffold(
        appBar: AppBar(
          leading: BackButton(onPressed: back),
          title: Text(t.x('hp.account')),
          actions: [
            Padding(
              padding: const EdgeInsets.only(right: 16),
              child: Text('${step + 2}/5'),
            ),
          ],
          bottom: PreferredSize(
            preferredSize: const Size.fromHeight(4),
            child: LinearProgressIndicator(value: (step + 2) / 5),
          ),
        ),
        bottomNavigationBar: SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: busy
                ? const LinearProgressIndicator()
                : FilledButton(
                    onPressed: step == 3
                        ? review
                        : () {
                            if (form.currentState!.validate()) {
                              FocusScope.of(context).unfocus();
                              setState(() => step++);
                            }
                          },
                    child: Text(
                      t.x(step == 3 ? 'btn.review' : 'btn.next'),
                    ),
                  ),
          ),
        ),
        body: AbsorbPointer(
          absorbing: busy,
          child: Form(
            key: form,
            autovalidateMode: AutovalidateMode.onUserInteraction,
            child: SingleChildScrollView(
              key: ValueKey(step),
              padding: const EdgeInsets.all(18),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    widget.customer.name,
                    style: Theme.of(context).textTheme.headlineSmall,
                  ),
                  if (step == 0) ...[
                    header('veh.detail'),
                    input(
                      vehicle,
                      'registrationNo',
                      'veh.registration',
                      required: true,
                    ),
                    select(vehicle, 'vehicleType', 'veh.type', {
                      for (final k in [
                        'two_wheeler',
                        'four_wheeler',
                        'commercial',
                      ])
                        k: t.x('hp.$k'),
                    }),
                    for (final key in [
                      'make',
                      'model',
                      'year',
                      'color',
                      'engineNo',
                      'chassisNo',
                    ])
                      input(
                        vehicle,
                        key,
                        'veh.${key.replaceAll('No', '')}',
                        integer: key == 'year',
                      ),
                    date(
                      vehicle,
                      'insuranceExpiry',
                      'veh.insurance_expiry',
                    ),
                    for (final (kind, key) in [
                      ('customer', 'hp.customerPhoto'),
                      ('vehicle', 'hp.vehiclePhoto'),
                      ('rc', 'veh.rc'),
                      ('insurance', 'veh.insurance'),
                    ])
                      ListTile(
                        leading: const Icon(Icons.attach_file),
                        title: Text(t.x(key)),
                        subtitle: files[kind] == null
                            ? null
                            : Text(files[kind]!.name),
                        trailing: files[kind] == null
                            ? null
                            : IconButton(
                                icon: const Icon(Icons.close),
                                onPressed: () => setState(() {
                                  files.remove(kind);
                                  uploads.remove(kind);
                                }),
                              ),
                        onTap: () async {
                          final picked = await FilePicker.platform.pickFiles(
                            type: FileType.custom,
                            allowedExtensions: [
                              'jpg',
                              'jpeg',
                              'png',
                              'webp',
                              if (kind == 'rc' || kind == 'insurance') 'pdf',
                            ],
                          );
                          if (mounted && picked?.files.single.path != null) {
                            setState(() {
                              files[kind] = picked!.files.single;
                              uploads.remove(kind);
                            });
                          }
                        },
                      ),
                  ],
                  if (step == 1) ...[
                    header('hp.terms'),
                    input(
                      hp,
                      'vehicleValue',
                      'hp.value',
                      numeric: true,
                      required: true,
                    ),
                    input(
                      hp,
                      'downPayment',
                      'fld.product_down_payment',
                      numeric: true,
                    ),
                    input(
                      hp,
                      'interestRate',
                      'hp.annual',
                      numeric: true,
                      required: true,
                    ),
                    select(hp, 'interestMethod', 'hp.interest', {
                      'flat': t.x('hp.flat'),
                      'diminishing': t.x('hp.reducing'),
                    }),
                    input(
                      main,
                      'tenure',
                      'fld.tenure',
                      required: true,
                      integer: true,
                    ),
                    SwitchListTile(
                      title: Text(t.x('hp.round')),
                      value: hp['roundOffEmi'] == true,
                      onChanged: (v) => setState(() => hp['roundOffEmi'] = v),
                    ),
                    date(main, 'startDate', 'fld.start_date'),
                    date(hp, 'firstDueDate', 'hp.first'),
                    input(
                      main,
                      'dueDay',
                      'fld.due_day',
                      integer: true,
                    ),
                    input(
                      hp,
                      'gracePeriodDays',
                      'set.grace_period',
                      integer: true,
                    ),
                    input(
                      hp,
                      'penaltyPerDay',
                      'hp.daily',
                      numeric: true,
                    ),
                  ],
                  if (step == 2) ...[
                    header('hp.charges'),
                    for (final (key, label) in [
                      ('handLoanAmount', 'hp.hand'),
                      ('insuranceCharge', 'veh.insurance'),
                      ('documentCharge', 'hp.docFee'),
                      ('brokerCommission', 'hp.brokerFee'),
                    ])
                      input(hp, key, label, numeric: true),
                    partners.when(
                      loading: () => const LinearProgressIndicator(),
                      error: (_, __) => TextButton(
                        onPressed: () => ref.invalidate(_partners),
                        child: Text(t.x('common.retry')),
                      ),
                      data: (rows) => Column(
                        children: [
                          for (final type in ['broker', 'dealer'])
                            select(main, '${type}Id', 'enterprise.$type', {
                              '': t.x('veh.not_set'),
                              for (final r in rows)
                                if (r['type'] == type)
                                  r['id'] as String: r['name'] as String,
                            }),
                        ],
                      ),
                    ),
                    header('hp.net'),
                    for (final i in [1, 2]) ...[
                      select(hp, 'payoutMode$i', 'coll.payment_mode', {
                        '': t.x('veh.not_set'),
                        for (final v in [
                          'cash',
                          'upi',
                          'cheque',
                          'bank_transfer',
                        ])
                          v: t.x('pen.mode_$v'),
                      }),
                      input(
                        hp,
                        'payoutAmount$i',
                        'fld.amount',
                        numeric: true,
                      ),
                    ],
                    input(main, 'voucherRef', 'fld.voucher_ref'),
                  ],
                  if (step == 3) ...[
                    header('sec.guarantors'),
                    for (final g in terms) ...[
                      Align(
                        alignment: Alignment.centerRight,
                        child: IconButton(
                          icon: const Icon(
                            Icons.remove_circle_outline,
                          ),
                          onPressed: () => setState(() => terms.remove(g)),
                        ),
                      ),
                      for (final (key, label) in [
                        ('name', 'fld.full_name'),
                        ('phone', 'fld.phone'),
                        ('aadharNumber', 'fld.aadhar'),
                        ('address', 'fld.address'),
                        ('relation', 'fld.relation'),
                      ])
                        input(
                          g,
                          key,
                          label,
                          required: key == 'name' || key == 'phone',
                        ),
                    ],
                    if (terms.length < 3)
                      OutlinedButton.icon(
                        onPressed: () => setState(
                          () => terms.add(<String, dynamic>{}),
                        ),
                        icon: const Icon(Icons.person_add_outlined),
                        label: Text(t.x('sec.guarantor')),
                      ),
                  ],
                ]
                    .map(
                      (w) => Padding(
                        key: w.key,
                        padding: const EdgeInsets.only(bottom: 14),
                        child: w,
                      ),
                    )
                    .toList(),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
