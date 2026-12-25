import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

const defaultHost = Platform.select({
  web: __DEV__ ? 'http://localhost:5001' : '',
  android: __DEV__ ? 'http://10.0.2.2:5001' : '',
  default: __DEV__ ? 'http://localhost:5001' : ''
});
export const API_HOST = (process.env.EXPO_PUBLIC_API_URL || defaultHost).trim().replace(/\/+$/, '');
export const API_BASE_URL = API_HOST + '/api';

const SESSION_KEY = 'daily_milk_session';
const LEGACY_TOKEN = '@daily_milk_auth_token';
let activeSession;
let loadingSession;
let refreshRequest;
let sessionVersion = 0;
let sessionWrite = Promise.resolve();
const checkoutKeys = new Map();
const publicReads = new Map();
const sessionExpiryListeners = new Set();

export function subscribeToSessionExpiry(listener) {
  sessionExpiryListeners.add(listener);
  return () => sessionExpiryListeners.delete(listener);
}

// Queue writes so a pending refresh cannot overwrite logout.
function persistNativeSession(session) {
  const raw = session && JSON.stringify(session);
  const keychainAccessible = session?.lockedRoute
    ? SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY : SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY;
  const write = () => raw
    ? SecureStore.setItemAsync(SESSION_KEY, raw, { keychainAccessible })
    : SecureStore.deleteItemAsync(SESSION_KEY);
  sessionWrite = sessionWrite.then(write, write);
  return sessionWrite;
}

export async function setSession(session, { renewal = false } = {}) {
  if (!renewal) sessionVersion++;
  if (renewal && session && activeSession?.lockedRoute) session.lockedRoute = true;
  activeSession = session?.access_token ? session : null;
  const raw = activeSession ? JSON.stringify(activeSession) : null;
  try {
    if (Platform.OS === 'web') {
      if (raw) window.sessionStorage.setItem(SESSION_KEY, raw);
      else window.sessionStorage.removeItem(SESSION_KEY);
    } else {
      await persistNativeSession(activeSession);
    }
    await AsyncStorage.removeItem(LEGACY_TOKEN);
  } catch {
    // Keep the current session in memory if device storage is unavailable.
  }
}

async function getSession() {
  if (activeSession !== undefined) return activeSession;
  loadingSession ||= (async () => {
    try {
      const raw = Platform.OS === 'web' ? window.sessionStorage.getItem(SESSION_KEY) : await SecureStore.getItemAsync(SESSION_KEY);
      if (raw) return JSON.parse(raw);
      const legacy = await AsyncStorage.getItem(LEGACY_TOKEN);
      return legacy ? { access_token: legacy } : null;
    } catch {
      return null;
    }
  })();
  const stored = await loadingSession;
  if (activeSession === undefined) activeSession = stored;
  return activeSession;
}

export const getAuthToken = async () => (await getSession())?.access_token || null;

async function expireSession(session) {
  if (activeSession !== session) return;
  const clearing = setSession(null);
  sessionExpiryListeners.forEach(listener => listener());
  await clearing;
}

export async function setLockedScreenSession(enabled) {
  const session = await getSession();
  if (session !== activeSession || !session?.access_token) {
    if (enabled) throw new Error('Sign in again to enable locked-screen tracking.');
    return;
  }
  session.lockedRoute = enabled;
  try {
    await persistNativeSession(session);
  } catch (error) {
    session.lockedRoute = false;
    throw error;
  }
}

async function request(path, options = {}, retry = true) {
  if (Platform.OS !== 'web' && !API_HOST) throw new Error('This MilkBee build needs a service URL.');
  const { public: isPublic, signal, ...fetchOptions } = options;
  const session = isPublic ? null : await getSession();
  const version = sessionVersion;
  const token = session?.access_token;
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (signal?.aborted) cancel();
  else signal?.addEventListener('abort', cancel, { once: true });
  const timeout = setTimeout(cancel, 15_000);
  let response;
  let data;
  try {
    response = await fetch(API_BASE_URL + path, {
      ...fetchOptions,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(options.body && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: 'Bearer ' + token }),
        ...options.headers
      }
    });
    data = await response.json().catch(() => null);
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', cancel);
  }
  const protectedRequest = token && (path === '/auth/me' || !path.startsWith('/auth/'));
  if (response.status === 401 && retry && protectedRequest) {
    const latest = await getSession();
    if (latest?.access_token && latest !== session && version === sessionVersion) return request(path, options, false);
    if (version !== sessionVersion) throw Object.assign(new Error('Sign in again to continue.'), { status: 401 });
    const refreshToken = session.refresh_token;
    if (refreshToken) {
      if (refreshRequest?.version !== version) refreshRequest = null;
      const renewal = refreshRequest || { version, pending: null };
      renewal.pending ||= request('/auth/refresh', { method: 'POST', body: JSON.stringify({ refreshToken }), public: true }, false)
        .then(async data => {
          if (activeSession !== session) return false;
          await setSession(data.session, { renewal: true });
          return activeSession === data.session;
        })
        .catch(async error => {
          if (error.status === 401) {
            await expireSession(session);
            return false;
          }
          throw error;
        }).finally(() => { if (refreshRequest === renewal) refreshRequest = null; });
      refreshRequest = renewal;
      if (await renewal.pending && version === sessionVersion) return request(path, options, false);
    }
  }
  if (response.status === 401 && protectedRequest) await expireSession(session);
  if (!response.ok) throw Object.assign(new Error(data?.error || 'Request failed.'), { status: response.status });
  if (!data) throw new Error('MilkBee returned an invalid response. Try again.');
  return data;
}

function readPublic(path, force = false) {
  const current = publicReads.get(path);
  if (current?.pending) return current.pending;
  if (!force && current?.expires > Date.now()) return Promise.resolve(current.value);
  const pending = request(path, { public: true }).then(value => {
    publicReads.set(path, { value, expires: Date.now() + 30_000 });
    return value;
  }).catch(error => {
    publicReads.delete(path);
    throw error;
  });
  publicReads.set(path, { pending });
  return pending;
}

async function checkout(path, payload) {
  const token = await getAuthToken();
  const body = JSON.stringify(payload);
  const address = path + body;
  const cached = checkoutKeys.get(address);
  const key = cached?.token === token ? cached.key : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
  checkoutKeys.set(address, { key, token });
  try {
    const data = await request(path, { method: 'POST', body, headers: { 'Idempotency-Key': key } });
    checkoutKeys.delete(address);
    return data;
  } catch (error) {
    if (error.status >= 400 && error.status < 500) checkoutKeys.delete(address);
    throw error;
  }
}

async function writeMarketplaceAdmin(path, body, method = 'POST') {
  const result = await request('/shop/manage/' + path, { method, body: JSON.stringify(body) });
  publicReads.delete('/shop/storefront');
  publicReads.delete('/products');
  return result;
}

export const api = {
  // Supabase Auth via Node.js/Express Backend Proxy
  register: (payload) => request('/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload)
  }),
  login: (payload) => request('/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload)
  }),
  getMe: () => request('/auth/me'),
  logout: () => request('/auth/logout', { method: 'POST' }),
  getAuthStatus: () => request('/auth/status'),
  getHelpPage: (slug, signal) => request('/help/' + encodeURIComponent(slug), { public: true, signal }),
  sendHelpRequest: (slug, data) => request('/help/' + encodeURIComponent(slug), {
    method: 'POST', public: true, body: JSON.stringify(data)
  }),
  getSupportRequests: (offset, signal) => request('/admin/support-requests?offset=' + offset, { signal }),
  closeSupportRequest: id => request('/admin/support-requests/' + encodeURIComponent(id), { method: 'DELETE' }),

  // Supabase Storage via Backend Proxy
  getStorageFiles: (folder = '') => request(`/storage/files${folder ? `?folder=${folder}` : ''}`),
  getStorageUrl: (path) => request(`/storage/url/${path}`),
  uploadStorageFile: (payload) => request('/storage/upload', {
    method: 'POST',
    body: JSON.stringify(payload)
  }),

  // Products & Pantry
  getProducts: force => readPublic('/products', force),
  getPantry: () => request('/products/pantry'),
  getHeroCards: () => request('/products/hero-cards'),

  // Customer Profile
  getCustomer: () => request('/customer'),
  updateCustomer: (data) => request('/customer', {
    method: 'PUT',
    body: JSON.stringify(data)
  }),

  // Coins & Gold Club
  getCoins: () => request('/coins'),
  redeemCoins: (amount, reason) => request('/coins/redeem', {
    method: 'POST',
    body: JSON.stringify({ amount, reason })
  }),
  simulateReferral: () => request('/coins/simulate-referral', {
    method: 'POST'
  }),

  // Subscriptions
  getSubscriptionPlans: force => readPublic('/subscriptions/plans', force),
  getStoreSettings: force => readPublic('/system/store-settings', force),
  getDeliveryGoals: () => request('/subscriptions/goals'),
  claimDeliveryGoal: id => request(`/subscriptions/goals/${encodeURIComponent(id)}/claim`, { method: 'POST' }),
  getSubscriptions: (owner) => request(owner ? `/subscriptions?owner=${owner}` : '/subscriptions'),
  createSubscription: (payload) => checkout('/subscriptions', payload),
  toggleSubscription: (id, status) => request(`/subscriptions/${id}/toggle`, {
    method: 'PUT',
    body: JSON.stringify({ status })
  }),

  // COD Orders
  getOrders: (owner) => request(owner ? `/orders?owner=${owner}` : '/orders'),
  createOrder: (payload) => checkout('/orders', payload),
  cancelOrder: (id) => request(`/orders/${id}/cancel`, {
    method: 'PUT'
  }),

  // Delivery Calendar & Pauses
  getDeliveries: (days = 14, from, signal) => request(`/deliveries?days=${days}${from ? '&from=' + encodeURIComponent(from) : ''}`, { signal }),
  getDeliveryTracking: signal => request('/deliveries/tracking', { signal }),
  getDispatchTracking: signal => request('/admin/tracking', { signal }),
  toggleDeliveryDate: (date, subId, state) => request('/deliveries/toggle-date', {
    method: 'POST',
    body: JSON.stringify({ date, subId, state })
  }),
  setVacation: (startDate, endDate, subId) => request('/deliveries/vacation', {
    method: 'POST',
    body: JSON.stringify({ startDate, endDate, subId })
  }),

  // Lab Report
  getLabReport: signal => request('/lab/report', { signal }),

  // Admin Cockpit & Map Blueprint
  getAdminMetrics: (date, signal) => request('/admin/metrics' + (date ? '?date=' + encodeURIComponent(date) : ''), { signal }),
  getAdminManifest: (date, signal) => request('/admin/manifest' + (date ? '?date=' + encodeURIComponent(date) : ''), { signal }),
  getAdminCustomerMap: (params = {}, signal) => {
    const q = new URLSearchParams(params).toString();
    return request(`/admin/customer-map${q ? `?${q}` : ''}`, { signal });
  },
  getAdminBlueprint: (params = {}, signal) => {
    const q = new URLSearchParams(params).toString();
    return request(`/admin/blueprint${q ? `?${q}` : ''}`, { signal });
  },
  updatePincode: (zoneId, pin, remove) => request(
    `/admin/zones/${encodeURIComponent(zoneId)}/pincodes/${encodeURIComponent(pin)}`,
    { method: remove ? 'DELETE' : 'PUT' }
  ),
  assignZoneOrDriver: (payload) => request('/admin/assign-zone', {
    method: 'POST',
    body: JSON.stringify(payload)
  }),
  getAdminDrivers: signal => request('/admin/drivers', { signal }),
  saveHeroCard: async (card, id) => {
    const result = await request('/admin/hero-cards' + (id ? '/' + encodeURIComponent(id) : ''), {
      method: id ? 'PUT' : 'POST', body: JSON.stringify(card)
    });
    publicReads.delete('/shop/storefront');
    return result;
  },
  deleteHeroCard: async id => {
    const result = await request('/admin/hero-cards/' + encodeURIComponent(id), { method: 'DELETE' });
    publicReads.delete('/shop/storefront');
    return result;
  },

  getAdminRecords: (path, params = {}, signal) => request('/admin/management/' + path + '?' + new URLSearchParams(params), { signal }),
  writeAdminRecord: (path, body, method = 'PUT') => request('/admin/management/' + path, { method, body: JSON.stringify(body) }),
  saveStoreSettings: async (section, body) => {
    const result = await request('/admin/management/settings/' + section, { method: 'PUT', body: JSON.stringify(body) });
    for (const path of ['/shop/storefront', '/system/store-settings', '/subscriptions/plans']) publicReads.delete(path);
    return result;
  },
  adjustAdminCoins: (id, body) => checkout('/admin/management/customers/' + encodeURIComponent(id) + '/coins', body),
  getAdminProducts: (params = {}, signal) => request('/shop/manage/products?' + new URLSearchParams(params), { signal }),
  getAdminProduct: id => request('/shop/manage/products/' + encodeURIComponent(id)),
  getMarketplaceAdmin: (path, signal) => request('/shop/manage/' + path, { signal }),
  writeMarketplaceAdmin,
  getAdminReviews: (id, page) => request('/shop/manage/products/' + encodeURIComponent(id) + '/reviews?' + new URLSearchParams({ page, limit: 10 })),
  moderateAdminReview: (id, review, reason) => request('/shop/manage/products/' + encodeURIComponent(id) + '/reviews/' + encodeURIComponent(review), {
    method: 'DELETE', body: JSON.stringify({ reason })
  }),
  adjustAdminInventory: body => writeMarketplaceAdmin('inventory', body),
  updateAdminPublication: body => writeMarketplaceAdmin('publication', body),

  // Courier Route & Automated Navigation
  getCourierRoute: (date, driverId, signal) => {
    const params = new URLSearchParams();
    if (date) params.append('date', date);
    if (driverId) params.append('driverId', driverId);
    const q = params.toString();
    return request(`/courier/route${q ? `?${q}` : ''}`, { signal });
  },
  updateDeliveryStatus: (payload) => request('/courier/update-status', {
    method: 'POST',
    body: JSON.stringify(payload)
  }),
  shareCourierLocation: (action, payload, signal) => request('/courier/tracking/' + action, {
    method: 'POST', body: JSON.stringify(payload), signal
  }),
  syncOfflineQueue: (updates) => request('/courier/sync-offline', {
    method: 'POST',
    body: JSON.stringify({ updates })
  }),
  collectCOD: (orderId) => request('/courier/collect-cod', {
    method: 'POST',
    body: JSON.stringify({ orderId })
  }),
  markDelivered: (type, id, date) => request('/courier/mark-delivered', {
    method: 'POST',
    body: JSON.stringify({ type, id, date })
  }),

  getStorefront: force => readPublic('/shop/storefront', force),
  getMarket: (params = {}, signal) => request('/shop/catalog?' + new URLSearchParams(params).toString(), { signal, public: true }),
  getMarketCategories: () => request('/shop/categories'),
  getMarketBanners: () => request('/shop/banners'),
  getMarketProduct: (id, signal) => request('/shop/products/' + encodeURIComponent(id), { signal, public: true }),
  checkDelivery: (pin, signal) => request('/shop/delivery/' + encodeURIComponent(pin), { signal, public: true }),
  getProductReviews: (id, page = 1, signal) => request('/shop/products/' + encodeURIComponent(id) + '/reviews?page=' + page, { signal }),
  getOwnProductReview: (id, signal) => request('/shop/products/' + encodeURIComponent(id) + '/reviews/mine', { signal }),
  reportReview: (id, review, reason) => request('/shop/products/' + encodeURIComponent(id) + '/reviews/' + encodeURIComponent(review) + '/report', {
    method: 'POST', body: JSON.stringify({ reason })
  }),
  saveProductReview: (id, review) => request('/shop/products/' + encodeURIComponent(id) + '/reviews/mine', {
    method: 'PUT', body: JSON.stringify(review)
  }),
  removeProductReview: id => request('/shop/products/' + encodeURIComponent(id) + '/reviews/mine', { method: 'DELETE' }),
  getMarketInterest: () => request('/shop/interest'),
  setMarketInterest: (id, variantId, active) => request('/shop/interest/' + encodeURIComponent(id), {
    method: 'PUT', body: JSON.stringify({ variantId, active })
  }),
  getMarketInbox: () => request('/shop/notifications'),
  readMarketAlert: id => request('/shop/notifications/' + encodeURIComponent(id) + '/read', { method: 'PUT' }),
  quoteMarket: (lines, signal) => request('/shop/cart/quote', { method: 'POST', body: JSON.stringify({ lines }), signal, public: true }),
  bookMarket: payload => checkout('/shop/orders', payload),

  // System
  resetData: () => request('/system/reset', { method: 'POST' }),
  healthCheck: () => request('/system/health')
};
