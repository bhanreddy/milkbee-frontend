const router = require('express').Router();
const { pool } = require('../config/supabase');
const { requireAuth, requireRole } = require('../middleware/auth');
const catalog = require('../marketplace/catalog');
const admin = require('../marketplace/admin');
const orders = require('../marketplace/orders');
const notifications = require('../marketplace/notifications');
const media = require('../marketplace/media');
const storage = require('../data/storage');
const demo = require('../marketplace/demo');
const reviews = require('../marketplace/reviews');
const storefront = require('../marketplace/storefront');
const domain = require('../middleware/domain');
const { MarketError } = require('../marketplace/validation');

function works(req, res, next) {
  if (!pool) return res.status(503).json({ success: false, error: 'Connect a Supabase database to use the marketplace.' });
  next();
}

const respond = (work, status = 200) => async (req, res, next) => {
  try {
    const result = await work(req);
    res.status(status).json({ success: true, ...result });
  } catch (error) {
    if (error instanceof MarketError) return res.status(error.status).json({ success: false, error: error.message, field: error.field });
    if (error.code === '23505') return res.status(409).json({ success: false, error: 'That SKU or record is already in use.', field: 'SKU' });
    if (error.code === '23503') return res.status(400).json({ success: false, error: 'The selected product, category, or variant no longer exists.' });
    next(error);
  }
};

const readProducts = query => pool ? catalog.readProducts(query) : demo.readProducts(query);
router.get('/storefront', respond(() => storefront.readStorefront()));
router.get('/catalog', respond(async req => {
  const result = await readProducts(req.query);
  return req.query.view === 'tile' ? { ...result, products: result.products.map(storefront.tile) } : result;
}));
router.get('/categories', respond(async () => ({ categories: pool ? await catalog.categories() : demo.categories })));
router.get('/banners', respond(async () => ({ banners: pool ? await catalog.banners() : [] })));
router.get('/products/:id', respond(async req => {
  const { products: [product] } = await readProducts({ id: req.params.id });
  if (!product) throw new MarketError('Product not found.', 404);
  return { product };
}));
router.get('/products/:id/reviews', respond(req => reviews.list(req.params.id, req.query)));
router.post('/products/:id/reviews/:reviewId/report', works, requireAuth,
  respond(req => reviews.report(req.params.id, req.params.reviewId, req.user.id, req.body)));
router.get('/products/:id/reviews/mine', requireAuth, respond(req => reviews.mine(req.params.id, req.user?.id)));
router.put('/products/:id/reviews/mine', requireAuth, respond(req => reviews.save(req.params.id, req.user?.id, req.body)));
router.delete('/products/:id/reviews/mine', requireAuth, respond(req => reviews.remove(req.params.id, req.user?.id)));
router.get('/delivery/:pin', respond(async req => {
  const { pin } = req.params;
  if (!/^\d{6}$/.test(pin)) throw new MarketError('Enter a 6-digit PIN code.');
  const zone = pool
    ? (await pool.query('SELECT name FROM public.zones WHERE $1=ANY(pincodes) ORDER BY id LIMIT 1', [pin])).rows[0]
    : storage.get().zones.find(row => row.pincodes.includes(pin));
  return { serviceable: !!zone, area: zone?.name || null };
}));
router.post('/cart/quote', respond(req => pool ? orders.quote(req.body) : demo.quote(req.body)));
router.post('/orders', requireAuth, pool
  ? respond(req => orders.placeOrder(req.user.id, req.body, req.get('Idempotency-Key')), 201)
  : domain('customer', demo.checkout, { checkout: true }));
router.get('/interest', works, requireAuth, respond(async req => ({ interests: await notifications.subscriptions(req.user.id) })));
router.put('/interest/:id', works, requireAuth, respond(req => notifications.updateInterest(req.user.id, req.params.id, req.body)));
router.get('/notifications', works, requireAuth, respond(req => notifications.inbox(req.user.id, req.query)));
router.put('/notifications/:id/read', works, requireAuth, respond(async req => {
  await notifications.markRead(req.user.id, req.params.id);
}));

const manage = require('express').Router();
manage.use(works, requireAuth, requireRole('admin'));
manage.get('/products', respond(req => catalog.readProducts(req.query, { admin: true })));
manage.get('/product-options', respond(async () => ({ products: await catalog.productOptions() })));
manage.get('/products/:id', respond(async req => {
  const { products: [product] } = await catalog.readProducts({ id: req.params.id }, { admin: true });
  if (!product) throw new MarketError('Product not found.', 404);
  return { product };
}));
manage.post('/products', respond(async req => ({ product: await admin.saveProduct(req.user.id,req.body) }), 201));
manage.put('/products/:id', respond(async req => ({ product: await admin.saveProduct(req.user.id,req.body,req.params.id) })));
manage.post('/products/:id/duplicate', respond(async req => ({ product: await admin.duplicate(req.user.id,req.params.id) }), 201));
manage.get('/products/:id/interest', respond(req => admin.interest(req.params.id)));
manage.get('/products/:id/history', respond(async req => ({ history: await admin.history(req.params.id) })));
manage.get('/products/:id/reviews', respond(req => reviews.moderationList(req.params.id, req.query)));
manage.delete('/products/:id/reviews/:reviewId', respond(req => reviews.moderate(req.user.id, req.params.id, req.params.reviewId, req.body)));
manage.post('/products/:id/notify', respond(async req => ({ created: await admin.notify(req.user.id,req.params.id,req.body) })));
manage.post('/publication', respond(async req => ({ updated: await admin.updatePublication(req.user.id,req.body) })));
manage.post('/inventory', respond(async req => ({ variants: await admin.adjustInventory(req.user.id,req.body) })));
manage.get('/categories', respond(async () => ({ categories: await catalog.categories(true) })));
manage.post('/categories', respond(async req => ({ category: await admin.saveCategory(req.user.id,req.body) }), 201));
manage.put('/categories/:id', respond(async req => ({ category: await admin.saveCategory(req.user.id,req.body,req.params.id) })));
manage.get('/banners', respond(async () => ({ banners: await catalog.banners(true) })));
manage.post('/banners', respond(async req => ({ banner: await admin.saveBanner(req.user.id,req.body) }), 201));
manage.put('/banners/:id', respond(async req => ({ banner: await admin.saveBanner(req.user.id,req.body,req.params.id) })));
manage.post('/media', respond(req => media.upload(req.body), 201));
manage.post('/orders/:id/cancel', respond(async req => {
  await orders.cancelByStaff(req.user.id,req.params.id,req.body);
  return { message: 'Order cancelled and stock restored.' };
}));
router.use('/manage', manage);

module.exports = router;
