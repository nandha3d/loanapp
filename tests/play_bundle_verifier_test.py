from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from xml.etree import ElementTree


ROOT = Path(__file__).resolve().parents[1]
sys.dont_write_bytecode = True
SPEC = spec_from_file_location("verify_bundle", ROOT / "scripts/verify-play-bundle.py")
VERIFIER = module_from_spec(SPEC)
SPEC.loader.exec_module(VERIFIER)

MANIFEST = """<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="com.zolofund.app" android:versionCode="77">
  <uses-sdk android:targetSdkVersion="36" />
  <uses-permission android:name="android.permission.INTERNET" />
  <application android:usesCleartextTraffic="false" android:allowBackup="false">
    <activity android:name=".MainActivity" android:exported="true" />
  </application>
</manifest>
"""


class PlayBundleVerifierTest(unittest.TestCase):
    def verify(self, markup, *, base=True, full_app=False):
        with TemporaryDirectory() as scratch:
            manifest = Path(scratch) / "manifest.xml"
            manifest.write_text(markup, encoding="utf-8")
            VERIFIER.verify_manifest(manifest, base=base, version_code=77, full_app=full_app)

    def test_reviewed_manifest_passes(self):
        self.verify(MANIFEST)

    def test_unapproved_sdk_permission_in_feature_module_fails(self):
        mutation = MANIFEST.replace(
            '<uses-permission android:name="android.permission.INTERNET" />',
            '<uses-permission-sdk-23 android:name="android.permission.READ_CONTACTS" />',
        )
        with self.assertRaisesRegex(SystemExit, "Unreviewed permissions"):
            self.verify(mutation, base=False)

    def test_improper_network_backup_and_export_modes_fail(self):
        for field, expected in [
            ("usesCleartextTraffic", "Cleartext"),
            ("allowBackup", "Backup"),
        ]:
            with self.assertRaisesRegex(SystemExit, expected):
                self.verify(MANIFEST.replace(f'{field}="false"', f'{field}="true"'))
        with self.assertRaisesRegex(SystemExit, "Unreviewed exported component"):
            self.verify(MANIFEST.replace(".MainActivity", ".PrivateActivity"))

    def test_overlay_removes_legacy_sensitive_permissions(self):
        overlay = ElementTree.parse(ROOT / "mobile/android/app/src/play/AndroidManifest.xml").getroot()
        tools_node = "{http://schemas.android.com/tools}node"
        removed = {
            item.get(VERIFIER.ANDROID + "name")
            for item in overlay.findall("uses-permission")
            if item.get(tools_node) == "remove"
        }
        self.assertTrue({
            "android.permission.ACCESS_BACKGROUND_LOCATION",
            "android.permission.ACCESS_FINE_LOCATION",
            "android.permission.ACCESS_COARSE_LOCATION",
            "android.permission.READ_CONTACTS",
            "android.permission.READ_MEDIA_IMAGES",
            "android.permission.READ_MEDIA_VIDEO",
            "android.permission.CAMERA",
            "android.permission.RECORD_AUDIO",
        } <= removed)

    def test_playstore_overlay_strips_non_gps_prohibited_permissions_but_keeps_gps(self):
        overlay = ElementTree.parse(
            ROOT / "mobile/android/app/src/playstore/AndroidManifest.xml"
        ).getroot()
        tools_node = "{http://schemas.android.com/tools}node"
        removed = {
            item.get(VERIFIER.ANDROID + "name")
            for item in overlay
            if item.tag.startswith("uses-permission") and item.get(tools_node) == "remove"
        }
        self.assertTrue({
            "android.permission.READ_CONTACTS",
            "android.permission.WRITE_CONTACTS",
            "android.permission.READ_EXTERNAL_STORAGE",
            "android.permission.WRITE_EXTERNAL_STORAGE",
            "android.permission.READ_MEDIA_IMAGES",
            "android.permission.READ_MEDIA_VIDEO",
            "android.permission.READ_MEDIA_VISUAL_USER_SELECTED",
            "android.permission.READ_PHONE_NUMBERS",
            "android.permission.QUERY_ALL_PACKAGES",
        } <= removed)
        self.assertFalse({
            "android.permission.ACCESS_FINE_LOCATION",
            "android.permission.ACCESS_COARSE_LOCATION",
            "android.permission.ACCESS_BACKGROUND_LOCATION",
        } & removed)

    def test_full_app_bundle_verifier_rejects_prohibited_loans_permissions(self):
        for perm in (
            "android.permission.READ_CONTACTS",
            "android.permission.READ_EXTERNAL_STORAGE",
            "android.permission.WRITE_EXTERNAL_STORAGE",
            "android.permission.READ_MEDIA_IMAGES",
            "android.permission.READ_PHONE_NUMBERS",
            "android.permission.QUERY_ALL_PACKAGES",
        ):
            mutation = MANIFEST.replace(
                '<uses-permission android:name="android.permission.INTERNET" />',
                f'<uses-permission android:name="{perm}" />',
            )
            with self.assertRaisesRegex(SystemExit, "Unreviewed permissions"):
                self.verify(mutation, base=True, full_app=True)

    def test_full_app_bundle_verifier_allows_staff_gps(self):
        gps_manifest = MANIFEST.replace(
            '<uses-permission android:name="android.permission.INTERNET" />',
            '<uses-permission android:name="android.permission.INTERNET" />\n'
            '  <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />\n'
            '  <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />\n'
            '  <uses-permission android:name="android.permission.ACCESS_BACKGROUND_LOCATION" />',
        )
        self.verify(gps_manifest, base=True, full_app=True)


if __name__ == "__main__":
    unittest.main()
