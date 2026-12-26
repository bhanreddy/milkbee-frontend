const { createHash, randomUUID } = require('node:crypto');
const { pool } = require('../config/supabase');
const { checkoutDetails, validPreferences, eligibleDate, coinDiscount, checkoutDiscount, roundMoney } = require('../data/rules');
const { activeCategory, effectivePublication, status } = require('./catalog');
const { transaction, audit } = require('./transaction');
const { readFarmstead, settingsFrom } = require('../data/storeSettings');
const v = require('./validation');

function cart(lines) {
  const parsed = new Map();
  for (const input of v.list(lines, 'cart items', 30)) {
    v.object(input, 'cart item');
    const id = v.id(input.variantId, 'variant');
    const quantity = v.number(input.quantity, 'quantity', { min: 1, max: 999 });
    if (parsed.has(id)) throw new v.MarketError('Use one cart line per variant.');
    parsed.set(id, quantity);
  }
  if (!parsed.size) throw new v.MarketError('Add something to your basket first.');
  return parsed;
}

async function priceBasket(connection, lines) {
  const { rows } = await connection.query(`SELECT pv.id,pv.sku,pv.label,pv.price::float,pv.tax_rate::float AS tax,
    pv.stock,pv.purchase_limit,pv.show_stock,pv.active,p.id AS "productId",p.name,
    CASE WHEN ${activeCategory} THEN ${status(effectivePublication)} ELSE 'hidden' END AS status
    FROM public.product_variants pv JOIN public.products p ON p.id=pv.product_id
    LEFT JOIN public.categories c ON c.id=p.category_id
    LEFT JOIN public.categories parent ON parent.id=c.parent_id
    WHERE pv.id=ANY($1) ORDER BY pv.id`, [[...lines.keys()]]);
  return priceLines(rows, lines);
}

function priceLines(rows, lines) {
  const byId = new Map(rows.map(row => [row.id,row]));
  const items = [];
  const issues = [];
  let subtotalCents = 0;
  for (const [id, quantity] of lines) {
    const row = byId.get(id);
    if (!row || row.status === 'hidden') {
      issues.push({ variantId: id, message: 'An item has been removed from the shop.' });
      continue;
    }
    if (!['available','limited_stock'].includes(row.status)) {
      issues.push({ variantId: id, message: `${row.name} · ${row.label} is currently unavailable.` });
      continue;
    }
    if (quantity > row.stock || (row.purchase_limit && quantity > row.purchase_limit)) {
      const maximum = Math.min(row.stock, row.purchase_limit ?? row.stock);
      issues.push({ variantId:id, ...(row.show_stock && {maximum}),
        message:row.show_stock || (row.purchase_limit && quantity > row.purchase_limit)
          ? `Reduce ${row.name} · ${row.label} to ${row.show_stock ? maximum : row.purchase_limit} or fewer.`
          : `There are fewer ${row.name} · ${row.label} packs available. Reduce the quantity and try again.` });
      continue;
    }
    subtotalCents += Math.round(row.price * 100) * quantity;
    items.push({ variantId: id, sku: row.sku, productId: row.productId, name: row.name, label: row.label,
      quantity, price: row.price, tax: row.tax });
  }
  return { items, issues, subtotal: subtotalCents / 100 };
}

async function quote(raw) {
  const lines = cart(raw.lines);
  const [priced, farmstead] = await Promise.all([priceBasket(pool, lines), readFarmstead()]);
  return { ...priced, coinLimit: settingsFrom(farmstead).pricing.shopCoins };
}

function checkoutInput(raw, requestKey) {
  if (!requestKey || !/^[a-zA-Z0-9_-]{8,128}$/.test(requestKey)) throw new v.MarketError('A valid checkout key is required.');
  const date = raw.date;
  if (!eligibleDate(date)) throw new v.MarketError('Choose a delivery date from tomorrow onwards.', 400, 'date');
  const expected = v.number(raw.expectedSubtotal, 'reviewed subtotal', { decimals: 2, max: 999999999 });
  const expectedDiscount = v.number(raw.expectedDiscount ?? 0, 'reviewed coin discount', { max: 1000000, decimals: 2 });
  const redeem = v.flag(raw.redeemCoins, 'Gold Coin redemption');
  return { date, expected, expectedDiscount, redeem };
}

async function placeOrder(userId, raw, requestKey) {
  const { date, expected, expectedDiscount, redeem } = checkoutInput(raw, requestKey);
  const items = cart(raw.lines);
  const hash = createHash('sha256').update(JSON.stringify(raw)).digest('hex');
  const route = '/api/shop/orders';
  return transaction(async client => {
    const previous = (await client.query(`SELECT payload_hash,response FROM public.checkout_requests
      WHERE user_id=$1 AND route=$2 AND request_key=$3`, [userId,route,requestKey])).rows[0];
    if (previous) {
      if (previous.payload_hash !== hash) throw new v.MarketError('That checkout key was already used with different details.', 409);
      return previous.response;
    }

    const priced = await priceBasket(client, items);
    if (priced.issues.length) throw new v.MarketError(priced.issues[0].message, 409);
    if (priced.subtotal !== expected) throw new v.MarketError('A price changed. Review your basket again before placing the order.', 409);
    const profile = (await client.query(`SELECT full_name AS name,phone,address,landmark,city,pincode,
      delivery_slot AS "deliverySlot",bottle_pref AS "bottlePref",silent_drop AS "silentDrop"
      FROM public.profiles WHERE id=$1`, [userId])).rows[0];
    if (!profile) throw new v.MarketError('Delivery profile not found.', 409);
    const { rows: zones } = await client.query('SELECT id,pincodes,assigned_driver_id AS "assignedDriverId" FROM public.zones');
    const addressInput = v.object(raw.address || {}, 'delivery address');
    const delivery = { customer: profile, zones, farmstead: await readFarmstead(client) };
    const address = checkoutDetails(delivery, addressInput);
    if (!address || !validPreferences(address, delivery)) throw new v.MarketError('Enter a valid delivery address, PIN code, and mobile number.', 400, 'address');
    if (!address.zone) throw new v.MarketError('Marketplace deliveries are unavailable for that PIN code.', 400, 'pincode');
    const { rows: [{ balance }] } = await client.query('SELECT coalesce(sum(amount),0)::float AS balance FROM public.coin_ledger WHERE user_id=$1', [userId]);
    const orderId = 'SHOP-' + randomUUID();
    const data = { coinLedger: [{ amount: balance }] };
    const discount = coinDiscount(data, redeem, settingsFrom(delivery.farmstead).pricing.shopCoins, priced.subtotal);
    if (discount !== expectedDiscount) throw new v.MarketError('Your available coin discount changed. Review your basket again.', 409);
    checkoutDiscount(data, discount, orderId, 'Marketplace order discount');
    const total = roundMoney(priced.subtotal - discount);
    const quantity = priced.items.reduce((sum, row) => sum + row.quantity, 0);
    const label = priced.items.length === 1 ? priced.items[0].name : 'MilkBee shop order';
    await client.query(`INSERT INTO public.orders (id,user_id,owner,product_name,quantity,date,subtotal,discount,total,
      payment_mode,status,cod_collected,name,phone,address,delivery_details)
      VALUES ($1,$2,'customer',$3,$4,$5,$6,$7,$8,'Cash on Arrival (COD)','confirmed',false,$9,$10,$11,$12)`,
    [orderId,userId,label,quantity,date,priced.subtotal,discount,total,address.name,address.phone,address.address,
      { zone:address.zone,driverId:address.driverId,landmark:address.landmark,deliverySlot:address.deliverySlot,
        deliveryWindow:address.deliveryWindow,silentDrop:address.silentDrop }]);
    const { rows: adjusted } = await client.query(`WITH requested AS (
      SELECT * FROM jsonb_to_recordset($3::jsonb) AS item("variantId" text, name text, label text,
        sku text, quantity integer, price numeric, tax numeric)
    ), reserved AS (
      UPDATE public.product_variants pv SET stock=pv.stock-item.quantity,revision=pv.revision+1,updated_at=now()
      FROM requested item WHERE pv.id=item."variantId" AND pv.stock>=item.quantity
      RETURNING pv.id,pv.stock,item.name,item.label,item.sku,item.quantity,item.price,item.tax
    ), order_lines AS (
      INSERT INTO public.market_order_lines (order_id,variant_id,product_name,variant_label,sku,quantity,price,tax_rate)
      SELECT $1,id,name,label,sku,quantity,price,tax FROM reserved
    )
    INSERT INTO public.inventory_adjustments (variant_id,order_id,actor_id,delta,stock_after,reason)
    SELECT id,$1,$2,-quantity,stock,'Cash on delivery order' FROM reserved RETURNING variant_id`,
    [orderId,userId,JSON.stringify(priced.items)]);
    if (adjusted.length !== priced.items.length) {
      const reserved = new Set(adjusted.map(item => item.variant_id));
      const missing = priced.items.find(item => !reserved.has(item.variantId));
      throw new v.MarketError(`${missing.name} is no longer available in that quantity.`, 409);
    }
    const debit = data.coinLedger[1];
    if (debit) {
      await client.query('INSERT INTO public.coin_ledger (id,user_id,amount,reason,entry_date) VALUES ($1,$2,$3,$4,$5)',
        [debit.id,userId,debit.amount,debit.reason,debit.date]);
    }
    const response = { order: { id: orderId, date, productName: label, quantity, subtotal: priced.subtotal, discount, total,
      status: 'confirmed', items: priced.items }, message: 'Marketplace delivery booked.' };
    await client.query('INSERT INTO public.checkout_requests (user_id,route,request_key,payload_hash,response) VALUES ($1,$2,$3,$4,$5)',
      [userId,route,requestKey,hash,response]);
    return response;
  });
}

async function cancelByStaff(actor, order, raw, { marketplaceOnly = true } = {}) {
  const id = v.id(order, 'order');
  const reason = v.string(raw.reason, 'cancellation reason', 240, true);
  return transaction(async client => {
    const { rows: [record] } = await client.query(`SELECT o.id,o.status,o.cod_collected,o.discount::float,o.user_id
      FROM public.orders o WHERE o.id=$1 AND (NOT $2 OR EXISTS (SELECT 1 FROM public.market_order_lines l WHERE l.order_id=o.id))
      FOR UPDATE`, [id, marketplaceOnly]);
    if (!record) throw new v.MarketError('Order not found.', 404);
    if (record.status === 'cancelled') return;
    if (record.cod_collected || record.status === 'delivered') throw new v.MarketError('A paid or delivered order requires a manual return or refund.', 409);
    await client.query("UPDATE public.orders SET status='cancelled' WHERE id=$1", [id]);
    if (record.discount > 0 && record.user_id) {
      await client.query(`INSERT INTO public.coin_ledger (id,user_id,amount,reason)
        VALUES ($1,$2,$3,'Cancelled delivery refund') ON CONFLICT (id) DO NOTHING`, ['REFUND-' + id, record.user_id, record.discount]);
    }
    await audit(client, actor, 'order', id, 'cancelled', { reason });
  });
}

module.exports = { cart, checkoutInput, priceLines, quote, placeOrder, cancelByStaff };
