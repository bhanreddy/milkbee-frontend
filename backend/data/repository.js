const { pool } = require('../config/supabase');
const { todayISO } = require('./initialData');
const { readHeroCards } = require('./heroCards');

const productColumns = 'id, name, short_name AS short, tagline, badge, price::float, fat, snf, notes, img_url AS img, ' +
  "(details->>'trialPrice')::float AS \"trialPrice\", " +
  'public.market_publication(publication_state, launch_at, now()) AS "publicationStatus"';
const customerColumns = `id, full_name AS name, email, phone, address, landmark, city, pincode,
  delivery_slot AS "deliverySlot", bottle_pref AS "bottlePref", silent_drop AS "silentDrop",
  role, referral_code AS "referralCode", driver_id AS "driverId"`;
const catalog = row => ({
  ...row.delivery_details,
  ...Object.fromEntries(Object.entries(row).filter(([key]) => key !== 'delivery_details'))
});

const specs = {
  orders: {
    table: 'orders',
    columns: `id, user_id AS "userId", owner, product_id AS product, product_name AS "productName",
      quantity::float, date::text, subtotal::float, discount::float, total::float,
      payment_mode AS "paymentMode", status, cod_collected AS "codCollected",
      name, phone, address, created_at AS "createdAt", delivery_details,
      coalesce((SELECT json_agg(json_build_object('variantId', line.variant_id,
        'name', line.product_name, 'label', line.variant_label, 'sku', line.sku,
        'quantity', line.quantity, 'price', line.price) ORDER BY line.variant_id)
        FROM public.market_order_lines line WHERE line.order_id=orders.id), '[]') AS "marketplaceLines"`,
    values: order => ({
      id: order.id, user_id: order.userId, owner: order.owner, product_id: order.product,
      product_name: order.productName, quantity: order.quantity, date: order.date,
      subtotal: order.subtotal, discount: order.discount, total: order.total, status: order.status,
      payment_mode: order.paymentMode, cod_collected: order.codCollected,
      name: order.name, phone: order.phone, address: order.address, created_at: order.createdAt,
      delivery_details: deliveryDetails(order)
    })
  },
  subscriptions: {
    table: 'subscriptions',
    columns: `id, user_id AS "userId", owner, product_id AS product, plan, days, quantity::float,
      frequency, start_date::text AS "startDate", total::float, discount::float, status,
      name, phone, address, delivery_states AS "deliveryStates", created_at AS "createdAt", delivery_details`,
    values: sub => ({
      id: sub.id, user_id: sub.userId, owner: sub.owner, product_id: sub.product,
      plan: sub.plan, days: sub.days, quantity: sub.quantity, frequency: sub.frequency,
      start_date: sub.startDate, total: sub.total, discount: sub.discount, status: sub.status,
      name: sub.name, phone: sub.phone, address: sub.address, delivery_states: sub.deliveryStates,
      created_at: sub.createdAt, delivery_details: deliveryDetails(sub)
    })
  }
};

function deliveryDetails(record) {
  const keys = ['zone', 'driverId', 'landmark', 'coordinates', 'deliverySlot', 'deliveryWindow', 'bottlePref', 'silentDrop',
    'planName', 'planSchedule',
    'instructions', 'notes', 'skipReason', 'deliveredAt', 'statusUpdatedAt'];
  return Object.fromEntries(keys.filter(key => record[key] !== undefined).map(key => [key, record[key]]));
}

async function getProfile(userId, connection = pool) {
  return (await connection.query(`SELECT ${customerColumns} FROM public.profiles WHERE id = $1`, [userId])).rows[0];
}

async function getMemberProfile(userId) {
  const { rows } = await pool.query(`SELECT ${customerColumns},
    (SELECT coalesce(sum(amount), 0)::float FROM public.coin_ledger WHERE user_id = $1) AS coins
    FROM public.profiles WHERE id = $1`, [userId]);
  if (!rows.length) return { profile: null, coins: 0 };
  const { coins, ...profile } = rows[0];
  return { profile, coins };
}

async function load(connection, req, scope) {
  if (scope === 'admin-hero') return { heroCards: await readHeroCards(connection) };
  const userId = req.user?.id;
  const staff = scope === 'admin' || scope === 'courier';
  const data = {};
  const selections = [];
  const parameters = [];
  const read = (sql, values, assign) => {
    const offset = parameters.length;
    const query = sql.replace(/\$(\d+)/g, (match, index) => '$' + (offset + Number(index)));
    parameters.push(...values);
    selections.push({ query, assign });
  };

  if (['products', 'customer', 'admin', 'courier', 'subscriptions-list', 'delivery-calendar'].includes(scope)) {
    read(`SELECT ${productColumns} FROM public.products WHERE legacy_milk ORDER BY id`, [], rows => {
      data.products = Object.fromEntries(rows.map(row => [row.id, row]));
    });
  }
  if (scope === 'pantry') {
    read('SELECT id, name, unit, price::float, badge, notes, img_url AS img FROM public.pantry ORDER BY id',
      [], rows => { data.pantry = rows; });
  }
  if (scope === 'lab') {
    read(`SELECT batch_id AS "batchId", date::text, milking_time AS "milkingTime", farm_location AS "farmLocation",
      chiller_temp AS "chillerTemp", nabl_accreditation AS "nablAccreditation", fssai_license AS "fssaiLicense",
      technologist, status, parameters, is_sample AS "isSample"
      FROM public.lab_reports ORDER BY is_sample, date DESC, created_at DESC LIMIT 1`, [], rows => {
      data.labReport = rows[0] || null;
    });
  }
  if (['profile', 'customer', 'coins'].includes(scope)) {
    read(`SELECT ${customerColumns} FROM public.profiles WHERE id = $1`, [userId], ([profile]) => {
      data.customer = profile;
      data.referralCode = profile?.referralCode;
    });
  }
  if (scope === 'coins' || scope === 'customer') {
    read(`SELECT id, amount::float, reason,
        coalesce(entry_date, (created_at AT TIME ZONE 'Asia/Kolkata')::date)::text AS date
      FROM public.coin_ledger WHERE user_id = $1 ORDER BY created_at, id`, [userId], rows => {
      data.coinLedger = rows;
    });
  }
  if (scope === 'goals-list') {
    read("SELECT id FROM public.coin_ledger WHERE user_id = $1 AND id LIKE 'GOAL-%'", [userId], rows => {
      data.coinLedger = rows;
    });
  }
  if (scope === 'coins') {
    read(`SELECT referred_id AS id, 'Referred member' AS name, joined::text,
      first_qualified_date::text AS "firstQualifiedDate", reward_dates::text[] AS "rewardDates"
      FROM public.referrals WHERE referrer_id = $1 ORDER BY joined DESC`, [userId], rows => {
      data.referrals = rows;
    });
  }
  if (scope === 'admin') {
    read('SELECT coalesce(sum(amount) FILTER (WHERE amount > 0), 0)::float AS total FROM public.coin_ledger',
      [], rows => { data.totalCoins = rows[0].total; });
  }
  if (staff || scope === 'customer') {
    for (const [key, spec] of Object.entries(specs)) {
      const date = req.query.date;
      let filter = staff ? '' : 'WHERE user_id = $1';
      let params = staff ? [] : [userId];
      if (staff && req.method === 'GET' && date && (key === 'orders' || req.path !== '/metrics')) {
        filter = key === 'orders' ? 'WHERE date = $1::date'
          : 'WHERE start_date <= $1::date AND start_date + days > $1::date';
        params = [date];
      }
      if (scope === 'courier' && req.userProfile?.role === 'courier') {
        params.push(req.userProfile.driverId || null);
        filter += `${filter ? ' AND' : 'WHERE'} delivery_details->>'driverId' = $${params.length}`;
      }
      read(`SELECT ${spec.columns} FROM public.${spec.table} ${filter} ORDER BY created_at, id`, params,
        rows => { data[key] = rows.map(catalog); });
    }
    read('SELECT id, name, phone, van, temp_c::float AS "tempC", active FROM public.drivers ORDER BY id',
      [], rows => { data.drivers = rows; });
  }
  if (staff || scope === 'customer' || scope === 'zones') {
    read(`SELECT z.id, z.name, z.code, z.center, z.pincodes, z.assigned_driver_id AS "assignedDriverId", d.van
      FROM public.zones z LEFT JOIN public.drivers d ON d.id = z.assigned_driver_id ORDER BY z.id`,
      [], rows => { data.zones = rows; });
  }
  if (['orders-list', 'subscriptions-list', 'goals-list', 'delivery-calendar'].includes(scope)) {
    const keys = scope === 'delivery-calendar' ? ['orders', 'subscriptions'] : scope === 'orders-list' ? ['orders'] : ['subscriptions'];
    for (const key of keys) {
      const { table, columns } = specs[key];
      const range = req.deliveryRange;
      const dateFilter = key === 'orders' ? "AND date BETWEEN $2::date AND $3::date AND status IS DISTINCT FROM 'cancelled'"
        : 'AND start_date + days > $2::date AND start_date <= $3::date';
      const params = range ? [userId, range.from, range.through] : [userId];
      read(`SELECT ${columns} FROM public.${table} WHERE user_id = $1 AND owner = 'customer'
        ${range ? dateFilter : ''} ORDER BY created_at, id`, params, rows => { data[key] = rows.map(catalog); });
    }
    if (scope === 'delivery-calendar') data.customer = req.userProfile;
  }
  if (staff || ['profile', 'customer', 'coins', 'subscriptions-list', 'delivery-calendar'].includes(scope)) {
    read("SELECT settings FROM public.farmstead WHERE id = 'main'", [], rows => {
      data.farmstead = rows[0]?.settings || {};
      if (staff) data.customer = {};
    });
  }
  if (scope.startsWith('tracking-')) {
    const today = todayISO();
    const customer = scope === 'tracking-customer';
    const courier = scope === 'tracking-courier';
    const driverId = req.userProfile?.role === 'courier' ? req.userProfile.driverId : req.body.driverId;
    const match = customer ? 'user_id = $2' : courier ? "delivery_details->>'driverId' = $2" : 'true';
    const parameters = customer ? [today, userId] : courier ? [today, typeof driverId === 'string' ? driverId : null] : [today];
    const details = `id, owner, status, delivery_details->>'driverId' AS "driverId"`;
    read(`SELECT ${details}, date::text FROM public.orders
      WHERE date = $1::date AND ${match}`, parameters, rows => { data.orders = rows; });
    read(`SELECT ${details}, start_date::text AS "startDate", days, frequency, delivery_states AS "deliveryStates"
      FROM public.subscriptions WHERE start_date <= $1::date AND start_date + days > $1::date AND ${match}`,
    parameters, rows => { data.subscriptions = rows; });
    read('SELECT id, name, van, active FROM public.drivers WHERE active ORDER BY van, id', [], rows => { data.drivers = rows; });
    read(`SELECT driver_id AS "driverId", session_id AS id, started_by AS "startedBy",
      service_date::text AS date, started_at::float AS "startedAt", filter_state AS filter
      FROM public.delivery_tracking t WHERE service_date = $1::date
        AND EXISTS (SELECT 1 FROM public.profiles p
          WHERE p.id = t.started_by AND p.role = 'courier' AND p.driver_id = t.driver_id)`,
    [today], rows => { data.trackingSessions = rows; });
  }
  const projections = selections.map(({ query }, index) =>
    `(SELECT coalesce(json_agg(result), '[]'::json) FROM (${query}) AS result) AS "part${index}"`);
  const { rows: [result] } = await connection.query('SELECT ' + projections.join(', '), parameters);
  selections.forEach(({ assign }, index) => assign(result['part' + index]));
  return data;
}

async function saveTracking(connection, { driverId, session }) {
  if (!session) {
    await connection.query('DELETE FROM public.delivery_tracking WHERE driver_id = $1', [driverId]);
    return;
  }
  await connection.query(`INSERT INTO public.delivery_tracking
    (driver_id, session_id, started_by, service_date, started_at, filter_state) VALUES ($1,$2,$3,$4,$5,$6)
    ON CONFLICT (driver_id) DO UPDATE SET session_id = EXCLUDED.session_id, started_by = EXCLUDED.started_by,
      service_date = EXCLUDED.service_date, started_at = EXCLUDED.started_at, filter_state = EXCLUDED.filter_state`,
  [driverId, session.id, session.startedBy, session.date, session.startedAt, session.filter]);
}

const differs = (before, after) => JSON.stringify(before) !== JSON.stringify(after);

async function save(connection, before, after, userId) {
  if (differs(before.heroCards, after.heroCards)) {
    await connection.query(`INSERT INTO public.farmstead (id,settings) VALUES ('main',jsonb_build_object('heroCards',$1::jsonb))
      ON CONFLICT (id) DO UPDATE SET settings=public.farmstead.settings || EXCLUDED.settings`, [JSON.stringify(after.heroCards)]);
  }
  if (differs(before.customer, after.customer)) {
    const p = after.customer;
    await connection.query(`UPDATE public.profiles SET full_name=$2, phone=$3, address=$4, landmark=$5,
      city=$6, pincode=$7, delivery_slot=$8, bottle_pref=$9, silent_drop=$10, updated_at=now() WHERE id=$1`,
    [userId, p.name, p.phone, p.address, p.landmark, p.city, p.pincode, p.deliverySlot, p.bottlePref, p.silentDrop]);
  }
  for (const [key, spec] of Object.entries(specs)) {
    const previous = new Map(before[key]?.map(row => [row.id, row]));
    for (const row of after[key] || []) {
      if (!differs(previous.get(row.id), row)) continue;
      const values = spec.values({ ...row, userId: row.userId ?? (previous.has(row.id) ? null : userId) });
      const fields = Object.keys(values);
      await connection.query(`INSERT INTO public.${spec.table} (${fields.join(', ')})
        VALUES (${fields.map((_, index) => '$' + (index + 1)).join(', ')})
        ON CONFLICT (id) DO UPDATE SET ${fields.slice(1).map(field => field + '=EXCLUDED.' + field).join(', ')}`,
      Object.values(values));
    }
  }
  const existingEntries = new Set(before.coinLedger?.map(row => row.id));
  for (const entry of after.coinLedger || []) {
    if (existingEntries.has(entry.id)) continue;
    await connection.query(`INSERT INTO public.coin_ledger (id, user_id, amount, reason, entry_date)
      VALUES ($1,$2,$3,$4,$5)`, [entry.id, userId, entry.amount, entry.reason, entry.date]);
  }
  const zones = new Map(before.zones?.map(zone => [zone.id, zone]));
  for (const zone of after.zones || []) {
    const previous = zones.get(zone.id);
    if (differs(previous?.pincodes, zone.pincodes)) {
      await connection.query('UPDATE public.zones SET pincodes = $1 WHERE id = $2', [zone.pincodes, zone.id]);
    }
    if (previous?.assignedDriverId !== zone.assignedDriverId) {
      await connection.query('UPDATE public.zones SET assigned_driver_id = $1 WHERE id = $2', [zone.assignedDriverId, zone.id]);
    }
  }
}

module.exports = { load, save, saveTracking, getProfile, getMemberProfile };
