const router = require('express').Router();
const domain = require('../middleware/domain');
const controller = require('../controllers/customerController');

router.get('/', domain('profile', controller.getCustomer));
router.put('/', domain('profile', controller.updateCustomer));

module.exports = router;
