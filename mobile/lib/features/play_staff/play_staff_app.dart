import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:zolofund/core/l10n/app_strings.dart';
import 'package:zolofund/core/theme/app_colors.dart';
import 'package:zolofund/core/theme/app_theme.dart';
import 'package:zolofund/features/play_staff/play_staff_controller.dart';
import 'package:zolofund/features/play_staff/play_staff_prefs.dart';

typedef _Translate = String Function(String);

class PlayStaffApp extends StatefulWidget {
  const PlayStaffApp({super.key, this.controller, this.prefsStore});

  final PlayStaffController? controller;
  final PlayStaffPrefsStore? prefsStore;

  @override
  State<PlayStaffApp> createState() => _PlayStaffAppState();
}

class _PlayStaffAppState extends State<PlayStaffApp>
    with WidgetsBindingObserver {
  late final controller = widget.controller ?? PlayStaffController();
  late final PlayStaffPrefsStore _prefsStore =
      widget.prefsStore ?? const FilePlayStaffPrefsStore();
  final _uiVersion = ValueNotifier<int>(0);
  late AppLang language = AppLangX.fromCode(
    WidgetsBinding.instance.platformDispatcher.locale.languageCode,
  );
  ThemeMode themeMode = ThemeMode.system;
  bool _hasExplicitLanguage = false;
  bool _hasExplicitTheme = false;

  String translate(String key) =>
      kStrings[key]?[language.code] ?? kStrings[key]?['en'] ?? key;

  late final router = GoRouter(
    initialLocation: '/login',
    refreshListenable: controller,
    redirect: (_, state) {
      final path = state.uri.path;
      if (path == '/privacy') return null;
      if (!controller.signedIn) return path == '/login' ? null : '/login';
      if (path == '/profile') return null;
      final initial = controller.active == null || controller.busy
          ? '/workspaces'
          : '/portfolio';
      if (path == '/workspaces') return null;
      if (!controller.busy &&
          controller.active != null &&
          (path == '/portfolio' ||
              state.pathParameters.containsKey('record'))) {
        return null;
      }
      return initial;
    },
    routes: [
      GoRoute(
        path: '/login',
        builder: (_, __) => _shell(_Login(controller, translate)),
      ),
      GoRoute(
        path: '/workspaces',
        builder: (_, __) =>
            _shell(_workspaces(), title: translate('portal.modules')),
      ),
      GoRoute(
        path: '/portfolio',
        builder: (_, __) => _shell(
          _portfolio(),
          title: _workspaceTitle,
          hideOnRefresh: true,
        ),
      ),
      GoRoute(
        path: '/portfolio/:record',
        builder: (_, state) => _shell(
          _portfolio(state.pathParameters['record']),
          title: _workspaceTitle,
          hideOnRefresh: true,
        ),
      ),
      GoRoute(
        path: '/profile',
        builder: (_, __) =>
            _shell(_profile(), title: translate('cust.profile')),
      ),
      GoRoute(
        path: '/privacy',
        builder: (_, __) =>
            _shell(_privacy(), title: translate('staff.privacy')),
      ),
    ],
  );

  String get _workspaceTitle {
    final current = controller.active;
    return current == null
        ? translate('portal.modules')
        : translate('staff.module.${current.module}');
  }

  Widget _portfolio([String? record]) => _Portfolio(
        key: ValueKey(
          (controller.active?.branchId, controller.active?.module, record),
        ),
        controller: controller,
        translate: translate,
        record: record,
      );

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    unawaited(_hydratePrefs());
  }

  Future<void> _hydratePrefs() async {
    final loaded = await _prefsStore.load();
    if (!mounted) return;
    setState(() {
      if (!_hasExplicitLanguage && loaded.languageCode != null) {
        language = AppLangX.fromCode(loaded.languageCode);
      }
      if (!_hasExplicitTheme && loaded.themeMode != null) {
        themeMode = loaded.themeMode!;
      }
    });
    _uiVersion.value++;
    router.refresh();
  }

  void _setLanguage(AppLang value) {
    _hasExplicitLanguage = true;
    setState(() => language = value);
    _uiVersion.value++;
    router.refresh();
    unawaited(_prefsStore.save(language: language, themeMode: themeMode));
  }

  void _setThemeMode(ThemeMode value) {
    _hasExplicitTheme = true;
    setState(() => themeMode = value);
    _uiVersion.value++;
    router.refresh();
    unawaited(_prefsStore.save(language: language, themeMode: themeMode));
  }

  bool _isEffectiveDark(BuildContext context) => switch (themeMode) {
        ThemeMode.dark => true,
        ThemeMode.light => false,
        ThemeMode.system =>
          WidgetsBinding.instance.platformDispatcher.platformBrightness ==
              Brightness.dark,
      };

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _uiVersion.dispose();
    router.dispose();
    if (widget.controller == null) controller.dispose();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.paused ||
        state == AppLifecycleState.hidden) {
      controller.suspend();
    } else if (state == AppLifecycleState.resumed && controller.signedIn) {
      unawaited(controller.refresh());
    }
  }

  @override
  Widget build(BuildContext context) {
    AppColors.isDark = _isEffectiveDark(context);
    return MaterialApp.router(
      title: 'ZoloFund',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.light(useSystemFonts: true),
      darkTheme: AppTheme.dark(useSystemFonts: true),
      themeMode: themeMode,
      routerConfig: router,
    );
  }

  Widget _shell(
    Widget child, {
    String title = 'ZoloFund',
    bool hideOnRefresh = false,
  }) =>
      AnimatedBuilder(
        animation: Listenable.merge([controller, _uiVersion]),
        builder: (context, _) => Scaffold(
          appBar: AppBar(
            title: Text(title, overflow: TextOverflow.ellipsis),
            actions: [
              if (controller.signedIn)
                IconButton(
                  tooltip: translate('cust.profile'),
                  icon: const Icon(Icons.person_outline),
                  onPressed: () => context.push('/profile'),
                ),
              IconButton(
                tooltip: translate('staff.dark_mode'),
                icon: Icon(
                  _isEffectiveDark(context)
                      ? Icons.light_mode_outlined
                      : Icons.dark_mode_outlined,
                ),
                onPressed: () => _setThemeMode(
                  _isEffectiveDark(context) ? ThemeMode.light : ThemeMode.dark,
                ),
              ),
              PopupMenuButton<AppLang>(
                tooltip: translate('set.language'),
                icon: const Icon(Icons.language),
                onSelected: _setLanguage,
                itemBuilder: (_) => [
                  for (final item in AppLang.values)
                    PopupMenuItem(value: item, child: Text(item.nativeName)),
                ],
              ),
            ],
          ),
          body: SafeArea(
            child: hideOnRefresh && controller.busy
                ? const Center(child: CircularProgressIndicator())
                : child,
          ),
        ),
      );

  Widget _workspaces() => AnimatedBuilder(
        animation: controller,
        builder: (context, _) => ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Text(
              controller.organisation,
              style: Theme.of(context).textTheme.titleLarge,
            ),
            if (controller.busy)
              const LinearProgressIndicator()
            else ...[
              if (controller.workspaces.isEmpty || controller.failed) ...[
                Text(translate('staff.unavailable')),
                TextButton(
                  onPressed: controller.refresh,
                  child: Text(translate('common.retry')),
                ),
              ],
              for (final workspace in controller.workspaces)
                Card(
                  child: ListTile(
                    leading: CircleAvatar(
                      backgroundColor: _moduleColor(workspace.module),
                      foregroundColor: Colors.white,
                      child: const Icon(Icons.business_center_outlined),
                    ),
                    title: Text(translate('staff.module.${workspace.module}')),
                    subtitle: Text(workspace.branchName),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () async {
                      await controller.refresh(select: workspace);
                      if (context.mounted && controller.active != null) {
                        context.go('/portfolio');
                      }
                    },
                  ),
                ),
            ],
            TextButton(
              onPressed: controller.signOut,
              child: Text(translate('set.logout')),
            ),
          ],
        ),
      );

  Widget _profile() => Builder(
        builder: (context) => ListView(
          children: [
            ListTile(
              title: Text(controller.name),
              subtitle: Text(controller.organisation),
            ),
            SwitchListTile(
              title: Text(translate('staff.dark_mode')),
              value: _isEffectiveDark(context),
              onChanged: (enabled) =>
                  _setThemeMode(enabled ? ThemeMode.dark : ThemeMode.light),
            ),
            ListTile(
              title: Text(translate('portal.modules')),
              onTap: () => context.go('/workspaces'),
            ),
            ListTile(
              title: Text(translate('staff.privacy')),
              onTap: () => context.push('/privacy'),
            ),
            ListTile(
              title: Text(translate('set.logout')),
              onTap: controller.signOut,
            ),
          ],
        ),
      );

  Widget _privacy() => Builder(
        builder: (context) => ListView(
          padding: const EdgeInsets.all(16),
          children: [
            for (final entry in const {
              'staff.privacy': '/privacy',
              'staff.delete': '/delete-account',
            }.entries)
              ListTile(
                title: Text(translate(entry.key)),
                trailing: const Icon(Icons.open_in_new),
                onTap: () async {
                  var opened = false;
                  try {
                    opened = await launchUrl(
                      Uri.https('zolofunds.com', entry.value),
                      mode: LaunchMode.externalApplication,
                    );
                  } on Exception {
                    // A device can lack a browser.
                  }
                  if (!opened && context.mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(content: Text(translate('common.error'))),
                    );
                  }
                },
              ),
          ],
        ),
      );
}

Color _moduleColor(String module) => switch (module) {
      'autofinance' => Colors.blue.shade800,
      'chitfunds' => Colors.green.shade800,
      'goldloan' => Colors.amber.shade900,
      'property' => Colors.deepPurple.shade800,
      'productfinance' => Colors.teal.shade800,
      _ => Colors.purple.shade800,
    };

class _Login extends StatefulWidget {
  const _Login(this.controller, this.translate);
  final PlayStaffController controller;
  final _Translate translate;

  @override
  State<_Login> createState() => _LoginState();
}

class _LoginState extends State<_Login> {
  final organisation = TextEditingController();
  final username = TextEditingController();
  final password = TextEditingController();
  final code = TextEditingController();
  final form = GlobalKey<FormState>();

  @override
  void dispose() {
    organisation.dispose();
    username.dispose();
    password.dispose();
    code.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
        animation: widget.controller,
        builder: (context, _) {
          final session = widget.controller;
          final t = widget.translate;
          return Form(
            key: form,
            child: ListView(
              padding: const EdgeInsets.all(24),
              children: [
                _field(
                  organisation,
                  t('staff.organisation'),
                  enabled: !session.busy,
                ),
                _field(username, t('login.username'), enabled: !session.busy),
                _field(
                  password,
                  t('login.password'),
                  enabled: !session.busy,
                  secret: true,
                ),
                if (session.requiresTotp)
                  _field(
                    code,
                    t('staff.code'),
                    enabled: !session.busy,
                    numeric: true,
                  ),
                if (session.failed)
                  Text(
                    t('staff.login_failed'),
                    style: TextStyle(
                      color: Theme.of(context).colorScheme.error,
                    ),
                  ),
                const SizedBox(height: 12),
                FilledButton(
                  onPressed: session.busy
                      ? null
                      : () {
                          if (!form.currentState!.validate()) return;
                          unawaited(
                            session.signIn(
                              organisation.text,
                              username.text,
                              password.text,
                              code: session.requiresTotp ? code.text : null,
                            ),
                          );
                        },
                  child: Text(t('login.sign_in')),
                ),
                if (session.busy) const LinearProgressIndicator(),
                TextButton(
                  onPressed: () => context.push('/privacy'),
                  child: Text(t('staff.privacy')),
                ),
              ],
            ),
          );
        },
      );

  Widget _field(
    TextEditingController control,
    String label, {
    required bool enabled,
    bool secret = false,
    bool numeric = false,
  }) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: TextFormField(
        controller: control,
        decoration: InputDecoration(labelText: label),
        obscureText: secret,
        enabled: enabled,
        autocorrect: false,
        keyboardType: numeric ? TextInputType.number : TextInputType.text,
        validator: (value) => (value == null ||
                value.trim().isEmpty ||
                (numeric && !RegExp(r'^\d{6}$').hasMatch(value)))
            ? widget.translate('staff.required')
            : null,
      ),
    );
  }
}

class _Portfolio extends StatefulWidget {
  const _Portfolio({
    super.key,
    required this.controller,
    required this.translate,
    this.record,
  });
  final PlayStaffController controller;
  final _Translate translate;
  final String? record;

  @override
  State<_Portfolio> createState() => _PortfolioState();
}

class _PortfolioState extends State<_Portfolio> {
  final _previousPages = <String?>[];
  String? _before;
  late Future<PlayJson> _result = _load();
  Future<PlayJson> _load() =>
      widget.controller.portfolio(record: widget.record, before: _before);

  @override
  Widget build(BuildContext context) {
    final t = widget.translate;
    return FutureBuilder<PlayJson>(
      future: _result,
      builder: (context, snapshot) {
        final active = widget.controller.active;
        if (active == null ||
            widget.controller.busy ||
            snapshot.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator());
        }
        if (snapshot.hasError) {
          return Center(
            child: TextButton(
              onPressed: () => setState(() => _result = _load()),
              child: Text(t('common.retry')),
            ),
          );
        }
        final data = snapshot.requireData;
        final rows = (data['records'] as List?)?.whereType<PlayJson>();
        return ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Text(active.branchName),
            TextButton(
              onPressed: () => context.go('/workspaces'),
              child: Text(t('portal.modules')),
            ),
            if (rows == null)
              ..._detail(data, t)
            else ...[
              if (rows.isEmpty) Text(t('common.no_data')),
              for (final row in rows)
                ListTile(
                  title: Text(_title(row)),
                  subtitle: Text(_subtitle(row)),
                  onTap: () => context.push(
                    '/portfolio/${Uri.encodeComponent(row['id'] as String)}',
                  ),
                ),
              if (data['nextCursor'] is String)
                TextButton(
                  onPressed: () => setState(() {
                    _previousPages.add(_before);
                    _before = data['nextCursor'] as String;
                    _result = _load();
                  }),
                  child: Text(t('pen.next_page')),
                ),
              if (_previousPages.isNotEmpty)
                TextButton(
                  onPressed: () => setState(() {
                    _before = _previousPages.removeLast();
                    _result = _load();
                  }),
                  child: Text(t('pen.previous_page')),
                ),
            ],
          ],
        );
      },
    );
  }

  String _title(PlayJson row) =>
      (row['loanCode'] ?? row['name'] ?? '').toString();
  String _subtitle(PlayJson row) =>
      ((row['customer'] as PlayJson?)?['name'] ?? row['groupCode'] ?? '')
          .toString();

  List<Widget> _detail(PlayJson data, _Translate t) {
    Widget summary(String label, Object? value, {bool money = false}) =>
        ListTile(
          title: Text(t(label)),
          subtitle: Text(
            value == null ? t('common.no_data') : '${money ? '₹' : ''}$value',
          ),
        );
    List<PlayJson> rows(Object? value) =>
        value is List ? value.whereType<PlayJson>().toList() : const [];
    final collateral = data['collateral'] as PlayJson?;
    return [
      ListTile(title: Text(_title(data)), subtitle: Text(_subtitle(data))),
      if (data.containsKey('chitValue'))
        summary('staff.chit_value', data['chitValue'], money: true),
      if (data.containsKey('principal')) ...[
        summary('staff.principal', data['principal'], money: true),
        summary('staff.payable', data['totalPayable'], money: true),
        summary('staff.collected', data['totalCollected'], money: true),
      ],
      if (collateral != null)
        for (final entry in const {
          'make': 'veh.make',
          'model': 'veh.model',
          'netWeightGrams': 'gold.field.netWeight',
          'assessedValue': 'gold.field.assessedValue',
          'propertyType': 'property.field.type',
          'marketValue': 'property.field.marketValue',
          'productName': 'fld.product_name',
          'brand': 'product.field.brand',
          'dealerName': 'fld.product_dealer',
          'financedAmount': 'staff.principal',
        }.entries)
          if (collateral[entry.key] != null)
            summary(
              entry.value,
              collateral[entry.key],
              money: const {'assessedValue', 'marketValue', 'financedAmount'}
                  .contains(entry.key),
            ),
      if (data.containsKey('instalments')) ...[
        ListTile(title: Text(t('loan.payment_schedule'))),
        for (final row in rows(data['instalments']))
          _ledgerRow(row['dueDate'], row['dueAmount'], row['receivedAmount']),
      ],
      if (data.containsKey('payments')) ...[
        ListTile(title: Text(t('staff.payments'))),
        for (final row in rows(data['payments']))
          _ledgerRow(
            row['paymentDate'],
            row['amount'],
            null,
            label: 'staff.collected',
          ),
      ],
      if (data.containsKey('members')) ...[
        ListTile(title: Text(t('ch.members_tab'))),
        for (final member in rows(data['members']))
          ExpansionTile(
            title: Text(
              (member['customer'] as PlayJson?)?['name'] as String? ?? '',
            ),
            subtitle: Text('${t('staff.ticket')} ${member['ticketNo']}'),
            children: [
              for (final row in rows(member['subscriptions'])) ...[
                _ledgerRow(row['dueDate'], row['dueAmount'], row['paidAmount']),
                if (row['lastReceiptNo'] != null)
                  summary('coll.receipt', row['lastReceiptNo']),
                summary('chits.dividend', row['dividendAmount'], money: true),
              ],
            ],
          ),
        ListTile(title: Text(t('ch.auctions_tab'))),
        for (final row in rows(data['auctions'])) ...[
          _ledgerRow(
            row['auctionDate'],
            row['prizeAmount'],
            null,
            label: 'ch.prize_amount',
          ),
          summary('chits.dividend', row['dividend'], money: true),
        ],
      ],
    ];
  }

  Widget _ledgerRow(
    Object? date,
    Object? due,
    Object? paid, {
    String label = 'coll.amount_due',
  }) =>
      ListTile(
        title: Text(date?.toString().split('T').first ?? ''),
        subtitle: Text(
          [
            if (due != null) '${widget.translate(label)} ₹$due',
            if (paid != null) '${widget.translate('staff.collected')} ₹$paid',
          ].join(' · '),
        ),
      );
}
