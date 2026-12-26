import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

/// Bundled for offline use. The web module registry imports the same file.
class ModuleColors {
  ModuleColors._();

  static final _colors = <String, ({Color primary, Color dark, Color light})>{};

  static Future<void> load() async {
    final source = await rootBundle.loadString('assets/module-colors.json');
    final entries = jsonDecode(source) as Map<String, dynamic>;
    for (final entry in entries.entries) {
      Color read(String key) => Color(0xff000000 |
          int.parse((entry.value[key] as String).substring(1), radix: 16));
      _colors[entry.key] = (
        primary: read('primaryColor'),
        dark: read('primaryDark'),
        light: read('primaryLight'),
      );
    }
  }

  static ({Color primary, Color dark, Color light})? forModule(String? key) =>
      _colors[key];
}
