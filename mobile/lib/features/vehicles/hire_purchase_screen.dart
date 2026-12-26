import 'package:zolofund/shared/widgets/finance_surfaces.dart';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:printing/printing.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:zolofund/core/auth/auth_controller.dart';
import 'package:zolofund/core/config/release_flags.dart';
import 'package:zolofund/core/currency/currency_controller.dart';
import 'package:zolofund/core/l10n/language_controller.dart';
import 'package:zolofund/core/network/authed_image.dart';
import 'package:zolofund/core/network/dio_client.dart';
import 'package:zolofund/data/models/user.dart';
import 'package:zolofund/shared/constants/endpoints.dart';

typedef _Data = Map<String, dynamic>;
final _account = FutureProvider.autoDispose.family((ref, String id) async {
  ref.watch(authControllerProvider);
  final r = await ref
      .watch(dioProvider)
      .get<_Data>(Endpoints.hpDocument(id, 'account'));
  return unwrapEnvelope(r, (v) => v as _Data);
});

class HirePurchaseScreen extends ConsumerStatefulWidget {
  const HirePurchaseScreen({super.key, required this.loanId});
  final String loanId;
  @override
  ConsumerState<HirePurchaseScreen> createState() => _HirePurchaseState();
}

class _HirePurchaseState extends ConsumerState<HirePurchaseScreen> {
  String? printing;
  Future<void> document(String key, String label) async {
    if (printing != null) return;
    setState(() => printing = key);
    final t = T.of(ref);
    try {
      final r = await ref.read(dioProvider).get<String>(
            Endpoints.hpDocument(widget.loanId, key),
            options: Options(
              responseType: ResponseType.plain,
              followRedirects: false,
            ),
          );
      if (r.statusCode != 200 ||
          !(r.headers.value('content-type') ?? '').startsWith('text/html')) {
        throw const FormatException();
      }
      final pdf = await Printing.convertHtml(html: r.data!);
      if (!mounted) return;
      await Navigator.push(
        context,
        MaterialPageRoute<void>(
          builder: (_) => Scaffold(
            appBar: AppBar(title: Text(label)),
            body: PdfPreview(
              build: (_) async => pdf,
              canChangeOrientation: false,
              canChangePageFormat: false,
              canDebug: false,
              pdfFileName: '$key.pdf',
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
      if (mounted) setState(() => printing = null);
    }
  }

  Future<void> payment() async {
    final uri = Uri.parse(ref.read(mediaBaseUrlProvider)).replace(
      pathSegments: [AppType.autofinance, 'loans', widget.loanId],
      queryParameters: {'receipt': '1'},
    );
    final t = T.of(ref);
    try {
      if (!await launchUrl(uri, mode: LaunchMode.externalApplication)) {
        throw const FormatException();
      }
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(t.x('common.error'))));
      }
    }
  }

  Widget photo(String path, String title) {
    final origin = Uri.parse(ref.watch(mediaBaseUrlProvider));
    final uri = origin.resolve(path);
    if (!uri.hasAuthority ||
        uri.origin != origin.origin ||
        !uri.path.startsWith('/api/files/')) {
      return Text(title);
    }
    final image = authedImage(ref, uri.toString());
    return ListTile(
      title: Text(title),
      leading: Image(
        image: image,
        width: 48,
        height: 48,
        fit: BoxFit.cover,
        errorBuilder: (_, __, ___) => const Icon(Icons.broken_image_outlined),
      ),
      onTap: () => Navigator.push(
        context,
        MaterialPageRoute<void>(
          builder: (_) => Scaffold(
            appBar: AppBar(title: Text(title)),
            body: Center(
              child: InteractiveViewer(
                child: Image(
                  image: image,
                  errorBuilder: (_, __, ___) => const Icon(
                    Icons.broken_image_outlined,
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final t = T.of(ref);
    final fmt = ref.watch(receiptCurrencyProvider);
    final scheme = Theme.of(context).colorScheme;
    final provider = _account(widget.loanId);
    final data = ref.watch(provider);
    String date(dynamic v) =>
        DateFormat.yMMMd().format(DateTime.parse(v.toString()).toUtc());
    return Scaffold(
      appBar: AppBar(
        title: Text(t.x('hp.account')),
        actions: [
          IconButton(
            onPressed: () => ref.invalidate(provider),
            icon: const Icon(Icons.refresh),
            tooltip:
                MaterialLocalizations.of(context).refreshIndicatorSemanticLabel,
          ),
        ],
      ),
      body: SafeArea(
        child: data.when(
          loading: () => const Center(child: CircularProgressIndicator()),
          error: (_, __) => Center(
            child: TextButton(
              onPressed: () => ref.invalidate(provider),
              child: Text(t.x('common.retry')),
            ),
          ),
          data: (d) {
            final rows = (d['rows'] as List).cast<_Data>();
            final totals = d['totals'] as _Data;
            return DefaultTabController(
              length: 3,
              child: Column(
                children: [
                  ListTile(
                    title: Text(
                      d['loanCode'].toString(),
                      style: Theme.of(context).textTheme.titleLarge,
                    ),
                    subtitle: d['vehicleId'] == null
                        ? null
                        : Text(d['registrationNo'].toString()),
                    tileColor:
                        Theme.of(context).colorScheme.surfaceContainerLow,
                    leading: const FinanceIcon(Icons.directions_car_outlined),
                    trailing: d['vehicleId'] == null
                        ? null
                        : const Icon(Icons.chevron_right),
                    onTap: d['vehicleId'] == null
                        ? null
                        : () => context.push('/vehicles/${d['vehicleId']}'),
                  ),
                  TabBar(
                    indicatorSize: TabBarIndicatorSize.label,
                    dividerHeight: 0,
                    labelStyle: Theme.of(context)
                        .textTheme
                        .labelLarge
                        ?.copyWith(fontWeight: FontWeight.w700),
                    labelPadding: const EdgeInsets.symmetric(horizontal: 4),
                    tabs: [
                      for (final label in [
                        'hp.ledger-sheet',
                        'sec.guarantors',
                        'hp.documents',
                      ])
                        Tab(
                            height: 60,
                            child: Tooltip(
                                message: t.x(label),
                                child: Text(t.x(label),
                                    textAlign: TextAlign.center,
                                    maxLines: 2,
                                    overflow: TextOverflow.ellipsis))),
                    ],
                  ),
                  Expanded(
                    child: TabBarView(
                      children: [
                        ListView.builder(
                          padding: const EdgeInsets.all(14),
                          itemCount: rows.length + 1,
                          itemBuilder: (_, i) {
                            if (i == 0) {
                              return Material(
                                color: scheme.surfaceContainerHighest,
                                borderRadius: BorderRadius.circular(18),
                                child: Padding(
                                  padding: const EdgeInsets.all(16),
                                  child: Column(
                                    children: [
                                      for (final (key, label) in [
                                        ('totalDue', 'coll.total_due'),
                                        ('totalPaid', 'loan.paid'),
                                        ('totalOverdue', 'status.overdue'),
                                        ('totalUpcoming', 'loan.upcoming'),
                                        ('totalPenalty', 'hp.penalty'),
                                      ])
                                        Padding(
                                          padding: const EdgeInsets.symmetric(
                                              vertical: 3),
                                          child: Row(
                                            children: [
                                              Expanded(
                                                child: Text(t.x(label)),
                                              ),
                                              Text(
                                                fmt.format(totals[key]),
                                                style: Theme.of(context)
                                                    .textTheme
                                                    .titleSmall,
                                              ),
                                            ],
                                          ),
                                        ),
                                      if (!kPlayRelease && d['canPay'] == true)
                                        FilledButton.icon(
                                          onPressed: payment,
                                          icon: const Icon(
                                            Icons.open_in_new,
                                          ),
                                          label: Text(t.x('hp.payment')),
                                        ),
                                    ],
                                  ),
                                ),
                              );
                            }
                            final r = rows[i - 1];
                            final tone = r['tone'];
                            return ExpansionTile(
                              tilePadding: EdgeInsets.zero,
                              title: Text(
                                "#${r['instalmentNo']}  ·  ${date(r['dueDate'])}",
                              ),
                              subtitle: Text(
                                t.x(
                                  tone == 'paid'
                                      ? 'loan.paid'
                                      : tone == 'overdue'
                                          ? 'status.overdue'
                                          : 'loan.upcoming',
                                ),
                                style: TextStyle(
                                  color: tone == 'overdue'
                                      ? scheme.error
                                      : scheme.primary,
                                ),
                              ),
                              trailing: Text(
                                fmt.format(r['amount']),
                                style: Theme.of(context).textTheme.titleMedium,
                              ),
                              children: [
                                for (final (key, label) in [
                                  ('principal', 'loan.principal'),
                                  ('interest', 'hp.interest'),
                                  ('penalty', 'hp.penalty'),
                                  ('runningBalance', 'wallet.balance'),
                                ])
                                  ListTile(
                                    dense: true,
                                    title: Text(t.x(label)),
                                    trailing: Text(fmt.format(r[key])),
                                  ),
                                if (r['paidDate'] != null)
                                  ListTile(
                                    title: Text(date(r['paidDate'])),
                                    subtitle: Text(
                                      r['paymentMode']?.toString() ?? '',
                                    ),
                                  ),
                              ],
                            );
                          },
                        ),
                        ListView(
                          children: [
                            if ((d['guarantors'] as List).isEmpty)
                              ListTile(title: Text(t.x('veh.not_set'))),
                            for (final g in d['guarantors'] as List) ...[
                              ListTile(
                                title: Text(g['name'].toString()),
                                subtitle: Text(
                                  [
                                    g['relation'],
                                    g['phone'],
                                    g['address'],
                                  ].whereType<String>().join('\n'),
                                ),
                              ),
                              if (g['photo'] != null)
                                photo(
                                  g['photo'] as String,
                                  g['name'].toString(),
                                ),
                            ],
                          ],
                        ),
                        ListView(
                          children: [
                            for (final doc in [
                              'ledger-sheet',
                              'due-card',
                              'seizing-letter',
                              'noc',
                            ])
                              ListTile(
                                leading: const Icon(Icons.print_outlined),
                                title: Text(t.x('hp.$doc')),
                                trailing: printing == doc
                                    ? const CircularProgressIndicator()
                                    : const Icon(Icons.chevron_right),
                                onTap: printing != null
                                    ? null
                                    : () => document(doc, t.x('hp.$doc')),
                              ),
                            for (final p in d['photos'] as List)
                              photo(
                                p['path'] as String,
                                (p['caption'] ?? p['kind']).toString(),
                              ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            );
          },
        ),
      ),
    );
  }
}
