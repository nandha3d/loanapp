// ignore_for_file: require_trailing_commas

import 'package:zolofund/core/l10n/customer_error.dart';
import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:dio/dio.dart';
import 'package:url_launcher/url_launcher.dart';

import 'package:zolofund/core/auth/auth_controller.dart';
import 'package:zolofund/core/config/release_flags.dart';
import 'package:zolofund/core/l10n/language_controller.dart';
import 'package:zolofund/core/a11y/ui_prefs.dart';
import 'package:zolofund/core/network/dio_client.dart';
import 'package:zolofund/core/theme/app_colors.dart';
import 'package:zolofund/core/theme/app_tokens.dart';
import 'package:zolofund/core/theme/app_typography.dart';
import 'package:zolofund/shared/widgets/app_button.dart';
import 'package:zolofund/shared/widgets/app_logo.dart';
import 'package:zolofund/shared/widgets/app_text_field.dart';

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen>
    with SingleTickerProviderStateMixin {
  final _username = TextEditingController();
  final _password = TextEditingController();
  bool _obscure = true;
  bool _submitting = false;
  String? _selectedTenantSlug;

  // WhatsApp OTP unified login/registration state (default entry flow)
  bool _useWhatsApp = true;
  final _phone = TextEditingController();
  final _otp = TextEditingController();
  bool _otpSent = false;
  String? _challengeToken;
  int _cooldown = 0;
  Timer? _cooldownTimer;
  String? _localError;

  late final AnimationController _fade = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 400),
  )..forward();

  @override
  void dispose() {
    _username.dispose();
    _password.dispose();
    _phone.dispose();
    _otp.dispose();
    _cooldownTimer?.cancel();
    _fade.dispose();
    super.dispose();
  }

  void _startCooldown() {
    setState(() => _cooldown = 60);
    _cooldownTimer?.cancel();
    _cooldownTimer = Timer.periodic(const Duration(seconds: 1), (timer) {
      if (!mounted) {
        timer.cancel();
        return;
      }
      if (_cooldown <= 1) {
        timer.cancel();
        setState(() => _cooldown = 0);
      } else {
        setState(() => _cooldown--);
      }
    });
  }

  Future<void> _sendWhatsAppOtp() async {
    final digits = _phone.text.replaceAll(RegExp(r'\D'), '');
    if (digits.length != 10) {
      setState(() => _localError = 'Enter a valid 10-digit mobile number');
      return;
    }
    setState(() {
      _submitting = true;
      _localError = null;
    });
    try {
      final token = await ref
          .read(authControllerProvider.notifier)
          .sendWhatsAppOtp(
            digits,
            purpose: 'login_or_register',
            tenantSlug: _selectedTenantSlug,
          );
      if (mounted) {
        setState(() {
          _challengeToken = token;
          _otpSent = true;
        });
        _startCooldown();
      }
    } catch (e) {
      if (mounted) {
        setState(() => _localError = customerError(context, e));
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<void> _submitWhatsAppOtp([String? overrideTenantSlug]) async {
    final otp = _otp.text.replaceAll(RegExp(r'\D'), '');
    if (otp.length != 6) {
      setState(() => _localError = 'Enter the 6-digit WhatsApp OTP');
      return;
    }
    if (_challengeToken == null) {
      setState(() => _localError = 'Session expired. Please request a new OTP.');
      return;
    }
    final digits = _phone.text.replaceAll(RegExp(r'\D'), '');
    setState(() {
      _submitting = true;
      _localError = null;
    });
    try {
      final res = await ref
          .read(authControllerProvider.notifier)
          .loginWithWhatsAppOtp(
            phone: digits,
            otp: otp,
            challengeToken: _challengeToken!,
            tenantSlug: overrideTenantSlug ?? _selectedTenantSlug,
          );
      if (!mounted || res == null) return;

      if (res.requiresTenant && res.tenants.isNotEmpty) {
        final pickedSlug = await showDialog<String>(
          context: context,
          builder: (ctx) => SimpleDialog(
            title: const Text('Select Organization'),
            children: [
              for (final org in res.tenants)
                SimpleDialogOption(
                  onPressed: () => Navigator.pop(ctx, org['slug']),
                  child: Text('${org['name']} (${org['slug']})'),
                ),
            ],
          ),
        );
        if (pickedSlug != null && pickedSlug.isNotEmpty && mounted) {
          setState(() => _selectedTenantSlug = pickedSlug);
          await _submitWhatsAppOtp(pickedSlug);
        }
        return;
      }

      if (res.needsRegistration) {
        final t = T.of(ref);
        if (kPlayRelease) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text(t.x('play.no_account_ask_admin'))),
          );
          return;
        }
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(t.x('login.thanks_registering')),
            backgroundColor: const Color(0xFF16A34A),
          ),
        );
        final verifiedPhone = res.phone ?? digits;
        final regToken = res.registrationToken ?? '';
        context.push(
          '/register?whatsappPhone=${Uri.encodeComponent(verifiedPhone)}&whatsappToken=${Uri.encodeComponent(regToken)}',
        );
      }
    } catch (e) {
      if (mounted) {
        setState(() => _localError = customerError(context, e));
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<void> _submit([String? overrideTenantSlug]) async {
    if (_submitting) return;
    setState(() => _submitting = true);
    try {
      final activeUrl = (ref.read(apiBaseUrlProvider) ?? kDefaultBaseUrl).toLowerCase();
      final isSamurai = activeUrl.contains('samuraibuiness.in') || activeUrl.contains('samurai');
      final slug = overrideTenantSlug ?? _selectedTenantSlug ?? (isSamurai ? 'samurai-ml-af-cf' : null);
      await ref.read(authControllerProvider.notifier).login(
            _username.text.trim(),
            _password.text,
            tenantSlug: slug,
          );
    } finally {
      // On success the router redirects away; only reset if still mounted
      // (i.e. login failed and the screen is still visible).
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<void> _handleGoogleSignIn([String? tenantSlug]) async {
    if (_submitting) return;
    setState(() {
      _submitting = true;
      _localError = null;
    });
    try {
      // serverClientId = the Web OAuth client (client_type 3) from
      // google-services.json. Required on Android so account.authentication
      // returns a non-null idToken for the backend to verify.
      final googleSignIn = GoogleSignIn(
        scopes: const ['email', 'profile'],
        serverClientId:
            '895293019400-o8lov2voov7r173e3eltjm9a0lrqvq8v.apps.googleusercontent.com',
      );
      // Clear previous cached Google session so switching mail accounts or
      // signing back in after logout always prompts cleanly.
      try {
        await googleSignIn.signOut();
      } catch (_) {}
      final account = await googleSignIn.signIn();
      if (account == null) return; // User cancelled

      final auth = await account.authentication;
      final idToken = auth.idToken;
      if (idToken == null) {
        if (mounted) {
          setState(() => _localError = 'Failed to retrieve Google credentials');
        }
        return;
      }

      final res = await ref
          .read(authControllerProvider.notifier)
          .loginWithGoogle(idToken, tenantSlug: tenantSlug ?? _selectedTenantSlug);
      if (res != null && res.requiresTenant && res.tenants.isNotEmpty) {
        if (!mounted) return;
        final pickedSlug = await showDialog<String>(
          context: context,
          builder: (ctx) => SimpleDialog(
            title: const Text('Select Organization'),
            children: [
              for (final org in res.tenants)
                SimpleDialogOption(
                  onPressed: () => Navigator.pop(ctx, org['slug']),
                  child: Text('${org['name']} (${org['slug']})'),
                ),
            ],
          ),
        );
        if (pickedSlug != null && pickedSlug.isNotEmpty) {
          await ref
              .read(authControllerProvider.notifier)
              .loginWithGoogle(idToken, tenantSlug: pickedSlug);
        }
        return;
      }
      if (res != null && res.needsRegistration) {
        if (kPlayRelease) {
          if (mounted) {
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(content: Text(T.of(ref).x('play.no_account_ask_admin'))),
            );
          }
          return;
        }
        if (mounted) {
          // Carry the real idToken (not account.id) — the backend re-verifies it
          // to complete Google registration. account.id alone is not a token.
          context.push(
            '/register?googleEmail=${Uri.encodeComponent(res.email ?? '')}&googleName=${Uri.encodeComponent(res.name ?? '')}&googleId=${Uri.encodeComponent(account.id)}&googleIdToken=${Uri.encodeComponent(idToken)}',
          );
        }
      }
    } on PlatformException catch (e) {
      if (!mounted) return;
      final raw = '${e.code} ${e.message ?? ''}'.toLowerCase();
      if (raw.contains('sign_in_canceled') || raw.contains('12501')) {
        return; // User cancelled picker
      }
      final t = T.of(ref);
      final msg = (raw.contains('network_error') || RegExp(r'\b7\b').hasMatch(raw))
          ? t.x('login.google_network_error')
          : t.x('login.google_config_error');
      setState(() => _localError = msg);
    } catch (e) {
      if (mounted) {
        final raw = e.toString().toLowerCase();
        if (raw.contains('sign_in_canceled') || raw.contains('12501')) return;
        final t = T.of(ref);
        setState(
          () => _localError = raw.contains('network')
              ? t.x('login.google_network_error')
              : t.x('login.google_config_error'),
        );
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  void _showServerConfigDialog() {
    final activeUrl = ref.read(apiBaseUrlProvider) ?? kDefaultBaseUrl;
    final controller = TextEditingController(text: activeUrl);
    String? testStatus;
    bool isTesting = false;
    Color testStatusColor = AppColors.textSecondary;

    showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialogState) {
          Future<void> runTest(String testTarget) async {
            final target = testTarget.trim();
            if (target.isEmpty) return;
            setDialogState(() {
              isTesting = true;
              testStatus = 'Testing $target ...';
              testStatusColor = AppColors.textSecondary;
            });
            final sw = Stopwatch()..start();
            try {
              final pingDio = Dio(
                BaseOptions(
                  connectTimeout: const Duration(seconds: 5),
                  receiveTimeout: const Duration(seconds: 5),
                ),
              );
              final endpoint =
                  target.endsWith('/') ? '${target}pricing' : '$target/pricing';
              await pingDio.get<dynamic>(endpoint);
              sw.stop();
              if (ctx.mounted) {
                setDialogState(() {
                  isTesting = false;
                  testStatus = 'Connected (${sw.elapsedMilliseconds}ms)';
                  testStatusColor = const Color(0xFF10B981);
                });
              }
            } catch (e) {
              sw.stop();
              if (ctx.mounted) {
                setDialogState(() {
                  isTesting = false;
                  testStatus =
                      'Unreachable: ${e is DioException ? (e.message ?? e.type.name) : e}';
                  testStatusColor = AppColors.danger;
                });
              }
            }
          }

          void applyPreset(String url) {
            controller.text = url;
            runTest(url);
          }

          return AlertDialog(
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(16),
            ),
            title: Row(
              children: [
                Icon(Icons.dns_outlined, color: AppColors.primary),
                const SizedBox(width: 8),
                const Text(
                  'Server API URL',
                  style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
                ),
              ],
            ),
            content: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Quick Presets:',
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: AppColors.textSecondary,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      ActionChip(
                        avatar: Icon(
                          Icons.cloud_done,
                          size: 16,
                          color: AppColors.primary,
                        ),
                        label: const Text(
                          'ZoloFunds Live',
                          style: TextStyle(fontSize: 12),
                        ),
                        onPressed: () =>
                            applyPreset('https://app.zolofunds.com/api/v1'),
                      ),
                      ActionChip(
                        avatar: Icon(
                          Icons.shield_outlined,
                          size: 16,
                          color: AppColors.primary,
                        ),
                        label: const Text(
                          'Samurai Live',
                          style: TextStyle(fontSize: 12),
                        ),
                        onPressed: () =>
                            applyPreset('https://loan.samuraibuiness.in/api/v1'),
                      ),
                      ActionChip(
                        avatar: Icon(
                          Icons.phone_android,
                          size: 16,
                          color: AppColors.textSecondary,
                        ),
                        label: const Text(
                          'Emulator (10.0.2.2)',
                          style: TextStyle(fontSize: 12),
                        ),
                        onPressed: () =>
                            applyPreset('http://10.0.2.2:3000/api/v1'),
                      ),
                      ActionChip(
                        avatar: Icon(
                          Icons.computer,
                          size: 16,
                          color: AppColors.textSecondary,
                        ),
                        label: const Text(
                          'Local PC',
                          style: TextStyle(fontSize: 12),
                        ),
                        onPressed: () =>
                            applyPreset('http://localhost:3000/api/v1'),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),
                  TextField(
                    controller: controller,
                    decoration: InputDecoration(
                      labelText: 'API Base URL',
                      hintText: 'https://...',
                      border: const OutlineInputBorder(),
                      suffixIcon: IconButton(
                        icon: isTesting
                            ? const SizedBox(
                                width: 16,
                                height: 16,
                                child: CircularProgressIndicator(strokeWidth: 2),
                              )
                            : Icon(
                                Icons.network_check,
                                color: AppColors.primary,
                              ),
                        tooltip: 'Test Connection',
                        onPressed: isTesting
                            ? null
                            : () => runTest(controller.text),
                      ),
                    ),
                  ),
                  if (testStatus != null) ...[
                    const SizedBox(height: 10),
                    Text(
                      testStatus!,
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: testStatusColor,
                      ),
                    ),
                  ],
                ],
              ),
            ),
            actions: [
              TextButton(
                onPressed: () {
                  ref.read(apiBaseUrlProvider.notifier).set(null);
                  if (mounted) setState(() => _localError = null);
                  Navigator.pop(ctx);
                },
                child: const Text('Reset Default'),
              ),
              ElevatedButton(
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppColors.primary,
                  foregroundColor: Colors.white,
                ),
                onPressed: () {
                  final newUrl = controller.text.trim();
                  if (newUrl.isNotEmpty) {
                    ref.read(apiBaseUrlProvider.notifier).set(newUrl);
                  }
                  if (mounted) setState(() => _localError = null);
                  Navigator.pop(ctx);
                },
                child: const Text('Save & Apply'),
              ),
            ],
          );
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final auth = ref.watch(authControllerProvider);
    // Only spin if submitting or already authenticated and redirecting.
    final loading = _submitting || auth.stage == AuthStage.authenticated;
    return Scaffold(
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
        child: Stack(
          children: [
            // Top-right purple brand glow
            Positioned(
              top: -120,
              right: -120,
              child: Container(
                width: 320,
                height: 320,
                decoration: const BoxDecoration(
                  shape: BoxShape.circle,
                  gradient: RadialGradient(
                    colors: [Color(0x337D287E), Color(0x007D287E)],
                  ),
                ),
              ),
            ),
            // Bottom-left purple brand glow
            Positioned(
              bottom: -140,
              left: -140,
              child: Container(
                width: 360,
                height: 360,
                decoration: const BoxDecoration(
                  shape: BoxShape.circle,
                  gradient: RadialGradient(
                    colors: [Color(0x267D287E), Color(0x007D287E)],
                  ),
                ),
              ),
            ),
            SafeArea(
              child: Stack(
                children: [
                  if (kDebugMode && !kPlayRelease)
                    Positioned(
                      top: 8,
                      right: 8,
                      child: IconButton(
                        icon: const Icon(Icons.settings_outlined, color: Colors.white70),
                        tooltip: 'Server Configuration',
                        onPressed: _showServerConfigDialog,
                      ),
                    ),
                  Center(
                    child: SingleChildScrollView(
                      padding:
                          const EdgeInsets.symmetric(horizontal: 24, vertical: 32),
                      child: FadeTransition(
                        opacity: _fade,
                        child: SlideTransition(
                          position: Tween<Offset>(
                            begin: const Offset(0, 0.05),
                            end: Offset.zero,
                          ).animate(
                            CurvedAnimation(
                              parent: _fade,
                              curve: Curves.easeOut,
                            ),
                          ),
                          child: ConstrainedBox(
                            constraints: const BoxConstraints(maxWidth: 420),
                            child: _LoginCard(
                              username: _username,
                              password: _password,
                              obscure: _obscure,
                              onToggleObscure: () =>
                                  setState(() => _obscure = !_obscure),
                              useWhatsApp: _useWhatsApp,
                              onToggleMode: (val) => setState(() {
                                _useWhatsApp = val;
                                _localError = null;
                              }),
                              phone: _phone,
                              otp: _otp,
                              otpSent: _otpSent,
                              cooldown: _cooldown,
                              onSendOtp: _sendWhatsAppOtp,
                              onSubmitOtp: _submitWhatsAppOtp,
                              onResetOtp: () => setState(() {
                                _otpSent = false;
                                _otp.clear();
                                _challengeToken = null;
                                _localError = null;
                              }),
                              error: _localError ?? auth.error,
                              loading: loading,
                              tenantChoices: auth.tenantChoices,
                              selectedTenantSlug: _selectedTenantSlug,
                              onSelectTenant: (slug) {
                                setState(() => _selectedTenantSlug = slug);
                                _submit(slug);
                              },
                              onUsernameChanged: (_) {
                                if (_selectedTenantSlug != null || _localError != null) {
                                  setState(() {
                                    _selectedTenantSlug = null;
                                    _localError = null;
                                  });
                                }
                              },
                              onSubmit: _submit,
                              onGoogleSignIn: _handleGoogleSignIn,
                              onConfigureServer:
                                  (kDebugMode && !kPlayRelease)
                                      ? _showServerConfigDialog
                                      : null,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _LoginCard extends ConsumerWidget {
  const _LoginCard({
    required this.username,
    required this.password,
    required this.obscure,
    required this.onToggleObscure,
    required this.useWhatsApp,
    required this.onToggleMode,
    required this.phone,
    required this.otp,
    required this.otpSent,
    required this.cooldown,
    required this.onSendOtp,
    required this.onSubmitOtp,
    required this.onResetOtp,
    required this.error,
    required this.loading,
    required this.tenantChoices,
    required this.selectedTenantSlug,
    required this.onSelectTenant,
    required this.onUsernameChanged,
    required this.onSubmit,
    required this.onGoogleSignIn,
    this.onConfigureServer,
  });

  final TextEditingController username;
  final TextEditingController password;
  final bool obscure;
  final VoidCallback onToggleObscure;
  final bool useWhatsApp;
  final ValueChanged<bool> onToggleMode;
  final TextEditingController phone;
  final TextEditingController otp;
  final bool otpSent;
  final int cooldown;
  final VoidCallback onSendOtp;
  final VoidCallback onSubmitOtp;
  final VoidCallback onResetOtp;
  final String? error;
  final bool loading;
  final List<Map<String, String>> tenantChoices;
  final String? selectedTenantSlug;
  final ValueChanged<String> onSelectTenant;
  final ValueChanged<String> onUsernameChanged;
  final Future<void> Function() onSubmit;
  final VoidCallback onGoogleSignIn;
  final VoidCallback? onConfigureServer;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = T.of(ref);
    final isSamurai = () {
      final url = (ref.watch(apiBaseUrlProvider) ?? kDefaultBaseUrl).toLowerCase();
      return url.contains('samuraibuiness.in') || url.contains('samurai');
    }();

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 26, vertical: 32),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(20),
        boxShadow: AppTokens.shadowLg,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: [
          const Center(
            child: AppLogo.horizontal(
              height: 48,
            ),
          ),
          const SizedBox(height: 18),
          if (useWhatsApp && !isSamurai) ...[
            Text(
              t.x('login.wa_title'),
              textAlign: TextAlign.center,
              style: AppTypography.sectionTitle.copyWith(
                fontSize: 20,
                color: AppColors.textPrimary,
              ),
            ),
            const SizedBox(height: 6),
            Text(
              t.x('login.wa_subtitle'),
              textAlign: TextAlign.center,
              style: AppTypography.bodySmall.copyWith(
                color: AppColors.textSecondary,
              ),
            ),
            const SizedBox(height: 22),
          ] else if (!isSamurai) ...[
            Align(
              alignment: Alignment.centerLeft,
              child: TextButton.icon(
                style: TextButton.styleFrom(
                  padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 2),
                  visualDensity: VisualDensity.compact,
                ),
                onPressed: () => onToggleMode(true),
                icon: const Icon(Icons.arrow_back_rounded, size: 16),
                label: Text(
                  t.x('login.back_to_wa'),
                  style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                ),
              ),
            ),
            const SizedBox(height: 8),
          ],
          if (error != null) ...[
            _ErrorBanner(
              message: error!,
              serverUrl: ref.watch(apiBaseUrlProvider) ?? kDefaultBaseUrl,
              onConfigureServer: onConfigureServer,
              onRetry: useWhatsApp && !isSamurai
                  ? (otpSent ? onSubmitOtp : onSendOtp)
                  : onSubmit,
            ),
            const SizedBox(height: 16),
          ],
          if (!useWhatsApp || isSamurai) ...[
            AppTextField(
              label: t.x('login.username'),
              controller: username,
              prefixIcon: Icons.person_outline,
              keyboardType: TextInputType.emailAddress,
              onChanged: onUsernameChanged,
              autofillHints: const [
                AutofillHints.username,
                AutofillHints.email,
              ],
            ),
            const SizedBox(height: 14),
            AppTextField(
              label: t.x('login.password'),
              controller: password,
              obscureText: obscure,
              prefixIcon: Icons.lock_outline,
              autofillHints: const [AutofillHints.password],
              suffixIcon: IconButton(
                icon: Icon(
                  obscure
                      ? Icons.visibility_off_outlined
                      : Icons.visibility_outlined,
                  size: 18,
                  color: AppColors.textSecondary,
                ),
                onPressed: onToggleObscure,
              ),
            ),
            if (tenantChoices.isNotEmpty) ...[
              const SizedBox(height: 14),
              Text(
                'Select Organization',
                style: AppTypography.label.copyWith(color: AppColors.textSecondary),
              ),
              const SizedBox(height: 8),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final org in tenantChoices)
                    ChoiceChip(
                      label: Text('${org['name']} (${org['slug']})'),
                      selected: selectedTenantSlug == org['slug'],
                      onSelected: loading ? null : (_) => onSelectTenant(org['slug']!),
                    ),
                ],
              ),
            ],
            const SizedBox(height: 20),
            SizedBox(
              height: 48,
              child: AppButton(
                label: t.x('login.sign_in'),
                expand: true,
                loading: loading,
                onPressed: onSubmit,
              ),
            ),
            const SizedBox(height: 6),
            Center(
              child: TextButton(
                onPressed: () => context.push('/forgot-password'),
                child: Text(
                  t.x('login.forgot'),
                  style:
                      AppTypography.bodySmall.copyWith(color: AppColors.primaryDark),
                ),
              ),
            ),
          ] else if (!otpSent) ...[
            TextField(
              controller: phone,
              keyboardType: TextInputType.phone,
              autofillHints: const [AutofillHints.telephoneNumber],
              inputFormatters: [FilteringTextInputFormatter.digitsOnly],
              maxLength: 10,
              style: TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w600,
                letterSpacing: 0.8,
                color: AppColors.textPrimary,
              ),
              decoration: InputDecoration(
                labelText: t.x('login.wa_mobile_label'),
                counterText: '',
                prefixIcon: const Icon(Icons.phone_android_rounded, size: 20),
                prefixText: '+91  ',
                prefixStyle: TextStyle(
                  fontSize: 15,
                  fontWeight: FontWeight.w700,
                  color: AppColors.textPrimary,
                ),
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                ),
              ),
            ),
            const SizedBox(height: 16),
            SizedBox(
              height: 50,
              child: ElevatedButton.icon(
                icon: loading
                    ? const SizedBox(
                        width: 18,
                        height: 18,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          color: Colors.white,
                        ),
                      )
                    : const Icon(Icons.chat_rounded, color: Colors.white, size: 20),
                label: Text(
                  loading ? t.x('login.wa_sending') : t.x('login.wa_send_otp'),
                  style: const TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w700,
                    color: Colors.white,
                  ),
                ),
                style: ElevatedButton.styleFrom(
                  backgroundColor: const Color(0xFF16A34A),
                  foregroundColor: Colors.white,
                  elevation: 0,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                ),
                onPressed: loading ? null : onSendOtp,
              ),
            ),
          ] else ...[
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              decoration: BoxDecoration(
                color: const Color(0xFF16A34A).withValues(alpha: 0.1),
                borderRadius: BorderRadius.circular(10),
                border: Border.all(
                  color: const Color(0xFF16A34A).withValues(alpha: 0.25),
                ),
              ),
              child: Row(
                children: [
                  const Icon(
                    Icons.check_circle_rounded,
                    size: 16,
                    color: Color(0xFF16A34A),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      t.x('login.wa_otp_sent_to').replaceAll('{phone}', phone.text.trim()),
                      style: AppTypography.caption.copyWith(
                        color: AppColors.textPrimary,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                  TextButton(
                    style: TextButton.styleFrom(
                      padding: const EdgeInsets.symmetric(horizontal: 6),
                      minimumSize: Size.zero,
                      tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                    ),
                    onPressed: loading ? null : onResetOtp,
                    child: Text(
                      t.x('login.wa_change'),
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: AppColors.primary,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),
            TextField(
              controller: otp,
              autofocus: true,
              keyboardType: TextInputType.number,
              inputFormatters: [FilteringTextInputFormatter.digitsOnly],
              maxLength: 6,
              textAlign: TextAlign.center,
              style: TextStyle(
                fontSize: 20,
                fontWeight: FontWeight.w700,
                letterSpacing: 6,
                color: AppColors.textPrimary,
              ),
              decoration: InputDecoration(
                labelText: t.x('login.wa_otp_label'),
                counterText: '',
                prefixIcon: const Icon(Icons.lock_clock_outlined, size: 20),
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                ),
              ),
            ),
            const SizedBox(height: 16),
            SizedBox(
              height: 50,
              child: ElevatedButton(
                style: ElevatedButton.styleFrom(
                  backgroundColor: const Color(0xFF16A34A),
                  foregroundColor: Colors.white,
                  elevation: 0,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                ),
                onPressed: loading ? null : onSubmitOtp,
                child: loading
                    ? const SizedBox(
                        width: 18,
                        height: 18,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          color: Colors.white,
                        ),
                      )
                    : Text(
                        t.x('login.wa_verify_continue'),
                        style: const TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
              ),
            ),
            const SizedBox(height: 8),
            Center(
              child: TextButton(
                onPressed: (cooldown > 0 || loading) ? null : onSendOtp,
                child: Text(
                  cooldown > 0
                      ? t.x('login.wa_resend_in').replaceAll('{sec}', '$cooldown')
                      : t.x('login.wa_resend'),
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: cooldown > 0 ? AppColors.textSecondary : AppColors.primary,
                  ),
                ),
              ),
            ),
          ],
          const SizedBox(height: 18),
          if (!kChitPreview && (kIsWeb || defaultTargetPlatform != TargetPlatform.windows)) ...[
            Row(
              children: [
                Expanded(child: Divider(color: AppColors.border)),
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 14),
                  child: Text(
                    'OR',
                    style: TextStyle(color: AppColors.textSecondary, fontSize: 11),
                  ),
                ),
                Expanded(child: Divider(color: AppColors.border)),
              ],
            ),
            const SizedBox(height: 14),
            SizedBox(
              height: 46,
              child: OutlinedButton.icon(
                icon: Icon(Icons.g_mobiledata,
                    color: AppColors.textPrimary, size: 26),
                label: Text(
                  'Continue with Google',
                  style: TextStyle(
                    color: AppColors.textPrimary,
                    fontWeight: FontWeight.w600,
                    fontSize: 14,
                  ),
                ),
                style: OutlinedButton.styleFrom(
                  side: BorderSide(color: AppColors.border),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                ),
                onPressed: loading ? null : onGoogleSignIn,
              ),
            ),
            const SizedBox(height: 18),
          ],
          if (kPlayRelease)
            Center(
              child: Text(
                t.x('play.accounts_by_admin'),
                textAlign: TextAlign.center,
                style: TextStyle(color: AppColors.textSecondary, fontSize: 13),
              ),
            )
          else
            Center(
              child: Wrap(
                alignment: WrapAlignment.center,
                crossAxisAlignment: WrapCrossAlignment.center,
                spacing: 8,
                children: [
                  if (useWhatsApp && !isSamurai) ...[
                    TextButton(
                      style: TextButton.styleFrom(
                        padding: const EdgeInsets.symmetric(horizontal: 6),
                        minimumSize: Size.zero,
                        tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                      ),
                      onPressed: loading ? null : () => onToggleMode(false),
                      child: Text(
                        t.x('login.use_password'),
                        style: TextStyle(
                          color: AppColors.textSecondary,
                          fontWeight: FontWeight.w600,
                          fontSize: 13,
                        ),
                      ),
                    ),
                    Text('·', style: TextStyle(color: AppColors.textSecondary)),
                  ],
                  TextButton(
                    style: TextButton.styleFrom(
                      padding: const EdgeInsets.symmetric(horizontal: 6),
                      minimumSize: Size.zero,
                      tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                    ),
                    onPressed: () => context.push('/borrower/login'),
                    child: Text(
                      t.x('login.borrower_portal'),
                      style: TextStyle(
                        color: AppColors.primary,
                        fontWeight: FontWeight.w700,
                        fontSize: 13,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          const SizedBox(height: 18),
          Center(
            child: Wrap(
              alignment: WrapAlignment.center,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                Text(
                  'By signing in, you agree to our ',
                  style: TextStyle(color: AppColors.textSecondary, fontSize: 11),
                ),
                GestureDetector(
                  onTap: () => launchUrl(
                    Uri.parse('https://zolofunds.com/terms'),
                    mode: LaunchMode.externalApplication,
                  ),
                  child: Text(
                    'Terms of Service',
                    style: TextStyle(
                      color: AppColors.primary,
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                      decoration: TextDecoration.underline,
                    ),
                  ),
                ),
                Text(
                  ' & ',
                  style: TextStyle(color: AppColors.textSecondary, fontSize: 11),
                ),
                GestureDetector(
                  onTap: () => launchUrl(
                    Uri.parse('https://zolofunds.com/privacy'),
                    mode: LaunchMode.externalApplication,
                  ),
                  child: Text(
                    'Privacy Policy',
                    style: TextStyle(
                      color: AppColors.primary,
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                      decoration: TextDecoration.underline,
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 8),
        ],
      ),
    );
  }
}

class _ErrorBanner extends StatelessWidget {
  const _ErrorBanner({
    required this.message,
    this.serverUrl,
    this.onConfigureServer,
    this.onRetry,
  });

  final String message;
  final String? serverUrl;
  final VoidCallback? onConfigureServer;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    final lower = message.toLowerCase();
    final isConnectionErr = lower.contains('connection') ||
        lower.contains('server') ||
        lower.contains('reach the server');

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(
        color: AppColors.dangerBg,
        borderRadius: BorderRadius.circular(AppTokens.radiusSm),
        border: Border.all(color: AppColors.danger.withValues(alpha: 0.3)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Padding(
                padding: EdgeInsets.only(top: 2),
                child: Icon(
                  Icons.warning_amber_rounded,
                  size: 18,
                  color: AppColors.danger,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      message,
                      style: AppTypography.bodySmall.copyWith(
                        color: AppColors.dangerText,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    if (kDebugMode && isConnectionErr && serverUrl != null) ...[
                      const SizedBox(height: 4),
                      Text(
                        'Target: $serverUrl',
                        style: TextStyle(
                          fontSize: 11,
                          fontFamily: 'monospace',
                          color: AppColors.textSecondary,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
          if (isConnectionErr && (onRetry != null || onConfigureServer != null)) ...[
            const SizedBox(height: 10),
            Row(
              mainAxisAlignment: MainAxisAlignment.end,
              children: [
                if (onRetry != null) ...[
                  TextButton.icon(
                    onPressed: onRetry,
                    icon: const Icon(Icons.refresh, size: 14),
                    label: const Text('Retry', style: TextStyle(fontSize: 12)),
                    style: TextButton.styleFrom(
                      foregroundColor: AppColors.dangerText,
                      padding: const EdgeInsets.symmetric(
                        horizontal: 8,
                        vertical: 4,
                      ),
                      visualDensity: VisualDensity.compact,
                    ),
                  ),
                ],
                if (onConfigureServer != null) ...[
                  const SizedBox(width: 8),
                  ElevatedButton.icon(
                    onPressed: onConfigureServer,
                    icon: const Icon(Icons.tune, size: 14),
                    label: const Text(
                      'Change Server / Test',
                      style: TextStyle(fontSize: 12),
                    ),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.primary,
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 6,
                      ),
                      visualDensity: VisualDensity.compact,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(6),
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ],
        ],
      ),
    );
  }
}
