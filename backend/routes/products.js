const router = require('express').Router();
const domain = require('../middleware/domain');
const controller = require('../controllers/productsController');

router.get('/', domain('products', controller.getProducts));
router.get('/pantry', domain('pantry', controller.getPantry));
router.get('/hero-cards', controller.getHeroCards);

module.exports = router;
