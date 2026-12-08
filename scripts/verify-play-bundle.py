"""Verify the signed Play artifact and retain the evidence for release review."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory
from xml.etree import ElementTree
from zipfile import ZipFile


PACKAGE_ID = "com.zolofund.app"
ANDROID = "{http://schemas.android.com/apk/res/android}"
PERMISSIONS = {
    "android.permission.INTERNET",
    "android.permission.ACCESS_NETWORK_STATE",
    "android.permission.WAKE_LOCK",
    "android.permission.VIBRATE",
    f"{PACKAGE_ID}.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION",
}
FULL_APP_PERMISSIONS = PERMISSIONS | {
    "android.permission.CAMERA",
    "android.permission.ACCESS_FINE_LOCATION",
    "android.permission.ACCESS_COARSE_LOCATION",
    "android.permission.ACCESS_BACKGROUND_LOCATION",
    "android.permission.POST_NOTIFICATIONS",
    "android.permission.USE_BIOMETRIC",
    "android.permission.USE_FINGERPRINT",
    "android.permission.RECORD_AUDIO",
    "android.permission.READ_CONTACTS",
    "android.permission.READ_MEDIA_IMAGES",
    "android.permission.READ_EXTERNAL_STORAGE",
    "android.permission.WRITE_EXTERNAL_STORAGE",
    "android.permission.RECEIVE_BOOT_COMPLETED",
    "android.permission.FOREGROUND_SERVICE",
    "android.permission.READ_BASIC_PHONE_STATE",
    "android.permission.NFC",
    "com.google.android.c2dm.permission.RECEIVE",
    "com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE",
    "com.google.android.gms.permission.AD_ID",
}
EXPORTED = {
    f"{PACKAGE_ID}.MainActivity",
    "com.google.android.gms.auth.api.signin.RevocationBoundService",
    "androidx.profileinstaller.ProfileInstallReceiver",
}


def require(condition, reason):
    if not condition:
        raise SystemExit(reason)


def command(*args):
    return subprocess.check_output(args, text=True, stderr=subprocess.STDOUT)


def verify_manifest(path, *, base, version_code, full_app=False):
    manifest = ElementTree.parse(path).getroot()
    require(manifest.get("package") == PACKAGE_ID, f"Unexpected package in {path.name}")
    allowed_perms = FULL_APP_PERMISSIONS if full_app else PERMISSIONS
    unexpected = {
        item.get(ANDROID + "name") for item in manifest
        if item.tag.startswith("uses-permission")
    } - allowed_perms
    require(not unexpected, f"Unreviewed permissions in {path.name}: {unexpected}")

    app = manifest.find("application")
    require(app is not None, f"Missing application in {path.name}")
    if base:
        sdk = manifest.find("uses-sdk")
        require(sdk is not None and sdk.get(ANDROID + "targetSdkVersion") == "36",
                "Unexpected target SDK")
        require(manifest.get(ANDROID + "versionCode") == str(version_code),
                "Version code mismatch")
        require(app.get(ANDROID + "usesCleartextTraffic") == "false", "Cleartext must be disabled")
        require(app.get(ANDROID + "allowBackup") == "false", "Backup must be disabled")
    require(app.get(ANDROID + "debuggable") in (None, "false"), "Debuggable bundle")
    require(app.get(ANDROID + "networkSecurityConfig") is None, "Unreviewed network security config")

    for tag in ("activity", "activity-alias", "service", "receiver", "provider"):
        for element in app.findall(tag):
            name = element.get(ANDROID + "name", "")
            if name.startswith("."):
                name = PACKAGE_ID + name
            exported = element.get(ANDROID + "exported")
            requires_explicit_export = element.find("intent-filter") is not None or tag == "provider"
            require(exported == "false" or not requires_explicit_export or exported == "true",
                    f"Missing export declaration: {name}")
            if not full_app:
                require(exported != "true" or name in EXPORTED, f"Unreviewed exported component: {name}")
                require("location" not in element.get(ANDROID + "foregroundServiceType", ""),
                        f"Location service: {name}")


def verify_native_libraries(bundle, scratch):
    library = re.compile(r"[^/]+/lib/([^/]+)/([^/]+\.so)$")
    abis = {}
    evidence = {}
    for path in bundle.namelist():
        match = library.fullmatch(path)
        if not match:
            continue
        abi, name = match.groups()
        abis.setdefault(abi, set()).add(name)
        if abi not in ("arm64-v8a", "x86_64"):
            continue
        local = scratch / "current.so"
        local.write_bytes(bundle.read(path))
        segments = command("readelf", "-lW", str(local)).splitlines()
        alignments = [int(line.split()[-1], 16) for line in segments if line.lstrip().startswith("LOAD ")]
        require(alignments and all(value >= 16384 for value in alignments),
                f"ELF segment below 16 KB alignment: {path}")
        evidence[path] = alignments
    require("arm64-v8a" in abis, "Missing ARM64 native libraries")
    require(set(abis) <= {"arm64-v8a", "armeabi-v7a", "x86_64", "x86"}, "Unreviewed ABIs")
    require("x86" not in abis or "x86_64" in abis, "Missing x86-64 counterpart")
    for abi, files in abis.items():
        require({"libapp.so", "libflutter.so"} <= files, f"Incomplete Flutter libraries for {abi}")
    return evidence


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("aab", type=Path)
    parser.add_argument("--bundletool", required=True)
    parser.add_argument("--zipalign", required=True)
    parser.add_argument("--version-code", required=True, type=int)
    parser.add_argument("--evidence-dir", required=True, type=Path)
    parser.add_argument("--full-app", action="store_true")
    args = parser.parse_args()
    args.evidence_dir.mkdir(parents=True, exist_ok=True)
    tool = ("java", "-jar", args.bundletool)
    aab = args.aab.resolve()
    bundle_flag = f"--bundle={aab}"

    signature = command("jarsigner", "-J-Duser.language=en", "-verify", str(aab))
    require("jar verified." in signature.lower(), "AAB is unsigned or signature verification failed")
    certificates = command("keytool", "-J-Duser.language=en", "-printcert", "-jarfile", str(aab))
    fingerprints = re.findall(r"SHA256:\s*([0-9A-F:]+)", certificates, re.IGNORECASE)
    expected = os.environ["PLAY_UPLOAD_CERT_SHA256"].replace(":", "").lower()
    require(len(fingerprints) == 1 and fingerprints[0].replace(":", "").lower() == expected,
            "Unexpected AAB signing certificate")
    require("CN=Android Debug" not in certificates, "Debug certificate in AAB")
    command(*tool, "validate", bundle_flag)
    config = command(*tool, "dump", "config", bundle_flag)
    require("PAGE_ALIGNMENT_16K" in config, "AAB lacks 16 KB APK alignment metadata")
    (args.evidence_dir / "bundle-config.txt").write_text(config, encoding="utf-8")

    with TemporaryDirectory() as directory, ZipFile(aab) as bundle:
        scratch = Path(directory)
        modules = {
            name.split("/", 1)[0] for name in bundle.namelist()
            if re.fullmatch(r"[A-Za-z0-9_-]+/manifest/AndroidManifest\.xml", name)
        }
        require("base" in modules, "Missing base bundle module")
        for module in sorted(modules):
            path = args.evidence_dir / f"manifest-{module}.xml"
            path.write_text(command(*tool, "dump", "manifest", bundle_flag, f"--module={module}"),
                            encoding="utf-8")
            verify_manifest(path, base=module == "base", version_code=args.version_code, full_app=args.full_app)
        alignment = verify_native_libraries(bundle, scratch)
        apk_set = scratch / "validation.apks"
        command(*tool, "build-apks", bundle_flag, f"--output={apk_set}", "--mode=universal")
        with ZipFile(apk_set) as generated:
            apk = generated.extract("universal.apk", scratch)
        command(args.zipalign, "-c", "-P", "16", "-v", "4", apk)

    policy = json.loads(Path("config/play-staff-policy.json").read_text(encoding="utf-8"))
    with aab.open("rb") as artifact:
        checksum = hashlib.file_digest(artifact, "sha256").hexdigest()
    evidence = {
        "gitSha": command("git", "rev-parse", "HEAD").strip(),
        "versionCode": args.version_code,
        "package": PACKAGE_ID,
        "targetSdk": 36,
        "policyVersion": policy["version"],
        "approvalEvidence": policy["approvalEvidence"],
        "aabSha256": checksum,
        "uploadCertSha256": expected,
        "elfLoadAlignments": alignment,
    }
    (args.evidence_dir / "release.json").write_text(json.dumps(evidence, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
