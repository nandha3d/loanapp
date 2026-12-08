import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import { headers } from 'next/headers';
import MonitorBanner from '@/components/MonitorBanner';
import AnnouncementProvider from '@/components/announcements/AnnouncementProvider';
import { withBasePath } from '@/lib/public-path';
import './globals.css';

// Self-hosted at build time by next/font — removes the render-blocking
// fonts.googleapis.com CSS chain (2 external round-trips before first paint)
// and serves the woff2 from our own origin with immutable caching.
const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

export const metadata: Metadata = {
  metadataBase: new URL('https://zolofunds.com'),
  title: {
    default: 'Zolo Funds — Complete Lending & Microfinance OS for India',
    template: '%s | Zolo Funds',
  },
  description: 'The all-in-one lending management platform for microfinance companies, NBFCs, and financiers across India. Real-time GPS field tracking, offline mobile sync, instant WhatsApp receipts & RBI compliance.',
  applicationName: 'Zolo Funds',
  authors: [{ name: 'Zolo Funds', url: 'https://zolofunds.com' }],
  generator: 'Next.js',
  keywords: [
    'microfinance software India',
    'lending management system',
    'loan management software India',
    'loan tracking software',
    'daily collection software',
    'weekly finance software',
    'vasool collection app',
    'thandal collection app',
    'pigmy collection software',
    'chit fund software India',
    'chit fund auction software',
    'online chit fund auto bidding software',
    'Chit Funds Act 1982 software',
    'chitty software Kerala',
    'seettu software Tamil Nadu',
    'nidhi company software',
    'NBFC loan management software',
    'gold loan management system',
    'auto finance software',
    'field collection app with GPS',
    'offline loan collection app Android',
    'Bluetooth thermal receipt loan app',
    'WhatsApp loan receipt software',
    'Zolo Funds',
    'ZoloFund',
  ],
  creator: 'Zolo Funds',
  publisher: 'Zolo Funds',
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  alternates: {
    canonical: 'https://zolofunds.com',
  },
  openGraph: {
    title: 'Zolo Funds — Complete Lending & Microfinance OS for India',
    description: 'The all-in-one lending management platform for microfinance companies, NBFCs, and financiers across India. Real-time GPS field tracking, offline mobile sync, instant WhatsApp receipts & RBI compliance.',
    url: 'https://zolofunds.com',
    siteName: 'Zolo Funds',
    images: [
      {
        url: '/og.png',
        width: 1200,
        height: 630,
        type: 'image/png',
        alt: 'Zolo Funds — Complete Lending & Microfinance OS for India',
      },
    ],
    locale: 'en_IN',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Zolo Funds — Complete Lending & Microfinance OS for India',
    description: 'The all-in-one lending management platform for microfinance companies, NBFCs, and financiers across India. Real-time GPS field tracking, offline mobile sync, instant WhatsApp receipts & RBI compliance.',
    images: ['/og.png'],
    creator: '@zolofunds',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  verification: {
    ...(process.env.GOOGLE_SITE_VERIFICATION ? { google: process.env.GOOGLE_SITE_VERIFICATION } : {}),
    ...(process.env.BING_SITE_VERIFICATION
      ? { other: { 'msvalidate.01': process.env.BING_SITE_VERIFICATION } }
      : {}),
  },
  icons: {
    icon: [
      { url: '/assets/logo-square-light.png', media: '(prefers-color-scheme: light)' },
      { url: '/assets/logo-square-dark.png', media: '(prefers-color-scheme: dark)' },
      { url: '/assets/logo.svg', type: 'image/svg+xml' },
    ],
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
};

// Render at real device width. This was missing, so phones rendered at desktop
// width and zoomed out. viewportFit: 'cover' lets the agent bottom-nav use the
// safe-area inset on notched phones.
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#7D287E',
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let theme = 'zolofunds';
  try {
    const headerList = await headers();
    const host = headerList.get('x-zolofund-host') || headerList.get('host') || '';
    if (host.toLowerCase().includes('samuraibuiness.in') || host.toLowerCase().includes('samurai')) {
      theme = 'samurai';
    }
  } catch {
    // fallback at build time
  }

  const structuredData = [
    {
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      name: 'Zolo Funds',
      alternateName: 'ZoloFund – Chit & Loan ERP',
      applicationCategory: 'BusinessApplication',
      applicationSubCategory: 'Lending, Chit Fund & Field Collection ERP',
      operatingSystem: 'Web, Android, iOS',
      downloadUrl: 'https://play.google.com/store/apps/details?id=com.zolofund.app',
      description:
        'All-in-one B2B lending, chit fund, gold loan, auto finance, and daily collection (vasool) ERP for India. Features live & smart auto-bid chit auctions, GPS agent + customer tracking, offline Android sync, WhatsApp PDF reports, CRIF/CIBIL checks, and RBI-aligned NPA & GL accounting.',
      url: 'https://zolofunds.com',
      image: 'https://zolofunds.com/og.png',
      inLanguage: ['en', 'ta', 'hi', 'te', 'kn', 'ml'],
      featureList: [
        'Live & Sealed Chit Fund Auctions with Reverse Prize & Standard Discount Modes',
        'Intelligent Proxy Auto-Bidding (Max Cap & Compulsory Win) + Customer Portal',
        'WhatsApp PDF Period Report Broadcast & Instant Collection Receipts',
        'Live GPS Agent Radar & Customer Pin Tracking with Offline Android Sync',
        'Chit Funds Act 1982 Statutory Registers & Double-Entry Accounting (GST / P&L)',
        'Micro-Lending, Gold Loan, Auto Finance & Pigmy/Deposit Modules in 6 Languages',
      ],
      offers: {
        '@type': 'AggregateOffer',
        lowPrice: '0',
        highPrice: '7999',
        priceCurrency: 'INR',
        offerCount: '5',
      },
      aggregateRating: {
        '@type': 'AggregateRating',
        ratingValue: '4.9',
        reviewCount: '128',
        bestRating: '5',
        worstRating: '1',
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: 'Zolo Funds',
      legalName: 'Animazon',
      url: 'https://zolofunds.com',
      logo: 'https://zolofunds.com/assets/logo-horizontal-for-light-bg.png',
      sameAs: [
        'https://play.google.com/store/apps/details?id=com.zolofund.app',
      ],
      contactPoint: {
        '@type': 'ContactPoint',
        telephone: '+91-80894-05950',
        email: 'support@zolofunds.com',
        contactType: 'Customer Support',
        areaServed: 'IN',
        availableLanguage: ['English', 'Tamil', 'Hindi', 'Telugu', 'Kannada', 'Malayalam'],
      },
      address: {
        '@type': 'PostalAddress',
        streetAddress: '155, Animazon, Narayana Valasu, Nasiyanur Road',
        addressLocality: 'Erode',
        addressRegion: 'Tamil Nadu',
        postalCode: '638011',
        addressCountry: 'IN',
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'Zolo Funds',
      alternateName: 'ZoloFund',
      url: 'https://zolofunds.com',
      inLanguage: 'en-IN',
    },
  ];

  return (
    <html lang="en" className={inter.variable} data-theme={theme} suppressHydrationWarning>
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(structuredData),
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var h=window.location.host.toLowerCase();var isS=h.indexOf('samuraibuiness.in')!==-1||h.indexOf('samurai')!==-1;document.documentElement.setAttribute('data-theme',isS?'samurai':'zolofunds');}catch(e){}})();`,
          }}
        />
        <link rel="icon" href={withBasePath('/assets/logo-square-dark.png')} media="(prefers-color-scheme: dark)" />
        <link rel="icon" href={withBasePath('/assets/logo-square-light.png')} media="(prefers-color-scheme: light)" />
        <link rel="icon" href={withBasePath('/assets/logo.svg')} type="image/svg+xml" />
        <link rel="apple-touch-icon" href={withBasePath('/apple-touch-icon.png')} />
        <link
          rel="preload"
          href={withBasePath('/fonts/MaterialIconsOutlined-Regular.woff2')}
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </head>
      <body suppressHydrationWarning>
        <MonitorBanner />
        <AnnouncementProvider />
        {children}
        <div id="toast-container" className="toast-container"></div>
      </body>
    </html>
  );
}
