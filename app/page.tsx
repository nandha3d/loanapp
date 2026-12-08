import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { modulePath } from '@/types/modules';
import type { Metadata } from 'next';
import ZoloFundsLanding from '@/components/zolofunds/ZoloFundsLanding';
import ZoloFundsShell, { zoloFundsMetadata } from '@/components/zolofunds/ZoloFundsShell';

async function isMarketingHost(): Promise<boolean> {
  const headerStore = await headers();
  const rawHost = headerStore.get('x-forwarded-host') || headerStore.get('host') || '';
  const host = rawHost.toLowerCase().split(':')[0];
  return host === 'zolofunds.com' || host === 'www.zolofunds.com';
}

export async function generateMetadata(): Promise<Metadata> {
  return (await isMarketingHost()) ? zoloFundsMetadata : {};
}

const LANDING_FAQ_JSONLD = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: [
    {
      '@type': 'Question',
      name: 'How does Zolo Funds prevent field collection agents from pocketing collected cash?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Every collection requires GPS verification near the customer location, instant WhatsApp or Bluetooth thermal receipt confirmation, and mandatory day-end manager cash handover reconciliation.',
      },
    },
    {
      '@type': 'Question',
      name: 'Does Zolo Funds support Chit Fund auctions, auto-bidding, and Chit Funds Act 1982 compliance?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Yes. Zolo Funds supports live Poker-Table & sealed chit auctions, intelligent customer proxy auto-bidding (Max Cap & Compulsory Win), WhatsApp PDF period reports, multi-language voice callouts, and state-wise statutory registers.',
      },
    },
    {
      '@type': 'Question',
      name: 'Can we import our existing borrower ledgers and active loans from Excel?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Yes. Zolo Funds includes Excel/CSV bulk import templates for customer KYC, active loans, chit subscribers, and payment schedules.',
      },
    },
    {
      '@type': 'Question',
      name: 'Does Zolo Funds offer personal loans directly to the public?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'No. Zolo Funds is enterprise B2B operations software for finance staff and chit fund companies, and never lends directly to consumers.',
      },
    },
  ],
};

export default async function Home() {
  const isMarketingDomain = await isMarketingHost();

  const session = await auth();

  if (!session?.user) {
    if (isMarketingDomain) {
      return (
        <ZoloFundsShell>
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(LANDING_FAQ_JSONLD) }}
          />
          <ZoloFundsLanding />
        </ZoloFundsShell>
      );
    }
    redirect('/login');
  }

  const role = (session.user as any).role;

  if (role === 'superadmin' || role === 'developer') {
    redirect('/portal');
  }

  if (role === 'admin' || role === 'agent') {
    const { getActiveModules } = await import('@/lib/branch');
    const modules = await getActiveModules();
    if (modules.length > 1) {
      redirect('/portal');
    }
    const module = modules[0] ?? 'microlending';
    redirect(modulePath(module, role === 'agent' ? '/agent-dashboard' : '/dashboard'));
  }
  
  redirect('/portal');
}
