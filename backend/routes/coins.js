const router = require('express').Router();
const domain = require('../middleware/domain');
const controller = require('../controllers/coinsController');

router.get('/', domain('coins', controller.getCoins));
router.post('/redeem', domain('coins', controller.redeemCoins));
router.post('/simulate-referral', domain('coins', controller.simulateReferral));

module.exports = router;
