/// Selects the staff-only, consumption-only Google Play app entry point.
library;

import 'package:flutter/foundation.dart';

/// True only for the Google Play build.
const bool kPlayRelease = bool.fromEnvironment('PLAY_RELEASE');

/// Internal debug entry point for a separately configured staging backend.
const bool kPlayStaffInternal =
    kDebugMode && bool.fromEnvironment('PLAY_STAFF_INTERNAL');
