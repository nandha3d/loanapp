import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  getSettingsTabsForAppType,
  isLendingAppType,
  normalizeSettingsTab,
} from '../lib/moduleCapabilities';

assert.equal(isLendingAppType('microlending'), true);
assert.equal(isLendingAppType('chitfunds'), false);
assert.equal(isLendingAppType('autofinance'), false);

const mlTabs = getSettingsTabsForAppType('microlending', {
  whatsappSmsEnabled: true,
  bureauEnabled: true,
  npaEnabled: true,
});

for (const expectedTab of ['routes', 'penalty', 'packages', 'notifications', 'bureau', 'npa']) {
  assert.equal(mlTabs.includes(expectedTab), true, `${expectedTab} must be shown for microlending`);
}
assert.equal(mlTabs.includes('chittypes'), false);
assert.equal(mlTabs.includes('goldmaster'), false);
assert.equal(normalizeSettingsTab('microlending', 'npa', { npaEnabled: true }), 'npa');
assert.equal(normalizeSettingsTab('microlending', 'chittypes', { npaEnabled: true }), 'routes');

const settingsSource = readFileSync(
  join(process.cwd(), 'app/(dashboard)/[module]/settings/SettingsClient.tsx'),
  'utf8',
);
assert.match(settingsSource, /normalizeSettingsTab/, 'Settings must reject hidden tab query parameters');

console.log('moduleCapabilities tests passed');
