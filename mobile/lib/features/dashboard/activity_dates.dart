/// Calendar arithmetic for the dashboard's IST business day (lib/businessTime.ts).
/// Calendar keys are UTC-midnight placeholders, not instants for API requests.
abstract final class ActivityDates {
  static const offset = Duration(hours: 5, minutes: 30);
  static DateTime clock(DateTime instant) => instant.toUtc().add(offset);
  static DateTime calendar(DateTime day) =>
      DateTime.utc(day.year, day.month, day.day);
  static DateTime day(DateTime instant) => calendar(clock(instant));

  static DateTime first(DateTime last, int count) =>
      calendar(last).subtract(Duration(days: count - 1));

  static ({DateTime from, DateTime to}) window(DateTime first, DateTime last) =>
      (
        from: calendar(first).subtract(offset),
        to: calendar(last).add(const Duration(days: 1)).subtract(offset)
      );

  static Map<DateTime, List<T>> sections<T>(
      Iterable<T> sorted, DateTime Function(T) time) {
    final groups = <DateTime, List<T>>{};
    for (final item in sorted) {
      (groups[day(time(item))] ??= []).add(item);
    }
    return groups;
  }
}
