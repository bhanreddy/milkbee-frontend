const apiHeaders = ['accept', 'authorization', 'content-type', 'idempotency-key', 'x-daily-milk-client'];
const legacyRoutes = new Map([
  ['/index.html', '/'], ['/subscriptions.html', '/plans'], ['/daily-order.html', '/one-time'],
  ['/orders.html', '/deliveries'], ['/account.html', '/account'], ['/admin.html', '/admin'],
  ['/delivery.html', '/courier'], ['/market.html', '/shop'], ['/product.html', '/shop'],
  ['/basket.html', '/cart'], ['/inventory.html', '/inventory'],
]);
const screens = new Set([...legacyRoutes.values(), '/auth', '/management']);
const publicPages = new Set(['/privacy', '/delete-account', '/delete-data', '/support', '/terms']);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api' || url.pathname.startsWith('/api/') ||
        publicPages.has(url.pathname.replace(/\/$/, ''))) {
      return proxyExpress(request, url, env.CATALYST_ORIGIN);
    }
    if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 404 });

    const legacy = legacyRoutes.get(url.pathname);
    if (legacy) {
      const params = url.searchParams;
      if (legacy === '/shop') {
        const product = params.get('id') || params.get('product');
        if (product) params.set('productId', product);
      }
      if (legacy === '/deliveries') {
        const date = params.get('booked') || params.get('date');
        if (date) params.set('deliveryDate', date);
      }
      url.pathname = legacy;
      if (legacy === '/account' && params.has('ref')) {
        url.pathname = '/auth';
        params.set('register', 'true');
      }
      return Response.redirect(url.href, 302);
    }

    // Only Expo screens get the shell. Missing files keep their real 404s.
    if (screens.has(url.pathname.replace(/\/$/, '') || '/')) {
      url.pathname = '/index.html';
      request = new Request(url, request);
    }
    return env.ASSETS.fetch(request);
  },
};

async function proxyExpress(request, url, origin) {
  const upstream = new URL(origin);
  upstream.pathname = url.pathname;
  upstream.search = url.search;
  const headers = new Headers();
  for (const name of apiHeaders) {
    const value = request.headers.get(name);
    if (value !== null) headers.set(name, value);
  }
  const sessionCookies = (request.headers.get('cookie') || '').split(';')
    .map(cookie => cookie.trim()).filter(cookie => /^dm_(access|refresh)=/.test(cookie));
  if (sessionCookies.length) headers.set('cookie', sessionCookies.join('; '));

  try {
    return await fetch(upstream, {
      method: request.method,
      headers,
      body: request.body,
      redirect: 'manual',
      cache: 'no-store',
    });
  } catch {
    return Response.json({ success: false, error: 'MilkBee is temporarily unavailable.' }, {
      status: 502,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
}
