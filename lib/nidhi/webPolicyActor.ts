import 'server-only';
import { NextRequest } from 'next/server';
import { auth } from '@/lib/auth';
import { issueMobileToken, requireMobileContext } from '@/lib/api/v1-auth';
import { isNidhiDemoAccessExpiredInTx, resolveNidhiAuthorityRole } from './authority';
import { getNidhiEdition, isNidhiStaffScope } from './edition';
import prisma from '@/lib/db';
import { type NidhiPolicyActor } from './policyStore';

export async function getNidhiWebStaffContext(branchId?: string) {
  const edition = getNidhiEdition();
  if (!edition) return null;
  const user = (await auth())?.user;
  if (!user?.id || !isNidhiStaffScope(edition, user)) return null;
  if (await isNidhiDemoAccessExpiredInTx(prisma, edition.tenantId, user.id)) return null;

  const token = await issueMobileToken({
    userId: user.id, tenantId: user.tenantId, branchId: user.branchId,
    appType: user.appType, role: user.role,
  });
  const { context } = await requireMobileContext(new NextRequest(new URL('/api/v1/auth/me', edition.origin), {
    headers: { authorization: `Bearer ${token}`, ...(branchId ? { 'x-branch-id': branchId } : {}) },
  }));
  if (!context?.branchId || (branchId && context.branchId !== branchId)) return null;
  return { ...context, branchId: context.branchId };
}

export async function getNidhiWebPolicyActor(branchId?: string): Promise<NidhiPolicyActor | null> {
  const context = await getNidhiWebStaffContext(branchId);
  if (!context) return null;

  const authority = await resolveNidhiAuthorityRole({
    tenantId: context.tenantId,
    branchId: context.branchId,
    userId: context.userId,
  });
  return authority ? context : null;
}
