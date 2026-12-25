const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { checkRelease, checkAndroidConfig } = require('../../mobile/scripts/check-release');
process.env.NODE_ENV = 'test';
process.env.DATA_MODE = 'demo';
process.env.SERVE_STOREFRONT = 'false';
const app = require('../server');

test('Firebase configuration must include a complete client for the Android package', () => {
  const android = { package: 'test.milkbee.app' };
  const client = {
    client_info: { android_client_info: { package_name: android.package }, mobilesdk_app_id: 'fixture' },
    api_key: [{ current_key: 'fixture' }]
  };
  const services = { project_info: { project_id: 'fixture' }, client: [{}, client] };
  checkAndroidConfig(android, services);
  assert.throws(() => checkAndroidConfig({ package: 'test.milkbee.other' }, services), /test.milkbee.other/);
  assert.throws(() => checkAndroidConfig(android, { ...services, client: [{ ...client, api_key: [] }] }), /Firebase/);
});

test('privacy and account deletion are public on API-only hosts and require actual contact settings', async t => {
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  const authStatus = () => fetch(origin + '/api/auth/status').then(response => response.json());
  process.env.SUPPORT_EMAIL = '';
  assert.equal((await authStatus()).privacyAvailable, false);
  assert.equal((await fetch(origin + '/privacy')).status, 503);
  Object.assign(process.env, {
    SUPPORT_EMAIL: 'help@milkbee.test.in', PRIVACY_EMAIL: 'privacy@milkbee.test.in',
    BUSINESS_NAME: 'Dairy & <Co>', DELETION_TIMEFRAME: 'Within 30 days',
    DATA_RETENTION_POLICY: 'Retain receipts only.'
  });
  assert.equal((await authStatus()).privacyAvailable, true);
  const image = await fetch(origin + '/assets/milk-classic-cow.jpg');
  assert.equal(image.status, 200);
  assert.match(image.headers.get('content-type'), /image\/jpeg/);
  for (const path of ['/privacy', '/delete-account']) {
    const response = await fetch(origin + path);
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /Dairy &amp; &lt;Co&gt;/);
    assert.match(html, /Within 30 days/);
    assert.match(html, /Retain receipts only/);
    assert.match(html, /mailto:privacy@milkbee.test.in/);
    assert.match(html, path === '/privacy' ? /href="\/delete-account"/ : /subject=Delete%20my%20MilkBee/);
  }
});

test('release check rejects bad endpoints, demo data, and SPA fallbacks', async () => {
  const env = { EXPO_PUBLIC_API_URL: 'https://api.milkbee.test.in', EXPO_PUBLIC_WEB_URL: 'https://shop.milkbee.test.in' };
  const never = () => assert.fail('must not fetch');
  for (const address of [undefined, 'http://localhost', 'https://127.0.0.1', 'https://example.com', 'https://u:p@host.in', 'https://host.in/api']) {
    await assert.rejects(checkRelease({ EXPO_PUBLIC_API_URL: address }, never), /public HTTPS/);
  }
  await assert.rejects(checkRelease(env, () => Response.json({ status: 'ok', mode: 'demo' })), /connected/);
  const healthy = () => Response.json({ status: 'ok', mode: 'supabase', database: 'reachable' });
  await assert.rejects(checkRelease(env, healthy), /privacy/);
  await checkRelease(env, url => {
    if (url.endsWith('/health')) return healthy();
    if (url === env.EXPO_PUBLIC_WEB_URL + '/auth') return new Response('<html>', { headers: { 'content-type': 'text/html' } });
    assert.ok(url.startsWith(env.EXPO_PUBLIC_API_URL));
    return new Response('MilkBee mailto:help@milkbee.test.in');
  });
});

test('only an internal build can use the API before the policy pages are configured', async () => {
  const env = { EXPO_PUBLIC_API_URL: 'https://api.milkbee.test.in' };
  const request = (privacyAvailable, mode = 'supabase') => async url => {
    if (url.endsWith('/health')) return Response.json({ status: 'ok', mode, database: 'reachable' });
    if (url.endsWith('/api/auth/status')) return Response.json({ privacyAvailable });
    if (url.endsWith('/auth')) return new Response('<html>', { headers: { 'content-type': 'text/html' } });
    return new Response('Unavailable', { status: 503 });
  };
  const internal = { internalTest: true };
  await assert.rejects(checkRelease(env, request(false)), /privacy/);
  await checkRelease(env, request(false), internal);
  await assert.rejects(checkRelease(env, request(true), internal), /privacy/);
  await assert.rejects(checkRelease(env, request(undefined), internal), /privacy/);
  await assert.rejects(checkRelease(env, request(false, 'demo'), internal), /connected/);
});
