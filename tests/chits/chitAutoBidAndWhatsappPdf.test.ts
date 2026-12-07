import assert from 'node:assert/strict';
import { computeNextAutoBidStep, type ChitAutoBidRule } from '../../lib/chits/autoBid';
import { parseChitEngineConfig } from '../../lib/chits/engineTypes';
import { canSendChitWhatsAppDocuments } from '../../lib/plans';
import { createChitReportToken, verifyChitReportToken } from '../../lib/chits/reportToken';

const bounds = {
  minDiscount: 5000,
  maxDiscount: 35000,
  nextValidDiscount: 6000,
  canBidFurther: true,
  step: 1000,
};

// 1. Uncontested MAX_CAP bids only nextValidDiscount (never overbids straight to cap)
{
  const rules: ChitAutoBidRule[] = [
    { memberId: 'm1', customerId: 'c1', ticketNo: 1, enabled: true, mode: 'MAX_CAP', maxDiscount: 20000, updatedAt: 100 },
  ];
  const decision = computeNextAutoBidStep({
    chitValue: 100000,
    currentLeaderMemberId: 'm2',
    currentLeaderCustomerId: 'c2',
    bounds,
    rules,
    eligibleMemberIds: new Set(['m1', 'm2']),
  });
  assert.ok(decision, 'Expected uncontested MAX_CAP decision');
  assert.equal(decision.memberId, 'm1');
  assert.equal(decision.targetDiscount, 6000);
  assert.equal(decision.prizeAmount, 94000);
}

// 2. Two competing MAX_CAP auto-bidders jump past runner-up cap by 1 step
{
  const rules: ChitAutoBidRule[] = [
    { memberId: 'm1', customerId: 'c1', ticketNo: 1, enabled: true, mode: 'MAX_CAP', maxDiscount: 15000, updatedAt: 100 },
    { memberId: 'm2', customerId: 'c2', ticketNo: 2, enabled: true, mode: 'MAX_CAP', maxDiscount: 22000, updatedAt: 200 },
  ];
  const decision = computeNextAutoBidStep({
    chitValue: 100000,
    currentLeaderMemberId: null,
    currentLeaderCustomerId: null,
    bounds,
    rules,
    eligibleMemberIds: new Set(['m1', 'm2']),
  });
  assert.ok(decision, 'Expected winner between competing MAX_CAP rules');
  assert.equal(decision.memberId, 'm2');
  assert.equal(decision.targetDiscount, 16000);
  assert.equal(decision.prizeAmount, 84000);
}

// 3. COMPULSORY_WIN outbids MAX_CAP up to statutory/group ceiling
{
  const rules: ChitAutoBidRule[] = [
    { memberId: 'm1', customerId: 'c1', ticketNo: 1, enabled: true, mode: 'MAX_CAP', maxDiscount: 25000, updatedAt: 100 },
    { memberId: 'm2', customerId: 'c2', ticketNo: 2, enabled: true, mode: 'COMPULSORY_WIN', maxDiscount: null, updatedAt: 200 },
  ];
  const decision = computeNextAutoBidStep({
    chitValue: 100000,
    currentLeaderMemberId: 'm1',
    currentLeaderCustomerId: 'c1',
    bounds,
    rules,
    eligibleMemberIds: new Set(['m1', 'm2']),
  });
  assert.ok(decision, 'Expected COMPULSORY_WIN to outbid MAX_CAP');
  assert.equal(decision.memberId, 'm2');
  assert.equal(decision.mode, 'COMPULSORY_WIN');
  assert.equal(decision.targetDiscount, 26000);
}

// 4. Never self-bids against current leader or same customer when blockConsecutiveSelfBid is enabled
{
  const rules: ChitAutoBidRule[] = [
    { memberId: 'm1', customerId: 'c1', ticketNo: 1, enabled: true, mode: 'COMPULSORY_WIN', maxDiscount: null, updatedAt: 100 },
    { memberId: 'm3', customerId: 'c1', ticketNo: 3, enabled: true, mode: 'MAX_CAP', maxDiscount: 20000, updatedAt: 150 },
  ];
  const decision = computeNextAutoBidStep({
    chitValue: 100000,
    currentLeaderMemberId: 'm1',
    currentLeaderCustomerId: 'c1',
    bounds,
    rules,
    eligibleMemberIds: new Set(['m1', 'm3']),
    blockConsecutiveSelfBid: true,
  });
  assert.equal(decision, null, 'Must not self-bid against own or same customer ticket');
}

// 5. Admin toggle defaults to disabled (STABLE-2) and respects explicit enable
{
  const defCfg = parseChitEngineConfig(null, 'AUCTION_SIMPLE');
  assert.equal(Boolean(defCfg.autoBidding?.enabled), false);
  const enabledCfg = parseChitEngineConfig(JSON.stringify({ autoBidding: { enabled: true } }), 'AUCTION_SIMPLE');
  assert.equal(enabledCfg.autoBidding?.enabled, true);
}

// 6. Plan gate for WhatsApp PDF Document Broadcast
{
  assert.equal(canSendChitWhatsAppDocuments('trial'), false);
  assert.equal(canSendChitWhatsAppDocuments('free'), false);
  assert.equal(canSendChitWhatsAppDocuments('collector'), false);
  assert.equal(canSendChitWhatsAppDocuments('basic'), false);
  assert.equal(canSendChitWhatsAppDocuments('business'), true);
  assert.equal(canSendChitWhatsAppDocuments('enterprise'), true);
  assert.equal(canSendChitWhatsAppDocuments('lifetime'), true);
}

// 7. Signed PDF report token verification
{
  const secret = 'test-secret-key-for-chit-report-123456';
  const token = createChitReportToken(
    { tenantId: 't1', groupId: 'g1', auctionId: 'a1', lang: 'ta', ttlHours: 24 },
    secret,
  );
  const ok = verifyChitReportToken(token, 'g1', 'a1', secret);
  assert.ok(ok, 'Valid signed report token should verify');
  assert.equal(ok.tenantId, 't1');
  assert.equal(ok.lang, 'ta');
  assert.equal(verifyChitReportToken(token, 'g2', 'a1', secret), null);
  assert.equal(verifyChitReportToken(token + 'x', 'g1', 'a1', secret), null);
}

console.log('✓ All chit auto-bid & WhatsApp PDF broadcast tests passed');
