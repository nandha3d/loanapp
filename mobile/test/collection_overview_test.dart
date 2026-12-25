import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/intl.dart';
import 'package:zolofund/core/l10n/app_strings.dart';
import 'package:zolofund/core/theme/app_colors.dart';
import 'package:zolofund/data/models/dashboard_summary.dart';
import 'package:zolofund/features/dashboard/widgets/collection_overview.dart';

void main() {
  for (final lang in AppLang.values) {
    testWidgets('collection overview fits $lang and routes actions',
        (tester) async {
      tester.view.physicalSize = const Size(320, 1000);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      AppColors.isDark = lang.index.isOdd;
      addTearDown(() => AppColors.isDark = false);
      String label(String key) => kStrings[key]![lang.code]!;
      int tab = 0;
      String freq = 'all';
      int actions = 0;
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            backgroundColor: AppColors.background,
            body: StatefulBuilder(
              builder: (context, setState) => MediaQuery(
                data: MediaQuery.of(context)
                    .copyWith(textScaler: TextScaler.linear(1.3)),
                child: SingleChildScrollView(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    children: [
                      CollectionOverview(
                        today: const StatusSubMetrics(
                          expected: 125000,
                          collected: 82500,
                          remaining: 42500,
                          pct: 66,
                          loanCount: 42,
                        ),
                        overdue: const OverdueStatusSubMetrics(
                          pct: 17,
                          totalOverdue: 123456789,
                        ),
                        fmt: NumberFormat.currency(
                          locale: 'en_IN',
                          symbol: '₹',
                          decimalDigits: 0,
                        ),
                        label: label,
                        tab: tab,
                        frequency: freq,
                        onTab: (value, {required reset}) => setState(() {
                          tab = value;
                          if (reset) freq = 'all';
                        }),
                        onFrequency: (value) => setState(() => freq = value),
                      ),
                      Align(
                        alignment: Alignment.centerLeft,
                        child: Text(
                          label('dash.up_next'),
                          style: const TextStyle(
                            fontWeight: FontWeight.bold,
                            fontSize: 18,
                          ),
                        ),
                      ),
                      const SizedBox(height: 12),
                      CollectionStop(
                        avatar: CircleAvatar(
                          backgroundColor: AppColors.accentSoft,
                          child: Text(
                            'K',
                            style: TextStyle(
                              color: AppColors.accent,
                            ),
                          ),
                        ),
                        name: 'Kumar',
                        details: '5:30 AM · DL00001 · Erode',
                        amount: '₹9,500',
                        today: '₹100',
                        overdue: '₹9,400',
                        label: label,
                        onCollect: () => actions++,
                        onDirections: () => actions++,
                        onMessage: () => actions++,
                        onCall: () => actions++,
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      );
      expect(tester.takeException(), isNull);
      expect(find.text('66%'), findsOneWidget);
      await tester.ensureVisible(find.text(label('plan.daily')));
      await tester.pumpAndSettle();
      await tester.tap(find.text(label('plan.daily')));
      await tester.pumpAndSettle();
      expect(freq, 'daily');
      await tester.fling(find.text('66%'), const Offset(-190, 0), 750);
      await tester.pumpAndSettle();
      expect(find.text('17%'), findsOneWidget);
      expect(freq, 'daily');
      await tester.tap(find.text(label('dash.today_collected')));
      await tester.pumpAndSettle();
      expect(freq, 'all');
      for (final icon in [
        Icons.payments_outlined,
        Icons.near_me_outlined,
        Icons.chat_bubble_outline_rounded,
        Icons.call_outlined,
      ]) {
        await tester.ensureVisible(find.byIcon(icon));
        await tester.pumpAndSettle();
        await tester.tap(find.byIcon(icon));
      }
      expect(actions, 4);
      expect(tester.takeException(), isNull);
    });
  }
}
