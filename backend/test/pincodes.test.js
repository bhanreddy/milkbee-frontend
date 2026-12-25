const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');

test('admin PIN edits control delivery availability and new bookings', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'delivery-pins-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  process.env.DATA_MODE = 'demo';
  process.env.DEMO_DB_FILE = path.join(dir, 'store.json');
  const server = require('../server').listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api/';
  async function request(route, method = 'GET', status = 200, body) {
    const response = await fetch(base + route, {
      method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    });
    const result = await response.json();
    assert.equal(response.status, status, JSON.stringify(result.error));
    return result;
  }

  assert.equal((await request('shop/delivery/509301')).serviceable, true);
  assert.equal((await request('shop/delivery/500033')).serviceable, false);
  for (const pincode of ['012345', '123']) {
    await request('customer', 'PUT', 400, { pincode });
    await request('orders', 'POST', 400, { pincode });
    await request('subscriptions', 'POST', 400, { plan: 'weekly', pincode });
  }
  assert.equal((await request('customer')).customer.pincode, '509301');
  const route = 'admin/zones/zone-jadcherla/pincodes/';
  await request(route + '012345', 'PUT', 400);
  await request(route + '509301', 'PUT', 409);
  await request(route + '500099', 'PUT');
  assert.equal((await request('shop/delivery/500099')).serviceable, true);
  const { order } = await request('orders', 'POST', 201, { pincode: '500099' });
  assert.equal(order.zone, 'zone-jadcherla');
  await request(route + '500099', 'DELETE');
  assert.equal((await request('shop/delivery/500099')).serviceable, false);
  await request('orders', 'POST', 400, { pincode: '500099' });
  await request('subscriptions', 'POST', 400, { plan: 'weekly', pincode: '500099' });
  await request(route + '509301', 'DELETE');
  const data = JSON.parse(fs.readFileSync(process.env.DEMO_DB_FILE, 'utf8'));
  require('../data/initialData').seedPincodes(data.zones);
  assert.deepEqual(data.zones.find(zone => zone.id === 'zone-jadcherla').pincodes, []);
  assert.equal(data.orders.find(item => item.id === order.id).zone, 'zone-jadcherla');
});
