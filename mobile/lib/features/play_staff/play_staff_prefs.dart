import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:path_provider/path_provider.dart';
import 'package:zolofund/core/l10n/app_strings.dart';

class PlayStaffUiPrefs {
  const PlayStaffUiPrefs({
    this.languageCode,
    this.themeMode,
  });

  final String? languageCode;
  final ThemeMode? themeMode;
}

abstract interface class PlayStaffPrefsStore {
  Future<PlayStaffUiPrefs> load();
  Future<void> save({
    required AppLang language,
    required ThemeMode themeMode,
  });
}

class FilePlayStaffPrefsStore implements PlayStaffPrefsStore {
  const FilePlayStaffPrefsStore();

  static const _fileName = 'play_staff_ui_prefs.json';

  Future<File?> _file() async {
    try {
      final dir = await getApplicationSupportDirectory();
      return File('${dir.path}${Platform.pathSeparator}$_fileName');
    } on Object {
      return null;
    }
  }

  @override
  Future<PlayStaffUiPrefs> load() async {
    try {
      final file = await _file();
      if (file == null || !await file.exists()) {
        return const PlayStaffUiPrefs();
      }
      final raw = jsonDecode(await file.readAsString());
      if (raw is! Map<String, dynamic>) {
        return const PlayStaffUiPrefs();
      }
      final lang = raw['language'] as String?;
      final theme = switch (raw['themeMode']) {
        'dark' => ThemeMode.dark,
        'light' => ThemeMode.light,
        'system' => ThemeMode.system,
        _ => null,
      };
      return PlayStaffUiPrefs(languageCode: lang, themeMode: theme);
    } on Object {
      return const PlayStaffUiPrefs();
    }
  }

  @override
  Future<void> save({
    required AppLang language,
    required ThemeMode themeMode,
  }) async {
    try {
      final file = await _file();
      if (file == null) return;
      final modeName = switch (themeMode) {
        ThemeMode.dark => 'dark',
        ThemeMode.light => 'light',
        ThemeMode.system => 'system',
      };
      await file.writeAsString(
        jsonEncode({
          'language': language.code,
          'themeMode': modeName,
        }),
      );
    } on Object {
      // Non-sensitive UI preference storage should never block app use.
    }
  }
}
