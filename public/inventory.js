'use strict';

const Inventory = (() => {
  const root = '/shop/manage';
  const params = new URLSearchParams(location.search);
  const sections = { products:'Products', categories:'Categories', banners:'Promotions' };
  const tabs = Object.hasOwn(sections, params.get('tab')) ? params.get('tab') : 'products';
  const statuses = { all:'Total products', available:'Available', limited_stock:'Limited stock', coming_soon:'Coming soon',
    sold_out:'Sold out', draft:'Draft', attention:'Needs attention', archived:'Archived' };
  const stages = ['Product details','Variants and prices','Availability','Merchandising','Review and publish'];
  const filter = params.get('status') || 'all';
  let editor, waitlist, step = 0;
  const data = () => state.inventory;
  const url = (changes = {}) => 'inventory.html?' + new URLSearchParams({
    ...Object.fromEntries(params), ...changes
  });
  const option = (value, label, selected) => `<option value="${esc(value)}" ${value === selected ? 'selected' : ''}>${esc(label)}</option>`;
  const input = (name,label,value,attrs = '') => field(label,nameAttr(name,value,attrs));
  const select = (name,label,value,options,attrs = '') => field(label,
    `<select name="${name}" aria-label="${esc(label)}" ${attrs}>${options.map(([key,label]) => option(key,label,value)).join('')}</select>`);
  const check = (name,label,checked) => `<label class="checkbox"><input type="checkbox" name="${name}" ${checked ? 'checked' : ''}>${label}</label>`;
  const textArea = (name,label,value,length = 1000) => field(label,`<textarea name="${name}" rows="3" maxlength="${length}">${esc(value)}</textarea>`);
  const headingStep = title => `<h2>${title}</h2>`;
  const statusOptions = Object.entries(statuses).map(([key,label]) => [key,key === 'all' ? 'All products' : label]);
  const publicationOptions = [['draft','Draft'],['coming_soon','Coming soon'],['published','Published'],['archived','Archived']];
  const overrideOptions = [['','Automatic'],['available','Available'],['limited_stock','Limited stock'],['sold_out','Sold out']];
  const emptyProduct = { name:'',publication:'draft',images:[],variants:[],homepage:true,notifyEnabled:true,details:{} };
  const categoryOptions = (exclude) => [['','Choose a category'], ...data().categories.filter(item => item.id !== exclude).map(item => [
    item.id, item.parentId ? (data().categories.find(parent => parent.id === item.parentId)?.name || '') + ' / ' + item.name : item.name
  ])];
  const lookup = id => data().products.find(item => item.id === id);
  function productOptions(extra = [], exclude) {
    const options = new Map(data().options.map(item => [item.id,item.name]));
    for (const id of extra.filter(Boolean)) if (!options.has(id)) options.set(id,id);
    options.delete(exclude);
    return [...options];
  }

  async function load() {
    const query = new URLSearchParams({ limit:'20' });
    for (const key of ['q','category','status','sort','page']) if (params.get(key)) query.set(key, params.get(key));
    const [categories,catalog,banners,options] = await Promise.all([
      api(root + '/categories'), tabs === 'products' ? api(root + '/products?' + query) : Promise.resolve({products:[]}),
      tabs === 'banners' ? api(root + '/banners') : Promise.resolve({banners:[]}),
      tabs !== 'categories' ? api(root + '/product-options') : Promise.resolve({products:[]})
    ]);
    return { ...catalog, categories:categories.categories, banners:banners.banners, options:options.products };
  }

  function selected() {
    return [...document.querySelectorAll('[data-product-select]:checked')].map(box => lookup(box.value)).filter(Boolean);
  }

  function productFilters() {
    return `<form action="inventory.html" class="inventory-filters" aria-label="Product filters">
      ${input('q','Search products or SKU',params.get('q'),'type="search" maxlength="100"')}
      ${select('category','Category',params.get('category') || '',categoryOptions().map(([key,label]) => [key,key ? label : 'All categories']))}
      ${select('status','Status',filter,statusOptions)}
      ${select('sort','Sort by',params.get('sort') || 'updated',[['updated','Recently updated'],['name','Name'],['stock','Lowest stock'],['price','Lowest price'],['featured','Featured']])}
      <button class="button secondary" type="submit">Apply filters</button></form>`;
  }

  function table() {
    const { metrics,products,total,page:current,limit } = data();
    return `<div class="inventory-metrics">${Object.entries(statuses).filter(([key]) => key !== 'archived').map(([key,label]) =>
      `<a href="${url({status:key,page:1})}" ${filter === key ? 'aria-current="true"' : ''}>
        <span>${label}</span><strong>${Number(metrics[key])}</strong></a>`).join('')}</div>
      <section class="panel inventory-panel">
        ${productFilters()}
        <div class="inventory-toolbar" hidden>
          <strong id="inventory-selected-count"></strong>
          ${btn('inv-publication','Set status')}${btn('inv-bulk-stock','Adjust stock')}
          ${btn('inv-archive-selected','Archive selected','quiet danger')}
        </div>
        ${products.length ? `<div class="table-scroll inventory-table"><table>
          <thead><tr><th><input type="checkbox" id="inventory-select-all" aria-label="Select products on this page"></th>
          <th>Product</th><th>Category</th><th>Variants</th><th>Price</th><th>Stock</th><th>Status</th><th>Updated</th><th>Actions</th></tr></thead>
          <tbody>${products.map(item => `<tr>
            <td><input type="checkbox" aria-label="Select ${esc(item.name)}" value="${esc(item.id)}" data-product-select></td>
            <th scope="row"><div class="inventory-item">${Market.photo(item.image)}<div>${esc(item.name)}${item.legacyMilk ? '<small>Existing milk delivery</small>' : ''}</div></div></th>
            <td>${esc(item.categoryName || 'Uncategorized')}</td>
            <td>${item.variantCount}</td>
            <td>${item.startingPrice != null ? money(item.startingPrice) : item.legacyPrice != null ? money(item.legacyPrice) + ' / L' : '—'}</td>
            <td>${btn('inv-stock',String(item.stock),'quiet',`data-id="${esc(item.id)}" aria-label="Update stock for ${esc(item.name)}"`)}</td>
            <td>${Market.pill(item.status)}${item.variants.some(row => row.override && row.active) ? '<small>Manual override</small>' : ''}</td>
            <td>${prettyDate(item.updatedAt.slice(0,10))}</td>
            <td><div class="row-actions inventory-row-actions">
              ${btn('inv-edit','Edit','secondary',`data-id="${esc(item.id)}"`)}
              ${btn('inv-preview','Preview','quiet',`data-id="${esc(item.id)}"`)}
              ${btn('inv-interest','Alerts & history','quiet',`data-id="${esc(item.id)}"`)}
              ${btn('inv-duplicate','Duplicate','quiet',`data-id="${esc(item.id)}"`)}
              ${item.status === 'archived' ? '' : btn('inv-archive','Archive','quiet danger',`data-id="${esc(item.id)}"`)}
            </div></td>
          </tr>`).join('')}</tbody>
        </table></div>` : '<p class="muted">No products match these filters.</p>'}
        <nav class="market-pagination" aria-label="Inventory pages">
          ${current > 1 ? link(url({page:current - 1}),'Previous page') : ''}
          <span>${total} matching products · Page ${current}</span>
          ${current * limit < total ? link(url({page:current + 1}),'Next page') : ''}
        </nav>
      </section>`;
  }

  function categories() {
    return `<section class="panel"><div class="section-heading"><h2>Categories</h2>${btn('inv-category','Add category','primary')}</div>
      ${data().categories.map(item => `<div class="list-row"><div><strong>${esc(item.name)}</strong>
        <p>${esc(item.nameTe || '')}${item.parentId ? ' · ' + esc(data().categories.find(parent => parent.id === item.parentId)?.name) : ''}
        ${item.active ? '' : ' · Hidden'}</p></div>${btn('inv-category','Edit','secondary',`data-id="${esc(item.id)}"`)}</div>`).join('')}</section>`;
  }

  function promotions() {
    const now = new Date().toISOString();
    return `<section class="panel"><div class="section-heading"><h2>Promotional banners</h2>${btn('inv-banner','New banner','primary')}</div>
      ${data().banners.map(item => `<div class="list-row"><div class="inventory-item">${Market.photo(item.desktopImage)}
        <div><strong>${esc(item.title)}</strong><p>${item.archived ? 'Archived' : !item.active ? 'Disabled' : item.endAt && item.endAt <= now ? 'Expired'
          : item.startAt && item.startAt > now ? 'Scheduled' : 'Active'} · Priority ${item.priority}</p></div></div>
        <div class="row-actions">
          ${btn('inv-banner-preview','Preview','quiet',`data-id="${esc(item.id)}"`)}
          ${btn('inv-banner','Edit','secondary',`data-id="${esc(item.id)}"`)}
          ${!item.archived ? btn('inv-banner-nudge','Move up','quiet',`data-id="${esc(item.id)}"`) : ''}
          ${!item.archived ? btn('inv-banner-toggle',item.active ? 'Disable' : 'Enable','quiet',`data-id="${esc(item.id)}"`) : ''}
          ${!item.archived && item.endAt && item.endAt <= now ? btn('inv-banner-archive','Archive','quiet danger',`data-id="${esc(item.id)}"`) : ''}
        </div></div>`).join('') || '<p class="muted">Scheduled banners appear on the storefront when they go live.</p>'}
      </section>`;
  }

  function localDate(value) {
    return value ? new Date(Date.parse(value) + 19800000).toISOString().slice(0,16) : '';
  }
  const toMoment = value => value ? value + '+05:30' : null;
  function uploadRow(name,label,value) {
    return `<div class="upload-row">${input(name,label,value,'type="text" maxlength="1200" data-photo')}
      <div class="row-actions"><input type="file" accept="image/jpeg,image/png,image/webp" aria-label="Image file for ${esc(label)}">
      ${btn('inv-upload','Upload image')}</div><small role="status" class="upload-status"></small></div>`;
  }

  function variantForm(item = {}, index) {
    return `<fieldset class="inventory-variant" data-variant data-index="${index}" data-id="${esc(item.id || '')}" data-revision="${esc(item.revision || '')}">
      <legend>Pack ${index + 1}</legend><div class="field-grid">
        ${input('label','Pack label',item.label,'required maxlength="80" placeholder="500 g"')}
        ${input('sku','SKU',item.sku,'required maxlength="100"')}
        ${select('unit','Unit',item.unit || 'pack',[['g','Grams'],['kg','Kilograms'],['ml','Millilitres'],['l','Litres'],['piece','Pieces'],['pack','Packs'],['custom','Custom']])}
        ${input('packSize','Size',item.packSize ?? 1,'type="number" required min="0.001" max="100000" step="0.001"')}
        ${input('price','Selling price (₹)',item.price,'type="number" required min="0.01" step="0.01"')}
        ${input('mrp','MRP (₹, optional)',item.mrp,'type="number" min="0.01" step="0.01"')}
        ${input('taxRate','Included tax rate (%)',item.taxRate ?? 0,'type="number" min="0" max="100" step="0.01"')}
        ${input('purchaseLimit','Limit per order',item.purchaseLimit,'type="number" min="1" max="999"')}
        ${check('subscriptionEligible','Eligible for a future subscription',item.subscriptionEligible)}
        ${check('active','Active pack',item.active !== false)}
      </div>${item.id ? '' : btn('inv-remove-variant','Remove new pack','quiet danger')}</fieldset>`;
  }

  function availabilityForm(item = {}, index) {
    return `<fieldset class="inventory-variant" data-variant-availability data-index="${index}">
      <legend>Pack ${index + 1}</legend><div class="field-grid">
        ${input('stock','Stock on hand',item.stock ?? 0,'type="number" required min="0" max="100000000" step="1"')}
        ${input('threshold','Low-stock threshold',item.threshold ?? 5,'type="number" required min="0" step="1"')}
        ${select('override','Stock control',item.override || '',overrideOptions)}
        ${check('showStock','Show remaining quantity',item.showStock)}
      </div></fieldset>`;
  }

  function wizard() {
    const item = editor;
    const allImages = item.images.length ? item.images : [null];
    return `<div class="page-width inner-page inventory-page">
      ${heading(item.id ? 'Edit product' : 'New product', item.id ? esc(item.name) : 'Add a product to the MilkBee catalog.',
        btn('inv-exit','Back to products'))}
      <div class="inventory-steps" aria-label="Product editor steps">${stages.map((label,index) =>
        `<span data-stage-index="${index}" ${step === index ? 'aria-current="step"' : ''}>${label}</span>`).join('')}</div>
      <form class="panel inventory-editor" data-form="inv-save-product" novalidate>
        <div data-step="0" ${step !== 0 ? 'hidden' : ''}>${headingStep(stages[0])}
          <div class="field-grid">
            ${input('name','Product name',item.name,'required maxlength="120"')}
            ${select('categoryId','Category or subcategory',item.categoryId || '',categoryOptions())}
            ${input('source','Verified farm or producer',item.source,'maxlength="160"')}
            ${input('teaser','Short description',item.teaser,'maxlength="220"')}
            ${textArea('description','Detailed description',item.description,6000)}
            ${textArea('attributes','Product attributes',item.attributes)}
            ${textArea('nutrition','Verified ingredients or nutrition',item.nutrition,2000)}
            ${input('evidenceUrl','Supporting reference URL',item.evidenceUrl,'maxlength="1200"')}
          </div>
          <div class="inventory-images" id="product-images">${allImages.map(url => uploadRow('image','Product image',url)).join('')}</div>
          ${btn('inv-add-image','Add another image','quiet')}
        </div>
        <div data-step="1" ${step !== 1 ? 'hidden' : ''}>${headingStep(stages[1])}
          ${item.legacyMilk ? input('legacyPrice','Existing milk price per litre',item.legacyPrice,'type="number" min="0.01" step="0.01" required') : ''}
          <p class="muted">Each pack has a selling price and its own stock. Recurring checkout uses the existing milk plans.</p>
          <div id="inventory-variants">${item.variants.map(variantForm).join('')}</div>
          ${btn('inv-add-variant','Add a pack','secondary')}
        </div>
        <div data-step="2" ${step !== 2 ? 'hidden' : ''}>${headingStep(stages[2])}
          <div class="field-grid">
            ${select('publication','Publication',item.publication,publicationOptions)}
            ${input('launchAt','Launch time (IST)',localDate(item.launchAt),'type="datetime-local"')}
            ${input('restockDate','Expected restock date',item.restockDate,'type="date"')}
            ${check('notifyEnabled','Enable Notify me',item.notifyEnabled)}
          </div>
          <div id="inventory-availability">${item.variants.map(availabilityForm).join('')}</div>
        </div>
        <div data-step="3" ${step !== 3 ? 'hidden' : ''}>${headingStep(stages[3])}
          <div class="field-grid">
            ${check('featured','Feature this product',item.featured)}
            ${check('homepage','Show on the homepage',item.homepage)}
            ${input('priority','Display priority',item.priority ?? 0,'type="number" min="-10000" max="10000"')}
            ${input('seasonal','Seasonal label',item.seasonal,'maxlength="40"')}
            ${input('badge','Promotional badge',item.badge,'maxlength="40"')}
            ${input('tags','Tags (comma separated)',item.tags?.join(', '),'maxlength="450"')}
            ${textArea('highlights','Product highlights',item.highlights,600)}
            ${field('Related products (optional)', `<select name="relatedIds" multiple size="5">${productOptions(item.relatedIds,item.id)
              .map(([id,name]) => option(id,name,item.relatedIds?.includes(id) ? id : '')).join('')}</select>`)}
          </div>
          <p class="muted">Set up independently scheduled placements in Promotions.</p>
        </div>
        <div data-step="4" ${step !== 4 ? 'hidden' : ''}>${headingStep(stages[4])}
          <div id="inventory-preview"></div>
          <div class="row-actions">
            <button class="button secondary" type="submit" value="draft">Save draft</button>
            <button class="button secondary" type="submit" value="schedule">Schedule launch</button>
            <button class="button secondary" type="submit" value="publish">Publish now</button>
            <button class="button primary" type="submit" value="save">Save selected status</button>
          </div>
        </div>
        <p class="form-error" role="alert" hidden></p>
        <div class="inventory-step-actions">
          ${btn('inv-step','Back','secondary','data-direction="-1" id="inv-previous"')}
          ${btn('inv-step','Continue','primary','data-direction="1" id="inv-continue"')}
        </div>
      </form>
    </div>`;
  }

  function reviewMarkup(item, production = false) {
    const preview = width => `<div class="inventory-preview-card ${width}">
      <div class="market-card-media">${Market.photo(item.images?.[0] || item.image,item.name)}${Market.pill(item.status || item.publication)}</div>
      <div class="market-card-copy"><p class="market-meta">${esc(data().categories.find(category => category.id === item.categoryId)?.name || '')}</p>
        <h3>${esc(item.name || 'Unnamed product')}</h3>${item.teaser ? `<p>${esc(item.teaser)}</p>` : ''}
        ${item.variants?.length ? `<ul>${item.variants.map(variant => `<li>${esc(variant.label)} · ${money(variant.price)}
          ${production ? ' · ' + esc(Market.names[variant.status] || variant.status) : ''}</li>`).join('')}</ul>` : ''}</div></div>`;
    return `<div class="inventory-previews"><div><h3>Desktop</h3>${preview('wide')}</div>
      <div><h3>Mobile</h3>${preview('narrow')}</div></div>`;
  }

  function currentProduct(form) {
    const fields = formValues(form);
    const variantStock = new Map([...form.querySelectorAll('[data-variant-availability]')].map(group =>
      [group.dataset.index,Object.fromEntries([...group.querySelectorAll('[name]')].map(input =>
        [input.name,input.type === 'checkbox' ? input.checked : input.value]))]));
    const variants = [...form.querySelectorAll('[data-variant]')].map(group => ({
      ...(group.dataset.id ? { id:group.dataset.id, revision:Number(group.dataset.revision) } : {}),
      ...Object.fromEntries([...group.querySelectorAll('[name]')].map(input =>
        [input.name,input.type === 'checkbox' ? input.checked : input.value])),
      ...variantStock.get(group.dataset.index)
    }));
    const split = value => (value || '').split(',').map(item => item.trim()).filter(Boolean);
    return {
      ...fields, revision:editor.revision, variants, launchAt:toMoment(fields.launchAt),
      images:[...form.querySelectorAll('input[name="image"]')].map(input => input.value).filter(Boolean),
      tags:split(fields.tags),relatedIds:new FormData(form).getAll('relatedIds')
    };
  }

  function showStep(form, next) {
    step = next;
    form.querySelectorAll('[data-step]').forEach(node => { node.hidden = Number(node.dataset.step) !== step; });
    document.querySelectorAll('[data-stage-index]').forEach(node => {
      if (Number(node.dataset.stageIndex) === step) node.setAttribute('aria-current','step'); else node.removeAttribute('aria-current');
    });
    form.querySelector('#inv-previous').hidden = step === 0;
    form.querySelector('#inv-continue').hidden = step === 4;
    if (step === 4) form.querySelector('#inventory-preview').innerHTML = reviewMarkup(currentProduct(form));
  }

  function validateStage(form, index) {
    const invalid = [...form.querySelectorAll(`[data-step="${index}"] [name]`)].find(input => !input.checkValidity());
    if (!invalid) return true;
    showStep(form,index);
    invalid.reportValidity();
    return false;
  }

  function waitlistPanel() {
    const { product,interest,delivery,history } = waitlist;
    return `<div class="page-width inner-page inventory-page">
      ${heading(esc(product.name),'Availability alerts and change history.',btn('inv-exit','Back to products'))}
      <div class="detail-grid">
        <section class="panel"><h2>Availability alerts</h2>
          <p>Notifications go to customers’ MilkBee inbox. Email, SMS, and push are pending integration.</p>
          ${interest.length ? interest.map(row => `<div class="list-row"><div><strong>${esc(row.label || 'Any pack')}</strong>
            <p>${row.waiting} waiting</p></div></div>`).join('') : '<p class="muted">No customers are waiting.</p>'}
          ${delivery.map(row => `<div class="list-row"><p>${esc(row.kind)} alerts</p><strong>${row.created} created · ${row.read} read</strong></div>`).join('')}
          ${interest.some(row => row.waiting) ? `<form data-form="inv-notify" class="stack">
            ${select('variantId','Recipients','',[['','All eligible subscribers'],...product.variants.filter(item => item.active).map(item => [item.id,item.label])])}
            ${select('kind','Alert type','restock',[['restock','Restock'],['launch','Launch']])}
            <button class="button primary" type="submit">Review inbox alert</button></form>` : ''}
        </section>
        <section class="panel"><h2>Change history</h2>
          ${history.map(row => `<div class="list-row"><div><strong>${esc(row.action.replaceAll('_',' '))}</strong>
            <p>${prettyDate(row.createdAt.slice(0,10))}${row.details.delta ? ' · ' + (row.details.delta > 0 ? '+' : '') + row.details.delta + ' packs' : ''}</p></div></div>`).join('') || '<p class="muted">No changes recorded yet.</p>'}
        </section>
      </div></div>`;
  }

  function view() {
    if (editor) return wizard();
    if (waitlist) return waitlistPanel();
    if (state.loading || state.error || state.member?.profile?.role !== 'admin') return `<div class="page-width inner-page">
      ${state.loading ? '<div class="loading" role="status">Loading inventory…</div>' : state.error ? loadError()
        : state.mode === 'demo' ? empty('Inventory needs Supabase','Use a staff account in the connected store.') : staffGate('Product and inventory management')}</div>`;
    return `<div class="page-width inner-page inventory-page">
      ${heading('Product and inventory management','Manage catalog, stock, and scheduled promotions.',
        tabs === 'products' ? btn('inv-new','New product','primary') : '')}
      <nav class="market-filter inventory-nav" aria-label="Inventory workspace">
        ${Object.entries(sections).map(([key,label]) => `<a href="inventory.html?tab=${key}" ${tabs === key ? 'aria-current="page"' : ''}>${label}</a>`).join('')}
      </nav>
      ${tabs === 'categories' ? categories() : tabs === 'banners' ? promotions() : table()}
    </div>`;
  }

  async function refreshNotice(message) {
    await reload();
    showToast(message);
  }

  function startEditor(product) {
    editor = product || structuredClone(emptyProduct);
    step = 0;
    render();
    showStep(document.querySelector('.inventory-editor'),0);
    document.querySelector('.inventory-editor input[name="name"]')?.focus();
  }

  function confirmPublication(items, archived = false) {
    if (!items.length) return showToast('Select one or more products first.');
    const hiddenNotice = items.some(item => item.legacyMilk) ? '<p>Hiding a milk product closes new milk bookings for that variety.</p>' : '';
    openDialog(archived ? 'Archive product selection?' : 'Change product status',
      `<p>${items.length} selected product${items.length === 1 ? '' : 's'}</p>${hiddenNotice}
        ${archived ? '<p>Archived products disappear from the shop. Existing orders are preserved.</p>' :
          select('publication','Publication','coming_soon',publicationOptions)}`, {
        confirm:archived?'Archive':'Save status',
        action:async form => {
          await post(root + '/publication',{items:items.map(({id,revision}) => ({id,revision})),publication:archived ? 'archived' : form.get('publication')});
          await refreshNotice(archived ? 'Products archived.' : 'Product status updated.');
        }
      });
  }

  function stockDialog(product) {
    if (!product.variants.length) return openDialog('Stock is per pack', '<p>Add a pack in the product editor before setting inventory.</p>');
    openDialog('Update pack stock', `<div class="stack">${product.variants.map(item => `<fieldset class="inventory-variant">
      <legend>${esc(item.label)} · ${esc(item.sku)}</legend><div class="field-grid">
      ${input('stock-' + item.id,'Stock on hand',item.stock,'type="number" required min="0" max="100000000" step="1"')}
      ${select('override-' + item.id,'Stock override',item.override || '',overrideOptions)}</div>
    </fieldset>`).join('')}${input('reason','Reason for change','','required maxlength="240"')}</div>`, {
      confirm:'Save inventory',
      action:async form => {
        const items = product.variants.filter(item => Number(form.get('stock-' + item.id)) !== item.stock
          || (form.get('override-' + item.id) || null) !== item.override).map(item => ({
            id:item.id,revision:item.revision,stock:Number(form.get('stock-' + item.id)),override:form.get('override-' + item.id) || null
          }));
        if (items.length) await post(root + '/inventory',{ items,reason:form.get('reason') });
        await refreshNotice('Stock saved.');
      }
    });
  }

  function bannerFields(item) {
    return `<div class="stack">
      ${input('title','Title',item.title,'required maxlength="130"')}
      ${textArea('subtitle','Subtitle',item.subtitle,250)}
      ${input('cta','Button label',item.cta || 'Explore products','required maxlength="50"')}
      ${select('theme','Palette',item.theme || 'midnight',[['midnight','Midnight blue'],['oat','Oat'],['orchard','Orchard']])}
      ${select('destination','Destination',item.destination || 'all',[['all','Full catalog'],['upcoming','Coming soon collection'],['category','Category'],['product','Product']])}
      ${select('categoryId','Destination category',item.categoryId || '',categoryOptions())}
      ${select('productId','Destination product',item.productId || '',[['','Choose a product'],...productOptions([item.productId])])}
      ${uploadRow('desktopImage','Desktop image',item.desktopImage)}
      ${uploadRow('mobileImage','Mobile image',item.mobileImage)}
      <div class="field-grid">
        ${input('startAt','Start time (IST)',localDate(item.startAt),'type="datetime-local"')}
        ${input('endAt','End time (IST)',localDate(item.endAt),'type="datetime-local"')}
        ${input('bannerLaunchAt','Promoted launch time (optional, IST)',localDate(item.bannerLaunchAt),'type="datetime-local"')}
        ${input('priority','Display priority',item.priority ?? 0,'type="number" min="-10000" max="10000"')}
        ${check('active','Enable when scheduled',item.active)}
      </div>
      ${btn('inv-preview-banner-draft','Preview unsaved banner','quiet')}
      <div id="banner-draft-preview" hidden></div>
    </div>`;
  }

  const actions = {
    'inv-new': () => startEditor(),
    'inv-exit': () => { editor = null; waitlist = null; render(); },
    'inv-edit': ({id}) => startEditor(lookup(id)),
    'inv-preview': ({id}) => openDialog('Product preview',reviewMarkup(lookup(id),true)),
    'inv-duplicate': ({id}) => openDialog('Duplicate as a draft?', '<p>The copy has new SKUs and starts with zero stock.</p>', {
      confirm:'Duplicate product',action:async () => {
        const {product} = await post(root + '/products/' + encodeURIComponent(id) + '/duplicate');
        await reload();
        startEditor(product);
        showToast('Draft duplicated.');
      }
    }),
    'inv-archive': ({id}) => confirmPublication([lookup(id)],true),
    'inv-archive-selected': () => confirmPublication(selected(),true),
    'inv-publication': () => confirmPublication(selected()),
    'inv-stock': ({id}) => stockDialog(lookup(id)),
    'inv-bulk-stock': () => {
      const variants = selected().flatMap(product => product.variants.filter(item => item.active));
      if (!variants.length) return showToast('Select products with active variants.');
      if (variants.length > 50) return showToast('Select up to 50 variants per adjustment.');
      openDialog('Adjust stock in bulk',`<p>Apply the same change to ${variants.length} active packs. Enter a negative number to deduct stock.</p>
        <div class="stack">${input('delta','Change per variant',0,'type="number" required step="1"')}
        ${input('reason','Adjustment reason','','required maxlength="240"')}</div>`, {
        confirm:'Apply adjustment',action:async form => {
          await post(root + '/inventory',{reason:form.get('reason'),items:variants.map(({id,revision}) => ({id,revision,delta:Number(form.get('delta'))}))});
          await refreshNotice('Inventory adjusted.');
        }
      });
    },
    'inv-category': ({id}) => {
      const item = data().categories.find(category => category.id === id) || {active:true};
      openDialog(id ? 'Edit category' : 'Add category', `<div class="stack">
        ${input('name','Category name',item.name,'required maxlength="100"')}
        ${input('nameTe','Telugu name (optional)',item.nameTe,'maxlength="100"')}
        ${select('parentId','Parent',item.parentId || '',categoryOptions(id).filter(([key]) => !data().categories.find(c => c.id === key)?.parentId).map(([key,label]) => [key,key ? label : 'Top level']))}
        ${uploadRow('image','Category image',item.image)}
        ${input('priority','Display priority',item.priority ?? 0,'type="number" min="-10000" max="10000"')}
        ${check('active','Visible to customers',item.active)}</div>`, {
        confirm:'Save category',action:async () => {
          const values = formValues(document.querySelector('#dialog-form'));
          await (id ? put(root + '/categories/' + encodeURIComponent(id),{...values,revision:item.revision})
            : post(root + '/categories',values));
          await reload();
          showToast('Category saved.');
        }
      });
    },
    'inv-banner': ({id}) => {
      const item = data().banners.find(banner => banner.id === id) || {};
      openDialog(id ? 'Edit promotional banner' : 'New promotional banner',bannerFields(item), {
        confirm:'Save banner',action:async () => {
          const values = formValues(document.querySelector('#dialog-form'));
          const body = {...values,revision:item.revision,startAt:toMoment(values.startAt),endAt:toMoment(values.endAt),
            bannerLaunchAt:toMoment(values.bannerLaunchAt),archived:false};
          await (id ? put(root + '/banners/' + encodeURIComponent(id),body) : post(root + '/banners',body));
          await refreshNotice('Banner saved.');
        }
      });
    },
    'inv-banner-preview': ({id}) => openDialog('Banner preview',Market.banner(data().banners.find(item => item.id === id))),
    'inv-preview-banner-draft': () => {
      const preview = document.querySelector('#banner-draft-preview');
      const values = formValues(document.querySelector('#dialog-form'));
      preview.innerHTML = Market.banner({...values, launchAt:toMoment(values.bannerLaunchAt)});
      preview.hidden = false;
    },
    'inv-banner-toggle': ({id}) => updateBanner(id,item => ({active:!item.active})),
    'inv-banner-nudge': ({id}) => {
      const ordered = data().banners.filter(banner => !banner.archived);
      const rank = ordered.findIndex(banner => banner.id === id);
      if (rank <= 0) return showToast('This banner is already first.');
      return updateBanner(id,() => ({priority:ordered[rank - 1].priority + 1}));
    },
    'inv-banner-archive': ({id}) => openDialog('Archive this banner?', '<p>It will be removed from the storefront rotation.</p>', {
      confirm:'Archive banner',action:() => updateBanner(id,() => ({archived:true,active:false}))
    }),
    'inv-interest': async ({id}) => {
      const [interest,history] = await Promise.all([api(root + '/products/' + encodeURIComponent(id) + '/interest'),
        api(root + '/products/' + encodeURIComponent(id) + '/history')]);
      waitlist = { ...interest,...history,product:lookup(id) };
      render();
    },
    'inv-step': ({direction}) => {
      const form = document.querySelector('.inventory-editor');
      if (Number(direction) > 0 && !validateStage(form,step)) return;
      showStep(form,Math.max(0,Math.min(4,step + Number(direction))));
    },
    'inv-add-variant': () => {
      const variants = document.querySelector('#inventory-variants');
      if (variants.children.length >= 24) return showToast('Add up to 24 variants.');
      const index = Math.max(-1,...[...variants.children].map(node => Number(node.dataset.index))) + 1;
      variants.insertAdjacentHTML('beforeend',variantForm({},index));
      document.querySelector('#inventory-availability').insertAdjacentHTML('beforeend',availabilityForm({},index));
    },
    'inv-remove-variant': (data,button) => {
      const group = button.closest('[data-variant]');
      document.querySelector(`[data-variant-availability][data-index="${group.dataset.index}"]`).remove();
      group.remove();
    },
    'inv-add-image': () => {
      const gallery = document.querySelector('#product-images');
      if (gallery.children.length >= 8) return showToast('Add up to eight product images.');
      gallery.insertAdjacentHTML('beforeend',uploadRow('image','Product image',''));
    },
    'inv-upload': async (data,button) => {
      const row = button.closest('.upload-row');
      const file = row.querySelector('input[type="file"]').files[0];
      const status = row.querySelector('.upload-status');
      if (!file || file.size > 4 * 1024 * 1024 || !['image/jpeg','image/png','image/webp'].includes(file.type)) {
        status.textContent = 'Choose a JPG, PNG, or WebP image up to 4 MB.';
        return;
      }
      status.textContent = 'Uploading image…';
      try {
        const dataUrl = await new Promise((resolve,reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(new Error('Could not read the selected file.'));
          reader.readAsDataURL(file);
        });
        const uploaded = await post(root + '/media',{contentType:file.type,fileBase64:dataUrl.split(',')[1]});
        row.querySelector('[data-photo]').value = uploaded.url;
        status.textContent = 'Image uploaded.';
      } catch (error) {
        status.textContent = error.message;
      }
    }
  };

  async function updateBanner(id, changes) {
    const item = data().banners.find(banner => banner.id === id);
    await put(root + '/banners/' + encodeURIComponent(id),{...item,...changes(item)});
    await refreshNotice('Banner updated.');
  }

  const forms = {
    'inv-save-product': async (form,button) => {
      if (step !== 4) throw new Error('Review the remaining steps before saving.');
      for (let index = 0;index < 4;index++) if (!validateStage(form,index)) return;
      const item = currentProduct(form);
      if (button.value === 'draft') item.publication = 'draft';
      if (button.value === 'publish') { item.publication = 'published'; item.launchAt = null; }
      if (button.value === 'schedule') {
        if (!item.launchAt || Date.parse(item.launchAt) <= Date.now()) {
          showStep(form,2);
          form.querySelector('[name="launchAt"]').focus();
          throw new Error('Choose a future launch time.');
        }
        item.publication = 'coming_soon';
      }
      const save = async () => {
        await (editor.id ? put(root + '/products/' + encodeURIComponent(editor.id),item) : post(root + '/products',item));
        editor = null;
        await refreshNotice('Product saved.');
      };
      if (editor.id && editor.publication === 'published' && item.publication !== 'published') {
        openDialog('Change visibility?', '<p>This may remove the product from the storefront and close new bookings.</p>',
          {confirm:'Save visibility',action:save});
        return;
      }
      await save();
    },
    'inv-notify': async form => {
      const values = formValues(form);
      const id = waitlist.product.id;
      openDialog('Create availability alerts?', '<p>Eligible customers who opted in will receive an entry in their MilkBee inbox.</p>', {
        confirm:'Create alerts',action:async () => {
          const result = await post(root + '/products/' + encodeURIComponent(id) + '/notify',values);
          await actions['inv-interest']({id});
          showToast(result.created ? result.created + ' inbox alerts created.' : 'No eligible subscribers are waiting.');
        }
      });
    }
  };

  function change(input) {
    if (input.id === 'inventory-select-all') {
      document.querySelectorAll('[data-product-select]').forEach(box => { box.checked = input.checked; });
    }
    if (input.id === 'inventory-select-all' || input.matches('[data-product-select]')) {
      const number = selected().length;
      document.querySelector('.inventory-toolbar').hidden = number === 0;
      document.querySelector('#inventory-selected-count').textContent = number + ' selected';
    }
  }

  return { load, view, actions, forms, change };
})();
