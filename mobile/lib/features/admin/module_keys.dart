import 'dart:convert';

List<String> moduleKeys(Object? raw) {
  Object? value = raw;
  if (value is String) {
    try {
      value = jsonDecode(value);
    } catch (_) {
      value = value.toString().split(',');
    }
  }
  if (value is! List) return const [];
  return value
      .map((dynamic e) => '$e'.trim())
      .where((e) => e.isNotEmpty)
      .toList();
}
