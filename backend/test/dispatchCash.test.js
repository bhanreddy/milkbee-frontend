const test = require('node:test');
const assert = require('node:assert/strict');
const { getAdminMetrics } = require('../controllers/adminController');

test('dispatch cash excludes unresolved collections on skipped, failed and unavailable stops', () => {
  const date = '2026-12-24';
  const orders = [
    ['delivered', 500, true], ['skipped', 95], ['failed', 85], ['unavailable', 60],
    ['confirmed', 40], ['pending', 10], ['pending', 25, true], ['cancelled', 30]
  ].map(([status, total, codCollected]) => ({ date, status, total, codCollected, quantity: 1 }));
  const data = { orders, subscriptions: [], drivers: [], farmstead: {}, coinLedger: [] };
  let result;
  getAdminMetrics({ data, query: { date } }, { json: value => { result = value; } });
  assert.equal(result.metrics.pendingCODAmount, 50);
  assert.equal(result.metrics.collectedCODAmount, 525);
});

test('a skipped COD stop has no collection instruction or pending cash', () => {
  const { getCourierRoute } = require('../controllers/courierController');
  const date = '2026-12-24';
  const data = {
    farmstead: {}, products: {}, zones: [], subscriptions: [],
    drivers: [{ id: 'DRV-02', active: true }],
    orders: [{ id: 'test', date, status: 'skipped', driverId: 'DRV-02', total: 95, quantity: 1 }]
  };
  let route;
  getCourierRoute({ query: { date }, data }, { json: value => { route = value; } });
  assert.equal(route.codPendingTotal, 0);
  assert.equal(route.stops[0].notes, '');
});
