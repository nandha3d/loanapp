import 'package:zolofund/core/theme/app_theme.dart';
import 'package:intl/intl.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:zolofund/data/models/dashboard_summary.dart';
import 'package:zolofund/core/l10n/app_strings.dart';
import 'package:zolofund/features/dashboard/widgets/secured_overview.dart';
import 'package:zolofund/shared/widgets/finance_surfaces.dart';

void main() {
  for (final auto in [true, false]) {
    testWidgets(
        '${auto ? "Auto" : "Gold"} renders API metrics and routes at compact and expanded widths',
        (tester) async {
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetDevicePixelRatio);
      addTearDown(tester.view.resetPhysicalSize);
      final data = DashboardSummary.fromJson({
        'todayCollected': 82350,
        'todayExpected': 125000,
        'activeLoans': 214,
        'overdueLoans': 13
      });
      final actions = [
        (Icons.add_circle_outline, 'title.new_loan', '/loans/new'),
        (Icons.folder_open_outlined, 'title.loans', '/loans'),
        (Icons.people_outline, 'title.customers', '/customers'),
        (Icons.payments_outlined, 'coll.title', '/collection'),
        if (auto)
          (Icons.directions_car_outlined, 'title.vehicles', '/vehicles'),
        if (auto)
          (
            Icons.storefront_outlined,
            'enterprise.autoOffice',
            '/vehicles/office'
          ),
        if (!auto) (Icons.tune_outlined, 'gold.master.title', '/gold-settings'),
        if (!auto)
          (Icons.assessment_outlined, 'gold.pledge_report', '/gold-reports'),
      ];
      final opened = <String>[];
      for (final (width, scale, lang) in [
        (390.0, 1.0, 'en'),
        (320.0, 1.6, 'ta'),
        (720.0, 1.0, 'hi'),
        (360.0, 1.0, 'te'),
        (360.0, 1.0, 'kn'),
        (360.0, 1.0, 'ml')
      ]) {
        tester.view.physicalSize = Size(width, 820);
        String label(String key) => kStrings[key]![lang]!;
        await tester.pumpWidget(MaterialApp(
            theme: lang == 'hi'
                ? AppTheme.dark(useSystemFonts: true)
                : AppTheme.light(useSystemFonts: true),
            home: Scaffold(
                body: MediaQuery(
                    data: MediaQueryData(textScaler: TextScaler.linear(scale)),
                    child:
                        ListView(padding: const EdgeInsets.all(16), children: [
                      SecuredOverview(
                          auto: auto,
                          portfolio: AsyncData(data),
                          actions: actions,
                          label: label,
                          money: NumberFormat.currency(
                                  locale: 'en_IN',
                                  symbol: '₹',
                                  decimalDigits: 0)
                              .format,
                          retry: () {},
                          open: opened.add),
                      if (lang != 'en')
                        FinanceMetrics(items: [
                          (label('gold.interest_due'), '123456789'),
                          (label('gold.redemption'), '788899')
                        ])
                    ])))));
        await tester.pumpAndSettle();
        expect(find.text('₹82,350'), findsOneWidget);
        expect(find.textContaining('₹1,25,000'), findsOneWidget);
        expect(find.text('214'), findsOneWidget);
        expect(find.text('13'), findsOneWidget);
        expect(tester.takeException(), isNull);
        if (lang == 'en') {
          for (final action in actions) {
            final target = find.text(label(action.$2));
            await tester.ensureVisible(target);
            await tester.pumpAndSettle();
            await tester.tap(target);
            await tester.pumpAndSettle();
            expect(opened.last, action.$3);
          }
        }
      }
    });
  }
}
