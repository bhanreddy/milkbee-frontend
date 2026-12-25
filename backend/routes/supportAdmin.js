const router = require('express').Router();
const { pool } = require('../config/supabase');

// Mounted behind requireAuth and requireRole('admin'). Never expose an inbox in demo mode.
router.use((_req, res, next) => {
  if (!pool) return res.status(503).json({ error: 'The request inbox needs a connected database.' });
  next();
});

router.get('/', async (req, res, next) => {
  try {
    const offset = Math.max(0, Math.min(1000000, parseInt(req.query.offset, 10) || 0));
    const { rows } = await pool.query(`SELECT id, kind, email, message, created_at AS "createdAt"
      FROM public.support_requests ORDER BY created_at, id LIMIT 21 OFFSET $1`, [offset]);
    res.json({ requests: rows.slice(0, 20), more: rows.length > 20 });
  } catch (error) { next(error); }
});

// Removes the completed ticket only. It must never delete or modify the named user's account.
router.delete('/:id', async (req, res, next) => {
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(req.params.id)) {
    return res.status(400).json({ error: 'Invalid reference.' });
  }
  try {
    await pool.query('DELETE FROM public.support_requests WHERE id=$1', [req.params.id]);
    res.json({ success: true });
  } catch (error) { next(error); }
});

module.exports = router;
