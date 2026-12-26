const { pool } = require('../config/supabase');
const v = require('./validation');
const { withMilkPhoto } = require('../controllers/productsController');

const activeCategory = '(c.active AND (c.parent_id IS NULL OR parent.active))';
const effectivePublication = 'public.market_publication(p.publication_state, p.launch_at, now())';
const status = (publication, alias = 'pv') => `public.market_variant_availability(${publication}, ${alias}.active,
  ${alias}.stock, ${alias}.low_stock_threshold, ${alias}.availability_override)`;
const variantStatus = status('p.effective');

const examined = `
  SELECT p.*,
    CASE WHEN p.effective IN ('draft','archived','coming_soon') THEN p.effective
      WHEN p.legacy_milk AND variants.variant_count=0 THEN 'available'
      WHEN variants.has_available THEN 'available'
      WHEN variants.has_limited THEN 'limited_stock'
      ELSE 'sold_out'
    END AS status,
    variants.variant_count, variants.total_stock,
    CASE WHEN p.legacy_milk AND variants.variant_count=0 THEN p.price ELSE variants.starting_price END AS starting_price,
    ((variants.variant_count = 0 AND NOT p.legacy_milk) OR NOT EXISTS (
      SELECT 1 FROM public.product_images pi WHERE pi.product_id=p.id
    ) AND p.img_url IS NULL OR p.category_id IS NULL OR
      (p.effective = 'published' AND variants.variant_count > 0 AND NOT variants.has_available AND NOT variants.has_limited)) AS attention
  FROM base p
  CROSS JOIN LATERAL (
    SELECT count(*)::int AS variant_count, coalesce(sum(pv.stock),0)::int AS total_stock,
      min(pv.price) FILTER (WHERE p.effective <> 'published' OR ${variantStatus} IN ('available','limited_stock')) AS starting_price,
      coalesce(bool_or(${variantStatus} = 'available'),false) AS has_available,
      coalesce(bool_or(${variantStatus} = 'limited_stock'),false) AS has_limited
    FROM public.product_variants pv WHERE pv.product_id=p.id AND pv.active
  ) variants`;

function publicVariant(row) {
  return {
    id: row.id, sku: row.sku, label: row.label, unit: row.unit, packSize: Number(row.pack_size),
    price: Number(row.price), mrp: row.mrp == null ? null : Number(row.mrp), status: row.status,
    purchaseLimit: row.purchase_limit, stock: row.show_stock && ['available','limited_stock','sold_out'].includes(row.status) ? row.stock : null
  };
}

function formatted(row, admin) {
  const fallbackImage = row.legacy_milk ? withMilkPhoto({ id: row.id, img: row.img_url }).img : row.img_url;
  const base = {
    id: row.id, name: row.name, shortName: row.short_name, categoryId: row.category_id, categoryName: row.category_name,
    categoryNameTe: row.category_name_te, parentId: row.parent_id,
    teaser: row.details.teaser || (row.legacy_milk ? row.tagline : '') || '',
    description: row.details.description || (row.legacy_milk ? row.notes : '') || '',
    source: row.source_name,
    attributes: row.details.attributes || '',
    nutrition: row.details.nutrition || (row.legacy_milk ? 'Raw milk. Keep refrigerated and boil before drinking.' : ''),
    evidenceUrl: row.details.evidenceUrl || null,
    tags: row.details.tags || [],
    highlights: row.details.highlights || (row.legacy_milk && row.fat ? row.fat + ' milk fat' : ''),
    seasonal: row.details.seasonal || '',
    badge: row.details.badge || row.badge || '',
    relatedIds: row.details.relatedIds || [],
    image: row.images[0] || fallbackImage,
    images: row.images.length ? row.images : fallbackImage ? [fallbackImage] : [],
    status: row.status, launchAt: row.launch_at, restockDate: row.restock_date,
    legacyMilk: row.legacy_milk, featured: row.featured, homepage: row.homepage, priority: row.priority,
    notifyEnabled: row.notify_enabled, startingPrice: row.starting_price == null ? null : Number(row.starting_price),
    reviewCount: row.review_count || 0,
    reviewAverage: row.review_average == null ? null : Number(row.review_average),
    variants: row.variants.map(item => admin ? {
      ...publicVariant(item), stock: item.stock, active: item.active, threshold: item.low_stock_threshold,
      showStock: item.show_stock, override: item.availability_override, subscriptionEligible: item.subscription_eligible,
      taxRate: Number(item.tax_rate), revision: item.revision
    } : publicVariant(item))
  };
  return admin ? {
    ...base, publication: row.publication_state, revision: row.revision, updatedAt: row.updated_at,
    legacyPrice: row.legacy_milk ? Number(row.price) : null, trialPrice: row.details.trialPrice ?? null, stock: row.total_stock,
    variantCount: row.variant_count, attention: row.attention
  } : base;
}

const reviewStats = `CROSS JOIN LATERAL (
  SELECT count(*)::int AS review_count, round(avg(pr.rating),1) AS review_average
  FROM public.product_reviews pr WHERE pr.product_id=p.id
) r`;

async function readProducts(query = {}, { admin = false, connection = pool } = {}) {
  const { page, limit } = v.pagination(query);
  const term = v.string(query.q, 'search query', 100);
  const category = query.category ? v.id(query.category, 'category') : null;
  const product = query.id ? v.id(query.id, 'product') : null;
  const type = v.choice(query.type || 'all', ['all','milk','pantry'], 'product type');
  const filter = v.choice(query.status || 'all',
    admin ? ['all','available','limited_stock','sold_out','coming_soon','draft','archived','attention']
      : ['all','available','limited_stock','sold_out','coming_soon','in_stock'],
    'status');
  const sort = v.choice(query.sort || (admin ? 'updated' : 'featured'), ['featured','updated','name','stock','price','price_desc','rating'], 'sort order');
  const byRating = sort === 'rating';
  const ordering = {
    featured: 'p.featured DESC,p.priority DESC,p.name,p.id',
    updated: 'p.updated_at DESC,p.id',
    name: 'lower(p.name),p.id',
    stock: 'p.total_stock,p.name,p.id',
    price: 'p.starting_price NULLS LAST,p.name,p.id',
    price_desc: 'p.starting_price DESC NULLS LAST,p.name,p.id',
    rating: 'review_average DESC NULLS LAST,review_count DESC,p.name,p.id'
  }[sort];

  const { rows: [result] } = await connection.query(`
    WITH base AS (
      SELECT p.*, c.name AS category_name,c.name_te AS category_name_te,c.parent_id,${effectivePublication} AS effective
      FROM public.products p
      LEFT JOIN public.categories c ON c.id=p.category_id
      LEFT JOIN public.categories parent ON parent.id=c.parent_id
      WHERE ($1 OR (${activeCategory} AND ${effectivePublication} IN ('published','coming_soon')))
        AND NOT EXISTS (
          SELECT 1 FROM regexp_split_to_table(lower($2::text), '[[:space:]]+') AS search(word)
          WHERE search.word <> '' AND strpos(lower(concat_ws(' ',p.name,p.short_name,c.name,c.name_te,p.notes,
            p.details->>'tags',p.details->>'teaser',p.details->>'description')),search.word)=0
            AND NOT EXISTS (
              SELECT 1 FROM public.product_variants pv WHERE pv.product_id=p.id AND ($1 OR pv.active)
              AND strpos(lower(pv.sku),search.word)>0
            )
        )
        AND ($3::text IS NULL OR c.id=$3 OR c.parent_id=$3)
        AND ($4::text IS NULL OR p.id=$4)
        AND (NOT $8 OR p.homepage)
        AND (NOT $9 OR p.featured)
        AND ($10 = 'all' OR p.legacy_milk = ($10 = 'milk'))
    ), examined AS (${examined}), filtered AS (
      SELECT * FROM examined
      WHERE $5 = 'all' OR status=$5
        OR ($5 = 'attention' AND attention)
        OR ($5 = 'in_stock' AND status IN ('available','limited_stock'))
    ), page_rows AS (
      SELECT p.*${byRating ? ', r.review_count, r.review_average' : ''}
      FROM filtered p ${byRating ? reviewStats : ''}
      ORDER BY ${ordering} LIMIT $6 OFFSET $7
    ), listing AS (
      SELECT p.*${byRating ? '' : ', r.review_count, r.review_average'},
        coalesce((SELECT json_agg(pi.url ORDER BY pi.position) FROM public.product_images pi WHERE pi.product_id=p.id),'[]') AS images,
        coalesce((SELECT json_agg(to_jsonb(pv) || jsonb_build_object('status', ${variantStatus}) ORDER BY pv.sku)
          FROM public.product_variants pv WHERE pv.product_id=p.id AND ($1 OR pv.active)),'[]') AS variants
      FROM page_rows p ${byRating ? '' : reviewStats}
      ORDER BY ${ordering}
    )
    SELECT coalesce((SELECT json_agg(item) FROM listing item),'[]') AS products,
      (SELECT count(*)::int FROM filtered) AS total,
      CASE WHEN $1 THEN (SELECT json_build_object(
        'all',count(*), 'available',count(*) FILTER (WHERE status='available'),
        'limited_stock',count(*) FILTER (WHERE status='limited_stock'), 'sold_out',count(*) FILTER (WHERE status='sold_out'),
        'coming_soon',count(*) FILTER (WHERE status='coming_soon'), 'draft',count(*) FILTER (WHERE status='draft'),
        'attention',count(*) FILTER (WHERE attention), 'archived',count(*) FILTER (WHERE status='archived')
      ) FROM examined) ELSE NULL END AS metrics
  `, [admin, term, category, product, filter, limit, (page - 1) * limit, query.homepage === 'true', query.featured === 'true', type]);
  return { products: result.products.map(row => formatted(row, admin)), total: result.total, page, limit, metrics: result.metrics };
}

async function categories(admin = false) {
  const { rows } = await pool.query(`SELECT c.id,c.name,c.name_te AS "nameTe",c.parent_id AS "parentId",
    c.image_url AS image,c.priority,c.active,c.revision
    FROM public.categories c LEFT JOIN public.categories parent ON parent.id=c.parent_id
    WHERE $1 OR ${activeCategory} ORDER BY c.priority DESC,c.name,c.id`, [admin]);
  return rows;
}

async function banners(admin = false) {
  const { rows } = await pool.query(`SELECT b.id,b.title,b.subtitle,b.desktop_image AS "desktopImage",
    b.mobile_image AS "mobileImage",b.theme,b.destination,b.product_id AS "productId",b.category_id AS "categoryId",
    b.cta,b.start_at AS "startAt",b.end_at AS "endAt",coalesce(b.launch_at,p.launch_at) AS "launchAt",
    b.launch_at AS "bannerLaunchAt",b.priority,b.active,b.archived,b.revision
    FROM public.promotional_banners b
    LEFT JOIN public.products p ON p.id=b.product_id
    LEFT JOIN public.categories c ON c.id=coalesce(b.category_id,p.category_id)
    LEFT JOIN public.categories parent ON parent.id=c.parent_id
    WHERE $1 OR (b.active AND NOT b.archived AND (b.start_at IS NULL OR b.start_at<=now())
      AND (b.end_at IS NULL OR b.end_at>now())
      AND (b.destination IN ('all','upcoming') OR ${activeCategory}
        AND (b.destination='category' OR ${effectivePublication} IN ('published','coming_soon'))))
    ORDER BY b.priority DESC,b.id`, [admin]);
  return rows;
}

async function productOptions() {
  const result = await pool.query("SELECT id,name FROM public.products WHERE publication_state<>'archived' ORDER BY lower(name),id");
  return result.rows;
}

module.exports = { readProducts, categories, banners, productOptions, activeCategory, effectivePublication, status };
