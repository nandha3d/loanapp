import { NextResponse } from 'next/server';
import prisma from '@/lib/db';
import { getNidhiCustomerProfile, getNidhiEdition } from '@/lib/nidhi/edition';

export const dynamic = 'force-dynamic';

export async function GET() {
  let edition: ReturnType<typeof getNidhiEdition> = null;
  let profile: ReturnType<typeof getNidhiCustomerProfile> = null;
  try {
    edition = getNidhiEdition();
    profile = getNidhiCustomerProfile();
  } catch {
    return NextResponse.json(
      { ok: false, db: 'config_invalid', productionExecutionDisabled: true, timestamp: new Date().toISOString() },
      { status: 503 },
    );
  }

  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json(
      {
        ok: true,
        db: 'connected',
        edition: edition?.id ?? 'ZOLOFUND',
        workspace: profile?.workspace ?? null,
        demoMode: profile?.workspace === 'hosted_demo' ? profile.demoMode : null,
        productionExecutionDisabled: true,
        version: '1.0.0',
        timestamp: new Date().toISOString(),
      },
      { status: 200, headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch {
    return NextResponse.json(
      {
        ok: false,
        db: 'unreachable',
        edition: edition?.id ?? 'ZOLOFUND',
        workspace: profile?.workspace ?? null,
        productionExecutionDisabled: true,
        timestamp: new Date().toISOString(),
      },
      { status: 503, headers: { 'Cache-Control': 'private, no-store' } },
    );
  }
}
