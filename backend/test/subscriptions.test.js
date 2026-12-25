const testURL = require('./database');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const test = require('node:test');
const { getInitialData, todayISO, plusDays } = require('../data/initialData');
const { weekday } = require('../data/subscriptionPlans');
const { createSubscription } = require('../controllers/subscriptionsController');
const { getDeliveries, setVacation } = require('../controllers/deliveriesController');
const { getAdminManifest } = require('../controllers/adminController');
const { getGoals, claimGoal } = require('../controllers/goalsController');

function call(handler, data, { body = {}, query = {}, params = {}, user } = {}) {
  let status = 200;
  let response;
  handler({ data, body, query, params, user }, {
    status(code) { status = code; return this; },
    json(value) { response = value; }
  });
  return { status, ...response };
}

test('fixed-term subscriptions price and schedule only the selected delivery days', () => {
  const data = getInitialData();
  data.subscriptions = [];
  const tomorrow = plusDays(todayISO(), 1);
  const monday = plusDays(tomorrow, (8 - weekday(tomorrow)) % 7);
  const create = plan => call(createSubscription, data, { body: { plan, startDate: monday, quantity: 1.5 } });
  const { subscription: weekends, status } = create('weekends');
  assert.equal(status, 201);
  assert.equal(weekends.firstDeliveryDate, plusDays(monday, 5));
  assert.equal(weekends.lastDeliveryDate, plusDays(monday, 27));
  assert.equal(weekends.deliveryCount, 8);
  assert.equal(weekends.total, data.products['a2-cow'].price * 1.5 * 8);
  const { subscription: weekdays } = create('weekdays');
  assert.equal(weekdays.deliveryCount, 20);
  assert.equal(weekdays.lastDeliveryDate, plusDays(monday, 25));
  const { subscription: season } = create('season');
  assert.equal(season.deliveryCount, 90);
  assert.equal(season.lastDeliveryDate, plusDays(monday, 89));
  assert.equal(create('weekly').subscription.deliveryCount, 7);
  assert.equal(call(createSubscription, data, { body: { plan: 'weekends', frequency: 'daily' } }).status, 400);

  const found = (items, id, key) => items.some(item => item[key] === id);
  const { schedule } = call(getDeliveries, data, { query: { from: monday, days: 35 } });
  assert.equal(schedule.filter(day => found(day.items, weekends.id, 'subId')).length, 8);
  assert.equal(schedule.filter(day => found(day.items, weekdays.id, 'subId')).length, 20);
  assert.equal(found(schedule[7].items, weekends.id, 'subId'), false);
  const manifest = date => call(getAdminManifest, data, { query: { date } }).manifest;
  assert.equal(found(manifest(plusDays(monday, 5)), weekends.id, 'sourceId'), true);
  assert.equal(found(manifest(plusDays(monday, 7)), weekends.id, 'sourceId'), false);
  const vacation = call(setVacation, data, {
    body: { subId: weekends.id, startDate: plusDays(monday, 5), endDate: plusDays(monday, 7) }
  });
  assert.equal(vacation.deliveriesPaused, 2);
  assert.equal(Object.hasOwn(weekends.deliveryStates, plusDays(monday, 7)), false);
});

test('goals count completed deliveries, reusable glass and distinct weeks, with one reward per milestone', () => {
  const data = getInitialData();
  const today = todayISO();
  const monday = plusDays(today, -((weekday(today) + 6) % 7) - 28);
  const delivered = [0, 1, 2, 7, 8, 14, 21].map(offset => plusDays(monday, offset));
  data.subscriptions = [
    { owner: 'customer', status: 'paused', days: 60, startDate: monday, bottlePref: 'glass', frequency: 'daily',
      deliveryStates: { ...Object.fromEntries(delivered.map((date, index) => [date, index ? { status: 'delivered' } : 'delivered'])),
        [plusDays(monday, 3)]: 'paused', [plusDays(monday, 4)]: 'failed', [plusDays(today, 1)]: 'delivered' } },
    { owner: 'customer', status: 'active', days: 28, startDate: monday, bottlePref: 'pouch', frequency: 'weekends',
      deliveryStates: { [monday]: 'delivered', [plusDays(monday, 5)]: { status: 'delivered' } } },
    { owner: 'retail', status: 'active', days: 28, startDate: monday, bottlePref: 'glass',
      deliveryStates: { [monday]: 'delivered' } }
  ];
  const goalStatus = () => call(getGoals, data).goals;
  assert.deepEqual(goalStatus().map(goal => goal.progress), [8, 7, 4]);
  const claim = id => call(claimGoal, data, { params: { id } });
  assert.equal(claim('glass-10').status, 409);
  assert.equal(claim('not-a-goal').status, 404);
  const ledgerSize = data.coinLedger.length;
  assert.equal(claim('delivery-7').status, 200);
  assert.equal(claim('delivery-7').status, 200);
  assert.equal(data.coinLedger.length, ledgerSize + 1);
  assert.equal(data.coinLedger.at(-1).amount, 5);
  assert.equal(goalStatus()[0].milestones[0].claimed, true);
});

test('connected store persists plan schedules and credits concurrent claims once for the right customer', {
  skip: !testURL && 'Provide TEST_DATABASE_URL for an isolated, migrated PostgreSQL database.'
}, async t => {
  const { pool } = require('../config/supabase');
  const domain = require('../middleware/domain');
  const { getSubscriptions } = require('../controllers/subscriptionsController');
  const buyer = { id: randomUUID() };
  const stranger = { id: randomUUID() };
  const fixture = randomUUID();
  const users = [buyer.id, stranger.id];
  t.after(async () => {
    try {
      await pool.query('DELETE FROM public.subscriptions WHERE user_id = ANY($1)', [users]);
      await pool.query('DELETE FROM auth.users WHERE id = ANY($1)', [users]);
    } finally {
      await pool.end();
    }
  });
  for (const id of users) {
    await pool.query('INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES ($1,$2,$3)',
      [id, id + '@example.com', { full_name: 'Plan test', phone: '9876543210', address: 'Test address', pincode: '509301' }]);
  }
  const handle = (action, { user = buyer, method = 'GET', body = {}, params = {} } = {}) => new Promise((resolve, reject) => {
    let status = 200;
    domain('customer', action)({ user, method, body, params, query: {} }, {
      status(code) { status = code; return this; },
      json(value) { resolve({ status, ...value }); }
    }, reject);
  });
  const created = await handle(createSubscription, { method: 'POST', body: { plan: 'weekends' } });
  assert.equal(created.status, 201);
  const [saved] = (await handle(getSubscriptions)).subscriptions;
  assert.equal(saved.frequency, 'weekends');
  assert.equal(saved.deliveryCount, 8);
  assert.deepEqual((await handle(getSubscriptions, { user: stranger })).subscriptions, []);

  const startDate = plusDays(todayISO(), -7);
  const states = Object.fromEntries(Array.from({ length: 7 }, (_, offset) => [plusDays(startDate, offset), { status: 'delivered' }]));
  await pool.query(`INSERT INTO public.subscriptions (id, user_id, product_id, plan, days,
      frequency, start_date, total, status, delivery_states, delivery_details)
    VALUES ($1, $2, 'a2-cow', 'weekly', 7, 'daily', $3, 665, 'completed', $4, '{"bottlePref":"glass"}')`,
  [fixture, buyer.id, startDate, states]);
  const claim = user => handle(claimGoal, { user, method: 'POST', params: { id: 'delivery-7' } });
  assert.equal((await claim(stranger)).status, 409);
  const [first, second] = await Promise.all([claim(buyer), claim(buyer)]);
  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  const { rows } = await pool.query("SELECT user_id, amount::float FROM public.coin_ledger WHERE id = $1",
    ['GOAL-' + buyer.id + '-delivery-7']);
  assert.deepEqual(rows, [{ user_id: buyer.id, amount: 5 }]);
});
