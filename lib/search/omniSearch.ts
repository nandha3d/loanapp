import prisma from '@/lib/db';
import { buildAgentCustomerAccessWhere, loanAccessWhere } from '@/lib/loanPolicy';
import { scopedBranchWhere, type MobileApiContext } from '@/lib/api/v1-auth';
import { maskAadharNumber } from '@/lib/pii';

/**
 * Pure privacy guard (ILP-REQ-018, ILP-REQ-034).
 * Rejects plaintext 12-digit Aadhaar numbers (plain, spaced, or hyphenated)
 * so omni-search never queries or echoes raw Aadhaar identifiers.
 */
export function containsRawAadhaarPattern(input: string): boolean {
  const trimmed = (input || '').trim();
  if (!trimmed) return false;
  if (/^\d{4}[\s-]?\d{4}[\s-]?\d{4}$/.test(trimmed)) return true;
  if (/(?<!\d)\d{12}(?!\d)/.test(trimmed.replace(/[\s-]/g, '')) && /^\d[\d\s-]{10,16}\d$/.test(trimmed)) {
    return true;
  }
  return false;
}

export type OmniSearchType = 'customer' | 'loan' | 'vehicle';

export interface OmniSearchResultItem {
  type: OmniSearchType;
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  href: string;
  maskedIdentifier?: string | null;
}

export interface OmniSearchResponse {
  query: string;
  blockedReason?: 'aadhaar_not_allowed';
  results: OmniSearchResultItem[];
  total: number;
}

export async function runOmniSearch(
  ctx: Pick<MobileApiContext, 'tenantId' | 'appType' | 'branchId' | 'role' | 'userId'>,
  rawQuery: string,
  opts?: { types?: OmniSearchType[]; limit?: number },
): Promise<OmniSearchResponse> {
  const query = rawQuery.trim().slice(0, 80);
  if (query.length < 2) {
    return { query, results: [], total: 0 };
  }

  if (containsRawAadhaarPattern(query)) {
    // Do NOT echo back raw Aadhaar in logs or errors.
    return { query: '', blockedReason: 'aadhaar_not_allowed', results: [], total: 0 };
  }

  const limit = Math.min(Math.max(opts?.limit ?? 8, 1), 20);
  const allowedTypes: OmniSearchType[] = opts?.types?.length
    ? opts.types
    : ctx.appType === 'autofinance'
      ? ['loan', 'customer', 'vehicle']
      : ['loan', 'customer'];

  const results: OmniSearchResultItem[] = [];

  if (allowedTypes.includes('customer')) {
    const custWhere: any = {
      tenantId: ctx.tenantId,
      appType: ctx.appType,
      AND: [
        ctx.role === 'agent'
          ? buildAgentCustomerAccessWhere({ userId: ctx.userId })
          : scopedBranchWhere(ctx as MobileApiContext),
        {
          OR: [
            { name: { contains: query } },
            { phone: { contains: query } },
            { customerCode: { contains: query } },
          ],
        },
      ],
    };
    const customers = await prisma.customer.findMany({
      where: custWhere,
      take: limit,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        customerCode: true,
        phone: true,
        status: true,
        aadharNumber: true,
      },
    });
    for (const c of customers) {
      const masked = c.aadharNumber ? maskAadharNumber(c.aadharNumber) : null;
      results.push({
        type: 'customer',
        id: c.id,
        title: c.name,
        subtitle: `${c.customerCode} · ${c.phone}`,
        badge: c.status,
        href: `/${ctx.appType}/customers/${c.id}`,
        maskedIdentifier: masked,
      });
    }
  }

  if (allowedTypes.includes('loan')) {
    const loanWhere: any = {
      AND: [
        loanAccessWhere(ctx as MobileApiContext),
        {
          OR: [
            { loanCode: { contains: query } },
            { customer: { is: { name: { contains: query } } } },
            { customer: { is: { phone: { contains: query } } } },
            { customer: { is: { customerCode: { contains: query } } } },
            ...(ctx.appType === 'autofinance'
              ? [{ vehicle: { is: { registrationNo: { contains: query } } } }]
              : []),
          ],
        },
      ],
    };
    const loans = await prisma.loan.findMany({
      where: loanWhere,
      take: limit,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        loanCode: true,
        principal: true,
        status: true,
        frequency: true,
        customer: { select: { name: true, customerCode: true } },
      },
    });
    for (const l of loans) {
      results.push({
        type: 'loan',
        id: l.id,
        title: `${l.loanCode} · ${l.customer.name}`,
        subtitle: `${l.customer.customerCode} · ${l.frequency} · ₹${Math.round(Number(l.principal)).toLocaleString('en-IN')}`,
        badge: l.status,
        href: `/${ctx.appType}/loans/${l.id}`,
      });
    }
  }

  if (allowedTypes.includes('vehicle') && ctx.appType === 'autofinance') {
    const vehicles = await prisma.vehicle.findMany({
      where: {
        tenantId: ctx.tenantId,
        ...(ctx.branchId ? { branchId: ctx.branchId } : {}),
        OR: [
          { registrationNo: { contains: query } },
          { make: { contains: query } },
          { model: { contains: query } },
        ],
      },
      take: limit,
      select: {
        id: true,
        registrationNo: true,
        make: true,
        model: true,
        status: true,
      },
    });
    for (const v of vehicles) {
      results.push({
        type: 'vehicle',
        id: v.id,
        title: v.registrationNo,
        subtitle: `${v.make} ${v.model}`.trim(),
        badge: v.status || 'active',
        href: `/${ctx.appType}/vehicles/${v.id}`,
      });
    }
  }

  return {
    query,
    results: results.slice(0, limit * 2),
    total: results.length,
  };
}
