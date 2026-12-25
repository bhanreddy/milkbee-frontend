const router = require('express').Router();
const domain = require('../middleware/domain');
const controller = require('../controllers/adminController');
const tracking = require('../tracking/controller');
const { pool } = require('../config/supabase');
const storage = require('../data/storage');

router.use('/management', require('./management'));
router.use('/support-requests', require('./supportAdmin'));
router.get('/drivers', async (_req, res, next) => {
  try {
    const drivers = pool ? (await pool.query('SELECT id, name, van FROM public.drivers WHERE active ORDER BY name,id')).rows
      : storage.get().drivers.filter(driver => driver.active).map(({ id, name, van }) => ({ id, name, van }));
    res.json({ success: true, drivers });
  } catch (error) { next(error); }
});
router.get('/metrics', domain('admin', controller.getAdminMetrics));
router.get('/tracking', domain('tracking-admin', tracking.admin));
router.get('/manifest', domain('admin', controller.getAdminManifest));
router.get('/customer-map', domain('admin', controller.getCustomerMap));
router.get('/blueprint', domain('admin', controller.getBlueprintData));
router.put('/zones/:zoneId/pincodes/:pin', domain('zones', controller.updatePincode));
router.delete('/zones/:zoneId/pincodes/:pin', domain('zones', controller.updatePincode));
router.post('/assign-zone', domain('admin', controller.assignZoneOrDriver));
router.post('/hero-cards', domain('admin-hero', controller.addHeroCard));
router.put('/hero-cards/:id', domain('admin-hero', controller.addHeroCard));
router.delete('/hero-cards/:id', domain('admin-hero', controller.deleteHeroCard));

module.exports = router;
