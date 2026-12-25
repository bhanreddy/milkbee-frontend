const router = require('express').Router();
const domain = require('../middleware/domain');
const controller = require('../controllers/deliveriesController');
const tracking = require('../tracking/controller');
const { deliveryRange, error } = require('../data/rules');

router.get('/', (req, res, next) => {
  req.deliveryRange = deliveryRange(req.query);
  if (!req.deliveryRange) return error(res, 400, 'Choose a valid start date and a range between 1 and 60 days.');
  next();
}, domain('delivery-calendar', controller.getDeliveries));
router.get('/tracking', domain('tracking-customer', tracking.customer));
router.post('/toggle-date', domain('customer', controller.toggleDeliveryDate));
router.post('/vacation', domain('customer', controller.setVacation));

module.exports = router;
