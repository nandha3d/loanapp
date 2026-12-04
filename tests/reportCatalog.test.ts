import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { reportRegistry } from '../lib/reports/registry';
import { classifyCashFlowEntryType } from '../lib/reports/builders/cash-flow';
import {
  getReportDefinitionForAppType,
  getReportsForAppType,
  reportDefinitions,
} from '../lib/reports/catalog';

const mlReports = getReportsForAppType('microlending');
assert.equal(mlReports.length > 0, true, 'microlending must expose reports');
assert.equal(getReportDefinitionForAppType('microlending', 'loan-register')?.slug, 'loan-register');
assert.equal(getReportDefinitionForAppType('microlending', 'npa-classification-report')?.slug, 'npa-classification-report');
assert.equal(getReportDefinitionForAppType('microlending', 'vehicle-hypothecation-report'), undefined);

assert.equal(classifyCashFlowEntryType('collection'), 'inflow');
assert.equal(classifyCashFlowEntryType('penalty_collection'), 'inflow');

const definitionSlugs = reportDefinitions.map((definition) => definition.slug);
assert.equal(new Set(definitionSlugs).size, definitionSlugs.length, 'report slugs must be defined once');
assert.deepEqual(
  [...definitionSlugs].sort(),
  Object.keys(reportRegistry).sort(),
  'every registered report slug, including compatibility aliases, must have catalog metadata',
);

for (const relativePath of [
  'app/api/v1/reports/[slug]/route.ts',
  'app/api/v1/reports/[slug]/export/route.ts',
]) {
  const source = readFileSync(join(process.cwd(), relativePath), 'utf8');
  assert.match(source, /getReportDefinitionForAppType/, `${relativePath} must enforce module-aware report access`);
  assert.doesNotMatch(source, /reportRegistry\[slug\]/, `${relativePath} must not bypass the catalog`);
}

const analyticsSource = readFileSync(
  join(process.cwd(), 'app/(dashboard)/[module]/analytics/page.tsx'),
  'utf8',
);
assert.match(analyticsSource, /getReportsForAppType/, 'analytics must render its report center from the catalog');
assert.doesNotMatch(analyticsSource, /moduleReportsByAppType/, 'analytics must not maintain a second report matrix');

console.log('reportCatalog tests passed');
