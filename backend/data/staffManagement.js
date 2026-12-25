const { inTraining } = require('../config/workspaces');
const { createHash } = require('node:crypto');
const { pool, supabase, createAuthClient } = require('../config/supabase');
const { transaction, audit } = require('../marketplace/transaction');
const v = require('../marketplace/validation');
const { cancelByStaff } = require('../marketplace/orders');
const { updateCustomer } = require('../controllers/customerController');
const { toggleSubscription } = require('../controllers/subscriptionsController');
const { describeSubscription } = require('./subscriptionPlans');
const { todayISO } = require('./initialData');
const { activeSlots, readFarmstead, slotName } = require('./storeSettings');
const { validPreferences } = require('./rules');
const repository = require('./repository');

function customerId(value) {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)) {
    throw new v.MarketError('Choose a valid customer.');
  }
  return value.toLowerCase();
}

async function findCustomer(connection, id) {
  const profile = await repository.getProfile(id, connection);
  if (!profile) throw new v.MarketError('Customer not found.', 404);
  return profile;
}

// Reuse customer booking and profile rules with an explicit target supplied by the admin route.
function applyRules(handler, req) {
  let status = 200;
  let result;
  handler(req, {
    status(code) { status = code; return this; },
    json(body) { result = body; return this; }
  });
  if (status >= 400) throw new v.MarketError(result.error, status);
}

async function listCustomers(query) {
  const { page, limit } = v.pagination(query);
  const term = v.string(query.q, 'customer search', 120);
  const { rows } = await pool.query(`SELECT id, full_name AS name, email, role FROM public.profiles
    WHERE $1 = '' OR strpos(lower(concat_ws(' ', full_name, email, phone)), lower($1)) > 0
    ORDER BY lower(full_name), id LIMIT $2 OFFSET $3`, [term, limit + 1, (page - 1) * limit]);
  return { customers: rows.slice(0, limit), hasMore: rows.length > limit };
}

async function customerDetails(rawId, query) {
  const id = customerId(rawId);
  const { page, limit } = v.pagination(query);
  const customer = await findCustomer(pool, id);
  const [orders, plans, coins] = await Promise.all([
    pool.query(`SELECT id, product_name AS "productName", date::text, quantity::float, total::float, status,
      cod_collected AS "codCollected" FROM public.orders WHERE user_id=$1
      ORDER BY date DESC, created_at DESC, id LIMIT $2 OFFSET $3`, [id, limit + 1, (page - 1) * limit]),
    pool.query(`SELECT s.id, s.status, s.plan, s.start_date::text AS "startDate", s.frequency, s.days,
      s.delivery_details AS details, s.quantity::float, s.total::float, p.name AS "productName"
      FROM public.subscriptions s LEFT JOIN public.products p ON p.id=s.product_id WHERE s.user_id=$1
      ORDER BY s.start_date DESC, s.created_at DESC, s.id LIMIT $2 OFFSET $3`, [id, limit + 1, (page - 1) * limit]),
    pool.query(`SELECT coalesce(sum(amount),0)::float AS balance,
      (SELECT coalesce(json_agg(event), '[]') FROM (SELECT id, amount::float, reason, entry_date AS date
        FROM public.coin_ledger WHERE user_id=$1 ORDER BY created_at DESC, id DESC LIMIT 20) event) AS ledger
      FROM public.coin_ledger WHERE user_id=$1`, [id])
  ]);
  return { customer, orders: orders.rows.slice(0, limit),
    subscriptions: plans.rows.slice(0, limit).map(({ details, ...plan }) => describeSubscription({
      ...plan, planName: details?.planName, planSchedule: details?.planSchedule,
      deliverySlot: details?.deliverySlot, bottlePref: details?.bottlePref
    }, todayISO())),
    ...coins.rows[0], hasMore: orders.rows.length > limit || plans.rows.length > limit };
}

function editCustomer(actor, rawId, body) {
  const id = customerId(rawId);
  v.object(body, 'customer details');
  return transaction(async client => {
    const customer = await findCustomer(client, id);
    const data = { customer: { ...customer }, farmstead: await readFarmstead(client) };
    applyRules(updateCustomer, { data, body });
    if (JSON.stringify(customer) !== JSON.stringify(data.customer)) {
      await repository.save(client, { customer }, data, id);
      const fields = Object.keys(data.customer).filter(key => data.customer[key] !== customer[key]);
      await audit(client, actor, 'customer', id, 'delivery details updated', { fields });
    }
    return { customer: data.customer };
  });
}

function adjustCoins(actor, rawId, body, key) {
  const id = customerId(rawId);
  const amount = v.number(body.amount, 'coin adjustment', { min: -10000, max: 10000 });
  const reason = v.string(body.reason, 'adjustment reason', 240, true);
  if (!amount || !/^[a-zA-Z0-9_-]{8,128}$/.test(key || '')) {
    throw new v.MarketError('Enter a non-zero amount and a valid request key.');
  }
  const entryId = 'ADJUST-' + createHash('sha256').update(`${actor}:${id}:${key}`).digest('hex');
  return transaction(async client => {
    await findCustomer(client, id);
    const { rows: [previous] } = await client.query('SELECT amount::float, reason FROM public.coin_ledger WHERE id=$1', [entryId]);
    const { rows: [{ balance }] } = await client.query('SELECT coalesce(sum(amount),0)::float AS balance FROM public.coin_ledger WHERE user_id=$1', [id]);
    if (previous) {
      if (previous.amount !== amount || previous.reason !== reason) throw new v.MarketError('This request key was already used with different details.', 409);
      return { balance };
    }
    if (balance + amount < 0) throw new v.MarketError('The adjustment exceeds the customer’s balance.', 409);
    await client.query('INSERT INTO public.coin_ledger (id,user_id,amount,reason,entry_date) VALUES ($1,$2,$3,$4,$5)',
      [entryId, id, amount, reason, todayISO()]);
    await audit(client, actor, 'customer', id, 'coins adjusted', { entryId, amount, reason });
    return { balance: balance + amount };
  });
}

function updateSubscription(actor, rawId, body) {
  const id = v.id(rawId, 'subscription');
  const status = body.status === undefined ? null : v.choice(body.status, ['active', 'paused'], 'subscription status');
  return transaction(async client => {
    const { rows: [owner] } = await client.query('SELECT user_id, owner FROM public.subscriptions WHERE id=$1', [id]);
    if (!owner?.user_id || owner.owner !== 'customer') throw new v.MarketError('Subscription not found.', 404);
    const original = await repository.load(client, { user: { id: owner.user_id }, query: {}, method: 'GET' }, 'subscriptions-list');
    const before = original.subscriptions.find(item => item.id === id);
    const data = { subscriptions: structuredClone([before]) };
    const [subscription] = data.subscriptions;
    if (status) applyRules(toggleSubscription, { data, params: { id }, body: { status } });
    if (body.deliverySlot !== undefined || body.bottlePref !== undefined) {
      if (!['active', 'paused'].includes(before.status) || before.startDate <= todayISO()) {
        throw new v.MarketError('Delivery preferences can be edited before the first scheduled drop.', 409);
      }
      const deliverySlot = body.deliverySlot ?? subscription.deliverySlot ?? activeSlots(original)[0]?.id;
      const bottlePref = body.bottlePref ?? subscription.bottlePref ?? 'glass';
      if (!validPreferences({ deliverySlot, bottlePref, silentDrop: false }, original)) {
        throw new v.MarketError('Choose an available delivery window and packaging.');
      }
      Object.assign(subscription, { deliverySlot, bottlePref, deliveryWindow: slotName(deliverySlot, original.farmstead) });
    }
    if (JSON.stringify(before) !== JSON.stringify(subscription)) {
      await repository.save(client, { subscriptions: [before] }, data, owner.user_id);
      await audit(client, actor, 'subscription', id, status || 'delivery preferences updated');
    }
    return { subscription: describeSubscription(subscription, todayISO()) };
  });
}

function password(body) {
  if (typeof body.password !== 'string' || body.password.length < 8 || body.password.length > 128) {
    throw new v.MarketError('Enter a new password between 8 and 128 characters.');
  }
  return body.password;
}

async function setPassword(id, value) {
  if (inTraining()) {
    // Never let a training administrator modify a real user or a shared login.
    const { data } = await supabase.auth.admin.getUserById(id);
    const meta = data?.user?.app_metadata;
    if (meta?.milkbee_workspace !== 'training' || meta?.practice_password !== true) {
      throw new v.MarketError('Shared sign-in details are fixed. Use the Practice customer for a password reset.', 403);
    }
  }
  const { error } = await supabase.auth.admin.updateUserById(id, { password: value });
  if (error) throw new v.MarketError(error.status >= 500
    ? 'The sign-in service is temporarily unavailable.' : 'The sign-in service rejected the new password.',
  error.status >= 500 ? 503 : 400);
}

async function changePassword(user, body) {
  const value = password(body);
  if (typeof body.currentPassword !== 'string' || !body.currentPassword || body.currentPassword.length > 128) {
    throw new v.MarketError('Enter your current password.');
  }
  const auth = createAuthClient().auth;
  const { data, error } = await auth.signInWithPassword({ email: user.email, password: body.currentPassword });
  if (error?.status >= 500) throw new v.MarketError('The sign-in service is temporarily unavailable.', 503);
  if (data?.user?.id !== user.id) throw new v.MarketError('The current password is incorrect.', 400);
  try {
    await setPassword(user.id, value);
  } finally {
    await auth.signOut({ scope: 'local' }).catch(() => {});
  }
  return {};
}

async function resetCustomerPassword(actor, rawId, body) {
  const id = customerId(rawId);
  const value = password(body);
  const target = await findCustomer(pool, id);
  if (target.role !== 'customer' || id === actor) throw new v.MarketError('Choose a customer account.', 403);
  await audit(pool, actor, 'auth', id, 'customer password reset requested');
  await setPassword(id, value);
  return {};
}

const cancelOrder = (actor, id, body) => cancelByStaff(actor, id, body, { marketplaceOnly: false });

const reportFields = {
  milkingTime: 'milking_time', farmLocation: 'farm_location', chillerTemp: 'chiller_temp',
  nablAccreditation: 'nabl_accreditation', fssaiLicense: 'fssai_license', technologist: 'technologist', status: 'status'
};
const reportColumns = 'batch_id AS "batchId", date::text, is_sample AS "isSample", parameters, ' +
  Object.entries(reportFields).map(([key, column]) => `${column} AS "${key}"`).join(', ');

function batchId(value) {
  const id = v.string(value, 'batch ID', 100, true);
  if (!/^#?[a-z0-9][a-z0-9_-]*$/i.test(id)) throw new v.MarketError('Choose a valid batch ID.');
  return id;
}

async function listReports(query) {
  const { page, limit } = v.pagination(query);
  const { rows } = await pool.query('SELECT batch_id AS "batchId", date::text, status, is_sample AS "isSample" ' +
    'FROM public.lab_reports ORDER BY date DESC, batch_id LIMIT $1 OFFSET $2', [limit + 1, (page - 1) * limit]);
  return { reports: rows.slice(0, limit), hasMore: rows.length > limit };
}

async function getReport(rawId) {
  const id = batchId(rawId);
  const { rows: [report] } = await pool.query(`SELECT ${reportColumns} FROM public.lab_reports WHERE batch_id=$1`, [id]);
  if (!report) throw new v.MarketError('Batch report not found.', 404);
  return { report };
}

function saveReport(actor, rawId, body) {
  const id = batchId(rawId);
  const date = v.date(body.date, 'sample date');
  if (!date) throw new v.MarketError('Enter a sample date.');
  const values = Object.keys(reportFields).map(key => v.string(body[key], key, 180, true));
  const parameters = v.list(body.parameters, 'test results', 40).map(row => {
    v.object(row, 'test result');
    return Object.fromEntries(['test', 'value', 'result', 'benchmark'].map(key => [key, v.string(row[key], key, 160, true)]));
  });
  const create = v.flag(body.create, 'new report');
  const sample = v.flag(body.isSample, 'sample report', true);
  if (!sample && !parameters.length) throw new v.MarketError('Add test results before publishing a batch report.');
  const columns = ['batch_id', 'date', 'is_sample', 'parameters', ...Object.values(reportFields)];
  return transaction(async client => {
    if (create && (await client.query('SELECT 1 FROM public.lab_reports WHERE batch_id=$1', [id])).rowCount) {
      throw new v.MarketError('A report already exists for this batch ID.', 409);
    }
    const { rows: [report] } = await client.query(`INSERT INTO public.lab_reports (${columns.join(', ')})
      VALUES (${columns.map((_, index) => '$' + (index + 1)).join(', ')}) ON CONFLICT (batch_id) DO UPDATE SET
      ${columns.slice(1).map(column => `${column}=EXCLUDED.${column}`).join(', ')} RETURNING ${reportColumns}`,
    [id, date, sample, JSON.stringify(parameters), ...values]);
    await audit(client, actor, 'lab report', id, 'saved', { sample });
    return { report };
  });
}

module.exports = { listCustomers, customerDetails, editCustomer, adjustCoins, updateSubscription, cancelOrder,
  listReports, getReport, saveReport, changePassword, resetCustomerPassword };
