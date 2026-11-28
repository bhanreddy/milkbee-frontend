const apiHeaders = ['accept', 'authorization', 'content-type', 'idempotency-key', 'x-daily-milk-client'];

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/') {
      url.pathname = '/index.html';
      return env.ASSETS.fetch(new Request(url, request));
    }
    if (url.pathname !== '/api' && !url.pathname.startsWith('/api/')) {
      return env.ASSETS.fetch(request);
    }

    const upstream = new URL(env.CATALYST_ORIGIN);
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
  },
};
