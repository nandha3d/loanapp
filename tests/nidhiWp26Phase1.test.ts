import assert from 'node:assert/strict';
import { test } from 'node:test';
import { prepareEncryptedEvidence } from '../lib/nidhi/evidenceStorage';
import { evaluateApprovalRuleVersion } from '../lib/nidhi/orgGovernance';
import {
  evaluateBranchEligibility,
  evaluatePrivacyDeletionEligibility,
  validateOpeningBalanceDryRun,
} from '../lib/nidhi/regulatoryDocRules';

test('WP26 Phase 1 pure rules: encrypted evidence validation, approval rules & regulatory checks', async (t) => {
  process.env.PII_ENCRYPTION_KEY = process.env.PII_ENCRYPTION_KEY || 'a'.repeat(64);

  await t.test('prepareEncryptedEvidence validates magic bytes, size, and encrypts at rest', () => {
    const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.from('synthetic-png-payload')]);
    const pdf = Buffer.from('%PDF-1.4\nsynthetic-pdf-payload');
    const jpg = Buffer.concat([Buffer.from('ffd8ff', 'hex'), Buffer.from('synthetic-jpg-payload')]);

    const resPng = prepareEncryptedEvidence(png, 'image/png');
    assert.equal(resPng.mimeType, 'image/png');
    assert.equal(resPng.sizeBytes, png.length);
    assert.match(resPng.checksumSha256, /^[a-f0-9]{64}$/);
    assert.ok(!resPng.encryptedContent.includes(png.toString('base64')));

    const resPdf = prepareEncryptedEvidence(pdf, 'application/pdf');
    assert.equal(resPdf.mimeType, 'application/pdf');

    const resJpg = prepareEncryptedEvidence(jpg, 'image/jpeg');
    assert.equal(resJpg.mimeType, 'image/jpeg');

    assert.throws(() => prepareEncryptedEvidence(Buffer.alloc(0), 'image/png'), /NIDHI_EVIDENCE_SIZE_INVALID/);
    assert.throws(() => prepareEncryptedEvidence(pdf, 'image/png'), /NIDHI_EVIDENCE_FORMAT_INVALID/);
    assert.throws(() => prepareEncryptedEvidence(png, 'application/octet-stream'), /NIDHI_EVIDENCE_FORMAT_INVALID/);

    const eicarPdf = Buffer.from('%PDF-1.4\nX5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*');
    assert.throws(() => prepareEncryptedEvidence(eicarPdf, 'application/pdf'), /NIDHI_EVIDENCE_MALWARE_DETECTED/);
    const jsPdf = Buffer.from('%PDF-1.4\n1 0 obj << /OpenAction << /S /JavaScript /JS (app.alert(1)) >> >> endobj');
    assert.throws(() => prepareEncryptedEvidence(jsPdf, 'application/pdf'), /NIDHI_EVIDENCE_MALWARE_DETECTED/);
  });

  await t.test('evaluateApprovalRuleVersion fails closed when rule is missing or out of range', () => {
    const rules = [
      {
        version: 'v1',
        action: 'loan_sanction',
        minAmount: '1.00',
        maxAmount: '50000.00',
        scope: 'BRANCH' as const,
        requiredApproverRole: 'nidhi_policy_checker',
      },
    ];
    const matched = evaluateApprovalRuleVersion(rules, { action: 'loan_sanction', amount: '25000.00', scope: 'BRANCH' });
    assert.equal(matched.version, 'v1');
    assert.throws(
      () => evaluateApprovalRuleVersion(rules, { action: 'loan_sanction', amount: '75000.00', scope: 'BRANCH' }),
      /NIDHI_APPROVAL_RULE_MISSING/,
    );
    assert.throws(
      () => evaluateApprovalRuleVersion(rules, { action: 'loan_sanction', amount: '1000.00', scope: 'ENTITY' }),
      /NIDHI_APPROVAL_RULE_MISSING/,
    );
  });

  await t.test('REG/AUD/PLT pure helpers enforce 3-year profitability, legal hold, and balanced opening dry-run', () => {
    const ineligible = evaluateBranchEligibility({
      yearsProfitable: 2,
      outsideState: false,
    });
    assert.equal(ineligible.eligible, false);
    assert.equal(ineligible.reason, 'NIDHI_BRANCH_3YR_PROFITABILITY_REQUIRED');

    const privacyBlocked = evaluatePrivacyDeletionEligibility({
      hasActiveLoans: false,
      hasActiveDeposits: false,
      hasLegalHold: true,
    });
    assert.equal(privacyBlocked.eligible, false);
    assert.equal(privacyBlocked.reason, 'NIDHI_RETENTION_HOLD_ACTIVE');

    const dryRun = validateOpeningBalanceDryRun([
      { accountCode: '1100', debit: '1000.00', credit: '0.00' },
      { accountCode: '2100', debit: '0.00', credit: '1000.00' },
    ]);
    assert.equal(dryRun.balanced, true);
  });
});
