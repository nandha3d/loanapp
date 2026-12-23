import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Prisma } from '@prisma/client';
import { computeNidhiDividendEntitlements } from '../lib/nidhi/membership/shareLifecycle';
import { getEffectiveAuthorizedSharesInTx } from '../lib/nidhi/membership/shares';
import type { NidhiPolicyActor } from '../lib/nidhi/policyStore';

const actor: NidhiPolicyActor = { tenantId: 'tenant', appType: 'microlending', branchId: 'branch', userId: 'maker', role: 'admin' };
const terms = { fyCode: 'FY2026-27', resolutionRef: 'resolution-a', recordDate: '2026-12-01', businessDate: '2026-12-23', distributableProfit: '10000.00', dividendRatePct: '26', statutoryCapPct: '99', faceValue: '10.00', evidenceHash: 'a'.repeat(64) };
const decimal = (value: string) => new Prisma.Decimal(value);
const dividendDb = () => ({
  nidhiShareAllotment: { findMany: async () => [{ memberProfileId: 'member', shareCount: 100, nominalValue: decimal('10'), paidAmount: decimal('1000') }] },
  nidhiShareTransfer: { findMany: async () => [] },
  nidhiDividendDeclaration: { findMany: async () => [] },
}) as unknown as Prisma.TransactionClient;

test('SH-15: client cannot raise dividend cap above statutory ceiling', async () => {
  await assert.rejects(computeNidhiDividendEntitlements(dividendDb(), actor, terms), /NIDHI_DIVIDEND_CAP_EXCEEDED/);
});

test('SH-15: company cumulative fiscal dividend cannot exceed statutory cap', async () => {
  const tx = dividendDb();
  Object.assign(tx, { nidhiDividendDeclaration: { findMany: async () => [{ fyCode: 'FY2026-27', dividendRatePct: decimal('20'), faceValue: decimal('10'), totalGross: decimal('200'), eligibleShares: 100, declarationEvent: { businessDate: new Date('2026-11-01') } }] } });
  await assert.rejects(computeNidhiDividendEntitlements(tx, actor, { ...terms, dividendRatePct: '10', statutoryCapPct: '25' }), /NIDHI_DIVIDEND_CAP_EXCEEDED/);
});

test('SH-04: select capital revision by business effective date, not most recent review', async () => {
  const row = (id: string, effectiveFrom: string, authorizedShares: number) => ({ id, requestedById: 'maker', approvedById: 'checker', reviewedAt: new Date('2026-12-01'), createdAt: new Date('2026-12-01'), reviewNote: JSON.stringify({ effectiveFrom, authorizedShares, nominalValue: '10.00', evidenceHash: 'a'.repeat(64), reason: 'Board resolution' }) });
  const current = row('current', '2026-01-01', 1000);
  const future = row('future', '2099-01-01', 2000);
  const tx = { accountingApproval: { findFirst: async () => future, findMany: async () => [future, current] } } as unknown as Prisma.TransactionClient;
  const result = await getEffectiveAuthorizedSharesInTx(tx, actor);
  assert.equal(result?.approvalId, 'current');
});

test('SH-15: missing independently approved profit cannot authorize a declaration', async () => {
  const tx = dividendDb();
  Object.assign(tx, { nidhiStatutoryInput: { findMany: async () => [] } });
  await assert.rejects(computeNidhiDividendEntitlements(tx, actor, { ...terms, dividendRatePct: '10', statutoryCapPct: '25.00' }), /NIDHI_DIVIDEND_PROFIT_UNVERIFIED/);
});

test('SH-15: certified profit permits exact 25 percent and rejects a one-millionth percent excess', async () => {
  const tx = dividendDb();
  Object.assign(tx, {
    nidhiDividendDeclaration: { findMany: async () => [{ fyCode: 'FY2026-27', dividendRatePct: decimal('20'), faceValue: decimal('10'), totalGross: decimal('200'), eligibleShares: 100, declarationEvent: { businessDate: new Date('2026-11-01') } }] },
    nidhiStatutoryInput: { findMany: async () => [{ id: 'fiscal-1', dividendDistributableProfit: decimal('1000'), evidenceHash: 'b'.repeat(64), evidenceArtifactId: 'artifact-1', makerId: 'maker', checkerId: 'checker', caReviewerId: 'ca' }] },
    appSetting: { findUnique: async () => ({ value: JSON.stringify([{ userId: 'ca', branchId: '*', designation: 'chartered_accountant', credentialStatus: 'SYNTHETIC' }]) }) },
    auditLog: { findFirst: async () => ({ newValue: JSON.stringify({ evidenceHash: 'b'.repeat(64), dividendFiscalYear: 'FY2026-27', dividendDistributableProfit: '1000.00' }) }) },
    nidhiEncryptedEvidence: { findFirst: async () => ({ checksumSha256: 'c'.repeat(64) }) },
  });
  const approved = { ...terms, dividendRatePct: '5', statutoryCapPct: '25.00', distributableProfit: '1000.00' };
  const quote = await computeNidhiDividendEntitlements(tx, actor, approved);
  assert.equal(quote.totalGross, '50.00');
  assert.equal(quote.cumulativeFiscalRatePct, '25.000000');
  assert.equal(quote.fiscalFactRevisionId, 'fiscal-1');
  await assert.rejects(computeNidhiDividendEntitlements(tx, actor, { ...approved, dividendRatePct: '5.000001' }), /NIDHI_DIVIDEND_CAP_EXCEEDED/);
  await assert.rejects(computeNidhiDividendEntitlements(tx, actor, { ...approved, distributableProfit: '2000.00' }), /NIDHI_DIVIDEND_REQUEST_CONFLICT/);
});
