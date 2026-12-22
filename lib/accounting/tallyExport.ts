/**
 * Tally XML export — generates a TallyPrime "Import Data" envelope of
 * Vouchers from posted JournalEntries so accountants can import ZoloFund
 * books into Tally (Gateway of Tally → Import Data → Vouchers).
 *
 * Sign convention per Tally XML spec:
 *   debit line  → ISDEEMEDPOSITIVE = Yes, AMOUNT negative
 *   credit line → ISDEEMEDPOSITIVE = No,  AMOUNT positive
 */
import type { JournalEntry, JournalLine, Account } from '@prisma/client';
import prisma from '@/lib/db';
import { getOrCreateAccountingSettings } from './premium';
import { getSetting } from '@/lib/tenant';
import { NIDHI_JOURNAL_SOURCE } from './postingKeys';

export const NIDHI_TALLY_JOURNAL_SOURCES = [
  NIDHI_JOURNAL_SOURCE,
  'nidhi_manual_voucher',
  'nidhi_fy_carry_forward',
] as const;

export const NIDHI_TALLY_SOURCE_TYPES = new Set<string>(NIDHI_TALLY_JOURNAL_SOURCES);

export function isNidhiTallySource(sourceType: string | null | undefined): boolean {
  return Boolean(sourceType && NIDHI_TALLY_SOURCE_TYPES.has(sourceType));
}

export class TallyExportLimitError extends RangeError {}

export function assertTallyVoucherLimit(count: number, maxVouchers: number) {
  if (count > maxVouchers) {
    throw new TallyExportLimitError(`Export exceeds ${maxVouchers} vouchers; narrow the date range`);
  }
}

function formatTallyDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const VALID_VOUCHER_TYPES = new Set(['Journal', 'Receipt', 'Payment', 'Contra']);

export async function generateTallyXml(params: {
  tenantId: string;
  appType: string;
  branchId?: string | null;
  fromDate: Date;
  toDate: Date;
  status?: string; // default 'posted'
}): Promise<{ xml: string; voucherCount: number }> {
  const settings = await getOrCreateAccountingSettings(params.tenantId);
  const companyName = settings.tallyCompanyName?.trim() || '##SVCurrentCompany';
  const maxVouchers = resolveTallyVoucherLimit(await getSetting(params.tenantId, 'tally_export_max_vouchers'));

  const entries = await prisma.journalEntry.findMany({
    where: {
      tenantId: params.tenantId,
      appType: params.appType,
      ...(params.branchId ? { branchId: params.branchId } : {}),
      entryDate: { gte: params.fromDate, lte: params.toDate },
      status: params.status ?? 'posted',
    },
    include: {
      lines: {
        include: { account: { select: { name: true, code: true } } },
        orderBy: { lineNo: 'asc' },
      },
    },
    orderBy: { entryDate: 'asc' },
    take: maxVouchers + 1,
  });
  assertTallyVoucherLimit(entries.length, maxVouchers);

  return { xml: renderTallyVoucherXml(entries, companyName), voucherCount: entries.length };
}

export function resolveTallyVoucherLimit(value: string | undefined) {
  const configured = Number(value);
  return Number.isSafeInteger(configured) && configured > 0 ? configured : 50000;
}

type TallyEntry = Pick<JournalEntry, 'id' | 'entryDate' | 'entryNo' | 'voucherType' | 'sourceType' | 'narration'> & {
  lines: Array<Pick<JournalLine, 'debit' | 'credit'> & { account: Pick<Account, 'name'> }>;
};

export function renderTallyVoucherXml(entries: readonly TallyEntry[], companyName: string) {
  const vouchers = entries.map((je) => {
    const vchType = VALID_VOUCHER_TYPES.has(je.voucherType) ? je.voucherType : 'Journal';
    const nidhi = isNidhiTallySource(je.sourceType);
    const lines = je.lines
      .map((line) => {
        const isDebit = line.debit.gt(0);
        const amount = nidhi
          ? (isDebit ? line.debit.negated() : line.credit).toFixed(2)
          : (isDebit ? -Number(line.debit) : Number(line.credit)).toFixed(2);
        return `
          <ALLLEDGERENTRIES.LIST>
            <LEDGERNAME>${escapeXml(line.account.name)}</LEDGERNAME>
            <ISDEEMEDPOSITIVE>${isDebit ? 'Yes' : 'No'}</ISDEEMEDPOSITIVE>
            <AMOUNT>${amount}</AMOUNT>
          </ALLLEDGERENTRIES.LIST>`;
      })
      .join('');

    return `
      <TALLYMESSAGE xmlns:UDF="TallyUDF">
        <VOUCHER VCHTYPE="${escapeXml(vchType)}" ACTION="Create">
          <DATE>${nidhi ? je.entryDate.toISOString().slice(0, 10).replaceAll('-', '') : formatTallyDate(je.entryDate)}</DATE>
          <VOUCHERTYPENAME>${escapeXml(vchType)}</VOUCHERTYPENAME>
          <VOUCHERNUMBER>${escapeXml(je.entryNo ?? je.id)}</VOUCHERNUMBER>
          <NARRATION>${escapeXml(je.narration ?? '')}</NARRATION>
          ${lines}
        </VOUCHER>
      </TALLYMESSAGE>`;
  });

  return `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER>
    <TALLYREQUEST>Import Data</TALLYREQUEST>
  </HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>Vouchers</REPORTNAME>
        <STATICVARIABLES>
          <SVCURRENTCOMPANY>${escapeXml(companyName)}</SVCURRENTCOMPANY>
        </STATICVARIABLES>
      </REQUESTDESC>
      <REQUESTDATA>${vouchers.join('')}
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`;
}

/**
 * Tally Ledger masters export — so account names referenced by the voucher
 * export exist in Tally before vouchers are imported.
 */
export async function generateTallyLedgersXml(tenantId: string): Promise<string> {
  const settings = await getOrCreateAccountingSettings(tenantId);
  const companyName = settings.tallyCompanyName?.trim() || '##SVCurrentCompany';

  const accounts = await prisma.account.findMany({
    where: { tenantId, deletedAt: null },
    select: { name: true, code: true, classType: true },
    orderBy: { code: 'asc' },
  });

  // Map ZoloFund account classes to Tally primary groups
  const groupMap: Record<string, string> = {
    asset: 'Current Assets',
    liability: 'Current Liabilities',
    equity: 'Capital Account',
    income: 'Direct Incomes',
    expense: 'Direct Expenses',
  };

  const ledgers = accounts
    .map((a) => `
      <TALLYMESSAGE xmlns:UDF="TallyUDF">
        <LEDGER NAME="${escapeXml(a.name)}" ACTION="Create">
          <NAME>${escapeXml(a.name)}</NAME>
          <PARENT>${escapeXml(groupMap[a.classType] ?? 'Suspense A/c')}</PARENT>
        </LEDGER>
      </TALLYMESSAGE>`)
    .join('');

  return `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER>
    <TALLYREQUEST>Import Data</TALLYREQUEST>
  </HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>All Masters</REPORTNAME>
        <STATICVARIABLES>
          <SVCURRENTCOMPANY>${escapeXml(companyName)}</SVCURRENTCOMPANY>
        </STATICVARIABLES>
      </REQUESTDESC>
      <REQUESTDATA>${ledgers}
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`;
}
