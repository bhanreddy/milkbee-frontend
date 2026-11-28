'use strict';

const page = document.body.dataset.page;
const app = document.querySelector('#app');
const dialog = document.querySelector('#dialog');
const toast = document.querySelector('#toast');
const params = new URLSearchParams(location.search);
const files = {
  home: 'index.html', subscriptions: 'subscriptions.html', cod: 'daily-order.html',
  orders: 'orders.html', account: 'account.html', admin: 'admin.html', delivery: 'delivery.html',
  market: 'market.html', product: 'product.html', basket: 'basket.html', inventory: 'inventory.html'
};
const labels = { home: 'Home', subscriptions: 'Subscribe', cod: 'One-time order', orders: 'Orders',
  account: 'Account', admin: 'Dispatch', delivery: 'Courier route', market: 'Shop', basket: 'Cart', inventory: 'Inventory' };
function localRoute(value, allowed = Object.values(files)) {
  if (!value) return null;
  try {
    const url = new URL(value, location.href);
    if (url.origin === location.origin && !url.username && !url.password &&
      (allowed.includes(url.pathname.slice(1)) || (url.pathname === '/' && allowed.includes(files.home)))) {
      return url.pathname + url.search + url.hash;
    }
  } catch { /* Ignore invalid return links. */ }
  return null;
}
const accountHref = (route = location.href) => files.account + '?' + new URLSearchParams({ continue: localRoute(route) || files.home });
const accountLink = accountHref();
const returnRoute = localRoute(params.get('continue'), Object.values(files).filter(file => file !== files.account)) ||
  (Object.hasOwn(files, params.get('next')) && params.get('next') !== 'account'
    ? files[params.get('next')] + (params.get('next') === 'market' && params.get('product')
      ? '?' + new URLSearchParams({ product: params.get('product') }) : '') : null);
const returnPage = Object.keys(files).find(key => files[key] === returnRoute?.split(/[?#]/)[0].replace(/^\//, '')) || 'home';
const validDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value || '') && Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString().slice(0, 10) === value;
const productId = page === 'product' ? params.get('id') : page === 'market' ? params.get('product') : null;
const bookedDate = validDate(params.get('booked')) ? params.get('booked') : null;
const requestedDate = bookedDate || (validDate(params.get('date')) ? params.get('date') : null);
const paths = {
  basket: '<path d="M4 4h2l2.4 11h10.8l2-8H7"/><circle cx="10" cy="19" r="1"/><circle cx="18" cy="19" r="1"/>',
  search: '<circle cx="10.5" cy="10.5" r="5.8"/><path d="m15 15 5 5"/>',
  shield: '<path d="M12 22s7-3 7-10V5l-7-3-7 3v7c0 7 7 10 7 10Z"/><path d="m9 12 2 2 4-4"/>',
  home: '<path d="m3 11 9-7 9 7v9h-6v-6H9v6H3z"/>',
  shop: '<path d="M3 9l2-5h14l2 5v2a3 3 0 0 1-5 2 3 3 0 0 1-4 0 3 3 0 0 1-4 0 3 3 0 0 1-5-2V9Zm2 5v6h14v-6M9 20v-4h6v4M3 9h18"/>',
  bell: '<path d="M5 17h14l-2-3V9a5 5 0 0 0-10 0v5l-2 3Zm5 3h4"/>',
  milk: '<path d="M9 3h6m-5 0v4l-4 5v7a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-7l-4-5V3M6 13h12"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  left: '<path d="m14 6-6 6 6 6"/>',
  right: '<path d="m10 6 6 6-6 6"/>',
  pin: '<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4m8-4v4"/>',
  user: '<circle cx="12" cy="7" r="4"/><path d="M4 21v-1a8 8 0 1 1 16 0v1"/>',
  coin: '<circle cx="12" cy="12" r="9"/><path d="M9 8h6m-6 3h6m-4-3c4 3 1 5-2 5l5 4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  flask: '<path d="M9 3h6m-5 0v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M8 14h8"/>',
  truck: '<path d="M3 6h12v11H3zM15 10h3l3 4v3h-6"/><circle cx="7" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>'
};
const icon = name => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || ''}</svg>`;
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const safeImage = value => typeof value === 'string' && /^(https:\/\/|\/assets\/)/i.test(value) ? esc(value) : '';
const money = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR',
  minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(value ?? 0);
const dateISO = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric',
  month: '2-digit', day: '2-digit' }).format(new Date());
function plusDays(date, amount) {
  const value = new Date(date + 'T12:00:00Z');
  value.setUTCDate(value.getUTCDate() + amount);
  return value.toISOString().slice(0, 10);
}
const tomorrow = plusDays(dateISO(), 1);
const prettyDate = (date, options = { weekday: 'short', day: 'numeric', month: 'short' }) =>
  new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', ...options }).format(new Date(date + 'T12:00:00Z'));
const slotLabel = value => value === 'morning' ? '7:00–8:30 AM' : '5:30–7:00 AM';
const owned = () => Boolean(state.member || state.mode === 'demo');
const staff = () => state.mode === 'demo' || ['admin', 'courier'].includes(state.member?.profile?.role);
const admin = () => state.mode === 'demo' || state.member?.profile?.role === 'admin';
const statusLabel = value => ({ cod_order: 'One-time', subscription: 'Subscription', pending: 'Scheduled' }[value]
  || String(value || 'scheduled').replace(/-/g, ' ').replace(/^./, letter => letter.toUpperCase()));
const issue = value => ['cancelled', 'failed', 'unavailable', 'skipped', 'issue'].includes(value);
const statusTag = (value, label = statusLabel(value)) => `<span class="status ${issue(value) ? 'issue' : esc(value)}">${esc(label)}</span>`;
const link = (href, label, style = 'text-link') => `<a class="${style}" href="${esc(href)}">${esc(label)} ${icon('arrow')}</a>`;
const btn = (action, label, style = 'secondary', attrs = '') =>
  `<button type="button" class="button ${style}" data-action="${action}" ${attrs}>${label}</button>`;
const field = (label, control) => `<label class="field"><span>${label}</span>${control}</label>`;
const nameAttr = (name, value, attrs = '') => `<input name="${name}" value="${esc(value)}" ${attrs}>`;
const dateField = (name, label, value, min = '') => field(label, nameAttr(name, value, `type="date" ${min ? 'min="' + min + '"' : ''} required`));
const goalsHref = files.orders + '#delivery-goals';
const state = {
  mode: null, member: null, loading: true, error: null, products: [], pantry: [], schedule: [], upcomingSchedule: [],
  plans: [], subscriptions: [], goals: [], orders: [], coins: { balance: 0, ledger: [], referrals: [] }, profile: {},
  formMode: params.has('ref') ? 'register' : 'login', authEmail: '', calendarStart: requestedDate || dateISO(), selectedDate: requestedDate,
  opsDate: tomorrow, zone: 'all', showMap: false, driver: '', courierId: null, orderFilter: 'all'
};
let refreshRequest;
let toastTimeout;
let loadingVersion = 0;
let dispatchMap;
let stopTrackingPoll;
let shellIdentity;
let restoredAnchor = false;
const workspace = ['admin', 'delivery', 'inventory'].includes(page);

async function api(path, options = {}, retry = true) {
  const { method = 'GET', body, key, signal = AbortSignal.timeout(25000) } = options;
  const response = await fetch('/api' + path, {
    method, credentials: 'same-origin',
    headers: { Accept: 'application/json', 'X-Daily-Milk-Client': 'web',
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
      ...(key && { 'Idempotency-Key': key }) },
    ...(body !== undefined && { body: JSON.stringify(body) }),
    signal
  });
  if (response.status === 401 && retry && (!path.startsWith('/auth/') || path === '/auth/me')) {
    refreshRequest ||= api('/auth/refresh', { method: 'POST' }, false)
      .then(() => true).catch(() => false).finally(() => { refreshRequest = null; });
    if (await refreshRequest) return api(path, options, false);
  }
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error || 'Request failed.'), { status: response.status, field: data.field });
  return data;
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add('visible');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toast.classList.remove('visible'), 4200);
}

function navLink(key, label = labels[key], glyph = '') {
  const current = page === key ? 'page' : (key === 'market' && ['basket', 'product'].includes(page)) ||
    (key === 'cod' && page === 'subscriptions') ? 'true' : '';
  return `<a href="${files[key]}" ${current ? `aria-current="${current}"` : ''}>${glyph ? icon(glyph) : ''}<span>${label}</span></a>`;
}

function updateBasketBadge() {
  const target = app.querySelector('.basket-link');
  if (!target) return;
  const count = Market.count();
  target.setAttribute('aria-label', count ? `Cart, ${count} ${count === 1 ? 'pack' : 'packs'}` : 'Cart');
  const badge = target.querySelector('.cart-count');
  badge.hidden = !count;
  badge.textContent = count;
}

const initialsFor = name => name?.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();

function shell(content) {
  const initials = initialsFor(state.member?.profile?.name);
  const brand = `<a href="index.html" class="brand" aria-label="MilkBee home"><img class="brand-image" src="/assets/milkbee-header.png" width="497" height="210" alt=""></a>`;
  const pin = Market.deliveryPin();
  return `<header class="site-header">
    ${workspace ? '' : `<div class="store-top"><div class="page-width"><span>${icon('pin')} Delivering in select Hyderabad PIN codes</span><span>${icon('shield')} Cash on delivery</span></div></div>`}
    <div class="header-inner">
      ${brand}
      ${workspace ? `<nav class="main-nav" aria-label="Workspace navigation">${['home', ...(admin() ? ['admin','inventory'] : []), 'delivery'].map(key => navLink(key)).join('')}</nav>`
        : `<form class="store-search" role="search" action="market.html">
          <label class="sr-only" for="global-search">Search all products</label>
          ${icon('search')}<input id="global-search" type="search" name="q" value="${page === 'market' && !productId ? esc(params.get('q')) : ''}" placeholder="Search milk, paneer, ghee and more" maxlength="100">
          <button type="submit">Search</button></form>`}
      <div class="header-actions">
        ${workspace ? '' : `<button type="button" class="account-link pin-link" data-action="delivery-pin">${icon('pin')}<span data-pin-label>${pin ? esc(pin) : 'Delivery PIN'}</span></button>`}
        <a class="account-link header-account" href="${page === 'account' ? files.account : esc(accountLink)}" ${page === 'account' ? 'aria-current="page"' : ''}>${initials && state.mode !== 'demo' ? `<span class="account-initials">${esc(initials)}</span>` : icon('user')}<span>${state.member ? 'Account' : 'Sign in'}</span></a>
        <a class="account-link basket-link" href="${esc(Market.basketHref())}" aria-label="Cart" ${page === 'basket' ? 'aria-current="page"' : ''}>${icon('basket')}<span class="basket-label">Cart</span><span class="cart-count" aria-hidden="true" hidden></span></a>
      </div>
    </div>
    </header>
    <main id="main" tabindex="-1">${content}</main>
    <footer class="site-footer"><div class="footer-inner">
      <div class="footer-brand"><a href="index.html" class="brand" aria-label="MilkBee home"><img class="brand-image-stacked" src="/assets/milkbee-logo-stacked.png" width="264" height="264" alt="" loading="lazy"></a><p>Fresh dairy and pantry staples, delivered in Hyderabad.</p></div>
      <div class="footer-links">${navLink('market', 'Shop all')}${navLink('cod', 'Order milk')}${navLink('subscriptions', 'Subscriptions')}
        ${navLink('orders', 'My orders')}<a href="${files.market}?view=alerts">Stock alerts</a>${btn('lab', 'Batch report', 'quiet')}${admin() ? navLink('admin') + navLink('inventory') : ''}${staff() ? navLink('delivery') : ''}${state.mode === 'demo' ? '<span class="demo-label">Local demo</span>' : ''}</div></div></footer>
    ${workspace ? '' : `<nav class="customer-nav" aria-label="Main navigation">
      ${navLink('home', 'Home', 'home')}${navLink('market', 'Shop', 'shop')}${navLink('cod', 'Milk', 'milk')}
      ${navLink('orders', 'Orders', 'calendar')}${navLink('account', 'Account', 'user')}</nav>`}`;
}

function heading(title, description, action = '') {
  return `<div class="page-heading"><div><h1>${title}</h1>${description ? `<p>${description}</p>` : ''}</div>${action}</div>`;
}

function empty(title, description, action = '') {
  return `<div class="empty"><h2>${title}</h2>${description ? `<p>${description}</p>` : ''}${action}</div>`;
}

function loadingPanel(label, shape = '') {
  return `<div class="loading-panel ${shape}" role="status"><span class="visually-hidden">${label}</span>
    <div class="loading-placeholder" aria-hidden="true"><i></i><i></i><i></i></div></div>`;
}

const backLink = (href, label) => `<a class="text-link market-back" href="${esc(href)}">${icon('left')} ${esc(label)}</a>`;

function bookingHref(date, id) {
  return files.orders + '?' + new URLSearchParams({ booked: date, booking: id });
}

function home() {
  const next = state.schedule.find(day => day.hasScheduledDelivery && day.items.some(item =>
    !['paused', 'delivered', 'cancelled', 'failed', 'skipped'].includes(item.status)));
  return `<div class="home page-width">
    ${Market.homeHero()}
    ${Market.homeCategories()}
    ${next && !state.loading && state.mode !== 'demo' ? `<section class="next-delivery panel"><div><h2>Next delivery</h2>
      <p>${prettyDate(next.date)} · ${next.items.filter(item => !['paused', 'delivered'].includes(item.status)).map(item => esc(item.productName) + ' · ' + (item.quantityLabel || item.quantity + ' L')).join(' / ')}</p></div>
      ${link(files.orders + '?date=' + next.date + '#delivery-calendar', 'Manage deliveries', 'button secondary')}</section>` : ''}
    ${Market.homeCollections()}
    <div class="service-strip">
      <div>${icon('truck')}<span><strong>Morning delivery</strong><small>Choose from two delivery windows</small></span></div>
      <div>${icon('calendar')}<span><strong>Flexible subscriptions</strong><small>Adjust or pause delivery days</small></span></div>
      <div>${icon('flask')}<span><strong>Milk batch information</strong><small><button class="inline-button" data-action="lab">View batch report</button></small></span></div>
    </div>
  </div>`;
}

function loadError() {
  return `<div class="alert" role="alert"><p>${esc(state.error || 'Could not load this page.')}</p>${btn('retry', 'Try again')}</div>`;
}

function contactFields(profile, multilineAddress = false) {
  const address = multilineAddress
    ? `<textarea name="address" autocomplete="street-address" rows="2" maxlength="300" required>${esc(profile.address)}</textarea>`
    : nameAttr('address', profile.address, 'autocomplete="street-address" required maxlength="300"');
  return `${field('Full name', nameAttr('name', profile.name, 'autocomplete="name" required maxlength="100"'))}
    ${field('Mobile number', nameAttr('phone', profile.phone, 'type="tel" inputmode="numeric" autocomplete="tel-national" pattern="[6-9][0-9]{9}" title="10-digit Indian mobile number" required'))}
    <div class="full">${field('Street address', address)}</div>
    ${field('Landmark (optional)', nameAttr('landmark', profile.landmark, 'maxlength="120"'))}
    ${field('PIN code', nameAttr('pincode', profile.pincode, 'inputmode="numeric" autocomplete="postal-code" pattern="[0-9]{6}" required'))}
    ${field('City', nameAttr('city', profile.city || 'Hyderabad', 'autocomplete="address-level2" required maxlength="60"'))}`;
}

function deliveryPreferences(profile) {
  return `${field('Delivery window', `<select name="deliverySlot"><option value="dawn">5:30–7:00 AM</option><option value="morning" ${profile.deliverySlot === 'morning' ? 'selected' : ''}>7:00–8:30 AM</option></select>`)}
    ${field('Packaging', `<select name="bottlePref"><option value="glass">Returnable glass</option><option value="pouch" ${profile.bottlePref === 'pouch' ? 'selected' : ''}>Pouch</option></select>`)}
    <label class="checkbox field-check"><input type="checkbox" name="silentDrop" ${profile.silentDrop ? 'checked' : ''}> Leave at the doorstep without ringing</label>`;
}

function addressFields(profile) {
  return `<div class="field-grid">${contactFields(profile)}${deliveryPreferences(profile)}</div>`;
}

function bookingDateControls(selectedDate) {
  const days = [tomorrow, plusDays(tomorrow, 1), plusDays(tomorrow, 2)];
  return `<div class="booking-date-choices" role="group" aria-label="Quick delivery dates">
    ${days.map((day, index) => btn('booking-date', `<strong>${index === 0 ? 'Tomorrow' : prettyDate(day, { weekday: 'short' })}</strong>
      <small>${prettyDate(day, { day: 'numeric', month: 'short' })}</small>`, 'secondary',
      `data-date="${day}" aria-pressed="${day === selectedDate}"`)).join('')}
    </div>`;
}

function bookingAddress(profile) {
  const ready = profile.name?.trim() && profile.address?.trim() && /^[6-9][0-9]{9}$/.test(profile.phone || '') &&
    /^[0-9]{6}$/.test(profile.pincode || '');
  return `<section class="panel booking-panel"><h2>Delivery address</h2>
    <details class="booking-address" ${ready ? '' : 'open'}>
      <summary><span class="booking-address-pin">${icon('pin')}</span><span class="booking-address-copy">
        <strong id="booking-address-name">Doorstep details</strong><span id="booking-address-line"></span></span>
        <span class="booking-address-edit">Edit ${icon('right')}</span></summary>
      <div class="field-grid booking-address-fields">${contactFields(profile, true)}</div>
    </details></section>`;
}

function updateBookingAddress(form) {
  const target = form.querySelector('#booking-address-line');
  if (!target) return;
  const address = form.elements.address.value.trim();
  const cityAndPin = [form.elements.city.value.trim(), form.elements.pincode.value.trim()].filter(Boolean).join(' ');
  form.querySelector('#booking-address-name').textContent = form.elements.name.value.trim() || 'Doorstep details';
  target.textContent = [address, cityAndPin].filter(Boolean).join(', ');
}

function checkout() {
  const isPlan = page === 'subscriptions';
  const selectedProduct = state.products.find(item => item.id === params.get('product'))?.id || state.products[0]?.id;
  const quantity = Number(params.get('quantity'));
  const selectedQuantity = quantity >= 0.5 && quantity <= 5 && Number.isInteger(quantity * 2) ? quantity : 1;
  const selectedDate = requestedDate && requestedDate >= tomorrow ? requestedDate : tomorrow;
  const plan = state.plans.find(item => item.id === params.get('plan'))?.id || 'weekly';
  const modeHref = file => file + (params.size ? '?' + params : '');
  const milkModes = `<nav class="page-switch" aria-label="Milk delivery type">
    <a href="${esc(modeHref(files.cod))}" ${!isPlan ? 'aria-current="page"' : ''}>One-time delivery</a>
    <a href="${esc(modeHref(files.subscriptions))}" ${isPlan ? 'aria-current="page"' : ''}>Subscription</a></nav>`;
  const title = isPlan ? 'Milk subscriptions' : 'One-time milk delivery';
  const intro = isPlan ? milkModes + heading(title, 'Choose which mornings you’d like milk and when you’d like to begin.',
    link(goalsHref, 'Delivery goals')) : `<header class="booking-intro">${milkModes}
      ${heading(title, 'Choose your milk and a morning delivery date.')}</header>`;
  const quantityControl = `<div class="field"><label for="quantity">Litres per delivery</label><div class="stepper">
    ${btn('quantity', icon('minus'), 'quiet', 'data-change="-0.5" aria-label="Decrease quantity"')}
    <input id="quantity" name="quantity" type="number" value="${selectedQuantity}" min="0.5" max="5" step="0.5" required>
    ${btn('quantity', icon('plus'), 'quiet', 'data-change="0.5" aria-label="Increase quantity"')}
    </div></div>`;
  const milkOptions = state.products.map(item => `<label class="choice ${isPlan ? '' : 'booking-milk-choice'}">
    <input type="radio" name="product" value="${esc(item.id)}" ${item.id === selectedProduct ? 'checked' : ''}>
    <span>${isPlan ? '' : `<span class="booking-milk-photo">${Market.photo(item.img)}<i class="booking-milk-check">${icon('check')}</i></span>`}
      <strong>${esc(item.short || item.name)}</strong><small>${money(item.price)} / litre</small></span></label>`).join('');
  return `<div class="page-width inner-page ${isPlan ? '' : 'milk-booking'}">${intro}
    ${state.loading ? loadingPanel('Loading checkout', 'loading-split') : state.error ? loadError() :
      state.products.length ? `<form id="checkout" class="checkout-grid ${isPlan ? '' : 'booking-grid'}" data-form="checkout">
        <div class="checkout-fields">
          ${isPlan ? `<section class="panel"><fieldset class="choice-field plan-field"><legend>Choose a plan</legend>
            <div class="choice-grid plan-grid">${state.plans.map(item =>
              `<label class="choice"><input type="radio" name="plan" value="${esc(item.id)}" ${item.id === plan ? 'checked' : ''}>
                <span><strong>${esc(item.name)}</strong><small>${esc(item.schedule)}</small><b>${item.deliveryCount} ${item.deliveryCount === 1 ? 'delivery' : 'deliveries'}</b></span></label>`).join('')}
            </div></fieldset></section>` : ''}
          <section class="panel ${isPlan ? '' : 'booking-panel'}"><h2>${isPlan ? 'Delivery details' : 'Choose your milk'}</h2>
            <fieldset class="choice-field ${isPlan ? '' : 'booking-milk-options'}"><legend class="${isPlan ? '' : 'sr-only'}">Milk variety</legend>
              <div class="choice-grid">${milkOptions}</div></fieldset>
            ${isPlan ? `<div class="field-grid order-controls">${quantityControl}
              ${dateField('startDate', 'Start on or after', selectedDate, tomorrow)}</div>`
            : `<div class="booking-quantity">${quantityControl}
              <div class="booking-quick-total"><small>Cash due</small><strong id="booking-preview-total"></strong></div></div>`}
          </section>
          ${isPlan ? (owned() ? `<section class="panel"><h2>Doorstep details</h2>${addressFields(state.profile)}</section>` : '')
            : `<section class="panel booking-panel"><h2>Schedule delivery</h2>
              ${bookingDateControls(selectedDate)}
              <div class="field-grid booking-schedule-fields">${dateField('date', 'Delivery date', selectedDate, tomorrow)}
                ${owned() ? deliveryPreferences(state.profile) : ''}</div>
              </section>${owned() ? bookingAddress(state.profile) : ''}`}
        </div>
        <aside class="panel order-summary"><h2>${isPlan ? 'Plan summary' : 'Order summary'}</h2><div id="checkout-summary" aria-live="polite"></div>
          ${owned() && state.coins.balance > 0 ? `<label class="checkbox redeem"><input type="checkbox" name="redeemCoins"> Use Gold Coins <small>${state.coins.balance} available</small></label>` : ''}
          <p class="payment-note">${isPlan ? 'Your plan ends after the last delivery. MilkBee arranges payment separately.' : 'Pay cash when your milk arrives.'}</p>
          ${owned() ? '<button class="button primary" type="submit">Review booking</button>' :
            `<a class="button primary" id="checkout-sign-in" href="${esc(accountLink)}">Sign in to book ${icon('arrow')}</a>`}
        </aside></form>` : empty('Milk is currently unavailable', 'Check back later.')}</div>`;
}

function updateSummary() {
  const form = document.querySelector('#checkout');
  if (!form) return;
  const payload = new FormData(form);
  const product = state.products.find(item => item.id === payload.get('product'));
  if (!product) return;
  const quantity = Number(payload.get('quantity'));
  const quantityValid = form.elements.quantity.validity.valid;
  const model = state.plans.find(item => item.id === payload.get('plan'));
  const deliveryCount = model?.deliveryCount || 1;
  const selection = new URLSearchParams({ product: product.id });
  if (quantityValid) selection.set('quantity', quantity);
  const date = payload.get('date') || payload.get('startDate');
  if (validDate(date) && date >= tomorrow) selection.set('date', date);
  const plan = model?.id || params.get('plan');
  if (plan) selection.set('plan', plan);
  const signIn = form.querySelector('#checkout-sign-in');
  if (signIn) signIn.href = accountHref(files[page] + '?' + selection);
  document.querySelectorAll('.page-switch a').forEach((anchor, index) => {
    anchor.href = (index ? files.subscriptions : files.cod) + '?' + selection;
  });
  const first = model && validDate(date) ? Array.from({ length: 7 }, (_, offset) => plusDays(date, offset))
    .find(day => model.weekdays.includes(new Date(day + 'T12:00:00Z').getUTCDay())) : null;
  const subtotal = quantityValid ? Math.round(product.price * quantity * deliveryCount * 100) / 100 : null;
  const discount = subtotal !== null && payload.has('redeemCoins')
    ? Math.min(subtotal, state.coins.balance, page === 'cod' ? 20 : 50) : 0;
  const total = subtotal === null ? '—' : money(subtotal - discount);
  const quickTotal = form.querySelector('#booking-preview-total');
  if (quickTotal) quickTotal.textContent = total;
  form.querySelectorAll('[data-action="booking-date"]').forEach(button =>
    button.setAttribute('aria-pressed', String(button.dataset.date === date)));
  updateBookingAddress(form);
  form.querySelector('#checkout-summary').innerHTML = `<dl class="summary-list">
    ${model ? `<div><dt>Plan</dt><dd>${esc(model.name)}</dd></div>
      <div><dt>First delivery</dt><dd>${first ? prettyDate(first) : '—'}</dd></div>` : ''}
    <div><dt>${esc(product.short || product.name)}</dt><dd>${quantityValid ? quantity + ' L' : '—'}${deliveryCount > 1 ? ' × ' + deliveryCount + ' deliveries' : ''}</dd></div>
    ${page === 'cod' ? `<div><dt>Delivery date</dt><dd>${validDate(date) ? prettyDate(date) : '—'}</dd></div>
      ${payload.has('deliverySlot') ? `<div><dt>Delivery window</dt><dd>${slotLabel(payload.get('deliverySlot'))}</dd></div>` : ''}` : ''}
    <div><dt>Subtotal</dt><dd>${subtotal === null ? '—' : money(subtotal)}</dd></div>
    ${discount > 0 ? `<div><dt>Gold Coins</dt><dd>−${money(discount)}</dd></div>` : ''}
    <div class="summary-total"><dt>${page === 'cod' ? 'Cash due' : 'Plan total'}</dt><dd>${total}</dd></div></dl>`;

}

function deliveryGoals() {
  return `<section class="panel delivery-goals" id="delivery-goals" tabindex="-1" aria-labelledby="goals-title">
    <div class="section-heading"><div><h2 id="goals-title">Delivery goals</h2>
      <p>Complete subscription deliveries and claim Gold Coins as you reach each milestone.</p></div></div>
    <div class="goal-grid">${state.goals.map(goal => {
      const next = goal.milestones.find(item => !item.claimed) || goal.milestones.at(-1);
      const progress = Math.min(goal.progress, next.target);
      return `<article class="goal-card">
        <h3>${esc(goal.name)}</h3><p>${esc(goal.description)}</p>
        <label class="goal-progress"><span>${goal.milestones.every(item => item.claimed) ? 'Goal complete' : 'Next milestone'}</span><strong>${progress} / ${next.target} ${esc(goal.unit)}</strong>
          <progress value="${progress}" max="${next.target}"></progress></label>
        <ul class="goal-milestones">${goal.milestones.map(item => `<li>
          <span><strong>${item.target} ${esc(goal.unit)}</strong><small>+${item.coins} Gold Coins</small></span>
          ${item.claimed ? `<span id="claimed-${esc(item.id)}" class="goal-claimed" tabindex="-1">Claimed</span>` : item.claimable
            ? btn('claim-goal', 'Claim', 'secondary', `data-id="${esc(item.id)}" aria-label="Claim ${item.coins} Gold Coins for ${esc(goal.name)}"`)
            : '<span class="goal-pending">In progress</span>'}</li>`).join('')}</ul>
      </article>`;
    }).join('')}</div>
  </section>`;
}

const scheduledOrder = item => ['confirmed', 'pending'].includes(item.status);
const scheduledDelivery = item => item.status === 'scheduled' || scheduledOrder(item);

function deliveryThumb(productId, fallback = 'milk') {
  const image = safeImage(state.products.find(item => item.id === productId)?.img);
  return `<span class="delivery-thumb">${image ? `<img src="${image}" alt="" loading="lazy" decoding="async">` : icon(fallback)}</span>`;
}

function deliveryOverview() {
  const next = state.upcomingSchedule.find(item => item.hasScheduledDelivery);
  const drops = next?.items.filter(scheduledDelivery) || [];
  const first = drops[0];
  const title = next?.isToday ? 'Today’s delivery' : 'Next delivery';
  return `<section class="panel delivery-overview" aria-labelledby="delivery-overview-title">
    <div class="delivery-overview-heading"><span class="delivery-overview-icon">${icon('truck')}</span>
      <div><h2 id="delivery-overview-title">${title}</h2>
        ${next ? `<p>${next.isTomorrow ? 'Tomorrow · ' : ''}${prettyDate(next.date, { weekday: 'long', day: 'numeric', month: 'long' })}</p>` : ''}</div></div>
    ${first ? `<div class="next-drop"><div class="delivery-item-copy">
      <strong>${esc(first.productName || first.product || 'Shop order')}</strong>
      <p>${esc(first.quantityLabel || first.quantity + ' L')} · ${slotLabel(first.slot)}
        ${drops.length > 1 ? ' · +' + (drops.length - 1) + ' more' : ''}</p></div>
      ${btn('view-delivery-day', 'View day', 'secondary', `data-date="${next.date}" aria-label="View ${prettyDate(next.date)} in the calendar"`)}</div>`
      : `<div class="next-drop"><p>No deliveries in the next 30 days.</p><a class="button secondary" href="${files.cod}">Book a delivery</a></div>`}
    <section class="live-tracking no-print" id="live-tracking" hidden></section>
  </section>`;
}

function deliveryDayDetails(day) {
  const title = day ? (day.isToday ? 'Today · ' : '') + prettyDate(day.date) : 'Scheduled deliveries';
  return `<div class="day-detail-heading"><h3>${title}</h3>${day?.items.length ?
    `<span>${day.items.length} ${day.items.length === 1 ? 'delivery' : 'deliveries'}</span>` : ''}</div>
    ${day?.items.length ? day.items.map(item => `<div class="delivery-row">
      ${deliveryThumb(item.product, item.marketplace ? 'basket' : 'milk')}
      <div class="delivery-item-copy"><strong>${esc(item.productName || item.product)}</strong>
        <p>${esc(item.quantityLabel || item.quantity + ' L')} · ${slotLabel(item.slot)}</p>
        <small>${item.type === 'order' ? 'One-time order' : 'Subscription'}</small></div>
      <div class="delivery-row-actions">${statusTag(item.status)}${item.canPause ? btn('pause-day', item.status === 'paused' ? 'Resume' : 'Pause',
        'secondary', `data-id="${esc(item.subId)}" data-date="${day.date}" data-next="${item.status === 'paused' ? 'scheduled' : 'paused'}"`) : ''}</div></div>`).join('')
      : `<div class="delivery-empty"><p>No deliveries scheduled for this day.</p>
        <a class="text-link" href="${files.cod}?${new URLSearchParams(day?.date >= tomorrow ? { date: day.date } : {})}">Book a delivery</a></div>`}`;
}

function deliveryCalendar() {
  const day = state.schedule.find(item => item.date === state.selectedDate) || state.schedule[0];
  const first = state.schedule[0]?.date || state.calendarStart;
  const last = state.schedule.at(-1)?.date || plusDays(first, 6);
  const formatStart = { day: 'numeric', ...(first.slice(0, 7) !== last.slice(0, 7) && { month: 'short' }),
    ...(first.slice(0, 4) !== last.slice(0, 4) && { year: 'numeric' }) };
  return `<section class="panel calendar delivery-calendar" id="delivery-calendar" tabindex="-1" aria-labelledby="delivery-calendar-title">
    <div class="calendar-title"><div><h2 id="delivery-calendar-title">Delivery calendar</h2>
      <p>${prettyDate(first, formatStart)}–${prettyDate(last, { day: 'numeric', month: 'short', year: 'numeric' })}</p></div>
      <div class="row-actions">
        ${btn('calendar-nav', icon('left'), 'secondary icon-button', 'data-step="-7" aria-label="Previous week"')}
        ${btn('calendar-nav', 'Today', 'secondary', 'data-step="0"')}
        ${btn('calendar-nav', icon('right'), 'secondary icon-button', 'data-step="7" aria-label="Next week"')}</div></div>
    <div class="calendar-days" role="group" aria-label="Delivery dates">${state.schedule.map(item => {
      const count = item.itemsCount;
      const label = `${item.isToday ? 'Today, ' : ''}${prettyDate(item.date)}${count ? ', ' + count + (count === 1 ? ' delivery' : ' deliveries') : ''}`;
      return `<button type="button" data-action="pick-day" data-date="${item.date}" aria-pressed="${item.date === day?.date}"
        ${item.isToday ? 'aria-current="date"' : ''} aria-label="${label}">
        <small>${item.isToday ? 'Today' : item.dayName}</small><strong>${item.dayNumber}</strong>
        <span aria-hidden="true" class="day-dot${count ? (item.isPaused ? ' paused-dot' : '') : ' empty-dot'}"></span></button>`;
    }).join('')}</div>
    <div class="day-content" id="delivery-day-details" aria-live="polite">${deliveryDayDetails(day)}</div>
  </section>`;
}

function orderHistoryItems() {
  const orders = [...state.orders].sort((a, b) => b.date.localeCompare(a.date))
    .filter(item => state.orderFilter === 'all' || (state.orderFilter === 'upcoming' ? scheduledOrder(item) : !scheduledOrder(item)));
  const emptyCopy = { all: 'No one-time orders yet.', upcoming: 'No upcoming one-time orders.', history: 'No past one-time orders yet.' };
  if (!orders.length) return `<p class="orders-list-empty">${emptyCopy[state.orderFilter]}</p>`;
  return orders.map(item => `<div class="delivery-row">
    ${deliveryThumb(item.product, item.marketplaceLines?.length ? 'basket' : 'milk')}
    <div class="delivery-item-copy"><strong>${esc(item.productName || state.products.find(p => p.id === item.product)?.name || item.product)}</strong>
      <p>${prettyDate(item.date)} · ${item.marketplaceLines?.length ? item.quantity + (item.quantity === 1 ? ' pack' : ' packs') : item.quantity + ' L'}</p>
      ${item.marketplaceLines?.length ? `<small>${item.marketplaceLines.map(line => esc(line.quantity + ' × ' + line.name + ' · ' + line.label)).join(' / ')}</small>` : ''}
      <b class="order-line-total">${money(item.total)}</b></div>
    <div class="delivery-row-actions">${statusTag(item.status)}${scheduledOrder(item) && !item.codCollected && item.date >= tomorrow ?
      btn('cancel-order', 'Cancel order', 'quiet danger', `data-id="${esc(item.id)}"`) : ''}</div></div>`).join('');
}

function orderSubscriptions() {
  return `<section class="panel orders-list-panel" id="delivery-subscriptions" aria-labelledby="delivery-subscriptions-title">
    <div class="section-heading"><h2 id="delivery-subscriptions-title">Subscriptions</h2><a class="text-link" href="${files.subscriptions}">Add a plan</a></div>
    ${state.subscriptions.length ? [...state.subscriptions].reverse().map(item => {
      const ended = item.lastDeliveryDate < dateISO();
      const status = ended && ['active', 'paused'].includes(item.status) ? 'completed' : item.status;
      const rebook = files.subscriptions + '?' + new URLSearchParams({ product: item.product, plan: item.plan, quantity: item.quantity });
      return `<div class="delivery-row">${deliveryThumb(item.product)}
        <div class="delivery-item-copy"><strong>${esc(state.products.find(p => p.id === item.product)?.name || item.product)}</strong>
          <p>${esc(item.planName)} · ${item.quantity} L per delivery</p>
          <small>${prettyDate(item.firstDeliveryDate)}${item.firstDeliveryDate !== item.lastDeliveryDate ? ' – ' + prettyDate(item.lastDeliveryDate) : ''}
            · ${item.deliveryCount} ${item.deliveryCount === 1 ? 'delivery' : 'deliveries'}</small></div>
        <div class="delivery-row-actions">${statusTag(status)}${item.canPause ? btn('pause-plan', item.status === 'active' ? 'Pause plan' : 'Resume plan', 'secondary',
          `data-id="${esc(item.id)}" data-next="${item.status === 'active' ? 'paused' : 'active'}"`) :
          status === 'completed' && item.canRebook ? `<a class="text-link" href="${esc(rebook)}">Book again</a>` : ''}</div></div>`;
    }).join('') : '<p class="orders-list-empty">No subscriptions yet.</p>'}
  </section>`;
}

function orders() {
  const booking = params.get('booking');
  const confirmedPlan = bookedDate && state.subscriptions.find(item => item.id === booking &&
    (item.firstDeliveryDate || item.startDate) === bookedDate && item.status === 'active');
  const confirmedOrder = bookedDate && state.orders.find(item => item.id === booking &&
    item.date === bookedDate && scheduledOrder(item));
  const isMarket = Boolean(confirmedOrder?.marketplaceLines?.length);
  const canVacation = owned() && state.subscriptions.some(item => item.status === 'active' && item.canPause);
  return `<div class="page-width inner-page orders-page">
    <header class="orders-intro">
      ${heading('Your deliveries', 'Track your milk and manage upcoming deliveries.')}
      ${!state.loading && !state.error && owned() ? `<div class="orders-intro-actions">
        <a class="button primary" href="${files.cod}">Book milk</a>
        ${canVacation ? btn('vacation', icon('calendar') + ' Vacation pause') : ''}</div>` : ''}
    </header>
    ${state.loading ? loadingPanel('Loading deliveries') : state.error ? loadError() : !owned() ?
      empty('See your deliveries and goals', 'Sign in to manage your deliveries and track Gold Coin milestones.', link(accountLink, 'Sign in', 'button primary')) :
      `${confirmedPlan || confirmedOrder ? `<section class="booking-confirmation" aria-label="Booking confirmation" tabindex="-1">
        <span class="confirmation-icon">${icon('check')}</span>
        <div><h2>Booking confirmed</h2><p>${confirmedPlan ? 'Your subscription starts' : 'Delivery scheduled for'}
          <strong>${prettyDate(bookedDate, { weekday: 'long', day: 'numeric', month: 'long' })}</strong>.</p></div>
        ${link(isMarket ? files.market : files.home, isMarket ? 'Keep shopping' : 'Back to home')}
      </section>` : ''}
      <div class="deliveries-layout">
        <div class="deliveries-column">${deliveryOverview()}${deliveryCalendar()}</div>
        <div class="deliveries-column">
          ${orderSubscriptions()}
          <section class="panel orders-list-panel" id="one-time-orders" aria-labelledby="one-time-orders-title">
            <div class="section-heading"><h2 id="one-time-orders-title">One-time orders</h2></div>
            <div class="order-filters" role="group" aria-label="Filter one-time orders">
              ${[['all', 'All'], ['upcoming', 'Upcoming'], ['history', 'History']].map(([key, label]) =>
                btn('filter-orders', label, 'quiet', `data-filter="${key}" aria-pressed="${state.orderFilter === key}"`)).join('')}</div>
            <div id="order-history-items" aria-live="polite">${orderHistoryItems()}</div>
          </section>
        </div>
      </div>
      ${state.goals.length ? deliveryGoals() : ''}`}
  </div>`;
}

function selectDeliveryDay(date) {
  const calendar = app.querySelector('#delivery-calendar');
  const day = state.schedule.find(item => item.date === date);
  if (!day || !calendar || calendar.getAttribute('aria-busy') === 'true') return;
  state.selectedDate = date;
  calendar.querySelectorAll('[data-action="pick-day"]').forEach(button =>
    button.setAttribute('aria-pressed', String(button.dataset.date === date)));
  calendar.querySelector('#delivery-day-details').innerHTML = deliveryDayDetails(day);
}

async function loadDeliveryWeek(start, trigger) {
  const calendar = app.querySelector('#delivery-calendar');
  if (!calendar || calendar.getAttribute('aria-busy') === 'true') return false;
  const version = loadingVersion;
  calendar.setAttribute('aria-busy', 'true');
  try {
    const { schedule } = await api('/deliveries?days=7&from=' + encodeURIComponent(start));
    if (!calendar.isConnected || version !== loadingVersion) return false;
    state.calendarStart = start;
    state.selectedDate = start;
    state.schedule = schedule;
    const restoreFocus = trigger && document.activeElement === trigger;
    calendar.outerHTML = deliveryCalendar();
    if (restoreFocus) app.querySelector(`[data-action="calendar-nav"][data-step="${trigger.dataset.step}"]`)?.focus({ preventScroll: true });
    return true;
  } finally {
    calendar.removeAttribute('aria-busy');
  }
}

function authForm() {
  const register = state.formMode === 'register';
  const destination = returnPage === 'cod' || returnPage === 'subscriptions' ? 'your milk booking' :
    returnPage === 'market' && returnRoute?.includes('view=alerts') ? 'availability alerts' :
    returnPage === 'product' || (returnPage === 'market' && returnRoute?.includes('product=')) ? 'the product you were viewing' :
    ({ basket: 'your cart', orders: 'your orders', market: 'the shop' })[returnPage];
  return `<div class="auth-wrap">${returnRoute ? backLink(returnRoute, 'Back to ' + (destination || labels[returnPage])) : ''}
  <section class="panel account-auth">
    <div class="account-auth-intro"><span class="account-avatar">${icon('user')}</span><h1>${register ? 'Create an account' : 'Sign in'}</h1>
      <p>${destination ? `${register ? 'Create an account' : 'Sign in'} to continue to ${destination}.` :
        register ? 'Book deliveries and track Gold Coins with a MilkBee account.' : 'Manage your deliveries and doorstep preferences.'}</p></div>
    <form data-form="auth" class="stack">
      ${register ? field('Full name', nameAttr('fullName', '', 'autocomplete="name" required maxlength="100"')) : ''}
      ${field('Email address', nameAttr('email', state.authEmail, 'type="email" autocomplete="email" required'))}
      <div class="field"><label for="account-password">Password</label><div class="account-password-field">
        ${nameAttr('password', '', `id="account-password" type="password" autocomplete="${register ? 'new-password' : 'current-password'}" minlength="6" maxlength="128" required`)}
        ${btn('toggle-auth-password', 'Show', 'quiet', 'aria-label="Show password" aria-controls="account-password"')}</div></div>
      ${register ? field('Referral code (optional)', nameAttr('referralCode', params.get('ref'), 'maxlength="80"')) : ''}
      <div class="form-error" role="alert" hidden></div>
      <button class="button primary" type="submit">${register ? 'Create account' : 'Sign in'}</button>
    </form>
    <div class="auth-switch">${btn('auth-mode', register ? 'Already have an account? Sign in' : 'New to MilkBee? Create an account', 'quiet')}</div>
  </section></div>`;
}

function accountDelivery(profile) {
  const cityAndPin = [profile.city, profile.pincode].filter(Boolean).join(' ');
  return `<section class="panel account-delivery" aria-labelledby="account-delivery-title">
    <div class="account-section-heading"><h2 id="account-delivery-title">Delivery details</h2>
      ${btn('edit-delivery-preferences', profile.address ? 'Edit details' : 'Add details', 'secondary')}</div>
    <div class="account-address-card">
      <span class="account-panel-icon">${icon('pin')}</span>
      <div><h3>Delivery address</h3>
        ${profile.address ? `<address>${esc(profile.address)}${profile.landmark ? '<br>' + esc(profile.landmark) : ''}
          ${cityAndPin ? '<br>' + esc(cityAndPin) : ''}</address>` : '<p>Add a delivery address for future orders.</p>'}
        ${profile.phone ? `<p class="account-phone">+91 ${esc(profile.phone)}</p>` : ''}
      </div></div>
    <dl class="account-pref-grid">
      <div><dt>Delivery window</dt><dd>${slotLabel(profile.deliverySlot)}</dd></div>
      <div><dt>Packaging</dt><dd>${profile.bottlePref === 'pouch' ? 'Pouch' : 'Returnable glass'}</dd></div>
      <div><dt>Doorstep drop</dt><dd>${profile.silentDrop ? 'No doorbell' : 'Ring the doorbell'}</dd></div>
    </dl>
  </section>`;
}

function accountCoins() {
  const ledger = state.coins.ledger;
  const rows = entries => `<ul class="ledger account-ledger">${entries.map(item => `<li>
    <div>${esc(item.reason)}<small>${prettyDate(item.date)}</small></div>
    <strong class="${item.amount > 0 ? 'coin-credit' : 'coin-debit'}">${item.amount > 0 ? '+' : ''}${esc(item.amount)}</strong></li>`).join('')}</ul>`;
  return `<section class="panel account-reward-panel" id="gold-coins" tabindex="-1" aria-labelledby="account-wallet-title">
    <div class="account-section-heading"><span class="account-panel-icon">${icon('coin')}</span>
      <div><h2 id="account-wallet-title">Gold Coin activity</h2><p>1 coin = ₹1 off at checkout.</p></div></div>
    ${ledger.length ? rows(ledger.slice(0, 3)) : '<p class="account-empty">No coin activity yet.</p>'}
    ${ledger.length > 3 ? `<details class="account-activity"><summary>Earlier activity (${ledger.length - 3})</summary>${rows(ledger.slice(3))}</details>` : ''}
  </section>`;
}

function accountReferrals() {
  const { referralCode, referrals } = state.coins;
  if (!referralCode) return '';
  return `<section class="panel account-reward-panel" aria-labelledby="account-referrals-title">
    <div class="account-section-heading"><span class="account-panel-icon">${icon('user')}</span>
      <h2 id="account-referrals-title">Refer a friend</h2></div>
    <p>Earn 5 coins for each qualifying paid delivery during their first 10 days, up to one reward per day.</p>
    <div class="account-referral-code"><div><small>Referral code</small><code>${esc(referralCode)}</code></div>
      ${btn('copy-referral', 'Copy referral link', 'secondary')}</div>
    ${referrals?.length ? `<details class="account-activity"><summary>Referral activity (${referrals.length})</summary>
      <ul class="ledger account-ledger">${referrals.map(item => `<li><div>${esc(item.name)}<small>Joined ${prettyDate(item.joined)}</small></div>
        <strong>${item.rewardDates.length} / 10</strong></li>`).join('')}</ul></details>` : ''}
    ${state.mode === 'demo' ? btn('demo-referral', 'Try a referral reward', 'quiet') : ''}
  </section>`;
}

function account() {
  if (state.loading || state.error) return `<div class="page-width inner-page">
    ${heading('Your account')}${state.loading ? loadingPanel('Loading account', 'loading-split') : loadError()}</div>`;
  if (!owned()) return authForm();
  const profile = state.profile;
  const name = profile.name || state.member?.profile?.name || 'MilkBee customer';
  return `<div class="page-width inner-page account-page">
    <header class="account-hero">
      <div class="account-person"><span class="account-avatar" aria-hidden="true">${esc(initialsFor(name)) || icon('user')}</span>
        <div><h1>Your account</h1><p>${esc(name)}</p></div></div>
      <a class="account-wallet-link" href="#gold-coins"><span class="account-wallet-icon">${icon('coin')}</span>
        <span><small>Gold Coins</small><strong>${Number(state.coins.balance).toLocaleString('en-IN')}</strong></span>${icon('right')}</a>
    </header>
    <nav class="account-shortcuts" aria-label="Account shortcuts">
      ${[[files.orders, 'calendar', 'Deliveries'], [goalsHref, 'coin', 'Delivery goals'], [files.market + '?view=alerts', 'bell', 'Stock alerts']]
        .map(([url, glyph, label]) => `<a href="${esc(url)}"><span class="account-panel-icon">${icon(glyph)}</span><span>${label}</span>${icon('right')}</a>`).join('')}
    </nav>
    <div class="account-grid">
      ${accountDelivery(profile)}
      <div class="account-rewards">${accountCoins()}${accountReferrals()}</div>
    </div>
    ${state.mode === 'supabase' ? `<div class="account-session">${btn('logout', 'Sign out', 'secondary')}</div>` : ''}
  </div>`;
}

function staffGate(title) {
  if (!owned()) return empty(title, 'Sign in with your staff account.', link(accountLink, 'Sign in', 'button primary'));
  return empty(title, 'This workspace requires staff access.', link(files.home, 'Back to home'));
}

const selectOptions = (items, selected, first = '') => first + items.map(item =>
  `<option value="${esc(item.id)}" ${item.id === selected ? 'selected' : ''}>${esc(item.name)}${item.van ? ' · ' + esc(item.van) : ''}</option>`).join('');
const mapsLink = (address, coords) => 'https://www.google.com/maps/dir/?api=1&destination=' +
  encodeURIComponent(coords ? coords.lat + ',' + coords.lng : address || '');

function dispatch() {
  if (state.loading || !admin() || state.error) return `<div class="page-width inner-page">
    ${state.loading ? '<div class="loading" role="status">Loading dispatch…</div>' : state.error ? loadError() : staffGate('Dispatch dashboard')}</div>`;
  const metrics = state.metrics;
  const map = state.map;
  const deliveries = state.manifest.filter(row => state.zone === 'all' || row.zone === state.zone);
  return `<div class="page-width inner-page dispatch-page">
    ${heading('Dispatch dashboard', 'Review scheduled drops, cash due, and route assignments.',
      btn('print', 'Print dispatch sheet'))}
    <div class="ops-filters">${dateField('opsDate', 'Dispatch date', state.opsDate)}
      ${field('Delivery zone', `<select id="dispatch-zone">${selectOptions(map.zones, state.zone, '<option value="all">All zones</option>')}</select>`)}
      ${btn('dispatch-map', state.showMap ? 'Hide map' : 'Show map', 'secondary', `aria-expanded="${state.showMap}"`)}
    </div>
    <div class="metrics-grid">${[
      ['Deliveries', state.manifest.length], ['Milk volume', metrics.tomorrowVolumeLitres + ' L'],
      ['Cash to collect', money(metrics.pendingCODAmount)], ['Cash collected', money(metrics.collectedCODAmount)]
    ].map(([label, value]) => `<div><span>${label}</span><strong>${value}</strong></div>`).join('')}</div>
    <section class="panel live-tracking no-print" id="live-tracking" hidden></section>
    ${state.showMap ? `<section class="panel dispatch-map">
      <div class="section-heading"><div><h2>Delivery map</h2><p>Stops with saved coordinates</p></div></div>
      <div id="dispatch-map" aria-label="Delivery map"></div></section>` : ''}
    <section class="panel manifest">
      <div class="section-heading"><div><h2>Delivery manifest</h2><p>${prettyDate(state.opsDate)} · ${deliveries.length} stops</p></div></div>
      ${deliveries.length ? `<div class="table-scroll"><table><thead><tr><th>Recipient</th><th>Products</th><th>Route</th><th>Status</th><th>Cash</th><th class="no-print">Action</th></tr></thead><tbody>
      ${deliveries.map(row => `<tr><th scope="row">${esc(row.recipient)}<small>${esc(row.address)}</small></th>
        <td>${esc(row.product)}<small>${esc(row.quantity)} · ${esc(row.slot)}</small>
          ${row.items?.length ? `<small>${row.items.map(line => esc(line.quantity + ' × ' + line.name + ' · ' + line.label)).join(' / ')}</small>` : ''}</td>
        <td>${esc(row.assignedDriver)}</td><td>${statusTag(row.statusCode, row.statusCode === 'issue' ? 'Issue' : statusLabel(row.statusCode))}</td>
        <td>${row.isCOD ? money(row.amountDue) + (row.codCollected ? ' paid' : ' due') : '—'}</td>
        <td class="no-print"><div class="row-actions"><a class="text-link" href="${esc(mapsLink(row.address, row.coordinates))}" target="_blank" rel="noopener">Map</a>
          ${btn('assign', 'Assign', 'quiet', `data-id="${esc(row.sourceId)}"`)}
          ${row.items?.length && !row.codCollected && row.statusCode !== 'delivered'
            ? btn('cancel-market-dispatch','Cancel order','quiet danger',`data-id="${esc(row.sourceId)}"`) : ''}</div></td></tr>`).join('')}
      </tbody></table></div>` : '<p class="muted">No deliveries match these filters.</p>'}
    </section>
    ${map.zones.length ? `<section class="panel zones"><h2>Delivery zones</h2><div class="zone-list">
      ${map.zones.map(zone => `<div class="list-row"><div><strong>${esc(zone.name)}</strong><p>${esc(map.drivers.find(driver => driver.id === zone.assignedDriverId)?.name || 'Unassigned')}</p></div>
        ${btn('assign-zone', 'Assign route', 'quiet', `data-id="${esc(zone.id)}"`)}</div>`).join('')}</div></section>` : ''}
  </div>`;
}

function courier() {
  if (state.loading || !staff() || state.error) return `<div class="page-width inner-page">
    ${state.loading ? '<div class="loading" role="status">Loading route…</div>' : state.error ? loadError() : staffGate('Courier route')}</div>`;
  const data = state.route;
  const stop = data.stops.find(item => item.id === state.courierId)
    || data.stops.find(item => item.status === 'pending') || data.stops[0];
  const actionable = stop && ['pending', 'scheduled'].includes(stop.status);
  return `<div class="page-width inner-page courier-page">
    ${heading('Courier route', esc(data.route))}
    <div class="ops-filters">${dateField('opsDate', 'Route date', state.opsDate)}
      ${state.drivers?.length ? field('Driver', `<select id="route-driver">${selectOptions(state.drivers, state.driver || state.drivers[0]?.id)}</select>`) : ''}</div>
    <div class="metrics-grid">${[
      ['Remaining', data.pendingCount], ['Delivered', data.completedCount], ['Issues', data.skippedCount], ['Cash due', money(data.codPendingTotal)]
    ].map(([label, value]) => `<div><span>${label}</span><strong>${value}</strong></div>`).join('')}</div>
    ${stop ? `<div class="route-grid">
      <section class="panel stop-card" data-stop="${esc(stop.id)}">
        <div class="section-heading"><div><p class="eyebrow">Stop ${stop.sequence} of ${data.stopsCount}</p><h2>${esc(stop.customerName)}</h2></div>${statusTag(stop.status)}</div>
        <p class="stop-address">${esc(stop.address)}${stop.landmark ? '<br>' + esc(stop.landmark) : ''}</p>
        <div class="row-actions"><a class="button secondary" href="${esc(mapsLink(stop.address, stop.coordinates))}" target="_blank" rel="noopener">${icon('pin')} Directions</a>
          ${stop.phone ? `<a class="button secondary" href="tel:${esc(stop.phone.replace(/[^+0-9]/g, ''))}">Call customer</a>` : ''}</div>
        <dl class="summary-list stop-details"><div><dt>Delivery</dt><dd>${esc(stop.product)} · ${esc(stop.quantity)}</dd></div>
          <div><dt>Window</dt><dd>${esc(stop.slot)}</dd></div><div><dt>Packaging</dt><dd>${esc(stop.bottleType)}</dd></div>
          ${stop.isCOD ? `<div><dt>Cash</dt><dd>${money(stop.amountToCollect)} ${stop.codCollected ? 'collected' : 'due'}</dd></div>` : ''}</dl>
        ${stop.notes ? `<p class="payment-note">${esc(stop.notes)}</p>` : ''}
        ${stop.skipReason ? `<p class="payment-note">${esc(stop.skipReason)}</p>` : ''}
        ${actionable ? `<div class="row-actions stop-actions">
          ${stop.isCOD && !stop.codCollected && stop.amountToCollect > 0 ? btn('collect', 'Record cash collected', 'primary', `data-id="${esc(stop.id)}"`)
          : btn('delivered', 'Mark delivered', 'primary', `data-id="${esc(stop.id)}"`)}
          ${btn('stop-issue', 'Report issue', 'quiet', `data-id="${esc(stop.id)}"`)}
        </div>` : ''}
      </section>
      <section class="panel stop-list"><h2>All stops</h2>
        ${data.stops.map(item => `<button data-action="select-stop" data-id="${esc(item.id)}" aria-pressed="${item.id === stop.id}">
          <span><strong>${esc(item.customerName)}</strong><small>${esc(item.quantity)} · ${item.isCOD ? 'One-time' : 'Subscription'}</small></span>${statusTag(item.status)}</button>`).join('')}
      </section></div>` : empty('No stops scheduled', 'Choose another route date.')}</div>`;
}

function render() {
  stopTrackingPoll?.();
  dispatchMap?.remove();
  dispatchMap = null;
  const previous = document.activeElement;
  const selectorKey = previous?.id || previous?.dataset.action;
  const specs = { ...previous?.dataset };
  const view = { home, subscriptions: checkout, cod: checkout, orders, account, admin: dispatch, delivery: courier,
    market: Market.shopPage, product: Market.shopPage, basket: Market.basketPage, inventory: () => Inventory.view() };
  const identity = JSON.stringify([state.mode, state.member?.profile?.role, state.member?.profile?.name]);
  const content = view[page]();
  if (identity !== shellIdentity) {
    app.innerHTML = shell(content);
    shellIdentity = identity;
  } else {
    app.querySelector('#main').innerHTML = content;
  }
  updateBasketBadge();
  Market.updatePackCount();
  updateSummary();
  mountDispatchMap();
  stopTrackingPoll = mountLiveTracking();
  if (selectorKey) {
    const replacement = document.getElementById(selectorKey) ||
      [...app.querySelectorAll('[data-action]')].find(element => element.dataset.action === selectorKey
        && Object.entries(specs).every(([key, value]) => element.dataset[key] === value));
    replacement?.focus({ preventScroll: true });
  }
  if (!state.loading && !state.error && !restoredAnchor) {
    restoredAnchor = true;
    if (!workspace && !location.hash) app.querySelector('#main > :first-child')?.classList.add('customer-enter');
    if (/^#(?:market-card-[\w-]+|product-actions|product-reviews|review-form|delivery-calendar|delivery-goals|gold-coins)$/.test(location.hash)) {
      const anchor = document.getElementById(location.hash.slice(1));
      anchor?.focus({ preventScroll: true });
      anchor?.scrollIntoView({ block: 'nearest' });
    } else {
      app.querySelector('.booking-confirmation')?.focus({ preventScroll: true });
    }
  }
}

function mountLiveTracking() {
  const panel = document.querySelector('#live-tracking');
  if (!panel) return;
  const customerTracking = page === 'orders';
  panel.innerHTML = `${customerTracking ? '<h3>Courier tracking</h3>' : '<h2>Live delivery vans</h2>'}<div class="live-tracking-routes"></div>`;
  const routes = panel.querySelector('.live-tracking-routes');
  const entries = new Map();
  let latest;
  let timer;
  let request;
  let stopped = false;
  const labels = {
    live: 'Live location', waiting: 'The map will appear when the courier shares their location.',
    acquiring: 'The courier is getting an accurate GPS fix.', delayed: 'The last location update is delayed.'
  };
  const trackingStatuses = { live: 'Live', waiting: 'Location pending', acquiring: 'Locating van', delayed: 'Update delayed' };

  function display(result, offline = false) {
    const drivers = result?.date === dateISO() ? result.routes : [];
    panel.hidden = !drivers.length;
    for (const [id, entry] of entries) {
      if (drivers.some(driver => driver.driverId === id)) continue;
      entry.map?.remove();
      entry.row.remove();
      entries.delete(id);
    }
    for (const { driverId, van, status, position } of drivers) {
      if (!entries.has(driverId)) {
        const row = document.createElement('div');
        row.innerHTML = `<div class="live-route-heading">${customerTracking ? '<h4></h4><span class="tracking-status"></span>' : '<h3></h3>'}</div>
          <p class="muted"></p><div class="live-tracking-map" aria-label="Last reported van location" hidden></div>
          <a class="text-link" target="_blank" rel="noopener" hidden>Open last location in Maps</a>`;
        routes.append(row);
        entries.set(driverId, { row });
      }
      const entry = entries.get(driverId);
      const [routeHeading, detail, target, link] = entry.row.children;
      const [title, badge] = routeHeading.children;
      const age = position ? Date.now() - position.recordedAt : Infinity;
      const live = status === 'live' && age < 30000 && !offline;
      const visible = age < 300000;
      const trackingStatus = status === 'live' && !live ? 'delayed' : status;
      title.textContent = van;
      if (badge) {
        badge.textContent = trackingStatuses[trackingStatus];
        badge.dataset.state = trackingStatus;
      }
      detail.textContent = labels[trackingStatus];
      if (visible) {
        const time = new Date(position.recordedAt).toLocaleTimeString('en-IN', {
          timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', second: '2-digit'
        });
        detail.textContent += ` · ${time} · Accuracy ±${Math.ceil(position.accuracy)} m`;
      }
      target.hidden = !visible || !window.L;
      link.hidden = !visible || Boolean(window.L);
      if (!visible) {
        entry.map?.remove();
        entry.map = null;
        link.removeAttribute('href');
        continue;
      }
      const point = [position.latitude, position.longitude];
      if (!window.L) {
        link.href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(point.join(','));
        continue;
      }
      const color = live ? '#3a6544' : '#636963';
      if (!entry.map) {
        entry.map = L.map(target, { scrollWheelZoom: false }).setView(point, 16);
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        }).addTo(entry.map);
        entry.radius = L.circle(point, { fillOpacity: 0.13 }).addTo(entry.map);
        entry.marker = L.circleMarker(point, { radius: 7, fillOpacity: 1, color: '#fff', weight: 2 }).addTo(entry.map);
      }
      entry.radius.setLatLng(point).setRadius(position.accuracy).setStyle({ color });
      entry.marker.setLatLng(point).setStyle({ fillColor: color });
      if (!entry.map.getBounds().pad(-0.2).contains(point)) entry.map.panTo(point);
    }
  }

  async function poll() {
    if (stopped || document.hidden || request) return;
    clearTimeout(timer);
    request = new AbortController();
    const timeout = setTimeout(() => request.abort(), 8000);
    try {
      const result = await api(page === 'admin' ? '/admin/tracking' : '/deliveries/tracking', { signal: request.signal });
      if (!stopped) display(latest = result);
    } catch (error) {
      if (error.status === 401 || error.status === 403) latest = null;
      if (!stopped) display(latest, true);
    } finally {
      clearTimeout(timeout);
      request = null;
      if (!stopped) timer = setTimeout(poll, 3000);
    }
  }
  document.addEventListener('visibilitychange', poll);
  void poll();
  return () => {
    stopped = true;
    clearTimeout(timer);
    request?.abort();
    document.removeEventListener('visibilitychange', poll);
    for (const entry of entries.values()) entry.map?.remove();
  };
}

function mountDispatchMap() {
  const target = document.querySelector('#dispatch-map');
  if (!target) return;
  const leaflet = window.L;
  target.classList.remove('map-empty');
  target.textContent = '';
  const markers = state.map.markers.filter(marker => marker.coordinates
    && (marker.isDepot || state.zone === 'all' || marker.zone === state.zone));
  const stops = markers.filter(marker => !marker.isDepot);

  if (!leaflet || !stops.length) {
    target.classList.add('map-empty');
    target.textContent = !leaflet ? 'The map is unavailable. Directions are in the manifest.'
      : 'The selected deliveries have no saved map coordinates. Use the address links in the manifest.';
    return;
  }
  const { center, zoom } = state.map;
  dispatchMap = leaflet.map(target, { scrollWheelZoom: false }).setView([center.lat, center.lng], zoom);
  leaflet.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(dispatchMap);
  const colors = { delivered: '#3a6544', pending: '#a86a2e', failed: '#932f2b', paused: '#636963' };
  for (const marker of markers) {
    const point = [marker.coordinates.lat, marker.coordinates.lng];
    const label = document.createElement('span');
    label.textContent = marker.name + (marker.address ? ' · ' + marker.address : '');
    const pin = leaflet.circleMarker(point, { radius: marker.isDepot ? 8 : 6,
      fillColor: colors[marker.markerStatus] || '#253c4e', color: '#fffef9', weight: 1.5, fillOpacity: 1 });
    pin.bindTooltip(label).addTo(dispatchMap);
  }
  if (stops.length > 1) {
    dispatchMap.fitBounds(markers.map(marker => [marker.coordinates.lat, marker.coordinates.lng]), {
      padding: [25, 25], maxZoom: 15, animate: false
    });
  }
}

async function reload({ initial = false, showError = true } = {}) {
  const version = ++loadingVersion;
  state.error = null;
  try {
    if (initial || !state.mode) {
      const [status, member] = await Promise.all([api('/auth/status'), api('/auth/me').catch(error => {
        if (error.status === 401) return null;
        throw error;
      })]);
      if (version !== loadingVersion) return;
      state.mode = status.mode;
      state.member = member;
    }
    const queryDate = '?date=' + state.opsDate;
    const requests = {};
    if (['orders', 'cod', 'subscriptions'].includes(page)) requests.products = api('/products').then(data => data.list);
    if (page === 'subscriptions') requests.plans = api('/subscriptions/plans').then(data => data.plans);
    if (['home','market','product','basket'].includes(page)) {
      requests.marketData = page === 'home' ? Market.load().catch(() => null) : Market.load();
    }
    if (page === 'inventory' && state.member?.profile?.role === 'admin') requests.inventory = Inventory.load();
    if (owned() && ['home', 'orders'].includes(page)) {
      const schedule = api(`/deliveries?days=${page === 'home' ? 30 : 7}&from=${state.calendarStart}`).then(data => data.schedule);
      requests.schedule = page === 'home' ? schedule.catch(() => []) : schedule;
    }
    if (owned() && ['account', 'cod', 'subscriptions', 'basket'].includes(page)) {
      requests.profile = api('/customer').then(data => data.customer);
      requests.coins = api('/coins');
    }
    if (owned() && page === 'orders') {
      requests.upcomingSchedule = api('/deliveries?days=30&from=' + dateISO()).then(data => data.schedule);
      requests.subscriptions = api('/subscriptions').then(data => data.subscriptions);
      requests.goals = api('/subscriptions/goals').then(data => data.goals);
      requests.orders = api('/orders').then(data => data.orders);
    }
    if (page === 'admin' && admin()) {
      requests.metrics = api('/admin/metrics' + queryDate).then(data => data.metrics);
      requests.manifest = api('/admin/manifest' + queryDate).then(data => data.manifest);
      requests.map = api('/admin/customer-map' + queryDate);
    }
    if (page === 'delivery' && staff()) {
      requests.route = api('/courier/route' + queryDate + (state.driver ? '&driverId=' + encodeURIComponent(state.driver) : ''));
      if (admin() && !state.drivers) {
        requests.drivers = api('/admin/customer-map' + queryDate).then(data => data.drivers.filter(driver => driver.active));
      }
    }
    const entries = Object.entries(requests);
    const values = await Promise.all(entries.map(([, promise]) => promise));
    if (version !== loadingVersion) return;
    entries.forEach(([key], index) => { state[key] = values[index]; });
    if (page === 'orders' && !state.selectedDate) {
      state.selectedDate = state.schedule.find(day => day.hasScheduledDelivery)?.date || state.calendarStart;
    }
  } catch (err) {
    if (version !== loadingVersion) return;
    const message = err.name === 'TimeoutError' ? 'The request timed out. Please try again.'
      : err instanceof TypeError ? 'Could not reach MilkBee. Check your connection and try again.' : err.message;
    if (err.status === 401 && !initial) {
      state.member = null;
      render();
    } else if (showError) {
      state.error = message;
    } else {
      showToast(message);
      return;
    }
  }
  state.loading = false;
  render();
}

let dialogAction;
let dialogTrigger;
let dialogBusy = false;
function openDialog(title, body, { action, confirm = 'Continue' } = {}) {
  dialogTrigger = document.activeElement;
  dialogAction = action;
  dialog.innerHTML = `<form id="dialog-form" method="dialog">
    <header><h2 id="dialog-title">${esc(title)}</h2>${btn('close-dialog', icon('close'), 'quiet icon-button', 'aria-label="Close dialog"')}</header>
    <div class="dialog-body">${body}</div><p class="form-error" role="alert" hidden></p>
    <footer>${btn('close-dialog', action ? 'Cancel' : 'Close', 'secondary', action ? '' : 'autofocus')}
      ${action ? `<button type="submit" class="button primary">${esc(confirm)}</button>` : ''}</footer>
  </form>`;
  dialog.setAttribute('aria-labelledby', 'dialog-title');
  dialog.showModal();
}

dialog.addEventListener('cancel', event => { if (dialogBusy) event.preventDefault(); });
dialog.addEventListener('close', () => {
  dialogAction = null;
  if (dialogTrigger?.isConnected && dialogTrigger !== document.body) dialogTrigger.focus({ preventScroll: true });
  dialogTrigger = null;
});
dialog.addEventListener('click', event => {
  if (event.target === dialog && !dialogBusy) dialog.close();
});

const formValues = form => {
  const values = Object.fromEntries(new FormData(form));
  for (const checkbox of form.querySelectorAll('input[type="checkbox"]')) values[checkbox.name] = checkbox.checked;
  return values;
};
const post = (path, body = {}, key) => api(path, { method: 'POST', body, key });
const put = (path, body = {}) => api(path, { method: 'PUT', body });
const checkoutKeys = new Map();
const randomKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), part => part.toString(16).padStart(2, '0')).join('');
async function submitCheckout(form) {
  const payload = formValues(form);
  payload.quantity = Number(payload.quantity);
  const product = state.products.find(item => item.id === payload.product);
  const endpoint = page === 'cod' ? '/orders' : '/subscriptions';
  const encoded = JSON.stringify(payload);
  const key = checkoutKeys.get(encoded) || randomKey();
  checkoutKeys.set(encoded, key);
  openDialog('Review booking', `<p>${page === 'cod' ? esc(payload.name) : `${esc(product?.name)} · ${payload.quantity} L`}</p>
    <p class="muted">${esc(payload.address)}, ${esc(payload.city)} ${esc(payload.pincode)}</p>
    ${form.querySelector('#checkout-summary').innerHTML}`, {
    confirm: 'Confirm booking',
    action: async () => {
      const result = await post(endpoint, payload, key);
      location.assign(bookingHref(result.order?.date || result.subscription?.firstDeliveryDate || payload.date || payload.startDate,
        (result.order || result.subscription).id));
    }
  });
}

async function update(path, payload, method = 'POST', { nextStop = false } = {}) {
  const result = await (method === 'POST' ? post(path, payload) : put(path, payload));
  if (nextStop) state.courierId = null;
  const previousStop = app.querySelector('[data-stop]')?.dataset.stop;
  await reload({ showError: false });
  if (nextStop && previousStop !== app.querySelector('[data-stop]')?.dataset.stop) animateStop();
  showToast(result.message || 'Changes saved.');
}

function animateStop() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  app.querySelector('[data-stop]')?.animate(
    [{ opacity: 0.62, transform: 'translateX(12px)' }, { opacity: 1, transform: 'translateX(0)' }],
    { duration: 230, easing: 'cubic-bezier(.2,.72,.24,1)' });
}

function showError(form, error) {
  const holder = form.querySelector('.form-error');
  if (!holder) return showToast(error.message);
  holder.hidden = false;
  holder.textContent = error.message;
}

async function handleForm(form, button, operation) {
  if (button.disabled) return;
  button.disabled = true;
  form.setAttribute('aria-busy', 'true');
  const notice = form.querySelector('.form-error');
  if (notice) notice.hidden = true;
  try {
    await operation();
  } catch (error) {
    showError(form, error);
  } finally {
    button.disabled = false;
    form.removeAttribute('aria-busy');
  }
}

document.addEventListener('submit', event => {
  const form = event.target;
  const button = event.submitter || form.querySelector('button[type="submit"]');
  if (form.id === 'dialog-form') {
    if (!dialogAction) return;
    event.preventDefault();
    if (dialogBusy) return;
    dialogBusy = true;
    const closeButtons = [...form.querySelectorAll('[data-action="close-dialog"]')];
    closeButtons.forEach(element => { element.disabled = true; });
    handleForm(form, button, async () => {
      await dialogAction(new FormData(form));
      dialog.close();
    }).finally(() => {
      dialogBusy = false;
      closeButtons.forEach(element => { element.disabled = false; });
    });
    return;
  }
  if (!form.dataset.form) return;
  event.preventDefault();
  const custom = Market.forms[form.dataset.form] || (page === 'inventory' && Inventory.forms[form.dataset.form]);
  if (custom) {
    handleForm(form, button, () => custom(form, button));
  } else if (form.dataset.form === 'checkout') {
    submitCheckout(form);
  } else if (form.dataset.form === 'auth') {
    handleForm(form, button, async () => {
      const payload = formValues(form);
      state.authEmail = payload.email;
      const result = await post('/auth/' + state.formMode, payload);
      if (result.confirmationRequired) {
        state.formMode = 'login';
        render();
        showToast(result.message);
        return;
      }
      if (returnRoute) {
        location.assign(returnRoute);
      } else {
        await reload({ initial: true });
      }
    });
  }
});

document.addEventListener('input', event => {
  if (event.target.closest('#checkout') && ['quantity', 'product', 'plan', 'date', 'startDate', 'deliverySlot', 'redeemCoins'].includes(event.target.name)) {
    updateSummary();
  }
  const end = event.target.name === 'startDate' && event.target.closest('#dialog-form')?.elements.endDate;
  if (end && validDate(event.target.value)) {
    end.min = event.target.value;
    end.max = plusDays(end.min, 59);
    if (end.value < end.min) end.value = end.min;
  }
  if (event.target.closest('.booking-address-fields')) updateBookingAddress(event.target.form);
});

document.addEventListener('change', event => {
  const field = event.target;
  Market.change(field);
  if (page === 'inventory') Inventory.change(field);
  if (field.id === 'dispatch-zone') {
    state.zone = field.value;
    render();
  }
  if (field.id === 'route-driver') {
    state.driver = field.value;
    state.courierId = null;
    reload();
  }
  if (field.name === 'opsDate' && field.validity.valid) {
    state.opsDate = field.value;
    state.courierId = null;
    reload();
  }
});

const actions = {
  ...Market.actions,
  retry: () => reload({ initial: true }),
  'close-dialog': () => { if (!dialogBusy) dialog.close(); },
  'auth-mode': () => {
    state.authEmail = app.querySelector('[data-form="auth"] [name="email"]')?.value || '';
    state.formMode = state.formMode === 'login' ? 'register' : 'login';
    render();
    app.querySelector('.auth-wrap input')?.focus();
  },
  'toggle-auth-password': (_data, button) => {
    const input = button.form.elements.password;
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    button.textContent = show ? 'Hide' : 'Show';
    button.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  },
  'edit-delivery-preferences': (_data, button) => {
    const profile = state.profile;
    openDialog('Edit delivery details', `<fieldset class="account-edit-group"><legend>Contact and address</legend>
      <div class="field-grid">${contactFields(profile, true)}</div></fieldset>
      <fieldset class="account-edit-group"><legend>Delivery preferences</legend>
      <div class="field-grid">${deliveryPreferences(profile)}</div></fieldset>`, {
      confirm: 'Save details', action: async data => {
        const result = await put('/customer', { ...Object.fromEntries(data), silentDrop: data.has('silentDrop') });
        state.profile = result.customer;
        if (state.member?.profile) state.member.profile.name = result.customer.name;
        render();
        dialogTrigger = app.querySelector('[data-action="edit-delivery-preferences"]');
        showToast(result.message);
      }
    });
    dialogTrigger = button;
  },
  logout: async () => { await post('/auth/logout'); location.assign('index.html'); },
  lab: async () => {
    const { report } = await api('/lab/report');
    openDialog('Batch report', report ? `<p><strong>${esc(report.batchId)}</strong> · ${prettyDate(report.date)}</p>
      <p class="muted">${report.isSample || state.mode === 'demo' ? 'Sample report' : esc(report.farmLocation || '')}</p>
      <ul class="ledger">${(report.parameters || []).map(row => `<li><span>${esc(row.test)}<small>${esc(row.benchmark)}</small></span><strong>${esc(row.value)}</strong></li>`).join('')}</ul>`
      : '<p>No batch report is available.</p>');
  },
  quantity: ({ change }) => {
    const input = document.querySelector('#quantity');
    input.value = Math.max(0.5, Math.min(5, (Number(input.value) || 1) + Number(change)));
    updateSummary();
  },
  'booking-date': ({ date }, button) => {
    button.form.elements.date.value = date;
    updateSummary();
  },
  'calendar-nav': ({ step }, button) => loadDeliveryWeek(Number(step) ? plusDays(state.calendarStart, Number(step)) : dateISO(), button),
  'pick-day': ({ date }) => selectDeliveryDay(date),
  'view-delivery-day': async ({ date }) => {
    if (app.querySelector('#delivery-calendar')?.getAttribute('aria-busy') === 'true') return;
    if (state.schedule.some(item => item.date === date)) selectDeliveryDay(date);
    else if (!await loadDeliveryWeek(date)) return;
    const calendar = app.querySelector('#delivery-calendar');
    calendar.scrollIntoView({ block: 'nearest' });
    calendar.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
  },
  'filter-orders': ({ filter }, button) => {
    state.orderFilter = filter;
    button.parentElement.querySelectorAll('button').forEach(item =>
      item.setAttribute('aria-pressed', String(item === button)));
    document.querySelector('#order-history-items').innerHTML = orderHistoryItems();
  },
  'claim-goal': async ({ id }) => {
    const result = await post('/subscriptions/goals/' + encodeURIComponent(id) + '/claim');
    await reload({ showError: false });
    const claimed = document.getElementById('claimed-' + id);
    claimed?.focus({ preventScroll: true });
    showToast(result.message);
  },
  'pause-day': ({ id, date, next }) => update('/deliveries/toggle-date', { subId: id, date, state: next }),
  'pause-plan': ({ id, next }) => openDialog(next === 'paused' ? 'Pause this plan?' : 'Resume this plan?',
    '<p>This changes the remaining deliveries in this subscription.</p>',
    { confirm: next === 'paused' ? 'Pause plan' : 'Resume plan', action: () => update('/subscriptions/' + encodeURIComponent(id) + '/toggle', { status: next }, 'PUT') }),
  'cancel-market-dispatch': ({ id }) => openDialog('Cancel marketplace delivery?',
    '<p>Stock and any Gold Coins used will be restored.</p>' + field('Reason', '<textarea name="reason" required maxlength="240"></textarea>'), {
      confirm:'Cancel order', action: data => update('/shop/manage/orders/' + encodeURIComponent(id) + '/cancel', { reason:data.get('reason') })
    }),
  'cancel-order': ({ id }) => openDialog('Cancel this order?', '<p>This removes the delivery from your calendar. Any Gold Coins used on it are refunded.</p>',
    { confirm: 'Cancel order', action: () => update('/orders/' + encodeURIComponent(id) + '/cancel', {}, 'PUT') }),
  vacation: () => openDialog('Pause for a vacation', `<p>Choose the first and last days to pause your active subscription deliveries.</p><div class="field-grid">
    ${dateField('startDate', 'First day', tomorrow, tomorrow)}
    ${field('Last day', nameAttr('endDate', tomorrow, `type="date" min="${tomorrow}" max="${plusDays(tomorrow, 59)}" required`))}</div>`,
    { confirm: 'Pause deliveries', action: data => update('/deliveries/vacation', Object.fromEntries(data)) }),
  'copy-referral': async () => {
    const url = new URL('account.html', location.href);
    url.searchParams.set('ref', state.coins.referralCode);
    try {
      await navigator.clipboard.writeText(url.href);
      showToast('Referral link copied.');
    } catch {
      openDialog('Referral link', `<p>Copy the link below to share it.</p>${nameAttr('referral', url.href, 'readonly aria-label="Referral link"')}`);
    }
  },
  'demo-referral': () => openDialog('Try a referral reward', dateField('date', 'Paid delivery date', tomorrow),
    { confirm: 'Credit demo reward', action: data => update('/coins/simulate-referral', { date: data.get('date'), quantity: 1, paid: true }) }),
  print: () => window.print(),
  'dispatch-map': () => { state.showMap = !state.showMap; render(); },
  assign: ({ id }) => showAssignment('customer', id),
  'assign-zone': ({ id }) => showAssignment('zone', id),
  'select-stop': ({ id }) => { state.courierId = id; render(); animateStop(); },
  collect: ({ id }) => {
    const item = state.route.stops.find(stop => stop.id === id);
    openDialog('Record cash collected?', `<p>Confirm that you received ${money(item.amountToCollect)} from ${esc(item.customerName)}.</p>`,
      { confirm: 'Record cash', action: () => update('/courier/collect-cod', { orderId: id }) });
  },
  delivered: ({ id }) => {
    const item = state.route.stops.find(stop => stop.id === id);
    return update('/courier/mark-delivered', { type: item.type, id, date: state.opsDate }, 'POST', { nextStop: true });
  },
  'stop-issue': ({ id }) => {
    const item = state.route.stops.find(stop => stop.id === id);
    openDialog('Report a delivery issue', `<div class="stack">
      ${field('Status', '<select name="status"><option value="unavailable">Customer unavailable</option><option value="failed">Delivery failed</option><option value="skipped">Stop skipped</option></select>')}
      ${field('Reason', '<textarea name="reason" rows="3" maxlength="300" required></textarea>')}</div>`,
    { confirm: 'Save issue', action: data => update('/courier/update-status',
      { ...Object.fromEntries(data), type: item.type, id, date: state.opsDate }, 'POST', { nextStop: true }) });
  }
};

function showAssignment(type, id) {
  const current = state.map.markers.find(marker => marker.id === id);
  const drivers = state.map.drivers.filter(driver => driver.active);
  if (!drivers.length) return showToast('No active routes are available.');
  openDialog(type === 'zone' ? 'Assign delivery zone' : 'Assign delivery',
    `<div class="stack">${field('Route', `<select name="driverId" required>${selectOptions(drivers)}</select>`)}
      ${type === 'customer' ? field('Zone', `<select name="zoneId">${selectOptions(state.map.zones, current?.zone, '<option value="">Keep current zone</option>')}</select>`) : ''}</div>`,
    { confirm: 'Save assignment', action: data => update('/admin/assign-zone', { ...Object.fromEntries(data), type, id }) });
}

document.addEventListener('click', async event => {
  const button = event.target.closest('button[data-action]');
  if (!button || button.disabled) return;
  const action = actions[button.dataset.action] || (page === 'inventory' && Inventory.actions[button.dataset.action]);
  if (!action) return;
  const immediate = ['quantity', 'booking-date', 'calendar-nav', 'pick-day', 'filter-orders', 'select-stop', 'auth-mode', 'toggle-auth-password', 'close-dialog'].includes(button.dataset.action);
  if (!immediate) button.disabled = true;
  try {
    await action(button.dataset, button);
  } catch (error) {
    showToast(error.message);
  } finally {
    if (!immediate) button.disabled = false;
  }
});

document.querySelector('#map-library')?.addEventListener('load', () => {
  if (state.showMap && !dispatchMap) mountDispatchMap();
});

app.addEventListener('invalid', event => {
  const address = event.target.closest('.booking-address');
  if (address) address.open = true;
}, true);

app.addEventListener('error', event => {
  if (event.target.matches?.('.product-image img, .market-card-media img, .market-gallery-main img, .market-thumbnails img, .category-rail img, .basket-item-image img, .booking-milk-photo img, .delivery-thumb img')) event.target.replaceWith(
    document.createRange().createContextualFragment(icon('basket')));
}, true);

document.body.classList.toggle('customer-page', !workspace);
window.addEventListener('storage', event => {
  if (Market.basketChanged(event.key)) Market.syncBasket();
});
window.addEventListener('pageshow', event => {
  if (event.persisted) Market.syncBasket();
});
render();
reload({ initial: true });
