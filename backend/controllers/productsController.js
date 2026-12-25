const catalogAssets = {
  'a2-cow': 'photo-1528750997573-59b89d56f4f7',
  buffalo: 'photo-1576186726580-a816e8b12896',
  'classic-cow': 'photo-1550583724-b2692b85b150'
};

function withMilkPhoto(product) {
    const seedPhoto = catalogAssets[product.id];
    return seedPhoto && (!product.img || product.img.startsWith('https://images.unsplash.com/' + seedPhoto + '?'))
      ? { ...product, img: '/assets/milk-' + product.id + '.jpg' }
      : product;
}

function getProducts(req, res) {
  const list = Object.values(req.data.products).filter(product => !product.publicationStatus || product.publicationStatus === 'published').map(withMilkPhoto);
  res.json({ success: true, list, products: Object.fromEntries(list.map(product => [product.id, product])) });
}

const { readHeroCards } = require('../data/heroCards');

const getPantry = (req, res) => res.json({ success: true, pantry: req.data.pantry });

async function getHeroCards(req, res, next) {
  try { res.json({ success: true, cards: await readHeroCards() }); }
  catch (error) { next(error); }
}

module.exports = { getProducts, getPantry, getHeroCards, withMilkPhoto };
