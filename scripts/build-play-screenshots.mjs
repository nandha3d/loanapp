#!/usr/bin/env node
/**
 * Builds 8 opaque 24-bit sRGB 1080x1920 Google Play showcase PNGs from raw
 * captures in `screenshots/` into Fastlane's metadata directory.
 *
 * Output ratio is 16:9 (1.778), safely under Google Play's 2:1 maximum.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');

const require = createRequire(import.meta.url);
const sharp = require(path.join(repoRoot, 'node_modules', 'sharp'));

const srcDir = path.join(repoRoot, 'screenshots');
const outDir = path.join(
  repoRoot,
  'mobile',
  'fastlane',
  'metadata',
  'android',
  'en-IN',
  'images',
  'phoneScreenshots',
);
fs.mkdirSync(outDir, { recursive: true });

const W = 1080;
const H = 1920;

const slides = [
  {
    out: '01_portal_hub.png',
    src: '03_portal_modules.png',
    title: 'All-in-One Finance ERP',
    subtitle: 'Manage loans, collections, customers & staff in one app',
  },
  {
    out: '02_collection_dashboard.png',
    src: '04_dashboard_overview.png',
    title: 'Daily Collection Hub',
    subtitle: 'Track dues, collections & next field stops live',
  },
  {
    out: '03_live_gps_radar.png',
    src: '05_dashboard_live_gps_radar_agent_and_customer.png',
    title: 'Live Agent GPS Radar',
    subtitle: 'Real-time fleet tracking & geotagged field visits',
  },
  {
    out: '04_field_route_tracking.png',
    src: '08_admin_agent_tracking_gps_agent_and_customer.png',
    title: 'Verified Field Routes',
    subtitle: 'Live GPS mode, route trails & daily entry audit',
  },
  {
    out: '05_portfolio_kpis.png',
    src: '06_dashboard_portfolio_kpis.png',
    title: 'Portfolio & Cashbook KPIs',
    subtitle: 'Capital balance, field float & instant alerts',
  },
  {
    out: '06_customer_360_risk.png',
    src: '11_customer_360_risk_score.png',
    title: 'Customer 360 & Risk Score',
    subtitle: 'Instant risk gauge, PDF passbook & quick contact',
  },
  {
    out: '07_repayment_heatmap.png',
    src: '12_loan_details_calendar_heatmap.png',
    title: 'Repayment Calendar',
    subtitle: 'Visual instalment tracker & instant statements',
  },
];

// Clean stale outputs that are no longer part of `slides`.
const activeOutputs = new Set(slides.map((s) => s.out));
for (const entry of fs.readdirSync(outDir)) {
  if (/\.png$/i.test(entry) && !activeOutputs.has(entry)) {
    fs.unlinkSync(path.join(outDir, entry));
    console.log(`Removed stale screenshot: ${entry}`);
  }
}

function esc(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const SCREEN_W = 700;
const SCREEN_H = 1515;
const BEZEL = 14;
const FRAME_W = SCREEN_W + BEZEL * 2;
const FRAME_H = SCREEN_H + BEZEL * 2;
const FRAME_X = Math.round((W - FRAME_W) / 2);
const FRAME_Y = 305;
const SCREEN_X = FRAME_X + BEZEL;
const SCREEN_Y = FRAME_Y + BEZEL;

const roundedMask = Buffer.from(
  `<svg width="${SCREEN_W}" height="${SCREEN_H}" xmlns="http://www.w3.org/2000/svg">
    <rect x="0" y="0" width="${SCREEN_W}" height="${SCREEN_H}" rx="40" ry="40" fill="#ffffff"/>
  </svg>`,
);

for (const s of slides) {
  const inputPath = path.join(srcDir, s.src);
  if (!fs.existsSync(inputPath)) {
    throw new Error(`Missing source screenshot: ${inputPath}`);
  }

  const bgSvg = Buffer.from(
    `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0%" stop-color="#1E0C24"/>
          <stop offset="50%" stop-color="#330E38"/>
          <stop offset="100%" stop-color="#140517"/>
        </linearGradient>
        <radialGradient id="glowTop" cx="50%" cy="18%" r="52%">
          <stop offset="0%" stop-color="#9B3B9D" stop-opacity="0.34"/>
          <stop offset="100%" stop-color="#9B3B9D" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="glowBottom" cx="50%" cy="88%" r="48%">
          <stop offset="0%" stop-color="#7D287E" stop-opacity="0.28"/>
          <stop offset="100%" stop-color="#7D287E" stop-opacity="0"/>
        </radialGradient>
        <filter id="shadow" x="-15%" y="-10%" width="130%" height="125%">
          <feDropShadow dx="0" dy="26" stdDeviation="30" flood-color="#000000" flood-opacity="0.58"/>
        </filter>
      </defs>

      <rect width="${W}" height="${H}" fill="url(#bg)"/>
      <rect width="${W}" height="${H}" fill="url(#glowTop)"/>
      <rect width="${W}" height="${H}" fill="url(#glowBottom)"/>

      <rect x="${W / 2 - 110}" y="82" width="220" height="36" rx="18" fill="#FFFFFF" fill-opacity="0.11" stroke="#FFFFFF" stroke-opacity="0.18" stroke-width="1"/>
      <text x="${W / 2}" y="106" text-anchor="middle" font-family="DejaVu Sans, Segoe UI, Arial, sans-serif" font-size="17" font-weight="700" letter-spacing="2" fill="#F0D8F0">ZOLOFUND ERP</text>

      <text x="${W / 2}" y="190" text-anchor="middle" font-family="DejaVu Sans, Segoe UI, Arial, sans-serif" font-size="54" font-weight="800" fill="#FFFFFF">${esc(s.title)}</text>
      <text x="${W / 2}" y="242" text-anchor="middle" font-family="DejaVu Sans, Segoe UI, Arial, sans-serif" font-size="27" font-weight="500" fill="#DEC9DE">${esc(s.subtitle)}</text>

      <g filter="url(#shadow)">
        <rect x="${FRAME_X}" y="${FRAME_Y}" width="${FRAME_W}" height="${FRAME_H}" rx="50" ry="50" fill="#0D0610" stroke="#FFFFFF" stroke-opacity="0.18" stroke-width="2"/>
      </g>
    </svg>`,
  );

  const screenBuf = await sharp(inputPath)
    .resize(SCREEN_W, SCREEN_H, { fit: 'cover', position: 'top' })
    .ensureAlpha()
    .composite([{ input: roundedMask, blend: 'dest-in' }])
    .png()
    .toBuffer();

  const outPath = path.join(outDir, s.out);
  await sharp(bgSvg)
    .composite([{ input: screenBuf, left: SCREEN_X, top: SCREEN_Y }])
    .flatten({ background: '#140517' })
    .removeAlpha()
    .toColorspace('srgb')
    .png({ compressionLevel: 9 })
    .toFile(outPath);

  const meta = await sharp(outPath).metadata();
  const stat = fs.statSync(outPath);
  console.log(`${s.out}: ${meta.width}x${meta.height} channels=${meta.channels} hasAlpha=${meta.hasAlpha} size=${stat.size}`);
}
