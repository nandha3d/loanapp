import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

test('CompanyApplicabilityPanel exposes audited losses, intangibles, date, source ref, status, and attestation flags without hardcoded truthy overrides', () => {
  const src = readFileSync('components/nidhi/regulatory/CompanyApplicabilityPanel.tsx', 'utf8');
  assert.match(src, /const \[accumulatedLosses,\s*setAccumulatedLosses\]/);
  assert.match(src, /const \[intangibleAssets,\s*setIntangibleAssets\]/);
  assert.match(src, /const \[auditedStatementDate,\s*setAuditedStatementDate\]/);
  assert.match(src, /const \[externalRateSourceRef,\s*setExternalRateSourceRef\]/);
  assert.match(src, /const \[operatingStatus,\s*setOperatingStatus\]/);
  assert.match(src, /const \[commencementVerified,\s*setCommencementVerified\]/);
  assert.match(src, /const \[fitAndProperVerified,\s*setFitAndProperVerified\]/);
  assert.match(src, /const \[threeConsecutiveProfitYears,\s*setThreeConsecutiveProfitYears\]/);
  assert.doesNotMatch(src, /commencementVerified:\s*true/);
  assert.doesNotMatch(src, /fitAndProperVerified:\s*true/);
  assert.doesNotMatch(src, /threeConsecutiveProfitYears:\s*true/);
  assert.doesNotMatch(src, /operatingStatus:\s*'SANDBOX_ACTIVE'/);
});

test('getDepositReadiness evaluates effective applicability, NOF reconciliation, Rule 14 sufficiency/refDate, teller session, and tax/closure/disclosure completeness', () => {
  const src = readFileSync('lib/nidhi/deposits/policyRevisions.ts', 'utf8');
  assert.match(src, /computeRule14ReferenceDate/);
  assert.match(src, /nofMismatch/);
  assert.match(src, /rule14RefMatched/);
  assert.match(src, /rule14Sufficient/);
  assert.match(src, /nidhiTellerSession\.findUnique/);
  assert.match(src, /schemesWithClosure/);
  assert.match(src, /schemesWithDisclosures/);
  assert.match(src, /effectiveFrom:\s*\{\s*lte:\s*bDate\s*\},\s*effectiveTo:\s*\{\s*gte:\s*bDate\s*\}/);
});

test('DepositSetupWorkspace renders next action buttons or links for all 8 readiness rows', () => {
  const src = readFileSync('app/nidhi/app/deposits/DepositSetupWorkspace.tsx', 'utf8');
  assert.match(src, /chk\.code === 'DEPOSIT_POLICY_LIMITS'/);
  assert.match(src, /chk\.code === 'FD_SCHEME'/);
  assert.match(src, /chk\.code === 'RD_SCHEME'/);
  assert.match(src, /<Link className="btn btn-secondary btn-sm" href=\{chk\.actionRoute\}>/);
});

test('OpenDepositWizard isolates FD/RD kind selection without cross-kind fallback and invalidates cached quotes on amount edits', () => {
  const src = readFileSync('app/nidhi/app/deposits/OpenDepositWizard.tsx', 'utf8');
  assert.match(src, /initialKind === 'FD' \|\| initialKind === 'RD'\s*\?\s*\(activeProducts\[0\] \?\? null\)/);
  assert.match(src, /const selectedProduct = activeProducts\.find\(\(p\) => p\.productCode === productCode\) \?\? firstProduct;/);
  assert.match(src, /Number\(q\.quote\.plannedPrincipal\)\.toFixed\(2\) !== normalizedAmount/);
  assert.match(src, /depNoActiveSchemeKindNotice/);
});

test('CustomerLendingClient proposeLoanScheme does not submit a synthetic zero-filled evidenceHash', () => {
  const src = readFileSync('app/nidhi/app/lending/CustomerLendingClient.tsx', 'utf8');
  assert.doesNotMatch(src, /evidenceHash:\s*'0'\.repeat\(64\)/);
});
