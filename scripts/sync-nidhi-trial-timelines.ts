import { join } from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
import ExcelJS from 'exceljs';
import { Prisma, PrismaClient } from '@prisma/client';

/**
 * Syncs member display names & dated loan repayment history from TRIAL SHEET.xlsx
 * strictly into a loopback nidhi_sandbox_* database (never loantrack or prod).
 * Reads names/repayments at runtime from the Excel file so zero raw PII literals
 * are embedded in source code.
 */

function readNidhiSandboxUrl(): string | undefined {
  for (const filePath of ['.env.local', '.env.nidhi']) {
    if (!existsSync(filePath)) continue;
    for (const line of readFileSync(filePath, 'utf8').split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      if (!trimmed.startsWith('DATABASE_URL=')) continue;
      let value = trimmed.slice('DATABASE_URL='.length).trim();
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      if (value) return value;
    }
  }
  return process.env.NIDHI_DATABASE_URL ?? process.env.DATABASE_URL;
}

function assertSandboxUrl(rawUrl: string | undefined) {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl ?? '');
  } catch {
    throw new Error('NIDHI_SYNC_DB_URL_INVALID');
  }
  if (parsed.protocol !== 'mysql:' || !/^\/nidhi_sandbox_[a-z0-9_]+$/.test(parsed.pathname)) {
    throw new Error(`NIDHI_SYNC_SANDBOX_ONLY: refusing non-sandbox schema ${parsed.pathname}`);
  }
  if (!['127.0.0.1', 'localhost', '::1'].includes(parsed.hostname)) {
    throw new Error('NIDHI_SYNC_LOOPBACK_ONLY');
  }
  return rawUrl!;
}

function parseDmy(raw: unknown): Date | null {
  if (!raw) return null;
  if (raw instanceof Date) return raw;
  const str = String(raw).replace(/[^\d./-]/g, '').trim();
  const m = str.match(/^(\d{2})[./-](\d{2})[./-](\d{4})$/);
  if (!m) return null;
  return new Date(Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1])));
}

function cleanNum(raw: unknown): number {
  if (typeof raw === 'number') return raw;
  const str = String(raw ?? '').replace(/[,₹\s]/g, '').replace(/\/-$/, '').replace(/[^0-9.-]/g, '');
  const m = str.match(/^-?\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : 0;
}

async function main() {
  const dbUrl = assertSandboxUrl(readNidhiSandboxUrl());
  const prisma = new PrismaClient({ datasources: { db: { url: dbUrl } } });

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(join(process.cwd(), 'docs', 'NidhiCore_WP29_Regulatory_Engine', 'TRIAL SHEET.xlsx'));
  const wsLoans = wb.getWorksheet('loans')!;
  const wsDeposit = wb.getWorksheet('Deposit')!;
  const wsRd = wb.getWorksheet('RECURRING')!;
  const wsShare = wb.getWorksheet('share holder')!;
  const str = (ws: ExcelJS.Worksheet, addr: string) => String(ws.getCell(addr).text ?? ws.getCell(addr).value ?? '').trim();

  const nameByMemberNo: Array<[string, string]> = [
    ['TRIAL-MEM-001', str(wsShare, 'A3')],
    ['TRIAL-MEM-002', str(wsShare, 'A5')],
    ['TRIAL-MEM-003', str(wsShare, 'A7')],
    ['TRIAL-MEM-004', str(wsRd, 'D4')],
    ['TRIAL-MEM-005', str(wsRd, 'D6')],
    ['TRIAL-MEM-006', str(wsRd, 'D8')],
    ['TRIAL-MEM-007', str(wsRd, 'D10')],
    ['TRIAL-MEM-008', str(wsDeposit, 'A6')],
    ['TRIAL-MEM-009', str(wsDeposit, 'A12')],
    ['TRIAL-MEM-010', str(wsDeposit, 'A19')],
    ['TRIAL-MEM-011', str(wsLoans, 'A5')],
    ['TRIAL-MEM-012', str(wsLoans, 'A10')],
    ['TRIAL-MEM-013', str(wsLoans, 'A20')],
    ['TRIAL-MEM-014', str(wsLoans, 'A28')],
    ['TRIAL-MEM-015', str(wsLoans, 'A35')],
  ];

  try {
    let renamedCount = 0;
    for (const [memberNumber, name] of nameByMemberNo) {
      if (!name) continue;
      const member = await prisma.nidhiMemberProfile.findFirst({
        where: { memberNumber },
        select: { customerId: true, customer: { select: { name: true } } },
      });
      if (!member || member.customer.name === name) continue;
      await prisma.customer.update({
        where: { id: member.customerId },
        data: { name },
      });
      renamedCount += 1;
    }

    // Seed dated repayments for LN-TRIAL-002 (K.SHANMUGAM) from source sheet rows 14..17
    const loan2 = await prisma.loan.findFirst({
      where: { loanCode: 'LN-TRIAL-002', deletedAt: null },
      select: { id: true, tenantId: true, principal: true },
    });

    let seededPayments = 0;
    if (loan2) {
      let totalPaid = new Prisma.Decimal(0);
      for (const rowNo of [14, 15, 16, 17]) {
        const payDate = parseDmy(str(wsLoans, `A${rowNo}`));
        const amtNum = cleanNum(str(wsLoans, `B${rowNo}`));
        if (!payDate || amtNum <= 0) continue;
        const referenceNumber = `TRIAL-LN2-${payDate.toISOString().slice(0, 10).replace(/-/g, '')}`;
        const existing = await prisma.payment.findFirst({
          where: { tenantId: loan2.tenantId, loanId: loan2.id, referenceNumber },
          select: { id: true },
        });
        if (!existing) {
          await prisma.payment.create({
            data: {
              tenantId: loan2.tenantId,
              loanId: loan2.id,
              amount: new Prisma.Decimal(amtNum.toFixed(2)),
              paymentMode: 'cash',
              referenceNumber,
              paymentDate: payDate,
              status: 'completed',
              paymentType: 'part',
            },
          });
          seededPayments += 1;
        }
        totalPaid = totalPaid.plus(amtNum.toFixed(2));
      }
      const nextOut = Prisma.Decimal.max(0, loan2.principal.minus(totalPaid));
      await prisma.loan.update({
        where: { id: loan2.id },
        data: { outstandingPrincipal: nextOut },
      });
    }

    console.log(JSON.stringify({ renamedCount, seededPayments }, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('[TRIAL_SYNC_FAILED]', err);
  process.exitCode = 1;
});
