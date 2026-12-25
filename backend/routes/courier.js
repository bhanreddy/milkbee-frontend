const router = require('express').Router();
const domain = require('../middleware/domain');
const controller = require('../controllers/courierController');
const tracking = require('../tracking/controller');

router.get('/route', domain('courier', controller.getCourierRoute));
router.post('/tracking/start', domain('tracking-courier', tracking.start));
router.post('/tracking/locations', domain('tracking-courier', tracking.locations));
router.post('/tracking/stop', domain('tracking-courier', tracking.stop));
router.post('/update-status', domain('courier', controller.updateDeliveryStatus));
router.post('/sync-offline', domain('courier', controller.syncOfflineQueue));
router.post('/collect-cod', domain('courier', controller.collectCOD));
router.post('/mark-delivered', domain('courier', controller.markDelivered));

module.exports = router;
