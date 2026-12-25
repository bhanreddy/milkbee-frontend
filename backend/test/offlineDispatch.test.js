const { test } = require('node:test');
const assert = require('node:assert/strict');
const { todayISO } = require('../data/initialData');
const { syncOfflineQueue } = require('../controllers/courierController');

const date = todayISO();
const stamp = new Date(Date.now() - 10000).toISOString();
const payment = { type: 'cod_order', id: 'QA', date, driverId: 'DRV-02', codCollected: true, timestamp: stamp };
const completion = { ...payment, status: 'delivered', timestamp: new Date().toISOString() };

function sync(order, updates) {
  let result;
  const data = { orders: [order], drivers: [{ id: 'DRV-02', active: true }] };
  syncOfflineQueue({ data, userProfile: { role: 'courier', driverId: 'DRV-02' }, body: { updates } },
    { json: value => { result = value; } });
  return result;
}

const fixture = overrides => ({ id: 'QA', date, driverId: 'DRV-02', total: 95, status: 'confirmed', ...overrides });

test('cash followed by delivery is idempotent when the acknowledgment is lost', () => {
  const order = fixture();
  assert.equal(sync(order, [payment, completion]).processedCount, 2);
  assert.equal(order.status, 'delivered');
  assert.equal(order.codCollected, true);
  const snapshot = structuredClone(order);
  assert.deepEqual(sync(order, [payment, completion]).errors, []);
  assert.deepEqual(order, snapshot);
});

test('reassigned, skipped, cancelled and superseded payments stay visible for review', () => {
  for (const overrides of [{ driverId: 'DRV-01' }, { status: 'cancelled' },
    { status: 'skipped' }, { status: 'failed' }, { status: 'unavailable' },
    { statusUpdatedAt: new Date(Date.now() + 1000).toISOString() }]) {
    const order = fixture(overrides);
    const snapshot = structuredClone(order);
    const result = sync(order, [payment, completion]);
    assert.equal(result.processedCount, 0);
    assert.deepEqual(result.errors.map(error => error.index), [0, 1]);
    assert.deepEqual(order, snapshot);
  }
});

test('a stale issue cannot silently replace a successful delivery in a mixed batch', () => {
  const order = fixture();
  const result = sync(order, [payment, completion, { ...payment, codCollected: undefined, status: 'skipped' }]);
  assert.equal(result.processedCount, 2);
  assert.equal(result.errors[0].index, 2);
  assert.equal(order.status, 'delivered');
});

test('a receipt cannot confirm missing cash on a completed stop or accept cash and skip together', () => {
  for (const [order, update] of [[fixture({ status: 'delivered' }), payment],
    [fixture(), { ...payment, status: 'skipped' }]]) {
    const before = structuredClone(order);
    const result = sync(order, [update]);
    assert.equal(result.failedCount, 1);
    assert.equal(result.processedCount, 0);
    assert.deepEqual(order, before);
  }
});
