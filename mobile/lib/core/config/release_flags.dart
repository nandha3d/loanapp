/// Selects the staff-only, consumption-only Google Play app entry point.
library;

import 'package:flutter/foundation.dart';

/// Local debug preview without the Chit Firebase client.
const bool kChitPreview =
    kDebugMode && bool.fromEnvironment('CHIT_LOCAL_PREVIEW') && kChitApp;
const bool kChitApp = bool.fromEnvironment('CHIT_APP');

const bool kPlayRelease = bool.fromEnvironment('PLAY_RELEASE');

/// Internal debug entry point for a separately configured staging backend.
const bool kPlayStaffInternal =
    kDebugMode && bool.fromEnvironment('PLAY_STAFF_INTERNAL');
