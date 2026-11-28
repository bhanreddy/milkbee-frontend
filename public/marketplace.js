'use strict';

const Market = (() => {
  const storageKey = 'daily-milk-market-basket';
  const names = { coming_soon: 'Coming soon', available: 'Available', limited_stock: 'Limited stock',
    sold_out: 'Sold out', draft: 'Draft', archived: 'Archived', hidden: 'Hidden' };
  let selectedVariant;
  let redeem = false;
  let pendingCheckout;
  let basketError;
  let quoting = false;
  let quoteVersion = 0;
  let reviewVersion = 0;
  const catalogFilters = ['q', 'category', 'type', 'status', 'page', 'sort'];

  function basket() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
      return Array.isArray(saved) ? saved.filter(row => typeof row.variantId === 'string' && Number.isInteger(row.quantity)
        && row.quantity > 0 && row.quantity <= 999).slice(0, 30) : [];
    } catch { return []; }
  }
  const count = () => basket().reduce((sum, row) => sum + row.quantity, 0);
  function saveBasket(items) {
    try { localStorage.setItem(storageKey, JSON.stringify(items)); }
    catch { throw new Error('Enable browser storage to keep items in your basket.'); }
  }

  const marketUrl = (values = {}) => 'market.html' + (Object.keys(values).length ? '?' + new URLSearchParams(values) : '');
  const productUrl = (id, variantId, from) => 'product.html?' + new URLSearchParams({
    id, ...(variantId && { variant: variantId }), ...(from && { from })
  });
  const productApi = id => '/shop/products/' + encodeURIComponent(id);
  const reviewsApi = id => productApi(id) + '/reviews';
  const pinKey = 'milkbee-delivery-pin';
  function deliveryPin() {
    try { return localStorage.getItem(pinKey) || ''; } catch { return ''; }
  }
  function updatePinLabels(pin) {
    document.querySelectorAll('[data-pin-label]').forEach(node => {
      node.textContent = pin || node.dataset.pinLabel || 'Delivery PIN';
    });
  }
  const listingRoute = product => {
    if (page === 'home') return files.home + '#market-card-' + product.id;
    if (productId) return localRoute(params.get('from'), [files.market, files.home]) || marketUrl();
    const filters = Object.fromEntries(catalogFilters.filter(key => params.has(key)).map(key => [key, params.get(key)]));
    return marketUrl(filters) + '#market-card-' + product.id;
  };
  function basketHref() {
    if (!['market', 'product'].includes(page)) return files.basket;
    const from = productId ? localRoute(params.get('from'), [files.market, files.home]) :
      params.get('view') === 'alerts' ? null : location.pathname + location.search;
    return from ? files.basket + '?' + new URLSearchParams({ from }) : files.basket;
  }
  const pill = value => `<span class="market-status market-${esc(value)}">${esc(names[value] || value)}</span>`;
  const canBuy = item => ['available','limited_stock'].includes(item?.status);
  const legacyOnly = product => product.legacyMilk && product.status !== 'coming_soon' && !product.variants.length;
  const launchDate = time => time ? new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata', day: 'numeric', month: 'long', year: 'numeric'
  }).format(new Date(time)) : '';
  const photo = (image, alt = '', cls = '') => safeImage(image)
    ? `<img src="${safeImage(image)}" alt="${esc(alt)}" class="${cls}" loading="lazy" decoding="async">` : icon('basket');
  const waiting = (id, variant) => state.marketData?.interests?.some(row => row.productId === id && row.variantId === (variant || null));

  function notifyButton(product, variant) {
    if (!product.notifyEnabled) return '';
    const active = waiting(product.id, variant?.id);
    const wants = variant?.status || product.status;
    if (active) return btn('shop-interest', '✓ You’re on the list · Opt out', 'quiet', `data-id="${esc(product.id)}" data-variant="${esc(variant?.id || '')}" data-active="false"`);
    if (!['coming_soon','sold_out'].includes(wants)) return '';
    return btn('shop-interest', wants === 'coming_soon' ? 'Notify me' : 'Notify when available', 'secondary',
      `data-id="${esc(product.id)}" data-variant="${esc(variant?.id || '')}" data-active="true"`);
  }

  function ratingChip(average, count) {
    return count ? `<span class="rating-chip" aria-label="${esc(average)} out of 5">${Number(average).toFixed(1)} <span aria-hidden="true">★</span></span>
      <span class="rating-count">${count} ${count === 1 ? 'review' : 'reviews'}</span>` : '';
  }

  function card(product) {
    const packs = product.variants.filter(canBuy);
    const first = [...packs].sort((a, b) => a.price - b.price)[0];
    const minimum = product.startingPrice ?? first?.price;
    const legacy = legacyOnly(product);
    const hasPrice = minimum != null && (legacy || canBuy(product));
    const href = productUrl(product.id, null, listingRoute(product));
    const action = legacy ? 'View milk' : packs.length > 1 ? 'Choose pack' : 'View product';
    const titleId = 'market-title-' + esc(product.id);
    const descriptionIds = [titleId + '-pack', hasPrice && titleId + '-price', product.reviewCount && titleId + '-rating']
      .filter(Boolean).join(' ');
    return `<article class="market-card" id="market-card-${esc(product.id)}" tabindex="-1">
      <a class="market-card-link" href="${esc(href)}" aria-labelledby="${titleId}" aria-describedby="${descriptionIds}">
        <div class="market-card-media${legacy ? ' market-card-milk' : ''}">
          ${photo(product.image)}${!legacy && product.status !== 'available' ? pill(product.status) : ''}
        </div>
        <div class="market-card-copy">
          <p class="market-meta">${esc(product.categoryName || '')}</p>
          <h3 id="${titleId}">${esc(product.name)}</h3>
          <p id="${titleId}-pack" class="market-pack">${esc(legacy ? '1 litre · Raw milk' : packs.length > 1 ? packs.length + ' pack sizes' : first?.label || product.variants[0]?.label || '')}</p>
          ${product.reviewCount ? `<div id="${titleId}-rating" class="market-rating">${ratingChip(product.reviewAverage, product.reviewCount)}</div>` : ''}
          ${product.launchAt && product.status === 'coming_soon' ? `<p class="market-date">Expected ${launchDate(product.launchAt)}</p>` : ''}
          <div class="market-card-actions">
            ${hasPrice ? `<div id="${titleId}-price" class="card-price">${packs.length > 1 ? '<small>From</small>' : ''}<strong>${money(minimum)}</strong>
              ${first?.mrp > minimum ? `<del>${money(first.mrp)}</del>` : ''}</div>` : ''}
            <span class="button secondary product-card-link" aria-hidden="true"><span>${action}</span>${icon('right')}</span>
          </div>
        </div>
      </a>
    </article>`;
  }

  function collection(products, { title, subtitle, href, label = 'View all', id = '' }) {
    if (!products?.length) return '';
    return `<section class="market-collection" ${id ? `id="${id}"` : ''}>
      <div class="section-heading"><div><h2>${title}</h2>${subtitle ? `<p>${subtitle}</p>` : ''}</div>
      ${href ? link(href, label) : ''}</div>
      <div class="market-grid">${products.map(card).join('')}</div>
    </section>`;
  }

  function categoryNav(categories = [], selected, filters = {}) {
    const top = categories.filter(item => !item.parentId);
    if (!top.length) return '';
    return `<nav class="category-rail" aria-label="Product categories">
      <a href="${esc(marketUrl(filters))}" ${!selected ? 'aria-current="page"' : ''}>All products</a>
      ${top.map(item => `<a href="${esc(marketUrl({ ...filters, category: item.id }))}" ${selected === item.id ? 'aria-current="page"' : ''}>
        ${item.image ? photo(item.image) : ''}<span>${esc(item.name)}${item.nameTe ? `<small lang="te">${esc(item.nameTe)}</small>` : ''}</span></a>`).join('')}
    </nav>`;
  }

  function bannerHref(banner) {
    if (banner.destination === 'product') return productUrl(banner.productId);
    if (banner.destination === 'category') return marketUrl({ category: banner.categoryId });
    return banner.destination === 'upcoming' ? marketUrl({ status:'coming_soon' }) : marketUrl();
  }

  function banner(banner, hero = false) {
    const desktop = safeImage(banner.desktopImage || banner.mobileImage);
    const mobile = safeImage(banner.mobileImage);
    const tag = hero ? 'h1' : 'h2';
    return `<section class="shop-banner shop-theme-${esc(banner.theme)} ${desktop ? 'shop-has-image' : ''}">
        <div class="shop-banner-copy"><${tag}>${esc(banner.title)}</${tag}>
          ${banner.subtitle ? `<p>${esc(banner.subtitle)}</p>` : ''}
          ${banner.launchAt && Date.parse(banner.launchAt) > Date.now() ? `<p>Expected ${launchDate(banner.launchAt)}</p>` : ''}
          ${link(bannerHref(banner), banner.cta, 'button primary')}
        </div>
        ${desktop ? `<picture>${mobile ? `<source media="(max-width: 700px)" srcset="${mobile}">` : ''}
          <img src="${desktop}" alt="" ${hero ? 'fetchpriority="high"' : 'loading="lazy"'}></picture>` : ''}
      </section>`;
  }

  function homeHero() {
    return `<section class="milkbee-hero" aria-labelledby="home-title">
      <div class="milkbee-hero-copy">
        <h1 id="home-title">Fresh from <span>the farm.</span></h1>
        <p>Shop farm milk, malai paneer and slow-churned ghee.</p>
        <div class="hero-actions">
          <a class="button primary" href="${marketUrl()}">Shop groceries</a>
          <a class="button secondary" href="${files.subscriptions}">Subscribe to milk</a>
        </div>
      </div>
      <div class="milkbee-hero-media">
        <img src="/assets/milkbee-hero-dairy.jpg"
          srcset="/assets/milkbee-hero-dairy-small.jpg 840w, /assets/milkbee-hero-dairy.jpg 1440w"
          sizes="(max-width: 680px) calc(100vw - 32px), (max-width: 1368px) 55vw, 704px"
          alt="" width="1440" height="960" fetchpriority="high">
      </div>
    </section>`;
  }

  const featuredCategories = [
    ['Fresh milk', 'తాజా పాలు', 'milk', 'milk-a2-cow.jpg'],
    ['Malai paneer', 'పనీర్', 'paneer', 'market-paneer.jpg'],
    ['Set curd', 'పెరుగు', 'curd', 'market-curd.jpg'],
    ['Desi ghee', 'నెయ్యి', 'ghee', 'market-ghee.jpg'],
    ['Forest honey', 'తేనె', 'honey', 'market-honey.jpg']
  ];

  function homeCategories() {
    return `<section class="home-categories" aria-labelledby="category-title"><div class="section-heading">
      <h2 id="category-title">Shop by category</h2>${link(marketUrl(), 'Shop all')}</div>
      <div class="category-cards">${featuredCategories.map(([name, telugu, query, image]) => {
        const category = state.marketData?.categories.some(item => item.id === query);
        const filters = query === 'milk' ? { type:'milk' } : category ? { category:query } : { q:query };
        return `<a href="${marketUrl(filters)}" class="category-card">
          ${photo('/assets/' + image)}<span><strong>${name}</strong><small lang="te">${telugu}</small></span></a>`;
      }).join('')}</div></section>`;
  }

  function homeCollections() {
    const data = state.marketData;
    if (state.loading) return `<section class="market-collection"><div class="section-heading"><h2>Fresh picks</h2></div>${loadingPanel('Loading products', 'loading-cards')}</section>`;
    if (!data) return `<section class="market-collection">${loadError()}</section>`;
    return `<div class="market-home-collections">
      ${collection(data.available, { title: 'Fresh picks', href: marketUrl({ status: 'in_stock' }), label: 'View all products' })}
      <section class="home-subscribe">
        ${photo('/assets/morning-milk.jpg')}
        <div><h2>Milk on your schedule</h2><p>Choose your milk and delivery days. Pause whenever you need a break.</p>
          <a class="button primary" href="${files.subscriptions}">Explore milk subscriptions</a></div>
      </section>
      ${collection(data.upcoming, { title: 'Coming to MilkBee', href: marketUrl({ status: 'coming_soon' }), id: 'coming-soon' })}
      ${collection(data.featured, { title: 'More from the farm', href: marketUrl() })}
      ${data.banners.map(item => banner(item)).join('')}
    </div>`;
  }

  async function load() {
    const interests = state.member && state.mode !== 'demo' && page !== 'basket'
      ? api('/shop/interest').then(data => data.interests).catch(() => []) : [];
    if (page === 'home') {
      const [categories, banners, upcoming, available, featured, interest] = await Promise.all([
        api('/shop/categories').catch(() => ({ categories: [] })), api('/shop/banners').catch(() => ({ banners: [] })),
        ...['status=coming_soon&limit=4', 'status=in_stock&limit=4', 'featured=true&limit=8']
          .map(query => api('/shop/catalog?homepage=true&' + query)), interests
      ]);
      const featuredItems = featured.products.filter(item => ![...available.products,...upcoming.products].some(row => row.id === item.id));
      return { categories:categories.categories, banners:banners.banners, upcoming:upcoming.products, available:available.products,
        featured:featuredItems.slice(0,4), interests:interest };
    }
    if (page === 'basket') {
      const items = basket();
      if (!items.length) return {};
      try {
        return { quote: await quoteItems(items), signature: basketSignature(items) };
      } catch {
        return { quoteError: 'Couldn’t check stock and prices. Try again to continue.' };
      }
    }
    if (page === 'market' && !productId && params.get('view') === 'alerts') {
      const [interest, messages] = await Promise.all([interests, state.member && state.mode !== 'demo'
        ? api('/shop/notifications?limit=30&page=' + encodeURIComponent(params.get('page') || '1')) : null]);
      return { interests: interest, messages };
    }
    if (page === 'product' || productId) {
      if (!productId) return { missingProduct: true };
      const { product } = await api(productApi(productId)).catch(error => {
        if (error.status === 404) return { product: null };
        throw error;
      });
      if (!product) return { missingProduct: true };
      const suggestions = product.relatedIds.length
        ? Promise.all(product.relatedIds.slice(0, 4).map(id => api(productApi(id)).catch(() => null)))
          .then(results => results.filter(Boolean).map(item => item.product))
        : api('/shop/catalog?' + new URLSearchParams({ ...(product.categoryId && { category: product.parentId || product.categoryId }), limit: 5 }))
          .then(async data => {
            const related = data.products.filter(item => item.id !== product.id);
            if (related.length >= 4 || !product.categoryId) return related.slice(0, 4);
            const fallback = await api('/shop/catalog?limit=5');
            return [...related, ...fallback.products.filter(item => item.id !== product.id && !related.some(row => row.id === item.id))].slice(0, 4);
          }).catch(() => []);
      const [interest, related, reviewData, own] = await Promise.all([
        interests, suggestions,
        api(reviewsApi(product.id)).catch(error => ({ error: error.message })),
        state.member ? api(reviewsApi(product.id) + '/mine').catch(error => ({ error: error.message })) : null
      ]);
      document.title = product.name + ' · MilkBee';
      const description = document.querySelector('meta[name="description"]');
      description.content = product.teaser || product.description || product.name + ' from MilkBee.';
      return { interests: interest, product, related, reviewData, own };
    }
    const query = new URLSearchParams();
    for (const key of catalogFilters) if (params.get(key)) query.set(key, params.get(key));
    const [catalog, categories, interest] = await Promise.all([api('/shop/catalog?' + query),
      api('/shop/categories').catch(() => ({ categories: [] })), interests]);
    return { interests: interest, ...catalog, categories:categories.categories };
  }

  function productStatus(product, variant) {
    const shown = variant?.status || product.status;
    const restock = product.restockDate && shown === 'sold_out' ? `<p class="market-date">Expected restock ${prettyDate(product.restockDate)}</p>` : '';
    return (legacyOnly(product) ? '' : pill(shown)) + restock;
  }

  function productActions(product, variant, quantity = 1) {
    if (legacyOnly(product)) {
      return `<div class="market-price"><strong>${money(product.startingPrice)}</strong><span>per litre</span></div>
        <div class="market-actions">${link(files.cod + '?product=' + encodeURIComponent(product.id), 'Order milk', 'button primary')}
        ${link(files.subscriptions + '?product=' + encodeURIComponent(product.id), 'Milk subscription', 'button secondary')}</div>`;
    }
    if (!canBuy(variant)) return notifyButton(product, variant) || '<p class="muted">Ordering is currently unavailable.</p>';
    const max = Math.max(1, Math.min(variant.purchaseLimit ?? 999, variant.stock ?? 999));
    return `<form class="market-buy" data-form="shop-add">
      <div class="market-price"><strong>${money(variant.price)}</strong>${variant.mrp > variant.price ? `<del>${money(variant.mrp)}</del><span class="price-saving">Save ${money(variant.mrp - variant.price)}</span>` : ''}</div>
      ${variant.stock !== null && variant.status === 'limited_stock' ? `<p class="market-date">Only ${variant.stock} ${variant.stock === 1 ? 'pack' : 'packs'} left</p>` : ''}
      <div class="market-actions">${field('Quantity', nameAttr('quantity', Math.max(1, Math.min(max, quantity)), `type="number" min="1" max="${max}" step="1" required`))}
      <button type="submit" class="button primary">${icon('basket')} Add to cart</button>
      <button type="submit" class="button secondary" name="buyNow" value="true">Buy now</button></div>
      <p class="form-error" role="alert" hidden></p>

    </form>`;
  }

  function productPage(product) {
    const variant = product.variants.find(row => row.id === (selectedVariant || params.get('variant')))
      || product.variants.find(canBuy) || product.variants[0];
    selectedVariant = variant?.id;
    const from = localRoute(params.get('from'), [files.market, files.home]);
    const back = from?.startsWith('/index.html') ? 'Home' : from?.includes('view=alerts') ? 'Stock alerts' : 'Shop';
    const categoryHref = product.categoryId && marketUrl({ category: product.categoryId });
    const summary = state.marketData.reviewData;
    return `<div class="page-width inner-page market-page">
      <nav class="product-breadcrumb" aria-label="Breadcrumb">
        <a href="${esc(from || marketUrl())}">${back}</a>${icon('right')}
        ${categoryHref ? `<a href="${categoryHref}">${esc(product.categoryName)}</a>${icon('right')}` : ''}
        <span aria-current="page">${esc(product.name)}</span>
      </nav>
      <div class="market-detail">
        <div class="market-gallery">
          <div class="market-gallery-main">${safeImage(product.images[0] || product.image)
            ? `<img src="${safeImage(product.images[0] || product.image)}" alt="${esc(product.name)}" fetchpriority="high">` : icon('basket')}</div>
          ${product.images.length > 1 ? `<div class="market-thumbnails" aria-label="Product photos">${product.images.map((url,index) =>
            btn('shop-photo', photo(url), 'secondary', `data-index="${index}" aria-label="Photo ${index + 1}" aria-pressed="${index === 0}"`)).join('')}</div>` : ''}
        </div>
        <div class="market-detail-copy">
          <p class="market-meta">${esc(product.categoryName)}${product.seasonal || product.badge ? ' · ' + esc(product.seasonal || product.badge) : ''}</p>
          <h1>${esc(product.name)}</h1>
          <a class="product-rating" href="#product-reviews">${summary?.total ? ratingChip(summary.average, summary.total) : 'Customer reviews'}</a>
          <div id="product-status" aria-live="polite">${productStatus(product, variant)}</div>
          ${product.teaser ? `<p class="market-intro">${esc(product.teaser)}</p>` : ''}
          ${product.status === 'coming_soon' && product.launchAt ? `<p class="market-date">Expected ${launchDate(product.launchAt)}</p>` : ''}
          ${product.variants.length ? `<fieldset class="choice-field market-variants"><legend>Pack size</legend>
            <div class="choice-grid">${product.variants.map(row => `<label class="choice">
              <input type="radio" name="market-variant" value="${esc(row.id)}" ${row.id === variant.id ? 'checked' : ''}>
              <span><strong>${esc(row.label)}</strong><small>${row.status === 'coming_soon' ? 'Coming soon' : money(row.price)}
                ${!canBuy(row) && row.status !== 'coming_soon' ? ' · ' + esc(names[row.status]) : ''}</small></span>
            </label>`).join('')}</div>
          </fieldset>` : ''}
          <div id="product-actions" tabindex="-1">${productActions(product, variant)}</div>
          <div id="product-confirmation" class="product-confirmation" hidden><span role="status"></span>
            ${link(basketHref(), 'View cart', 'button secondary')}</div>
          <div class="product-delivery">${icon('truck')}<div><strong>Delivery in Hyderabad</strong><p>Cash on delivery in supported areas</p></div>
            <button class="button secondary" type="button" data-action="delivery-pin" data-pin-label="Check PIN">${esc(deliveryPin() || 'Check PIN')}</button></div>
          ${product.description || product.highlights || product.attributes || product.source || product.nutrition ? `<dl class="market-facts">
            ${product.description ? `<div><dt>About this product</dt><dd>${esc(product.description)}</dd></div>` : ''}
            ${product.source ? `<div><dt>Source</dt><dd>${esc(product.source)}</dd></div>` : ''}
            ${product.highlights ? `<div><dt>Highlights</dt><dd>${esc(product.highlights)}</dd></div>` : ''}
            ${product.attributes ? `<div><dt>Product details</dt><dd>${esc(product.attributes)}</dd></div>` : ''}
            ${product.nutrition ? `<div><dt>Ingredients and nutrition</dt><dd>${esc(product.nutrition)}${safeImage(product.evidenceUrl) ?
              `<p><a class="text-link" href="${safeImage(product.evidenceUrl)}" target="_blank" rel="noopener">Product reference</a></p>` : ''}</dd></div>` : ''}
          </dl>` : ''}
        </div>
      </div>
      ${reviewsSection()}
      ${collection(state.marketData.related,{ title:'You may also like' })}
    </div>`;
  }

  function reviewFeed(result) {
    if (result?.error) return `<p class="form-error" role="alert">${esc(result.error)}</p>${btn('reviews-page', 'Try again', 'secondary', 'data-page="1"')}`;
    if (!result?.total) return '<p class="muted">No reviews yet. Share your experience with this product.</p>';
    return `<div class="reviews-summary"><div class="reviews-score"><strong>${result.average.toFixed(1)}<span aria-hidden="true">★</span></strong>
        <span>${result.total} ${result.total === 1 ? 'review' : 'reviews'}</span></div>
      <div class="rating-distribution">${result.distribution.map(row => `<div>
        <span>${row.rating} <span aria-hidden="true">★</span></span><progress aria-label="${row.rating} star ratings" value="${row.count}" max="${result.total}"></progress>
        <span>${row.count}</span></div>`).join('')}</div></div>
      <div class="review-list">${result.reviews.map(review => `<article class="product-review">
        <div class="review-top"><span class="rating-chip" aria-label="${review.rating} out of 5">${review.rating} <span aria-hidden="true">★</span></span>
          ${review.title ? `<h3>${esc(review.title)}</h3>` : ''}</div>
        <p>${esc(review.body)}</p>
        <div class="review-byline"><strong>${esc(review.author)}</strong>
          ${review.verifiedPurchase ? `<span class="verified-review">${icon('check')} Verified purchase</span>` : ''}
          <time datetime="${esc(review.createdAt)}">${launchDate(review.createdAt)}</time>${review.editedAt ? '<span>Edited</span>' : ''}</div>
      </article>`).join('')}</div>
      ${result.total > result.limit ? `<nav class="market-pagination" aria-label="Review pages">
        ${result.page > 1 ? btn('reviews-page', 'Previous', 'secondary', `data-page="${result.page - 1}"`) : ''}
        <span>Page ${result.page} of ${Math.ceil(result.total / result.limit)}</span>
        ${result.page * result.limit < result.total ? btn('reviews-page', 'Next', 'secondary', `data-page="${result.page + 1}"`) : ''}</nav>` : ''}`;
  }

  function reviewEditor(own) {
    if (!state.member) return `<div class="review-editor"><h3>Write a review</h3><p>Sign in to rate this product and share your experience.</p>
      <a class="button primary" href="${esc(accountHref(location.pathname + location.search + '#review-form'))}">Sign in to review</a></div>`;
    if (own?.error) return `<div class="review-editor"><h3>Your review</h3><p role="alert">${esc(own.error)}</p>${btn('retry', 'Try again')}</div>`;
    const saved = own?.review;
    return `<form class="review-editor" id="review-form" data-form="shop-review" tabindex="-1">
      <h3>${saved ? 'Edit your review' : 'Write a review'}</h3>
      ${state.mode === 'demo' ? '<p>Reviews here are saved to the local demo.</p>' : ''}
      <fieldset class="rating-picker"><legend>Your rating</legend>
        ${[1, 2, 3, 4, 5].map(value => `<label class="star-option"><input type="radio" name="rating" value="${value}" ${saved?.rating === value ? 'checked' : ''} required><span aria-hidden="true">★</span><span class="sr-only">${value} ${value === 1 ? 'star' : 'stars'}</span></label>`).join('')}
      </fieldset>
      ${field('Title (optional)', nameAttr('title', saved?.title, 'maxlength="80" placeholder="Sum up your experience"'))}
      ${field('Your review', `<textarea name="body" rows="4" minlength="10" maxlength="1200" required placeholder="What did you like or dislike?">${esc(saved?.body)}</textarea>`)}
      <p class="form-error" role="alert" hidden></p>
      <div class="market-actions"><button type="submit" class="button primary">${saved ? 'Save changes' : 'Post review'}</button>
      ${saved ? btn('review-remove', 'Delete review', 'quiet') : ''}</div></form>`;
  }

  function reviewsSection() {
    const { reviewData, own } = state.marketData;
    return `<section class="panel product-reviews" id="product-reviews" aria-labelledby="reviews-title" tabindex="-1">
      <h2 id="reviews-title">Ratings &amp; reviews</h2>
      <div class="reviews-layout"><div id="review-feed" tabindex="-1">${reviewFeed(reviewData)}</div>
        <div id="review-editor">${reviewEditor(own)}</div>
      </div>
    </section>`;
  }

  async function refreshReviews(page = 1) {
    const id = state.marketData.product.id;
    const version = ++reviewVersion;
    const result = await api(reviewsApi(id) + '?page=' + page).catch(error => ({ error: error.message }));
    if (version !== reviewVersion || state.marketData?.product?.id !== id) return;
    state.marketData.reviewData = result;
    document.querySelector('#review-feed').innerHTML = reviewFeed(result);
    document.querySelector('.product-rating').innerHTML = result.total ? ratingChip(result.average, result.total) : 'Customer reviews';
  }

  function pageLinks(current, total, limit, values) {
    return current > 1 || current * limit < total ? `<nav class="market-pagination" aria-label="Pages">
      ${current > 1 ? link(marketUrl({ ...values, page:current-1 }), 'Previous page') : ''}
      <span>Page ${current}</span>
      ${current * limit < total ? link(marketUrl({ ...values,page:current+1 }), 'Next page') : ''}
    </nav>` : '';
  }

  function alerts() {
    const notice = state.marketData?.messages;
    return `<div class="page-width inner-page market-page">${backLink(files.market, 'Shop')}${heading('Availability alerts', 'Launch and restock updates from MilkBee.')}
      ${!notice ? empty('Sign in to see your alerts', '', link(accountLink, 'Sign in', 'button primary')) :
        notice.messages.length ? `<section class="panel">${notice.messages.map(item => `<div class="list-row">
          <div><strong>${esc(item.title)}</strong><p>${launchDate(item.createdAt)}${item.readAt ? '' : ' · Unread'}</p></div>
          <div class="row-actions">${item.canOpen ? link(productUrl(item.productId, item.variantId, location.pathname + location.search), 'View product') : ''}
            ${!item.readAt ? btn('shop-read', 'Mark read', 'quiet', `data-id="${esc(item.id)}"`) : ''}</div>
        </div>`).join('')}</section>${pageLinks(notice.page, notice.messages.length === notice.limit ? notice.page * notice.limit + 1 : notice.page * notice.limit, notice.limit, {view:'alerts'})}`
      : empty('You have no updates yet', 'Choose Notify me on an upcoming or sold-out item.', link(marketUrl({status:'coming_soon'}), 'Browse upcoming products'))}
      ${state.marketData?.interests?.length ? `<section class="panel market-alert-interests"><h2>Products you follow</h2>${state.marketData.interests.map(item =>
        `<div class="list-row"><span>${esc(item.name || 'Product')}${item.label ? ' · ' + esc(item.label) : ''}</span>
          <div class="row-actions">${item.canOpen ? link(productUrl(item.productId, item.variantId, location.pathname + location.search), 'View product') : ''}
            ${btn('shop-interest','Opt out','quiet',`data-id="${esc(item.productId)}" data-variant="${esc(item.variantId || '')}" data-active="false"`)}</div></div>`).join('')}</section>` : ''}
    </div>`;
  }

  function shopPage() {
    if (state.loading || state.error) return `<div class="page-width inner-page">
      ${(productId || params.get('view') === 'alerts') ? backLink(localRoute(params.get('from'), [files.market, files.home]) || files.market, 'Back to browsing') : ''}
      ${heading(params.get('view') === 'alerts' ? 'Stock alerts' : page === 'product' || productId ? 'Product details' : 'Shop')}
      ${state.loading ? loadingPanel('Loading the farm shop', productId ? 'loading-split' : 'loading-cards') : loadError()}</div>`;
    if (page === 'market' && !productId && params.get('view') === 'alerts') return alerts();
    const data = state.marketData || {};
    if (data.product) return productPage(data.product);
    if (data.missingProduct) return `<div class="page-width inner-page">${empty('Product unavailable',
      'This product is no longer listed or the link has changed.', link(files.market, 'Browse the shop', 'button primary'))}</div>`;
    const category = params.get('category');
    const selected = data.categories.find(item => item.id === category);
    const current = params.get('status') || 'all';
    const q = params.get('q');
    const sort = params.get('sort') || 'featured';
    const type = params.get('type');
    const categoryFilters = { ...(q && { q }), ...(current !== 'all' && { status: current }),
      ...(sort !== 'featured' && { sort }) };
    const values = { ...categoryFilters, ...(category && { category }), ...(type && { type }) };
    const siblings = category ? data.categories.filter(item => item.parentId === (selected?.parentId || category)) : [];
    const title = q ? `Results for “${q}”` : current === 'coming_soon' ? 'Coming soon' : selected?.name ||
      (type === 'milk' ? 'Fresh milk' : 'Shop all products');
    const options = (choices, chosen) => Object.entries(choices).map(([key, label]) =>
      `<option value="${key}" ${key === chosen ? 'selected' : ''}>${label}</option>`).join('');
    const availability = { all: 'All statuses', in_stock: 'Available now', coming_soon: 'Coming soon', sold_out: 'Sold out' };
    if (current === 'available' || current === 'limited_stock') availability[current] = names[current];
    const sorting = { featured: 'Featured', name: 'Name', price: 'Price low to high', price_desc: 'Price high to low', rating: 'Top rated' };
    if (sort === 'updated') sorting.updated = 'Recently updated';
    if (sort === 'stock') sorting.stock = 'Stock';
    return `<div class="page-width inner-page market-page catalog-page">
      <header class="catalog-intro">
        <nav class="product-breadcrumb" aria-label="Breadcrumb"><a href="${files.home}">Home</a>${icon('right')}<span aria-current="page">Shop</span></nav>
        <h1>${esc(title)}</h1>
      </header>
      <div class="catalog-tools">
        ${categoryNav(data.categories, selected?.parentId || category || type, categoryFilters)}
        ${siblings.length ? `<nav aria-label="Subcategories" class="market-filter catalog-subcategories">${siblings.map(item =>
          `<a href="${esc(marketUrl({ ...values, category: item.id }))}" ${category === item.id ? 'aria-current="page"' : ''}>${esc(item.name)}</a>`).join('')}</nav>` : ''}
      </div>
      <div class="catalog-controls">
        <div class="catalog-results"><p>${data.total} ${data.total === 1 ? 'product' : 'products'}</p>
          ${Object.keys(values).length && data.total ? `<a href="${marketUrl()}">Clear filters</a>` : ''}</div>
        <form class="catalog-filters" action="market.html">
          ${Object.entries({ q, category, type }).filter(([,value]) => value).map(([key,value]) =>
            `<input type="hidden" name="${key}" value="${esc(value)}">`).join('')}
          ${field('Availability', `<select name="status" id="market-availability">${options(availability, current)}</select>`)}
          ${field('Sort by', `<select name="sort" id="market-sort">${options(sorting, sort)}</select>`)}
        </form>
      </div>
      ${data.products?.length ? `<div class="market-grid">${data.products.map(card).join('')}</div>`
        : empty('No products in this view', 'Try another category or search.', link(marketUrl(), 'Clear filters'))}
      ${pageLinks(data.page,data.total,data.limit,values)}
    </div>`;
  }

  const linesFor = items => items.map(({ variantId, quantity }) => ({ variantId, quantity }));
  const quoteItems = items => post('/shop/cart/quote', { lines: linesFor(items) });
  const basketSignature = items => JSON.stringify(linesFor(items));
  const validQuote = () => state.marketData?.signature === basketSignature(basket()) ? state.marketData.quote : null;

  function basketRows(items, quote) {
    const byId = new Map((quote?.items || []).map(row => [row.variantId, row]));
    const issues = new Map((quote?.issues || []).map(row => [row.variantId, row]));
    return items.map(row => {
      const current = byId.get(row.variantId);
      const issue = issues.get(row.variantId);
      const name = current?.name || row.name || 'Pack';
      const size = current?.label || row.label || '';
      const options = `data-id="${esc(row.variantId)}"`;
      return `<div class="list-row basket-row">
        <div class="basket-item">
          <span class="basket-item-image">${photo(row.image)}</span>
          <div><strong>${esc(name)}</strong><p>${esc(size)}${current ? ' · ' + money(current.price) : ''}</p>
            ${issue ? `<p class="basket-line-error">${esc(issue.message)}</p>` : ''}</div>
        </div>
        <div class="row-actions"><div class="basket-stepper">
          ${btn('shop-quantity', icon('minus'), 'quiet icon-button', `${options} data-change="-1" aria-label="Decrease ${esc(name + ' ' + size)}" ${row.quantity === 1 ? 'aria-disabled="true"' : ''}`)}
          <span class="market-count">${row.quantity}</span>
          ${btn('shop-quantity', icon('plus'), 'quiet icon-button', `${options} data-change="1" aria-label="Increase ${esc(name + ' ' + size)}" ${row.quantity === 999 ? 'aria-disabled="true"' : ''}`)}
        </div>${btn('shop-quantity', 'Remove', 'quiet', `${options} data-remove="true" aria-label="Remove ${esc(name + ' ' + size)}"`)}</div>
      </div>`;
    }).join('');
  }

  function basketTotals(quote) {
    if (!quote) return '<p class="muted">Total pending stock and price check.</p>';
    const discount = redeem ? Math.min(20, state.coins.balance || 0, quote.subtotal) : 0;
    return `<dl class="summary-list">
      <div><dt>Subtotal</dt><dd>${money(quote.subtotal)}</dd></div>
      ${discount ? `<div><dt>Gold Coins</dt><dd>−${money(discount)}</dd></div>` : ''}
      <div class="summary-total"><dt>Cash due</dt><dd>${money(quote.subtotal - discount)}</dd></div></dl>`;
  }

  function basketRewards() {
    return state.member && state.coins.balance > 0 ? `<label class="checkbox redeem"><input type="checkbox" name="redeemCoins" ${redeem ? 'checked' : ''}>
      Use Gold Coins <small>${state.coins.balance} available</small></label>` : '';
  }

  function basketStatus(quote) {
    const error = basketError || state.marketData?.quoteError;
    if (quoting) return 'Checking stock and prices…';
    if (error) return `<p class="basket-line-error">${esc(error)}</p>
      ${state.marketData?.quoteError ? btn('shop-requote', 'Try again', 'secondary') : ''}`;
    if (!quote) return btn('shop-requote', 'Check stock and prices', 'secondary');
    return quote?.issues.length ? 'Update the items marked above to continue.' : '';
  }

  function basketPage() {
    const items = basket();
    const quote = validQuote();
    const shop = localRoute(params.get('from'), [files.market, files.home]) || files.market;
    const title = heading('Your cart', items.length ? 'Check your packs before booking a delivery.' : '',
      items.length ? link(shop, 'Continue shopping') : '');
    if (state.loading || state.error) return `<div class="page-width inner-page">${title}
      ${state.loading ? loadingPanel('Checking stock and prices', 'loading-split') : loadError()}</div>`;
    if (!items.length) return `<div class="page-width inner-page">${title}${empty('Your cart is empty', '',
      link(shop, 'Continue shopping', 'button primary'))}</div>`;
    return `<div class="page-width inner-page market-page">${title}
      <form class="checkout-grid" data-form="shop-checkout">
        <div class="checkout-fields">
          <section class="panel"><div class="section-heading basket-heading"><h2 id="basket-items-title" tabindex="-1">Items</h2>
            <span class="muted" id="basket-pack-count"></span></div>
            <div id="basket-items">${basketRows(items, quote)}</div>
          </section>
          ${owned() ? `<section class="panel"><h2>Delivery details</h2>
            ${dateField('date', 'Delivery date', tomorrow, tomorrow)}
            <div class="market-address">${addressFields(state.profile)}</div>
          </section>` : ''}
        </div>
        <aside class="panel order-summary">
          <h2>Order summary</h2>
          <div id="basket-totals" aria-live="polite">${basketTotals(quote)}</div>
          <div id="basket-rewards">${basketRewards()}</div>
          <p class="payment-note">Pay cash on delivery. Listed prices include any configured taxes.</p>
          <div id="basket-status" class="basket-status" role="status">${basketStatus(quote)}</div>
          <p class="form-error" role="alert" hidden></p>
          ${!owned() ? link(accountLink, 'Sign in to checkout', 'button primary') :
            `<button class="button primary" type="submit" ${!quote || quote.issues.length ? 'disabled' : ''}>Review booking</button>`}
        </aside>
      </form>
    </div>`;
  }

  function updatePackCount() {
    const label = document.querySelector('#basket-pack-count');
    const packs = count();
    if (label) label.textContent = packs + (packs === 1 ? ' pack' : ' packs');
  }

  function updateBasketFoot() {
    const form = document.querySelector('[data-form="shop-checkout"]');
    if (!form) return;
    const quote = validQuote();
    form.querySelector('#basket-totals').innerHTML = basketTotals(quote);
    form.querySelector('#basket-status').innerHTML = basketStatus(quote);
    const submit = form.querySelector('button[type="submit"]');
    if (submit) submit.disabled = quoting || !quote || quote.issues.length > 0;
  }

  async function syncBasket(trigger) {
    updateBasketBadge();
    if (page !== 'basket' || state.loading || state.error) return;
    const version = ++quoteVersion;
    const items = basket();
    if (!items.length || !document.querySelector('#basket-items')) {
      quoting = false;
      state.marketData = {};
      if (!items.length) {
        basketError = null;
        render();
        if (trigger) document.querySelector('.empty a')?.focus({ preventScroll: true });
        return;
      }
      render();
    }
    const { action, id, change, remove } = trigger?.dataset || {};
    const itemsPanel = document.querySelector('#basket-items');
    itemsPanel.setAttribute('aria-busy', 'true');
    quoting = true;
    state.marketData = {};
    updatePackCount();
    updateBasketFoot();
    const controls = [...itemsPanel.querySelectorAll('button')];
    controls.forEach(control => { control.disabled = true; });
    try {
      const quote = await quoteItems(items);
      if (version === quoteVersion) state.marketData = { quote, signature: basketSignature(items) };
    } catch {
      if (version === quoteVersion) state.marketData = { quoteError: 'Couldn’t check stock and prices. Try again to continue.' };
    } finally {
      if (version === quoteVersion) {
        quoting = false;
        const focusWasInRows = document.activeElement === trigger || document.activeElement === document.body;
        itemsPanel.innerHTML = basketRows(items, validQuote());
        itemsPanel.removeAttribute('aria-busy');
        updateBasketFoot();
        if (trigger && focusWasInRows) {
          const replacement = [...itemsPanel.querySelectorAll('button')].find(button => button.dataset.id === id &&
            button.dataset.action === action && button.dataset.change === change && button.dataset.remove === remove);
          (replacement || document.querySelector('[data-action="shop-requote"], #basket-items-title'))?.focus({ preventScroll: true });
        }
      }
    }
  }

  const actions = {
    'delivery-pin': () => openDialog('Check your delivery PIN', `<p>MilkBee delivers to select areas in Hyderabad.</p>
      ${field('PIN code', nameAttr('pin', deliveryPin(), 'inputmode="numeric" autocomplete="postal-code" maxlength="6" pattern="[0-9]{6}" required'))}`, {
      confirm: 'Check availability',
      action: async values => {
        const pin = values.get('pin');
        const result = await api('/shop/delivery/' + encodeURIComponent(pin));
        if (!result.serviceable) throw new Error('MilkBee does not currently deliver to this PIN code.');
        try { localStorage.setItem(pinKey, pin); } catch {}
        updatePinLabels(pin);
        showToast('Delivery available in ' + result.area + '.');
      }
    }),
    'reviews-page': async ({ page: number }) => {
      await refreshReviews(number);
      document.querySelector('#review-feed').focus({ preventScroll: true });
      document.querySelector('#product-reviews').scrollIntoView({ block: 'start' });
    },
    'review-remove': () => openDialog('Delete your review?', '<p>Your rating and written review will be removed from this product.</p>', {
      confirm: 'Delete review',
      action: async () => {
        await api(reviewsApi(state.marketData.product.id) + '/mine', { method: 'DELETE' });
        state.marketData.own = { review: null };
        await refreshReviews();
        document.querySelector('#review-editor').innerHTML = reviewEditor(state.marketData.own);
        showToast('Your review was deleted.');
      }
    }),
    'shop-photo': ({ index }, button) => {
      const product = state.marketData.product;
      const gallery = button.closest('.market-gallery');
      gallery.querySelector('.market-gallery-main').innerHTML = photo(product.images[Number(index)], product.name);
      gallery.querySelectorAll('[data-action="shop-photo"]').forEach(thumb => thumb.setAttribute('aria-pressed', String(thumb === button)));
    },
    'shop-interest': async ({ id, variant, active }, button) => {
      if (!state.member || state.mode === 'demo') {
        const from = productId ? localRoute(params.get('from'), [files.market, files.home]) :
          location.pathname + location.search + '#market-card-' + id;
        location.assign(accountHref(productUrl(id, variant, from) + '#product-actions'));
        return;
      }
      const response = await put('/shop/interest/' + encodeURIComponent(id), { variantId:variant || null, active:active === 'true' });
      const product = state.marketData?.product;
      if (product?.id === id && button.closest('#product-actions')) {
        const pack = product.variants.find(item => item.id === variant);
        const matching = row => row.productId === id && row.variantId === (variant || null);
        const interests = (state.marketData.interests || []).filter(row => !matching(row));
        if (response.active) interests.push({ productId:id, variantId:variant || null });
        state.marketData.interests = interests;
        const actions = button.closest('#product-actions');
        if (actions) {
          actions.innerHTML = productActions(product, pack);
          actions.querySelector('button')?.focus({ preventScroll: true });
        }
      } else {
        await reload();
      }
      showToast(response.active ? 'You’re on the list. Updates will appear in Availability alerts.' : 'Availability alert removed.');
    },
    'shop-read': async ({ id }) => { await put('/shop/notifications/' + encodeURIComponent(id) + '/read'); await reload(); },
    'shop-quantity': ({ id, change, remove }, button) => {
      if (quoting || button.getAttribute('aria-disabled') === 'true') return;
      basketError = null;
      saveBasket(basket().map(row => row.variantId === id ?
        { ...row, quantity: remove ? 0 : Math.max(1, Math.min(999, row.quantity + Number(change))) } : row).filter(row => row.quantity));
      return syncBasket(button);
    },
    'shop-requote': (_data, button) => {
      basketError = null;
      return syncBasket(button);
    }
  };

  async function checkoutKey(signature) {
    if (pendingCheckout?.signature === signature) return pendingCheckout.key;
    let key = randomKey();
    try {
      const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(signature))),
        byte => byte.toString(16).padStart(2,'0')).join('');
      const saved = JSON.parse(sessionStorage.getItem('daily-milk-market-checkout') || 'null');
      if (saved?.digest === digest) key = saved.key;
      sessionStorage.setItem('daily-milk-market-checkout',JSON.stringify({ digest,key }));
    } catch {}
    pendingCheckout = { signature,key };
    return key;
  }

  const forms = {
    'shop-review': async form => {
      const result = await put(reviewsApi(state.marketData.product.id) + '/mine', formValues(form));
      state.marketData.own = result;
      await refreshReviews();
      document.querySelector('#review-editor').innerHTML = reviewEditor(result);
      document.querySelector('#review-form').focus({ preventScroll: true });
      showToast('Your review was saved.');
    },
    'shop-add': async (form, button) => {
      const product = state.marketData.product;
      const variant = product.variants.find(item => item.id === selectedVariant);
      if (!canBuy(variant)) throw new Error('This pack is unavailable.');
      const amount = Number(new FormData(form).get('quantity'));
      if (!Number.isInteger(amount) || amount < 1 || amount > 999) throw new Error('Choose a valid quantity.');
      const items = basket();
      const existing = items.find(row => row.variantId === variant.id);
      if (existing) existing.quantity += amount;
      else items.push({variantId:variant.id, name:product.name, label:variant.label, image:product.image, quantity:amount});
      if (items.length > 30) throw new Error('A basket can contain up to 30 different packs.');
      if ((existing?.quantity || amount) > 999) throw new Error('Choose a smaller quantity.');
      const result = await quoteItems(items);
      const problem = result.issues.find(item => item.variantId === variant.id);
      if (problem) throw new Error(problem.message);
      saveBasket(items);
      updateBasketBadge();
      if (button.name === 'buyNow') {
        location.assign(basketHref());
        return;
      }
      const confirmation = document.querySelector('#product-confirmation');
      confirmation.hidden = false;
      confirmation.querySelector('[role="status"]').textContent = `${amount} ${amount === 1 ? 'pack' : 'packs'} added. ${count()} in your basket.`;
    },
    'shop-checkout': async form => {
      const quote = validQuote();
      if (quoting || !quote || quote.issues.length) throw new Error('Resolve the basket changes before booking.');
      const { date, redeemCoins, ...address } = formValues(form);
      redeem = Boolean(redeemCoins);
      const discount = redeem ? Math.min(20, state.coins.balance || 0, quote.subtotal) : 0;
      const payload = { lines:linesFor(basket()), date, address,
        redeemCoins:redeem,expectedSubtotal:quote.subtotal,expectedDiscount:discount };
      const signature = JSON.stringify(payload);
      const key = await checkoutKey(signature);
      openDialog('Review marketplace booking', `<p>${esc(address.address)}, ${esc(address.city)} ${esc(address.pincode)}</p>
        <p>${prettyDate(date)} · <strong>${money(quote.subtotal - discount)}</strong> cash on delivery</p>`, {
        confirm:'Confirm booking', action:async () => {
          if (quoting || basketSignature(basket()) !== JSON.stringify(payload.lines)) {
            throw new Error('Your basket changed. Close this review and check your items.');
          }
          try {
            const { order } = await post('/shop/orders',payload,key);
            const purchased = new Map(payload.lines.map(line => [line.variantId, line.quantity]));
            try { saveBasket(basket().map(row => ({ ...row, quantity: row.quantity - (purchased.get(row.variantId) || 0) }))
              .filter(row => row.quantity > 0)); } catch { /* The confirmed order is already saved. */ }
            try { sessionStorage.removeItem('daily-milk-market-checkout'); } catch {}
            location.assign(bookingHref(order.date, order.id));
          } catch (error) {
            if (error.status === 409) {
              dialog.close();
              basketError = error.message;
              await Promise.all([syncBasket(), api('/coins').then(coins => {
                state.coins = coins;
                if (!coins.balance) redeem = false;
                const rewards = document.querySelector('#basket-rewards');
                if (rewards) rewards.innerHTML = basketRewards();
                updateBasketFoot();
              }).catch(() => {})]);
              return;
            }
            throw error;
          }
        }
      });
    }
  };

  function change(input) {
    if (input.name === 'market-variant' && input.checked) {
      selectedVariant = input.value;
      const product = state.marketData.product;
      const variant = product.variants.find(row => row.id === selectedVariant);
      const target = document.querySelector('#product-actions');
      const quantity = Number(target.querySelector('[name="quantity"]')?.value) || 1;
      document.querySelector('#product-status').innerHTML = productStatus(product, variant);
      target.innerHTML = productActions(product, variant, quantity);
      const url = new URL(location.href);
      url.searchParams.set('variant', selectedVariant);
      history.replaceState(history.state, '', url);
    }
    if (input.id === 'market-sort' || input.id === 'market-availability') input.form.requestSubmit();
    if (input.name === 'redeemCoins' && input.closest('[data-form="shop-checkout"]')) {
      redeem = input.checked;
      updateBasketFoot();
    }
  }

  return { count, deliveryPin, homeHero, homeCategories, homeCollections, load, shopPage, basketPage, basketHref, actions, forms, change, pill, photo, banner, names,
    updatePackCount, syncBasket, basketChanged: key => key === storageKey || key === null };
})();
