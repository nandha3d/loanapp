import 'package:flutter/material.dart';
import 'package:printing/printing.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:zolofund/core/currency/currency_controller.dart';

import 'package:zolofund/core/l10n/language_controller.dart';
import 'package:zolofund/core/config/release_flags.dart';
import 'package:zolofund/core/theme/app_colors.dart';
import 'package:zolofund/core/theme/app_typography.dart';
import 'package:zolofund/data/services/gold_service.dart';

/// Gold pledge servicing on mobile — outstanding, interest due, redemption,
/// and the pay-interest / part-payment / redeem actions. Server computes all
/// money; this sheet just displays + posts.
class GoldServicingSheet extends ConsumerStatefulWidget {
  const GoldServicingSheet({super.key, required this.loanId});
  final String loanId;

  @override
  ConsumerState<GoldServicingSheet> createState() => _GoldServicingSheetState();
}

class _GoldServicingSheetState extends ConsumerState<GoldServicingSheet> {
  final _bankDate = TextEditingController();

  GoldServicingSummary? _s;
  bool _loading = true;
  String? _error;
  String? _busy;
  late final _money = () => ref.read(receiptCurrencyProvider);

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
      final s = await ref.read(goldServiceProvider).servicing(widget.loanId);
      if (mounted) {
        setState(() {
          _s = s;
          _loading = false;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = e.toString();
          _loading = false;
        });
      }
    }
  }

  Future<void> _receipt() async {
    if (_busy != null) return;
    final t = T.of(ref);
    setState(() => _busy = 'receipt');
    try {
      final html = await ref.read(goldServiceProvider).receipt(widget.loanId);
      final bytes = await Printing.convertHtml(html: html);
      if (!mounted) return;
      await Navigator.of(context).push(
        MaterialPageRoute<void>(
          builder: (_) => Scaffold(
            appBar: AppBar(title: Text(t.x('coll.receipt'))),
            body: PdfPreview(
              build: (_) async => bytes,
              canChangeOrientation: false,
              canChangePageFormat: false,
              canDebug: false,
              pdfFileName: '${_s!.loanCode}.pdf',
            ),
          ),
        ),
      );
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(t.x('coll.receipt_failed'))));
      }
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  Future<void> _bankAction([String? repledgeId]) async {
    if (_busy != null) return;
    final t = T.of(ref);
    final returning = repledgeId != null;
    final title =
        t.x(returning ? 'enterprise.bankReturn' : 'enterprise.bankPledge');
    final form = GlobalKey<FormState>();
    String bank = '', reference = '', amount = '', staff = '';
    final extra = <String, dynamic>{};
    final controlled = _s!.custodyEnabled;
    final date = _bankDate
      ..text = DateTime.now().toIso8601String().substring(0, 10);
    final result = await showDialog<bool>(
      context: context,
      builder: (dialog) => AlertDialog(
        scrollable: true,
        title: Text(title),
        content: Form(
          key: form,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (!returning) ...[
                TextFormField(
                  controller: date,
                  readOnly: true,
                  decoration: InputDecoration(
                    labelText: t.x('fld.start_date'),
                    suffixIcon: const Icon(Icons.calendar_month_outlined),
                  ),
                  onTap: () async {
                    final day = await showDatePicker(
                      context: dialog,
                      initialDate: DateTime.parse(date.text),
                      firstDate: DateTime(1900),
                      lastDate: DateTime.now(),
                    );
                    if (day != null && dialog.mounted) {
                      date.text = day.toIso8601String().substring(0, 10);
                    }
                  },
                ),
                TextFormField(
                  decoration: InputDecoration(labelText: t.x('fld.bank_name')),
                  maxLength: 190,
                  onChanged: (v) => bank = v.trim(),
                  validator: (_) => bank.isEmpty ? t.x('fld.bank_name') : null,
                ),
                TextFormField(
                  decoration: InputDecoration(labelText: t.x('fld.amount')),
                  keyboardType:
                      const TextInputType.numberWithOptions(decimal: true),
                  onChanged: (v) => amount = v.trim(),
                  validator: (_) => (num.tryParse(amount) ?? 0) > 0
                      ? null
                      : t.x('err.enter_valid_amount'),
                ),
                for (final (key, label) in [
                  ('interestRate', 'fld.interest_rate'),
                  ('processingFee', 'gold.fees'),
                ])
                  TextFormField(
                    decoration: InputDecoration(labelText: t.x(label)),
                    keyboardType:
                        const TextInputType.numberWithOptions(decimal: true),
                    onChanged: (v) => extra[key] = num.tryParse(v.trim()),
                    validator: (v) {
                      if (v == null || v.trim().isEmpty) return null;
                      final n = num.tryParse(v.trim());
                      return n != null && n.isFinite && n >= 0
                          ? null
                          : t.x('err.enter_valid_amount');
                    },
                  ),
                TextFormField(
                  decoration: InputDecoration(labelText: t.x('gold.staff')),
                  maxLength: 190,
                  onChanged: (v) => staff = v.trim(),
                ),
              ],
              TextFormField(
                decoration:
                    InputDecoration(labelText: t.x('enterprise.bankEvidence')),
                maxLength: 190,
                onChanged: (v) => reference = v.trim(),
                validator: (_) => controlled && reference.isEmpty
                    ? t.x('enterprise.bankEvidence')
                    : null,
              ),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialog, false),
            child: Text(t.x('common.cancel')),
          ),
          FilledButton(
            onPressed: () {
              if (form.currentState!.validate()) Navigator.pop(dialog, true);
            },
            child: Text(t.x('common.save')),
          ),
        ],
      ),
    );
    final bankDate = date.text;
    if (!mounted || result != true) return;
    setState(() => _busy = 'bank');
    try {
      await ref.read(goldServiceProvider).recordBankCustody(widget.loanId, {
        'referenceNo': reference,
        if (returning) ...{
          'action': 'bank_return',
          'repledgeId': repledgeId,
        } else ...{
          'bankName': bank,
          'amountGivenByBank': amount,
          'bankDate': bankDate,
          ...extra,
          if (staff.isNotEmpty) 'staffName': staff,
        },
      });
      if (mounted) await _load();
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(t.x('common.error'))));
      }
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  Future<void> _run(String action, double amount) async {
    if (_busy != null) return;
    final t = T.of(ref);
    final takeover = action == 'takeover';
    if (action == 'redeem' || takeover) {
      final ok = await showDialog<bool>(
        context: context,
        builder: (c) => AlertDialog(
          title: Text(t.x(takeover ? 'gold.takeOver' : 'gold.redeem_pledge')),
          content: Text(
            takeover
                ? t.x('gold.takeoverConfirm')
                : '${_money().format(_s!.redemptionAmount)} - ${t.x('gold.redeem_prompt')}',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(c, false),
              child: Text(t.x('common.cancel')),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(c, true),
              child: Text(t.x(takeover ? 'gold.takeOver' : 'gold.redeem')),
            ),
          ],
        ),
      );
      if (!mounted || ok != true) return;
    }
    setState(() => _busy = action);
    try {
      await ref
          .read(goldServiceProvider)
          .recordServicing(widget.loanId, action, amount);
      if (mounted) await _load();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(t.x('common.error'))));
      }
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    return DraggableScrollableSheet(
      initialChildSize: 0.7,
      minChildSize: 0.4,
      maxChildSize: 0.95,
      expand: false,
      builder: (_, scroll) => Container(
        decoration: BoxDecoration(
          color: AppColors.surface,
          borderRadius:
              const BorderRadius.vertical(top: const Radius.circular(24)),
        ),
        child: SafeArea(
          top: false,
          child: _loading
              ? const SizedBox(
                  height: 240,
                  child: Center(child: CircularProgressIndicator()),
                )
              : _error != null
                  ? SizedBox(
                      height: 240,
                      child: Center(
                        child: Text(_error!, style: AppTypography.body),
                      ),
                    )
                  : _body(scroll),
        ),
      ),
    );
  }

  Widget _body(ScrollController scroll) {
    final t = T.of(ref);
    final s = _s!;
    return ListView(
      controller: scroll,
      padding: const EdgeInsets.fromLTRB(20, 14, 20, 24),
      children: [
        Center(
          child: Container(
            width: 40,
            height: 4,
            decoration: BoxDecoration(
              color: AppColors.border,
              borderRadius: BorderRadius.circular(2),
            ),
          ),
        ),
        const SizedBox(height: 14),
        Row(
          children: [
            Expanded(
              child: Text(
                '${t.x('gold.pledge_title')} · ${s.loanCode}',
                style: AppTypography.nameLg,
              ),
            ),
            IconButton(
              tooltip: t.x('coll.receipt'),
              onPressed: _busy == null ? _receipt : null,
              icon: _busy == 'receipt'
                  ? const CircularProgressIndicator()
                  : const Icon(Icons.print_outlined),
            ),
            if (s.isClosed)
              Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(
                  color: AppColors.success.withAlpha(28),
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Text(
                  t.x('gold.status.redeemed'),
                  style:
                      AppTypography.caption.copyWith(color: AppColors.success),
                ),
              ),
          ],
        ),
        const SizedBox(height: 14),
        Wrap(
          spacing: 12,
          runSpacing: 12,
          children: [
            _kpi(
              t.x('gold.outstanding'),
              _money().format(s.outstandingPrincipal),
            ),
            _kpi(
              t.x('gold.monthly_interest'),
              _money().format(s.monthlyInterest),
            ),
            _kpi(
              '${t.x('gold.interest_due')} (${s.monthsDue} ${t.x('loan.val_months')})',
              _money().format(s.interestDue),
            ),
            _kpi(t.x('gold.redemption'), _money().format(s.redemptionAmount)),
          ],
        ),
        if (!s.isClosed && s.canManage) ...[
          if (!kPlayRelease && (!s.custodyEnabled || s.canRepledge))
            OutlinedButton.icon(
              onPressed: _busy == null ? () => _bankAction() : null,
              icon: const Icon(Icons.account_balance_outlined),
              label: Text(t.x('enterprise.bankPledge')),
            ),
          for (final row in s.bankCustody) ...[
            const SizedBox(height: 12),
            Text(
              "${t.x('enterprise.bankHold')} · ${row['bankName']} · ${row['referenceNo'] ?? ''}",
            ),
            if (!kPlayRelease && row['canReturn'] == true)
              OutlinedButton(
                onPressed: _busy == null
                    ? () => _bankAction(row['id'] as String)
                    : null,
                child: Text(t.x('enterprise.bankReturn')),
              ),
          ],
          const SizedBox(height: 18),
          _actionBtn(
            t.x('gold.pay_interest'),
            _money().format(
              s.interestDue > 0 ? s.interestDue : s.monthlyInterest,
            ),
            AppColors.primary,
            _busy == 'interest',
            () => _run(
              'interest',
              (s.interestDue > 0 ? s.interestDue : s.monthlyInterest)
                  .toDouble(),
            ),
          ),
          const SizedBox(height: 10),
          _partPayRow(s),
          const SizedBox(height: 10),
          if (s.canRelease)
            _actionBtn(
              t.x('gold.redeem_close'),
              _money().format(s.redemptionAmount),
              AppColors.danger,
              _busy == 'redeem',
              () => _run('redeem', s.redemptionAmount.toDouble()),
            ),
          if (!kPlayRelease && s.canRelease)
            OutlinedButton.icon(
              icon: const Icon(Icons.swap_horiz),
              label: Text(t.x('gold.takeOver')),
              onPressed: _busy == null ? () => _run('takeover', 0) : null,
            ),
        ],
        if (s.payments.isNotEmpty) ...[
          const SizedBox(height: 20),
          Text(
            t.x('gold.history'),
            style: AppTypography.label.copyWith(color: AppColors.textSecondary),
          ),
          const SizedBox(height: 6),
          ...s.payments.map(
            (p) => Padding(
              padding: const EdgeInsets.symmetric(vertical: 4),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      t.x(
                        switch (p['paymentType']) {
                          'interest' => 'gold.interest_due',
                          'part' => 'gold.part_payment',
                          _ => 'gold.redemption'
                        },
                      ),
                      style: AppTypography.body,
                    ),
                  ),
                  Text(
                    _money().format(num.parse(p['amount'].toString())),
                    style: AppTypography.body
                        .copyWith(fontWeight: FontWeight.w600),
                  ),
                ],
              ),
            ),
          ),
        ],
      ],
    );
  }

  Widget _kpi(String label, String value) => Container(
        width: 150,
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: AppColors.background,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: AppColors.border),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              label,
              style: AppTypography.caption
                  .copyWith(color: AppColors.textSecondary),
            ),
            const SizedBox(height: 4),
            Text(
              value,
              style:
                  AppTypography.bodyLarge.copyWith(fontWeight: FontWeight.w800),
            ),
          ],
        ),
      );

  Widget _actionBtn(
    String label,
    String amount,
    Color color,
    bool busy,
    VoidCallback onTap,
  ) =>
      SizedBox(
        width: double.infinity,
        child: FilledButton(
          style: FilledButton.styleFrom(
            backgroundColor: color,
            padding: const EdgeInsets.symmetric(vertical: 14),
          ),
          onPressed: busy ? null : onTap,
          child: busy
              ? const SizedBox(
                  width: 18,
                  height: 18,
                  child: CircularProgressIndicator(
                    color: Colors.white,
                    strokeWidth: 2,
                  ),
                )
              : Text('$label · $amount'),
        ),
      );

  final _partCtrl = TextEditingController();
  Widget _partPayRow(GoldServicingSummary s) => Row(
        children: [
          Expanded(
            child: TextField(
              controller: _partCtrl,
              keyboardType: TextInputType.number,
              decoration: InputDecoration(
                labelText: T.of(ref).x('gold.part_payment'),
                border: const OutlineInputBorder(),
              ),
            ),
          ),
          const SizedBox(width: 10),
          FilledButton.tonal(
            onPressed: _busy == 'part'
                ? null
                : () {
                    final amt = double.tryParse(_partCtrl.text) ?? 0;
                    if (amt > 0) _run('part', amt);
                  },
            child: _busy == 'part'
                ? const SizedBox(
                    width: 16,
                    height: 16,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : Text(T.of(ref).x('gold.part_pay')),
          ),
        ],
      );

  @override
  void dispose() {
    _bankDate.dispose();
    _partCtrl.dispose();
    super.dispose();
  }
}
