const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createServer } = require('node:http');
const { once } = require('node:events');
const test = require('node:test');

const testURL = process.env.TEST_DATABASE_URL;
test('staff management enforces roles and persists targeted business updates', {
  skip: !testURL && 'Provide TEST_DATABASE_URL for an isolated, migrated PostgreSQL database.'
}, async t => {
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(new URL(testURL).hostname));
  const users = Object.fromEntries(['admin', 'courier', 'customer'].map(role => [role, randomUUID()]));
  const passwordUpdates = [];
  const email = 'customer-' + users.customer + '@test.example';
  const auth = createServer((req, res) => {
    const role = req.headers.authorization?.split(' ')[1];
    res.setHeader('Content-Type', 'application/json');
    if (req.method === 'PUT' && req.url?.startsWith('/auth/v1/admin/users/')) {
      assert.equal(role, 'local-test-service');
      passwordUpdates.push(req.url.split('/').at(-1));
      res.end(JSON.stringify({ id: passwordUpdates.at(-1) }));
      return;
    }
    if (req.url !== '/auth/v1/user' || !Object.hasOwn(users, role)) {
      res.writeHead(401).end(JSON.stringify({ message: 'Invalid test session' }));
      return;
    }
    res.end(JSON.stringify({ id: users[role], email: role + '@test.example', role: 'authenticated' }));
  }).listen(0, '127.0.0.1');
  await once(auth, 'listening');
  process.env.SUPABASE_URL = 'http://127.0.0.1:' + auth.address().port;
  process.env.SUPABASE_PUBLISHABLE_KEY = 'local-test-public';
  process.env.SUPABASE_SECRET_KEY = 'local-test-service';
  process.env.DATABASE_URL = testURL;
  process.env.DATABASE_SSL = 'disable';
  process.env.DATA_MODE = 'supabase';

  const { pool } = require('../config/supabase');
  const { tomorrow } = require('../data/rules');
  const app = require('../server');
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const batchId = '#TEST-' + randomUUID();
  const newSignup = randomUUID();
  let newProductId;
  const { rows: [{ cards: oldCards }] } = await pool.query("SELECT settings->'heroCards' AS cards FROM public.farmstead WHERE id='main'");
  const { rows: [oldSettings] } = await pool.query(`SELECT coalesce(settings->'storefront','null') AS storefront,
    coalesce(settings->'storefrontRevisions','null') AS revisions FROM public.farmstead WHERE id='main'`);
  t.after(async () => {
    try {
      await pool.query("UPDATE public.farmstead SET settings=CASE WHEN $1::jsonb IS NULL THEN settings-'heroCards' ELSE jsonb_set(settings,'{heroCards}',$1) END WHERE id='main'",
        [oldCards == null ? null : JSON.stringify(oldCards)]);
      await pool.query(`UPDATE public.farmstead SET settings=(settings-'storefront'-'storefrontRevisions')
        || jsonb_strip_nulls(jsonb_build_object('storefront',$1::jsonb,'storefrontRevisions',$2::jsonb)) WHERE id='main'`,
      [JSON.stringify(oldSettings.storefront), JSON.stringify(oldSettings.revisions)]);
      await pool.query('DELETE FROM public.support_requests WHERE email=$1', [email]);
      await pool.query('DELETE FROM public.lab_reports WHERE batch_id=$1', [batchId]);
      await pool.query('DELETE FROM public.market_audit_log WHERE actor_id=ANY($1)', [Object.values(users)]);
      await pool.query('DELETE FROM public.orders WHERE user_id=ANY($1)', [Object.values(users)]);
      await pool.query('DELETE FROM public.subscriptions WHERE user_id=ANY($1)', [Object.values(users)]);
      if (newProductId) {
        await pool.query(`DELETE FROM public.inventory_adjustments WHERE variant_id IN (
          SELECT id FROM public.product_variants WHERE product_id=$1)`, [newProductId]);
        await pool.query('DELETE FROM public.products WHERE id=$1', [newProductId]);
      }
      await pool.query('DELETE FROM auth.users WHERE id=ANY($1)', [[...Object.values(users), newSignup]]);
    } finally {
      await pool.end();
      server.close();
      auth.close();
    }
  });

  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  async function call(path, role, method = 'GET', data, status = 200, key) {
    const response = await fetch(base + path, { method, headers: {
      ...(role && { Authorization: 'Bearer ' + role }), ...(key && { 'Idempotency-Key': key }),
      'Content-Type': 'application/json'
    }, ...(data && { body: JSON.stringify(data) }) });
    const body = await response.json();
    assert.equal(response.status, status, path + ': ' + (body.error || ''));
    return body;
  }

  for (const [role, id] of Object.entries(users)) {
    await pool.query('INSERT INTO auth.users (id,email,raw_user_meta_data) VALUES ($1,$2,$3)', [id, role + '-' + id + '@test.example', {
      full_name: 'Test ' + role, phone: '9899999999', address: 'Fixture Lane', pincode: '509301'
    }]);
    await pool.query('UPDATE public.profiles SET role=$2,driver_id=$3 WHERE id=$1', [id, role, role === 'courier' ? 'DRV-01' : null]);
  }

  const inbox = '/admin/support-requests';
  await call(inbox, null, 'GET', undefined, 401);
  await call(inbox, 'customer', 'GET', undefined, 403);
  await call(inbox, 'courier', 'GET', undefined, 403);
  await call('/help/delete-account', null, 'POST', { email }, 400);
  await call('/help/delete-data', null, 'POST', { email, confirm: 'yes' }, 400);
  const { reference } = await call('/help/delete-account', null, 'POST', { email, confirm: 'yes' }, 201);
  assert(reference);
  const web = await fetch(new URL('/support', base), { method: 'POST',
    body: new URLSearchParams({ email, message: 'Fixture inquiry' }) });
  assert.equal(web.status, 201);
  assert.match(await web.text(), /Request received/);
  await call('/help/delete-data', null, 'POST', { email, confirm: 'yes', message: 'My alerts' }, 201);
  await call('/help/support', null, 'POST', { email, message: 'Test' }, 201);
  await call('/help/support', null, 'POST', { email: email.toUpperCase(), message: 'Test' }, 429);
  const messages = (await call(inbox, 'admin')).requests;
  assert(messages.some(r => r.id === reference && r.kind === 'delete-account' && r.email === email));
  assert(messages.some(r => r.email === email && r.message === 'Fixture inquiry'));
  await call(inbox + '/' + reference, 'customer', 'DELETE', undefined, 403);
  await call(inbox + '/' + reference, 'admin', 'DELETE');
  assert(!(await call(inbox, 'admin')).requests.some(r => r.id === reference));
  assert.equal((await pool.query('SELECT id FROM auth.users WHERE id=$1',[users.customer])).rowCount, 1);

  const staff = '/admin/management';
  const customerPath = staff + '/customers/' + users.customer;
  await call(staff + '/customers', null, 'GET', undefined, 401);
  await call(customerPath, 'customer', 'PUT', { city: 'Unauthorised' }, 403);
  await call(staff + '/customers', 'courier', 'GET', undefined, 403);
  await call('/shop/manage/products', 'customer', 'GET', undefined, 403);
  await call('/admin/drivers', 'courier', 'GET', undefined, 403);
  const fleet = (await call('/admin/drivers', 'admin')).drivers;
  assert(fleet.length);
  await call('/courier/route?driverId=' + fleet[0].id, 'admin');
  const otherVan = fleet.find(driver => driver.id !== 'DRV-01');
  if (otherVan) await call('/courier/route?driverId=' + otherVan.id, 'courier', 'GET', undefined, 403);
  await call('/shop/manage/products?limit=1', 'admin');

  assert((await call(staff + '/customers?q=Test%20customer', 'admin')).customers.some(item => item.id === users.customer));
  await call(customerPath, 'admin', 'PUT', { name: 'Updated test customer', role: 'admin' });
  assert.equal((await call('/customer', 'customer')).customer.name, 'Updated test customer');
  assert.equal((await call('/customer', 'customer')).customer.role, 'customer');

  const key = randomUUID();
  for (let index = 0; index < 2; index++) {
    assert.equal((await call(customerPath + '/coins', 'admin', 'POST', { amount: 15, reason: 'Fixture credit' }, 200, key)).balance, 65);
  }
  await call(customerPath + '/coins', 'admin', 'POST', { amount: 16, reason: 'Fixture credit' }, 409, key);
  await call(customerPath + '/coins', 'admin', 'POST', { amount: -100, reason: 'Fixture overdraft' }, 409, randomUUID());

  const { order } = await call('/orders', 'customer', 'POST', { product: 'a2-cow', quantity: 1, date: tomorrow(), redeemCoins: true }, 201, randomUUID());
  assert((await call(customerPath, 'admin')).orders.some(item => item.id === order.id));
  await call(staff + '/orders/' + order.id + '/cancel', 'admin', 'POST', { reason: 'Fixture cancellation' });
  await call(staff + '/orders/' + order.id + '/cancel', 'admin', 'POST', { reason: 'Fixture retry' });
  assert.equal((await call(customerPath, 'admin')).balance, 65);
  assert((await call('/orders', 'customer')).orders.some(item => item.id === order.id && item.status === 'cancelled'));

  const { subscription } = await call('/subscriptions', 'customer', 'POST', { product: 'a2-cow', plan: 'weekly', startDate: tomorrow() }, 201, randomUUID());
  for (const status of ['paused', 'active']) {
    const result = await call(staff + '/subscriptions/' + subscription.id, 'admin', 'PUT', { status });
    assert.equal(result.subscription.status, status);
  }

  const report = { date: tomorrow(), isSample: true, create: true, milkingTime: '04:15 AM', farmLocation: 'Fixture farm',
    chillerTemp: '3.8°C', nablAccreditation: 'Fixture accreditation', fssaiLicense: 'Fixture licence', technologist: 'Fixture technician',
    status: 'Sample result', parameters: [{ test: 'Temperature', value: '3.8°C', result: 'Pass', benchmark: 'Below 4°C' }] };
  const reportPath = staff + '/lab-reports/' + encodeURIComponent(batchId);
  await call(reportPath, 'customer', 'PUT', report, 403);
  await call(reportPath, 'admin', 'PUT', report);
  await call(reportPath, 'admin', 'PUT', report, 409);
  await call(reportPath, 'admin', 'PUT', { ...report, create: false, status: 'Updated sample' });
  assert.equal((await call(reportPath, 'admin')).report.status, 'Updated sample');
  await call(reportPath, 'admin', 'PUT', { ...report, create: false, isSample: false });
  assert.equal((await call('/lab/report')).report.batchId, batchId);

  const one = (await call('/admin/hero-cards', 'admin', 'POST', { id: 'fixture', title: 'Test showcase 1' }, 201)).card;
  const two = (await call('/admin/hero-cards', 'admin', 'POST', { id: 'fixture', title: 'Test showcase 2' }, 201)).card;
  assert.notEqual(one.id, two.id);
  const edited = (await call('/admin/hero-cards/' + two.id, 'admin', 'PUT', { title: 'Updated test showcase' })).card;
  assert.equal(edited.id, two.id);
  assert((await call('/shop/storefront')).editorial.some(card => card.title === 'Updated test showcase'));
  await call('/admin/hero-cards/' + two.id, 'admin', 'DELETE');
  assert(!(await call('/products/hero-cards')).cards.some(card => card.id === two.id));
  await call('/admin/hero-cards/' + one.id, 'admin', 'DELETE');

  const { review } = await call('/shop/products/a2-cow/reviews/mine', 'customer', 'PUT', { rating: 5, title: 'Fixture', body: 'A review created for local testing.' });
  const moderation = '/shop/manage/products/a2-cow/reviews';
  await call(moderation, 'customer', 'GET', undefined, 403);
  assert((await call(moderation, 'admin')).reviews.some(item => item.id === review.id));
  await call(moderation + '/' + review.id, 'admin', 'DELETE', { reason: 'Remove the local fixture' });
  assert(!(await call(moderation, 'admin')).reviews.some(item => item.id === review.id));

  const homeSettings = staff + '/settings/home';
  const home = await call(homeSettings, 'admin');
  await call(homeSettings, 'customer', 'PUT', home, 403);
  await call(homeSettings, 'admin', 'PUT', { ...home, value: { ...home.value, heroTitle: 'Test milk home', trialVisible: false } });
  await call(homeSettings, 'admin', 'PUT', home, 409);
  assert.equal((await call('/shop/storefront')).home.heroTitle, 'Test milk home');
  assert.equal((await call('/shop/storefront')).home.trialVisible, false);

  const slotsPath = staff + '/settings/slots';
  const slots = await call(slotsPath, 'admin');
  const newSlot = { id: 'late-test', name: 'Late morning', start: '09:00', end: '10:00', active: true };
  const savedSlots = await call(slotsPath, 'admin', 'PUT', { ...slots, value: [...slots.value, newSlot] });
  const publicSlots = (await call('/system/store-settings')).slots;
  assert.deepEqual(publicSlots.find(slot => slot.id === newSlot.id), { id: newSlot.id, name: newSlot.name, window: '9:00–10:00 AM' });

  const { rows: [{ referral_code: referralCode }] } = await pool.query('SELECT referral_code FROM public.profiles WHERE id=$1', [users.admin]);
  await pool.query('INSERT INTO auth.users (id,email,raw_user_meta_data) VALUES ($1,$2,$3)',
    [newSignup, newSignup + '@test.example', { delivery_slot: newSlot.id, referral_code: referralCode }]);
  assert.equal((await pool.query('SELECT delivery_slot FROM public.profiles WHERE id=$1', [newSignup])).rows[0].delivery_slot, newSlot.id);

  const plansPath = staff + '/settings/plans';
  const plans = await call(plansPath, 'admin');
  const plan = { id: 'test-plan', name: 'Test fortnight', days: 14, schedule: '14 daily drops', active: true };
  const savedPlans = await call(plansPath, 'admin', 'PUT', { ...plans, value: [...plans.value, plan] });
  const { plans: publicPlans } = await call('/subscriptions/plans');
  assert(!publicPlans.some(item => ['weekdays', 'weekends'].includes(item.id)));
  assert.equal(publicPlans.find(item => item.id === plan.id).deliveryCount, 14);
  const product = await call('/shop/manage/products', 'admin', 'POST', { name: 'Test farm milk', categoryId: 'dairy',
    publication: 'published', legacyMilk: true, legacyPrice: 80, images: ['/assets/milk-a2-cow.jpg'],
    variants: [{ sku: 'PRICE-' + randomUUID(), label: 'Test pack', price: 70, stock: 5 }] }, 201);
  newProductId = product.product.id;
  assert((await call('/products')).list.some(item => item.id === newProductId && item.img === '/assets/milk-a2-cow.jpg'));
  const { subscription: booking } = await call('/subscriptions', 'customer', 'POST',
    { product: newProductId, plan: plan.id, deliverySlot: newSlot.id }, 201, randomUUID());
  assert.equal(booking.total, 14 * 80);
  assert.equal(booking.planName, plan.name);
  const updated = await call(staff + '/subscriptions/' + booking.id, 'admin', 'PUT', { deliverySlot: newSlot.id, bottlePref: 'pouch' });
  assert.equal(updated.subscription.bottlePref, 'pouch');
  const { order: trial } = await call('/orders', 'customer', 'POST',
    { product: newProductId, deliverySlot: newSlot.id }, 201, randomUUID());
  assert.equal(trial.deliveryWindow, '9:00–10:00 AM');
  assert.equal(trial.total, 80);

  const pricePath = staff + '/settings/pricing';
  const pricing = await call(pricePath, 'admin');
  const discounts = { subscriptionCoins: 12, trialCoins: 0, shopCoins: 32 };
  await call(pricePath, 'customer', 'PUT', { ...pricing, value: discounts }, 403);
  await call(pricePath, 'admin', 'PUT', { ...pricing, value: discounts });
  assert.deepEqual((await call('/system/store-settings')).pricing, discounts);

  const weekdays = { ...plan, frequency: 'weekdays', schedule: 'Weekday deliveries', pricePerLitre: 64.5 };
  const replacePlan = value => savedPlans.value.map(item => item.id === plan.id ? value : item);
  await call(plansPath, 'admin', 'PUT', { ...savedPlans, value: replacePlan({ ...weekdays, days: 13 }) }, 400);
  const changedPlans = await call(plansPath, 'admin', 'PUT', { ...savedPlans, value: replacePlan(weekdays) });
  const configured = (await call('/subscriptions/plans')).plans.find(item => item.id === plan.id);
  assert.equal(configured.pricePerLitre, 64.5);
  assert.equal(configured.deliveryCount, 10);
  const checkout = { product: newProductId, plan: plan.id, deliverySlot: newSlot.id, days: 14, redeemCoins: true };
  await call('/subscriptions', 'customer', 'POST',
    { ...checkout, frequency: 'daily', expectedSubtotal: 645, expectedDiscount: 12 }, 409, randomUUID());
  const { subscription: repriced } = await call('/subscriptions', 'customer', 'POST',
    { ...checkout, frequency: 'weekdays', expectedSubtotal: 645, expectedDiscount: 12 }, 201, randomUUID());
  assert.equal(repriced.total, 633);
  await call(plansPath, 'admin', 'PUT', { ...changedPlans,
    value: replacePlan({ ...weekdays, active: false }) });
  assert(!(await call('/subscriptions/plans')).plans.some(item => item.id === plan.id));
  await call('/subscriptions', 'customer', 'POST', { ...checkout, expectedSubtotal: 645 }, 409, randomUUID());
  const originalBooking = (await call('/subscriptions', 'customer')).subscriptions.find(item => item.id === booking.id);
  assert.equal(originalBooking.total, 1120);
  assert.equal(originalBooking.deliveryCount, 14);

  const [pack] = product.product.variants;
  await call('/shop/manage/products/' + newProductId, 'admin', 'PUT', {
    ...product.product, legacyPrice: 90, trialPrice: 48.25, variants: [{ ...pack, price: 74.25 }]
  });
  assert.equal((await call('/products')).products[newProductId].trialPrice, 48.25);
  const orderInput = { product: newProductId, deliverySlot: newSlot.id, redeemCoins: true };
  await call('/orders', 'customer', 'POST', { ...orderInput, expectedSubtotal: 80, expectedDiscount: 0 }, 409, randomUUID());
  const { order: editedTrial } = await call('/orders', 'customer', 'POST',
    { ...orderInput, expectedSubtotal: 48.25, expectedDiscount: 0 }, 201, randomUUID());
  assert.equal(editedTrial.total, 48.25);
  const lines = [{ variantId: pack.id, quantity: 1 }];
  const cart = await call('/shop/cart/quote', null, 'POST', { lines });
  assert.equal(cart.coinLimit, 32);
  assert.equal(cart.subtotal, 74.25);
  const { order: shopOrder } = await call('/shop/orders', 'customer', 'POST',
    { lines, date: tomorrow(), redeemCoins: true, expectedSubtotal: 74.25, expectedDiscount: 32 }, 201, randomUUID());
  assert.equal(shopOrder.total, 42.25);
  assert.equal((await call('/orders', 'customer')).orders.find(item => item.id === trial.id).total, 80);

  await call(slotsPath, 'admin', 'PUT', { ...savedSlots,
    value: slots.value.concat({ ...newSlot, active: false }) });
  await call('/orders', 'customer', 'POST', { deliverySlot: newSlot.id }, 400, randomUUID());
  assert.equal((await call('/orders', 'customer')).orders.find(item => item.id === trial.id).deliveryWindow, trial.deliveryWindow);

  const referralPath = staff + '/settings/referral';
  const referral = await call(referralPath, 'admin');
  await call(referralPath, 'admin', 'PUT', { revision: referral.revision, value: { amount: 7, days: 12 } });
  const { id: referredOrder } = (await pool.query(`INSERT INTO public.orders (user_id, date, subtotal, total)
    VALUES ($1, current_date, 100, 100) RETURNING id`, [newSignup])).rows[0];
  await pool.query('UPDATE public.orders SET cod_collected=true WHERE id=$1', [referredOrder]);
  assert.equal((await call('/coins', 'admin')).balance, 57);
  await pool.query('DELETE FROM public.orders WHERE id=$1', [referredOrder]);

  await call(customerPath + '/password', 'customer', 'PUT', { password: 'secret-testing-value' }, 403);
  await call(staff + '/customers/' + users.courier + '/password', 'admin', 'PUT', { password: 'secret-testing-value' }, 403);
  await call(customerPath + '/password', 'admin', 'PUT', { password: 'secret-testing-value' });
  assert.deepEqual(passwordUpdates, [users.customer]);

  const audit = await pool.query("SELECT actor_id FROM public.market_audit_log WHERE entity='customer' AND entity_id=$1", [users.customer]);
  assert.equal(audit.rowCount, 2);
  assert(audit.rows.every(row => row.actor_id === users.admin));
});
