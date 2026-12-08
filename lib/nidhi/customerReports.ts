import 'server-only';

import { Prisma } from '@prisma/client';
import prisma from '@/lib/db';
import { NIDHI_APP_TYPE } from '@/lib/nidhi/edition';
import { classifyNidhiLoanNpa } from '@/lib/nidhi/lending';
import {
  buildAuthoritativeEntityComplianceSnapshot,
  buildNdh3Workpaper,
  computeRule14ReferenceDate,
  NIDHI_REPORT_CATALOGUE,
} from '@/lib/nidhi/reports';
import type { GovernanceScopeActor } from './customerGovernance';

function maskTail(value: string | null | undefined, visible = 4): string {
  const raw = (value ?? '').trim();
  if (!raw) return '-';
  if (raw.length <= visible) return '*'.repeat(raw.length);
  return `${'*'.repeat(Math.max(4, raw.length - visible))}${raw.slice(-visible)}`;
}

export function formatCsvRows(headers: string[], rows: Array<Array<string | number | boolean | null | undefined>>): string {
  const escapeCell = (cell: string | number | boolean | null | undefined) => {
    const value = String(cell ?? '');
    const safe = /^[=+@\t\r-]/.test(value) && !/^-?\d+(?:\.\d+)?$/.test(value) ? `'${value}` : value;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  return [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ].join('\r\n');
}

export async function generateNidhiCustomerReportCsv(
  actor: GovernanceScopeActor,
  reportCode: string,
  asOf: string,
  reviewerRole: 'maker' | 'checker' | null,
): Promise<{ filename: string; csv: string }> {
  const scope = { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, branchId: actor.branchId };
  const tenantScope = { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE };
  const asOfEnd = new Date(`${asOf}T23:59:59.999Z`);
  const asOfDay = new Date(`${asOf}T00:00:00.000Z`);

  if (reportCode === 'compliance' || reportCode === 'RULE_14_RESERVE_SNAPSHOT') {
    if (actor.role !== 'superadmin' || reviewerRole !== 'checker') {
      throw new Error('NIDHI_POLICY_CHECKER_REQUIRED');
    }
    const snapshot = await buildAuthoritativeEntityComplianceSnapshot(actor, asOf);
    const rows: Array<Array<string | number | boolean | null>> = [
      ['report', reportCode],
      ['asOfDate', snapshot.asOfDate],
      ['overallStatus', snapshot.overallStatus],
      ['dataAvailable', snapshot.dataAvailable],
      ['executionAllowed', snapshot.executionAllowed],
      ...Object.entries(snapshot.metrics),
      ...snapshot.reviewReasons.map((reason) => ['reviewReason', reason]),
    ];
    return {
      filename: `nidhi-local-${reportCode.toLowerCase()}-${asOf}.csv`,
      csv: formatCsvRows(['field', 'value'], rows),
    };
  }

  const def = NIDHI_REPORT_CATALOGUE.find((item) => item.code === reportCode);
  if (!def) throw new Error('NIDHI_REPORT_NOT_FOUND');
  if (def.scope === 'company_authorized' && (actor.role !== 'superadmin' || reviewerRole !== 'checker')) {
    throw new Error('NIDHI_POLICY_CHECKER_REQUIRED');
  }

  switch (def.code) {
    case 'MEMBER_REGISTER': {
      const members = await prisma.nidhiMemberProfile.findMany({
        where: { ...scope, createdAt: { lte: asOfEnd }, customer: { ...scope, deletedAt: null } },
        orderBy: [{ memberNumber: 'asc' }],
        include: { customer: { select: { customerCode: true, name: true, phone: true, kycStatus: true } } },
      });
      return {
        filename: `nidhi-member-register-${asOf}.csv`,
        csv: formatCsvRows(
          ['memberNumber', 'customerCode', 'name', 'maskedPhone', 'kycStatus', 'membershipStatus', 'joinedAt'],
          members.map((m) => [
            m.memberNumber,
            m.customer.customerCode,
            m.customer.name,
            maskTail(m.customer.phone),
            m.customer.kycStatus,
            m.membershipStatus,
            m.joinedAt ? m.joinedAt.toISOString().slice(0, 10) : '',
          ]),
        ),
      };
    }
    case 'SHARE_ALLOTMENT_AND_TRANSFER': {
      const [allotments, transfers] = await Promise.all([
        prisma.nidhiShareAllotment.findMany({
          where: { ...scope, allotmentDate: { lte: asOfDay } },
          orderBy: { allotmentDate: 'asc' },
          include: { memberProfile: { select: { memberNumber: true } } },
        }),
        prisma.nidhiShareTransfer.findMany({
          where: { ...scope, createdAt: { lte: asOfEnd } },
          orderBy: { createdAt: 'asc' },
        }),
      ]);
      const rows: Array<Array<string | number>> = [
        ...allotments.map((a) => [
          'ALLOTMENT',
          a.allotmentDate.toISOString().slice(0, 10),
          a.memberProfile.memberNumber,
          a.certificateNo,
          `${a.distinctiveFrom}-${a.distinctiveTo}`,
          a.shareCount,
          a.paidAmount.toFixed(2),
          'ALLOTTED',
        ]),
        ...transfers.map((t) => [
          'TRANSFER',
          t.createdAt.toISOString().slice(0, 10),
          t.fromMemberId,
          t.toMemberId,
          t.requestKey,
          t.shares,
          '0.00',
          t.status,
        ]),
      ];
      return {
        filename: `nidhi-share-allotment-transfer-${asOf}.csv`,
        csv: formatCsvRows(['type', 'date', 'memberOrFrom', 'refOrTo', 'rangeOrKey', 'shares', 'amount', 'status'], rows),
      };
    }
    case 'DIVIDEND_REGISTER': {
      const declarations = await prisma.nidhiDividendDeclaration.findMany({
        where: { ...tenantScope, recordDate: { lte: asOfDay } },
        orderBy: { recordDate: 'desc' },
      });
      return {
        filename: `nidhi-dividend-register-${asOf}.csv`,
        csv: formatCsvRows(
          ['fyCode', 'resolutionRef', 'recordDate', 'eligibleShares', 'dividendRatePct', 'totalGross', 'status'],
          declarations.map((d) => [
            d.fyCode,
            d.resolutionRef,
            d.recordDate.toISOString().slice(0, 10),
            d.eligibleShares,
            d.dividendRatePct.toFixed(2),
            d.totalGross.toFixed(2),
            d.status,
          ]),
        ),
      };
    }
    case 'FD_RD_DEPOSIT_LEDGER': {
      const accounts = await prisma.nidhiDepositAccount.findMany({
        where: { ...scope, openedOn: { lte: asOfDay } },
        orderBy: { openedOn: 'desc' },
        include: {
          memberProfile: { select: { memberNumber: true, customer: { select: { name: true } } } },
          productVersion: { select: { versionCode: true, product: { select: { code: true } } } },
        },
      });
      return {
        filename: `nidhi-deposit-ledger-${asOf}.csv`,
        csv: formatCsvRows(
          ['accountNumber', 'kind', 'memberNumber', 'memberName', 'productCode', 'openedOn', 'maturityDate', 'contractedAmount', 'annualRate', 'status'],
          accounts.map((a) => [
            a.accountNumber,
            a.kind,
            a.memberProfile.memberNumber,
            a.memberProfile.customer.name,
            `${a.productVersion.product.code}:${a.productVersion.versionCode}`,
            a.openedOn.toISOString().slice(0, 10),
            a.maturityDate.toISOString().slice(0, 10),
            a.contractedAmount.toFixed(2),
            a.annualRate.toFixed(2),
            a.status,
          ]),
        ),
      };
    }
    case 'LOAN_OUTSTANDING_AND_OVERDUE': {
      const secured = await prisma.nidhiSecuredLoan.findMany({ where: scope });
      const loanIds = secured.map((s) => s.loanId);
      const loans = loanIds.length > 0
        ? await prisma.loan.findMany({
            where: { ...scope, id: { in: loanIds }, startDate: { lte: asOfDay }, deletedAt: null },
            include: { customer: { select: { customerCode: true, name: true, phone: true } } },
          })
        : [];
      return {
        filename: `nidhi-loan-portfolio-${asOf}.csv`,
        csv: formatCsvRows(
          ['loanCode', 'customerCode', 'customerName', 'maskedPhone', 'principal', 'outstandingPrincipal', 'interestRate', 'status', 'npaStatus'],
          loans.map((l) => [
            l.loanCode,
            l.customer.customerCode,
            l.customer.name,
            maskTail(l.customer.phone),
            l.principal.toFixed(2),
            (l.outstandingPrincipal ?? l.principal).toFixed(2),
            l.interestRate ? l.interestRate.toFixed(2) : '0.00',
            l.status,
            l.npaStatus,
          ]),
        ),
      };
    }
    case 'GOLD_CUSTODY_AND_VALUATION': {
      const goldRows = await prisma.goldLoanCollateral.findMany({
        where: { tenantId: actor.tenantId, branchId: actor.branchId, createdAt: { lte: asOfEnd } },
        orderBy: { createdAt: 'desc' },
      });
      return {
        filename: `nidhi-gold-custody-${asOf}.csv`,
        csv: formatCsvRows(
          ['id', 'loanId', 'packetNo', 'grossWeightGrams', 'netWeightGrams', 'assessedValue', 'releaseStatus'],
          goldRows.map((g) => [
            g.id,
            g.loanId ?? '',
            g.packetNo ?? '',
            g.grossWeightGrams.toFixed(3),
            g.netWeightGrams.toFixed(3),
            g.assessedValue ? g.assessedValue.toFixed(2) : '0.00',
            g.releaseStatus,
          ]),
        ),
      };
    }
    case 'NPA_AND_PROVISIONING': {
      const loans = await prisma.loan.findMany({
        where: { ...tenantScope, startDate: { lte: asOfDay }, status: { in: ['active', 'overdue', 'npa'] }, deletedAt: null },
        select: { id: true, loanCode: true, branchId: true, principal: true, outstandingPrincipal: true, npaDaysOverdue: true, npaStatus: true },
      });
      const securedMap = new Set(
        (await prisma.nidhiSecuredLoan.findMany({ where: tenantScope, select: { loanId: true } })).map((s) => s.loanId),
      );
      return {
        filename: `nidhi-npa-provisioning-${asOf}.csv`,
        csv: formatCsvRows(
          ['loanCode', 'branchId', 'outstandingPrincipal', 'overdueDays', 'npaBucket', 'provisionPct', 'provisionAmount'],
          loans.map((l) => {
            const out = (l.outstandingPrincipal ?? l.principal).toFixed(2);
            const cls = classifyNidhiLoanNpa({
              outstandingPrincipal: out,
              daysOverdue: l.npaDaysOverdue,
              isSecured: securedMap.has(l.id),
            });
            return [l.loanCode, l.branchId, out, l.npaDaysOverdue, cls.bucket, cls.ratePct, cls.provisionAmount];
          }),
        ),
      };
    }
    case 'TELLER_DAYBOOK_AND_HANDOVER': {
      const sessions = await prisma.nidhiTellerSession.findMany({
        where: { ...scope, businessDate: { lte: asOfDay } },
        orderBy: { businessDate: 'desc' },
      });
      return {
        filename: `nidhi-teller-daybook-${asOf}.csv`,
        csv: formatCsvRows(
          ['businessDate', 'status', 'openingBalance', 'receiptsIn', 'disbursalsOut', 'expectedClosing', 'countedClosing', 'variance', 'receiptCount'],
          sessions.map((s) => [
            s.businessDate.toISOString().slice(0, 10),
            s.status,
            s.openingBalance.toFixed(2),
            s.derivedReceiptsIn.toFixed(2),
            s.derivedDisbursalsOut.toFixed(2),
            s.derivedExpectedClosing.toFixed(2),
            s.countedClosing ? s.countedClosing.toFixed(2) : '',
            s.variance ? s.variance.toFixed(2) : '',
            s.receiptCount,
          ]),
        ),
      };
    }
    case 'GL_TRIAL_BALANCE_AND_REC': {
      const [accounts, sums] = await Promise.all([
        prisma.account.findMany({
          where: { tenantId: actor.tenantId, isActive: true, deletedAt: null },
          orderBy: { code: 'asc' },
          select: { id: true, code: true, name: true, classType: true },
        }),
        prisma.journalLine.groupBy({
          by: ['accountId'],
          where: { entry: { ...scope, status: 'posted', entryDate: { lte: asOfEnd } } },
          _sum: { debit: true, credit: true },
        }),
      ]);
      const sumMap = new Map(sums.map((s) => [s.accountId, {
        debit: new Prisma.Decimal(s._sum.debit ?? 0),
        credit: new Prisma.Decimal(s._sum.credit ?? 0),
      }]));
      return {
        filename: `nidhi-trial-balance-${asOf}.csv`,
        csv: formatCsvRows(
          ['asOfDate', 'code', 'name', 'classType', 'debit', 'credit'],
          accounts.map((a) => {
            const totals = sumMap.get(a.id) ?? { debit: new Prisma.Decimal(0), credit: new Prisma.Decimal(0) };
            return [asOf, a.code, a.name, a.classType, totals.debit.toFixed(2), totals.credit.toFixed(2)];
          }),
        ),
      };
    }
    case 'NDH_3_HALF_YEARLY_WORKPAPER': {
      const [snapshot, tenant, statutory] = await Promise.all([
        buildAuthoritativeEntityComplianceSnapshot(actor, asOf),
        prisma.tenant.findUnique({ where: { id: actor.tenantId }, select: { name: true, slug: true } }),
        prisma.nidhiStatutoryInput.findFirst({
          where: { ...tenantScope, approvedAt: { not: null }, effectiveFrom: { lte: asOfDay }, effectiveTo: { gt: asOfDay } },
          orderBy: { asOfDate: 'desc' },
          select: { csReviewerId: true },
        }),
      ]);
      const workpaper = buildNdh3Workpaper({
        halfYearEndDate: asOf,
        dueDate: computeRule14ReferenceDate(asOf),
        companyName: tenant?.name ?? actor.tenantId,
        cin: tenant?.slug ?? actor.tenantId,
        snapshot,
        csReviewerId: statutory?.csReviewerId ?? null,
      });
      return {
        filename: `nidhi-ndh3-workpaper-${asOf}.csv`,
        csv: formatCsvRows(
          ['field', 'value'],
          [
            ['form', workpaper.form],
            ['halfYearEndDate', workpaper.halfYearEndDate],
            ['companyName', workpaper.companyName],
            ['filingClaim', workpaper.filingClaim],
            ['verifiedByCs', workpaper.verifiedByCs],
            ['complianceStatus', workpaper.complianceStatus],
            ...Object.entries(workpaper.formFields),
            ...workpaper.reviewReasons.map((r) => ['reviewReason', r]),
          ],
        ),
      };
    }
    default:
      throw new Error('NIDHI_REPORT_NOT_FOUND');
  }
}
