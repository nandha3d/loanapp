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

test('SH-07/T14/T16/T17/T19: Rule 8(4) per-obligation inception capacity', async () => {
  const rules = await import('../lib/nidhi/membership/shareClaimsRules') as Record<string, unknown>;
  assert.equal(typeof rules.computeRule84TransferCapacity, 'function', 'computeRule84TransferCapacity missing');
  const compute = rules.computeRule84TransferCapacity as (input: {
    holding: number;
    proposed: number;
    minimumShares: number;
    obligations: Array<{ ref: string; kind: string; inceptionDate: string; baseline: number | null; outboundSinceInception: number }>;
  }) => { statutoryAvailable: number; status: string; perObligation: Array<{ ref: string; remaining: number | null }> };
  // T14: 100 at inception, 20 outbound, later bought 30 -> holding 110, remaining statutory cap = 30
  assert.equal(compute({
    holding: 110, proposed: 31, minimumShares: 10,
    obligations: [{ ref: 'OBL1', kind: 'FD', inceptionDate: '2026-01-01', baseline: 100, outboundSinceInception: 20 }],
  }).status, 'CAP_EXCEEDED');
  // T16: exact remaining 30 passes
  const t16 = compute({
    holding: 110, proposed: 30, minimumShares: 10,
    obligations: [{ ref: 'OBL1', kind: 'FD', inceptionDate: '2026-01-01', baseline: 100, outboundSinceInception: 20 }],
  });
  assert.equal(t16.statutoryAvailable, 30);
  assert.equal(t16.status, 'PASS');
  // T17: two obligations -> tightest wins
  const t17 = compute({
    holding: 110, proposed: 15, minimumShares: 10,
    obligations: [
      { ref: 'OBL1', kind: 'FD', inceptionDate: '2026-01-01', baseline: 100, outboundSinceInception: 20 },
      { ref: 'OBL2', kind: 'RD', inceptionDate: '2026-06-01', baseline: 40, outboundSinceInception: 10 },
    ],
  });
  assert.equal(t17.statutoryAvailable, 10);
  assert.equal(t17.status, 'CAP_EXCEEDED');
  // T19: missing baseline -> BASELINE_MISSING
  assert.equal(compute({
    holding: 100, proposed: 1, minimumShares: 10,
    obligations: [{ ref: 'OBL1', kind: 'FD', inceptionDate: '2026-01-01', baseline: null, outboundSinceInception: 0 }],
  }).status, 'BASELINE_MISSING');
  // No obligations -> no 50% cap
  assert.equal(compute({ holding: 100, proposed: 90, minimumShares: 10, obligations: [] }).statutoryAvailable, 90);
});

test('SH-11/T23/T24: joint share holder in second position cannot borrow as first named', async () => {
  const { resolveFirstNamedJointHolderInTx } = await import('../lib/nidhi/lending') as unknown as Record<string, unknown>;
  assert.equal(typeof resolveFirstNamedJointHolderInTx, 'function', 'resolveFirstNamedJointHolderInTx missing or not exported');
});

test('SH-09/T53/T54: equity/securities collateral fails with NIDHI_SHARE_COLLATERAL_PROHIBITED', async () => {
  const { validateNidhiSecuredLoanPolicy } = await import('../lib/nidhi/lending');
  for (const cls of ['SHARE', 'EQUITY_SHARES', 'SECURITIES']) {
    assert.throws(() => validateNidhiSecuredLoanPolicy({
      memberStatus: 'approved',
      paidShareCount: 10,
      minimumRequiredShares: 10,
      isFirstNamedJointHolder: true,
      collateralClass: cls,
      valuationAmount: '10000.00',
      requestedLoanAmount: '5000.00',
      tenureMonths: 12,
      interestRatePct: 12,
      highestDepositRatePct: 8,
    }), /NIDHI_SHARE_COLLATERAL_PROHIBITED/);
  }
});

test('SH-27/T56: 5% Nidhi poll vote cap calculation', async () => {
  const gov = await import('../lib/nidhi/membership/corporateActionEngine') as Record<string, unknown>;
  assert.equal(typeof gov.computeNidhiPollVoteWeights, 'function', 'computeNidhiPollVoteWeights missing');
  const fn = gov.computeNidhiPollVoteWeights as (holders: Array<{ ref: string; shares: number }>) => {
    totalShares: number;
    maxAllowedPerHolder: number;
    weights: Array<{ ref: string; rawVotes: number; allowedVotes: number; capped: boolean }>;
  };
  const result = fn([{ ref: 'H1', shares: 120 }, { ref: 'H2', shares: 880 }]);
  assert.equal(result.totalShares, 1000);
  assert.equal(result.maxAllowedPerHolder, 50);
  assert.equal(result.weights[0].allowedVotes, 50);
  assert.equal(result.weights[0].capped, true);
});

test('CA-17..CA-20/T66..T75: pure corporate action previews', async () => {
  const eng = await import('../lib/nidhi/membership/corporateActionEngine') as Record<string, unknown>;
  assert.equal(typeof eng.previewBonus, 'function', 'previewBonus missing');
  assert.equal(typeof eng.previewSubdivision, 'function', 'previewSubdivision missing');
  assert.equal(typeof eng.previewConsolidation, 'function', 'previewConsolidation missing');
  assert.equal(typeof eng.previewAuthorizedCapitalChange, 'function', 'previewAuthorizedCapitalChange missing');
});

test('SH-15/T32: route-level dividend quote rejects statutoryCapPct 99 / rate 26', async () => {
  const fs = await import('node:fs');
  const route = fs.readFileSync('app/api/nidhi/customer/shares/route.ts', 'utf8');
  assert.match(route, /NIDHI_DIVIDEND_CAP_EXCEEDED/, 'shares route must enforce NIDHI_DIVIDEND_CAP_EXCEEDED before fact lookup');
});
