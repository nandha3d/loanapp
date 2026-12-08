import type { Metadata } from 'next';
import { Outfit, Plus_Jakarta_Sans } from 'next/font/google';

const outfit = Outfit({
  subsets: ['latin'],
  variable: '--font-heading',
  display: 'swap',
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-body',
  display: 'swap',
});

// Shared by app/zolofunds/layout.tsx and app/page.tsx (which renders the
// landing for the zolofunds.com host directly — see proxy.ts marketing block).
export const zoloFundsMetadata: Metadata = {
  title: 'Zolo Funds — Chit Fund, Lending & Daily Collection ERP for India',
  description:
    'All-in-one B2B software for chit fund companies, daily finance (vasool / pigmy), microfinance, gold loans, and auto finance in India. Live & proxy auto-bid chit auctions, WhatsApp PDF reports, GPS agent + customer tracking, CRIF/CIBIL checks, and offline Android sync.',
  alternates: { canonical: 'https://zolofunds.com' },
  keywords: [
    'chit fund software India',
    'chit fund auction software',
    'online chit fund auto bidding software',
    'Chit Funds Act 1982 software',
    'chitty software Kerala',
    'seettu software Tamil Nadu',
    'daily finance software',
    'vasool collection app',
    'thandal software',
    'pigmy collection software',
    'nidhi company software',
    'microfinance software India',
    'loan management software',
    'GPS field collection tracking',
    'gold loan software',
    'auto finance software',
  ],
};

export default function ZoloFundsShell({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className={`${outfit.variable} ${plusJakarta.variable}`}>
      {children}
    </div>
  );
}
