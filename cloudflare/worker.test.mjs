import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, test } from 'node:test';
import { Miniflare, Response } from 'miniflare';

// Exercise the actual cf build, with an isolated stand-in for Catalyst.
const output = '.cloudflare/output/v1/workers/default';
const config = JSON.parse(await readFile(output + '/worker.config.json', 'utf8'));
const { mainModule } = config.manifest;
const contents = await readFile(output + '/bundle/' + mainModule, 'utf8');
config.manifest = { mainModule, modules: { [mainModule]: { type: 'esm', contents } } };
config.assets.hasUserWorker = true;
config.assets.directory = output + '/assets';
config.env.CATALYST_ORIGIN.value = 'https://express.test';

async function echoRequest(request) {
  return Response.json({
    url: request.url, method: request.method, body: await request.text(),
    headers: Object.fromEntries(request.headers),
  }, { status: request.url.endsWith('/missing') ? 404 : 200, headers: { 'Cache-Control': 'no-store' } });
}

const runtime = new Miniflare({
  workers: [{ config, dev: { outboundService: { type: 'fetcher', handler: echoRequest } } }],
});
after(() => runtime.dispose());
const request = (path, options) => runtime.dispatchFetch('https://milkbee.test' + path, options);

test('direct screen visits serve the Expo shell and its scripts and catalog images load', async () => {
  const html = await readFile('mobile/dist/index.html', 'utf8');
  for (const path of ['/', '/shop?productId=milk', '/cart', '/plans', '/one-time', '/deliveries',
    '/account', '/auth?ref=DM-123', '/admin', '/courier', '/inventory/', '/management']) {
    const response = await request(path, { headers: { 'Sec-Fetch-Mode': 'navigate' } });
    assert.equal(response.status, 200, path);
    assert.equal(await response.text(), html, path);
  }
  const scripts = [...html.matchAll(/<script src="(\/_expo\/[^"]+\.js)"/g)];
  assert.ok(scripts.length);
  for (const [, path] of scripts) {
    const script = await request(path);
    assert.equal(script.status, 200, path);
    assert.match(script.headers.get('content-type'), /javascript/);
    assert.ok((await script.arrayBuffer()).byteLength);
  }
  const image = await request('/assets/milk-classic-cow.jpg', { method: 'HEAD' });
  assert.match(image.headers.get('content-type'), /image\/jpeg/);
});

test('old links redirect and missing files never return the app', async () => {
  const legacy = await request('/account.html?ref=DM-123', { redirect: 'manual' });
  assert.equal(legacy.status, 302);
  assert.equal(legacy.headers.get('location'), 'https://milkbee.test/auth?ref=DM-123&register=true');
  for (const path of ['/_expo/missing.js', '/assets/missing.jpg', '/app.js', '/backend/server.js', '/unknown']) {
    assert.equal((await request(path, { headers: { 'Sec-Fetch-Mode': 'navigate' } })).status, 404, path);
  }
  assert.equal((await request('/shop', { method: 'POST' })).status, 404);
});

test('Express receives the original API request and controls the response', async () => {
  for (const path of ['/api', '/api/missing', '/privacy', '/delete-account', '/delete-data', '/support', '/terms', '/privacy/']) {
    const response = await request(path);
    assert.equal(response.status, path === '/api/missing' ? 404 : 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal((await response.json()).url, 'https://express.test' + path);
  }
  const form = await request('/delete-account', {
    method: 'POST', body: 'confirm=yes', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  });
  const submitted = await form.json();
  assert.equal(submitted.url, 'https://express.test/delete-account');
  assert.equal(submitted.body, 'confirm=yes');
  assert.equal(submitted.headers['content-type'], 'application/x-www-form-urlencoded');
  const response = await request('/api/orders?day=1', {
    method: 'POST', body: '{}',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer test', 'Idempotency-Key': 'abc',
      Cookie: 'other=ignore; dm_access=one; dm_refresh=two' },
  });
  const upstream = await response.json();
  assert.equal(upstream.url, 'https://express.test/api/orders?day=1');
  assert.equal(upstream.method, 'POST');
  assert.equal(upstream.body, '{}');
  assert.equal(upstream.headers.authorization, 'Bearer test');
  assert.equal(upstream.headers['idempotency-key'], 'abc');
  assert.equal(upstream.headers.cookie, 'dm_access=one; dm_refresh=two');
});
