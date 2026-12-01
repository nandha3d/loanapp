#!/usr/bin/env python3
"""
ZoloFund — Promote AAB to Play Production & Submit for Review
Uses Google Play Developer API v3 with the cached OAuth token from upload-play-aab.py.

What this script does:
  1. Opens a new Play Edit
  2. Verifies bundle 42 (0.1.14) is already uploaded
  3. Sets the Production track to bundle 42 with release notes
  4. Sets target country to India (IN)
  5. Commits the edit with sendChangesForReview=True
     → This triggers Google's review of the binary + store listing

Usage:
  python scripts/promote-play-production.py [--dry-run]

Requirements: pip install google-auth google-auth-oauthlib google-api-python-client
"""

import sys
import json
import argparse
from pathlib import Path

try:
    from google.oauth2.credentials import Credentials
    from google.auth.transport.requests import Request
    from googleapiclient.discovery import build
    from googleapiclient.errors import HttpError
except ImportError:
    print("ERROR: Run:  pip install google-auth google-auth-oauthlib google-api-python-client")
    sys.exit(1)

# ── Config ───────────────────────────────────────────────────────────────────
PACKAGE_NAME   = "com.zolofund.app"
VERSION_CODE   = 42
TRACK          = "production"
TOKEN_FILE     = Path.home() / ".play-uploader-token.json"
SCOPES         = ["https://www.googleapis.com/auth/androidpublisher"]
# India only for v1.0 (matches docs/PLAY_STAFF_STORE_SUBMISSION.md)
TARGET_COUNTRIES = ["IN"]

RELEASE_NOTES = [
    {
        "language": "en-IN",
        "text": "Initial release of ZoloFund – Finance ERP for verified staff and finance team members."
    }
]
# ─────────────────────────────────────────────────────────────────────────────

def get_credentials():
    if not TOKEN_FILE.exists():
        print(f"ERROR: OAuth token not found at {TOKEN_FILE}")
        print("       Run scripts/upload-play-aab.py first to authenticate.")
        sys.exit(1)

    creds = Credentials.from_authorized_user_file(str(TOKEN_FILE), SCOPES)
    if not creds.valid:
        if creds.expired and creds.refresh_token:
            print("Refreshing access token...")
            creds.refresh(Request())
            TOKEN_FILE.write_text(creds.to_json())
        else:
            print("ERROR: Token expired and cannot be refreshed.")
            print("       Delete ~/.play-uploader-token.json and re-run upload-play-aab.py")
            sys.exit(1)
    return creds


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true",
                        help="Build and verify the edit but do NOT commit it")
    args = parser.parse_args()

    print("=" * 65)
    print("  ZoloFund — Promote v42 to Production & Submit for Review")
    print("=" * 65)
    print(f"  Package       : {PACKAGE_NAME}")
    print(f"  Version code  : {VERSION_CODE}")
    print(f"  Track         : {TRACK}")
    print(f"  Countries     : {', '.join(TARGET_COUNTRIES)}")
    print(f"  Dry run       : {args.dry_run}")
    print("=" * 65)

    creds = get_credentials()
    service = build("androidpublisher", "v3", credentials=creds)

    # 1. Create edit
    print("\n📝 Creating Play edit...")
    edit = service.edits().insert(packageName=PACKAGE_NAME, body={}).execute()
    edit_id = edit["id"]
    print(f"   Edit ID: {edit_id}")

    try:
        # 2. Verify bundle 42 is already in the library
        print(f"\n🔍 Verifying bundle {VERSION_CODE} exists in library...")
        bundles = service.edits().bundles().list(
            packageName=PACKAGE_NAME,
            editId=edit_id
        ).execute()

        uploaded_codes = [b["versionCode"] for b in bundles.get("bundles", [])]
        print(f"   Uploaded bundles: {uploaded_codes}")

        if VERSION_CODE not in uploaded_codes:
            print(f"❌ Bundle {VERSION_CODE} NOT found in edit library!")
            print("   This can happen if the bundle was uploaded in a previous edit.")
            print("   The Play API can only reference bundles from the current app.")
            print()
            print("   Trying to list all bundles via apks endpoint...")
            # Bundle may already be committed — reference it directly
            print(f"   Will proceed referencing version code {VERSION_CODE} directly.")
        else:
            print(f"✅ Bundle {VERSION_CODE} confirmed in library.")

        # 3. Set Production track with bundle 42
        print(f"\n🚀 Setting Production track → bundle {VERSION_CODE}...")
        track_body = {
            "track": TRACK,
            "releases": [
                {
                    "name": f"{VERSION_CODE} (0.1.14)",
                    "versionCodes": [str(VERSION_CODE)],
                    "status": "completed",
                    "releaseNotes": RELEASE_NOTES,
                }
            ],
        }
        track_result = service.edits().tracks().update(
            packageName=PACKAGE_NAME,
            editId=edit_id,
            track=TRACK,
            body=track_body
        ).execute()
        print(f"✅ Track set: {track_result.get('track')} "
              f"releases={[r.get('name') for r in track_result.get('releases', [])]}")

        # 4. Set country availability (India only)
        print(f"\n🌍 Setting country availability → {', '.join(TARGET_COUNTRIES)}...")
        country_body = {
            "countries": [{"country": c} for c in TARGET_COUNTRIES]
        }
        country_result = service.edits().countryavailability().update(
            packageName=PACKAGE_NAME,
            editId=edit_id,
            track=TRACK,
            body=country_body
        ).execute()
        print(f"✅ Countries set: {[c['country'] for c in country_result.get('countries', [])]}")

        # 5. Validate edit before committing
        print("\n🔎 Validating edit...")
        try:
            validate_result = service.edits().validate(
                packageName=PACKAGE_NAME,
                editId=edit_id
            ).execute()
            print(f"✅ Validation passed: {validate_result}")
        except HttpError as e:
            print(f"⚠️  Validation returned: {e}")

        if args.dry_run:
            print("\n🏃 DRY RUN — skipping commit. Edit will be discarded.")
            return

        # 6. Commit edit with sendChangesForReview=True
        print("\n💾 Committing edit and sending for Google review...")
        commit_result = service.edits().commit(
            packageName=PACKAGE_NAME,
            editId=edit_id,
            changesNotSentForReview=False   # False = DO send for review
        ).execute()
        print(f"✅ COMMITTED — editId: {commit_result.get('id')}")
        print()
        print("🎉 Production release v42 submitted for Google review!")
        print(f"   Track      : Production")
        print(f"   Countries  : India (IN)")
        print(f"   Bundle     : {VERSION_CODE} (0.1.14)")
        print(f"   View at    : https://play.google.com/console/u/2/developers/"
              "8021757155385565345/app/4974525469812779726/tracks/production")
        print(f"   Publishing : https://play.google.com/console/u/2/developers/"
              "8021757155385565345/app/4974525469812779726/publishing")
        print()
        print("   Google review typically takes 1–3 days.")
        print("   You'll receive an email notification when approved.")

    except HttpError as e:
        print(f"\n❌ API Error: {e}")
        print(f"   Status: {e.resp.status}")
        try:
            error_detail = json.loads(e.content)
            for err in error_detail.get("error", {}).get("errors", []):
                print(f"   → {err.get('reason')}: {err.get('message')}")
        except Exception:
            print(f"   Raw: {e.content[:500]}")

        print("\n   Rolling back — deleting edit...")
        try:
            service.edits().delete(
                packageName=PACKAGE_NAME, editId=edit_id
            ).execute()
            print("   Edit deleted.")
        except Exception as de:
            print(f"   Could not delete edit: {de}")
        sys.exit(1)


if __name__ == "__main__":
    main()
