const router = require('express').Router();
const { pool } = require('../config/supabase');
const service = require('../data/staffManagement');
const settings = require('../data/storeSettingsAdmin');
const { MarketError } = require('../marketplace/validation');

router.use((_req, res, next) => {
  if (!pool) return res.status(503).json({ success: false, error: 'Connect a database to manage customer accounts and store records.' });
  next();
});

const respond = work => async (req, res, next) => {
  try {
    res.json({ success: true, ...await work(req) });
  } catch (error) {
    if (error instanceof MarketError) return res.status(error.status).json({ success: false, error: error.message });
    next(error);
  }
};

router.get('/customers', respond(req => service.listCustomers(req.query)));
router.get('/customers/:id', respond(req => service.customerDetails(req.params.id, req.query)));
router.put('/customers/:id', respond(req => service.editCustomer(req.user.id, req.params.id, req.body)));
router.post('/customers/:id/coins', respond(req => service.adjustCoins(req.user.id, req.params.id, req.body, req.get('Idempotency-Key'))));
router.put('/subscriptions/:id', respond(req => service.updateSubscription(req.user.id, req.params.id, req.body)));
router.post('/orders/:id/cancel', respond(req => service.cancelOrder(req.user.id, req.params.id, req.body)));
router.get('/lab-reports', respond(req => service.listReports(req.query)));
router.get('/lab-reports/:id', respond(req => service.getReport(req.params.id)));
router.put('/lab-reports/:id', respond(req => service.saveReport(req.user.id, req.params.id, req.body)));
router.get('/settings/:section', respond(req => settings.getSection(req.params.section)));
router.put('/settings/:section', respond(req => settings.saveSection(req.user.id, req.params.section, req.body)));
router.put('/password', respond(req => service.changePassword(req.user, req.body)));
router.put('/customers/:id/password', respond(req => service.resetCustomerPassword(req.user.id, req.params.id, req.body)));

module.exports = router;
