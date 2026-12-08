import type { Metadata } from 'next';

/**
 * Central SEO configuration for the public marketing site.
 * Set NEXT_PUBLIC_SITE_URL in production (e.g. https://app.animazon.in) so
 * canonical URLs, sitemap and Open Graph tags all resolve to the live domain.
 */
export const siteConfig = {
  name: 'Zolo Funds',
  // Falls back to APP_URL, then canonical production domain.
  url: (
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    'https://zolofunds.com'
  ).replace(/\/$/, ''),
  tagline: 'Chit Fund, Lending & Field Collection ERP',
  description:
    'Zolo Funds (ZoloFund) is India’s all-in-one B2B software for chit funds, micro-lending, gold loans, auto finance, and daily collection (vasool) — with live proxy auto-bidding, WhatsApp PDF reports, GPS field tracking, offline Android sync, and double-entry accounting in 6 languages.',
  twitter: '@zolofunds',
  locale: 'en_IN',
};

/**
 * Site-wide keyword pool. Page-level keywords are layered on top of these.
 * These target the high-intent searches a lender would actually type.
 */
export const baseKeywords = [
  'chit fund software India',
  'chit fund auction software',
  'online chit fund auto bidding software',
  'Chit Funds Act 1982 software',
  'chitty software Kerala',
  'seettu software Tamil Nadu',
  'loan tracking software',
  'loan management software India',
  'microfinance software India',
  'micro lending software',
  'loan collection software',
  'daily collection software',
  'vasool collection app',
  'thandal collection app',
  'pigmy collection software',
  'nidhi company software',
  'EMI collection software',
  'field collection app with GPS',
  'offline loan collection app Android',
  'Bluetooth thermal printer loan app',
  'WhatsApp loan receipt software',
  'NBFC loan management software',
  'gold loan management software',
  'auto finance software',
  'lending management system',
];

type BuildArgs = {
  title: string;
  description: string;
  /** Path beginning with "/" — used for canonical + OG url. */
  path: string;
  keywords?: string[];
};

/**
 * Builds a complete, consistent Metadata object for a marketing page:
 * canonical URL, keywords, Open Graph and Twitter cards, robots directives.
 */
export const OG_IMAGE = {
  url: '/og.png',
  width: 1200,
  height: 630,
  alt: 'ZoloFund — Loan Tracking & Field Collection Software',
};

export function buildMetadata({ title, description, path, keywords = [] }: BuildArgs): Metadata {
  const url = `${siteConfig.url}${path}`;
  return {
    title,
    description,
    keywords: [...keywords, ...baseKeywords],
    alternates: { canonical: path },
    openGraph: {
      type: 'website',
      siteName: siteConfig.name,
      locale: siteConfig.locale,
      url,
      title,
      description,
      images: [OG_IMAGE],
    },
    twitter: {
      card: 'summary_large_image',
      site: siteConfig.twitter,
      creator: siteConfig.twitter,
      title,
      description,
      images: [OG_IMAGE.url],
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-image-preview': 'large',
        'max-snippet': -1,
        'max-video-preview': -1,
      },
    },
  };
}
