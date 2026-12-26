import 'package:flutter_test/flutter_test.dart';
import 'package:zolofund/features/dashboard/activity_dates.dart';
import 'package:zolofund/data/models/dashboard_summary.dart';

void main() {
  test('7 and 30 days include today exactly once, with an exclusive IST end',
      () {
    final today = ActivityDates.day(DateTime.parse('2026-12-24T18:30:00Z'));
    expect(today, DateTime.utc(2026, 12, 25));
    for (final days in [7, 30]) {
      final first = ActivityDates.first(today, days);
      final range = ActivityDates.window(first, today);
      expect(range.to.difference(range.from).inDays, days);
      expect(range.to, DateTime.parse('2026-12-25T18:30Z'));
      if (days == 7) expect(range.from, DateTime.parse('2026-12-18T18:30Z'));
    }
  });

  test('custom single and multiple days include the entire final day', () {
    final end = DateTime(2027, 1, 1);
    expect(ActivityDates.window(end, end).from,
        DateTime.parse('2026-12-31T18:30Z'));
    final window = ActivityDates.window(DateTime(2026, 12, 30), end);
    expect(window.to, DateTime.parse('2027-01-01T18:30Z'));
    expect(window.to.difference(window.from).inDays, 3);
  });

  test('sections keep newest first and split exactly at IST midnight', () {
    final items = [
      '2026-12-25T00:00Z',
      '2026-12-24T18:30Z',
      '2026-12-24T18:29:59.999Z'
    ];
    final groups = ActivityDates.sections(items, DateTime.parse);
    expect(
        groups.keys, [DateTime.utc(2026, 12, 25), DateTime.utc(2026, 12, 24)]);
    expect(groups.values.first, items.take(2));
    expect(groups.values.last, [items.last]);
  });

  test('backfilled loan retains its start date separately from creation', () {
    final loan = TodayNewLoanItem.fromJson({
      'createdAt': '2026-12-25T05:31:40Z',
      'startDate': '2026-05-18T00:00:00Z'
    });
    expect(ActivityDates.day(loan.startDate!), DateTime.utc(2026, 5, 18));
    expect(ActivityDates.day(loan.createdAt), DateTime.utc(2026, 12, 25));
  });
}
