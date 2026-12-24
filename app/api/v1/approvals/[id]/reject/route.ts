import { LOAN_PRECLOSE_REQUEST } from '@/lib/loanPreclosePolicy';
import { PrecloseRequestError, reviewLoanPrecloseRequest, precloseApprovalVisibility } from '@/lib/loanPrecloseRequests';
import { NextRequest } from 'next/server';
import prisma from '@/lib/db';
import { ok, fail } from '@/lib/api/v1-envelope';
import { requireMobileContext, scopedBranchWhere } from '@/lib/api/v1-auth';
import { modulePath } from '@/types/modules';
import { notifyUser } from '@/lib/notify/userNotify';

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireMobileContext(req);
  if (auth.response) return auth.response;
  if (auth.context.appType === 'chitfunds') {
    return fail('Not available in Chit Funds module', 403);
  }
  const ctx = auth.context;

  if (!['admin', 'superadmin', 'developer'].includes(ctx.role)) {
    return fail('Forbidden', 403);
  }

  const { id } = await params;

  try {
    const body = await req.json().catch(() => ({}));
    const note = body.note ? String(body.note) : null;

    // A. Check if this is a general approval request
    const requestWhere: any = {
      id,
      tenantId: ctx.tenantId,
      appType: ctx.appType,
      status: 'pending',
    };
    // Same scope as the approvals list: every staff role, active branch (SCOPE-15).
    if (ctx.branchId) {
      if (ctx.appType !== 'microlending') {
        requestWhere.requestedBy = { branchId: ctx.branchId };
      } else {
        requestWhere.OR = [
          { requestType: { not: LOAN_PRECLOSE_REQUEST }, requestedBy: { branchId: ctx.branchId } },
          await precloseApprovalVisibility(ctx.tenantId, ctx.appType, ctx.branchId),
        ];
      }
    }

    const request = await prisma.approvalRequest.findFirst({
      where: requestWhere,
    });

    if (request?.requestType === LOAN_PRECLOSE_REQUEST) {
      return ok(await reviewLoanPrecloseRequest(ctx, id, 'reject', note ?? ''));
    }

    if (request) {
      // Atomically claim — prevents reject overwriting approve (MON-04).
      const claimed = await prisma.approvalRequest.updateMany({
        where: { id, tenantId: ctx.tenantId, appType: ctx.appType, status: 'pending' },
        data: {
          status: 'rejected',
          reviewedById: ctx.userId,
          reviewNotes: note,
          reviewedAt: new Date(),
        },
      });
      if (claimed.count === 0) throw new Error('already_processed');

      const updated = await prisma.approvalRequest.findUnique({ where: { id } });

      await prisma.auditLog.create({
        data: {
          tenantId: ctx.tenantId,
          userId: ctx.userId,
          action: 'reject',
          entityType: request.entityType,
          entityId: request.entityId,
          newValue: JSON.stringify({ requestId: id, note }),
        },
      });

      // APR-02: tell the requester, same as the web reviewRequest.
      if (request.requestedById) {
        await notifyUser({
          tenantId: ctx.tenantId,
          appType: ctx.appType,
          targetUserId: request.requestedById,
          targetRole: 'agent',
          type: 'request_rejected',
          icon: 'cancel',
          title: 'Request rejected',
          message: `Your ${request.requestType.replace(/_/g, ' ')} request has been rejected.${note ? ` Note: ${note}` : ''}`,
          link: modulePath(ctx.appType, '/approvals'),
        }).catch(() => {});
      }

      return ok(updated);
    }

    // B. Check if this is a pending customer creation
    const customer = await prisma.customer.findFirst({
      where: { id, tenantId: ctx.tenantId, appType: ctx.appType, status: 'pending_review', ...scopedBranchWhere(ctx) },
    });

    if (customer) {
      // APR-02: a rejected registration becomes 'inactive' — the value web writes.
      await prisma.customer.update({
        where: { id },
        data: { status: 'inactive' },
      });

      await prisma.auditLog.create({
        data: {
          tenantId: ctx.tenantId,
          userId: ctx.userId,
          action: 'reject',
          entityType: 'customer',
          entityId: id,
          newValue: JSON.stringify({ action: 'reject_creation', status: 'inactive', note }),
        },
      });

      if (customer.agentId) {
        await notifyUser({
          tenantId: ctx.tenantId,
          branchId: customer.branchId,
          appType: ctx.appType,
          targetUserId: customer.agentId,
          type: 'customer_rejected',
          icon: 'cancel',
          title: 'Customer rejected',
          message: `Your customer ${customer.name} was not approved.${note ? ` Note: ${note}` : ''}`,
          link: modulePath(ctx.appType, '/customers'),
        }).catch(() => {});
      }

      return ok({ status: 'rejected' });
    }

    // C. Check if this is a pending loan request
    const loan = await prisma.loan.findFirst({
      where: { id, tenantId: ctx.tenantId, appType: ctx.appType, status: 'pending_review', ...scopedBranchWhere(ctx) },
    });

    if (loan) {
      if (loan.createdById === ctx.userId) return fail('Forbidden', 403);
      const result = await prisma.loan.updateMany({
        where: { id, tenantId: ctx.tenantId, appType: ctx.appType, branchId: loan.branchId, status: 'pending_review' },
        data: { status: 'rejected' },
      });
      if (!result.count) return fail('Conflict', 409);

      await prisma.auditLog.create({
        data: {
          tenantId: ctx.tenantId,
          userId: ctx.userId,
          action: 'reject',
          entityType: 'loan',
          entityId: id,
          newValue: JSON.stringify({ action: 'reject_creation', status: 'rejected', note }),
        },
      });

      if (loan.createdById) {
        await notifyUser({
          tenantId: ctx.tenantId,
          branchId: loan.branchId,
          appType: ctx.appType,
          targetUserId: loan.createdById,
          type: 'loan_rejected',
          icon: 'cancel',
          title: 'Loan rejected',
          message: `Loan ${loan.loanCode} has been rejected.${note ? ` Note: ${note}` : ''}`,
          link: modulePath(ctx.appType, '/loans'),
        }).catch(() => {});
      }

      return ok({ status: 'rejected' });
    }

    return fail('Approval target not found or already processed', 404);
  } catch (e: any) {
    if (e?.message === 'already_processed') return fail('Request already processed', 409);
    return fail(e?.message ?? 'Review failed', e instanceof PrecloseRequestError ? e.status : 500);
  }
}
