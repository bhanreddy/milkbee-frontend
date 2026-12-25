const { pool } = require('../config/supabase');
const { todayISO } = require('./initialData');

// Give each day's test route its own delivery. Never reset completed work.
async function prepareRoute() {
  await pool.query(`INSERT INTO public.orders
    (id,user_id,product_id,product_name,date,subtotal,total,name,address,delivery_details)
    SELECT 'SAMPLE-' || $1::date, c.id, p.id, p.name, $1::date, p.price, p.price,
      'Sample customer', 'Practice stop, Jadcherla', jsonb_build_object(
        'driverId','training-van','zone','Jadcherla','deliverySlot','dawn',
        'coordinates',jsonb_build_object('lat',16.764,'lng',78.143))
    FROM public.profiles c CROSS JOIN public.products p
    WHERE c.role='customer' AND p.id='a2-cow' ORDER BY c.created_at LIMIT 1
    ON CONFLICT (id) DO NOTHING`, [todayISO()]);
}
module.exports = { prepareRoute };
