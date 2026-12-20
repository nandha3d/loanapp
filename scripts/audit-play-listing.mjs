#!/usr/bin/env node
/**
 * Zero-dependency Google Play listing ASO & policy audit gate.
 *
 * Validates field lengths, URLs, Personal Loans / spam policy guardrails,
 * required legal disclosures, ASO keyword clusters, and PNG/JPEG screenshot
 * specs (dimensions, aspect ratio <= 2.0, no PNG alpha channel).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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

const EMOJI_RE = /\p{Extended_Pictographic}/u;

const CONSUMER_LOAN_TRIGGERS = [
  'instant personal loan',
  'apply for a loan',
  'apply for loan',
  'quick cash loan',
  'borrow money online',
  'minimum repayment period',
  'disburse to your bank',
  'get cash now',
  'no credit check loan',
];

const BANNED_SPAM_TERMS = [
  '#1',
  'best app',
  '100% guaranteed',
  'free download',
  'app store',
  'testflight',
];

const BANNED_IOS_RE = /\bios\b/i;

const ASO_REQUIRED_CLUSTERS = [
  'field collection',
  'repayments',
  'gps',
  'offline',
  'cashbook',
  'erp',
  'tamil',
  'hindi',
];

function readText(filePath) {
  if (!fs.existsSync(filePath)) return null;
  return fs.readFileSync(filePath, 'utf8').replace(/\r\n/g, '\n').trim();
}

function parsePngInfo(buf) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buf.length < 29 || !buf.subarray(0, 8).equals(sig)) return null;
  const chunkType = buf.subarray(12, 16).toString('ascii');
  if (chunkType !== 'IHDR') return null;
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const colorType = buf.readUInt8(25);
  return {
    format: 'png',
    width,
    height,
    hasAlpha: colorType === 4 || colorType === 6,
  };
}

function parseJpegInfo(buf) {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 9 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset++;
      continue;
    }
    const marker = buf[offset + 1];
    if (marker === 0xc0 || marker === 0xc2) {
      const height = buf.readUInt16BE(offset + 5);
      const width = buf.readUInt16BE(offset + 7);
      return { format: 'jpeg', width, height, hasAlpha: false };
    }
    if (marker === 0xd8 || marker === 0xd9) {
      offset += 2;
      continue;
    }
    const len = buf.readUInt16BE(offset + 2);
    offset += 2 + len;
  }
  return null;
}

function splitSentences(text) {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function isNegatedDisclaimer(sentence) {
  return /\b(does not|do not|never|not a|strictly for|for company staff only|only for authorized)\b/i.test(
    sentence,
  );
}

function countOccurrences(haystack, needle) {
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`\\b${escaped}\\b`, 'gi');
  return (haystack.match(re) || []).length;
}

export function auditPlayListing(metadataDir = DEFAULT_METADATA_DIR) {
  const errors = [];
  const warnings = [];
  const stats = {};

  if (!fs.existsSync(metadataDir)) {
    return {
      ok: false,
      errors: [`Metadata directory not found: ${metadataDir}`],
      warnings,
      stats,
    };
  }

  const title = readText(path.join(metadataDir, 'title.txt'));
  const shortDesc = readText(path.join(metadataDir, 'short_description.txt'));
  const fullDesc = readText(path.join(metadataDir, 'full_description.txt'));
  const changelog = readText(path.join(metadataDir, 'changelogs', 'default.txt'));
  const contactEmail = readText(path.join(metadataDir, 'contact_email.txt'));
  const contactWebsite = readText(path.join(metadataDir, 'contact_website.txt'));
  const privacyUrl = readText(path.join(metadataDir, 'privacy_policy_url.txt'));

  // Title
  if (!title) {
    errors.push('Missing or empty title.txt');
  } else {
    stats.titleLength = title.length;
    if (title.length > 30) {
      errors.push(`title.txt exceeds 30 chars (${title.length})`);
    }
    if (EMOJI_RE.test(title)) errors.push('title.txt must not contain emojis');
  }

  // Short description
  if (!shortDesc) {
    errors.push('Missing or empty short_description.txt');
  } else {
    stats.shortDescriptionLength = shortDesc.length;
    if (shortDesc.length > 80) {
      errors.push(`short_description.txt exceeds 80 chars (${shortDesc.length})`);
    }
    if (EMOJI_RE.test(shortDesc)) {
      errors.push('short_description.txt must not contain emojis');
    }
  }

  // Full description
  if (!fullDesc) {
    errors.push('Missing or empty full_description.txt');
  } else {
    stats.fullDescriptionLength = fullDesc.length;
    if (fullDesc.length < 300) {
      errors.push(`full_description.txt is too short (${fullDesc.length} < 300)`);
    }
    if (fullDesc.length > 4000) {
      errors.push(`full_description.txt exceeds 4000 chars (${fullDesc.length})`);
    }
  }

  // Changelog
  if (!changelog) {
    errors.push('Missing or empty changelogs/default.txt');
  } else {
    stats.changelogLength = changelog.length;
    if (changelog.length > 500) {
      errors.push(`changelogs/default.txt exceeds 500 chars (${changelog.length})`);
    }
  }

  // Contact & legal fields
  if (!contactEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
    errors.push('contact_email.txt missing or invalid email address');
  }
  if (!contactWebsite || !contactWebsite.startsWith('https://')) {
    errors.push('contact_website.txt must be a valid https:// URL');
  }
  if (!privacyUrl || !privacyUrl.startsWith('https://')) {
    errors.push('privacy_policy_url.txt must be a valid https:// URL');
  }

  // Policy: Spam, superlatives, cross-platform mentions across title/short/full
  const combined = [title || '', shortDesc || '', fullDesc || ''].join('\n');
  const combinedLower = combined.toLowerCase();

  for (const spam of BANNED_SPAM_TERMS) {
    if (combinedLower.includes(spam)) {
      errors.push(`Banned metadata spam/superlative term found: "${spam}"`);
    }
  }
  if (BANNED_IOS_RE.test(combined)) {
    errors.push('Cross-platform mention ("iOS") found in Google Play metadata');
  }

  // Policy: Consumer Personal Loans guard
  const sentences = splitSentences(combined);
  for (const sentence of sentences) {
    const lower = sentence.toLowerCase();
    for (const phrase of CONSUMER_LOAN_TRIGGERS) {
      if (lower.includes(phrase) && !isNegatedDisclaimer(sentence)) {
        errors.push(
          `Un-negated consumer personal-loan phrase "${phrase}" found in: "${sentence}"`,
        );
      }
    }
  }

  // Policy: Required disclosures inside full description
  if (fullDesc) {
    if (
      !/does not\s+(offer|arrange|advertise|disburse)/i.test(fullDesc) ||
      !/staff/i.test(fullDesc)
    ) {
      errors.push(
        'full_description.txt must include an explicit B2B staff-only / non-consumer-lender disclaimer',
      );
    }
    for (const required of [
      'https://zolofunds.com/privacy',
      'https://zolofunds.com/delete-account',
      'support@zolofunds.com',
    ]) {
      if (!fullDesc.includes(required)) {
        errors.push(`full_description.txt missing required disclosure: ${required}`);
      }
    }

    // ASO keyword coverage & stuffing check
    const missingKeywords = [];
    const keywordCounts = {};
    for (const kw of ASO_REQUIRED_CLUSTERS) {
      const count = countOccurrences(fullDesc, kw);
      keywordCounts[kw] = count;
      if (count === 0) missingKeywords.push(kw);
      if (count > 8) {
        errors.push(`ASO keyword stuffing detected: "${kw}" appears ${count} times (> 8)`);
      }
    }
    stats.keywordCounts = keywordCounts;
    if (missingKeywords.length > 0) {
      warnings.push(`Missing recommended ASO keyword(s): ${missingKeywords.join(', ')}`);
    }
  }

  // Screenshots check
  const shotDir = path.join(metadataDir, 'images', 'phoneScreenshots');
  if (!fs.existsSync(shotDir)) {
    errors.push(`Missing screenshots directory: ${shotDir}`);
  } else {
    const files = fs
      .readdirSync(shotDir)
      .filter((f) => /\.(png|jpe?g)$/i.test(f))
      .sort();
    stats.screenshotCount = files.length;

    if (files.length < 2 || files.length > 8) {
      errors.push(
        `phoneScreenshots must contain 2..8 images (found ${files.length})`,
      );
    }

    for (const file of files) {
      const fullPath = path.join(shotDir, file);
      const buf = fs.readFileSync(fullPath);
      const info = parsePngInfo(buf) || parseJpegInfo(buf);
      if (!info) {
        errors.push(`Invalid PNG/JPEG image: ${file}`);
        continue;
      }
      if (
        info.width < 320 ||
        info.height < 320 ||
        info.width > 3840 ||
        info.height > 3840
      ) {
        errors.push(
          `Screenshot ${file} dimensions out of Play range (320..3840): ${info.width}x${info.height}`,
        );
      }
      const ratio =
        Math.max(info.width, info.height) / Math.min(info.width, info.height);
      if (ratio > 2.0) {
        errors.push(
          `Screenshot ${file} aspect ratio ${ratio.toFixed(3)} exceeds Google Play max 2.0 (${info.width}x${info.height})`,
        );
      }
      if (info.format === 'png' && info.hasAlpha) {
        errors.push(
          `Screenshot ${file} has PNG alpha channel (Google Play requires opaque 24-bit RGB)`,
        );
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    stats,
  };
}

const isCli =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isCli) {
  const dirArgIdx = process.argv.indexOf('--dir');
  const targetDir =
    dirArgIdx >= 0 && process.argv[dirArgIdx + 1]
      ? path.resolve(process.argv[dirArgIdx + 1])
      : DEFAULT_METADATA_DIR;

  const result = auditPlayListing(targetDir);
  console.log(`Play Listing Audit: ${targetDir}`);
  console.log(
    `  Title: ${result.stats.titleLength ?? 0}/30 | Short: ${result.stats.shortDescriptionLength ?? 0}/80 | Full: ${result.stats.fullDescriptionLength ?? 0}/4000 | Changelog: ${result.stats.changelogLength ?? 0}/500 | Screenshots: ${result.stats.screenshotCount ?? 0}/8`,
  );

  for (const w of result.warnings) {
    console.warn(`  WARN: ${w}`);
  }
  for (const e of result.errors) {
    console.error(`  FAIL: ${e}`);
  }

  if (!result.ok) {
    console.error(`\nAudit FAILED with ${result.errors.length} error(s).`);
    process.exit(1);
  }
  console.log('\nAudit PASSED.');
}
