#!/usr/bin/env python3
"""
ZoloFund – Google Play AAB Uploader
Uses Google Play Developer API v3 with OAuth2 (installed-app / browser flow).

Usage:
  python scripts/upload-play-aab.py

On first run it opens a browser for Google OAuth consent (once).
Subsequent runs use the cached token (~/.play-uploader-token.json).

Requirements: pip install google-auth google-auth-oauthlib google-api-python-client
"""

import json
import os
import sys
import time
from pathlib import Path

try:
    from google.oauth2.credentials import Credentials
    from google_auth_oauthlib.flow import InstalledAppFlow
    from google.auth.transport.requests import Request
    from googleapiclient.discovery import build
    from googleapiclient.http import MediaFileUpload
except ImportError:
    print("ERROR: Run:  pip install google-auth google-auth-oauthlib google-api-python-client")
    sys.exit(1)

# ── Config ──────────────────────────────────────────────────────────────────
PACKAGE_NAME   = "com.zolofund.app"
DEVELOPER_ID   = "8021757155385565345"
TRACK          = "internal"           # internal | alpha | beta | production
AAB_PATH       = Path(__file__).parent.parent / "app-release.aab"
TOKEN_FILE     = Path.home() / ".play-uploader-token.json"
SCOPES         = ["https://www.googleapis.com/auth/androidpublisher"]

# ── OAuth client config ─────────────────────────────────────────────────────
# This uses the "OAuth 2.0 for installed apps" flow.
# We embed a minimal public client_id from the Play Console.
# The user must authorize with the Google account that owns developer ID above.
#
# HOW TO GET YOUR OWN CLIENT SECRET (one-time setup):
#   1. Go to https://console.cloud.google.com/
#   2. Select/create a project, enable "Google Play Developer API"
#   3. Create OAuth 2.0 credentials → Desktop app
#   4. Download JSON → save as scripts/oauth-client-secret.json
#   5. This script will auto-use it.
#
CLIENT_SECRET_FILE = Path(__file__).parent / "oauth-client-secret.json"

RELEASE_NOTES = {
    "language": "en-US",
    "text": "Initial release of ZoloFund – Finance ERP for verified staff and finance team members."
}
# ────────────────────────────────────────────────────────────────────────────

def get_credentials():
    creds = None
    if TOKEN_FILE.exists():
        creds = Credentials.from_authorized_user_file(str(TOKEN_FILE), SCOPES)

    if not creds or not creds.valid:
        if creds and creds.expired and creds.refresh_token:
            print("Refreshing access token...")
            creds.refresh(Request())
        else:
            if not CLIENT_SECRET_FILE.exists():
                print(f"""
ERROR: OAuth client secret not found at:
  {CLIENT_SECRET_FILE}

One-time setup (2 minutes):
  1. Visit https://console.cloud.google.com/
  2. Enable the "Google Play Android Developer API"
  3. Create OAuth 2.0 credentials (Desktop app type)
  4. Download the JSON and save it as:
     {CLIENT_SECRET_FILE}
  5. Re-run this script.
""")
                sys.exit(1)

            flow = InstalledAppFlow.from_client_secrets_file(
                str(CLIENT_SECRET_FILE), SCOPES
            )
            # Print the URL from run_local_server itself (calling authorization_url()
            # separately generates a different state token and causes MismatchingStateError).
            print("\n" + "=" * 60)
            print("  GOOGLE AUTHORIZATION REQUIRED")
            print("  Copy the URL printed below and open it in a NEW Chrome tab.")
            print("=" * 60 + "\n", flush=True)
            creds = flow.run_local_server(port=0, open_browser=False)

        TOKEN_FILE.write_text(creds.to_json())
        print(f"✅ Token cached at {TOKEN_FILE}")

    return creds


def upload_aab(service, edit_id):
    if not AAB_PATH.exists():
        print(f"ERROR: AAB not found at {AAB_PATH}")
        sys.exit(1)

    size_mb = AAB_PATH.stat().st_size / (1024 * 1024)
    print(f"\n📦 Uploading {AAB_PATH.name} ({size_mb:.1f} MB)...")

    media = MediaFileUpload(
        str(AAB_PATH),
        mimetype="application/octet-stream",
        resumable=True,
        chunksize=5 * 1024 * 1024  # 5 MB chunks
    )

    request = service.edits().bundles().upload(
        packageName=PACKAGE_NAME,
        editId=edit_id,
        media_body=media
    )

    response = None
    last_pct = -1
    while response is None:
        status, response = request.next_chunk()
        if status:
            pct = int(status.progress() * 100)
            if pct != last_pct:
                print(f"   Upload: {pct}%", end="\r")
                last_pct = pct

    print(f"\n✅ AAB uploaded — versionCode: {response['versionCode']}")
    return response["versionCode"]


def set_track(service, edit_id, version_code):
    print(f"\n🚀 Setting track '{TRACK}' with version code {version_code}...")
    track_body = {
        "releases": [{
            "versionCodes": [str(version_code)],
            "status": "completed",
            "releaseNotes": [RELEASE_NOTES]
        }]
    }
    result = service.edits().tracks().update(
        packageName=PACKAGE_NAME,
        editId=edit_id,
        track=TRACK,
        body=track_body
    ).execute()
    print(f"✅ Track '{TRACK}' updated: {result}")
    return result


def main():
    print("=" * 60)
    print("  ZoloFund – Google Play AAB Uploader")
    print("=" * 60)
    print(f"  Package : {PACKAGE_NAME}")
    print(f"  AAB     : {AAB_PATH}")
    print(f"  Track   : {TRACK}")
    print("=" * 60)

    creds = get_credentials()
    service = build("androidpublisher", "v3", credentials=creds)

    # 1. Create edit
    print("\n📝 Creating Play edit...")
    edit = service.edits().insert(packageName=PACKAGE_NAME, body={}).execute()
    edit_id = edit["id"]
    print(f"   Edit ID: {edit_id} (expires: {edit.get('expiryTimeSeconds', '?')}s)")

    try:
        # 2. Upload AAB
        version_code = upload_aab(service, edit_id)

        # 3. Set track
        set_track(service, edit_id, version_code)

        # 4. Commit edit
        print("\n💾 Committing edit...")
        commit_result = service.edits().commit(
            packageName=PACKAGE_NAME,
            editId=edit_id
        ).execute()
        print(f"✅ COMMITTED — editId: {commit_result['id']}")
        print(f"\n🎉 Done! AAB v{version_code} submitted to '{TRACK}' track.")
        print(f"   View at: https://play.google.com/console/u/2/developers/{DEVELOPER_ID}/app/4974525469812779726/tracks/internal-testing")

    except Exception as e:
        print(f"\n❌ Error: {e}")
        print("   Rolling back — deleting edit...")
        try:
            service.edits().delete(packageName=PACKAGE_NAME, editId=edit_id).execute()
        except Exception:
            pass
        sys.exit(1)


if __name__ == "__main__":
    main()
