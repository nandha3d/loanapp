import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: [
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
        ],
        disallow: ['/api/', '/admin/', '/nidhi/', '/borrower/', '/portal/'],
      },
    ],
    sitemap: 'https://zolofunds.com/sitemap.xml',
  };
}
