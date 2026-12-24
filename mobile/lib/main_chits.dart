import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hive_flutter/hive_flutter.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';

import 'package:zolofund/app.dart';
import 'package:zolofund/core/config/release_flags.dart';
import 'package:zolofund/core/notifications/notification_action_service.dart';

// Standalone Chit Funds entrypoint.
// Build with:
//   flutter build apk -t lib/main_chits.dart --dart-define=CHIT_APP=true
//   flutter build appbundle -t lib/main_chits.dart --dart-define=CHIT_APP=true

@pragma('vm:entry-point')
Future<void> _firebaseBackgroundHandler(RemoteMessage message) async {
  try {
    await Firebase.initializeApp();
    await NotificationActionService.instance
        .showBackgroundNotification(message);
  } catch (e) {
    debugPrint('[FCM][Chits] Background handler error: $e');
  }
}

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  PaintingBinding.instance.imageCache.maximumSizeBytes = 40 << 20;
  PaintingBinding.instance.imageCache.maximumSize = 80;
  await SystemChrome.setPreferredOrientations([
    DeviceOrientation.portraitUp,
    DeviceOrientation.portraitDown,
  ]);
  if (!kChitApp) {
    throw StateError('Build main_chits.dart with --dart-define=CHIT_APP=true');
  }
  await Hive.initFlutter();
  try {
    await Future.wait([
      Hive.openBox<dynamic>('dashboard_cache'),
      Hive.openBox<dynamic>('collection_cache'),
    ]);
  } catch (e) {
    debugPrint('[Hive][Chits] Cache box pre-open note: $e');
  }
  if (!kChitPreview)
    try {
      await Firebase.initializeApp();
      FirebaseMessaging.onBackgroundMessage(_firebaseBackgroundHandler);
    } catch (e) {
      debugPrint('[Chits] Firebase init failed: $e');
    }
  try {
    await NotificationActionService.instance.initialize();
  } catch (e) {
    debugPrint('[Chits] NotificationActionService init failed: $e');
  }
  runApp(const ProviderScope(child: App()));
}
