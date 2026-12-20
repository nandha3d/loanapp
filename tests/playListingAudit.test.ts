import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// @ts-expect-error ESM script without .d.ts declarations
import { auditPlayListing } from '../scripts/audit-play-listing.mjs';

function makeMinimalPng(width: number, height: number, colorType: number): Buffer {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(25);
  ihdr.writeUInt32BE(13, 0);
  ihdr.write('IHDR', 4, 'ascii');
  ihdr.writeUInt32BE(width, 8);
  ihdr.writeUInt32BE(height, 12);
  ihdr.writeUInt8(8, 16); // bit depth
  ihdr.writeUInt8(colorType, 17); // 2=RGB opaque, 6=RGBA alpha
  ihdr.writeUInt8(0, 18);
  ihdr.writeUInt8(0, 19);
  ihdr.writeUInt8(0, 20);
  ihdr.writeUInt32BE(0, 21); // dummy crc for header parser
  return Buffer.concat([sig, ihdr]);
}

function writeTempMetadata(overrides: Record<string, string | Buffer> = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'play-audit-test-'));
  fs.mkdirSync(path.join(dir, 'changelogs'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'images', 'phoneScreenshots'), { recursive: true });

  const defaults: Record<string, string | Buffer> = {
    'title.txt': 'ZoloFund – Field Collection',
    'short_description.txt':
      'B2B field collection, loan-book & chit fund ERP for finance staff & teams.',
    'full_description.txt': [
      'ZoloFund is a B2B field collection and finance ERP built exclusively for authorized staff of registered lending and chit fund businesses.',
      'IMPORTANT: ZoloFund does NOT offer, arrange, advertise, or disburse personal loans to consumers.',
      'Features include offline collection sheets, live agent GPS radar, cashbook float tracking, chit fund auctions, and 6 languages (English, Tamil, Hindi, Telugu, Kannada, Malayalam).',
      'Privacy Policy: https://zolofunds.com/privacy',
      'Account Deletion: https://zolofunds.com/delete-account',
      'Support: support@zolofunds.com',
    ].join('\n\n'),
    'changelogs/default.txt': 'Performance updates and Live GPS Radar improvements.',
    'contact_email.txt': 'support@zolofunds.com',
    'contact_website.txt': 'https://zolofunds.com',
    'privacy_policy_url.txt': 'https://zolofunds.com/privacy',
    'images/phoneScreenshots/01.png': makeMinimalPng(1080, 1920, 2),
    'images/phoneScreenshots/02.png': makeMinimalPng(1080, 1920, 2),
  };

  const merged = { ...defaults, ...overrides };
  for (const [rel, val] of Object.entries(merged)) {
    const dest = path.join(dir, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, val);
  }
  return dir;
}

function run() {
  console.log('Running Play listing audit tests...');

  // 1. Live repo metadata must pass cleanly with zero errors
  const repoDir = path.resolve(
    'mobile/fastlane/metadata/android/en-IN',
  );
  const live = auditPlayListing(repoDir);
  assert.equal(live.ok, true, `Live metadata failed audit: ${live.errors.join('; ')}`);
  assert.equal(live.stats.screenshotCount, 7);
  const liveFull = fs.readFileSync(path.join(repoDir, 'full_description.txt'), 'utf8');
  assert.ok(!/\bchit\b/i.test(liveFull), 'full_description.txt must not mention chit module');

  // 2. Rejects un-negated consumer personal-loan phrase
  const loanDir = writeTempMetadata({
    'full_description.txt':
      'Get an instant personal loan disbursed today. Staff ERP for teams. https://zolofunds.com/privacy https://zolofunds.com/delete-account support@zolofunds.com. ZoloFund does not offer loans.',
  });
  const loanRes = auditPlayListing(loanDir);
  assert.equal(loanRes.ok, false);
  assert.ok(loanRes.errors.some((e: string) => e.includes('instant personal loan')));
  fs.rmSync(loanDir, { recursive: true, force: true });

  // 3. Rejects banned superlatives and iOS mention
  const spamDir = writeTempMetadata({
    'short_description.txt': 'The #1 best app for finance teams on iOS and Android!',
  });
  const spamRes = auditPlayListing(spamDir);
  assert.equal(spamRes.ok, false);
  assert.ok(spamRes.errors.some((e: string) => e.includes('#1')));
  assert.ok(spamRes.errors.some((e: string) => e.includes('iOS')));
  fs.rmSync(spamDir, { recursive: true, force: true });

  // 4. Rejects over-limit title
  const titleDir = writeTempMetadata({
    'title.txt': 'ZoloFund Super Long Field Collection ERP App Name',
  });
  const titleRes = auditPlayListing(titleDir);
  assert.equal(titleRes.ok, false);
  assert.ok(titleRes.errors.some((e: string) => e.includes('title.txt exceeds 30')));
  fs.rmSync(titleDir, { recursive: true, force: true });

  // 5. Rejects screenshot with ratio > 2.0 and PNG alpha channel
  const imgDir = writeTempMetadata({
    'images/phoneScreenshots/01.png': makeMinimalPng(780, 1688, 2), // ratio 2.164
    'images/phoneScreenshots/02.png': makeMinimalPng(1080, 1920, 6), // RGBA alpha
  });
  const imgRes = auditPlayListing(imgDir);
  assert.equal(imgRes.ok, false);
  assert.ok(imgRes.errors.some((e: string) => e.includes('aspect ratio')));
  assert.ok(imgRes.errors.some((e: string) => e.includes('alpha channel')));
  fs.rmSync(imgDir, { recursive: true, force: true });

  console.log('All Play listing audit tests passed!');
}

run();
