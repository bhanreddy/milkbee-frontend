const { pool } = require('../config/supabase');
const { readHeroCards } = require('../data/heroCards');
const catalog = require('./catalog');
const demo = require('./demo');
const { readSettings } = require('../data/storeSettings');

function tile(product) {
  const { id, name, categoryName, image, status, startingPrice, legacyMilk, reviewCount, reviewAverage, variants } = product;
  return { id, name, categoryName, image, status, startingPrice, legacyMilk, reviewCount, reviewAverage,
    variants: variants.map(({ id, label, price, mrp, status }) => ({ id, label, price, mrp, status })) };
}

async function readStorefront() {
  const demoProducts = pool ? null : demo.demoProducts();
  const read = query => pool ? catalog.readProducts(query) : demo.readProducts(query, demoProducts);
  const [milk, pantry, categories, banners, cards, settings] = await Promise.all([
    read({ type: 'milk', status: 'in_stock', homepage: 'true', limit: 6 }),
    read({ type: 'pantry', limit: 6 }),
    pool ? catalog.categories() : demo.categories,
    pool ? catalog.banners() : [],
    readHeroCards(),
    readSettings()
  ]);
  const editorial = cards.filter(card => card.title && card.image).slice(0, 6)
    .map(({ id, title, detail, image, productId, productType }) => ({ id, title, detail, image, productId, productType }));
  return {
    milk: milk.products.map(product => ({
      ...tile(product), shortName: product.shortName || product.short, teaser: product.teaser
    })),
    pantry: pantry.products.map(tile), categories, banners, editorial,
    home: settings.home, referral: settings.referral
  };
}

module.exports = { readStorefront, tile };
