# ZoloFund Chits for Android

Build from the mobile directory with `flutter build apk -t lib/main_chits.dart --dart-define=CHIT_APP=true`. Use `appbundle` in place of `apk` for an Android App Bundle.

Register `com.zolofund.chits` in the existing Firebase project. Download its Firebase Android configuration and merge the matching client entry into the locally supplied `android/app/google-services.json`. Register the Chit upload and app signing certificate fingerprints in Firebase before testing Google Sign-In.

The lending build uses `com.zolofund.app` and the default Flutter entry point.

For a local debug preview without Firebase, add --debug --dart-define=CHIT_LOCAL_PREVIEW=true to the APK command. Test Google Sign-In and push delivery with the registered build.
