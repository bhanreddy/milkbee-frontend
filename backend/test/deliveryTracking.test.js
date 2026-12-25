const testURL = require('./database');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const test = require('node:test');
const { filterFix, distanceMeters } = require('../tracking/gpsFilter');
const { todayISO } = require('../data/initialData');

const fix = (recordedAt, changes = {}) => ({
  latitude: 17.43, longitude: 78.4, accuracy: 12, speed: 0, heading: 120, recordedAt, ...changes
});

test('delivery GPS reduces jitter, preserves uncertainty and rejects implausible movement and replays', () => {
  const first = filterFix(null, fix(1000));
  assert.equal(first.accepted, true);
  const raw = fix(3000, { latitude: 17.43008 });
  const jitter = filterFix(first.state, raw);
  assert.equal(jitter.reason, 'stationary');
  assert.equal(jitter.state.position.heading, null);
  assert.ok(distanceMeters(first.state.position, jitter.state.position) < distanceMeters(first.state.position, raw));
  assert.ok(jitter.state.position.accuracy > raw.accuracy);
  for (const [observation, reason] of [
    [fix(5000, { latitude: 18 }), 'implausible_jump'],
    [fix(5000, { accuracy: 51 }), 'poor_accuracy'],
    [fix(5000, { accuracy: null }), 'poor_accuracy'],
    [fix(5000, { mocked: true }), 'mocked'],
    [fix(3000), 'out_of_order']
  ]) {
    const result = filterFix(jitter.state, observation);
    assert.equal(result.reason, reason);
    assert.equal(result.state.position, jitter.state.position);
  }
  const moving = filterFix(jitter.state, fix(5000, { latitude: 17.4304, speed: 17 }));
  assert.equal(moving.state.position.heading, 120);
  assert.ok(distanceMeters(moving.state.position, fix(5000, { latitude: 17.4304 })) <= 9);
});

test('delivery GPS requires independent coherent fixes over four seconds after losing signal', () => {
  let result = filterFix(null, fix(1000));
  const recovered = time => fix(time, { latitude: 17.5 });
  for (const [observation, reason] of [
    [recovered(31000), 'reacquiring'],
    [recovered(31000), 'out_of_order'],
    [fix(33000, { accuracy: 51 }), 'poor_accuracy'],
    [recovered(35000), 'reacquiring'],
    [recovered(37000), 'reacquiring'],
    [recovered(39000), 'reacquired']
  ]) {
    result = filterFix(result.state, observation);
    assert.equal(result.reason, reason);
    assert.equal(result.state.position.recordedAt, reason === 'reacquired' ? 39000 : 1000);
  }
});

test('delivery tracking persists and scopes each session to the assigned courier and pending deliveries', {
  skip: !testURL && 'Provide TEST_DATABASE_URL for an isolated, migrated PostgreSQL database.'
}, async t => {
  const { pool } = require('../config/supabase');
  const tracking = require('../tracking/controller');
  const domain = require('../middleware/domain');
  const courier = { id: randomUUID(), role: 'courier', driverId: 'DRV-01' };
  const buyer = { id: randomUUID(), role: 'customer' };
  const stranger = { id: randomUUID(), role: 'customer' };
  const admin = { id: randomUUID(), role: 'admin' };
  const users = [courier, buyer, stranger, admin].map(user => user.id);
  const date = todayISO();
  const orderId = randomUUID();
  const subId = randomUUID();
  t.after(async () => {
    try {
      await pool.query('DELETE FROM public.orders WHERE id = $1', [orderId]);
      await pool.query('DELETE FROM public.subscriptions WHERE id = $1', [subId]);
      await pool.query('DELETE FROM auth.users WHERE id = ANY($1)', [users]);
    } finally {
      await pool.end();
    }
  });
  for (const id of users) {
    await pool.query('INSERT INTO auth.users (id,email,raw_user_meta_data) VALUES ($1,$2,$3)',
      [id, id + '@example.com', { full_name: 'Tracking test' }]);
  }
  await pool.query("UPDATE public.profiles SET role = 'courier', driver_id = 'DRV-01' WHERE id = $1", [courier.id]);
  await pool.query(`INSERT INTO public.orders
    (id,user_id,owner,product_id,product_name,date,quantity,subtotal,total,name,phone,address,delivery_details)
    VALUES ($1,$2,'customer','a2-cow','Milk',$3,1,95,95,'Customer','','', '{"driverId":"DRV-01"}')`, [orderId, buyer.id, date]);
  await pool.query(`INSERT INTO public.subscriptions
    (id,user_id,owner,product_id,plan,days,quantity,start_date,total,name,phone,address,delivery_details)
    VALUES ($1,$2,'customer','a2-cow','daily',1,1,$3,95,'Customer','','', '{"driverId":"DRV-01"}')`, [subId, buyer.id, date]);

  const call = (scope, action, user, body = {}) => new Promise((resolve, reject) => {
    const method = scope === 'tracking-courier' ? 'POST' : 'GET';
    let status = 200;
    domain(scope, tracking[action])({ user, userProfile: user, body, method, query: {} }, {
      status(code) { status = code; return this; },
      json(result) { resolve({ status, ...result }); }
    }, reject);
  });
  const write = (action, body, user = courier) => call('tracking-courier', action, user, body);
  const view = user => call('tracking-customer', 'customer', user);
  assert.equal((await view(buyer)).routes[0].status, 'waiting');
  assert.equal((await write('start', { date, driverId: 'DRV-02' })).status, 404);
  const { sessionId } = await write('start', { date, driverId: 'DRV-01' });
  const session = { driverId: 'DRV-01', sessionId };
  assert.equal((await view(buyer)).routes[0].status, 'acquiring');
  assert.equal((await write('locations', { ...session, fixes: [fix(Date.now())] }, admin)).status, 409);

  const captured = Date.now() - 2000;
  const send = recordedAt => write('locations', { ...session, fixes: [fix(recordedAt)] });
  assert.equal((await send(captured)).accepted, 1);
  await Promise.all([send(captured + 1000), send(captured + 1500)]);
  const buyerRoute = (await view(buyer)).routes[0];
  assert.equal(buyerRoute.status, 'live');
  assert.equal(buyerRoute.position.recordedAt, captured + 1500);
  assert.deepEqual((await view(stranger)).routes, []);
  assert.equal('trail' in buyerRoute, false);
  const fleet = await call('tracking-admin', 'admin', admin);
  const activeVan = fleet.routes.find(route => route.driverId === 'DRV-01');
  assert.equal(activeVan.status, 'live');
  assert.ok(activeVan.trail.length > 0);
  assert.equal(activeVan.counts.pending, 2);
  await pool.query("UPDATE public.profiles SET driver_id = 'DRV-02' WHERE id = $1", [courier.id]);
  assert.equal((await view(buyer)).routes[0].position, null);
  assert.equal((await call('tracking-admin', 'admin', admin)).routes.find(r => r.driverId === 'DRV-01').status, 'waiting');
  await pool.query("UPDATE public.profiles SET driver_id = 'DRV-01' WHERE id = $1", [courier.id]);

  await pool.query(`UPDATE public.delivery_tracking SET filter_state =
    jsonb_set(filter_state, '{position,recordedAt}', to_jsonb($1::bigint)) WHERE driver_id = 'DRV-01'`, [captured - 30_000]);
  assert.equal((await view(buyer)).routes[0].status, 'delayed');
  await pool.query(`UPDATE public.delivery_tracking SET filter_state =
    jsonb_set(filter_state, '{position,recordedAt}', to_jsonb($1::bigint)) WHERE driver_id = 'DRV-01'`, [captured - 300_000]);
  assert.equal((await view(buyer)).routes[0].position, null);
  assert.equal((await send(Date.now())).accepted, 1);

  await pool.query("UPDATE public.orders SET status = 'delivered' WHERE id = $1", [orderId]);
  assert.equal((await view(buyer)).routes[0].status, 'live');
  await pool.query(`UPDATE public.subscriptions SET delivery_details = '{"driverId":"DRV-02"}' WHERE id = $1`, [subId]);
  assert.deepEqual((await view(buyer)).routes.map(row => [row.driverId, row.status]), [['DRV-02', 'waiting']]);
  await pool.query(`UPDATE public.subscriptions SET delivery_states = jsonb_build_object($2::text, 'paused') WHERE id = $1`, [subId, date]);
  const finished = await view(buyer);
  assert.deepEqual(finished.routes, []);
  assert.deepEqual(finished.counts, { delivered: 1, pending: 0, issues: 0, paused: 1 });
  assert.equal((await send(Date.now())).ended, true);
  assert.equal((await write('locations', { ...session, fixes: [fix(Date.now())] })).status, 409);

  await pool.query("UPDATE public.orders SET status = 'pending' WHERE id = $1", [orderId]);
  const restart = await write('start', { date, driverId: 'DRV-01' });
  await write('stop', session);
  assert.equal((await view(buyer)).routes[0].status, 'acquiring');
  await write('stop', { ...session, sessionId: restart.sessionId });
  assert.equal((await view(buyer)).routes[0].status, 'waiting');
});
