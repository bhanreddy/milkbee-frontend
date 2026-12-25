const router = require('express').Router();
const domain = require('../middleware/domain');
const controller = require('../controllers/ordersController');

router.get('/', domain('orders-list', controller.getOrders));
router.post('/', domain('customer', controller.createOrder, { checkout: true }));
router.put('/:id/cancel', domain('customer', controller.cancelOrder));

module.exports = router;
