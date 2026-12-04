import assert from 'node:assert/strict';
import {
  isRouteEnabledForModules,
  mergeModuleLists,
  moduleForRoute,
  modulePath,
  parseModulePath,
  prefixDashboardHref,
} from '../types/modules';

assert.equal(modulePath('microlending', '/dashboard'), '/microlending/dashboard');
assert.deepEqual(parseModulePath('/microlending/loans/loan-1'), {
  module: 'microlending',
  page: '/loans/loan-1',
});
assert.deepEqual(parseModulePath('/portal'), { module: null, page: '/portal' });
assert.equal(prefixDashboardHref('/loans/LN0001', 'microlending'), '/microlending/loans/LN0001');
assert.equal(prefixDashboardHref('/api/export/loans', 'microlending'), '/api/export/loans');

assert.equal(moduleForRoute('/vehicles'), null);
assert.equal(moduleForRoute('/chits'), null);
assert.equal(moduleForRoute('/loans'), 'microlending');
assert.equal(moduleForRoute('/dashboard'), null);

assert.equal(isRouteEnabledForModules('/loans/new', ['microlending']), true);
assert.equal(isRouteEnabledForModules('/dashboard', []), true);
assert.equal(isRouteEnabledForModules('/microlending/loans/new', ['microlending']), true);
assert.equal(isRouteEnabledForModules('/microlending/vehicles', ['microlending']), false);
assert.equal(isRouteEnabledForModules('/microlending/wallet', ['microlending']), true);
assert.equal(isRouteEnabledForModules('/microlending/settings', ['microlending']), true);
assert.deepEqual(mergeModuleLists('["microlending"]', '["chitfunds","microlending"]'), ['microlending']);

console.log('module route tests passed');
