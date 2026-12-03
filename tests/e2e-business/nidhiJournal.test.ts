import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bumpAccountBalance } from '../../lib/accounting/balances';
import { prepareDecimalJournal, prepareDecimalJournalReversal } from '../../lib/accounting/journalInput';
import { buildDedupKey } from '../../lib/accounting/postingKeys';
import { parseBusinessDayUtc } from '../../lib/businessTime';
import prisma from '../../lib/db';
import { getNidhiEdition, NIDHI_APP_TYPE } from '../../lib/nidhi/edition';

test('MySQL preserves exact Decimal amounts, suppresses duplicate journal keys and rolls back balances', async () => {
  const edition = getNidhiEdition();
  assert.ok(edition, 'Use a newly provisioned local Nidhi sandbox.');
  const tenantId = edition.tenantId;
  const appType = NIDHI_APP_TYPE;

  try {
    assert.equal(await prisma.tenant.count(), 0, 'The sandbox database must be empty before seeding.');
    const sourceType = 'nidhi_synthetic_journal';
    await prisma.tenant.create({ data: { id: tenantId, name: 'Synthetic ledger company', slug: 'synthetic-ledger' } });
    const staff = await prisma.user.create({
      data: {
        tenantId, appType, role: 'superadmin', name: 'Synthetic finance staff',
        phone: '0000000201', username: 'synthetic-finance-staff',
      },
    });
    const branch = await prisma.branch.create({ data: { tenantId, name: 'Synthetic branch', superadminId: staff.id } });
    const debitAccount = await prisma.account.create({
      data: { tenantId, code: 'fixture-debit', name: 'Synthetic debit', classType: 'asset', normalSide: 'debit' },
    });
    const creditAccount = await prisma.account.create({
      data: { tenantId, code: 'fixture-credit', name: 'Synthetic credit', classType: 'liability', normalSide: 'credit' },
    });

    function writeFixture(sourceId: string, amount: string, businessDate: string, interrupt = false) {
      const scope = { tenantId, appType, branchId: branch.id };
      const entryDate = parseBusinessDayUtc(businessDate);
      const plan = prepareDecimalJournal([
        { accountId: debitAccount.id, debit: amount, credit: '0' },
        { accountId: creditAccount.id, debit: '0', credit: amount },
      ]);
      return prisma.$transaction(async (tx) => {
        const entry = await tx.journalEntry.create({
          data: {
            ...scope, entryDate, sourceType, sourceId, createdById: staff.id,
            dedupKey: buildDedupKey(sourceType, tenantId, `${appType}:${sourceId}`),
            totalDebit: plan.totalDebit, totalCredit: plan.totalCredit,
            lines: { create: plan.lines.map((line, index) => ({ ...line, lineNo: index + 1 })) },
          },
        });
        for (const line of plan.lines) {
          await bumpAccountBalance(tx, line.accountId, entryDate, line.debit, line.credit);
        }
        if (interrupt) throw new Error('SYNTHETIC_INTERRUPTION');
        return entry;
      });
    }

    const attempts = await Promise.allSettled([
      writeFixture('duplicate', '100000.00', '2026-11-15'),
      writeFixture('duplicate', '100000.00', '2026-11-15'),
    ]);
    assert.equal(attempts.filter((result) => result.status === 'fulfilled').length, 1);
    const duplicate = attempts.find((result) => result.status === 'rejected');
    assert.equal(duplicate?.reason?.code, 'P2002');
    await assert.rejects(writeFixture('interrupted', '0.01', '2026-11-15', true), /SYNTHETIC_INTERRUPTION/);

    const preciseAmount = '9999999999999999.99';
    await writeFixture('exact', preciseAmount, '2026-12-15');
    const scope = { tenantId, appType, branchId: branch.id, sourceType };
    const entries = await prisma.journalEntry.findMany({
      where: scope, orderBy: { entryDate: 'asc' }, include: { lines: { orderBy: { lineNo: 'asc' } } },
    });
    assert.deepEqual(entries.map((entry) => entry.sourceId), ['duplicate', 'exact']);
    assert.deepEqual(entries.map((entry) => entry.totalDebit.toFixed(2)), ['100000.00', preciseAmount]);
    assert.equal(entries[1].lines[0].debit.toFixed(2), preciseAmount);
    assert.equal(entries[1].lines[1].credit.toFixed(2), preciseAmount);
    const reversal = prepareDecimalJournalReversal(scope, entries[1]);
    assert.equal(reversal.sourceId, entries[1].id);
    assert.equal(reversal.lines[0].credit.toFixed(2), preciseAmount);
    assert.equal(reversal.lines[1].debit.toFixed(2), preciseAmount);
    const balances = await prisma.accountBalance.findMany({
      where: { tenantId, accountId: debitAccount.id }, orderBy: { periodKey: 'asc' },
    });
    assert.deepEqual(balances.map((balance) => balance.periodDr.toFixed(2)), ['100000.00', preciseAmount]);
  } finally {
    await prisma.$disconnect();
  }
});
