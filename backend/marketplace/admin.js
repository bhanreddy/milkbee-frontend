const { pool } = require('../config/supabase');
const { makeId } = require('../data/rules');
const { readProducts, activeCategory, effectivePublication, status } = require('./catalog');
const { transaction, audit } = require('./transaction');
const v = require('./validation');

const required = (value, field, max) => v.string(value, field, max, true);
const count = (value, field, min = 0) => v.number(value, field, { min });
const price = (value, field) => v.number(value, field, { min: .01, max: 1000000, decimals: 2 });
const revision = value => count(value, 'revision', 1);
const conflict = () => new v.MarketError('This record changed. Reload it before saving again.', 409);

function validateClaims(name, details, publication) {
  const claims = [name,details.teaser,details.description,details.attributes,details.highlights,
    details.badge,...(details.tags || [])].join(' ');
  if (/\b(?:safe for diabet(?:es|ics)|controls? blood sugar|treats? diabetes)\b/i.test(claims)) {
    throw new v.MarketError('Remove medical claims from the product listing.', 400, 'description');
  }
  if (['coming_soon','published'].includes(publication)
      && /\b(?:organic|low[- ](?:glycemic|gi))\b/i.test(claims) && !details.evidenceUrl) {
    throw new v.MarketError('Add a product-specific reference for organic or glycemic claims.', 400, 'evidence URL');
  }
}

function variantInput(raw) {
  v.object(raw, 'variant');
  const amount = price(raw.price, 'selling price');
  return {
    id: raw.id ? v.id(raw.id, 'variant') : null,
    revision: raw.id ? revision(raw.revision) : null,
    sku: v.id(raw.sku, 'SKU').toUpperCase(),
    label: required(raw.label, 'pack label', 80),
    unit: v.choice(raw.unit ?? 'pack', ['g','kg','ml','l','piece','pack','custom'], 'unit'),
    packSize: v.number(raw.packSize ?? 1, 'pack size', { min: .001, max: 100000, decimals: 3 }),
    price: amount,
    mrp: v.optionalNumber(raw.mrp, 'MRP', { min: amount, max: 1000000, decimals: 2 }),
    taxRate: v.number(raw.taxRate ?? 0, 'tax rate', { max: 100, decimals: 2 }),
    purchaseLimit: v.optionalNumber(raw.purchaseLimit, 'purchase limit', { min: 1, max: 999 }),
    subscriptionEligible: v.flag(raw.subscriptionEligible, 'subscription eligibility'),
    stock: count(raw.stock ?? 0, 'stock'),
    threshold: count(raw.threshold ?? 5, 'low-stock threshold'),
    override: raw.override ? v.choice(raw.override, v.stockStates, 'availability override') : null,
    showStock: v.flag(raw.showStock, 'stock display'),
    active: v.flag(raw.active, 'active variant', true)
  };
}

function productInput(body) {
  v.object(body, 'product');
  const publication = v.choice(body.publication ?? 'draft', v.publicationStates, 'publication state');
  const name = required(body.name, 'product name', 120);
  const category = body.categoryId ? v.id(body.categoryId, 'category') : null;
  if (publication !== 'draft' && !category) throw new v.MarketError('Choose a category before publishing or announcing.', 400, 'category');

  return {
    name, category, publication,
    revision: body.revision,
    legacyMilk: v.flag(body.legacyMilk, 'milk bookings'),
    legacyPrice: body.legacyPrice,
    trialPrice: body.trialPrice === undefined ? undefined
      : v.optionalNumber(body.trialPrice, 'trial price per litre', { max: 1000000, decimals: 2 }),
    source: v.string(body.source, 'source', 160),
    launchAt: v.moment(body.launchAt, 'launch date'),
    restockDate: v.date(body.restockDate, 'restock date'),
    priority: v.number(body.priority ?? 0, 'priority', { min: -10000, max: 10000 }),
    notifyEnabled: v.flag(body.notifyEnabled, 'Notify Me', true),
    featured: v.flag(body.featured, 'featured product'),
    homepage: v.flag(body.homepage, 'homepage placement', true),
    images: v.list(body.images ?? [], 'images', 8).map(value => v.photo(value)).filter(Boolean),
    variants: v.list(body.variants ?? [], 'variants', 24).map(variantInput),
    details: {
      teaser: v.string(body.teaser, 'teaser', 220),
      description: v.string(body.description, 'description', 6000),
      attributes: v.string(body.attributes, 'attributes', 1000),
      nutrition: v.string(body.nutrition, 'verified ingredients or nutrition', 2000),
      evidenceUrl: v.photo(body.evidenceUrl, 'evidence URL'),
      highlights: v.string(body.highlights, 'highlights', 600),
      seasonal: v.string(body.seasonal, 'seasonal label', 40),
      badge: v.string(body.badge, 'promotional badge', 40),
      tags: v.list(body.tags ?? [], 'tags', 12).map(value => required(value, 'tag', 36)),
      relatedIds: [...new Set(v.list(body.relatedIds ?? [], 'related products', 10).map(value => v.id(value, 'related product')))]
    }
  };
}

async function saveProduct(actor, raw, productId) {
  const item = productInput(raw);
  const id = productId ? v.id(productId, 'product') : makeId('prod');
  if (new Set(item.variants.map(row => row.sku)).size !== item.variants.length
      || new Set(item.variants.filter(row => row.id).map(row => row.id)).size !== item.variants.filter(row => row.id).length) {
    throw new v.MarketError('Each variant must have a distinct SKU.', 400, 'SKU');
  }
  await transaction(async client => {
    const previous = productId ? (await client.query('SELECT * FROM public.products WHERE id=$1 FOR UPDATE', [id])).rows[0] : null;
    if (productId && !previous) throw new v.MarketError('Product not found.', 404);
    if (previous && previous.revision !== revision(item.revision)) throw conflict();
    const legacyMilk = previous?.legacy_milk ?? item.legacyMilk;
    if (item.category) {
      const exists = await client.query('SELECT 1 FROM public.categories WHERE id=$1', [item.category]);
      if (!exists.rowCount) throw new v.MarketError('That category no longer exists.', 400, 'category');
    }
    const existing = new Map((await client.query('SELECT * FROM public.product_variants WHERE product_id=$1', [id]))
      .rows.map(row => [row.id, row]));
    if (previous && [...existing.keys()].some(key => !item.variants.some(row => row.id === key))) {
      throw new v.MarketError('Reload the product. Disable variants to retire them.', 409, 'variants');
    }
    if (item.publication === 'published' && !legacyMilk && !item.variants.some(variant => variant.active)) {
      throw new v.MarketError('Add an active variant before publishing.', 400, 'variants');
    }
    validateClaims(item.name,item.details,item.publication);
    if (item.details.relatedIds.includes(id)) throw new v.MarketError('Choose other products as recommendations.', 400, 'related products');
    if (item.details.relatedIds.length) {
      const related = await client.query('SELECT id FROM public.products WHERE id=ANY($1)', [item.details.relatedIds]);
      if (related.rowCount !== item.details.relatedIds.length) throw new v.MarketError('A recommended product was not found.', 400, 'related products');
    }
    const basePrice = legacyMilk
      ? price(item.legacyPrice ?? previous?.price, 'milk price per litre')
      : Math.min(...item.variants.map(row => row.price), ...(item.variants.length ? [] : [0]));
    const details = legacyMilk ? { ...item.details, trialPrice: item.trialPrice === undefined
      ? previous?.details.trialPrice ?? null : item.trialPrice } : item.details;
    await client.query(`INSERT INTO public.products (id,name,short_name,price,img_url,category_id,publication_state,
        launch_at,restock_date,source_name,details,featured,homepage,notify_enabled,priority,legacy_milk,updated_at)
      VALUES ($1,$2,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,now())
      ON CONFLICT (id) DO UPDATE SET name=excluded.name,short_name=excluded.short_name,price=excluded.price,
        img_url=excluded.img_url,category_id=excluded.category_id,publication_state=excluded.publication_state,
        launch_at=excluded.launch_at,restock_date=excluded.restock_date,source_name=excluded.source_name,
        details=excluded.details,featured=excluded.featured,homepage=excluded.homepage,notify_enabled=excluded.notify_enabled,
        priority=excluded.priority,updated_at=now(),revision=products.revision+1`,
    [id,item.name,basePrice,item.images[0] || null,item.category,item.publication,item.launchAt,item.restockDate,
      item.source || null,details,item.featured,item.homepage,item.notifyEnabled,item.priority,legacyMilk]);

    await client.query('DELETE FROM public.product_images WHERE product_id=$1', [id]);
    for (const [position, image] of item.images.entries()) {
      await client.query('INSERT INTO public.product_images (product_id,position,url) VALUES ($1,$2,$3)', [id,position,image]);
    }

    for (const variant of item.variants) {
      const old = variant.id && existing.get(variant.id);
      if (variant.id && (!old || old.revision !== variant.revision)) throw conflict();
      const variantId = variant.id || makeId('sku');
      await client.query(`INSERT INTO public.product_variants
        (id,product_id,sku,label,unit,pack_size,price,mrp,tax_rate,purchase_limit,subscription_eligible,
          stock,low_stock_threshold,availability_override,show_stock,active)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
        ON CONFLICT (id) DO UPDATE SET sku=excluded.sku,label=excluded.label,unit=excluded.unit,pack_size=excluded.pack_size,
          price=excluded.price,mrp=excluded.mrp,tax_rate=excluded.tax_rate,purchase_limit=excluded.purchase_limit,
          subscription_eligible=excluded.subscription_eligible, stock=excluded.stock, low_stock_threshold=excluded.low_stock_threshold,
          availability_override=excluded.availability_override,show_stock=excluded.show_stock,active=excluded.active,
          revision=product_variants.revision+1,updated_at=now()`,
      [variantId,id,variant.sku,variant.label,variant.unit,variant.packSize,variant.price,variant.mrp,variant.taxRate,
        variant.purchaseLimit,variant.subscriptionEligible,variant.stock,variant.threshold,variant.override,variant.showStock,variant.active]);
      const delta = variant.stock - (old?.stock ?? 0);
      if (delta) await logStock(client, actor, variantId, delta, variant.stock, 'Product editor');
      if ((old?.availability_override ?? null) !== variant.override) {
        await audit(client, actor, 'variant', variantId, 'availability_override', { previous: old?.availability_override ?? null, override: variant.override });
      }
    }
    await audit(client, actor, 'product', id, previous ? 'updated' : 'created',
      { from: previous?.publication_state || null, publication: item.publication, launchAt: item.launchAt });
  });
  return (await readProducts({ id }, { admin: true })).products[0];
}

async function logStock(client, actor, id, delta, stock, reason) {
  await client.query(`INSERT INTO public.inventory_adjustments (variant_id,actor_id,delta,stock_after,reason)
    VALUES ($1,$2,$3,$4,$5)`, [id, actor, delta, stock, reason]);
}

async function adjustInventory(actor, raw) {
  const adjustments = v.list(raw.items, 'adjustments', 50);
  if (!adjustments.length) throw new v.MarketError('Select at least one variant.');
  const reason = required(raw.reason, 'adjustment reason', 240);
  return transaction(async client => {
    const results = [];
    const used = new Set();
    for (const input of adjustments) {
      const id = v.id(input.id, 'variant');
      if (used.has(id)) throw new v.MarketError('Each variant can be adjusted once per update.');
      used.add(id);
      const previous = (await client.query('SELECT * FROM public.product_variants WHERE id=$1 FOR UPDATE', [id])).rows[0];
      if (!previous || previous.revision !== revision(input.revision)) throw conflict();
      const stock = input.stock === undefined
        ? previous.stock + v.number(input.delta ?? 0, 'adjustment', { min: -100000000 })
        : count(input.stock, 'stock');
      if (stock < 0 || stock > 100000000) throw new v.MarketError(`The adjustment would put SKU ${previous.sku} outside its stock bounds.`);
      const override = input.override === undefined ? previous.availability_override
        : input.override ? v.choice(input.override, v.stockStates, 'availability override') : null;
      const updated = (await client.query(`UPDATE public.product_variants SET stock=$2,availability_override=$3,
        revision=revision+1,updated_at=now() WHERE id=$1 RETURNING id,sku,stock,revision`,
      [id,stock,override])).rows[0];
      if (stock !== previous.stock) await logStock(client, actor, id, stock - previous.stock, stock, reason);
      if (override !== previous.availability_override) {
        await audit(client, actor, 'variant', id, 'availability_override', { previous: previous.availability_override, override, reason });
      }
      await client.query('UPDATE public.products SET updated_at=now() WHERE id=$1', [previous.product_id]);
      results.push(updated);
    }
    return results;
  });
}

async function updatePublication(actor, raw) {
  const items = v.list(raw.items, 'products', 50);
  const publication = v.choice(raw.publication, v.publicationStates, 'publication state');
  const launchAt = v.moment(raw.launchAt, 'launch date');
  if (!items.length) throw new v.MarketError('Select at least one product.');
  return transaction(async client => {
    for (const item of items) {
      const id = v.id(item.id, 'product');
      const previous = (await client.query(`SELECT p.id,p.revision,p.publication_state,p.category_id,p.legacy_milk,p.name,p.details,
        EXISTS (SELECT 1 FROM public.product_variants pv WHERE pv.product_id=p.id AND pv.active) AS has_variant
        FROM public.products p WHERE p.id=$1 FOR UPDATE`, [id])).rows[0];
      if (!previous || previous.revision !== revision(item.revision)) throw conflict();
      if (['published', 'coming_soon'].includes(publication) && !previous.category_id) {
        throw new v.MarketError('Choose a category for each selected product first.');
      }
      if (['published','coming_soon'].includes(publication)) validateClaims(previous.name,previous.details,publication);
      if (publication === 'published' && !previous.legacy_milk && !previous.has_variant) {
        throw new v.MarketError('Add an active variant to each selected product first.');
      }
      await client.query(`UPDATE public.products SET publication_state=$2,launch_at=$3,revision=revision+1,
        updated_at=now() WHERE id=$1`, [id, publication, launchAt]);
      await audit(client, actor, 'product', id, 'publication', { from: previous.publication_state, publication, launchAt });
    }
    return items.length;
  });
}

async function duplicate(actor, source) {
  const original = (await readProducts({ id: v.id(source, 'product') }, { admin: true })).products[0];
  if (!original) throw new v.MarketError('Product not found.', 404);
  const suffix = makeId('copy').slice(-8).toUpperCase();
  return saveProduct(actor, {
    ...original, name: original.name.slice(0, 110) + ' (copy)', publication: 'draft', launchAt: null, restockDate: null,
    featured: false, variants: original.variants.map(variant => ({
      ...variant, id: null, sku: variant.sku.slice(0, 90) + '-' + suffix, stock: 0, override: null, subscriptionEligible: false
    }))
  });
}

async function saveCategory(actor, raw, categoryId) {
  const id = categoryId ? v.id(categoryId, 'category') : makeId('cat');
  const name = required(raw.name, 'category name', 100);
  const nameTe = v.string(raw.nameTe, 'Telugu category name', 100);
  const parent = raw.parentId ? v.id(raw.parentId, 'parent category') : null;
  const image = v.photo(raw.image);
  const priority = v.number(raw.priority ?? 0, 'priority', {min: -10000, max: 10000});
  const active = v.flag(raw.active, 'category visibility', true);
  return transaction(async client => {
    if (categoryId) {
      const previous = (await client.query('SELECT revision FROM public.categories WHERE id=$1', [id])).rows[0];
      if (!previous || previous.revision !== revision(raw.revision)) throw conflict();
    }
    if (parent) {
      const links = await client.query(`SELECT parent_id,(SELECT count(*)::int FROM public.categories WHERE parent_id=$2) AS children
        FROM public.categories WHERE id=$1`, [parent,id]);
      if (parent === id || !links.rowCount || links.rows[0].parent_id || links.rows[0].children > 0) {
        throw new v.MarketError('Choose a top-level parent and move any child categories first.', 400, 'parent category');
      }
    }
    const { rows: [category] } = await client.query(`INSERT INTO public.categories (id,name,name_te,parent_id,image_url,priority,active)
      VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (id) DO UPDATE SET name=excluded.name,name_te=excluded.name_te,
      parent_id=excluded.parent_id,image_url=excluded.image_url,priority=excluded.priority,active=excluded.active,
      revision=categories.revision+1 RETURNING id,name,revision`, [id,name,nameTe || null,parent,image,priority,active]);
    await audit(client, actor, 'category', id, categoryId ? 'updated' : 'created', { name, active });
    return category;
  });
}

async function saveBanner(actor, raw, bannerId) {
  const id = bannerId ? v.id(bannerId, 'banner') : makeId('banner');
  const title = required(raw.title, 'banner title', 130);
  const subtitle = v.string(raw.subtitle, 'banner subtitle', 250);
  const cta = required(raw.cta, 'call to action', 50);
  const theme = v.choice(raw.theme ?? 'midnight', ['midnight','oat','orchard'], 'theme');
  const destination = v.choice(raw.destination ?? 'all', ['all','upcoming','product','category'], 'destination');
  const product = destination === 'product' ? v.id(raw.productId, 'destination product') : null;
  const category = destination === 'category' ? v.id(raw.categoryId, 'destination category') : null;
  const desktop = v.photo(raw.desktopImage, 'desktop image');
  const mobile = v.photo(raw.mobileImage, 'mobile image');
  const start = v.moment(raw.startAt, 'start date');
  const end = v.moment(raw.endAt, 'end date');
  const launch = v.moment(raw.bannerLaunchAt, 'promoted launch date');
  if (start && end && start >= end) throw new v.MarketError('The end date must be after the start date.', 400, 'end date');
  const priority = v.number(raw.priority ?? 0, 'priority', {min: -10000, max: 10000});
  const archived = v.flag(raw.archived, 'archive');
  const active = !archived && v.flag(raw.active, 'visibility');
  return transaction(async client => {
    if (bannerId) {
      const previous = (await client.query('SELECT revision FROM public.promotional_banners WHERE id=$1', [id])).rows[0];
      if (!previous || previous.revision !== revision(raw.revision)) throw conflict();
    }
    const { rows: [banner] } = await client.query(`INSERT INTO public.promotional_banners
      (id,title,subtitle,cta,theme,destination,product_id,category_id,desktop_image,mobile_image,start_at,end_at,priority,active,archived,launch_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
      ON CONFLICT (id) DO UPDATE SET title=excluded.title,subtitle=excluded.subtitle,cta=excluded.cta,
        theme=excluded.theme,destination=excluded.destination,product_id=excluded.product_id,category_id=excluded.category_id,
        desktop_image=excluded.desktop_image,mobile_image=excluded.mobile_image,start_at=excluded.start_at,end_at=excluded.end_at,
        priority=excluded.priority,active=excluded.active,archived=excluded.archived,launch_at=excluded.launch_at,
        revision=promotional_banners.revision+1
      RETURNING id,title,revision`, [id,title,subtitle,cta,theme,destination,product,category,desktop,mobile,start,end,priority,active,archived,launch]);
    await audit(client, actor, 'banner', id, bannerId ? 'updated' : 'created', { title, active, archived, priority });
    return banner;
  });
}

async function interest(id) {
  const { rows } = await pool.query(`SELECT n.variant_id AS "variantId",pv.label,
    count(*) FILTER (WHERE n.active)::int AS waiting
    FROM public.product_notification_subscriptions n LEFT JOIN public.product_variants pv ON pv.id=n.variant_id
    WHERE n.product_id=$1 GROUP BY n.variant_id,pv.label ORDER BY n.variant_id NULLS FIRST`, [v.id(id, 'product')]);
  const inbox = await pool.query(`SELECT kind,count(*)::int AS created, count(read_at)::int AS read
    FROM public.market_inbox WHERE product_id=$1 GROUP BY kind ORDER BY kind`, [id]);
  return { interest: rows, delivery: inbox.rows };
}

async function notify(actor, productId, raw) {
  const id = v.id(productId, 'product');
  const variant = raw.variantId ? v.id(raw.variantId, 'variant') : null;
  const kind = v.choice(raw.kind, ['launch','restock'], 'notification type');
  return transaction(async client => {
    const { rows: [product] } = await client.query(`SELECT p.name,p.notify_enabled,pv.label
      FROM public.products p JOIN public.categories c ON c.id=p.category_id
      LEFT JOIN public.categories parent ON parent.id=c.parent_id
      JOIN public.product_variants pv ON pv.product_id=p.id AND ($2::text IS NULL OR pv.id=$2)
      WHERE p.id=$1 AND ${activeCategory} AND ${status(effectivePublication)} IN ('available','limited_stock')
      ORDER BY pv.id LIMIT 1`, [id,variant]);
    if (!product?.notify_enabled) throw new v.MarketError('Publish a stocked variant and enable Notify Me before notifying customers.', 409);
    const title = variant ? product.name + ' · ' + product.label + ' is available' : product.name + ' is available';
    // Product-wide recipients are notified only if this specific variant or any product variant can be ordered.
    const result = await client.query(`WITH recipients AS (
      UPDATE public.product_notification_subscriptions n SET active=false
      WHERE active AND product_id=$1 AND (
        ($2::text IS NOT NULL AND (variant_id IS NULL OR variant_id=$2))
        OR ($2::text IS NULL AND (variant_id IS NULL OR EXISTS (
          SELECT 1 FROM public.product_variants pv
          WHERE pv.id=n.variant_id AND ${status("'published'")} IN ('available','limited_stock')
        )))
      ) RETURNING user_id,variant_id
    ) INSERT INTO public.market_inbox (user_id,product_id,variant_id,kind,title)
      SELECT user_id,$1,$2,$3,$4 FROM recipients GROUP BY user_id`, [id,variant,kind,title]);
    await audit(client, actor, 'product', id, 'notify_' + kind, { variant, inboxEntries: result.rowCount });
    return result.rowCount;
  });
}

async function history(id) {
  const { rows } = await pool.query(`SELECT a.action,a.entity,a.entity_id AS "entityId",a.details,a.created_at AS "createdAt"
    FROM public.market_audit_log a
    WHERE (a.entity='product' AND a.entity_id=$1) OR (a.entity='variant' AND EXISTS (
      SELECT 1 FROM public.product_variants pv WHERE pv.product_id=$1 AND pv.id=a.entity_id))
    UNION ALL
    SELECT ia.reason,'stock',ia.variant_id,jsonb_build_object('delta',ia.delta,'stock',ia.stock_after),ia.created_at
    FROM public.inventory_adjustments ia JOIN public.product_variants pv ON pv.id=ia.variant_id WHERE pv.product_id=$1
    ORDER BY "createdAt" DESC LIMIT 30`, [v.id(id, 'product')]);
  return rows;
}

module.exports = { saveProduct, saveCategory, saveBanner, adjustInventory, updatePublication, duplicate, interest, notify, history };
