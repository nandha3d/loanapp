import 'package:dio/dio.dart';
import 'package:zolofund/core/network/dio_client.dart';
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:zolofund/features/admin/tracking/visit_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:zolofund/core/currency/currency_controller.dart';
import 'package:zolofund/core/l10n/language_controller.dart';
import 'package:zolofund/features/admin/tracking/ultra_fleet_map_view.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/intl.dart';
import 'package:zolofund/core/l10n/app_strings.dart';
import 'package:zolofund/core/theme/app_colors.dart';
import 'package:zolofund/features/admin/tracking/fleet_overview.dart';
import 'package:zolofund/features/admin/tracking/route_map_provider.dart';

class _Lang extends StateNotifier<AppLang> implements LanguageController {
  _Lang() : super(AppLang.en);
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

void main() {
  testWidgets(
      'street geometry, manual stops and unavailable route at phone width',
      (tester) async {
    tester.view.physicalSize = const Size(360, 740);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final dio = Dio();
    addTearDown(dio.close);
    final requests = <dynamic>[];
    dio.interceptors.add(InterceptorsWrapper(onRequest: (o, h) {
      requests.add(o.data);
      h.resolve(Response<Map<String, dynamic>>(
          requestOptions: o,
          statusCode: 200,
          data: {
            'data': {
              'road': requests.length < 3,
              'order': [0, 1],
              'metres': 950,
              'minutes': 4,
              'exact': true,
              'line': [
                [11.34, 77.7],
                [11.345, 77.701],
                [11.35, 77.71]
              ],
              'legs': [
                {'stop': 1, 'metres': 950, 'minutes': 4}
              ]
            }
          }));
    }));
    await tester.pumpWidget(ProviderScope(
        overrides: [
          languageProvider.overrideWith((_) => _Lang()),
          dioProvider.overrideWithValue(dio)
        ],
        child: MaterialApp(
            home: Scaffold(
                body: VisitMap(
                    baseLayer: const SizedBox.shrink(),
                    visits: [
                      Visit(
                          id: 'a',
                          name: 'First',
                          route: 'b',
                          routeName: 'Bhavani',
                          pending: true,
                          point: visitPoint(11.34, 77.7)),
                      Visit(
                          id: 'b',
                          name: 'Second',
                          route: 'b',
                          routeName: 'Bhavani',
                          pending: true,
                          point: visitPoint(11.35, 77.71)),
                    ],
                    routes: const {'b': 'Bhavani'},
                    route: 'b',
                    select: (_) {},
                    onSaved: () {})))));
    await tester.pumpAndSettle();
    expect(find.byType(PolylineLayer), findsOneWidget);
    expect(find.textContaining('950 m'), findsOneWidget);
    await tester.tap(find.text('Reorder'));
    await tester.pumpAndSettle();
    final drag = await tester.startGesture(
        tester.getCenter(find.byIcon(Icons.drag_handle_rounded).first));
    await tester.pump();
    for (var i = 0; i < 14; i++) {
      await drag.moveBy(const Offset(0, 5));
      await tester.pump(const Duration(milliseconds: 35));
    }
    await drag.up();
    await tester.pumpAndSettle();
    await tester.tap(find.text('Save'));
    await tester.pumpAndSettle();
    expect(requests.last['manual'], true);
    expect(requests.last['stops'][0], [11.35, 77.71]);
    await tester.tap(find.byIcon(Icons.alt_route_rounded));
    await tester.pumpAndSettle();
    expect(find.byType(PolylineLayer), findsNothing);
    expect(find.textContaining('Road route unavailable'), findsOneWidget);
  });

  testWidgets('route chips isolate customers on map without admin controls',
      (tester) async {
    tester.view.physicalSize = const Size(360, 700);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    String? selection;
    await tester.pumpWidget(ProviderScope(
        overrides: [languageProvider.overrideWith((_) => _Lang())],
        child: MaterialApp(
            home: Scaffold(
                body: StatefulBuilder(
                    builder: (context, setState) => VisitMap(
                          baseLayer: const SizedBox.shrink(),
                          visits: [
                            Visit(
                                id: 'a',
                                name: 'First stop',
                                route: 'b',
                                routeName: 'Bhavani',
                                pending: false,
                                point: visitPoint(11.45, 77.68)),
                            Visit(
                                id: 'c',
                                name: 'Another stop',
                                route: 'e',
                                routeName: 'Erode',
                                pending: false,
                                point: visitPoint(11.34, 77.7)),
                            const Visit(
                                id: 'd',
                                name: 'Needs GPS',
                                route: 'b',
                                routeName: 'Bhavani',
                                pending: true,
                                point: null),
                          ],
                          routes: const {'b': 'Bhavani', 'e': 'Erode'},
                          route: selection,
                          select: (id) => setState(() => selection = id),
                          onSaved: () {},
                        ))))));
    await tester.pumpAndSettle();
    expect(
        tester.widget<MarkerLayer>(find.byType(MarkerLayer)).markers.length, 2);
    await tester.tap(find.text('Bhavani').first);
    await tester.pumpAndSettle();
    expect(selection, 'b');
    expect(
        tester.widget<MarkerLayer>(find.byType(MarkerLayer)).markers.length, 1);
    expect(find.byIcon(Icons.person_add_alt_1_rounded), findsNothing);
    expect(find.byIcon(Icons.play_circle_outline), findsNothing);
    await tester.tap(find.byIcon(Icons.format_list_numbered_rounded));
    await tester.pumpAndSettle();
    expect(find.text('Needs GPS'), findsOneWidget);
    expect(find.text('Another stop'), findsNothing);
    expect(find.byIcon(Icons.add_location_alt_outlined), findsOneWidget);
  });

  testWidgets('agent sheet opens the activity timeline and focuses a payment',
      (tester) async {
    tester.view.physicalSize = const Size(360, 740);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    const at = '2026-12-25T09:30:00Z';
    await tester.pumpWidget(ProviderScope(overrides: [
      languageProvider.overrideWith((_) => _Lang()),
      currencyFmtProvider.overrideWithValue(NumberFormat.decimalPattern('en')),
      routeMapDataProvider
          .overrideWith((_) async => const RouteMapData(agents: [
                {
                  'agentId': 'a',
                  'agentName': 'Tester',
                  'activity': {
                    'first': at,
                    'last': at,
                    'travel': 3,
                    'halt': 7,
                    'gap': 0,
                    'collection': 4,
                    'events': [
                      {
                        'kind': 'payment',
                        'startAt': at,
                        'customer': 'Sample',
                        'amount': 100,
                        'loan': 'Loan A',
                        'lat': 11.34,
                        'lng': 77.71
                      }
                    ]
                  }
                }
              ]))
    ], child: const MaterialApp(home: Scaffold(body: UltraFleetMapView()))));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 300));
    await tester.tap(find.byIcon(Icons.support_agent_rounded).first);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Activity'));
    await tester.pumpAndSettle();
    expect(find.textContaining('7 min'), findsOneWidget);
    await tester.tap(find.textContaining('Sample'));
    await tester.pumpAndSettle();
    expect(find.byIcon(Icons.location_on), findsWidgets);
  });

  testWidgets('GPS missing links to customer list and cadence sheet',
      (tester) async {
    tester.view.physicalSize = const Size(360, 740);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          languageProvider.overrideWith((_) => _Lang()),
          currencyFmtProvider
              .overrideWithValue(NumberFormat.decimalPattern('en')),
          routeMapDataProvider.overrideWith(
            (ref) async => const RouteMapData(
              customers: [
                {
                  'id': 'c',
                  'name': 'Sample',
                  'hasGps': false,
                  'pendingAmount': 100,
                }
              ],
              summary: RouteMapSummary(
                totalCustomersCount: 1,
                frequencyCounts: {'daily': 1},
              ),
            ),
          ),
        ],
        child: const MaterialApp(home: Scaffold(body: UltraFleetMapView())),
      ),
    );
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.text('No customer locations saved'), findsOneWidget);
    await tester.tap(find.text('No customer locations saved'));
    await tester.pumpAndSettle();
    expect(find.text('Sample'), findsOneWidget);
    expect(find.byType(FlutterMap), findsOneWidget);
    await tester.tap(find.byIcon(Icons.tune_rounded));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Daily · 1'));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Apply'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Apply'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Daily · 1'), findsOneWidget);
  });

  test('tracking query requests the scoped overview and uses API totals', () {
    const filter = RouteMapFilter(agentId: 'agent', routeId: 'route');
    final next = filter.copyWith(paymentStatus: 'overdue', frequency: 'daily');
    expect(next, isNot(filter));
    expect(next.toQueryParams(), containsPair('customerOverview', '1'));
    expect(next.toQueryParams(), containsPair('agentId', 'agent'));
    expect(next.toQueryParams(), containsPair('routeId', 'route'));
    expect(next.toQueryParams(), containsPair('frequency', 'daily'));
    expect(next.toQueryParams(), containsPair('paymentStatus', 'overdue'));
    final data = RouteMapData.fromJson({
      'summary': {
        'totalPendingAmount': '451250',
        'collectionProgressPct': 40,
        'frequencyCounts': {'daily': 7},
      },
      'customers': [
        {'id': 'a', 'hasGps': false},
      ],
    });
    expect(data.summary.totalPendingAmount, 451250);
    expect(data.summary.frequencyCounts['daily'], 7);
    expect(data.summary.collectionProgressPct, 40);
    expect(data.customers.single['hasGps'], false);
  });
  for (final lang in AppLang.values) {
    testWidgets('map controls fit $lang and expose every view', (tester) async {
      tester.view.physicalSize = const Size(320, 700);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      AppColors.isDark = lang.index.isOdd;
      addTearDown(() => AppColors.isDark = false);
      String label(String key) => kStrings[key]![lang.code]!;
      var view = 'map';
      var live = true;
      var agents = false;
      var filter = const RouteMapFilter();
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            backgroundColor: AppColors.background,
            body: StatefulBuilder(
              builder: (context, setState) => MediaQuery(
                data: MediaQuery.of(context)
                    .copyWith(textScaler: TextScaler.linear(1.3)),
                child: FleetOverview(
                  data: const RouteMapData(
                    summary: RouteMapSummary(
                      totalAgents: 5,
                      onlineAgents: 3,
                      totalCollected: 82500,
                      totalPendingAmount: 451250,
                      totalOverdueAmount: 12000,
                      totalCustomersCount: 20,
                      totalCustomersCollected: 8,
                      totalCustomersPending: 12,
                      totalCustomersOverdue: 3,
                      collectionProgressPct: 40,
                    ),
                  ),
                  fmt: NumberFormat.currency(
                    locale: 'en_IN',
                    symbol: '₹',
                    decimalDigits: 0,
                  ),
                  label: label,
                  view: view,
                  filter: filter,
                  live: live,
                  onView: (next) => setState(() => view = next),
                  onFilter: () => setState(
                    () => filter = filter.copyWith(frequency: 'daily'),
                  ),
                  onReset: () =>
                      setState(() => filter = const RouteMapFilter()),
                  onLive: () => setState(() => live = !live),
                  onAgents: () => agents = true,
                ),
              ),
            ),
          ),
        ),
      );
      expect(tester.takeException(), isNull);
      expect(find.text('₹4,51,250'), findsOneWidget);
      for (final key in ['nav.customers', 'set.routes', 'fleet.map']) {
        await tester.tap(find.text(label(key)));
        await tester.pumpAndSettle();
        expect(
          view,
          {
            'nav.customers': 'customers',
            'set.routes': 'routes',
            'fleet.map': 'map',
          }[key],
        );
      }
      await tester.tap(find.byIcon(Icons.support_agent_rounded));
      expect(agents, true);
      await tester.tap(find.byIcon(Icons.sensors_rounded));
      await tester.pumpAndSettle();
      expect(live, false);
      await tester.tap(find.byIcon(Icons.tune_rounded));
      await tester.pumpAndSettle();
      expect(find.textContaining(label('plan.daily')), findsOneWidget);
      await tester.tap(find.text(label('fleet.reset')));
      await tester.pumpAndSettle();
      expect(filter, const RouteMapFilter());
      await tester.tap(find.byIcon(Icons.keyboard_arrow_up_rounded));
      await tester.pumpAndSettle();
      expect(find.text('₹4,51,250'), findsNothing);
      expect(tester.takeException(), isNull);
    });
  }
}
