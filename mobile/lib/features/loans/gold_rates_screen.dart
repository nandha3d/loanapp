import 'package:zolofund/shared/widgets/finance_surfaces.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:zolofund/core/auth/auth_controller.dart';
import 'package:zolofund/core/l10n/language_controller.dart';
import 'package:zolofund/data/services/gold_service.dart';

final _config = FutureProvider.autoDispose((ref) {
  ref.watch(authControllerProvider);
  return ref.watch(goldServiceProvider).config();
});

class GoldRatesScreen extends ConsumerWidget {
  const GoldRatesScreen({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = T.of(ref);
    return Scaffold(
      appBar: AppBar(title: Text(t.x('gold.rates'))),
      body: SafeArea(
        child: ref.watch(_config).when(
              loading: () => const Center(child: CircularProgressIndicator()),
              error: (_, __) => Center(
                child: TextButton(
                  onPressed: () => ref.invalidate(_config),
                  child: Text(t.x('common.retry')),
                ),
              ),
              data: (d) => _RatesForm(key: ObjectKey(d), data: d),
            ),
      ),
    );
  }
}

class _RatesForm extends ConsumerStatefulWidget {
  const _RatesForm({super.key, required this.data});
  final Map<String, dynamic> data;
  @override
  ConsumerState<_RatesForm> createState() => _RatesState();
}

class _RatesState extends ConsumerState<_RatesForm> {
  final form = GlobalKey<FormState>();
  final changes = <String, dynamic>{};
  bool saving = false;
  Future<void> save() async {
    if (saving || !form.currentState!.validate()) return;
    final t = T.of(ref);
    form.currentState!.save();
    changes.removeWhere((key, value) => value == widget.data[key]);
    if (changes.isEmpty) {
      Navigator.pop(context);
      return;
    }
    setState(() => saving = true);
    try {
      await ref.read(goldServiceProvider).updateConfig(changes);
      if (mounted) Navigator.pop(context);
    } catch (_) {
      if (!mounted) return;
      setState(() => saving = false);
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(t.x('common.error'))));
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = T.of(ref);
    Widget input(String key, String label, {String? suffix}) {
      final prefix = key == 'billPrefix';
      final months = key == 'interestSchemeMonths';
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: 9),
        child: TextFormField(
          initialValue: widget.data[key]?.toString() ?? '',
          keyboardType: prefix
              ? TextInputType.text
              : TextInputType.numberWithOptions(decimal: !months),
          maxLength: prefix ? 32 : null,
          decoration: InputDecoration(
            labelText: label,
            suffixText: suffix,
            filled: true,
            fillColor: Theme.of(context).colorScheme.surface,
            border: OutlineInputBorder(borderRadius: BorderRadius.circular(16)),
            counterText: '',
          ),
          validator: (value) {
            if (prefix) return null;
            final raw = value!.trim();
            if (raw.isEmpty && !months && key != 'processingFeeDefault') {
              return null;
            }
            final n = num.tryParse(raw);
            if (n == null ||
                !n.isFinite ||
                n < 0 ||
                months && (n is! int || n < 1) ||
                key == 'defaultLtvPercent' && n > 100) {
              return t.x('err.enter_valid_amount');
            }
            return null;
          },
          onSaved: (v) =>
              changes[key] = prefix ? v!.trim() : num.tryParse(v!.trim()),
        ),
      );
    }

    Widget toggle(String key, String label) => SwitchListTile.adaptive(
          contentPadding: EdgeInsets.zero,
          title: Text(t.x(label)),
          value: (changes[key] ?? widget.data[key]) == true,
          onChanged: (v) => setState(() => changes[key] = v),
        );
    return AbsorbPointer(
      absorbing: saving,
      child: Form(
        key: form,
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(18),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              for (final metal in ['gold', 'silver']) ...[
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: FinanceIcon(metal == 'gold'
                      ? Icons.diamond_outlined
                      : Icons.layers_outlined),
                  visualDensity: VisualDensity.comfortable,
                  title: Text(
                    t.x(
                      metal == 'gold' ? 'gold.metal' : 'gold.silver',
                    ),
                    style: Theme.of(context).textTheme.titleLarge,
                  ),
                ),
                input(
                  metal == 'gold' ? 'goldPureRatePerGram' : 'silverRatePerGram',
                  t.x('gold.gram'),
                  suffix: metal == 'gold' ? '24K' : null,
                ),
                input(
                  '${metal}InterestPercent',
                  t.x('gold.monthly_interest'),
                  suffix: '%',
                ),
              ],
              Divider(
                  height: 32,
                  color: Theme.of(context).colorScheme.outlineVariant),
              toggle('autoRateKaratBased', 'gold.karat'),
              input('defaultLtvPercent', t.x('gold.field.ltv')),
              input('interestSchemeMonths', t.x('gold.scheme')),
              toggle('processingFeePercentageBased', 'gold.percent'),
              input(
                'processingFeeDefault',
                t.x('gold.fees'),
                suffix: (changes['processingFeePercentageBased'] ??
                            widget.data['processingFeePercentageBased']) ==
                        true
                    ? '%'
                    : null,
              ),
              input('billPrefix', t.x('gold.prefix')),
              if (saving)
                const LinearProgressIndicator()
              else
                FilledButton.icon(
                  onPressed: save,
                  icon: const Icon(Icons.check),
                  label: Text(t.x('common.save')),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
