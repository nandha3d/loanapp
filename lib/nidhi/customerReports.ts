import 'server-only';

import { Prisma } from '@prisma/client';
import prisma from '@/lib/db';
import { formatBusinessDate, startOfBusinessTomorrow } from '@/lib/businessTime';
import { getNidhiCustomerProfile, getNidhiEdition, NIDHI_APP_TYPE } from '@/lib/nidhi/edition';
import { classifyNidhiLoanNpa } from '@/lib/nidhi/lending';
import {
  buildAuthoritativeEntityComplianceSnapshot,
  buildNdh3Workpaper,
  NIDHI_REPORT_CATALOGUE,
  readEffectiveNidhiLoanPrincipal,
} from '@/lib/nidhi/reports';
import { getNidhiCustomerReportAuthority, isCurrentNidhiRegister, type GovernanceScopeActor } from './customerGovernance';
import { formatCsvRows, withNidhiDemoCsvWatermark } from './demoGuards';

export { formatCsvRows, withNidhiDemoCsvWatermark };

function maskTail(value: string | null | undefined, visible = 4): string {
  const raw = (value ?? '').trim();
  if (!raw) return '-';
  if (raw.length <= visible) return '*'.repeat(raw.length);
  return `${'*'.repeat(Math.max(4, raw.length - visible))}${raw.slice(-visible)}`;
}

function finalizeNidhiReportResult(
  result: { filename: string; csv: string },
  asOf: string,
): { filename: string; csv: string } {
  const edition = getNidhiEdition();
  if (!edition) return result;
  const profile = getNidhiCustomerProfile();
  const mode = profile?.workspace === 'hosted_demo' ? `hosted_demo:${profile.demoMode}` : (profile?.workspace ?? 'sandbox');
  return {
    filename: result.filename,
    csv: withNidhiDemoCsvWatermark(result.csv, { mode, asOf }),
  };
}

export async function generateNidhiCustomerReportCsv(
  actor: GovernanceScopeActor,
  reportCode: string,
  asOf: string,
): Promise<{ filename: string; csv: string }> {
  const generated = await buildNidhiCustomerReportCsvBody(actor, reportCode, asOf);
  return finalizeNidhiReportResult(generated, asOf);
}

async function buildNidhiCustomerReportCsvBody(
  actor: GovernanceScopeActor,
  reportCode: string,
  asOf: string,
): Promise<{ filename: string; csv: string }> {
  const scope = { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, branchId: actor.branchId };
  const tenantScope = { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE };
  const now = new Date();
  const asOfEnd = new Date(startOfBusinessTomorrow(new Date(`${asOf}T00:00:00.000Z`)).getTime() - 1);
  const asOfDay = new Date(`${asOf}T00:00:00.000Z`);
  const def = NIDHI_REPORT_CATALOGUE.find((item) => item.code === reportCode);
  const isPolicyRegister = reportCode === 'POLICY_VERSIONS_REGISTER' || reportCode === 'POLICY_DECISIONS_REGISTER';
  if (!def && reportCode !== 'compliance' && !isPolicyRegister) throw new Error('NIDHI_REPORT_NOT_FOUND');
  const authority = await getNidhiCustomerReportAuthority(actor);
  if (reportCode === 'compliance' || def?.scope === 'company_authorized') {
    if (!authority.company) throw new Error('NIDHI_POLICY_CHECKER_REQUIRED');
  } else if (!authority.branch) {
    throw new Error('NIDHI_POLICY_AUTHORITY_DENIED');
  }
  if (isCurrentNidhiRegister(reportCode) && asOf !== formatBusinessDate(now)) {
    throw new Error('NIDHI_REPORT_HISTORICAL_UNAVAILABLE');
  }

  if (reportCode === 'compliance' || reportCode === 'RULE_14_RESERVE_SNAPSHOT') {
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

  switch (reportCode) {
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
        filename: `nidhi-current-deposit-contracts-${asOf}.csv`,
        csv: formatCsvRows(
          ['accountNumber', 'kind', 'memberNumber', 'memberName', 'productCode', 'openedOn', 'maturityDate', 'contractedAmount', 'contractAnnualRate', 'currentAccountStatus'],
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
      return prisma.$transaction(async (tx) => {
        const secured = await tx.nidhiSecuredLoan.findMany({
          where: scope,
          select: { loanId: true },
        });
        const loans = await tx.loan.findMany({
          where: {
            ...scope,
            id: { in: secured.map((row) => row.loanId) },
            customer: scope,
          },
          select: { id: true, loanCode: true, customer: { select: { customerCode: true } } },
          orderBy: { loanCode: 'asc' },
        });
        const balances = await readEffectiveNidhiLoanPrincipal(tx, scope, loans.map((loan) => loan.id), asOfDay);
        const rows = loans.flatMap((loan) => {
          const balance = balances.get(loan.id);
          if (!balance) return [];
          const outstanding = balance.funded.minus(balance.repaid);
          if (outstanding.isNegative()) throw new Error('NIDHI_REPORT_LEDGER_EXPOSURE_INVALID');
          if (outstanding.isZero()) return [];
          return [[asOf, loan.loanCode, loan.customer.customerCode, balance.funded.toFixed(2), outstanding.toFixed(2)]];
        });
        return {
          filename: `nidhi-posted-loan-principal-${asOf}.csv`,
          csv: formatCsvRows(['asOfDate', 'loanCode', 'customerCode', 'postedPrincipal', 'outstandingPrincipal'], rows),
        };
      });
    }
    case 'GOLD_CUSTODY_AND_VALUATION': {
      const secured = await prisma.nidhiSecuredLoan.findMany({
        where: { ...scope, goldCollateralId: { not: null } },
        select: { goldCollateralId: true },
      });
      const goldRows = await prisma.goldLoanCollateral.findMany({
        where: {
          id: { in: secured.flatMap((row) => row.goldCollateralId ? [row.goldCollateralId] : []) },
          tenantId: actor.tenantId, branchId: actor.branchId, createdAt: { lte: asOfEnd },
        },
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
        filename: `nidhi-current-npa-provisioning-${asOf}.csv`,
        csv: formatCsvRows(
          ['loanCode', 'branchId', 'outstandingPrincipal', 'overdueDays', 'npaBucket', 'provisionPct', 'provisionAmount'],
          loans.filter((loan) => securedMap.has(loan.id)).map((l) => {
            const out = (l.outstandingPrincipal ?? l.principal).toFixed(2);
            const cls = classifyNidhiLoanNpa({
              outstandingPrincipal: out,
              daysOverdue: l.npaDaysOverdue,
              isSecured: true,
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
      const entries = { ...scope, status: 'posted', entryDate: { lte: asOfDay } };
      const [accounts, sums] = await Promise.all([
        prisma.account.findMany({
          where: {
            tenantId: actor.tenantId,
            OR: [
              { isActive: true, deletedAt: null, createdAt: { lte: asOfEnd } },
              { journalLines: { some: { entry: entries } } },
            ],
          },
          orderBy: { code: 'asc' },
          select: { id: true, code: true, name: true, classType: true },
        }),
        prisma.journalLine.groupBy({
          by: ['accountId'],
          where: { entry: entries },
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
      const [snapshot, tenant] = await Promise.all([
        buildAuthoritativeEntityComplianceSnapshot(actor, asOf),
        prisma.tenant.findUnique({ where: { id: actor.tenantId }, select: { name: true, slug: true } }),
      ]);
      const workpaper = buildNdh3Workpaper({
        halfYearEndDate: asOf,
        dueDate: null,
        companyName: tenant?.name ?? actor.tenantId,
        cin: tenant?.slug ?? actor.tenantId,
        snapshot,
      });
      return {
        filename: `nidhi-ndh3-workpaper-${asOf}.csv`,
        csv: formatCsvRows(
          ['field', 'value'],
          [
            ['form', workpaper.form],
            ['halfYearEndDate', workpaper.halfYearEndDate],
            ['statutoryDueDate', workpaper.statutoryDueDate],
            ['companyName', workpaper.companyName],
            ['filingClaim', workpaper.filingClaim],
            ['verifiedByCs', workpaper.verifiedByCs],
            ['statutorySourceId', snapshot.statutoryInputId],
            ['sourceMeasurementDate', snapshot.statutorySource?.measurementDate ?? null],
            ['sourceDocumentRef', snapshot.statutorySource?.documentRef ?? null],
            ['sourceEvidenceHash', snapshot.statutorySource?.evidenceHash ?? null],
            ['csReviewerReferenceRecorded', snapshot.statutorySource?.csReviewerReferenceRecorded ?? false],
            ['complianceStatus', workpaper.complianceStatus],
            ...Object.entries(workpaper.formFields),
            ...workpaper.reviewReasons.map((r) => ['reviewReason', r]),
          ],
        ),
      };
    }
    case 'POLICY_VERSIONS_REGISTER': {
      const versions = await prisma.nidhiPolicyVersion.findMany({
        where: { ...tenantScope, createdAt: { lte: asOfEnd } },
        orderBy: [{ appliesFrom: 'desc' }, { createdAt: 'desc' }],
        include: { approval: { select: { approvedAt: true, checkerId: true, signedEvidenceHash: true } } },
      });
      const rejectionLogs = versions.length > 0 ? await prisma.auditLog.findMany({
        where: {
          tenantId: actor.tenantId,
          entityType: 'nidhi_policy_version',
          entityId: { in: versions.map((v) => v.id) },
          action: 'nidhi_policy_version_rejected',
        },
        select: { entityId: true, userId: true, newValue: true, createdAt: true },
      }) : [];
      const rejectedMap = new Map(rejectionLogs.map((l) => [l.entityId, l]));
      const userIds = Array.from(new Set([
        ...versions.map((v) => v.makerId),
        ...versions.map((v) => v.approval?.checkerId).filter((v): v is string => Boolean(v)),
        ...rejectionLogs.map((l) => l.userId).filter((v): v is string => Boolean(v)),
      ]));
      const users = userIds.length > 0 ? await prisma.user.findMany({
        where: { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, id: { in: userIds } },
        select: { id: true, username: true },
      }) : [];
      const userMap = new Map(users.map((u) => [u.id, u.username]));
      return {
        filename: `nidhi-policy-versions-${asOf}.csv`,
        csv: formatCsvRows(
          ['versionCode', 'legalEntityRef', 'legalRegime', 'appliesFrom', 'appliesUntil', 'status', 'maker', 'checker', 'approvedAt', 'evidenceHash', 'signedEvidenceHash'],
          versions.map((v) => {
            const rej = rejectedMap.get(v.id);
            const status = rej ? 'REJECTED' : v.appliesUntil <= now ? 'EXPIRED' : v.approval ? 'APPROVED' : 'PENDING';
            return [
              v.versionCode,
              v.legalEntityRef,
              v.legalRegime,
              v.appliesFrom.toISOString().slice(0, 10),
              v.appliesUntil.toISOString().slice(0, 10),
              status,
              userMap.get(v.makerId) ?? v.makerId,
              v.approval ? (userMap.get(v.approval.checkerId) ?? v.approval.checkerId) : (rej?.userId ? (userMap.get(rej.userId) ?? rej.userId) : '-'),
              v.approval?.approvedAt ? v.approval.approvedAt.toISOString().slice(0, 10) : '-',
              v.evidenceHash,
              v.approval?.signedEvidenceHash ?? '-',
            ];
          }),
        ),
      };
    }
    case 'POLICY_DECISIONS_REGISTER': {
      const decisions = await prisma.nidhiPolicyDecision.findMany({
        where: {
          ...scope,
          evaluatedAt: { lte: asOfEnd },
          OR: [{ decisionRef: { startsWith: 'nidhi-' } }, { decisionRef: { startsWith: 'ledger-' } }],
        },
        orderBy: [{ evaluatedAt: 'desc' }, { id: 'desc' }],
        take: 200,
        include: { financialEvent: { select: { id: true, kind: true, sourceRef: true, businessDate: true } } },
      });
      return {
        filename: `nidhi-policy-decisions-${asOf}.csv`,
        csv: formatCsvRows(
          ['decisionId', 'decisionRef', 'command', 'subjectRef', 'status', 'reason', 'factsRef', 'consumed', 'financialEventId', 'evaluatedAt'],
          decisions.map((d) => {
            const ev = (d.evaluation ?? {}) as { status?: string; reason?: string; factsRef?: string | null; facts?: { validUntil?: string } };
            const expired = ev.status === 'ALLOW' && ev.facts?.validUntil && new Date(ev.facts.validUntil) <= now;
            return [
              d.id,
              d.decisionRef,
              d.command,
              d.subjectRef,
              expired ? 'EXPIRED' : (ev.status ?? 'UNKNOWN'),
              ev.reason ?? '-',
              ev.factsRef ?? '-',
              d.financialEvent ? 'YES' : 'NO',
              d.financialEvent?.id ?? '-',
              d.evaluatedAt.toISOString(),
            ];
          }),
        ),
      };
    }
    default:
      throw new Error('NIDHI_REPORT_NOT_FOUND');
  }
}
