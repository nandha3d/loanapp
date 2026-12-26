import 'package:zolofund/core/l10n/customer_error.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:zolofund/core/auth/auth_controller.dart';
import 'package:zolofund/core/config/release_flags.dart';
import 'package:zolofund/data/models/user.dart';
import 'package:zolofund/core/l10n/language_controller.dart';
import 'package:zolofund/core/theme/app_colors.dart';
import 'package:zolofund/core/theme/app_tokens.dart';
import 'package:zolofund/core/theme/app_typography.dart';
import 'package:zolofund/data/models/pricing.dart';
import 'package:zolofund/data/services/pricing_service.dart';
import 'package:zolofund/shared/widgets/app_button.dart';
import 'package:zolofund/shared/widgets/app_text_field.dart';

class RegistrationScreen extends ConsumerStatefulWidget {
  const RegistrationScreen({
    super.key,
    this.googleEmail,
    this.googleName,
    this.googleId,
    this.googleIdToken,
    this.whatsappPhone,
    this.whatsappToken,
    this.referralCode,
  });

  final String? googleEmail;
  final String? googleName;
  final String? googleId;
  // The Google idToken (JWT) the backend re-verifies to complete registration.
  final String? googleIdToken;
  final String? whatsappPhone;
  final String? whatsappToken;
  final String? referralCode;

  @override
  ConsumerState<RegistrationScreen> createState() => _RegistrationScreenState();
}

class _RegistrationScreenState extends ConsumerState<RegistrationScreen> {
  int _step = 1;
  bool _loading = false;
  bool _catalogLoading = true;
  String? _catalogError;

  // Catalog data
  List<PlanCatalogItem> _plans = [];
  List<ModuleCatalogItem> _modules = [];

  // Form Fields
  final _businessNameCtrl = TextEditingController();
  final _ownerNameCtrl = TextEditingController();
  final _ownerPhoneCtrl = TextEditingController();
  final _ownerEmailCtrl = TextEditingController();
  final _ownerUsernameCtrl = TextEditingController();
  final _ownerPasswordCtrl = TextEditingController();
  final _referralCtrl = TextEditingController();

  String _selectedPlan = 'basic';
  final List<String> _selectedModules = [kChitApp ? AppType.chitfunds : AppType.microlending];
  bool _termsAccepted = false;

  @override
  void initState() {
    super.initState();
    _ownerNameCtrl.text = widget.googleName ?? '';
    _referralCtrl.text = widget.referralCode ?? '';
    if (widget.googleEmail != null) {
      _ownerEmailCtrl.text = widget.googleEmail!;
      final emailPrefix = widget.googleEmail!.split('@')[0];
      _ownerUsernameCtrl.text = emailPrefix.replaceAll(RegExp(r'[^a-zA-Z0-9]'), '').toLowerCase();
    }
    if (widget.whatsappPhone != null && widget.whatsappPhone!.isNotEmpty) {
      final digits = widget.whatsappPhone!.replaceAll(RegExp(r'\D'), '');
      final phone10 = digits.length >= 10 ? digits.substring(digits.length - 10) : digits;
      _ownerPhoneCtrl.text = phone10;
      if (_ownerUsernameCtrl.text.isEmpty) {
        _ownerUsernameCtrl.text = phone10;
      }
    }
    _loadCatalog();
  }

  @override
  void dispose() {
    _businessNameCtrl.dispose();
    _ownerNameCtrl.dispose();
    _ownerPhoneCtrl.dispose();
    _ownerEmailCtrl.dispose();
    _ownerUsernameCtrl.dispose();
    _ownerPasswordCtrl.dispose();
    _referralCtrl.dispose();
    super.dispose();
  }

  bool get _isGoogleRegister =>
      widget.googleIdToken != null || widget.googleId != null;

  bool get _isWhatsAppRegister =>
      widget.whatsappToken != null && widget.whatsappToken!.isNotEmpty;

  Future<void> _loadCatalog() async {
    try {
      final catalog = await ref.read(pricingServiceProvider).fetchPricingCatalog();
      if (!mounted) return;
      setState(() {
        _plans = catalog.plans.where((p) => !kChitApp || p.plan == 'free').toList();
        _modules = catalog.modules.where((m) => AppType.isSupported(m.module)).toList();
        if (_plans.isEmpty) {
          _catalogError = T.of(ref).x('sub.no_plans');
        }
        if (_plans.isNotEmpty) {
          final hasFree = _plans.any((p) => p.plan == 'free');
          _selectedPlan = hasFree ? 'free' : _plans.first.plan;
        }
        _catalogLoading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _catalogError = customerError(context, e);
        _catalogLoading = false;
      });
    }
  }

  int _calculateTotal() {
    if (_plans.isEmpty) return 0;
    final plan = _plans.firstWhere(
      (p) => p.plan == _selectedPlan,
      orElse: () => _plans.first,
    );
    return plan.monthlyTotals[_selectedModules.length.toString()] ?? plan.monthlyPrice;
  }

  void _nextStep() {
    if (_step == 1) {
      if (_businessNameCtrl.text.trim().isEmpty ||
          _ownerNameCtrl.text.trim().isEmpty ||
          _ownerPhoneCtrl.text.trim().isEmpty ||
          _ownerUsernameCtrl.text.trim().isEmpty ||
          (!_isGoogleRegister &&
              !_isWhatsAppRegister &&
              _ownerPasswordCtrl.text.isEmpty)) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Please fill in all owner and business details.')),
        );
        return;
      }
    }
    setState(() {
      _step++;
    });
  }

  void _prevStep() {
    setState(() {
      _step--;
    });
  }

  Future<void> _submit() async {
    if (!_plans.any((p) => p.plan == _selectedPlan)) return;
    if (!_termsAccepted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('You must accept the terms and conditions.')),
      );
      return;
    }

    setState(() {
      _loading = true;
    });

    try {
      if (_isGoogleRegister) {
        await ref.read(authControllerProvider.notifier).registerWithGoogle(
              idToken: widget.googleIdToken ?? widget.googleId!,
              businessName: _businessNameCtrl.text,
              ownerPhone: _ownerPhoneCtrl.text,
              selectedPlan: _selectedPlan,
              selectedModules: _selectedModules,
              selectedAddons: const <String>[],
              referralCode: _referralCtrl.text.trim(),
            );
      } else {
        await ref.read(authControllerProvider.notifier).registerWithEmail(
              businessName: _businessNameCtrl.text.trim(),
              ownerName: _ownerNameCtrl.text.trim(),
              ownerPhone: _ownerPhoneCtrl.text.trim(),
              ownerEmail: _ownerEmailCtrl.text.trim().isEmpty
                  ? null
                  : _ownerEmailCtrl.text.trim().toLowerCase(),
              ownerUsername: _ownerUsernameCtrl.text.trim(),
              ownerPassword: _ownerPasswordCtrl.text.trim().isEmpty
                  ? null
                  : _ownerPasswordCtrl.text,
              selectedPlan: _selectedPlan,
              selectedModules: _selectedModules,
              selectedAddons: const <String>[],
              referralCode: _referralCtrl.text.trim(),
              whatsappVerificationToken: widget.whatsappToken,
            );
      }

      // Check if registration was successful by seeing if auth controller logged them in
      final authState = ref.read(authControllerProvider);
      if (authState.stage == AuthStage.authenticated) {
        if (mounted) {
          context.go(kChitApp ? '/portal/billing' : '/portal');
        }
      } else if (authState.error != null) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text(authState.error!)),
          );
        }
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(customerError(context, e))),
        );
      }
    } finally {
      if (mounted) {
        setState(() {
          _loading = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_catalogLoading) {
      return const Scaffold(
        body: Center(
          child: CircularProgressIndicator(),
        ),
      );
    }

    if (_catalogError != null) {
      return Scaffold(
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(24.0),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                const Icon(Icons.error_outline, size: 64, color: AppColors.danger),
                const SizedBox(height: 16),
                Text(
                  'Failed to load pricing info',
                  style: AppTypography.sectionTitle,
                ),
                const SizedBox(height: 8),
                Text(_catalogError!, textAlign: TextAlign.center),
                const SizedBox(height: 24),
                ElevatedButton(
                  onPressed: () {
                    setState(() {
                      _catalogLoading = true;
                      _catalogError = null;
                    });
                    _loadCatalog();
                  },
                  child: const Text('Retry'),
                ),
              ],
            ),
          ),
        ),
      );
    }

    return Scaffold(
      appBar: AppBar(
        title: const Text('Register Business'),
        backgroundColor: const Color(0xFF1A1D23),
        foregroundColor: Colors.white,
        elevation: 0,
      ),
      body: Container(
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            stops: [0.0, 0.5, 1.0],
            colors: [
              Color(0xFF1A1D23),
              Color(0xFF281429),
              Color(0xFF1A1D23),
            ],
          ),
        ),
        child: Column(
          children: [
            _buildStepper(),
            Expanded(
              child: SingleChildScrollView(
                padding: const EdgeInsets.all(20.0),
                child: _buildStepContent(),
              ),
            ),
            _buildNavigationButtons(),
          ],
        ),
      ),
    );
  }

  Widget _buildStepper() {
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 16, horizontal: 24),
      color: Colors.black26,
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: List.generate(5, (index) {
          final stepNum = index + 1;
          final isActive = _step >= stepNum;
          final isCurrent = _step == stepNum;
          return Row(
            children: [
              Container(
                width: 28,
                height: 28,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: isActive ? AppColors.primary : Colors.grey[800],
                  border: isCurrent ? Border.all(color: Colors.white, width: 2) : null,
                ),
                child: Center(
                  child: Text(
                    '$stepNum',
                    style: TextStyle(
                      color: isActive ? Colors.white : Colors.grey[400],
                      fontWeight: FontWeight.bold,
                      fontSize: 12,
                    ),
                  ),
                ),
              ),
              if (index < 4)
                Container(
                  width: MediaQuery.of(context).size.width / 8,
                  height: 2,
                  color: _step > stepNum ? AppColors.primary : Colors.grey[800],
                ),
            ],
          );
        }),
      ),
    );
  }

  Widget _buildStepContent() {
    switch (_step) {
      case 1:
        return _buildStep1();
      case 2:
        return _buildStep2();
      case 3:
        return _buildStep3();
      case 4:
        return _buildStep4();
      case 5:
        return _buildStep5();
      default:
        return const SizedBox();
    }
  }

  Widget _buildStep1() {
    final t = T.of(ref);
    return Container(
      padding: const EdgeInsets.all(24),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(16),
        boxShadow: AppTokens.shadowLg,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Business Profile', style: AppTypography.sectionTitle),
          const SizedBox(height: 8),
          Text('Enter owner credentials and lending business details.', style: TextStyle(color: AppColors.textSecondary)),
          const SizedBox(height: 24),
          if (_isWhatsAppRegister) ...[
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: const Color(0xFF16A34A).withValues(alpha: 0.1),
                border: Border.all(
                  color: const Color(0xFF16A34A).withValues(alpha: 0.35),
                ),
                borderRadius: BorderRadius.circular(12),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Padding(
                    padding: EdgeInsets.only(top: 2),
                    child: Icon(
                      Icons.check_circle_rounded,
                      color: Color(0xFF16A34A),
                      size: 20,
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          t.x('reg.wa_welcome_title'),
                          style: const TextStyle(
                            color: Color(0xFF16A34A),
                            fontWeight: FontWeight.w700,
                            fontSize: 14,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          t
                              .x('reg.wa_welcome_body')
                              .replaceAll('{phone}', _ownerPhoneCtrl.text),
                          style: TextStyle(
                            color: AppColors.textPrimary,
                            fontSize: 12,
                            height: 1.35,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 20),
          ],
          if (_isGoogleRegister) ...[
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: Colors.green.withValues(alpha: 0.1),
                border: Border.all(color: Colors.green),
                borderRadius: BorderRadius.circular(8),
              ),
              child: Row(
                children: [
                  const Icon(Icons.check_circle, color: Colors.green),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Text(
                      'Google Email Verified: ${widget.googleEmail}',
                      style: const TextStyle(color: Colors.green, fontSize: 13),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 20),
          ],
          AppTextField(
            label: 'Business Name',
            controller: _businessNameCtrl,
            prefixIcon: Icons.business,
          ),
          const SizedBox(height: 16),
          AppTextField(
            label: 'Owner Full Name',
            controller: _ownerNameCtrl,
            prefixIcon: Icons.person_outline,
          ),
          const SizedBox(height: 16),
          AppTextField(
            label: 'Owner Mobile Phone',
            controller: _ownerPhoneCtrl,
            prefixIcon: Icons.phone_android,
            keyboardType: TextInputType.phone,
            enabled: !_isWhatsAppRegister,
          ),
          if (!_isGoogleRegister) ...[
            const SizedBox(height: 16),
            AppTextField(
              label: 'Email Address (optional)',
              controller: _ownerEmailCtrl,
              prefixIcon: Icons.email_outlined,
              keyboardType: TextInputType.emailAddress,
            ),
          ],
          const SizedBox(height: 16),
          AppTextField(
            label: 'Login Username',
            controller: _ownerUsernameCtrl,
            prefixIcon: Icons.alternate_email,
          ),
          if (!_isGoogleRegister) ...[
            const SizedBox(height: 16),
            AppTextField(
              label: _isWhatsAppRegister
                  ? 'Login Password (optional)'
                  : 'Login Password',
              controller: _ownerPasswordCtrl,
              prefixIcon: Icons.lock_outline,
              obscureText: true,
            ),
            if (_isWhatsAppRegister) ...[
              const SizedBox(height: 6),
              Text(
                t.x('reg.password_optional_hint'),
                style: TextStyle(
                  fontSize: 11,
                  color: AppColors.textSecondary,
                ),
              ),
            ],
          ],
          const SizedBox(height: 16),
          AppTextField(
            label: 'Referral Code (optional)',
            controller: _referralCtrl,
            prefixIcon: Icons.card_giftcard,
          ),
        ],
      ),
    );
  }

  Widget _buildStep2() {
    return Container(
      padding: const EdgeInsets.all(24),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(16),
        boxShadow: AppTokens.shadowLg,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Select Modules', style: AppTypography.sectionTitle),
          const SizedBox(height: 8),
          if (!kChitApp) Text('Enable modular lending configurations inside your workspace.', style: TextStyle(color: AppColors.textSecondary)),
          const SizedBox(height: 24),
          ..._modules.map((m) {
            final isSelected = _selectedModules.contains(m.module);
            final isDefault = isSelected && _selectedModules.length == 1;
            return Container(
              margin: const EdgeInsets.only(bottom: 12),
              decoration: BoxDecoration(
                border: Border.all(
                  color: isSelected ? AppColors.primary : Colors.grey[800]!,
                  width: 2,
                ),
                borderRadius: BorderRadius.circular(12),
                color: isSelected ? Colors.amber.withValues(alpha: 0.05) : null,
              ),
              child: CheckboxListTile(
                value: isSelected,
                title: Text(m.displayName, style: const TextStyle(fontWeight: FontWeight.bold)),
                subtitle: Text(m.description ?? '', style: const TextStyle(fontSize: 11)),
                secondary: Icon(
                  m.module == 'microlending'
                      ? Icons.monetization_on
                      : m.module == 'autofinance'
                          ? Icons.directions_car
                          : Icons.savings,
                  color: isSelected ? AppColors.primary : Colors.grey,
                ),
                onChanged: isDefault
                    ? null
                    : (val) {
                        setState(() {
                          if (val == true) {
                            _selectedModules.add(m.module);
                          } else {
                            _selectedModules.remove(m.module);
                          }
                        });
                      },
                activeColor: AppColors.primary,
              ),
            );
          }),
        ],
      ),
    );
  }

  Widget _buildStep3() {
    return Column(
      children: _plans.map((p) {
        final isSelected = _selectedPlan == p.plan;
        return Container(
          margin: const EdgeInsets.only(bottom: 16),
          padding: const EdgeInsets.all(20),
          decoration: BoxDecoration(
            color: AppColors.surface,
            borderRadius: BorderRadius.circular(16),
            border: Border.all(
              color: isSelected ? AppColors.primary : Colors.transparent,
              width: 2,
            ),
            boxShadow: AppTokens.shadowLg,
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    p.displayName,
                    style: TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.bold,
                      color: AppColors.textPrimary,
                    ),
                  ),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                    decoration: BoxDecoration(
                      color: isSelected ? AppColors.primary : AppColors.background,
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(
                        color: isSelected ? AppColors.primary : AppColors.border,
                      ),
                    ),
                    child: Text(
                      p.monthlyPrice == 0 ? 'Free' : '₹${p.monthlyPrice}/mo',
                      style: TextStyle(
                        fontWeight: FontWeight.bold,
                        fontSize: 12,
                        color: isSelected ? Colors.white : AppColors.textPrimary,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              Text(
                p.description ?? '',
                style: TextStyle(color: AppColors.textSecondary, fontSize: 13),
              ),
              const Divider(height: 24, color: Colors.white10),
              Column(
                children: p.features.map((f) {
                  return Padding(
                    padding: const EdgeInsets.symmetric(vertical: 4.0),
                    child: Row(
                      children: [
                        const Icon(Icons.check, size: 16, color: Colors.green),
                        const SizedBox(width: 8),
                        Expanded(child: Text(f, style: const TextStyle(fontSize: 12))),
                      ],
                    ),
                  );
                }).toList(),
              ),
              const SizedBox(height: 20),
              AppButton(
                label: isSelected ? 'Selected' : 'Select Plan',
                onPressed: () {
                  setState(() {
                    _selectedPlan = p.plan;
                  });
                },
                expand: true,
                variant: isSelected ? AppButtonVariant.primary : AppButtonVariant.secondary,
              ),
            ],
          ),
        );
      }).toList(),
    );
  }

  Widget _buildStep4() {
    final t = T.of(ref);
    final selected = _plans.where((p) => p.plan == _selectedPlan);
    final included = selected.isEmpty ? const <String>[] : selected.first.includedFeatures;
    return Container(
      padding: const EdgeInsets.all(24),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(16),
        boxShadow: AppTokens.shadowLg,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(t.x('plan.included_title'), style: AppTypography.sectionTitle),
          const SizedBox(height: 8),
          Text(
            included.isEmpty ? t.x('plan.included_none') : t.x('plan.included_desc'),
            style: TextStyle(color: AppColors.textSecondary),
          ),
          const SizedBox(height: 24),
          ...included.map((key) => Container(
                margin: const EdgeInsets.only(bottom: 12),
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  border: Border.all(color: AppColors.primary, width: 2),
                  borderRadius: BorderRadius.circular(12),
                  color: Colors.amber.withValues(alpha: 0.05),
                ),
                child: Row(
                  children: [
                    const Icon(Icons.check_circle, color: AppColors.success),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Text(
                        t.x('plan.feature.$key'),
                        style: const TextStyle(fontWeight: FontWeight.bold),
                      ),
                    ),
                  ],
                ),
              ),),
        ],
      ),
    );
  }

  Widget _buildStep5() {
    final total = _calculateTotal();
    final t = T.of(ref);
    return Container(
      padding: const EdgeInsets.all(24),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(16),
        boxShadow: AppTokens.shadowLg,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Review Details', style: AppTypography.sectionTitle),
          const SizedBox(height: 16),
          _buildReviewRow('Business Name', _businessNameCtrl.text),
          _buildReviewRow('Owner Name', _ownerNameCtrl.text),
          _buildReviewRow('Owner Phone', _ownerPhoneCtrl.text),
          _buildReviewRow('Login Username', _ownerUsernameCtrl.text),
          _buildReviewRow('Plan Selected', _selectedPlan.toUpperCase()),
          _buildReviewRow(T.of(ref).x('sub.enabled_modules'), _selectedModules.map(AppType.label).join(', ')),
          const Divider(height: 32, color: Colors.white10),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Flexible(child: Text(t.x('sub.plan_price'), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold))),
              Text('₹$total/mo', style: TextStyle(fontSize: 18, color: AppColors.primary, fontWeight: FontWeight.bold)),
            ],
          ),
          const SizedBox(height: 24),
          CheckboxListTile(
            value: _termsAccepted,
            title: const Text('I accept the terms and conditions', style: TextStyle(fontSize: 12)),
            onChanged: (val) {
              setState(() {
                _termsAccepted = val ?? false;
              });
            },
            activeColor: AppColors.primary,
            controlAffinity: ListTileControlAffinity.leading,
            contentPadding: EdgeInsets.zero,
          ),
        ],
      ),
    );
  }

  Widget _buildReviewRow(String label, String value) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6.0),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 120,
            child: Text(label, style: TextStyle(color: AppColors.textSecondary, fontSize: 13)),
          ),
          Expanded(
            child: Text(
              value,
              style: TextStyle(
                color: AppColors.textPrimary,
                fontSize: 13,
                fontWeight: FontWeight.bold,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildNavigationButtons() {
    return Container(
      padding: const EdgeInsets.all(20),
      color: Colors.black26,
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          if (_step > 1)
            AppButton(
              label: 'Back',
              onPressed: _loading ? null : _prevStep,
              variant: AppButtonVariant.ghost,
            )
          else
            AppButton(
              label: 'Cancel',
              onPressed: _loading ? null : () => context.pop(),
              variant: AppButtonVariant.ghost,
            ),
          if (_step < 5)
            AppButton(
              label: 'Continue',
              onPressed: _nextStep,
            )
          else
            AppButton(
              label: 'Register',
              loading: _loading,
              onPressed: _submit,
            ),
        ],
      ),
    );
  }
}
