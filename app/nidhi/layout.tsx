import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getNidhiEdition, NIDHI_PRODUCT_NAME } from '@/lib/nidhi/edition';
import './workspace.css';

export const metadata: Metadata = {
  title: { absolute: NIDHI_PRODUCT_NAME },
  description: null,
  applicationName: NIDHI_PRODUCT_NAME,
  authors: null,
  creator: null,
  publisher: null,
  keywords: null,
  alternates: null,
  openGraph: null,
  twitter: null,
  icons: null,
  robots: { index: false, follow: false },
};

export default function NidhiLayout({ children }: { children: React.ReactNode }) {
  if (!getNidhiEdition()) notFound();
  return children;
}
