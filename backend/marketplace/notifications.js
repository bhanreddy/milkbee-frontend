const { pool } = require('../config/supabase');
const { transaction } = require('./transaction');
const { activeCategory, effectivePublication, status } = require('./catalog');
const v = require('./validation');

async function subscriptions(userId) {
  const { rows } = await pool.query(`SELECT n.product_id AS "productId",n.variant_id AS "variantId",p.name,pv.label,
    (${activeCategory} AND ${effectivePublication} IN ('published','coming_soon')) AS "canOpen"
    FROM public.product_notification_subscriptions n JOIN public.products p ON p.id=n.product_id
    LEFT JOIN public.product_variants pv ON pv.id=n.variant_id
    LEFT JOIN public.categories c ON c.id=p.category_id LEFT JOIN public.categories parent ON parent.id=c.parent_id
    WHERE n.user_id=$1 AND n.active ORDER BY n.created_at DESC`, [userId]);
  return rows;
}

async function updateInterest(userId, productId, raw) {
  const id = v.id(productId, 'product');
  const variant = raw.variantId ? v.id(raw.variantId, 'variant') : null;
  const active = v.flag(raw.active, 'notification opt-in', true);
  return transaction(async client => {
    if (!active) {
      await client.query(`UPDATE public.product_notification_subscriptions SET active=false
        WHERE user_id=$1 AND product_id=$2 AND variant_id IS NOT DISTINCT FROM $3`, [userId,id,variant]);
      return { active };
    }
    const { rows: [item] } = await client.query(`SELECT p.notify_enabled,${effectivePublication} AS publication,
      CASE WHEN pv.id IS NULL THEN NULL ELSE ${status(effectivePublication)} END AS "variantStatus",
      EXISTS (SELECT 1 FROM public.product_variants variant WHERE variant.product_id=p.id
        AND ${status(effectivePublication, 'variant')} IN ('available','limited_stock')) AS available
      FROM public.products p JOIN public.categories c ON c.id=p.category_id
      LEFT JOIN public.categories parent ON parent.id=c.parent_id
      LEFT JOIN public.product_variants pv ON pv.product_id=p.id AND pv.id=$2
      WHERE p.id=$1 AND ${activeCategory} AND ${effectivePublication} IN ('published','coming_soon')`, [id,variant]);
    if (!item || !item.notify_enabled || (variant && !['coming_soon','sold_out'].includes(item.variantStatus))) {
      throw new v.MarketError('Availability alerts are unavailable for this item.', 409);
    }
    if (!variant && item.available) throw new v.MarketError('This item can be ordered now.', 409);
    await client.query(`INSERT INTO public.product_notification_subscriptions (user_id,product_id,variant_id)
      VALUES ($1,$2,$3) ON CONFLICT (user_id,product_id,(coalesce(variant_id,''))) DO UPDATE SET active=true`,
    [userId,id,variant]);
    return { active };
  });
}

async function inbox(userId, query) {
  const { page, limit } = v.pagination(query);
  const { rows } = await pool.query(`SELECT i.id::text,i.product_id AS "productId",i.variant_id AS "variantId",
    i.kind,i.title,i.created_at AS "createdAt",i.read_at AS "readAt",
    (${activeCategory} AND ${effectivePublication} IN ('published','coming_soon')) AS "canOpen"
    FROM public.market_inbox i JOIN public.products p ON p.id=i.product_id
    LEFT JOIN public.categories c ON c.id=p.category_id
    LEFT JOIN public.categories parent ON parent.id=c.parent_id
    WHERE i.user_id=$1 ORDER BY i.id DESC LIMIT $2 OFFSET $3`, [userId,limit,(page - 1)*limit]);
  return { messages: rows, page, limit };
}

async function markRead(userId, id) {
  if (!/^\d{1,18}$/.test(id)) throw new v.MarketError('Choose a valid notification.');
  await pool.query('UPDATE public.market_inbox SET read_at=coalesce(read_at,now()) WHERE id=$1 AND user_id=$2', [id,userId]);
}

module.exports = { subscriptions, updateInterest, inbox, markRead };
