import { siteConfig } from './seo';

/** Renders a JSON-LD <script>. Safe: data is our own static object. */
function Ld({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}

/**
 * Site-wide structured data: Organization + the SoftwareApplication itself +
 * the WebSite (with a search action). Rendered once in the marketing layout so
 * it appears on every public page.
 */
export function SiteJsonLd() {
  // Global Organization, SoftwareApplication, and WebSite JSON-LD live in
  // root app/layout.tsx to avoid duplicate conflicting schemas on marketing pages.
  return null;
}

/** FAQPage structured data — drives FAQ rich snippets in search results. */
export function FaqJsonLd({ items }: { items: { q: string; a: string }[] }) {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((it) => ({
      '@type': 'Question',
      name: it.q,
      acceptedAnswer: { '@type': 'Answer', text: it.a },
    })),
  };
  return <Ld data={data} />;
}

/** BreadcrumbList structured data for inner pages. */
export function BreadcrumbJsonLd({ name, path }: { name: string; path: string }) {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${siteConfig.url}/home` },
      { '@type': 'ListItem', position: 2, name, item: `${siteConfig.url}${path}` },
    ],
  };
  return <Ld data={data} />;
}
