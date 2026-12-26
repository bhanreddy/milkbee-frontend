const { pool } = require('../config/supabase');
const db = require('../data/storage');
const { activeSlots, readFarmstead, settingsFrom, slotName } = require('../data/storeSettings');

function resetData(req, res) {
  if (pool) return res.status(403).json({ success: false, error: 'Reset is available in the local demo.' });
  db.reset();
  return res.json({ success: true, message: 'Demo data reset.' });
}

async function healthCheck(req, res) {
  if (!pool) return res.json({ status: 'ok', mode: 'demo' });
  try {
    const result = await pool.query(`SELECT
      to_regclass('public.checkout_requests') IS NOT NULL
      AND to_regclass('public.delivery_tracking') IS NOT NULL
      AND to_regclass('public.market_order_lines') IS NOT NULL
      AND to_regclass('public.product_reviews') IS NOT NULL
      AND to_regclass('public.review_reports') IS NOT NULL
      AND EXISTS (SELECT 1 FROM pg_constraint
        WHERE conrelid = to_regclass('public.subscriptions') AND conname = 'subscriptions_plan_id_check') AS migrated`);
    if (!result.rows[0].migrated) return res.status(503).json({ status: 'unavailable', mode: 'supabase', database: 'migration required' });
    return res.json({ status: 'ok', mode: 'supabase', database: 'reachable' });
  } catch {
    return res.status(503).json({ status: 'unavailable', mode: 'supabase', database: 'unreachable' });
  }
}

async function getStoreSettings(_req, res, next) {
  try {
    const farmstead = await readFarmstead();
    const slots = activeSlots({ farmstead }).map(({ id, name }) => ({ id, name, window: slotName(id, farmstead) }));
    const { referral, pricing } = settingsFrom(farmstead);
    res.json({ success: true, slots, referral, pricing });
  } catch (error) { next(error); }
}

module.exports = { resetData, healthCheck, getStoreSettings };
