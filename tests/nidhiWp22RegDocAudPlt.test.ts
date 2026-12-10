import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  documentTemplateSchema,
  evaluateBranchEligibility,
  evaluatePrivacyDeletionEligibility,
  evidenceUploadSchema,
  isNewOriginationPermitted,
  validateOpeningBalanceDryRun,
} from '../lib/nidhi/regulatoryDocRules';

test('WP22 pure rules: REG, DOC, AUD & PLT statutory & operational gates', async (t) => {
  await t.test('US-REG-002 & US-REG-005: company operating status and branch 3-yr profitability check', () => {
    assert.equal(isNewOriginationPermitted('NOTIFIED'), true);
    assert.equal(isNewOriginationPermitted('REFUSED'), false);
    assert.equal(isNewOriginationPermitted('WINDING_DOWN'), false);

    assert.equal(
      evaluateBranchEligibility({ yearsProfitable: 2, outsideState: false }).reason,
      'NIDHI_BRANCH_3YR_PROFITABILITY_REQUIRED',
    );
    assert.equal(
      evaluateBranchEligibility({ yearsProfitable: 3, outsideState: true }).reason,
      'NIDHI_BRANCH_OUTSIDE_STATE_PERMISSION_REQUIRED',
    );
    assert.equal(
      evaluateBranchEligibility({ yearsProfitable: 4, outsideState: true, permissionEvidenceHash: 'a'.repeat(64) }).eligible,
      true,
    );
  });

  await t.test('US-DOC-002/003 & US-AUD-003: disclosures, file validation & privacy retention hold', () => {
    assert.throws(
      () =>
        documentTemplateSchema.parse({
          templateCode: 'FD_CERT',
          version: 1,
          channel: 'PDF_RECEIPT',
          locale: 'en',
          bodyTemplate: 'Certificate body for {{member}}',
          disclosuresIncluded: false,
        }),
      /NIDHI_MANDATORY_DISCLOSURES_REQUIRED/,
    );

    const file = evidenceUploadSchema.parse({
      artifactRef: 'KYC-DOC-01',
      mimeType: 'application/pdf',
      sizeBytes: 204800,
      checksumSha256: 'b'.repeat(64),
      legalHold: true,
    });
    assert.equal(file.legalHold, true);

    assert.equal(
      evaluatePrivacyDeletionEligibility({ hasActiveLoans: true, hasActiveDeposits: false, hasLegalHold: false }).reason,
      'NIDHI_RETENTION_HOLD_ACTIVE',
    );
    assert.equal(
      evaluatePrivacyDeletionEligibility({ hasActiveLoans: false, hasActiveDeposits: false, hasLegalHold: false }).eligible,
      true,
    );
  });

  await t.test('US-PLT-007: opening balance dry run balance & duplicate checks', () => {
    assert.throws(
      () =>
        validateOpeningBalanceDryRun([
          { accountCode: '1010', debit: '10000.00', credit: '0.00' },
          { accountCode: '2010', debit: '0.00', credit: '9000.00' },
        ]),
      /NIDHI_OPENING_BALANCE_UNBALANCED/,
    );

    const ok = validateOpeningBalanceDryRun([
      { accountCode: '1010', debit: '10000.00', credit: '0.00' },
      { accountCode: '2010', debit: '0.00', credit: '10000.00' },
    ]);
    assert.equal(ok.balanced, true);
    assert.equal(ok.totalDebit, '10000.00');
  });
});
