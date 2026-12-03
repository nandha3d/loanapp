import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:zolofund/core/auth/auth_controller.dart';
import 'package:zolofund/core/l10n/language_controller.dart';
import 'package:zolofund/data/repositories/customer_repository.dart';
import 'package:zolofund/data/services/loan_service.dart';
import 'package:zolofund/shared/widgets/branch_switcher.dart';

typedef _Record = ({String code, String name, String subtitle});
typedef _Search = ({bool loans, String query});

final _recordsProvider = FutureProvider.autoDispose
    .family<List<_Record>, _Search>((ref, search) async {
  final user = ref.watch(authControllerProvider).user;
  if (user == null || !user.isNidhiSandbox) return [];
  if (search.loans) {
    if (!user.hasModule('loans')) return [];
    final loans = await ref.watch(loanServiceProvider).list(q: search.query);
    return [
      for (final loan in loans)
        (
          code: loan['loanCode'] as String,
          name: (loan['customer'] as Map<String, dynamic>)['name'] as String,
          subtitle: loan['principalDisplay'] as String,
        ),
    ];
  }
  if (!user.hasModule('customers')) return [];
  final customers =
      await ref.watch(customerRepositoryProvider).list(query: search.query);
  return [
    for (final customer in customers)
      (
        code: customer.customerCode,
        name: customer.name,
        subtitle: customer.phone
      ),
  ];
});

class NidhiWorkspaceScreen extends ConsumerStatefulWidget {
  const NidhiWorkspaceScreen({super.key});

  @override
  ConsumerState<NidhiWorkspaceScreen> createState() => _NidhiWorkspaceState();
}

class _NidhiWorkspaceState extends ConsumerState<NidhiWorkspaceScreen> {
  bool _loans = false;
  String _query = '';
  final _search = TextEditingController();

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  void _submitSearch(String text) => setState(() => _query = text.trim());

  @override
  Widget build(BuildContext context) {
    final t = T.of(ref);
    final user = ref.watch(authControllerProvider).user;
    if (user == null || !user.isNidhiSandbox) return const SizedBox.shrink();
    final hasCustomers = user.hasModule('customers');
    final hasLoans = user.hasModule('loans');
    final search =
        (loans: hasLoans && (_loans || !hasCustomers), query: _query);
    final records = ref.watch(_recordsProvider(search));
    final colors = Theme.of(context).colorScheme;

    return Scaffold(
      appBar: AppBar(
        title: Text(user.productName ?? 'NidhiCore Finance'),
        actions: [
          IconButton(
            tooltip: t.x('nidhi.sign_out'),
            onPressed: () => ref.read(authControllerProvider.notifier).logout(),
            icon: const Icon(Icons.logout),
          ),
        ],
      ),
      body: SafeArea(
        child: Column(
          children: [
            Container(
              width: double.infinity,
              color: colors.surfaceContainer,
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(t.x('nidhi.read_only_sandbox')),
                  const BranchSwitcherLabel(),
                  if (hasCustomers && hasLoans)
                    Wrap(
                      spacing: 8,
                      children: [
                        ChoiceChip(
                          label: Text(t.x('nav.customers')),
                          selected: !_loans,
                          onSelected: (_) => setState(() => _loans = false),
                        ),
                        ChoiceChip(
                          label: Text(t.x('nav.loans')),
                          selected: _loans,
                          onSelected: (_) => setState(() => _loans = true),
                        ),
                      ],
                    ),
                  TextField(
                    controller: _search,
                    textInputAction: TextInputAction.search,
                    onSubmitted: _submitSearch,
                    decoration: InputDecoration(
                      labelText: t.x('common.search'),
                      suffixIcon: IconButton(
                        tooltip: t.x('common.search'),
                        onPressed: () => _submitSearch(_search.text),
                        icon: const Icon(Icons.search),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            Expanded(
              child: records.when(
                skipLoadingOnRefresh: false,
                skipLoadingOnReload: false,
                loading: () => const Center(child: CircularProgressIndicator()),
                error: (_, __) => Center(
                  child: TextButton(
                    onPressed: () => ref.invalidate(_recordsProvider(search)),
                    child: Text(t.x('common.retry')),
                  ),
                ),
                data: (items) => items.isEmpty
                    ? Center(child: Text(t.x('nidhi.no_records')))
                    : ListView.separated(
                        itemCount: items.length,
                        separatorBuilder: (_, __) => const Divider(height: 1),
                        itemBuilder: (context, index) {
                          final item = items[index];
                          return ListTile(
                            title: Text(item.name),
                            subtitle: Text('${item.code}\n${item.subtitle}'),
                            isThreeLine: true,
                          );
                        },
                      ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
