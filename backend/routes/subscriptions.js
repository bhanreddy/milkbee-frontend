const router = require('express').Router();
const domain = require('../middleware/domain');
const controller = require('../controllers/subscriptionsController');
const goals = require('../controllers/goalsController');

router.get('/', domain('subscriptions-list', controller.getSubscriptions));
router.post('/', domain('customer', controller.createSubscription, { checkout: true }));
router.get('/goals', domain('goals-list', goals.getGoals));
router.post('/goals/:id/claim', domain('customer', goals.claimGoal));
router.put('/:id/toggle', domain('customer', controller.toggleSubscription));

module.exports = router;
