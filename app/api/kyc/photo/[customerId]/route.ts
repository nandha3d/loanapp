import { NextRequest } from 'next/server';
import fs from 'node:fs/promises';
import path from 'node:path';
import prisma from '@/lib/db';
import { resolveActor } from '@/lib/api/dualAuth';
import { kycCustomerWhere } from '@/lib/kyc';

/**
 * GET /api/kyc/photo/[customerId]
 * Authenticated, 4-axis-scoped private KYC Aadhaar photo stream (SEC-3, ILP-REQ-040).
 * Replaces unauthenticated static serving under public/kyc-photos/.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ customerId: string }> },
) {
  const ctx = await resolveActor(req);
  if (!ctx) return new Response('Unauthorized', { status: 401 });

  const { customerId } = await params;
  const safeId = path.basename(customerId).replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) return new Response('Not found', { status: 404 });

  const customer = await prisma.customer.findFirst({
    where: kycCustomerWhere(ctx, safeId),
    select: { id: true },
  });
  if (!customer) return new Response('Not found', { status: 404 });

  const filePath = path.join(
    process.cwd(),
    'storage',
    'private',
    'kyc-photos',
    ctx.tenantId,
    `${safeId}-aadhaar-photo.jpg`,
  );

  try {
    const bytes = await fs.readFile(filePath);
    return new Response(new Uint8Array(bytes), {
      status: 200,
      headers: {
        'Content-Type': 'image/jpeg',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return new Response('Not found', { status: 404 });
  }
}
