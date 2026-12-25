const assert = require('node:assert/strict');
const { once } = require('node:events');
const { readFile } = require('node:fs/promises');
const path = require('node:path');
const test = require('node:test');

process.env.DATA_MODE = 'demo';
process.env.NODE_ENV = 'test';
process.env.SERVE_STOREFRONT = 'true';
const app = require('../server');

test('Express serves Expo routes and redirects old links without catching API or asset requests', async t => {
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const entry = await readFile(path.join(__dirname, '../../mobile/dist/index.html'), 'utf8').catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  });

  for (const route of ['/', '/shop?view=cart', '/cart', '/plans', '/one-time', '/deliveries', '/account', '/auth',
    '/admin', '/courier', '/inventory?tab=banners', '/management']) {
    const response = await fetch(base + route);
    assert.equal(response.status, entry ? 200 : 503, route);
    if (entry) assert.equal(await response.text(), entry, route);
    else assert.match(await response.text(), /web build is missing/, route);
  }

  for (const [oldUrl, route] of [
    ['/index.html', '/'],
    ['/inventory.html?tab=banners', '/inventory?tab=banners'],
    ['/product.html?id=a2-cow&variant=pack', '/shop?variant=pack&productId=a2-cow'],
    ['/basket.html', '/shop?view=cart'],
    ['/orders.html?date=2026-12-03', '/deliveries?date=2026-12-03&deliveryDate=2026-12-03'],
    ['/account.html?ref=DM-123', '/auth?ref=DM-123&register=true']
  ]) {
    const response = await fetch(base + oldUrl, { redirect: 'manual' });
    assert.equal(response.status, 302, oldUrl);
    assert.equal(response.headers.get('location'), route, oldUrl);
  }

  const api = await fetch(base + '/api');
  assert.equal((await api.json()).status, 'online');
  const image = await fetch(base + '/assets/milk-classic-cow.jpg');
  assert.equal(image.status, 200);
  assert.deepEqual(Buffer.from(await image.arrayBuffer()),
    await readFile(path.join(__dirname, '../../mobile/public/assets/milk-classic-cow.jpg')));
  for (const route of ['/api/missing', '/_expo/missing.js', '/assets/missing.jpg', '/legacy-web/index.html', '/app.js']) {
    const response = await fetch(base + route);
    assert.equal(response.status, 404, route);
    assert.match(response.headers.get('content-type'), /application\/json/, route);
  }
});
