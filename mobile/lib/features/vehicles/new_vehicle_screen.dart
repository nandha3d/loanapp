import 'package:zolofund/core/l10n/customer_error.dart';
import 'package:zolofund/shared/widgets/finance_surfaces.dart';
import 'dart:io';
import 'package:file_picker/file_picker.dart';
import 'package:zolofund/data/services/upload_service.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';

import 'package:zolofund/core/l10n/language_controller.dart';
import 'package:zolofund/core/theme/app_colors.dart';
import 'package:zolofund/core/theme/app_tokens.dart';
import 'package:zolofund/core/theme/app_typography.dart';
import 'package:zolofund/data/repositories/customer_repository.dart';
import 'package:zolofund/data/services/vehicles_service.dart';

final _availableLoans = FutureProvider.autoDispose.family(
  (ref, String id) => ref.watch(vehiclesServiceProvider).unlinkedLoans(id),
);

/// Create a vehicle for a customer. Mirrors the web "New Vehicle" form; all
/// persistence goes through POST /api/v1/vehicles.
class NewVehicleScreen extends ConsumerStatefulWidget {
  const NewVehicleScreen({super.key});

  @override
  ConsumerState<NewVehicleScreen> createState() => _NewVehicleScreenState();
}

class _NewVehicleScreenState extends ConsumerState<NewVehicleScreen> {
  final _reg = TextEditingController();
  final _make = TextEditingController();
  final _model = TextEditingController();
  final _year = TextEditingController();
  final _color = TextEditingController();
  final _engine = TextEditingController();
  final _chassis = TextEditingController();
  String? _customerId;
  String? _loanId;
  final _attachments = <String, PlatformFile>{};
  Future<void> _pick(String key) async {
    final file = await FilePicker.platform.pickFiles(
      type: FileType.custom,
      allowedExtensions: ['png', 'jpg', 'jpeg', 'webp', 'pdf'],
    );
    if (mounted && file?.files.single.path != null) {
      setState(() => _attachments[key] = file!.files.single);
    }
  }

  String _vehicleType = 'two_wheeler';
  DateTime? _insuranceExpiry;
  bool _submitting = false;
  String? _error;

  @override
  void dispose() {
    _reg.dispose();
    _make.dispose();
    _model.dispose();
    _year.dispose();
    _color.dispose();
    _engine.dispose();
    _chassis.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final t = T.of(ref);
    if (_customerId == null) {
      setState(() => _error = t.x('veh.customer_required'));
      return;
    }
    if (_reg.text.trim().isEmpty ||
        _make.text.trim().isEmpty ||
        _model.text.trim().isEmpty) {
      setState(() => _error = t.x('veh.fields_required'));
      return;
    }
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final uploaded = <String, String>{};
      for (final entry in _attachments.entries) {
        final file = await ref
            .read(uploadServiceProvider)
            .uploadFile(File(entry.value.path!));
        if (!mounted) return;
        uploaded[entry.key] = file.url;
      }
      await ref.read(vehiclesServiceProvider).create({
        ...uploaded,
        if (_loanId != null && _loanId!.isNotEmpty) 'loanId': _loanId,
        'customerId': _customerId,
        'registrationNo': _reg.text.trim(),
        'make': _make.text.trim(),
        'model': _model.text.trim(),
        if (_year.text.trim().isNotEmpty)
          'year': int.tryParse(_year.text.trim()),
        if (_color.text.trim().isNotEmpty) 'color': _color.text.trim(),
        if (_engine.text.trim().isNotEmpty) 'engineNo': _engine.text.trim(),
        if (_chassis.text.trim().isNotEmpty) 'chassisNo': _chassis.text.trim(),
        'vehicleType': _vehicleType,
        if (_insuranceExpiry != null)
          'insuranceExpiry':
              _insuranceExpiry!.toIso8601String().substring(0, 10),
      });
      if (!mounted) return;
      context.pop(true);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(t.x('veh.created')),
          backgroundColor: AppColors.success,
        ),
      );
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = customerError(context, e));
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  InputDecoration _dec(String label, {bool required = false}) =>
      InputDecoration(
        labelText: required ? '$label *' : label,
        isDense: true,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(AppTokens.radiusSm),
        ),
      );

  @override
  Widget build(BuildContext context) {
    final t = T.of(ref);
    final customers = ref.watch(customerListProvider);

    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        title: Text(t.x('veh.new_title')),
        leading: IconButton(
          icon: const Icon(Icons.arrow_back),
          onPressed: () =>
              context.canPop() ? context.pop() : context.go('/vehicles'),
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
        children: [
          ListTile(
              contentPadding: EdgeInsets.zero,
              leading: const FinanceIcon(Icons.directions_car_outlined),
              title: Text(t.x('veh.detail'),
                  style: Theme.of(context)
                      .textTheme
                      .titleMedium
                      ?.copyWith(fontWeight: FontWeight.w700))),
          const SizedBox(height: 12),
          customers.when(
            loading: () => const LinearProgressIndicator(),
            error: (e, _) => Text(
              t.x('err.failed_to_load'),
              style: AppTypography.caption.copyWith(color: AppColors.danger),
            ),
            data: (list) => DropdownButtonFormField<String>(
              initialValue: _customerId,
              isExpanded: true,
              decoration: _dec(t.x('veh.customer'), required: true),
              items: list
                  .map(
                    (c) => DropdownMenuItem(
                      value: c.id,
                      child: Text(
                        '${c.name} (${c.customerCode})',
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                  )
                  .toList(),
              onChanged: (v) => setState(() {
                _customerId = v;
                _loanId = null;
              }),
            ),
          ),
          const SizedBox(height: 12),
          if (_customerId != null)
            ref.watch(_availableLoans(_customerId!)).when(
                  loading: () => const LinearProgressIndicator(),
                  error: (_, __) => TextButton(
                    onPressed: () =>
                        ref.invalidate(_availableLoans(_customerId!)),
                    child: Text(t.x('common.retry')),
                  ),
                  data: (loans) => Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: DropdownButtonFormField<String>(
                      key: ValueKey(_customerId),
                      initialValue: _loanId,
                      isExpanded: true,
                      decoration: _dec(t.x('veh.loan')),
                      items: [
                        DropdownMenuItem(
                          value: '',
                          child: Text(t.x('veh.not_set')),
                        ),
                        for (final loan in loans)
                          DropdownMenuItem(
                            value: loan['id'] as String,
                            child: Text(loan['loanCode'].toString()),
                          ),
                      ],
                      onChanged: (v) => _loanId = v,
                    ),
                  ),
                ),
          TextField(
            controller: _reg,
            textCapitalization: TextCapitalization.characters,
            decoration: _dec(t.x('veh.registration'), required: true),
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _make,
                  decoration: _dec(t.x('veh.make'), required: true),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: TextField(
                  controller: _model,
                  decoration: _dec(t.x('veh.model'), required: true),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _year,
                  keyboardType: TextInputType.number,
                  decoration: _dec(t.x('veh.year')),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: TextField(
                  controller: _color,
                  decoration: _dec(t.x('veh.color')),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          DropdownButtonFormField<String>(
            initialValue: _vehicleType,
            decoration: _dec(t.x('veh.type')),
            items: const [
              DropdownMenuItem(
                value: 'two_wheeler',
                child: Text('Two Wheeler'),
              ),
              DropdownMenuItem(
                value: 'four_wheeler',
                child: Text('Four Wheeler'),
              ),
              DropdownMenuItem(value: 'commercial', child: Text('Commercial')),
            ],
            onChanged: (v) => setState(() => _vehicleType = v ?? 'two_wheeler'),
          ),
          const SizedBox(height: 12),
          TextField(controller: _engine, decoration: _dec(t.x('veh.engine'))),
          const SizedBox(height: 12),
          TextField(controller: _chassis, decoration: _dec(t.x('veh.chassis'))),
          const SizedBox(height: 12),
          InkWell(
            onTap: () async {
              final now = DateTime.now();
              final picked = await showDatePicker(
                context: context,
                initialDate: _insuranceExpiry ?? now,
                firstDate: DateTime(now.year - 5),
                lastDate: DateTime(now.year + 15),
              );
              if (picked != null) setState(() => _insuranceExpiry = picked);
            },
            child: InputDecorator(
              decoration: _dec(t.x('veh.insurance_expiry')),
              child: Text(
                _insuranceExpiry == null
                    ? t.x('veh.not_set')
                    : DateFormat('d MMM yyyy').format(_insuranceExpiry!),
                style: AppTypography.body.copyWith(
                  color: _insuranceExpiry == null
                      ? AppColors.textLight
                      : AppColors.textPrimary,
                ),
              ),
            ),
          ),
          for (final (key, label) in [
            ('rcDocPath', 'veh.rc'),
            ('insurancePath', 'veh.insurance'),
          ])
            ListTile(
              contentPadding: EdgeInsets.zero,
              leading: const Icon(Icons.attach_file),
              title: Text(t.x(label)),
              subtitle: _attachments[key] == null
                  ? null
                  : Text(_attachments[key]!.name),
              onTap: _submitting ? null : () => _pick(key),
              trailing: _attachments[key] == null
                  ? null
                  : IconButton(
                      icon: const Icon(Icons.close),
                      onPressed: _submitting
                          ? null
                          : () => setState(() => _attachments.remove(key)),
                    ),
            ),
          if (_error != null) ...[
            const SizedBox(height: 12),
            Text(
              _error!,
              style: AppTypography.caption.copyWith(color: AppColors.danger),
            ),
          ],
          const SizedBox(height: 20),
          SizedBox(
            height: 50,
            child: FilledButton(
              style: FilledButton.styleFrom(backgroundColor: AppColors.primary),
              onPressed: _submitting ? null : _submit,
              child: _submitting
                  ? const SizedBox(
                      width: 20,
                      height: 20,
                      child: CircularProgressIndicator(
                        color: Colors.white,
                        strokeWidth: 2,
                      ),
                    )
                  : Text(t.x('veh.create_btn')),
            ),
          ),
        ],
      ),
    );
  }
}
