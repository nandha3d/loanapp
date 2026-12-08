import type { Metadata } from 'next';
import ZoloFundsShell, { zoloFundsMetadata } from '@/components/zolofunds/ZoloFundsShell';

export const metadata: Metadata = {
  ...zoloFundsMetadata,
  alternates: { canonical: 'https://zolofunds.com' },
  robots: { index: false, follow: true },
};

export default function ZoloFundsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <ZoloFundsShell>{children}</ZoloFundsShell>;
}
