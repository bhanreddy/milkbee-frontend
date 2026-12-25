// Runs before EAS installs dependencies. No backend credentials belong here.
const { isIP } = require('node:net');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');

function checkAndroidConfig(android, services) {
  const client = services?.client?.find(entry =>
    entry.client_info?.android_client_info?.package_name === android.package);
  if (!client || !client.client_info.mobilesdk_app_id || !services.project_info?.project_id ||
      !client.api_key?.some(key => key.current_key)) {
    throw new Error('Download the Firebase Android configuration for ' + android.package + ' and replace mobile/google-services.json.');
  }
}

function checkFirebase() {
  const { android } = require('../app.json').expo;
  let services;
  try {
    services = JSON.parse(readFileSync(resolve(__dirname, '..', android.googleServicesFile), 'utf8'));
  } catch {
    throw new Error('Missing or invalid mobile/google-services.json. Restore the Firebase Android client file before building.');
  }
  checkAndroidConfig(android, services);
}

function publicUrl(value, name, template = false) {
  const fail = () => { throw new Error(name + ' must be a public HTTPS ' + (template ? 'tile template.' : 'origin without a path.')); };
  let url;
  try { url = new URL(value); } catch { fail(); }
  if (url.protocol !== 'https:' || url.username || url.password || isIP(url.hostname) ||
      !url.hostname.includes('.') || /(^|\.)(localhost|local|internal|test|invalid|example|example\.(com|net|org))$/i.test(url.hostname) ||
      (!template && value !== url.origin && value !== url.origin + '/') ||
      (template && !['{z}', '{x}', '{y}'].every(part => value.includes(part)))) fail();
  return url.origin;
}

async function checkRelease(env, request = fetch, { internalTest = false } = {}) {
  const api = publicUrl(env.EXPO_PUBLIC_API_URL, 'EXPO_PUBLIC_API_URL');
  const web = env.EXPO_PUBLIC_WEB_URL ? publicUrl(env.EXPO_PUBLIC_WEB_URL, 'EXPO_PUBLIC_WEB_URL') : api;
  if (env.EXPO_PUBLIC_TRACKING_TILES_URL) publicUrl(env.EXPO_PUBLIC_TRACKING_TILES_URL, 'EXPO_PUBLIC_TRACKING_TILES_URL', true);
  async function read(url) {
    const response = await request(url, { redirect: 'error', signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error(url + ' returned HTTP ' + response.status);
    return response;
  }
  const health = await (await read(api + '/api/system/health')).json();
  if (health.status !== 'ok' || health.mode !== 'supabase' || health.database !== 'reachable') {
    throw new Error('Android releases require the connected, migrated MilkBee API.');
  }
  const status = internalTest ? await (await read(api + '/api/auth/status')).json() : {};
  const pending = internalTest && (status.privacyAvailable === false || status.privacyComplete === false);
  if (pending) console.warn('Internal testing only. Use test accounts. Privacy and deletion setup is pending.');
  if (status.privacyAvailable !== false) {
    for (const path of ['/privacy', '/delete-account', '/support', '/delete-data', '/terms']) {
      const html = await (await read(api + path)).text();
      const needsForm = ['/delete-account', '/support', '/delete-data'].includes(path);
      if (!html.includes('MilkBee') || (needsForm && !html.includes('action="' + path + '"')) ||
          (!pending && (!html.includes('mailto:') || !html.includes('name="milkbee-policy" content="configured"')))) {
        throw new Error('Check ' + path + ' and public support configuration.');
      }
    }
  }
  const auth = await read(web + '/auth');
  if (!auth.headers.get('content-type')?.includes('text/html')) throw new Error('Check the storefront /auth URL.');
}

if (require.main === module) Promise.resolve().then(() => {
  checkFirebase();
  return checkRelease(process.env, fetch, {
    internalTest: process.env.EAS_BUILD_PROFILE === 'play-internal' && process.env.npm_lifecycle_event === 'eas-build-pre-install'
  });
}).then(() => {
  console.log('MilkBee endpoint checks passed for this build.');
}).catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { checkRelease, checkAndroidConfig };
