const { transaction, audit } = require('./transaction');
const { randomUUID } = require('node:crypto');
const { pool } = require('../config/supabase');
const demo = require('../data/storage');
const { activeCategory, effectivePublication } = require('./catalog');
const { demoProducts } = require('./demo');
const v = require('./validation');

const nameFor = name => name?.trim().split(/\s+/)[0]?.slice(0, 40) || 'MilkBee customer';

function reviewInput(raw) {
  v.object(raw, 'review');
  const rating = v.number(raw.rating, 'rating', { min: 1, max: 5 });
  const title = v.string(raw.title, 'review title', 80);
  const body = v.string(raw.body, 'review', 1200, true);
  if (body.length < 10) throw new v.MarketError('Write at least 10 characters in your review.', 400, 'review');
  return { rating, title, body };
}

function demoProduct(id) {
  const data = demo.get();
  if (!demoProducts(data).some(row => row.id === id)) throw new v.MarketError('Product not found.', 404);
  return data;
}

async function requireProduct(id) {
  const result = await pool.query(`SELECT 1 FROM public.products p
    JOIN public.categories c ON c.id=p.category_id
    LEFT JOIN public.categories parent ON parent.id=c.parent_id
    WHERE p.id=$1 AND ${activeCategory} AND ${effectivePublication} IN ('published','coming_soon')`, [id]);
  if (!result.rowCount) throw new v.MarketError('Product not found.', 404);
}

const reviewFields = 'r.id,r.rating,r.title,r.body,r.created_at AS "createdAt",r.edited_at AS "editedAt"';
const verified = `EXISTS (SELECT 1 FROM public.orders o WHERE o.user_id=r.user_id AND o.status='delivered'
  AND (o.product_id=r.product_id OR EXISTS (
    SELECT 1 FROM public.market_order_lines l JOIN public.product_variants pv ON pv.id=l.variant_id
    WHERE l.order_id=o.id AND pv.product_id=r.product_id
  ))) OR EXISTS (SELECT 1 FROM public.subscriptions s
    WHERE s.user_id=r.user_id AND s.product_id=r.product_id AND EXISTS (
      SELECT 1 FROM jsonb_each(CASE WHEN jsonb_typeof(s.delivery_states)='object'
        THEN s.delivery_states ELSE '{}'::jsonb END) AS d(day, state)
      WHERE d.state->>'status'='delivered' OR d.state='"delivered"'::jsonb
    ))`;

function publicDemoReview(row, data) {
  const { productId, ...review } = row;
  const verifiedPurchase = data.orders.some(order => order.owner === 'customer' && order.status === 'delivered' &&
    (order.product === productId || order.marketplaceLines?.some(line => line.productId === productId))) ||
    data.subscriptions.some(sub => sub.owner === 'customer' && sub.product === productId &&
      Object.values(sub.deliveryStates || {}).some(item => (typeof item === 'string' ? item : item.status) === 'delivered'));
  return { ...review, verifiedPurchase, author: 'Demo customer' };
}

function summarize(counts) {
  const total = counts.reduce((sum, row) => sum + row.count, 0);
  const points = counts.reduce((sum, row) => sum + row.rating * row.count, 0);
  return { total, average: total ? Math.round(points / total * 10) / 10 : null,
    distribution: [5, 4, 3, 2, 1].map(rating => ({ rating, count: counts.find(row => row.rating === rating)?.count || 0 })) };
}

async function list(product, query = {}) {
  const id = v.id(product, 'product');
  const { page, limit } = v.pagination({ limit: 6, ...query });
  const offset = (page - 1) * limit;
  if (!pool) {
    const data = demoProduct(id);
    const all = (data.productReviews || []).filter(row => row.productId === id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
    const counts = [1, 2, 3, 4, 5].map(rating => ({ rating, count: all.filter(row => row.rating === rating).length }));
    return { ...summarize(counts), page, limit, reviews: all.slice(offset, offset + limit).map(row => publicDemoReview(row, data)) };
  }
  await requireProduct(id);
  const { rows: [result] } = await pool.query(`
    WITH listing AS (
      SELECT ${reviewFields}, p.full_name AS author, p.reviewer_id AS "reviewerId", (${verified}) AS "verifiedPurchase"
      FROM public.product_reviews r JOIN public.profiles p ON p.id=r.user_id
      WHERE r.product_id=$1 ORDER BY r.created_at DESC,r.id DESC LIMIT $2 OFFSET $3
    )
    SELECT coalesce((SELECT json_agg(listing ORDER BY "createdAt" DESC,id DESC) FROM listing),'[]') AS reviews,
      coalesce((SELECT json_agg(grouped) FROM (
        SELECT rating,count(*)::int AS count FROM public.product_reviews WHERE product_id=$1 GROUP BY rating
      ) grouped),'[]') AS counts`, [id, limit, offset]);
  return { ...summarize(result.counts), page, limit, reviews: result.reviews.map(row => ({ ...row, author: nameFor(row.author) })) };
}

async function mine(product, userId) {
  const id = v.id(product, 'product');
  if (!pool) {
    const data = demoProduct(id);
    const row = data.productReviews?.find(item => item.productId === id);
    return { review: row ? publicDemoReview(row, data) : null };
  }
  await requireProduct(id);
  const { rows } = await pool.query(`SELECT ${reviewFields} FROM public.product_reviews r
    WHERE r.product_id=$1 AND r.user_id=$2`, [id, userId]);
  return { review: rows[0] || null };
}

async function save(product, userId, body) {
  const id = v.id(product, 'product');
  const review = reviewInput(body);
  if (!pool) {
    const data = structuredClone(demoProduct(id));
    const existing = data.productReviews?.find(row => row.productId === id);
    if (existing && ['rating', 'title', 'body'].every(key => existing[key] === review[key])) {
      return { review: publicDemoReview(existing, data) };
    }
    const now = new Date().toISOString();
    const row = { id: existing?.id || randomUUID(), productId: id, ...review,
      createdAt: existing?.createdAt || now, editedAt: existing ? now : null };
    data.productReviews = [...(data.productReviews || []).filter(item => item.productId !== id), row];
    demo.save(data);
    return { review: publicDemoReview(row, data) };
  }
  await requireProduct(id);
  const { rows: [saved] } = await pool.query(`INSERT INTO public.product_reviews AS r (product_id,user_id,rating,title,body)
    VALUES ($1,$2,$3,$4,$5)
    ON CONFLICT (product_id,user_id) DO UPDATE SET rating=excluded.rating,title=excluded.title,body=excluded.body,
      edited_at=CASE WHEN (r.rating,r.title,r.body) IS DISTINCT FROM (excluded.rating,excluded.title,excluded.body)
        THEN now() ELSE r.edited_at END
    RETURNING ${reviewFields}`, [id, userId, review.rating, review.title, review.body]);
  return { review: saved };
}

async function remove(product, userId) {
  const id = v.id(product, 'product');
  if (!pool) {
    const data = demoProduct(id);
    demo.save({ ...data, productReviews: (data.productReviews || []).filter(row => row.productId !== id) });
  } else {
    await pool.query('DELETE FROM public.product_reviews WHERE product_id=$1 AND user_id=$2', [id, userId]);
  }
  return {};
}

async function report(product, review, reporter, body) {
  const reason = v.choice(body.reason, ['Spam', 'Abuse', 'Private information', 'Other harmful content'], 'report reason');
  const result = await pool.query(`INSERT INTO public.review_reports(review_id, reporter_id, reason)
    SELECT id, $3, $4 FROM public.product_reviews WHERE product_id=$1 AND id::text=$2 AND user_id<>$3
    ON CONFLICT (review_id, reporter_id) DO UPDATE SET reason=excluded.reason`,
  [v.id(product, 'product'), v.id(review, 'review'), reporter, reason]);
  if (!result.rowCount) throw new v.MarketError('This review cannot be reported.', 404);
  return {};
}

async function moderationList(product, query) {
  const id = v.id(product, 'product');
  const { page, limit } = v.pagination(query);
  const { rows } = await pool.query(`SELECT r.id, r.rating, r.title, r.body, r.created_at AS "createdAt",
      count(f.review_id)::int AS reports, array_agg(DISTINCT f.reason) FILTER (WHERE f.reason IS NOT NULL) AS reasons
    FROM public.product_reviews r LEFT JOIN public.review_reports f ON f.review_id=r.id
    WHERE r.product_id=$1 GROUP BY r.id ORDER BY reports DESC,r.created_at DESC,r.id DESC LIMIT $2 OFFSET $3`,
  [id, limit + 1, (page - 1) * limit]);
  return { reviews: rows.slice(0, limit), hasMore: rows.length > limit };
}

function moderate(actor, product, review, body) {
  const productId = v.id(product, 'product');
  const reviewId = v.id(review, 'review');
  const reason = v.string(body.reason, 'moderation reason', 240, true);
  return transaction(async client => {
    const result = await client.query('DELETE FROM public.product_reviews WHERE product_id=$1 AND id::text=$2', [productId, reviewId]);
    if (result.rowCount) await audit(client, actor, 'product review', reviewId, 'removed', { productId, reason });
    return {};
  });
}

module.exports = { list, mine, save, remove, report, moderationList, moderate };
