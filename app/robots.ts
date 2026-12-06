import type { MetadataRoute } from 'next';

const PUBLIC_ALLOW = [
  '/',
  '/home',
  '/products',
  '/solutions',
  '/pricing',
  '/security',
  '/about-us',
  '/contact',
  '/privacy',
  '/terms',
  '/refund',
  '/llms.txt',
  '/llms-full.txt',
];

const PRIVATE_DISALLOW = ['/api/', '/admin/', '/nidhi/', '/borrower/', '/portal/'];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: '*', allow: PUBLIC_ALLOW, disallow: PRIVATE_DISALLOW },
      { userAgent: 'OAI-SearchBot', allow: PUBLIC_ALLOW, disallow: PRIVATE_DISALLOW },
      { userAgent: 'ChatGPT-User', allow: PUBLIC_ALLOW, disallow: PRIVATE_DISALLOW },
      { userAgent: 'GPTBot', allow: PUBLIC_ALLOW, disallow: PRIVATE_DISALLOW },
      { userAgent: 'Google-Extended', allow: PUBLIC_ALLOW, disallow: PRIVATE_DISALLOW },
      { userAgent: 'ClaudeBot', allow: PUBLIC_ALLOW, disallow: PRIVATE_DISALLOW },
      { userAgent: 'Claude-Web', allow: PUBLIC_ALLOW, disallow: PRIVATE_DISALLOW },
      { userAgent: 'PerplexityBot', allow: PUBLIC_ALLOW, disallow: PRIVATE_DISALLOW },
      { userAgent: 'Applebot-Extended', allow: PUBLIC_ALLOW, disallow: PRIVATE_DISALLOW },
    ],
    sitemap: 'https://zolofunds.com/sitemap.xml',
  };
}
