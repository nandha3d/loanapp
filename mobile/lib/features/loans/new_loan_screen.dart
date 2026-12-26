import 'package:zolofund/core/l10n/customer_error.dart';
import 'package:zolofund/shared/widgets/finance_surfaces.dart';
import 'dart:convert';
import 'package:zolofund/features/vehicles/hp_origination.dart';
import 'package:zolofund/core/network/dio_client.dart';
import 'package:zolofund/shared/constants/endpoints.dart';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:intl/intl.dart';

import 'package:zolofund/core/auth/auth_controller.dart';
import 'package:zolofund/core/network/authed_image.dart';
import 'package:zolofund/core/currency/currency_controller.dart';
import 'package:zolofund/core/l10n/language_controller.dart';
import 'package:zolofund/shared/utils/photo_crop.dart';
import 'package:zolofund/core/theme/app_colors.dart';
import 'package:zolofund/core/theme/app_tokens.dart';
import 'package:zolofund/core/theme/app_typography.dart';
import 'package:zolofund/data/models/customer.dart';
import 'package:zolofund/data/models/loan_calc.dart';
import 'package:zolofund/data/models/loan_funding.dart';
import 'package:zolofund/core/network/api_exception.dart';
import 'package:zolofund/shared/widgets/funding_dialog.dart';
import 'package:zolofund/data/models/route_model.dart';
import 'package:zolofund/data/models/user.dart';
import 'package:zolofund/data/repositories/customer_repository.dart';
import 'package:zolofund/data/services/loan_service.dart';
import 'package:zolofund/data/services/settings_service.dart';
import 'package:zolofund/data/services/gold_service.dart';
import 'package:zolofund/features/loans/loans_screen.dart' show loansProvider;
import 'package:zolofund/data/services/upload_service.dart';
import 'package:zolofund/shared/widgets/app_button.dart';
import 'package:zolofund/shared/widgets/app_text_field.dart';

class _ChequeEntry {
  _ChequeEntry()
      : bank = TextEditingController(),
        number = TextEditingController(),
        amount = TextEditingController();
  final TextEditingController bank;
  final TextEditingController number;
  final TextEditingController amount;
  File? image;
  String? uploadedUrl;
  void dispose() {
    bank.dispose();
    number.dispose();
    amount.dispose();
  }
}

const _relations = [
  ('father', 'Father'),
  ('mother', 'Mother'),
  ('spouse', 'Spouse'),
  ('sibling', 'Sibling'),
  ('friend', 'Friend'),
  ('other', 'Other'),
];

class NewLoanScreen extends ConsumerStatefulWidget {
  const NewLoanScreen({super.key, this.initialCustomer});
  final Customer? initialCustomer;

  @override
  ConsumerState<NewLoanScreen> createState() => _NewLoanScreenState();
}

class _NewLoanScreenState extends ConsumerState<NewLoanScreen> {
  // Step 0 — customer
  Customer? _customer;
  final _searchCtrl = TextEditingController();

  // Step 1 — loan type & cheques
  String _loanType = 'cheque';
  final _cheques = <_ChequeEntry>[];

  // Cheque loan collateral fields
  final _chequeBankName = TextEditingController();
  final _chequeNumber = TextEditingController();
  final _chequeAmount = TextEditingController();

  // Gold loan fields (legacy single-field — kept for fallback)
  final _goldGrams = TextEditingController();
  final String _goldCarat = '22K';
  final _goldItems = TextEditingController();

  // Gold pledge: master data + multi-ornament rows.
  final _goldPacket = TextEditingController();
  List<Map<String, dynamic>> _ornTypes = [];
  List<Map<String, dynamic>> _ornSpecs = [];
  double? _goldRate;
  num? _ltv;
  final _storage = TextEditingController();
  List<Map<String, dynamic>> _banks = [];
  Map<String, dynamic>? _valuation;
  int _valuationVersion = 0;
  bool _valuing = false;

  Future<void> _valueGold() async {
    final revision = ++_valuationVersion;
    setState(() {
      _valuing = true;
      _valuation = null;
    });
    final t = T.of(ref);
    try {
      final response = await ref.read(dioProvider).post<Map<String, dynamic>>(
        Endpoints.termsPreview,
        data: {'items': _goldCollateralMap()['items']},
      );
      final result =
          unwrapEnvelope(response, (value) => value as Map<String, dynamic>);
      if (mounted && revision == _valuationVersion) {
        setState(() => _valuation = result);
      }
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(t.x('common.error'))));
      }
    } finally {
      if (mounted) setState(() => _valuing = false);
    }
  }

  void _resetValue() {
    _valuation = null;
    _valuationVersion++;
  }

  final List<Map<String, String>> _ornaments = [_blankOrnament()];

  static Map<String, String> _blankOrnament() => {
        'type': '',
        'spec': '',
        'qty': '1',
        'gross': '',
        'wastage': '',
        'net': '',
        'rate': '',
      };

  Future<void> _loadGoldMaster() async {
    try {
      final svc = ref.read(goldServiceProvider);
      final m = await svc.master();
      final cfg = await svc.config();
      if (!mounted) return;
      setState(() {
        _ornTypes = {for (final row in m.ornamentTypes) row['name']: row}
            .values
            .toList();
        _ornSpecs = {for (final row in m.ornamentSpecs) row['name']: row}
            .values
            .toList();
        _banks =
            {for (final row in m.bankNames) row['name']: row}.values.toList();
        _ltv = cfg['defaultLtvPercent'] as num?;
        final r = cfg['goldPureRatePerGram'];
        _goldRate = r is num ? r.toDouble() : null;
        if (_goldRate != null) {
          for (final o in _ornaments) {
            o['rate'] = o['rate']!.isEmpty ? _goldRate!.toString() : o['rate']!;
          }
        }
      });
    } catch (_) {/* tolerate pre-migration */}
  }

  Map<String, dynamic> _goldCollateralMap() => {
        'packetNo':
            _goldPacket.text.trim().isEmpty ? null : _goldPacket.text.trim(),
        'marketRatePerGram': _goldRate,
        if (_storage.text.trim().isNotEmpty)
          'storageLocation': _storage.text.trim(),
        if (_ltv != null) 'eligibleLtvPercent': _ltv,
        'items': [
          for (final o in _ornaments)
            if ((o['type'] ?? '').isNotEmpty ||
                (o['gross'] ?? '').isNotEmpty ||
                (o['net'] ?? '').isNotEmpty)
              {
                'ornamentType': o['type'],
                if ((o['purity'] ?? '').isNotEmpty) 'purityKarat': o['purity'],
                if ((o['bank'] ?? '').isNotEmpty) 'bankName': o['bank'],
                if ((o['refNo'] ?? '').isNotEmpty) 'refNo': o['refNo'],
                'specification': (o['spec'] ?? '').isEmpty ? null : o['spec'],
                'quantity': int.tryParse(o['qty'] ?? '1') ?? 1,
                'grossWeightGrams': double.tryParse(o['gross'] ?? '') ?? 0,
                'wastageGrams': double.tryParse(o['wastage'] ?? '') ?? 0,
                if ((o['net'] ?? '').isNotEmpty)
                  'netWeightGrams': double.tryParse(o['net'] ?? ''),
                'ratePerGram': double.tryParse(o['rate'] ?? '') ?? 0,
              },
        ],
      };

  // Property loan fields
  String _propertyType = 'residential';
  final _propertyValue = TextEditingController();
  final _propertyAddress = TextEditingController();
  File? _propertyTitleDeedImage;
  File? _propertyEcImage;
  File? _propertyTaxReceiptImage;

  // Product finance fields
  final _productName = TextEditingController();
  final _productCategory = TextEditingController();
  final _productBrand = TextEditingController();
  final _productModelNo = TextEditingController();
  final _productSerialNo = TextEditingController();
  final _productDealerName = TextEditingController();
  final _productInvoiceNo = TextEditingController();
  final _productInvoiceAmount = TextEditingController();
  final _productDownPayment = TextEditingController();
  File? _productInvoiceImage;
  File? _productPhotoImage;

  Future<void> _pickPropertyDoc(String type) async {
    final src = await _showImagePickerSheet();
    if (src == null) return;
    final x = await _picker.pickImage(
      source: src,
      maxWidth: 1200,
      maxHeight: 1200,
      imageQuality: 80,
    );
    if (x == null) return;
    setState(() {
      if (type == 'titleDeed') _propertyTitleDeedImage = File(x.path);
      if (type == 'ec') _propertyEcImage = File(x.path);
      if (type == 'tax') _propertyTaxReceiptImage = File(x.path);
    });
  }

  Future<void> _pickProductDoc(String type) async {
    final src = await _showImagePickerSheet();
    if (src == null) return;
    final x = await _picker.pickImage(
      source: src,
      maxWidth: 1200,
      maxHeight: 1200,
      imageQuality: 80,
    );
    if (x == null) return;
    setState(() {
      if (type == 'invoice') _productInvoiceImage = File(x.path);
      if (type == 'photo') _productPhotoImage = File(x.path);
    });
  }

  Widget _buildDocUploadTile({
    required String label,
    required File? file,
    required VoidCallback onPick,
    required VoidCallback onClear,
  }) {
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 12),
      margin: const EdgeInsets.only(bottom: 8),
      decoration: BoxDecoration(
        border: Border.all(color: AppColors.border),
        borderRadius: BorderRadius.circular(AppTokens.radiusSm),
      ),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  label,
                  style: AppTypography.caption
                      .copyWith(fontWeight: FontWeight.bold),
                ),
                const SizedBox(height: 4),
                Text(
                  file != null
                      ? file.path.split(Platform.isWindows ? '\\' : '/').last
                      : 'No file selected',
                  style: AppTypography.caption
                      .copyWith(color: AppColors.textLight),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
              ],
            ),
          ),
          if (file != null) ...[
            ClipRRect(
              borderRadius: BorderRadius.circular(4),
              child: Image.file(file, width: 40, height: 40, fit: BoxFit.cover),
            ),
            const SizedBox(width: 8),
            IconButton(
              icon: const Icon(Icons.delete_outline, color: AppColors.danger),
              onPressed: onClear,
            ),
          ] else
            IconButton(
              icon: Icon(Icons.camera_alt_outlined, color: AppColors.primary),
              onPressed: onPick,
            ),
        ],
      ),
    );
  }

  // Step 2 — principal/terms
  // LOAN-03: start blank (web has no invented amounts).
  final _principal = TextEditingController();
  String _deductionType = 'upfront_fixed';
  final _deduction = TextEditingController();
  final _tenure = TextEditingController();
  String _frequency = 'daily';
  DateTime _customEndDate = DateTime.now().add(const Duration(days: 30));
  int? _dueDay; // day-of-month (monthly) / day-of-week (weekly); null for daily
  DateTime _startDate = DateTime.now();
  final _penaltyRate = TextEditingController();
  List<LoanPackage> _packages = [];
  String? _packageId;

  Future<void> _loadPackages() async {
    try {
      final packages = await ref.read(settingsServiceProvider).packages();
      if (mounted) setState(() => _packages = packages);
    } catch (_) {
      // Terms remain editable when package master data is unavailable.
    }
  }

  void _applyPackage(String? id) {
    final matches = _packages.where((p) => p.id == id);
    setState(() {
      _packageId = id;
      if (matches.isEmpty) return;
      final package = matches.first;
      _principal.text = package.principal.toString();
      _deduction.text = package.deduction.toString();
      // The stored package deduction is always a rupee amount.
      _deductionType = 'upfront_fixed';
      _tenure.text = package.tenure.toString();
      _frequency = package.frequency;
      _penaltyRate.text = package.penaltyRate.toString();
      _dueDay = null;
      _calc = null;
    });
    _recalc();
  }

  // Step 3 — guarantor
  final _gName = TextEditingController();
  final _gPhone = TextEditingController();
  final _gAadhar = TextEditingController();
  final _gAddress = TextEditingController();
  String? _gRelation;
  File? _gPhoto;
  String? _existingGuarantorPhotoUrl;
  String? _selectedExistingGuarantorId;
  final _voucherRef = TextEditingController();

  void _applyExistingGuarantor(Guarantor? g) {
    setState(() {
      _selectedExistingGuarantorId = g?.id;
      _gPhoto = null;
      if (g == null) {
        _gName.clear();
        _gPhone.clear();
        _gAadhar.clear();
        _gAddress.clear();
        _gRelation = null;
        _existingGuarantorPhotoUrl = null;
        return;
      }
      _gName.text = g.name;
      _gPhone.text = g.phone;
      _gAadhar.text = g.aadharNumber ?? '';
      _gAddress.text = g.address ?? '';
      _gRelation = g.relation;
      _existingGuarantorPhotoUrl = g.photoUrl;
    });
  }

  // Wizard / submit
  final _page = PageController();
  int _step = 0;
  LoanCalculation? _calc;
  bool _calculating = false;
  bool _submitting = false;
  String? _error;
  final _picker = ImagePicker();

  List<Widget> _buildOrnamentRows(T tr) {
    final rows = <Widget>[];
    for (var i = 0; i < _ornaments.length; i++) {
      final o = _ornaments[i];
      rows.add(
        Container(
          key: ObjectKey(o),
          margin: const EdgeInsets.only(bottom: 14),
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: AppColors.surface,
            border: Border.all(color: AppColors.accent.withAlpha(40)),
            borderRadius: BorderRadius.circular(20),
          ),
          child: Column(
            children: [
              Row(
                children: [
                  Expanded(child: _ornTypeField(o)),
                  const SizedBox(width: 8),
                  Expanded(child: _ornSpecField(o)),
                ],
              ),
              const SizedBox(height: 8),
              for (final pair in [
                [('qty', 'hp.qty'), ('gross', 'gold.field.grossWeight')],
                [('wastage', 'gold.wastage'), ('net', 'gold.field.netWeight')],
                [('rate', 'gold.gram'), ('purity', 'gold.field.purity')],
              ])
                Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: Row(
                    children: [
                      for (final (key, label) in pair)
                        Expanded(
                          child: Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 3),
                            child: _ornNum(o, key, tr.x(label)),
                          ),
                        ),
                    ],
                  ),
                ),
              if (_banks.isNotEmpty)
                DropdownButtonFormField<String>(
                  decoration: InputDecoration(labelText: tr.x('fld.bank_name')),
                  isExpanded: true,
                  initialValue: o['bank'],
                  items: [
                    DropdownMenuItem(
                      value: '',
                      child: Text(tr.x('veh.not_set')),
                    ),
                    for (final b in _banks)
                      DropdownMenuItem(
                        value: b['name'] as String,
                        child: Text(b['name'].toString()),
                      ),
                  ],
                  onChanged: (v) => o['bank'] = v ?? '',
                ),
              TextFormField(
                initialValue: o['refNo'],
                decoration: InputDecoration(
                  labelText: tr.x('enterprise.bankEvidence'),
                ),
                onChanged: (v) => o['refNo'] = v.trim(),
              ),
              Row(
                children: [
                  const Spacer(),
                  if (_ornaments.length > 1)
                    IconButton(
                      icon: const Icon(
                        Icons.delete_outline,
                        color: AppColors.danger,
                      ),
                      onPressed: () => setState(() {
                        _resetValue();
                        _ornaments.removeAt(i);
                      }),
                    ),
                ],
              ),
            ],
          ),
        ),
      );
    }
    rows.add(
      OutlinedButton.icon(
        onPressed: () => setState(
          () {
            _resetValue();
            _ornaments.add(
              _blankOrnament()..['rate'] = _goldRate?.toString() ?? '',
            );
          },
        ),
        icon: const Icon(Icons.add),
        label: Text(tr.x('hp.addOrnament')),
      ),
    );
    rows.add(
      FilledButton.icon(
        onPressed: _valuing ? null : _valueGold,
        icon: const Icon(Icons.calculate_outlined),
        label: Text(tr.x('gold.field.assessedValue')),
      ),
    );
    if (_valuation != null) {
      final money = ref.watch(receiptCurrencyProvider);
      rows.add(
        ListTile(
          leading:const FinanceIcon(Icons.diamond_outlined),
          shape: RoundedRectangleBorder(borderRadius:BorderRadius.circular(18)),
          tileColor:AppColors.accentSoft,
          title: Text(money.format(_valuation!['totalValue'])),
          subtitle: Text(
            '${tr.x('gold.field.netWeight')} · ${_valuation!['totalNetWeight']} g',
          ),
        ),
      );
      for (final line in _valuation!['lines'] as List) {
        rows.add(
          Text(
            "${line['netWeightGrams']} g · ${money.format(line['value'])}",
          ),
        );
      }
    }
    return rows;
  }

  Widget _ornTypeField(Map<String, String> o) {
    if (_ornTypes.isEmpty) {
      return TextFormField(
        initialValue: o['type'],
        decoration: InputDecoration(
          labelText: T.of(ref).x('gold.master.types'),
          isDense: true,
          border: const OutlineInputBorder(),
        ),
        onChanged: (v) => o['type'] = v,
      );
    }
    return DropdownButtonFormField<String>(
      initialValue: (o['type'] ?? '').isEmpty ? null : o['type'],
      isExpanded: true,
      decoration: InputDecoration(
        labelText: T.of(ref).x('gold.master.types'),
        isDense: true,
        border: const OutlineInputBorder(),
      ),
      items: [
        for (final t in _ornTypes)
          DropdownMenuItem(
            value: t['name'] as String,
            child: Text(t['name'] as String, overflow: TextOverflow.ellipsis),
          ),
      ],
      onChanged: (v) => setState(() => o['type'] = v ?? ''),
    );
  }

  Widget _ornSpecField(Map<String, String> o) {
    if (_ornSpecs.isEmpty) {
      return TextFormField(
        initialValue: o['spec'],
        decoration: InputDecoration(
          labelText: T.of(ref).x('gold.master.specs'),
          isDense: true,
          border: const OutlineInputBorder(),
        ),
        onChanged: (v) => o['spec'] = v,
      );
    }
    return DropdownButtonFormField<String>(
      initialValue: (o['spec'] ?? '').isEmpty ? null : o['spec'],
      isExpanded: true,
      decoration: InputDecoration(
        labelText: T.of(ref).x('gold.master.specs'),
        isDense: true,
        border: const OutlineInputBorder(),
      ),
      items: [
        for (final s in _ornSpecs)
          DropdownMenuItem(
            value: s['name'] as String,
            child: Text(s['name'] as String, overflow: TextOverflow.ellipsis),
          ),
      ],
      onChanged: (v) => setState(() {
        o['spec'] = v ?? '';
        o['purity'] = _ornSpecs
                .where((s) => s['name'] == v)
                .firstOrNull?['purityKarat']
                ?.toString() ??
            '';
      }),
    );
  }

  Widget _ornNum(Map<String, String> o, String key, String label) =>
      TextFormField(
        key: ValueKey((key, key == 'purity' ? o['spec'] : null)),
        initialValue: o[key],
        keyboardType: key == 'purity'
            ? TextInputType.text
            : const TextInputType.numberWithOptions(decimal: true),
        decoration: InputDecoration(
          labelText: label,
          isDense: true,
          border: const OutlineInputBorder(),
        ),
        onChanged: (v) => setState(() {
          _resetValue();
          o[key] = v;
        }),
      );

  @override
  void initState() {
    super.initState();
    if (widget.initialCustomer != null) {
      _customer = widget.initialCustomer;
    }
    _loadPackages();
    for (final field in [_principal, _deduction, _tenure]) {
      field.addListener(() {
        if (mounted && _calc != null) setState(() => _calc = null);
      });
    }
    _loanType = _defaultLoanTypeForApp(
      ref.read(authControllerProvider).user?.appType,
    );
    _loadGoldMaster();
  }

  @override
  void dispose() {
    _storage.dispose();
    _goldPacket.dispose();
    _searchCtrl.dispose();
    for (final c in _cheques) {
      c.dispose();
    }
    _chequeBankName.dispose();
    _chequeNumber.dispose();
    _chequeAmount.dispose();
    _principal.dispose();
    _deduction.dispose();
    _tenure.dispose();
    _penaltyRate.dispose();
    _gName.dispose();
    _gPhone.dispose();
    _gAadhar.dispose();
    _gAddress.dispose();
    _voucherRef.dispose();
    _goldGrams.dispose();
    _goldItems.dispose();
    _propertyValue.dispose();
    _propertyAddress.dispose();
    _productName.dispose();
    _productCategory.dispose();
    _productBrand.dispose();
    _productModelNo.dispose();
    _productSerialNo.dispose();
    _productDealerName.dispose();
    _productInvoiceNo.dispose();
    _productInvoiceAmount.dispose();
    _productDownPayment.dispose();
    _page.dispose();
    super.dispose();
  }

  void _go(int i) {
    setState(() => _step = i);
    _page.animateToPage(
      i,
      duration: const Duration(milliseconds: 250),
      curve: Curves.easeOut,
    );
  }

  // ── Calculation helpers ───────────────────────────────────────────────
  double get _principalNum => double.tryParse(_principal.text) ?? 0;
  double get _deductionNum => double.tryParse(_deduction.text) ?? 0;
  int get _tenureNum => int.tryParse(_tenure.text) ?? 0;

  String _defaultLoanTypeForApp(String? appType) {
    switch (AppType.normalize(appType ?? '')) {
      case AppType.goldloan:
        return 'gold';
      case AppType.property:
        return 'property';
      case AppType.productfinance:
        return 'other';
      default:
        return 'cheque';
    }
  }

  String _buildCollateralJson() {
    if (_loanType == 'cheque') {
      return jsonEncode({
        'bankName': _chequeBankName.text.trim(),
        'chequeNumber': _chequeNumber.text.trim(),
        'chequeAmount': double.tryParse(_chequeAmount.text) ?? 0,
      });
    } else if (_loanType == 'gold') {
      return jsonEncode({
        'grams': double.tryParse(_goldGrams.text) ?? 0,
        'carat': _goldCarat,
        'items': _goldItems.text.trim(),
      });
    } else if (_loanType == 'property') {
      return jsonEncode({
        'type': _propertyType,
        'value': double.tryParse(_propertyValue.text) ?? 0,
        'address': _propertyAddress.text.trim(),
      });
    }
    return '';
  }

  Map<String, dynamic> _propertyCollateralMap({
    String? titleDeedPath,
    String? ecPath,
    String? taxReceiptPath,
  }) =>
      {
        'propertyType': _propertyType,
        'address': _propertyAddress.text.trim().isEmpty
            ? null
            : _propertyAddress.text.trim(),
        'marketValue': _propertyValue.text.trim().isEmpty
            ? null
            : double.tryParse(_propertyValue.text),
        'titleDeedPath': titleDeedPath,
        'ecPath': ecPath,
        'taxReceiptPath': taxReceiptPath,
      };

  Map<String, dynamic> _productItemMap({
    String? invoicePath,
    String? photoPath,
  }) =>
      {
        'category': _productCategory.text.trim().isEmpty
            ? null
            : _productCategory.text.trim(),
        'productName':
            _productName.text.trim().isEmpty ? null : _productName.text.trim(),
        'brand': _productBrand.text.trim().isEmpty
            ? null
            : _productBrand.text.trim(),
        'modelNo': _productModelNo.text.trim().isEmpty
            ? null
            : _productModelNo.text.trim(),
        'serialNo': _productSerialNo.text.trim().isEmpty
            ? null
            : _productSerialNo.text.trim(),
        'dealerName': _productDealerName.text.trim().isEmpty
            ? null
            : _productDealerName.text.trim(),
        'invoiceNo': _productInvoiceNo.text.trim().isEmpty
            ? null
            : _productInvoiceNo.text.trim(),
        'invoiceAmount': _productInvoiceAmount.text.trim().isEmpty
            ? null
            : double.tryParse(_productInvoiceAmount.text),
        'downPayment': _productDownPayment.text.trim().isEmpty
            ? null
            : double.tryParse(_productDownPayment.text),
        'invoicePath': invoicePath,
        'photoPath': photoPath,
      };

  double _netDisbursed() => _calc?.disbursedAmount ?? 0;

  /// FUND-1: server answer for the previewed payout (agent float, or the
  /// customer's branch pool for admins). Never compared on the device.
  LoanFunding? _funding;

  Future<void> _refreshFunding() async {
    final amount = _netDisbursed();
    if (amount <= 0) {
      if (mounted) setState(() => _funding = null);
      return;
    }
    try {
      final f = await ref
          .read(loanServiceProvider)
          .funding(amount: amount, customerId: _customer?.id);
      if (mounted) setState(() => _funding = f);
    } catch (_) {
      if (mounted) setState(() => _funding = null);
    }
  }

  bool get _canMoveCash {
    final role = ref.read(authControllerProvider).user?.role;
    return role == UserRole.admin ||
        role == UserRole.superadmin ||
        role == UserRole.developer;
  }

  static const _weekdays = [
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
  ];
  String _weekdayLabel(int d) => _weekdays[d.clamp(0, 6)];

  // LOAN-02: 'bullet' is a UI choice — one payment termDays (the tenure field)
  // after the start; sent as frequency daily + termType bullet, as web does.
  bool get _isBullet => _frequency == 'bullet';
  String get _apiFrequency => _isBullet ? 'daily' : _frequency;

  Future<void> _recalc() async {
    final isSingle = _frequency == 'single_payment';
    final isCustom = _frequency == 'custom_duration';
    final tenureVal = isSingle || _isBullet ? 1 : _tenureNum;
    if (_principalNum <= 0 ||
        tenureVal <= 0 ||
        (_isBullet && _tenureNum <= 0)) {
      return;
    }
    setState(() => _calculating = true);
    try {
      _calc = await ref.read(loanServiceProvider).calculate(
            principal: _principalNum,
            interestRate: _deductionNum,
            interestType: _deductionType,
            tenure: tenureVal,
            frequency: _apiFrequency,
            startDate: _startDate,
            dueDay: (_frequency == 'daily' || isSingle || isCustom || _isBullet)
                ? null
                : _dueDay,
            endDate: (isSingle || isCustom) ? _customEndDate : null,
            termType: _isBullet ? 'bullet' : null,
            termDays: _isBullet ? _tenureNum : null,
          );
    } catch (e) {
      _error = customerError(context, e);
    } finally {
      if (mounted) setState(() => _calculating = false);
    }
    await _refreshFunding();
  }

  // ── Submit ────────────────────────────────────────────────────────────
  Future<void> _submit() async {
    if (_customer == null) return;
    // FUND-2: a branch pool that cannot cover the payout never creates the
    // loan; the popup sends the admin to add capital first.
    final f = _funding;
    if (f != null && !f.sufficient && f.isBranch) {
      await showFundingDialog(context, ref, f, canAct: _canMoveCash);
      return;
    }
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final uploader = ref.read(uploadServiceProvider);

      String? guarantorPhotoUrl;
      if (_gPhoto != null) {
        final r = await uploader.uploadFile(_gPhoto!);
        guarantorPhotoUrl = r.url;
      }

      final cheques = <Map<String, dynamic>>[];
      for (final c in _cheques) {
        if (c.bank.text.trim().isEmpty || c.number.text.trim().isEmpty) {
          continue;
        }
        String? url = c.uploadedUrl;
        if (c.image != null && url == null) {
          final r = await uploader.uploadFile(c.image!);
          url = r.url;
          c.uploadedUrl = url;
        }
        cheques.add({
          'bankName': c.bank.text.trim(),
          'chequeNumber': c.number.text.trim(),
          if (c.amount.text.isNotEmpty)
            'amount': double.tryParse(c.amount.text) ?? 0,
          if (url != null) 'imageUrl': url,
        });
      }

      Map<String, dynamic>? guarantorPayload;
      if (_gName.text.trim().isNotEmpty && _gPhone.text.trim().isNotEmpty) {
        guarantorPayload = {
          'name': _gName.text.trim(),
          'phone': _gPhone.text.trim(),
          if (_gAadhar.text.trim().isNotEmpty)
            'aadharNumber': _gAadhar.text.trim(),
          if (_gAddress.text.trim().isNotEmpty)
            'address': _gAddress.text.trim(),
          if (_gRelation != null) 'relation': _gRelation,
          if (guarantorPhotoUrl != null)
            'photoUrl': guarantorPhotoUrl
          else if (_existingGuarantorPhotoUrl != null)
            'photoUrl': _existingGuarantorPhotoUrl,
        };
      }

      String? propertyTitleDeedUrl;
      if (_propertyTitleDeedImage != null) {
        final r = await uploader.uploadFile(_propertyTitleDeedImage!);
        propertyTitleDeedUrl = r.url;
      }
      String? propertyEcUrl;
      if (_propertyEcImage != null) {
        final r = await uploader.uploadFile(_propertyEcImage!);
        propertyEcUrl = r.url;
      }
      String? propertyTaxReceiptUrl;
      if (_propertyTaxReceiptImage != null) {
        final r = await uploader.uploadFile(_propertyTaxReceiptImage!);
        propertyTaxReceiptUrl = r.url;
      }

      String? productInvoiceUrl;
      if (_productInvoiceImage != null) {
        final r = await uploader.uploadFile(_productInvoiceImage!);
        productInvoiceUrl = r.url;
      }
      String? productPhotoUrl;
      if (_productPhotoImage != null) {
        final r = await uploader.uploadFile(_productPhotoImage!);
        productPhotoUrl = r.url;
      }

      final isSingle = _frequency == 'single_payment';
      final isCustom = _frequency == 'custom_duration';
      final tenureVal = isSingle || _isBullet ? 1 : _tenureNum;

      final created = await ref.read(loanServiceProvider).create(
            termType: _isBullet ? 'bullet' : null,
            termDays: _isBullet ? _tenureNum : null,
            customerId: _customer!.id,
            principal: _principalNum,
            deduction: _deductionNum,
            deductionType: _deductionType,
            tenure: tenureVal,
            frequency: _apiFrequency,
            startDate: _startDate,
            dueDay: (_frequency == 'daily' || isSingle || isCustom || _isBullet)
                ? null
                : _dueDay,
            endDate: (isSingle || isCustom) ? _customEndDate : null,
            penaltyRate: _penaltyRate.text.trim().isEmpty
                ? null
                : double.tryParse(_penaltyRate.text.trim()),
            loanType: _loanType,
            collateralDetails: _buildCollateralJson(),
            voucherRef: _voucherRef.text.trim().isEmpty
                ? null
                : _voucherRef.text.trim(),
            guarantor: guarantorPayload,
            securityCheques: cheques.isEmpty ? null : cheques,
            goldCollateral: _loanType == 'gold' ? _goldCollateralMap() : null,
            propertyCollateral: _loanType == 'property'
                ? _propertyCollateralMap(
                    titleDeedPath: propertyTitleDeedUrl,
                    ecPath: propertyEcUrl,
                    taxReceiptPath: propertyTaxReceiptUrl,
                  )
                : null,
            productItem: _loanType == 'other'
                ? _productItemMap(
                    invoicePath: productInvoiceUrl,
                    photoPath: productPhotoUrl,
                  )
                : null,
          );
      if (!mounted) return;
      final loan = created.loan;
      ref.invalidate(loansProvider);
      final t = T.of(ref);
      final queued = created.funding;
      if (loan.status == 'pending_review' &&
          queued != null &&
          !queued.sufficient) {
        // FUND-2: queued for approval; show what must be released first.
        await showFundingDialog(
          context,
          ref,
          queued,
          canAct: false,
          submitted: true,
        );
        if (mounted) context.go('/approvals');
      } else if (loan.status == 'pending_review') {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(t.x('msg.loan_request_submitted')),
          ),
        );
        context.go('/approvals');
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('${t.x('msg.created_prefix')} ${loan.loanCode}'),
          ),
        );
        context.go('/loans');
      }
    } catch (e) {
      setState(() => _error = customerError(context, e));
      // FUND-2: the MONEY-16 409 carries the server figures.
      final blocked = e is ApiException && e.isConflict && e.data is Map
          ? LoanFunding.tryParse((e.data as Map)['funding'])
          : null;
      if (blocked != null && mounted) {
        await showFundingDialog(context, ref, blocked, canAct: _canMoveCash);
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = T.of(ref);
    final canBypass =
        ref.watch(authControllerProvider).user?.bypassLoanApproval ?? false;
    return Scaffold(
      appBar: AppBar(
        title:
            Text(canBypass ? t.x('title.new_loan') : t.x('title.request_loan')),
        centerTitle: true,
        leading: IconButton(
          icon: const Icon(Icons.arrow_back),
          onPressed: () =>
              context.canPop() ? context.pop() : context.go('/loans'),
        ),
        actions: [
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 16),
            child: Text(
              '${t.x('step.label')} ${_step + 1}/5',
              style: AppTypography.caption,
            ),
          ),
        ],
        bottom: PreferredSize(
          preferredSize: const Size.fromHeight(4),
          child: Row(
            children: List.generate(5, (i) {
              return Expanded(
                child: Container(
                  height: 4,
                  color: i <= _step ? AppColors.primary : AppColors.border,
                ),
              );
            }),
          ),
        ),
      ),
      body: PageView(
        controller: _page,
        physics: const NeverScrollableScrollPhysics(),
        children: [
          _stepCustomer(),
          _stepLoanType(),
          _stepTerms(),
          _stepGuarantor(),
          _stepReview(),
        ],
      ),
      bottomNavigationBar: SafeArea(
        top: false,
        child: Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: AppColors.surface,
            border: Border(top: BorderSide(color: AppColors.border)),
          ),
          child: Row(
            children: [
              if (_step > 0)
                Expanded(
                  child: AppButton(
                    label: t.x('btn.back'),
                    variant: AppButtonVariant.secondary,
                    expand: true,
                    onPressed: _submitting ? null : () => _go(_step - 1),
                  ),
                ),
              if (_step > 0) const SizedBox(width: 12),
              if (_step == 0 &&
                  ref.watch(authControllerProvider).user?.appType ==
                      AppType.autofinance)
                Expanded(
                  child: TextButton(
                    onPressed: _customer == null ? null : () => _go(1),
                    child: Text(t.x('sec.loan_type')),
                  ),
                ),
              Expanded(
                flex: 2,
                child: AppButton(
                  label: _step == 4
                      ? t.x('btn.create_loan')
                      : _step == 0 &&
                              ref.watch(authControllerProvider).user?.appType ==
                                  AppType.autofinance
                          ? t.x('hp.account')
                          : t.x('btn.next'),
                  expand: true,
                  loading: _submitting || _calculating,
                  onPressed: _onPrimary(),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  void _customerSelected() {
    if (ref.read(authControllerProvider).user?.appType == AppType.autofinance) {
      Navigator.of(context).push(
        MaterialPageRoute<void>(
          builder: (_) => HpOrigination(customer: _customer!),
        ),
      );
    } else {
      _go(1);
    }
  }

  VoidCallback? _onPrimary() {
    if (_submitting) return null;
    switch (_step) {
      case 0:
        return _customer == null ? null : _customerSelected;
      case 1:
        if ((_frequency == 'weekly' ||
                _frequency == 'biweekly' ||
                _frequency == 'monthly') &&
            _dueDay == null) {
          return null;
        }
        return () => _go(2);
      case 2:
        return _principalNum <= 0 || _tenureNum <= 0
            ? null
            : () async {
                await _recalc();
                if (mounted) _go(3);
              };
      case 3:
        return () => _go(4);
      case 4:
        return _submit;
    }
    return null;
  }

  // ─────────────────────── Step 0: Customer ───────────────────────────
  Widget _stepCustomer() {
    final async = ref.watch(loanEligibleCustomersProvider);
    final t = T.of(ref);

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
          child: Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _searchCtrl,
                  onChanged: (v) {
                    ref.read(loanCustomerSearchProvider.notifier).state = v;
                  },
                  decoration: InputDecoration(
                    hintText: t.x('fld.search_customer'),
                    prefixIcon: const Icon(Icons.search, size: 20),
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(AppTokens.radiusSm),
                    ),
                    isDense: true,
                  ),
                ),
              ),
              const SizedBox(width: 8),
              FilledButton.icon(
                style: FilledButton.styleFrom(
                  backgroundColor: AppColors.primary,
                  padding: const EdgeInsets.symmetric(
                    horizontal: 14,
                    vertical: 14,
                  ),
                ),
                onPressed: _openNewCustomer,
                icon: const Icon(Icons.person_add_alt_1, size: 18),
                label: Text(t.x('btn.new')),
              ),
            ],
          ),
        ),
        Expanded(
          child: async.when(
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (e, _) => Center(child: Text(customerError(context, e))),
            data: (customers) {
              if (customers.isEmpty) {
                return Center(
                  child: Padding(
                    padding: const EdgeInsets.all(24),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(
                          Icons.person_search,
                          size: 56,
                          color: AppColors.textLight,
                        ),
                        const SizedBox(height: 12),
                        Text(
                          t.x('empty.no_customers'),
                          style: AppTypography.bodyLarge,
                        ),
                        const SizedBox(height: 4),
                        Text(
                          t.x('empty.tap_new'),
                          style: AppTypography.caption,
                        ),
                      ],
                    ),
                  ),
                );
              }
              return ListView.builder(
                padding: const EdgeInsets.fromLTRB(16, 4, 16, 16),
                itemCount: customers.length,
                itemBuilder: (_, i) {
                  final c = customers[i];
                  final selected = _customer?.id == c.id;
                  return Container(
                    margin: const EdgeInsets.only(bottom: 8),
                    child: Material(
                      color:
                          selected ? AppColors.primaryLight : AppColors.surface,
                      borderRadius: BorderRadius.circular(AppTokens.radius),
                      child: InkWell(
                        borderRadius: BorderRadius.circular(AppTokens.radius),
                        onTap: () {
                          setState(() => _customer = c);
                          _refreshFunding();
                        },
                        child: Container(
                          padding: const EdgeInsets.all(14),
                          decoration: BoxDecoration(
                            borderRadius:
                                BorderRadius.circular(AppTokens.radius),
                            border: Border.all(
                              color: selected
                                  ? AppColors.primary
                                  : AppColors.border,
                            ),
                          ),
                          child: Row(
                            children: [
                              CircleAvatar(
                                backgroundColor: AppColors.primary,
                                child: Text(
                                  c.initials,
                                  style: const TextStyle(color: Colors.white),
                                ),
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      c.name,
                                      style: AppTypography.bodyLarge,
                                    ),
                                    Text(
                                      '${c.customerCode} • ${c.phone}',
                                      style: AppTypography.caption.copyWith(
                                        fontFamily: 'monospace',
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              if (selected)
                                Icon(
                                  Icons.check_circle,
                                  color: AppColors.primary,
                                ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  );
                },
              );
            },
          ),
        ),
      ],
    );
  }

  Future<void> _openNewCustomer() async {
    final result = await context.push<Object?>('/customers/new?returnTo=loan');
    if (!mounted) return;
    ref.invalidate(customerListProvider);
    ref.invalidate(loanEligibleCustomersProvider);
    if (result is Customer) {
      setState(() => _customer = result);
      _refreshFunding();
      _customerSelected();
    }
  }

  // ─────────────────────── Step 1: Loan Type & Cheques ─────────────────
  Widget _stepLoanType() {
    final tr = T.of(ref);
    final appType = AppType.normalize(
      ref.watch(authControllerProvider).user?.appType ?? '',
    );
    final loanTypes = <(String, String, IconData)>[
      if (appType == AppType.productfinance)
        ('other', tr.x('lt.product'), Icons.shopping_bag_outlined)
      else if (appType == AppType.property)
        ('property', tr.x('lt.property'), Icons.home_work_outlined)
      else if (appType == AppType.goldloan)
        ('gold', tr.x('lt.gold'), Icons.diamond_outlined)
      else ...[
        (
          'cheque',
          tr.x('lt.cheque'),
          Icons.account_balance_wallet_outlined,
        ),
        ('gold', tr.x('lt.gold'), Icons.diamond_outlined),
        ('property', tr.x('lt.property'), Icons.home_work_outlined),
      ],
    ];
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(tr.x('sec.loan_type'), style: AppTypography.sectionTitle),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final lt in loanTypes)
              ChoiceChip(
                selected: _loanType == lt.$1,
                selectedColor: AppColors.primary,
                backgroundColor: AppColors.surface,
                checkmarkColor: AppColors.onPrimary,
                side: BorderSide(
                  color: AppColors.primary,
                  width: 1.2,
                ),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(AppTokens.radiusSm),
                ),
                label: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(
                      lt.$3,
                      size: 16,
                      color: _loanType == lt.$1
                          ? AppColors.onPrimary
                          : AppColors.primary,
                    ),
                    const SizedBox(width: 6),
                    Text(
                      lt.$2,
                      style: TextStyle(
                        color: _loanType == lt.$1
                            ? AppColors.onPrimary
                            : AppColors.primary,
                        fontWeight: _loanType == lt.$1
                            ? FontWeight.w700
                            : FontWeight.w600,
                      ),
                    ),
                  ],
                ),
                onSelected: (_) => setState(() => _loanType = lt.$1),
              ),
          ],
        ),
        const SizedBox(height: 16),
        if (_loanType == 'cheque') ...[
          AppTextField(
            label: tr.x('fld.bank_name'),
            controller: _chequeBankName,
          ),
          const SizedBox(height: 12),
          AppTextField(
            label: tr.x('fld.cheque_no'),
            controller: _chequeNumber,
            keyboardType: TextInputType.number,
          ),
          const SizedBox(height: 12),
          AppTextField(
            label: tr.x('fld.amount'),
            controller: _chequeAmount,
            keyboardType: TextInputType.number,
          ),
          const SizedBox(height: 16),
        ] else if (_loanType == 'gold') ...[
          AppTextField(
            label: tr.x('gold.field.packet'),
            controller: _goldPacket,
          ),
          const SizedBox(height: 12),
          AppTextField(
            label: tr.x('hp.storage'),
            controller: _storage,
          ),
          const SizedBox(height: 12),
          ..._buildOrnamentRows(tr),
          const SizedBox(height: 16),
        ] else if (_loanType == 'property') ...[
          Text(tr.x('fld.property_type'), style: AppTypography.label),
          const SizedBox(height: 6),
          DropdownButtonFormField<String>(
            initialValue: _propertyType,
            decoration: InputDecoration(
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(AppTokens.radiusSm),
              ),
              isDense: true,
            ),
            items: [
              DropdownMenuItem(
                value: 'residential',
                child: Text(tr.x('fld.property_type_residential')),
              ),
              DropdownMenuItem(
                value: 'commercial',
                child: Text(tr.x('fld.property_type_commercial')),
              ),
              DropdownMenuItem(
                value: 'land',
                child: Text(tr.x('fld.property_type_land')),
              ),
            ],
            onChanged: (v) =>
                setState(() => _propertyType = v ?? 'residential'),
          ),
          const SizedBox(height: 12),
          AppTextField(
            label: tr.x('fld.property_value'),
            controller: _propertyValue,
            keyboardType: TextInputType.number,
            hintText: 'e.g. 500000',
          ),
          const SizedBox(height: 12),
          AppTextField(
            label: tr.x('fld.property_address'),
            controller: _propertyAddress,
            hintText: tr.x('fld.address'),
          ),
          const SizedBox(height: 12),
          Text('Collateral Documents', style: AppTypography.sectionTitle),
          const SizedBox(height: 8),
          _buildDocUploadTile(
            label: 'Title Deed',
            file: _propertyTitleDeedImage,
            onPick: () => _pickPropertyDoc('titleDeed'),
            onClear: () => setState(() => _propertyTitleDeedImage = null),
          ),
          _buildDocUploadTile(
            label: 'Encumbrance Certificate (EC)',
            file: _propertyEcImage,
            onPick: () => _pickPropertyDoc('ec'),
            onClear: () => setState(() => _propertyEcImage = null),
          ),
          _buildDocUploadTile(
            label: 'Tax Receipt',
            file: _propertyTaxReceiptImage,
            onPick: () => _pickPropertyDoc('tax'),
            onClear: () => setState(() => _propertyTaxReceiptImage = null),
          ),
          const SizedBox(height: 16),
        ] else if (_loanType == 'other') ...[
          AppTextField(
            label: tr.x('fld.product_name'),
            controller: _productName,
            hintText: 'e.g. LED TV 55 inch',
          ),
          const SizedBox(height: 12),
          AppTextField(
            label: tr.x('fld.product_category'),
            controller: _productCategory,
            hintText: 'Electronics',
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: AppTextField(
                  label: tr.x('fld.product_brand'),
                  controller: _productBrand,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: AppTextField(
                  label: tr.x('fld.product_model_no'),
                  controller: _productModelNo,
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          AppTextField(
            label: tr.x('fld.product_serial_no'),
            controller: _productSerialNo,
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: AppTextField(
                  label: tr.x('fld.product_dealer'),
                  controller: _productDealerName,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: AppTextField(
                  label: tr.x('fld.product_invoice_no'),
                  controller: _productInvoiceNo,
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: AppTextField(
                  label: tr.x('fld.product_invoice_amount'),
                  controller: _productInvoiceAmount,
                  keyboardType: TextInputType.number,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: AppTextField(
                  label: tr.x('fld.product_down_payment'),
                  controller: _productDownPayment,
                  keyboardType: TextInputType.number,
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Text('Collateral Documents', style: AppTypography.sectionTitle),
          const SizedBox(height: 8),
          _buildDocUploadTile(
            label: 'Invoice / Bill',
            file: _productInvoiceImage,
            onPick: () => _pickProductDoc('invoice'),
            onClear: () => setState(() => _productInvoiceImage = null),
          ),
          _buildDocUploadTile(
            label: 'Product Verification Photo',
            file: _productPhotoImage,
            onPick: () => _pickProductDoc('photo'),
            onClear: () => setState(() => _productPhotoImage = null),
          ),
          const SizedBox(height: 16),
        ],
        Text(tr.x('sec.security_cheques'), style: AppTypography.sectionTitle),
        const SizedBox(height: 8),
        for (int i = 0; i < _cheques.length; i++)
          _ChequeTile(
            key: ValueKey(_cheques[i]),
            entry: _cheques[i],
            index: i,
            onRemove: () => setState(() {
              _cheques[i].dispose();
              _cheques.removeAt(i);
            }),
            onPick: () => _pickChequeImage(i),
          ),
        const SizedBox(height: 8),
        OutlinedButton.icon(
          onPressed: () => setState(() => _cheques.add(_ChequeEntry())),
          icon: const Icon(Icons.add),
          label: Text(tr.x('btn.add_cheque')),
        ),
      ],
    );
  }

  Future<void> _pickChequeImage(int i) async {
    final src = await _showImagePickerSheet();
    if (src == null) return;
    final x = await _picker.pickImage(
      source: src,
      maxWidth: 1200,
      maxHeight: 1200,
      imageQuality: 80,
    );
    if (x == null) return;
    setState(() {
      _cheques[i].image = File(x.path);
      _cheques[i].uploadedUrl = null;
    });
  }

  Future<ImageSource?> _showImagePickerSheet() async {
    final tr = T.of(ref);
    ImageSource? src;
    await showModalBottomSheet<void>(
      context: context,
      builder: (ctx) => SafeArea(
        child: Wrap(
          children: [
            ListTile(
              leading: const Icon(Icons.camera_alt_outlined),
              title: Text(tr.x('btn.camera')),
              onTap: () {
                src = ImageSource.camera;
                Navigator.pop(ctx);
              },
            ),
            ListTile(
              leading: const Icon(Icons.photo_library_outlined),
              title: Text(tr.x('btn.gallery')),
              onTap: () {
                src = ImageSource.gallery;
                Navigator.pop(ctx);
              },
            ),
          ],
        ),
      ),
    );
    return src;
  }

  // ─────────────────────── Step 2: Terms ───────────────────────────────
  Widget _stepTerms() {
    final tr = T.of(ref);
    final fmt = ref.watch(currencyFmtProvider);
    // FUND-1: server figures only (POST /loans/funding).
    final funding = _funding;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(tr.x('sec.principal_repay'), style: AppTypography.sectionTitle),
        if (_packages.isNotEmpty) ...[
          const SizedBox(height: 12),
          DropdownButtonFormField<String>(
            initialValue: _packageId,
            decoration: InputDecoration(labelText: tr.x('pkg.select')),
            items: [
              DropdownMenuItem(value: '', child: Text(tr.x('pkg.custom'))),
              for (final package in _packages)
                DropdownMenuItem(value: package.id, child: Text(package.name)),
            ],
            onChanged: (id) => _applyPackage(id == '' ? null : id),
          ),
        ],
        const SizedBox(height: 12),
        AppTextField(
          label: tr.x('fld.principal_amount'),
          controller: _principal,
          keyboardType: TextInputType.number,
        ),
        const SizedBox(height: 12),
        Text(tr.x('plan.upfront'), style: AppTypography.label),
        const SizedBox(height: 6),
        SegmentedButton<String>(
          style: ButtonStyle(
            backgroundColor: WidgetStateProperty.resolveWith<Color>((states) {
              if (states.contains(WidgetState.selected)) {
                return AppColors.primary;
              }
              return AppColors.surface;
            }),
            foregroundColor: WidgetStateProperty.resolveWith<Color>((states) {
              if (states.contains(WidgetState.selected)) {
                return AppColors.onPrimary;
              }
              return AppColors.primary;
            }),
            iconColor: WidgetStateProperty.resolveWith<Color>((states) {
              if (states.contains(WidgetState.selected)) {
                return AppColors.onPrimary;
              }
              return AppColors.primary;
            }),
            side: WidgetStateProperty.resolveWith<BorderSide>((states) {
              return BorderSide(color: AppColors.primary, width: 1.2);
            }),
            textStyle: WidgetStateProperty.resolveWith<TextStyle>((states) {
              if (states.contains(WidgetState.selected)) {
                return const TextStyle(
                  fontWeight: FontWeight.w700,
                  fontSize: 13,
                );
              }
              return const TextStyle(
                fontWeight: FontWeight.w600,
                fontSize: 13,
              );
            }),
          ),
          segments: [
            ButtonSegment(
              value: 'upfront_fixed',
              label: Text(tr.x('plan.upfront')),
            ),
            ButtonSegment(value: 'emi_flat', label: Text(tr.x('plan.emi'))),
          ],
          selected: {
            _deductionType == 'upfront_percentage'
                ? 'upfront_fixed'
                : _deductionType == 'emi_floating'
                    ? 'emi_flat'
                    : _deductionType,
          },
          onSelectionChanged: (s) {
            setState(() {
              // preserve fixed vs % within same family
              if (s.first == 'upfront_fixed') {
                _deductionType = _deductionType == 'upfront_percentage'
                    ? 'upfront_percentage'
                    : 'upfront_fixed';
              } else {
                _deductionType = 'emi_flat';
              }
            });
          },
        ),
        // LOAN-03: EMI family offers flat / floating / interest-only (gated), as web.
        if (!_deductionType.startsWith('upfront')) ...[
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            children: [
              for (final opt in [
                'emi_flat',
                'emi_floating',
                if (ref
                        .watch(authControllerProvider)
                        .user
                        ?.interestOnlyEnabled ??
                    false)
                  'interest_only',
              ])
                ChoiceChip(
                  label: Text(
                    tr.x('plan.$opt'),
                    style: TextStyle(
                      color: _deductionType == opt
                          ? AppColors.onPrimary
                          : AppColors.primary,
                      fontWeight: _deductionType == opt
                          ? FontWeight.w700
                          : FontWeight.w600,
                    ),
                  ),
                  selected: _deductionType == opt,
                  selectedColor: AppColors.primary,
                  backgroundColor: AppColors.surface,
                  checkmarkColor: AppColors.onPrimary,
                  side: BorderSide(
                    color: AppColors.primary,
                    width: 1.2,
                  ),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(AppTokens.radiusSm),
                  ),
                  onSelected: (_) {
                    setState(() {
                      _deductionType = opt;
                      // Interest-only bills monthly (web parity).
                      if (opt == 'interest_only') _frequency = 'monthly';
                    });
                    _recalc();
                  },
                ),
            ],
          ),
        ],
        if (_deductionType.startsWith('upfront')) ...[
          const SizedBox(height: 10),
          Row(
            children: [
              Radio<String>(
                value: 'upfront_fixed',
                activeColor: AppColors.primary,
                groupValue: _deductionType,
                onChanged: (v) =>
                    setState(() => _deductionType = v ?? _deductionType),
              ),
              GestureDetector(
                onTap: () => setState(() => _deductionType = 'upfront_fixed'),
                child: Text(
                  tr.x('plan.fixed_amount'),
                  style: TextStyle(
                    color: _deductionType == 'upfront_fixed'
                        ? AppColors.primary
                        : AppColors.textPrimary,
                    fontWeight: _deductionType == 'upfront_fixed'
                        ? FontWeight.w700
                        : FontWeight.w500,
                  ),
                ),
              ),
              const SizedBox(width: 12),
              Radio<String>(
                value: 'upfront_percentage',
                activeColor: AppColors.primary,
                groupValue: _deductionType,
                onChanged: (v) =>
                    setState(() => _deductionType = v ?? _deductionType),
              ),
              GestureDetector(
                onTap: () =>
                    setState(() => _deductionType = 'upfront_percentage'),
                child: Text(
                  tr.x('plan.percentage'),
                  style: TextStyle(
                    color: _deductionType == 'upfront_percentage'
                        ? AppColors.primary
                        : AppColors.textPrimary,
                    fontWeight: _deductionType == 'upfront_percentage'
                        ? FontWeight.w700
                        : FontWeight.w500,
                  ),
                ),
              ),
            ],
          ),
        ],
        const SizedBox(height: 12),
        AppTextField(
          label: _deductionType == 'upfront_percentage'
              ? tr.x('fld.deduction_pct')
              : _deductionType == 'upfront_fixed'
                  ? tr.x('fld.deduction')
                  : tr.x('fld.interest_rate'),
          controller: _deduction,
          keyboardType: TextInputType.number,
        ),
        const SizedBox(height: 12),
        Text(tr.x('fld.frequency'), style: AppTypography.label),
        const SizedBox(height: 6),
        DropdownButtonFormField<String>(
          key: ValueKey(_frequency),
          initialValue: _frequency,
          isExpanded: true,
          decoration: InputDecoration(
            isDense: true,
            border: OutlineInputBorder(
              borderRadius: BorderRadius.circular(AppTokens.radiusSm),
            ),
          ),
          items: [
            DropdownMenuItem(value: 'daily', child: Text(tr.x('plan.daily'))),
            DropdownMenuItem(value: 'weekly', child: Text(tr.x('plan.weekly'))),
            DropdownMenuItem(
              value: 'biweekly',
              child: Text(tr.x('plan.biweekly')),
            ),
            DropdownMenuItem(
              value: 'monthly',
              child: Text(tr.x('plan.monthly')),
            ),
            // LOAN-02 (D3): custom shapes grouped under one header, as on web.
            DropdownMenuItem(
              enabled: false,
              value: '__custom_header',
              child: Text(
                tr.x('plan.custom_loans'),
                style:
                    AppTypography.caption.copyWith(fontWeight: FontWeight.w700),
              ),
            ),
            DropdownMenuItem(
              value: 'single_payment',
              child: Text(tr.x('plan.single_payment')),
            ),
            if (ref.watch(authControllerProvider).user?.bulletTermEnabled ??
                false)
              DropdownMenuItem(
                value: 'bullet',
                child: Text(tr.x('plan.bullet')),
              ),
            DropdownMenuItem(
              value: 'custom_duration',
              child: Text(tr.x('plan.custom_duration')),
            ),
          ],
          onChanged: (v) {
            if (v == null) return;
            setState(() {
              _frequency = v;
              if (_frequency == 'daily' ||
                  _frequency == 'single_payment' ||
                  _frequency == 'custom_duration' ||
                  _frequency == 'bullet') {
                _dueDay = null;
              }
              if (_frequency == 'single_payment') {
                _tenure.text = '1';
              }
              if (_frequency == 'bullet') _tenure.clear();
            });
            _recalc();
          },
        ),
        if (_frequency == 'weekly' ||
            _frequency == 'biweekly' ||
            _frequency == 'monthly') ...[
          const SizedBox(height: 12),
          Text('${tr.x('fld.due_day')} *', style: AppTypography.label),
          const SizedBox(height: 6),
          DropdownButtonFormField<int>(
            key: ValueKey('${_frequency}_$_dueDay'),
            initialValue: _dueDay,
            isExpanded: true,
            decoration: InputDecoration(
              isDense: true,
              hintText: tr.x('fld.due_day_hint'),
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(AppTokens.radiusSm),
              ),
            ),
            items: (_frequency == 'weekly' || _frequency == 'biweekly')
                ? [
                    for (var d = 0; d <= 6; d++)
                      DropdownMenuItem(
                        value: d,
                        child: Text(_weekdayLabel(d)),
                      ),
                  ]
                : [
                    for (var d = 1; d <= 28; d++)
                      DropdownMenuItem(value: d, child: Text('$d')),
                  ],
            onChanged: (v) {
              setState(() => _dueDay = v);
              _recalc();
            },
          ),
        ],
        if (_frequency != 'single_payment') ...[
          const SizedBox(height: 12),
          AppTextField(
            label: _frequency == 'custom_duration'
                ? tr.x('fld.num_installments')
                : _isBullet
                    ? tr.x('fld.term_days')
                    : tr.x('fld.tenure'),
            controller: _tenure,
            keyboardType: TextInputType.number,
            onChanged: (_) => _recalc(),
          ),
        ],
        const SizedBox(height: 12),
        AppTextField(
          label: tr.x('fld.penalty_rate'),
          controller: _penaltyRate,
          keyboardType: TextInputType.number,
        ),
        if (_frequency == 'single_payment') ...[
          const SizedBox(height: 12),
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: Text(tr.x('fld.start_date'), style: AppTypography.label),
            subtitle: Text(DateFormat('dd MMM yyyy').format(_startDate)),
            trailing: const Icon(Icons.calendar_today_outlined),
            onTap: () async {
              final picked = await showDatePicker(
                context: context,
                initialDate: _startDate,
                firstDate: DateTime.now().subtract(const Duration(days: 30)),
                lastDate: DateTime.now().add(const Duration(days: 365)),
              );
              if (picked != null) {
                setState(() => _startDate = picked);
                _recalc();
              }
            },
          ),
          const SizedBox(height: 12),
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: Text(tr.x('fld.repayment_date'), style: AppTypography.label),
            subtitle: Text(DateFormat('dd MMM yyyy').format(_customEndDate)),
            trailing: const Icon(Icons.event_outlined),
            onTap: () async {
              final picked = await showDatePicker(
                context: context,
                initialDate: _customEndDate.isAfter(_startDate)
                    ? _customEndDate
                    : _startDate.add(const Duration(days: 30)),
                firstDate: _startDate,
                lastDate: DateTime.now().add(const Duration(days: 365 * 5)),
              );
              if (picked != null) {
                setState(() => _customEndDate = picked);
                _recalc();
              }
            },
          ),
        ] else if (_frequency == 'custom_duration') ...[
          const SizedBox(height: 12),
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: Text(tr.x('fld.from_date'), style: AppTypography.label),
            subtitle: Text(DateFormat('dd MMM yyyy').format(_startDate)),
            trailing: const Icon(Icons.calendar_today_outlined),
            onTap: () async {
              final picked = await showDatePicker(
                context: context,
                initialDate: _startDate,
                firstDate: DateTime.now().subtract(const Duration(days: 30)),
                lastDate: DateTime.now().add(const Duration(days: 365)),
              );
              if (picked != null) {
                setState(() => _startDate = picked);
                _recalc();
              }
            },
          ),
          const SizedBox(height: 12),
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: Text(tr.x('fld.to_date'), style: AppTypography.label),
            subtitle: Text(DateFormat('dd MMM yyyy').format(_customEndDate)),
            trailing: const Icon(Icons.event_outlined),
            onTap: () async {
              final picked = await showDatePicker(
                context: context,
                initialDate: _customEndDate.isAfter(_startDate)
                    ? _customEndDate
                    : _startDate.add(const Duration(days: 30)),
                firstDate: _startDate,
                lastDate: DateTime.now().add(const Duration(days: 365 * 5)),
              );
              if (picked != null) {
                setState(() => _customEndDate = picked);
                _recalc();
              }
            },
          ),
        ] else ...[
          const SizedBox(height: 12),
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: Text(tr.x('fld.start_date'), style: AppTypography.label),
            subtitle: Text(DateFormat('dd MMM yyyy').format(_startDate)),
            trailing: const Icon(Icons.calendar_today_outlined),
            onTap: () async {
              final picked = await showDatePicker(
                context: context,
                initialDate: _startDate,
                firstDate: DateTime.now().subtract(const Duration(days: 30)),
                lastDate: DateTime.now().add(const Duration(days: 365)),
              );
              if (picked != null) {
                setState(() => _startDate = picked);
                _recalc();
              }
            },
          ),
        ],
        if (_calc != null) ...[
          const SizedBox(height: 16),
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(AppTokens.radiusSm),
              border: Border.all(color: AppColors.border),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      tr.x('rev.net_disbursed'),
                      style: AppTypography.caption,
                    ),
                    Text(
                      fmt.format(_netDisbursed()),
                      style: AppTypography.bodyLarge.copyWith(
                        fontWeight: FontWeight.w700,
                        color: AppColors.primaryDark,
                      ),
                    ),
                  ],
                ),
                if (funding != null && funding.source != 'none') ...[
                  const SizedBox(height: 8),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        tr.x(
                          funding.isAgent
                              ? 'loan.agent_float'
                              : 'loan_funding.label_pool',
                        ),
                        style: AppTypography.caption,
                      ),
                      Text(
                        fmt.format(funding.available),
                        style: AppTypography.bodyLarge.copyWith(
                          fontWeight: FontWeight.w700,
                          color: funding.sufficient
                              ? AppColors.success
                              : AppColors.danger,
                        ),
                      ),
                    ],
                  ),
                ],
              ],
            ),
          ),
          if (funding != null && !funding.sufficient) ...[
            const SizedBox(height: 10),
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: AppColors.warning.withAlpha(25),
                border: Border.all(color: AppColors.warning),
                borderRadius: BorderRadius.circular(AppTokens.radiusSm),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Icon(
                    Icons.warning_amber_rounded,
                    color: AppColors.warning,
                    size: 20,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      fundingText(
                        tr,
                        funding.isAgent
                            ? 'loan_funding.float_popup_body'
                            : 'loan_funding.capital_popup_body',
                        funding,
                        fmt,
                      ),
                      style: AppTypography.caption.copyWith(
                        color: AppColors.warning,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ],
      ],
    );
  }

  // ─────────────────────── Step 3: Guarantor ───────────────────────────
  Widget _stepGuarantor() {
    final tr = T.of(ref);
    final existing = _customer?.guarantors ?? const <Guarantor>[];
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(tr.x('sec.guarantor'), style: AppTypography.sectionTitle),
        if (existing.isNotEmpty) ...[
          const SizedBox(height: 12),
          Text('Reuse an existing guarantor', style: AppTypography.label),
          const SizedBox(height: 6),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final g in existing)
                ChoiceChip(
                  label: Text(
                    '${g.name} (${g.phone})',
                    style: TextStyle(
                      color: _selectedExistingGuarantorId == g.id
                          ? AppColors.onPrimary
                          : AppColors.primary,
                      fontWeight: _selectedExistingGuarantorId == g.id
                          ? FontWeight.w700
                          : FontWeight.w600,
                    ),
                  ),
                  selected: _selectedExistingGuarantorId == g.id,
                  selectedColor: AppColors.primary,
                  backgroundColor: AppColors.surface,
                  checkmarkColor: AppColors.onPrimary,
                  side: BorderSide(
                    color: AppColors.primary,
                    width: 1.2,
                  ),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(AppTokens.radiusSm),
                  ),
                  onSelected: (_) => _applyExistingGuarantor(g),
                ),
              ChoiceChip(
                label: Text(
                  'New guarantor',
                  style: TextStyle(
                    color: _selectedExistingGuarantorId == null
                        ? AppColors.onPrimary
                        : AppColors.primary,
                    fontWeight: _selectedExistingGuarantorId == null
                        ? FontWeight.w700
                        : FontWeight.w600,
                  ),
                ),
                selected: _selectedExistingGuarantorId == null,
                selectedColor: AppColors.primary,
                backgroundColor: AppColors.surface,
                checkmarkColor: AppColors.onPrimary,
                side: BorderSide(
                  color: AppColors.primary,
                  width: 1.2,
                ),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(AppTokens.radiusSm),
                ),
                onSelected: (_) => _applyExistingGuarantor(null),
              ),
            ],
          ),
        ],
        const SizedBox(height: 12),
        AppTextField(label: '${tr.x('fld.full_name')} *', controller: _gName),
        const SizedBox(height: 12),
        AppTextField(
          label: '${tr.x('fld.phone')} *',
          controller: _gPhone,
          keyboardType: TextInputType.phone,
        ),
        const SizedBox(height: 12),
        AppTextField(
          label: tr.x('fld.aadhar'),
          controller: _gAadhar,
          keyboardType: TextInputType.number,
        ),
        const SizedBox(height: 12),
        Text(tr.x('fld.relation'), style: AppTypography.label),
        const SizedBox(height: 6),
        DropdownButtonFormField<String>(
          initialValue: _gRelation,
          decoration: InputDecoration(
            border: OutlineInputBorder(
              borderRadius: BorderRadius.circular(AppTokens.radiusSm),
            ),
            isDense: true,
          ),
          hint: Text(tr.x('fld.relation')),
          items: [
            for (final r in _relations)
              DropdownMenuItem(value: r.$1, child: Text(tr.x('rel.${r.$1}'))),
          ],
          onChanged: (v) => setState(() => _gRelation = v),
        ),
        const SizedBox(height: 12),
        AppTextField(
          label: tr.x('fld.address'),
          controller: _gAddress,
        ),
        const SizedBox(height: 12),
        Text(tr.x('btn.choose_photo'), style: AppTypography.label),
        const SizedBox(height: 6),
        Row(
          children: [
            Container(
              width: 80,
              height: 80,
              decoration: BoxDecoration(
                color: AppColors.background,
                borderRadius: BorderRadius.circular(AppTokens.radiusSm),
                border: Border.all(color: AppColors.border),
              ),
              clipBehavior: Clip.antiAlias,
              child: _gPhoto != null
                  ? Image.file(_gPhoto!, fit: BoxFit.cover)
                  : (_existingGuarantorPhotoUrl != null
                      ? Image(
                          image: authedImage(ref, _existingGuarantorPhotoUrl!),
                          fit: BoxFit.cover,
                        )
                      : Icon(
                          Icons.add_a_photo_outlined,
                          color: AppColors.textLight,
                        )),
            ),
            const SizedBox(width: 12),
            OutlinedButton.icon(
              onPressed: () async {
                final src = await _showImagePickerSheet();
                if (src == null) return;
                if (!mounted) return;
                if (src == ImageSource.camera) {
                  final photo = await captureGuidedFacePhoto(context);
                  if (photo != null) {
                    setState(() => _gPhoto = photo);
                  }
                  return;
                }
                final x = await _picker.pickImage(
                  source: src,
                  maxWidth: 1000,
                  maxHeight: 1000,
                  imageQuality: 85,
                );
                if (x == null) return;
                final cropped = await cropSquarePhoto(x.path);
                if (cropped == null) return;
                setState(() => _gPhoto = cropped);
              },
              icon: const Icon(Icons.camera_alt_outlined, size: 16),
              label: Text(
                _gPhoto == null
                    ? tr.x('btn.choose_photo')
                    : tr.x('btn.replace'),
              ),
            ),
          ],
        ),
        const SizedBox(height: 18),
        Text(tr.x('sec.voucher_ref'), style: AppTypography.sectionTitle),
        const SizedBox(height: 8),
        AppTextField(
          label: tr.x('fld.voucher_ref'),
          controller: _voucherRef,
        ),
      ],
    );
  }

  // ─────────────────────── Step 4: Review ──────────────────────────────
  Widget _stepReview() {
    final tr = T.of(ref);
    final fmt = ref.watch(currencyFmtProvider);
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(tr.x('sec.review'), style: AppTypography.sectionTitle),
        const SizedBox(height: 12),
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: AppColors.surface,
            borderRadius: BorderRadius.circular(AppTokens.radius),
            boxShadow: AppTokens.shadow,
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _kv(tr.x('rev.customer'), _customer?.name ?? '—'),
              _kv(tr.x('rev.loan_type'), _loanType),
              _kv(tr.x('rev.principal'), fmt.format(_principalNum)),
              _kv(tr.x('rev.deduction_type'), _deductionType),
              _kv(tr.x('rev.deduction'), _deduction.text),
              if (_frequency != 'single_payment')
                _kv(
                  _frequency == 'custom_duration'
                      ? tr.x('fld.num_installments')
                      : tr.x('rev.tenure'),
                  _tenure.text,
                ),
              _kv(
                tr.x('rev.frequency'),
                _frequency == 'single_payment'
                    ? tr.x('plan.single_payment')
                    : _frequency == 'custom_duration'
                        ? tr.x('plan.custom_duration')
                        : _frequency,
              ),
              _kv(
                _frequency == 'custom_duration'
                    ? tr.x('fld.from_date')
                    : tr.x('rev.start'),
                DateFormat('dd MMM yyyy').format(_startDate),
              ),
              if (_frequency == 'single_payment')
                _kv(
                  tr.x('fld.repayment_date'),
                  DateFormat('dd MMM yyyy').format(_customEndDate),
                )
              else if (_frequency == 'custom_duration')
                _kv(
                  tr.x('fld.to_date'),
                  DateFormat('dd MMM yyyy').format(_customEndDate),
                ),
              _kv(tr.x('rev.penalty'), _penaltyRate.text),
              if (_loanType == 'cheque') ...[
                if (_chequeBankName.text.isNotEmpty)
                  _kv(tr.x('fld.bank_name'), _chequeBankName.text),
                if (_chequeNumber.text.isNotEmpty)
                  _kv(tr.x('fld.cheque_no'), _chequeNumber.text),
                if (_chequeAmount.text.isNotEmpty)
                  _kv(tr.x('fld.amount'), '₹${_chequeAmount.text}'),
              ] else if (_loanType == 'gold') ...[
                _kv(tr.x('gold.field.packet'), _goldPacket.text),
                _kv(tr.x('hp.storage'), _storage.text),
                for (final o in _ornaments)
                  _kv(
                    o['type'] ?? '',
                    [o['spec'], o['purity'], o['gross']]
                        .whereType<String>()
                        .where((v) => v.isNotEmpty)
                        .join(' · '),
                  ),
                if (_valuation != null)
                  _kv(
                    tr.x('gold.field.assessedValue'),
                    fmt.format(_valuation!['totalValue']),
                  ),
              ] else if (_loanType == 'property') ...[
                _kv(tr.x('fld.property_type'), _propertyType),
                if (_propertyValue.text.isNotEmpty)
                  _kv(tr.x('fld.property_value'), '₹${_propertyValue.text}'),
                if (_propertyAddress.text.isNotEmpty)
                  _kv(tr.x('fld.property_address'), _propertyAddress.text),
              ] else if (_loanType == 'other') ...[
                if (_productName.text.isNotEmpty)
                  _kv(tr.x('fld.product_name'), _productName.text),
                if (_productCategory.text.isNotEmpty)
                  _kv(tr.x('fld.product_category'), _productCategory.text),
                if (_productBrand.text.isNotEmpty)
                  _kv(tr.x('fld.product_brand'), _productBrand.text),
                if (_productModelNo.text.isNotEmpty)
                  _kv(tr.x('fld.product_model_no'), _productModelNo.text),
                if (_productSerialNo.text.isNotEmpty)
                  _kv(tr.x('fld.product_serial_no'), _productSerialNo.text),
                if (_productDealerName.text.isNotEmpty)
                  _kv(tr.x('fld.product_dealer'), _productDealerName.text),
                if (_productInvoiceNo.text.isNotEmpty)
                  _kv(tr.x('fld.product_invoice_no'), _productInvoiceNo.text),
                if (_productInvoiceAmount.text.isNotEmpty)
                  _kv(
                    tr.x('fld.product_invoice_amount'),
                    '₹${_productInvoiceAmount.text}',
                  ),
                if (_productDownPayment.text.isNotEmpty)
                  _kv(
                    tr.x('fld.product_down_payment'),
                    '₹${_productDownPayment.text}',
                  ),
              ],
              if (_calc != null) ...[
                const Divider(),
                _kv(
                  tr.x('rev.per_instalment'),
                  fmt.format(_calc!.perInstalment),
                ),
                _kv(
                  tr.x('rev.net_disbursed'),
                  fmt.format(_netDisbursed()),
                ),
                if (_funding != null && _funding!.source != 'none')
                  _kv(
                    tr.x(
                      _funding!.isAgent
                          ? 'loan.agent_float'
                          : 'loan_funding.label_pool',
                    ),
                    fmt.format(_funding!.available),
                  ),
                _kv(
                  tr.x('rev.total_payable'),
                  fmt.format(_calc!.totalRepayable),
                ),
                _kv(
                  tr.x('rev.end_date'),
                  DateFormat('dd MMM yyyy').format(_calc!.endDate),
                ),
              ],
              if (_cheques.isNotEmpty)
                _kv(
                  tr.x('rev.cheques'),
                  '${_cheques.length} ${tr.x('rev.cheques_attached_suffix')}',
                ),
              if (_gName.text.trim().isNotEmpty)
                _kv(
                  tr.x('rev.guarantor'),
                  '${_gName.text.trim()} • ${_gPhone.text.trim()}',
                ),
              if (_voucherRef.text.trim().isNotEmpty)
                _kv(tr.x('rev.voucher'), _voucherRef.text.trim()),
            ],
          ),
        ),
        if (_funding != null && !_funding!.sufficient) ...[
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: AppColors.warning.withAlpha(25),
              border: Border.all(color: AppColors.warning),
              borderRadius: BorderRadius.circular(AppTokens.radiusSm),
            ),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Icon(
                  Icons.warning_amber_rounded,
                  color: AppColors.warning,
                  size: 20,
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    fundingText(
                      tr,
                      _funding!.isAgent
                          ? 'loan_funding.float_popup_body'
                          : 'loan_funding.capital_popup_body',
                      _funding!,
                      fmt,
                    ),
                    style: AppTypography.caption.copyWith(
                      color: AppColors.warning,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
        if (_error != null) ...[
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: AppColors.dangerBg,
              borderRadius: BorderRadius.circular(AppTokens.radiusSm),
            ),
            child: Text(
              _error!,
              style:
                  AppTypography.bodySmall.copyWith(color: AppColors.dangerText),
            ),
          ),
        ],
      ],
    );
  }

  Widget _kv(String k, String v) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 4),
        child: Row(
          children: [
            SizedBox(width: 140, child: Text(k, style: AppTypography.caption)),
            Expanded(child: Text(v, style: AppTypography.body)),
          ],
        ),
      );
}

// ───────────────────────── Cheque tile ─────────────────────────────────
class _ChequeTile extends ConsumerWidget {
  const _ChequeTile({
    super.key,
    required this.entry,
    required this.index,
    required this.onRemove,
    required this.onPick,
  });
  final _ChequeEntry entry;
  final int index;
  final VoidCallback onRemove;
  final VoidCallback onPick;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = T.of(ref);
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(AppTokens.radiusSm),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        children: [
          Row(
            children: [
              Text(
                '${t.x('loan.cheque_n')} #${index + 1}',
                style: AppTypography.bodyLarge,
              ),
              const Spacer(),
              IconButton(
                visualDensity: VisualDensity.compact,
                icon: const Icon(
                  Icons.delete_outline,
                  color: AppColors.danger,
                ),
                onPressed: onRemove,
              ),
            ],
          ),
          const SizedBox(height: 4),
          Row(
            children: [
              Expanded(
                child: AppTextField(
                  label: t.x('fld.bank_name'),
                  controller: entry.bank,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: AppTextField(
                  label: t.x('fld.cheque_no'),
                  controller: entry.number,
                  keyboardType: TextInputType.number,
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Row(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Expanded(
                child: AppTextField(
                  label: t.x('fld.amount'),
                  controller: entry.amount,
                  keyboardType: TextInputType.number,
                ),
              ),
              const SizedBox(width: 8),
              Container(
                width: 64,
                height: 48,
                decoration: BoxDecoration(
                  color: AppColors.background,
                  borderRadius: BorderRadius.circular(AppTokens.radiusSm),
                  border: Border.all(color: AppColors.border),
                ),
                clipBehavior: Clip.antiAlias,
                child: entry.image != null
                    ? Image.file(entry.image!, fit: BoxFit.cover)
                    : Icon(
                        Icons.image_outlined,
                        color: AppColors.textLight,
                      ),
              ),
              const SizedBox(width: 6),
              OutlinedButton.icon(
                onPressed: onPick,
                icon: const Icon(Icons.camera_alt_outlined, size: 16),
                label: Text(
                  entry.image == null ? t.x('btn.photo') : t.x('btn.change'),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
