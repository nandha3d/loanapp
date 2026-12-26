import 'package:zolofund/core/l10n/customer_error.dart';
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:zolofund/core/auth/auth_controller.dart';
import 'package:zolofund/core/l10n/language_controller.dart';
import 'package:zolofund/core/theme/app_colors.dart';
import 'package:zolofund/core/theme/app_typography.dart';
import 'package:zolofund/data/models/route_model.dart';
import 'package:zolofund/data/models/user.dart';
import 'package:zolofund/data/repositories/customer_repository.dart';
import 'package:zolofund/data/services/settings_service.dart';
import 'package:zolofund/features/customers/widgets/customer_tile.dart';
import 'package:zolofund/features/customers/widgets/filter_pill.dart';
import 'package:zolofund/shared/widgets/bottom_nav.dart';
import 'package:zolofund/shared/widgets/empty_state.dart';
import 'package:zolofund/shared/widgets/fab_extended.dart';
import 'package:zolofund/shared/widgets/skeleton.dart';
import 'package:zolofund/shared/widgets/module_app_bar_title.dart';

class CustomersScreen extends ConsumerStatefulWidget {
  const CustomersScreen({super.key});

  @override
  ConsumerState<CustomersScreen> createState() => _CustomersScreenState();
}

class _StatusOpt {
  const _StatusOpt(this.key, this.label);
  final String key;
  final String label;
}

final _customerRoutesProvider = FutureProvider<List<AppRoute>>(
  (ref) => ref.watch(settingsServiceProvider).routes(),
);

class _CustomersScreenState extends ConsumerState<CustomersScreen> {
  final _searchCtrl = TextEditingController();
  Timer? _debounce;

  static const List<_StatusOpt> _statuses = [
    _StatusOpt('all', 'status.all'),
    _StatusOpt('active', 'status.active'),
    _StatusOpt('pending_review', 'status.pending'),
    _StatusOpt('suspended', 'status.suspended'),
    _StatusOpt('inactive', 'status.inactive'),
  ];

  @override
  void dispose() {
    _searchCtrl.dispose();
    _debounce?.cancel();
    super.dispose();
  }

  void _onSearchChanged(String value) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 300), () {
      ref
          .read(customerFilterProvider.notifier)
          .update((s) => s.copyWith(query: value.trim()));
    });
  }

  @override
  Widget build(BuildContext context) {
    final filter = ref.watch(customerFilterProvider);
    final listAsync = ref.watch(customerListProvider);
    final t = T.of(ref);
    final isChit = AppType.userIsChit(ref.watch(authControllerProvider).user);

    return Scaffold(
      appBar: AppBar(
        title: ModuleAppBarTitle(
          subtitle: t.x('title.customers'),
        ),
        centerTitle: true,
        leading: IconButton(
          icon: const Icon(Icons.arrow_back),
          onPressed: () =>
              context.canPop() ? context.pop() : context.go('/dashboard'),
        ),
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
            child: TextField(
              controller: _searchCtrl,
              onChanged: _onSearchChanged,
              style: AppTypography.body,
              decoration: InputDecoration(
                hintText: t.x('fld.search_customer_full'),
                hintStyle: AppTypography.body.copyWith(
                  color: AppColors.textLight,
                ),
                prefixIcon: Icon(
                  Icons.search,
                  size: 18,
                  color: AppColors.textLight,
                ),
                suffixIcon: _searchCtrl.text.isEmpty
                    ? null
                    : IconButton(
                        icon: const Icon(Icons.close, size: 18),
                        onPressed: () {
                          _searchCtrl.clear();
                          _onSearchChanged('');
                        },
                      ),
              ),
            ),
          ),
          SizedBox(
            height: 40,
            child: ListView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 16),
              children: [
                for (final opt in _statuses) ...[
                  FilterPill(
                    label: t.x(opt.label),
                    selected: filter.status == opt.key,
                    onTap: () => ref
                        .read(customerFilterProvider.notifier)
                        .update((s) => s.copyWith(status: opt.key)),
                  ),
                  const SizedBox(width: 8),
                ],
                // CUST-03: route filter (server-side routeId), as on web (hidden for chitfunds).
                if (!isChit)
                  ...?ref.watch(_customerRoutesProvider).valueOrNull?.expand(
                        (r) => [
                          FilterPill(
                            label: r.name,
                            selected: filter.routeId == r.id,
                            onTap: () => ref
                                .read(customerFilterProvider.notifier)
                                .update((s) => filter.routeId == r.id
                                    ? s.copyWith(clearRoute: true)
                                    : s.copyWith(routeId: r.id)),
                          ),
                          const SizedBox(width: 8),
                        ],
                      ),
              ],
            ),
          ),
          Expanded(
            child: RefreshIndicator(
              color: AppColors.primary,
              onRefresh: () async =>
                  ref.refresh(customerListProvider.future),
              child: listAsync.when(
                loading: () => ListView.separated(
                  padding: const EdgeInsets.all(16),
                  itemCount: 6,
                  separatorBuilder: (_, __) => const SizedBox(height: 8),
                  itemBuilder: (_, __) =>
                      const Skeleton(height: 72, borderRadius: 12),
                ),
                error: (err, _) => ListView(
                  children: [
                    const SizedBox(height: 80),
                    EmptyState(
                      icon: Icons.cloud_off,
                      title: t.x('err.could_not_load_customers'),
                      subtitle: customerError(context, err),
                    ),
                  ],
                ),
                data: (customers) => customers.isEmpty
                    ? ListView(
                        children: [
                          const SizedBox(height: 80),
                          EmptyState(
                            icon: Icons.people_outline,
                            title: t.x('empty.no_customers'),
                            subtitle: t.x('empty.tap_add_below'),
                          ),
                        ],
                      )
                    : ListView.separated(
                        padding: const EdgeInsets.fromLTRB(16, 8, 16, 96),
                        itemCount: customers.length,
                        cacheExtent: 1500,
                        addAutomaticKeepAlives: true,
                        addRepaintBoundaries: true,
                        physics: const AlwaysScrollableScrollPhysics(
                          parent: BouncingScrollPhysics(),
                        ),
                        separatorBuilder: (_, __) =>
                            const SizedBox(height: 8),
                        itemBuilder: (_, i) => CustomerTile(
                          customer: customers[i],
                          onTap: () =>
                              context.push('/customers/${customers[i].id}'),
                        ),
                      ),
              ),
            ),
          ),
        ],
      ),
      floatingActionButton: FabExtended(
        icon: Icons.person_add_alt_1,
        label: t.x('btn.add_customer'),
        onPressed: () => context.push('/customers/new'),
      ),
      bottomNavigationBar: const AppBottomNav(currentRoute: '/customers'),
    );
  }
}
