import { fail, ok } from '@/lib/api/v1-envelope';
import prisma from '@/lib/db';
import { nidhiReference } from '@/lib/nidhi/approvalIntent';
import { assertNidhiCustomerMutationAllowed, getNidhiCustomerWorkspace } from '@/lib/nidhi/customerWorkspace';
import { getOnboardingCase, readOnboardingDocument, updateOnboarding, uploadOnboardingDocument } from '@/lib/nidhi/membership/onboarding';
import { onboardingCommand, onboardingUpload } from '@/lib/nidhi/membership/onboardingContract';
import { onboardingEnabled } from '@/lib/nidhi/membership/onboardingPolicy';
import { NIDHI_EVIDENCE_MAX_BYTES } from '@/lib/nidhi/regulatoryDocRules';
import { z } from 'zod';

type Workspace = Extract<Awaited<ReturnType<typeof getNidhiCustomerWorkspace>>, { status: 'ready' }>;

function noStore(response: Response) {
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}

function errorResponse(error: unknown) {
  const code = error instanceof Error && /^NIDHI_[A-Z0-9_]+$/.test(error.message) ? error.message :
    error instanceof z.ZodError || error instanceof SyntaxError ? 'NIDHI_ONBOARDING_INVALID' : 'NIDHI_ONBOARDING_UNAVAILABLE';
  return noStore(fail(code, code.endsWith('NOT_FOUND') ? 404 : code.endsWith('STALE') || code.endsWith('CONFLICT') ? 409 :
    code.endsWith('DENIED') || code.endsWith('READ_ONLY') || code.endsWith('PROHIBITED') ? 403 :
      code.endsWith('SIZE_INVALID') ? 413 : code === 'NIDHI_ONBOARDING_UNAVAILABLE' ? 500 : 400));
}

export async function getOnboardingResponse(request: Request, result: Workspace) {
  try {
    if (!(await onboardingEnabled(prisma, result.staff.tenantId))) return noStore(fail('NIDHI_ROUTE_DISABLED', 404));
    const params = new URL(request.url).searchParams;
    const caseId = nidhiReference.parse(params.get('caseId'));
    const role = result.workspace.financialAuthority.reviewer;
    const documentId = params.get('documentId');
    if (!documentId) return noStore(ok(await getOnboardingCase(result.staff, role, caseId)));
    const artifact = await readOnboardingDocument(result.staff, role, caseId,
      nidhiReference.parse(params.get('revisionId')), nidhiReference.parse(documentId));
    const disposition = params.get('download') === '1' ? 'attachment' : 'inline';
    return noStore(new Response(new Uint8Array(artifact.content), {
      headers: {
        'Content-Type': artifact.mimeType, 'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox; frame-ancestors 'self'",
        'Content-Disposition': disposition + "; filename*=UTF-8''" + encodeURIComponent(artifact.name),
      },
    }));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function postOnboardingResponse(request: Request, result: Workspace, mediaType: string) {
  try {
    if (!(await onboardingEnabled(prisma, result.staff.tenantId))) return noStore(fail('NIDHI_ROUTE_DISABLED', 404));
    await assertNidhiCustomerMutationAllowed(result, 'membershipOnboarding');
    if (mediaType !== 'multipart/form-data') {
      const command = onboardingCommand.parse(await request.json());
      return noStore(ok(await updateOnboarding(result.staff, command)));
    }
    if (result.workspace.financialAuthority.reviewer !== 'maker') return noStore(fail('NIDHI_POLICY_AUTHORITY_DENIED', 403));
    if (!request.body || Number(request.headers.get('content-length') ?? 0) > NIDHI_EVIDENCE_MAX_BYTES) {
      throw new Error('NIDHI_EVIDENCE_SIZE_INVALID');
    }
    const chunks: Uint8Array[] = [];
    let size = 0;
    const reader = request.body.getReader();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > NIDHI_EVIDENCE_MAX_BYTES) {
          await reader.cancel();
          throw new Error('NIDHI_EVIDENCE_SIZE_INVALID');
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    const form = await new Response(new Uint8Array(Buffer.concat(chunks, size)), {
      headers: { 'Content-Type': request.headers.get('content-type')! },
    }).formData();
    const [file] = form.getAll('proof');
    const [metadata] = form.getAll('metadata');
    if (!(file instanceof File) || typeof metadata !== 'string' || [...form].length !== 2) {
      return noStore(fail('NIDHI_ONBOARDING_INVALID', 400));
    }
    return noStore(ok(await uploadOnboardingDocument(result.staff, onboardingUpload.parse(JSON.parse(metadata)), file)));
  } catch (error) {
    return errorResponse(error);
  }
}
