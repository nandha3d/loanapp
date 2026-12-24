import { LOAN_PRECLOSE_REQUEST } from '@/lib/loanPreclosePolicy';
import { PrecloseRequestError, reviewLoanPrecloseRequest, precloseApprovalVisibility } from '@/lib/loanPrecloseRequests';
import { NextRequest } from 'next/server';
import prisma from '@/lib/db';
import { ok, fail, failWithData } from '@/lib/api/v1-envelope';
import { reportBlockedPendingLoan } from '@/lib/loanFunding';
import { requireMobileContext, scopedBranchWhere } from '@/lib/api/v1-auth';
import { encryptAadharNumber } from '@/lib/pii';
import { correctInstalmentPaymentInTx } from '@/lib/collectionWrite';
import { postSettledCollections, settleAgentCashInTx, type SettlementResult } from '@/lib/cashSettlement';
import { calculateLoanPreview } from '@/lib/loanCalculator';
import { calculateEndDate } from '@/lib/utils';
import { hasFinancialActivity } from '@/lib/repayments';
import { disburseFromAgent, disburseFromBranch } from '@/lib/wallet';
import { CUSTOMER_EDIT_ALLOW_LIST } from '@/lib/customers/editPolicy';
import { modulePath } from '@/types/modules';
import { notifyUser } from '@/lib/notify/userNotify';


const LOAN_EDIT_ALLOW_LIST = new Set([
  'principal', 'deductionType', 'deduction', 'frequency', 'tenure', 
  'startDate', 'penaltyRate', 'voucherRef', 'loanType', 'collateralDetails',
  'dueDay',
  'guarantorName', 'guarantorPhone', 'guarantorAadhar', 'guarantorAddress', 'guarantorRelation', 'guarantorId',
]);

const COLLECTION_EDIT_ALLOW_LIST = new Set([
  'requestedAmount'
]);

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
      return ok(await reviewLoanPrecloseRequest(ctx, id, 'approve', note ?? ''));
    }

    if (request) {
      // Cash settled by a cash_handover approval; its GL posts after commit (ACC-7).
      let settledCash: SettlementResult | null = null;
      const settleActor = { tenantId: ctx.tenantId, appType: ctx.appType, userId: ctx.userId, branchId: ctx.branchId ?? null };
      const result = await prisma.$transaction(async (tx) => {
        // Atomically claim — prevents double-approve debiting agent float twice (MON-04).
        const claimed = await tx.approvalRequest.updateMany({
          where: { id: request.id, tenantId: ctx.tenantId, appType: ctx.appType, status: 'pending' },
          data: {
            status: 'approved',
            reviewedById: ctx.userId,
            reviewedAt: new Date(),
            reviewNotes: note,
          },
        });
        if (claimed.count === 0) throw new Error('already_processed');

        if (request.requestType === 'customer_edit' && request.entityType === 'customer') {
          // Verify target customer belongs to tenant + appType
          const customer = await tx.customer.findFirst({
            where: { id: request.entityId, tenantId: ctx.tenantId, appType: ctx.appType },
            select: { id: true },
          });
          if (!customer) {
            throw new Error('Target customer not found in this tenant/app');
          }

          const staleApprovedRequest = await tx.approvalRequest.findFirst({
            where: {
              id: { not: request.id },
              tenantId: ctx.tenantId,
              appType: ctx.appType,
              requestType: 'customer_edit',
              entityType: 'customer',
              entityId: request.entityId,
              status: 'approved',
              reviewedAt: { gt: request.createdAt },
            },
            select: { id: true },
          });
          if (staleApprovedRequest) {
            await tx.approvalRequest.update({
              where: { id: request.id },
              data: {
                status: 'rejected',
                reviewedById: ctx.userId,
                reviewedAt: new Date(),
                reviewNotes: note || 'Rejected as stale: another queued edit was already approved.',
              },
            });
            return { isStale: true };
          }

          const rawChanges = JSON.parse(request.requestedChanges);
          const safeChanges: Record<string, unknown> = {};
          for (const [key, value] of Object.entries(rawChanges)) {
            if (CUSTOMER_EDIT_ALLOW_LIST.has(key)) {
              if (key === 'profilePhoto' || key === 'photoUrl' || key === 'photo') {
                safeChanges.profilePhoto = value;
              } else {
                safeChanges[key] = key === 'aadharNumber'
                  ? encryptAadharNumber(String(value || ''))
                  : value;
              }
            }
          }
          if (safeChanges.lat != null && safeChanges.lng != null) {
            safeChanges.lat = Number(safeChanges.lat);
            safeChanges.lng = Number(safeChanges.lng);
            safeChanges.geocodedAt = new Date();
          }
          await tx.customer.update({
            where: { id: request.entityId, tenantId: ctx.tenantId },
            data: safeChanges,
          });
          if (safeChanges.lat != null && safeChanges.lng != null) {
            try {
              const cust = await tx.customer.findUnique({ where: { id: request.entityId }, select: { address: true } });
              await tx.customerGeocode.upsert({
                where: { customerId: request.entityId },
                update: {
                  latitude: Number(safeChanges.lat),
                  longitude: Number(safeChanges.lng),
                  accuracy: 'manual',
                  rawAddress: (safeChanges.address as string) || cust?.address || '',
                  geocodedAt: new Date(),
                },
                create: {
                  customerId: request.entityId,
                  tenantId: ctx.tenantId,
                  latitude: Number(safeChanges.lat),
                  longitude: Number(safeChanges.lng),
                  accuracy: 'manual',
                  source: 'manual',
                  rawAddress: (safeChanges.address as string) || cust?.address || '',
                },
              });
            } catch (err) {
              console.error('CustomerGeocode upsert on approval failed:', err);
            }
          }
        } else if (request.requestType === 'edit_collection') {
          const rawChanges = JSON.parse(request.requestedChanges);
          const requestedAmount = rawChanges.requestedAmount;
          if (requestedAmount === undefined || isNaN(Number(requestedAmount)) || Number(requestedAmount) < 0) {
            throw new Error('Invalid collection edit request: missing or invalid requestedAmount');
          }
          await correctInstalmentPaymentInTx(tx, {
            tenantId: ctx.tenantId,
            appType: ctx.appType,
            userId: ctx.userId,
            branchId: ctx.branchId,
            role: ctx.role,
          }, {
            instalmentId: request.entityId,
            correctedAmount: Number(requestedAmount),
            remarks: `Approved collection edit request: ${note || request.reason || ''}`.trim(),
          });
        } else if (request.requestType === 'loan_edit' && request.entityType === 'loan') {
          const loan = await tx.loan.findFirst({
            where: { id: request.entityId, tenantId: ctx.tenantId, appType: ctx.appType, ...scopedBranchWhere(ctx) },
            include: { guarantor: true },
          });
          if (!loan) throw new Error('Target loan not found');

          // APR-02: only allow-listed loan fields are applied (as declared).
          const changes: Record<string, any> = Object.fromEntries(
            Object.entries(JSON.parse(request.requestedChanges || '{}')).filter(([k]) => LOAN_EDIT_ALLOW_LIST.has(k)),
          );
          const principal = changes.principal !== undefined ? Number(changes.principal) : Number(loan.principal);
          const interestType = changes.deductionType !== undefined ? changes.deductionType : loan.deductionType;
          const rate = changes.deduction !== undefined ? Number(changes.deduction) : Number(loan.deduction);
          const frequency = changes.frequency !== undefined ? changes.frequency : loan.frequency;
          const tenure = changes.tenure !== undefined ? Number(changes.tenure) : Number(loan.tenure);
          const startDateStr = changes.startDate !== undefined ? changes.startDate : new Date(loan.startDate).toISOString().slice(0, 10);
          const penaltyRate = changes.penaltyRate !== undefined ? Number(changes.penaltyRate) : Number(loan.penaltyRate);
          const voucherRef = changes.voucherRef !== undefined ? changes.voucherRef : loan.voucherRef;
          const loanType = changes.loanType !== undefined ? changes.loanType : loan.loanType;
          const collateralDetails = changes.collateralDetails !== undefined ? changes.collateralDetails : loan.collateralDetails;
          const dueDay = changes.dueDay !== undefined ? (changes.dueDay === null ? null : Number(changes.dueDay)) : loan.dueDay;

          const startDate = new Date(startDateStr);
          const endDate = calculateEndDate(startDate, frequency, tenure);
          const calculation = calculateLoanPreview({
            principal,
            interestType,
            interestRate: rate,
            tenure,
            frequency,
            startDate,
            dueDay: dueDay ?? undefined,
          });
          const disbursed = calculation.disbursedAmount;
          const totalPayable = calculation.totalPayable;
          const perInstalment = calculation.perInstalment;
          const deduction = calculation.deduction;

          let currentGuarantorId = loan.guarantorId;
          const guarantorName = changes.guarantorName !== undefined ? changes.guarantorName : loan.guarantor?.name;
          const guarantorPhone = changes.guarantorPhone !== undefined ? changes.guarantorPhone : loan.guarantor?.phone;
          const guarantorAadhar = changes.guarantorAadhar !== undefined ? changes.guarantorAadhar : loan.guarantor?.aadharNumber;
          const guarantorAddress = changes.guarantorAddress !== undefined ? changes.guarantorAddress : loan.guarantor?.address;
          const guarantorRelation = changes.guarantorRelation !== undefined ? changes.guarantorRelation : loan.guarantor?.relation;

          if (guarantorName || guarantorPhone || guarantorAadhar) {
            if (currentGuarantorId) {
              await tx.guarantor.update({
                where: { id: currentGuarantorId },
                data: {
                  name: guarantorName || '',
                  phone: guarantorPhone || '',
                  aadharNumber: guarantorAadhar || null,
                  address: guarantorAddress || null,
                  relation: guarantorRelation || null
                }
              });
            } else {
              const newG = await tx.guarantor.create({
                data: {
                  customerId: loan.customerId,
                  name: guarantorName || '',
                  phone: guarantorPhone || '',
                  aadharNumber: guarantorAadhar || null,
                  address: guarantorAddress || null,
                  relation: guarantorRelation || null
                }
              });
              currentGuarantorId = newG.id;
            }
          }

          const coreChanged = 
            Number(loan.principal) !== principal ||
            Number(loan.tenure) !== tenure ||
            loan.frequency !== frequency ||
            loan.dueDay !== dueDay ||
            new Date(loan.startDate).getTime() !== startDate.getTime() ||
            loan.deductionType !== interestType ||
            Number(loan.deduction) !== rate;

          await tx.loan.update({
            where: { id: loan.id },
            data: {
              principal,
              deduction,
              deductionType: interestType,
              disbursed,
              frequency,
              tenure,
              startDate,
              endDate,
              dueDay,
              perInstalment,
              penaltyRate,
              voucherRef,
              loanType,
              collateralDetails,
              totalPayable,
              guarantorId: currentGuarantorId,
              totalInstalments: tenure
            }
          });

          if (coreChanged) {
            if (await hasFinancialActivity(loan.id)) {
              throw new Error('Instalment schedule cannot be regenerated: loan has recorded repayments.');
            }
            await tx.instalment.deleteMany({ where: { loanId: loan.id } });
            const instalments = calculation.schedule.map((item) => ({
              loanId: loan.id,
              instalmentNo: item.instalmentNo,
              dueDate: item.dueDate,
              dueAmount: item.dueAmount,
              status: 'upcoming' as const,
            }));
            await tx.instalment.createMany({ data: instalments });
            await tx.loan.update({
              where: { id: loan.id },
              data: { paidCount: 0 },
            });
          }
        } else if (request.requestType === 'cash_handover') {
          const daily = await tx.dailyCollection.update({
            where: { id: request.entityId },
            data: {
              status: 'settled',
              lockedAt: new Date(),
            },
          });
          const rawChanges = JSON.parse(request.requestedChanges || '{}');
          const handoverAmount = Number(rawChanges.amount ?? daily.totalCollected ?? 0);
          if (handoverAmount > 0) {
            // The one settlement path (lib/cashSettlement.ts, STRUCT-3).
            settledCash = await settleAgentCashInTx(tx, settleActor, {
              agentId: daily.agentId,
              amount: handoverAmount,
              note: `Cash handover approved: ${note || request.reason || ''}`.trim(),
            });
          }
        } else if (request.requestType === 'penalty_waive' && request.entityType === 'penalty') {
          const rawChanges = JSON.parse(request.requestedChanges || '{}');
          const waiveAmount = rawChanges.amount !== undefined ? Number(rawChanges.amount) : undefined;
          const { waivePenalty } = await import('@/lib/penalties');
          await waivePenalty({
            tenantId: ctx.tenantId,
            appType: ctx.appType,
            branchId: ctx.branchId,
            userId: ctx.userId,
            role: ctx.role,
            penaltyId: request.entityId,
            amount: waiveAmount,
            reason: `Approved waiver request: ${note || request.reason || ''}`.trim(),
            prismaClient: tx,
          });
        }
      });

      if (settledCash) await postSettledCollections(settleActor, settledCash);

      if (result && typeof result === 'object' && 'isStale' in result && (result as any).isStale) {
        return ok({ isStale: true, status: 'rejected', message: 'Rejected as stale: another queued edit was already approved.' });
      }

      await prisma.auditLog.create({
        data: {
          tenantId: ctx.tenantId,
          userId: ctx.userId,
          action: 'approve',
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
          type: 'request_approved',
          icon: 'check_circle',
          title: 'Request approved',
          message: `Your ${request.requestType.replace(/_/g, ' ')} request has been approved.${note ? ` Note: ${note}` : ''}`,
          link: modulePath(ctx.appType, '/approvals'),
        }).catch(() => {});
      }

      return ok({ status: 'approved' });
    }

    // B. Check if this is a pending customer creation
    const customer = await prisma.customer.findFirst({
      where: { id, tenantId: ctx.tenantId, appType: ctx.appType, status: 'pending_review', ...scopedBranchWhere(ctx) },
    });

    if (customer) {
      await prisma.customer.update({
        where: { id: customer.id },
        data: { status: 'active' },
      });

      await prisma.auditLog.create({
        data: {
          tenantId: ctx.tenantId,
          userId: ctx.userId,
          action: 'approve',
          entityType: 'customer',
          entityId: id,
          newValue: JSON.stringify({ action: 'approve_creation', status: 'active', note }),
        },
      });

      // Send system notification
      if (customer.agentId) {
        await notifyUser({
          tenantId: ctx.tenantId,
          branchId: customer.branchId,
          appType: ctx.appType,
          targetUserId: customer.agentId,
          type: 'customer_approved',
          icon: 'check_circle',
          title: 'Customer approved',
          message: `Your customer ${customer.name} has been approved and is now active.`,
          link: modulePath(ctx.appType, '/customers'),
        }).catch(() => {});
      }

      return ok({ status: 'approved' });
    }

    // C. Check if this is a pending loan request
    const loan = await prisma.loan.findFirst({
      where: { id, tenantId: ctx.tenantId, appType: ctx.appType, status: 'pending_review', ...scopedBranchWhere(ctx) },
    });

    if (loan) {
      if (loan.createdById === ctx.userId) return fail('Forbidden', 403);
      try {
        await prisma.$transaction(async (tx) => {
          await tx.loan.update({
            where: { id, status: 'pending_review', tenantId: ctx.tenantId, appType: ctx.appType, branchId: loan.branchId },
            data: { status: 'active' },
          });

          let isAgent = false;
          if (loan.createdById) {
            const creator = await tx.user.findUnique({
              where: { id: loan.createdById },
              select: { role: true },
            });
            isAgent = creator?.role === 'agent';
          }

          const disburseAmt = Number(loan.disbursed);
          if (isAgent && loan.createdById) {
            await disburseFromAgent(tx, {
              tenantId: ctx.tenantId,
              appType: ctx.appType,
              agentId: loan.createdById,
              amount: disburseAmt,
              loanId: loan.id,
              byUserId: ctx.userId,
            });
          } else if (loan.branchId) {
            await disburseFromBranch(tx, {
              tenantId: ctx.tenantId,
              appType: ctx.appType,
              branchId: loan.branchId,
              amount: disburseAmt,
              loanId: loan.id,
              byUserId: ctx.userId,
            });
          }

          // Record cash disbursement entry (parity with web reviewPendingLoan)
          await tx.accountEntry.create({
            data: {
              tenantId: ctx.tenantId,
              appType: ctx.appType,
              branchId: loan.branchId || undefined,
              entryDate: loan.startDate || new Date(),
              type: 'loan_disburse',
              category: 'cash',
              amount: disburseAmt,
              description: `Loan ${loan.loanCode} disbursed to customer`,
              referenceId: loan.id,
              referenceType: 'loan',
              createdBy: loan.createdById || ctx.userId,
            },
          });
          if (!isAgent) {
            const { postLoanOrigination } = await import('@/lib/accounting/originationPosting');
            await postLoanOrigination(tx, {
              tenantId: ctx.tenantId, appType: ctx.appType, branchId: loan.branchId,
              loanId: loan.id, loanCode: loan.loanCode, customerId: loan.customerId, createdById: ctx.userId,
              entryDate: loan.startDate, principal: Number(loan.principal), disbursedAmount: disburseAmt,
              upfrontCreditKey: 'interest_income',
            });
          }
          await tx.auditLog.create({
            data: {
              tenantId: ctx.tenantId, userId: ctx.userId, action: 'approve', entityType: 'loan',
              entityId: id, newValue: JSON.stringify({ action: 'approve_creation', status: 'active', note }),
            },
          });
        });

        if (loan.createdById) {
          await notifyUser({
            tenantId: ctx.tenantId,
            branchId: loan.branchId,
            appType: ctx.appType,
            targetUserId: loan.createdById,
            type: 'loan_approved',
            icon: 'check_circle',
            title: 'Loan approved',
            message: `Loan ${loan.loanCode} has been approved.`,
            link: modulePath(ctx.appType, '/loans'),
          }).catch(() => {});
        }

        return ok({ status: 'approved' });
      } catch (err: any) {
        if (err?.code === 'P2025') return fail('Conflict', 409);
        if (err.name === 'InsufficientFloatError') {
          // MONEY-16 block; FUND-2 adds the figures and tells the agent too.
          const funding = await reportBlockedPendingLoan({
            tenantId: ctx.tenantId,
            appType: ctx.appType,
            loan,
            available: Number(err.available),
            required: Number(err.required),
            actorBranchId: ctx.branchId,
            actorRole: ctx.role,
          });
          return failWithData(`Agent has insufficient float to disburse ₹${err.required} (available: ₹${err.available}). Please release funds first in the Wallet module.`, 409, { code: 'insufficient_float', funding });
        }
        throw err;
      }
    }

    return fail('Approval target not found or already processed', 404);
  } catch (e: any) {
    if (e?.message === 'already_processed') return fail('Request already processed', 409);
    return fail(e?.message ?? 'Review failed', e instanceof PrecloseRequestError ? e.status : 500);
  }
}
