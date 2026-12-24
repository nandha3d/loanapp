import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:zolofund/core/auth/auth_controller.dart';
import 'package:zolofund/core/currency/currency_controller.dart';
import 'package:zolofund/core/l10n/language_controller.dart';
import 'package:zolofund/core/network/dio_client.dart';
import 'package:zolofund/shared/constants/endpoints.dart';

final _review = FutureProvider.autoDispose.family((ref, String? cursor) async {
  ref.watch(authControllerProvider);
  final res = await ref.watch(dioProvider).get<Map<String, dynamic>>(
    Endpoints.nachReview,
    queryParameters: {if (cursor != null) 'cursor': cursor},
  );
  final rows = unwrapEnvelope(
      res, (data) => (data as List).cast<Map<String, dynamic>>());
  return (rows: rows, next: res.data?['pagination']?['nextCursor'] as String?);
});

class NachReview extends ConsumerWidget {
  const NachReview({super.key, this.cursor});
  final String? cursor;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = T.of(ref);
    final money = ref.watch(currencyFmtProvider);
    final provider = _review(cursor);
    return Scaffold(
      appBar: AppBar(title: Text(t.x('nachReview.title'))),
      body: ref.watch(provider).when(
            loading: () => const Center(child: CircularProgressIndicator()),
            error: (_, __) => Center(
                child: TextButton.icon(
              icon: const Icon(Icons.refresh),
              onPressed: () => ref.invalidate(provider),
              label: Text(t.x('common.retry')),
            )),
            data: (page) => RefreshIndicator(
              onRefresh: () async {
                ref.invalidate(provider);
                await ref.read(provider.future);
              },
              child: ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: const EdgeInsets.all(12),
                children: [
                  if (page.rows.isEmpty)
                    ListTile(title: Text(t.x('common.no_data'))),
                  for (final row in page.rows)
                    Card(
                        child: ListTile(
                      title: Text([
                        row['mandate']['loan']['loanCode'],
                        money.format(num.parse(row['amount'].toString()))
                      ].join(' · ')),
                      subtitle: Text([
                        t.x(row['status'] == 'pending'
                            ? 'status.pending'
                            : 'nachReview.${row['status']}'),
                        DateFormat.yMMMd().add_jm().format(
                            DateTime.parse(row['presentedAt'] as String)
                                .toLocal()),
                        row['failureCode'],
                        row['razorpayPaymentId'],
                        row['razorpayOrderId'],
                      ].whereType<String>().join('\n')),
                      onTap: () => context
                          .push('/loans/${row['mandate']['loan']['id']}'),
                      trailing: const Icon(Icons.chevron_right),
                    )),
                  if (page.next != null)
                    OutlinedButton(
                      onPressed: () => context.push(
                          '/nach-review?cursor=${Uri.encodeQueryComponent(page.next!)}'),
                      child: Text(t.x('pen.next_page')),
                    ),
                ],
              ),
            ),
          ),
    );
  }
}
