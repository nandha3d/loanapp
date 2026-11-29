import { randomBytes } from 'node:crypto';
import fs from 'node:fs/promises';
import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import prisma from '@/lib/db';
import { fail, ok } from '@/lib/api/v1-envelope';
import { checkRateLimit, routeKey } from '@/lib/rateLimit';
import {
  detectMimeTypeFromBytes,
  maxUploadSizeFor,
  resolveTenantUploadPath,
  storeTenantUpload,
  uploadBaseDir,
  validateFileBytes,
} from '@/lib/fileUpload';
import { playEvidenceSettingKey } from '@/lib/playStaff/verification';

const EVIDENCE_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

async function getVerificationActor() {
  const session = await auth();
  const user = session?.user as { id?: string; tenantId?: string } | undefined;
  if (!user?.id || !user.tenantId) return null;
  return prisma.user.findFirst({
    where: {
      id: user.id,
      tenantId: user.tenantId,
      role: 'superadmin',
      status: 'active',
      deletedAt: null,
      tenant: { status: 'active', deletedAt: null },
    },
    select: { id: true, tenantId: true },
  });
}

function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  const expectedHost = request.headers.get('host');
  return Boolean(origin && expectedHost && URL.canParse(origin) && new URL(origin).host === expectedHost);
}

/**
 * POST /api/admin/play-staff-verification/evidence
 * Stores compliance evidence in tenant-isolated private storage and returns
 * an opaque reference (`psv_<24hex>`) safe for PlayStaffVerification.evidenceRef.
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return fail('Forbidden', 403);
  const actor = await getVerificationActor();
  if (!actor) return fail('Forbidden', 403);

  const rl = await checkRateLimit(routeKey('play-evidence-upload', actor.id), {
    limit: 20,
    windowMs: 10 * 60 * 1000,
  });
  if (!rl.allowed) return fail('Too many uploads', 429);

  const formData = await request.formData().catch(() => null);
  const file = formData?.get('file') as File | null;
  if (!file) return fail('No file provided', 400);

  if (!EVIDENCE_MIME_TYPES.has(file.type)) {
    return fail('Only PDF, JPEG, PNG, or WebP evidence files are allowed', 400);
  }
  if (file.size > maxUploadSizeFor(file.type)) {
    return fail('File exceeds the 5 MB limit', 400);
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  let effectiveMime = file.type;
  if (!validateFileBytes(buffer, effectiveMime)) {
    const detected = detectMimeTypeFromBytes(buffer);
    if (detected && EVIDENCE_MIME_TYPES.has(detected)) {
      effectiveMime = detected;
    } else {
      return fail('Invalid file signature', 400);
    }
  }

  const stored = await storeTenantUpload({
    tenantId: actor.tenantId,
    scopes: ['play-evidence'],
    prefix: 'evidence',
    mimeType: effectiveMime,
    buffer,
  });

  const evidenceRef = `psv_${randomBytes(12).toString('hex')}`;
  const settingKey = playEvidenceSettingKey(evidenceRef);

  await prisma.$transaction(async (tx) => {
    await tx.appSetting.upsert({
      where: { tenantId_key: { tenantId: actor.tenantId, key: settingKey } },
      create: {
        tenantId: actor.tenantId,
        key: settingKey,
        value: JSON.stringify({
          fileName: stored.fileName,
          mimeType: effectiveMime,
          uploadedBy: actor.id,
          uploadedAt: new Date().toISOString(),
        }),
      },
      update: {
        value: JSON.stringify({
          fileName: stored.fileName,
          mimeType: effectiveMime,
          uploadedBy: actor.id,
          uploadedAt: new Date().toISOString(),
        }),
      },
    });

    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.id,
        action: 'upload_play_evidence',
        entityType: 'play_staff_verification_evidence',
        entityId: evidenceRef,
        newValue: JSON.stringify({ mimeType: effectiveMime }),
      },
    });
  });

  const response = ok({ evidenceRef });
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}

/**
 * GET /api/admin/play-staff-verification/evidence?ref=psv_...
 * Streams tenant-owned compliance evidence resolved from an opaque reference.
 */
export async function GET(request: Request) {
  const actor = await getVerificationActor();
  if (!actor) return fail('Forbidden', 403);

  const url = new URL(request.url);
  const ref = url.searchParams.get('ref')?.trim() ?? '';
  let settingKey: string;
  try {
    settingKey = playEvidenceSettingKey(ref);
  } catch {
    return fail('Evidence not found', 404);
  }

  const record = await prisma.appSetting.findUnique({
    where: { tenantId_key: { tenantId: actor.tenantId, key: settingKey } },
    select: { value: true },
  });
  if (!record) return fail('Evidence not found', 404);

  let parsed: { fileName?: string; mimeType?: string } = {};
  try {
    parsed = JSON.parse(record.value) as { fileName?: string; mimeType?: string };
  } catch {
    return fail('Evidence metadata invalid', 500);
  }
  if (!parsed.fileName || !parsed.mimeType) return fail('Evidence not found', 404);

  const filePath = resolveTenantUploadPath({
    baseDir: uploadBaseDir(),
    tenantId: actor.tenantId,
    scopes: ['play-evidence'],
    fileName: parsed.fileName,
  });

  const bytes = await fs.readFile(filePath).catch(() => null);
  if (!bytes) return fail('Evidence file missing', 404);

  await prisma.auditLog.create({
    data: {
      tenantId: actor.tenantId,
      userId: actor.id,
      action: 'view_play_evidence',
      entityType: 'play_staff_verification_evidence',
      entityId: ref,
    },
  });

  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      'Content-Type': parsed.mimeType,
      'Content-Disposition': `inline; filename="${parsed.fileName}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
