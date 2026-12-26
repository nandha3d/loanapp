import 'package:zolofund/core/l10n/customer_error.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:zolofund/core/theme/app_colors.dart';
import 'package:zolofund/core/theme/app_tokens.dart';
import 'package:zolofund/core/theme/app_typography.dart';
import 'package:zolofund/core/a11y/ui_prefs.dart';
import 'package:zolofund/core/network/dio_client.dart';
import 'package:zolofund/data/services/borrower_service.dart';
import 'package:zolofund/shared/widgets/app_logo.dart';

/// Borrower login screen — phone + OTP flow (same as web borrower/login).
class BorrowerLoginScreen extends ConsumerStatefulWidget {
  const BorrowerLoginScreen({super.key});

  @override
  ConsumerState<BorrowerLoginScreen> createState() =>
      _BorrowerLoginScreenState();
}

class _BorrowerLoginScreenState extends ConsumerState<BorrowerLoginScreen> {
  final _phoneCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();
  final _otpCtrl = TextEditingController();
  bool _useOtp = false;
  bool _otpSent = false;
  bool _obscure = true;
  bool _loading = false;
  String? _error;

  @override
  void dispose() {
    _phoneCtrl.dispose();
    _passwordCtrl.dispose();
    _otpCtrl.dispose();
    super.dispose();
  }

  Future<void> _loginWithPassword() async {
    final phone = _phoneCtrl.text.trim();
    if (phone.length < 10) {
      setState(() => _error = 'Enter a valid phone number');
      return;
    }
    if (_passwordCtrl.text.isEmpty) {
      setState(() => _error = 'Enter your password');
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      await ref
          .read(borrowerServiceProvider)
          .loginWithPassword(phone, _passwordCtrl.text);
      if (mounted) context.go('/borrower/dashboard');
      return;
    } catch (e) {
      setState(() => _error = customerError(context, e, signingIn: true));
    }
    setState(() => _loading = false);
  }

  Future<void> _sendOtp() async {
    final phone = _phoneCtrl.text.trim();
    if (phone.length < 10) {
      setState(() => _error = 'Enter a valid phone number');
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      await ref.read(borrowerServiceProvider).login(phone);
      setState(() => _otpSent = true);
    } catch (e) {
      setState(() => _error = customerError(context, e, signingIn: true));
    }
    setState(() => _loading = false);
  }

  Future<void> _verifyOtp() async {
    final otp = _otpCtrl.text.trim();
    if (otp.length < 4) {
      setState(() => _error = 'Enter the OTP');
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      await ref
          .read(borrowerServiceProvider)
          .verifyOtp(_phoneCtrl.text.trim(), otp);
      if (mounted) context.go('/borrower/dashboard');
      return;
    } catch (e) {
      setState(() => _error = customerError(context, e, signingIn: true));
    }
    setState(() => _loading = false);
  }

  @override
  Widget build(BuildContext context) {
    final isSamurai = () {
      final url = (ref.watch(apiBaseUrlProvider) ?? kDefaultBaseUrl).toLowerCase();
      return url.contains('samuraibuiness.in') || url.contains('samurai');
    }();

    return Scaffold(
      backgroundColor: AppColors.background,
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                // Logo / Branding
                const Center(
                  child: AppLogo.horizontal(
                    height: 56,
                  ),
                ),
                const SizedBox(height: 24),
                Text(
                  'Borrower Portal',
                  style: AppTypography.display.copyWith(
                    color: AppColors.textPrimary,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  (_useOtp && !isSamurai)
                      ? (_otpSent
                          ? 'Enter the 6-digit WhatsApp OTP sent to ${_phoneCtrl.text}'
                          : 'First-time setup or fast login — verify with WhatsApp OTP')
                      : 'Login with your registered phone number and password',
                  style: AppTypography.body
                      .copyWith(color: AppColors.textSecondary),
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 32),
                if (_error != null)
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(12),
                    margin: const EdgeInsets.only(bottom: 16),
                    decoration: BoxDecoration(
                      color: AppColors.dangerBg,
                      borderRadius: BorderRadius.circular(AppTokens.radius),
                    ),
                    child: Text(
                      _error!,
                      style: AppTypography.caption.copyWith(
                        color: AppColors.danger,
                      ),
                    ),
                  ),
                if (!_useOtp || isSamurai) ...[
                  TextField(
                    controller: _phoneCtrl,
                    decoration: InputDecoration(
                      labelText: 'Phone Number',
                      prefixIcon: const Icon(Icons.phone_outlined),
                      border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(AppTokens.radius),
                      ),
                    ),
                    keyboardType: TextInputType.phone,
                    inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                    maxLength: 10,
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    controller: _passwordCtrl,
                    obscureText: _obscure,
                    decoration: InputDecoration(
                      labelText: 'Password',
                      prefixIcon: const Icon(Icons.lock_outline),
                      suffixIcon: IconButton(
                        icon: Icon(
                          _obscure
                              ? Icons.visibility_outlined
                              : Icons.visibility_off_outlined,
                        ),
                        onPressed: () => setState(() => _obscure = !_obscure),
                      ),
                      border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(AppTokens.radius),
                      ),
                    ),
                    onSubmitted: (_) => _loginWithPassword(),
                  ),
                  const SizedBox(height: 16),
                  SizedBox(
                    width: double.infinity,
                    child: ElevatedButton(
                      onPressed: _loading ? null : _loginWithPassword,
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppColors.primary,
                        foregroundColor: Colors.white,
                        padding: const EdgeInsets.symmetric(vertical: 14),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(AppTokens.radius),
                        ),
                      ),
                      child: Text(_loading ? 'Logging in…' : 'Login'),
                    ),
                  ),
                  if (!isSamurai) ...[
                    const SizedBox(height: 12),
                    TextButton(
                      onPressed: _loading
                          ? null
                          : () => setState(() {
                                _useOtp = true;
                                _error = null;
                              }),
                      child: const Text('First time or forgot password? Login with WhatsApp OTP'),
                    ),
                  ],
                ] else if (!_otpSent) ...[
                  TextField(
                    controller: _phoneCtrl,
                    decoration: InputDecoration(
                      labelText: 'Phone Number',
                      prefixIcon: const Icon(Icons.phone_outlined),
                      border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(AppTokens.radius),
                      ),
                    ),
                    keyboardType: TextInputType.phone,
                    inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                    maxLength: 10,
                  ),
                  const SizedBox(height: 16),
                  SizedBox(
                    width: double.infinity,
                    child: ElevatedButton.icon(
                      icon: const Icon(Icons.chat, color: Colors.white, size: 20),
                      onPressed: _loading ? null : _sendOtp,
                      style: ElevatedButton.styleFrom(
                        backgroundColor: const Color(0xFF25D366),
                        foregroundColor: Colors.white,
                        padding: const EdgeInsets.symmetric(vertical: 14),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(AppTokens.radius),
                        ),
                      ),
                      label: Text(_loading ? 'Sending WhatsApp OTP…' : 'Send WhatsApp OTP'),
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextButton(
                    onPressed: _loading
                        ? null
                        : () => setState(() {
                              _useOtp = false;
                              _error = null;
                            }),
                    child: const Text('Login with password instead'),
                  ),
                ] else ...[
                  TextField(
                    controller: _otpCtrl,
                    decoration: InputDecoration(
                      labelText: '6-digit WhatsApp OTP',
                      prefixIcon: const Icon(Icons.lock_clock_outlined),
                      border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(AppTokens.radius),
                      ),
                    ),
                    keyboardType: TextInputType.number,
                    inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                    maxLength: 6,
                    autofocus: true,
                  ),
                  const SizedBox(height: 16),
                  SizedBox(
                    width: double.infinity,
                    child: ElevatedButton(
                      onPressed: _loading ? null : _verifyOtp,
                      style: ElevatedButton.styleFrom(
                        backgroundColor: const Color(0xFF25D366),
                        foregroundColor: Colors.white,
                        padding: const EdgeInsets.symmetric(vertical: 14),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(AppTokens.radius),
                        ),
                      ),
                      child: Text(_loading ? 'Verifying…' : 'Verify & Login'),
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextButton(
                    onPressed: () => setState(() {
                      _otpSent = false;
                      _otpCtrl.clear();
                      _error = null;
                    }),
                    child: const Text('Change phone number'),
                  ),
                ],
                const SizedBox(height: 24),
                TextButton(
                  onPressed: () => context.go('/login'),
                  child: Text(
                    '← Back to Agent Login',
                    style: AppTypography.body.copyWith(
                      color: AppColors.textSecondary,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
