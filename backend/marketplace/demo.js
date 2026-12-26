const demo = require('../data/storage');
const { withMilkPhoto } = require('../controllers/productsController');
const { checkoutDetails, validPreferences, coinDiscount, checkoutDiscount, makeId, roundMoney } = require('../data/rules');
const { settingsFrom } = require('../data/storeSettings');
const { cart, priceLines, checkoutInput } = require('./orders');
const v = require('./validation');

const categories = [
  { id: 'dairy', name: 'Milk & Dairy', nameTe: 'పాల ఉత్పత్తులు', image: '/assets/milk-a2-cow.jpg' },
  { id: 'paneer', name: 'Paneer', nameTe: 'పనీర్', parentId: 'dairy', image: '/assets/market-paneer.jpg' },
  { id: 'curd', name: 'Curd', nameTe: 'పెరుగు', parentId: 'dairy', image: '/assets/market-curd.jpg' },
  { id: 'ghee', name: 'Ghee', nameTe: 'నెయ్యి', parentId: 'dairy', image: '/assets/market-ghee.jpg' },
  { id: 'honey', name: 'Honey', nameTe: 'తేనె', image: '/assets/market-honey.jpg' }
];
function demoProducts(data = demo.get()) {
  const sold = new Map();
  const reviewsByProduct = new Map();
  for (const review of data.productReviews || []) {
    const stats = reviewsByProduct.get(review.productId) || { count: 0, sum: 0 };
    stats.count++;
    stats.sum += review.rating;
    reviewsByProduct.set(review.productId, stats);
  }
  for (const order of data.orders) {
    if (order.status === 'cancelled') continue;
    for (const item of order.marketplaceLines || []) {
      sold.set(item.variantId, (sold.get(item.variantId) || 0) + item.quantity);
    }
  }
  const milk = Object.values(data.products).filter(row => !row.publicationStatus || row.publicationStatus === 'published').map(row => ({
    ...row, image: withMilkPhoto(row).img, categoryId: 'dairy', legacyMilk: true, status: 'available', variants: [],
    highlights: row.fat ? row.fat + ' milk fat' : '', nutrition: 'Raw milk. Keep refrigerated and boil before drinking.',
    startingPrice: Number(row.price), tags: [row.short, 'fresh milk', row.id === 'buffalo' ? 'murrah' : 'cow milk']
  }));
  const pantry = data.pantry.map(row => {
    const id = 'pantry-' + row.id;
    const variantId = 'pantry-pack-' + row.id;
    const stock = Math.max(0, 30 - (sold.get(variantId) || 0));
    const status = stock === 0 ? 'sold_out' : stock <= 5 ? 'limited_stock' : 'available';
    return { ...row, id, image: '/assets/market-' + row.id + '.jpg', categoryId: row.id, legacyMilk: false, status,
      startingPrice: stock ? Number(row.price) : null, tags: [row.badge, row.id], variants: [{
        id: variantId, label: row.unit, sku: 'PANTRY-' + row.id.toUpperCase(), unit: 'pack',
        price: Number(row.price), mrp: null, stock, status, purchaseLimit: 10, packSize: 1
      }] };
  });
  return [milk[0], ...pantry, ...milk.slice(1)].filter(Boolean).map(row => {
    const category = categories.find(item => item.id === row.categoryId);
    const reviews = reviewsByProduct.get(row.id);
    return { ...row, categoryName: category?.name, categoryNameTe: category?.nameTe, parentId: category?.parentId,
      teaser: row.tagline || row.notes, description: row.notes, images: row.image ? [row.image] : [],
      relatedIds: [], featured: true, homepage: true, notifyEnabled: false,
      reviewCount: reviews?.count || 0, reviewAverage: reviews ? Math.round(reviews.sum / reviews.count * 10) / 10 : null };
  });
}

function readProducts(query = {}, products = demoProducts()) {
  const { page, limit } = v.pagination(query);
  const words = v.string(query.q, 'search query', 100).toLowerCase().split(/\s+/).filter(Boolean);
  const category = query.category ? v.id(query.category, 'category') : null;
  const product = query.id ? v.id(query.id, 'product') : null;
  const status = v.choice(query.status || 'all', ['all', 'available', 'limited_stock', 'sold_out', 'coming_soon', 'in_stock'], 'status');
  const sort = v.choice(query.sort || 'featured', ['featured', 'updated', 'name', 'stock', 'price', 'price_desc', 'rating'], 'sort order');
  const type = v.choice(query.type || 'all', ['all', 'milk', 'pantry'], 'product type');
  const rows = products.filter(row =>
    (type === 'all' || row.legacyMilk === (type === 'milk')) && (!product || row.id === product) && (!category || row.categoryId === category || row.parentId === category) &&
    (status === 'all' || row.status === status || (status === 'in_stock' && ['available', 'limited_stock'].includes(row.status))) &&
    (!words.length || matchesSearch(row, words)));
  if (sort === 'name') rows.sort((a, b) => a.name.localeCompare(b.name, 'en-IN'));
  if (sort === 'price' || sort === 'price_desc') rows.sort((a, b) => {
    if (a.startingPrice == null || b.startingPrice == null) return Number(a.startingPrice == null) - Number(b.startingPrice == null);
    return (a.startingPrice - b.startingPrice) * (sort === 'price' ? 1 : -1);
  });
  if (sort === 'rating') rows.sort((a, b) => (b.reviewAverage || 0) - (a.reviewAverage || 0));
  return { products: rows.slice((page - 1) * limit, page * limit), total: rows.length, page, limit };
}

function matchesSearch(row, words) {
  const text = [row.name, row.categoryName, row.categoryNameTe, row.notes, ...row.tags,
    ...row.variants.map(item => item.sku)].join(' ').toLowerCase();
  return words.every(word => text.includes(word));
}

function quote(raw, data = demo.get()) {
  const lines = cart(raw.lines);
  const rows = demoProducts(data).flatMap(product => product.variants.map(variant => ({
    ...variant, productId: product.id, name: product.name, tax: 0, purchase_limit: variant.purchaseLimit, show_stock: true
  })));
  return { ...priceLines(rows, lines), coinLimit: settingsFrom(data.farmstead).pricing.shopCoins };
}

function checkout(req, res) {
  try {
    const raw = req.body;
    const { date, expected, expectedDiscount, redeem } = checkoutInput(raw, req.get('Idempotency-Key'));
    const data = req.data;
    const priced = quote(raw, data);
    if (priced.issues.length) throw new v.MarketError(priced.issues[0].message, 409);
    if (priced.subtotal !== expected) throw new v.MarketError('A price changed. Review your basket again.', 409);
    const input = v.object(raw.address || {}, 'delivery address');
    const address = checkoutDetails(data, input);
    if (!address || !validPreferences(address, req.data)) throw new v.MarketError('Enter a valid address and mobile number.');
    if (!address.zone) throw new v.MarketError('MilkBee does not currently deliver to that PIN code.');
    const id = makeId('SHOP');
    const discount = coinDiscount(data, redeem, priced.coinLimit, priced.subtotal);
    if (discount !== expectedDiscount) throw new v.MarketError('Your available coin discount changed. Review your basket again.', 409);
    checkoutDiscount(data, discount, id, 'Marketplace order discount');
    const order = { ...address, id, owner: 'customer', date, subtotal: priced.subtotal, discount,
      total: roundMoney(priced.subtotal - discount), quantity: priced.items.reduce((sum, item) => sum + item.quantity, 0),
      productName: priced.items.length === 1 ? priced.items[0].name : 'MilkBee shop order', marketplaceLines: priced.items,
      status: 'confirmed', paymentMode: 'Cash on Arrival (COD)', codCollected: false, createdAt: new Date().toISOString() };
    data.orders.push(order);
    return res.status(201).json({ success: true, order, message: 'Marketplace delivery booked.' });
  } catch (err) {
    if (err instanceof v.MarketError) return res.status(err.status).json({ success: false, error: err.message, field: err.field });
    throw err;
  }
}

module.exports = { categories, demoProducts, readProducts, quote, checkout };
