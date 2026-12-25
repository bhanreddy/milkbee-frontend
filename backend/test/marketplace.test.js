const testURL = require('./database');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const test = require('node:test');
const validation = require('../marketplace/validation');

test('marketplace rejects invalid and unsafe admin input', () => {
  assert.throws(() => validation.number('1.234', 'price', { decimals: 2 }));
  assert.throws(() => validation.number(-1, 'stock'));
  assert.throws(() => validation.photo('javascript:alert(1)'));
  assert.throws(() => validation.photo('/assets/../private.jpg'));
  assert.throws(() => validation.moment('2026-02-30T09:00:00+05:30', 'launch date'));
  assert.equal(validation.moment('2026-11-23T09:00+05:30', 'launch date'), '2026-11-23T03:30:00.000Z');
});

test('local uploads can be saved only from the configured Storage bucket outside production', t => {
  const env = { ...process.env };
  t.after(() => {
    for (const key of ['NODE_ENV', 'SUPABASE_URL', 'SUPABASE_STORAGE_BUCKET']) {
      if (env[key] === undefined) delete process.env[key];
      else process.env[key] = env[key];
    }
  });
  process.env.NODE_ENV = 'development';
  process.env.SUPABASE_URL = 'http://127.0.0.1:5132';
  process.env.SUPABASE_STORAGE_BUCKET = 'qa-media';
  const url = process.env.SUPABASE_URL + '/storage/v1/object/public/qa-media/marketplace/' + randomUUID() + '.jpg';
  assert.equal(validation.photo(url), url);
  for (const other of [url.replace('5132', '5012'), url.replace('qa-media', 'other'),
    url.replace('marketplace/', 'other/'), url.replace('127.', 'user@127.'), url + '?x=1', url + '.html']) {
    assert.throws(() => validation.photo(other));
  }
  process.env.NODE_ENV = 'production';
  assert.throws(() => validation.photo(url));
  assert.equal(validation.photo('https://example.com/photo.jpg'), 'https://example.com/photo.jpg');
});

test('marketplace lifecycle, variant stock, waitlist, and COD orders use the same PostgreSQL rules', {
  skip: !testURL && 'Provide TEST_DATABASE_URL for an isolated, migrated PostgreSQL database.'
}, async t => {
  const { pool } = require('../config/supabase');
  const admin = require('../marketplace/admin');
  const catalog = require('../marketplace/catalog');
  const shop = require('../marketplace/orders');
  const notifications = require('../marketplace/notifications');
  const reviews = require('../marketplace/reviews');
  const { tomorrow } = require('../data/rules');

  const tag = randomUUID().slice(0, 8);
  const actor = randomUUID();
  const buyer = randomUUID();
  const other = randomUUID();
  const users = [actor,buyer,other];
  const productIds = [];
  const categoryIds = [];
  const bannerIds = [];
  t.after(async () => {
    try {
      await pool.query('DELETE FROM public.promotional_banners WHERE id = ANY($1)', [bannerIds]);
      await pool.query('DELETE FROM public.inventory_adjustments WHERE variant_id IN (SELECT id FROM public.product_variants WHERE product_id=ANY($1))', [productIds]);
      await pool.query('DELETE FROM public.orders WHERE user_id=ANY($1)', [users]);
      await pool.query('DELETE FROM public.market_audit_log WHERE actor_id=ANY($1)', [users]);
      await pool.query('DELETE FROM public.products WHERE id = ANY($1)', [productIds]);
      await pool.query('DELETE FROM public.categories WHERE id = ANY($1)', [categoryIds]);
      await pool.query('DELETE FROM auth.users WHERE id = ANY($1)', [users]);
    } finally {
      await pool.end();
    }
  });

  for (const id of users) {
    await pool.query('INSERT INTO auth.users (id,email,raw_user_meta_data) VALUES ($1,$2,$3)', [id,id + '@example.com',{
      full_name:'Marketplace integration test',phone:'9899999999',address:'Temporary test address',pincode:'509301'
    }]);
  }
  const category = await admin.saveCategory(actor,{name:'Test whole grains ' + tag,active:true});
  categoryIds.push(category.id);
  await t.test('published milk by the litre is available in both catalogs without pack stock', async () => {
    const milk = await admin.saveProduct(actor, { name: 'Litre milk ' + tag, categoryId: category.id,
      publication: 'published', legacyMilk: true, legacyPrice: 85, variants: [] });
    productIds.push(milk.id);
    for (const adminView of [false, true]) {
      const { products } = await catalog.readProducts({ id: milk.id }, { admin: adminView });
      assert.equal(products[0].status, 'available');
      assert.equal(products[0].startingPrice, 85);
    }
  });
  let item = await admin.saveProduct(actor,{name:'Test ragi flour ' + tag,categoryId:category.id,publication:'draft',
    variants:[
      {sku:'SMALL-' + tag,label:'500 g',unit:'g',packSize:500,price:80,stock:0,threshold:1,showStock:true},
      {sku:'LARGE-' + tag,label:'1 kg',unit:'kg',packSize:1,price:145,stock:0,override:'available'}
    ]});
  productIds.push(item.id);
  assert.equal((await catalog.readProducts({id:item.id})).total,0);
  assert.equal(item.status,'draft');
  await admin.updatePublication(actor,{items:[item],publication:'coming_soon'});
  item = (await catalog.readProducts({id:item.id},{admin:true})).products[0];
  assert.equal(item.status,'coming_soon');
  const [large,small] = item.variants;
  assert.equal(large.label,'1 kg');

  await notifications.updateInterest(buyer,item.id,{variantId:small.id,active:true});
  await notifications.updateInterest(buyer,item.id,{variantId:small.id,active:true});
  await notifications.updateInterest(other,item.id,{variantId:large.id,active:true});
  await notifications.updateInterest(other,item.id,{variantId:large.id,active:false});
  assert.equal((await notifications.subscriptions(buyer)).length,1);
  assert.equal((await notifications.subscriptions(other)).length,0);
  assert.equal((await shop.quote({lines:[{variantId:small.id,quantity:1}]})).issues.length,1);
  await assert.rejects(admin.notify(actor,item.id,{kind:'launch'}),{status:409});

  const banner = await admin.saveBanner(actor,{title:'Test launch',cta:'See upcoming',destination:'product',
    productId:item.id,active:true,startAt:'2099-11-23T09:00:00+05:30'});
  bannerIds.push(banner.id);
  assert.ok(!(await catalog.banners()).some(row => row.id === banner.id));
  await admin.saveBanner(actor,{title:'Test launch',cta:'See upcoming',destination:'product',
    productId:item.id,active:true,revision:banner.revision},banner.id);
  assert.ok((await catalog.banners()).some(row => row.id === banner.id));

  await admin.updatePublication(actor,{items:[item],publication:'coming_soon',launchAt:'2020-01-01T12:00:00+05:30'});
  item = (await catalog.readProducts({id:item.id},{admin:true})).products[0];
  assert.equal(item.status,'sold_out');
  assert.equal(item.variants[0].status,'sold_out','manual available never bypasses zero stock');
  await admin.adjustInventory(actor,{reason:'Sample stock count',items:[{id:small.id,revision:small.revision,stock:1}]});
  assert.equal((await catalog.readProducts({id:item.id})).products[0].status,'limited_stock');
  await assert.rejects(admin.adjustInventory(actor,{reason:'Stale count',items:[{id:small.id,revision:small.revision,stock:5}]}),{status:409});
  assert.equal(await admin.notify(actor,item.id,{kind:'launch'}),1);
  assert.equal(await admin.notify(actor,item.id,{kind:'launch'}),0);
  const inbox = await notifications.inbox(buyer,{});
  assert.equal(inbox.messages.length,1);
  await notifications.markRead(buyer,inbox.messages[0].id);
  assert.ok((await notifications.inbox(buyer,{})).messages[0].readAt);

  const order = {lines:[{variantId:small.id,quantity:1}],date:tomorrow(),expectedSubtotal:80,
    expectedDiscount:20,redeemCoins:true};
  const key = randomUUID();
  const results = await Promise.allSettled([
    shop.placeOrder(buyer,order,key),
    shop.placeOrder(buyer,order,key),
    shop.placeOrder(other,order,randomUUID())
  ]);
  const successes = results.filter(row => row.status === 'fulfilled');
  assert.equal(successes.length,2);
  assert.equal(successes[0].value.order.id,successes[1].value.order.id);
  const orderId = successes[0].value.order.id;
  assert.equal(successes[0].value.order.total,60);
  assert.equal(results.find(row => row.status === 'rejected').reason.status,409);
  assert.equal((await catalog.readProducts({id:item.id})).products[0].status,'sold_out');

  await shop.cancelByStaff(actor,orderId,{reason:'Cancelled integration-test order'});
  await shop.cancelByStaff(actor,orderId,{reason:'Retried cancellation'});
  item = (await catalog.readProducts({id:item.id},{admin:true})).products[0];
  const smallAfter = item.variants.find(variant=>variant.id === small.id);
  assert.equal(smallAfter.stock,1);
  const balance = await pool.query('SELECT sum(amount)::float AS amount FROM public.coin_ledger WHERE user_id=$1',[buyer]);
  assert.equal(balance.rows[0].amount,50);
  await admin.adjustInventory(actor,{reason:'Pause sales',items:[{id:small.id,revision:smallAfter.revision,override:'sold_out'}]});
  assert.equal((await catalog.readProducts({id:item.id})).products[0].status,'sold_out');
  await t.test('multi-pack checkout reserves and restores both variants in the same order', async () => {
    const current = (await catalog.readProducts({ id: item.id }, { admin: true })).products[0];
    await admin.adjustInventory(actor, { reason: 'Restock mixed basket',
      items: current.variants.map(variant => ({ id: variant.id, revision: variant.revision, stock: 3, override: null })) });
    const listed = (await catalog.readProducts({ type: 'pantry', id: item.id })).products[0];
    assert.equal(listed.status, 'available');
    assert.equal((await catalog.readProducts({ type: 'milk', id: item.id })).total, 0);
    const cart = { ...order, lines: [{ variantId: small.id, quantity: 1 }, { variantId: large.id, quantity: 2 }],
      expectedSubtotal: 370, expectedDiscount: 0, redeemCoins: false };
    const booked = await shop.placeOrder(buyer, cart, randomUUID());
    const rows = await pool.query('SELECT variant_id, delta FROM public.inventory_adjustments WHERE order_id=$1', [booked.order.id]);
    assert.deepEqual(Object.fromEntries(rows.rows.map(row => [row.variant_id, row.delta])), { [small.id]: -1, [large.id]: -2 });
    assert.equal(booked.order.items.length, 2);
    await shop.cancelByStaff(actor, booked.order.id, { reason: 'Verify mixed basket cancellation' });
    const restored = (await catalog.readProducts({ id: item.id }, { admin: true })).products[0];
    assert.ok(restored.variants.every(variant => variant.stock === 3));
  });
  await t.test('reviews are private to edit, aggregated publicly, and verified from delivery history', async () => {
    const input = { rating: 5, title: 'Good quality', body: 'The flour was fresh and finely ground.' };
    assert.equal((await reviews.list(item.id)).total, 0);
    await assert.rejects(reviews.save(item.id, buyer, { ...input, rating: 6 }), { status: 400 });
    await assert.rejects(reviews.save(item.id, buyer, { ...input, body: 'Short' }), { status: 400 });
    const { review: written } = await reviews.save(item.id, buyer, input);
    assert.equal((await reviews.mine(item.id, other)).review, null);
    await reviews.remove(item.id, other);
    assert.equal((await reviews.list(item.id)).reviews[0].verifiedPurchase, false);

    await admin.adjustInventory(actor, { reason: 'Restock for purchase verification', items: [
      { id: small.id, revision: (await catalog.readProducts({ id: item.id }, { admin: true })).products[0]
        .variants.find(variant => variant.id === small.id).revision, override: null, stock: 1 }
    ] });
    const booked = await shop.placeOrder(buyer, { ...order, expectedDiscount: 0, redeemCoins: false }, randomUUID());
    await pool.query("UPDATE public.orders SET status='delivered',cod_collected=true WHERE id=$1", [booked.order.id]);
    const { review: edited } = await reviews.save(item.id, buyer, { ...input, rating: 4 });
    assert.equal(edited.id, written.id);
    assert.ok(edited.editedAt);
    await reviews.save(item.id, other, { ...input, rating: 2 });
    const result = await reviews.list(item.id, { limit: 1 });
    assert.equal(result.total, 2);
    assert.equal(result.average, 3);
    assert.equal(result.reviews.length, 1);
    assert.equal(result.reviews[0].verifiedPurchase, false);
    const { reviews: [buyerReview] } = await reviews.list(item.id, { page: 2, limit: 1 });
    assert.equal(buyerReview.author, 'Marketplace');
    assert.equal(buyerReview.verifiedPurchase, true);
    assert.equal(buyerReview.user_id, undefined);
    assert.ok(buyerReview.reviewerId && buyerReview.reviewerId !== buyer);
    await assert.rejects(reviews.report(item.id, written.id, buyer, { reason: 'Spam' }), { status: 404 });
    await assert.rejects(reviews.report(item.id, written.id, other, { reason: 'invalid' }), { status: 400 });
    for (const reason of ['Spam', 'Abuse']) await reviews.report(item.id, written.id, other, { reason });
    const flagged = (await reviews.moderationList(item.id, {})).reviews[0];
    assert.equal(flagged.id, written.id);
    assert.equal(flagged.reports, 1);
    assert.deepEqual(flagged.reasons, ['Abuse']);
    assert.equal((await reviews.list(item.id)).reviews[1].reports, undefined);
    const rated = (await catalog.readProducts({ q: 'ragi ' + tag, sort: 'rating' })).products[0];
    assert.equal(rated.reviewCount, 2);
    assert.equal(rated.reviewAverage, 3);

    await reviews.remove(item.id, buyer);
    assert.equal((await reviews.moderationList(item.id, {})).reviews[0].reports, 0);
    assert.equal((await reviews.list(item.id)).average, 2);
  });

  item = (await catalog.readProducts({id:item.id},{admin:true})).products[0];
  await admin.updatePublication(actor,{items:[item],publication:'archived'});
  assert.equal((await catalog.readProducts({id:item.id})).total,0);
  await assert.rejects(reviews.list(item.id), { status: 404 });
  assert.ok(!(await catalog.banners()).some(row => row.id === banner.id));
});
