#!/usr/bin/env node
/**
 * Zero-dependency Google Play Developer API v3 listing & screenshot sync.
 *
 * Uses Node built-in `node:crypto` (RS256 service-account JWT) + `fetch`.
 * Always gates on `auditPlayListing()` before touching Google Play API.
 *
 * Usage:
 *   node scripts/sync-play-listing.mjs --dry-run
 *   PLAY_SERVICE_ACCOUNT_PATH=/path/to/sa.json node scripts/sync-play-listing.mjs --commit
 *   PLAY_SERVICE_ACCOUNT_JSON='...' node scripts/sync-play-listing.mjs --commit [--locale en-IN]
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditPlayListing } from './audit-play-listing.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_METADATA_DIR = path.resolve(
  __dirname,
  '..',
  'mobile',
  'fastlane',
  'metadata',
  'android',
  'en-IN',
);

const PACKAGE_NAME = 'com.zolofund.app';
const API_BASE = 'https://androidpublisher.googleapis.com/androidpublisher/v3';
const UPLOAD_BASE =
  'https://androidpublisher.googleapis.com/upload/androidpublisher/v3';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/androidpublisher';

function readText(filePath) {
  return fs.readFileSync(filePath, 'utf8').replace(/\r\n/g, '\n').trim();
}

function base64Url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function loadServiceAccount() {
  const inline = process.env.PLAY_SERVICE_ACCOUNT_JSON;
  const filePath = process.env.PLAY_SERVICE_ACCOUNT_PATH;
  let raw = null;

  if (inline && inline.trim().length > 0) {
    raw = inline;
  } else if (filePath && fs.existsSync(filePath)) {
    raw = fs.readFileSync(filePath, 'utf8');
  } else {
    throw new Error(
      'Missing Play credentials: set PLAY_SERVICE_ACCOUNT_JSON or PLAY_SERVICE_ACCOUNT_PATH',
    );
  }

  const sa = JSON.parse(raw);
  if (!sa.client_email || !sa.private_key) {
    throw new Error('Invalid service account JSON: missing client_email or private_key');
  }
  return sa;
}

async function getAccessToken(sa) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64Url(
    JSON.stringify({
      iss: sa.client_email,
      scope: SCOPE,
      aud: sa.token_uri || TOKEN_URL,
      iat: now,
      exp: now + 3600,
    }),
  );
  const signingInput = `${header}.${claim}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = base64Url(signer.sign(sa.private_key));
  const assertion = `${signingInput}.${signature}`;

  const res = await fetch(sa.token_uri || TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw new Error(
      `OAuth token exchange failed (${res.status}): ${data.error_description || data.error || 'unknown error'}`,
    );
  }
  return data.access_token;
}

async function apiJson(url, token, opts = {}) {
  const res = await fetch(url, {
    ...opts,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(opts.headers || {}),
    },
  });
  const text = await res.text();
  let json = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text };
  }
  return { ok: res.ok, status: res.status, data: json };
}

async function main() {
  const args = process.argv.slice(2);
  const commit = args.includes('--commit');
  const dryRun = args.includes('--dry-run') || !commit;
  const localeIdx = args.indexOf('--locale');
  const localeOverride = localeIdx >= 0 ? args[localeIdx + 1] : null;
  const dirIdx = args.indexOf('--dir');
  const metadataDir =
    dirIdx >= 0 && args[dirIdx + 1]
      ? path.resolve(args[dirIdx + 1])
      : DEFAULT_METADATA_DIR;

  // 1. Always audit before doing anything else.
  const audit = auditPlayListing(metadataDir);
  if (!audit.ok) {
    console.error('Play Listing Audit FAILED — refusing to sync:');
    for (const e of audit.errors) console.error(`  FAIL: ${e}`);
    process.exit(1);
  }
  for (const w of audit.warnings) console.warn(`  WARN: ${w}`);

  const title = readText(path.join(metadataDir, 'title.txt'));
  const shortDescription = readText(path.join(metadataDir, 'short_description.txt'));
  const fullDescription = readText(path.join(metadataDir, 'full_description.txt'));
  const shotDir = path.join(metadataDir, 'images', 'phoneScreenshots');
  const screenshots = fs
    .readdirSync(shotDir)
    .filter((f) => /\.(png|jpe?g)$/i.test(f))
    .sort();

  if (dryRun) {
    console.log('DRY RUN — Audit passed. Ready to sync:');
    console.log(`  Package: ${PACKAGE_NAME}`);
    console.log(`  Locale override: ${localeOverride || '(auto-detect active Play listing locale)'}`);
    console.log(`  Title (${title.length}/30): ${title}`);
    console.log(`  Short (${shortDescription.length}/80): ${shortDescription}`);
    console.log(`  Full (${fullDescription.length}/4000 chars)`);
    console.log(`  Phone screenshots (${screenshots.length}): ${screenshots.join(', ')}`);
    return;
  }

  const sa = loadServiceAccount();
  console.log(`Authenticating as ${sa.client_email} ...`);
  const token = await getAccessToken(sa);

  // 2. Open Play Edit
  const editRes = await apiJson(
    `${API_BASE}/applications/${PACKAGE_NAME}/edits`,
    token,
    { method: 'POST', body: '{}' },
  );
  if (!editRes.ok) {
    if (editRes.status === 403) {
      console.error(
        `403 Forbidden opening edit for ${PACKAGE_NAME}. Grant "Manage store presence" (and "View app information") to ${sa.client_email} in Play Console -> Users and permissions.`,
      );
      console.error(JSON.stringify(editRes.data));
      process.exit(2);
    }
    throw new Error(`Create edit failed (${editRes.status}): ${JSON.stringify(editRes.data)}`);
  }

  const editId = editRes.data.id;
  console.log(`Opened Play edit: ${editId}`);

  // 3. Detect live locale(s)
  let targetLocale = localeOverride || 'en-IN';
  if (!localeOverride) {
    const listingsRes = await apiJson(
      `${API_BASE}/applications/${PACKAGE_NAME}/edits/${editId}/listings`,
      token,
      { method: 'GET' },
    );
    if (listingsRes.ok && Array.isArray(listingsRes.data.listings) && listingsRes.data.listings.length > 0) {
      const liveLocales = listingsRes.data.listings.map((l) => l.language);
      console.log(`Live Play locales: ${liveLocales.join(', ')}`);
      targetLocale = liveLocales.includes('en-IN')
        ? 'en-IN'
        : liveLocales[0];
    }
  }
  console.log(`Updating Play listing locale: ${targetLocale}`);

  // 4. Update listing text
  const putRes = await apiJson(
    `${API_BASE}/applications/${PACKAGE_NAME}/edits/${editId}/listings/${encodeURIComponent(targetLocale)}`,
    token,
    {
      method: 'PUT',
      body: JSON.stringify({
        language: targetLocale,
        title,
        shortDescription,
        fullDescription,
      }),
    },
  );
  if (!putRes.ok) {
    if (putRes.status === 403) {
      console.error(
        `403 Forbidden updating listing. Grant "Manage store presence" to ${sa.client_email} in Play Console -> Users and permissions.`,
      );
      process.exit(2);
    }
    throw new Error(`Update listing failed (${putRes.status}): ${JSON.stringify(putRes.data)}`);
  }
  console.log(`Updated title, shortDescription, and fullDescription for ${targetLocale}`);

  // 5. Clear old phoneScreenshots
  const delRes = await apiJson(
    `${API_BASE}/applications/${PACKAGE_NAME}/edits/${editId}/listings/${encodeURIComponent(targetLocale)}/phoneScreenshots`,
    token,
    { method: 'DELETE' },
  );
  if (!delRes.ok && delRes.status !== 404) {
    throw new Error(`Delete old screenshots failed (${delRes.status}): ${JSON.stringify(delRes.data)}`);
  }
  console.log('Cleared existing phoneScreenshots');

  // 6. Upload new phoneScreenshots in exact sorted order
  for (const file of screenshots) {
    const filePath = path.join(shotDir, file);
    const bytes = fs.readFileSync(filePath);
    const contentType = file.toLowerCase().endsWith('.png')
      ? 'image/png'
      : 'image/jpeg';

    const upRes = await fetch(
      `${UPLOAD_BASE}/applications/${PACKAGE_NAME}/edits/${editId}/listings/${encodeURIComponent(targetLocale)}/phoneScreenshots`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': contentType,
        },
        body: bytes,
      },
    );
    const upText = await upRes.text();
    if (!upRes.ok) {
      throw new Error(`Upload screenshot ${file} failed (${upRes.status}): ${upText}`);
    }
    console.log(`  Uploaded ${file} (${bytes.length} bytes)`);
  }

  // 7. Commit edit (validates atomically; fallback to changesNotSentForReview=true if a review is in flight)
  let commitRes = await apiJson(
    `${API_BASE}/applications/${PACKAGE_NAME}/edits/${editId}:commit`,
    token,
    { method: 'POST' },
  );
  if (
    !commitRes.ok &&
    commitRes.status === 400 &&
    JSON.stringify(commitRes.data).includes('changesNotSentForReview')
  ) {
    console.log('Active review detected — committing with changesNotSentForReview=true');
    commitRes = await apiJson(
      `${API_BASE}/applications/${PACKAGE_NAME}/edits/${editId}:commit?changesNotSentForReview=true`,
      token,
      { method: 'POST' },
    );
  }
  if (!commitRes.ok) {
    if (commitRes.status === 403) {
      console.error(
        `403 Forbidden committing edit. Grant "Manage store presence" to ${sa.client_email} in Play Console -> Users and permissions.`,
      );
      console.error(JSON.stringify(commitRes.data));
      process.exit(2);
    }
    throw new Error(`Commit edit failed (${commitRes.status}): ${JSON.stringify(commitRes.data)}`);
  }

  console.log(`SUCCESS: Play Store listing and ${screenshots.length} screenshots committed (edit ${editId}, locale ${targetLocale}).`);
}

main().catch((err) => {
  console.error('Sync failed:', err.message || err);
  process.exit(1);
});
