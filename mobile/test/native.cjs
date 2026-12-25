/* global __dirname */
// Execute the actual app modules in Node with only the native bridges replaced.
const { transformFileSync } = require('@babel/core');
const { resolve } = require('node:path');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const sources = new Map();
function load(file, bridges, globals = {}) {
  if (!sources.has(file)) sources.set(file, transformFileSync(resolve(__dirname, '../src', file + '.js'), {
    babelrc: false, configFile: false, plugins: [require.resolve('@babel/plugin-transform-modules-commonjs')]
  }).code);
  const exports = {};
  Function('exports', 'require', '__DEV__', ...Object.keys(globals), sources.get(file))(
    exports, name => {
      if (!(name in bridges)) throw new Error('Missing test dependency ' + name);
      return bridges[name];
    }, true, ...Object.values(globals));
  return exports;
}

const { syncCourierQueue, canQueue } = load('utils/courierQueue', {});
test('a bad sync receipt cannot erase local updates', async () => {
  const batch = [{ id: 'a' }, { id: 'b' }];
  for (const errors of [undefined, [], [{ index: 0, id: 'wrong', error: 'changed' }],
    [{ index: 2, id: 'b', error: 'unknown' }], [{ index: 1, id: 'b', error: '' }]]) {
    await assert.rejects(syncCourierQueue(batch, async () => ({
      success: true, errors, processedCount: 1, failedCount: 1
    }), () => assert.fail('unexpected removal')), /confirm/);
  }
  for (const status of [undefined, 408, 429, 503]) assert.ok(canQueue({ status }));
  for (const status of [400, 401, 403, 404, 409]) assert.ok(!canQueue({ status }));
});

test('partial receipt keeps rejected and unsubmitted actions in order', async () => {
  const queue = [{ id: 'old', rejected: 'review' }, ...Array.from({ length: 101 }, (_, id) => ({ id }))];
  let saved;
  const pending = await syncCourierQueue(queue, async batch => {
    assert.equal(batch.length, 100);
    return { success: true, errors: [{ index: 1, id: 1, error: 'reassigned' }], processedCount: 99, failedCount: 1 };
  }, updates => { saved = updates; });
  assert.deepEqual(saved, [queue[0], { id: 1, rejected: 'reassigned' }, { id: 100 }]);
  assert.deepEqual(saved, pending);
});

test('phone and navigation normalize destinations and handle absent apps', async () => {
  const urls = [], alerts = [];
  const links = load('utils/deliveryLinks', {
    'react-native': { Linking: { openURL: async url => { urls.push(url); throw new Error('No handler'); } } },
    './alerts': { Alert: { alert: (...args) => alerts.push(args) } }
  });
  await links.callCustomer('+91 (90000) 00001');
  await links.openMaps({ coordinates: { lat: 16.77, lng: 78.14 } });
  await links.openMaps({ coordinates: { lat: Infinity, lng: -600 }, address: '  Gate A & B #7  ' });
  await links.openMaps({ coordinates: { lat: 0, lng: 0 } }, true);
  await links.callCustomer('*123#');
  await links.openMaps({});
  assert.deepEqual(urls, ['tel:+919000000001', 'https://www.google.com/maps/dir/?api=1&destination=16.77%2C78.14',
    'https://www.google.com/maps/dir/?api=1&destination=Gate%20A%20%26%20B%20%237',
    'https://www.google.com/maps/search/?api=1&query=0%2C0']);
  assert.equal(alerts.length, 6);
  assert.match(alerts[0][1], /919000000001/);
});

test('blueprint uses explicit paper sizes, escaped directory and map fallback', async () => {
  const jobs = [];
  const { printBlueprint } = load('utils/printBlueprint.native', {
    'expo-print': { printAsync: job => jobs.push(job) },
    'react-native-view-shot': { captureRef: async ref => { if (ref === 'fail') throw new Error(); return 'cG5n'; } }
  }, { requestAnimationFrame: callback => callback() });
  const data = { blueprintMeta: { targetDate: '2026-12-24', depot: 'A & B' },
    customerList: [{ name: '<QA>', address: 'Gate 1', notes: '2 × 400 g', paymentStatus: 'COD Due (₹95)' }] };
  for (const [paper, width, height] of [['A4 Portrait',595,842],['A4 Landscape',842,595],['A3 Landscape',1191,842]]) {
    await printBlueprint({ current: 'view' }, data, paper);
    const job = jobs.at(-1);
    assert.deepEqual([job.width, job.height, job.orientation], [width, height, width > height ? 'landscape' : 'portrait']);
    assert.match(job.html, /data:image\/png;base64,cG5n/);
    assert.match(job.html, /&lt;QA&gt;/);
    assert.match(job.html, /2 × 400 g/);
  }
  await printBlueprint({ current: 'fail' }, data, 'A4 Portrait');
  assert.match(jobs.at(-1).html, /Map unavailable/);
  assert.match(jobs.at(-1).html, /₹95/);
  await assert.rejects(printBlueprint(null, data, 'unknown'));
  assert.equal(jobs.length, 4);
});

function driver(platform = 'android') {
  const trace = [], saved = new Map();
  const data = { foreground: { granted: true, android: { accuracy: 'fine' } },
    background: { granted: true }, enabled: true, task: false, connected: true };
  const route = { driverId: 'DRV-02', targetDate: '2026-12-24' };
  const api = { shareCourierLocation: async (action, body) => {
    trace.push({ action, body });
    if (data.refused) throw Object.assign(new Error('expired'), { status: 409 });
    if (!data.connected) throw new Error('offline');
    if (action === 'start' && data.onStart) await data.onStart();
    if (action === 'start') return { sessionId: 'fixture', expiresAt: Date.now() + 60000 };
    return { lastFixAt: Date.now(), ended: data.ended };
  } };
  const bridges = {
    '@react-native-async-storage/async-storage': {
      getItem: async k => saved.get(k), setItem: async (k,v) => saved.set(k,v), removeItem: async k => saved.delete(k)
    },
    'expo-location': {
      Accuracy: { BestForNavigation: 6 }, ActivityType: { AutomotiveNavigation: 2 },
      hasServicesEnabledAsync: async () => data.enabled,
      requestForegroundPermissionsAsync: async () => data.foreground,
      getForegroundPermissionsAsync: async () => data.foreground,
      requestBackgroundPermissionsAsync: async () => data.background,
      getBackgroundPermissionsAsync: async () => data.background,
      hasStartedLocationUpdatesAsync: async () => data.task,
      startLocationUpdatesAsync: async (key, opts) => {
        data.options = opts;
        if (data.failStart) throw new Error('service not available');
        data.task = true;
      },
      stopLocationUpdatesAsync: async () => {
        if (data.failStop) throw new Error('OS busy');
        data.task = false;
      },
      watchPositionAsync: async (_, receive) => {
        data.watch = receive;
        return { remove: () => { data.watch = null; } };
      }
    },
    'expo-task-manager': {
      isAvailableAsync: async () => true,
      defineTask: (name, task) => { data.callback = task; }
    },
    'react-native': { Platform: { OS: platform } },
    '../api/client': { api, setLockedScreenSession: async flag => { data.locked = flag; } },
    './dates': { deliveryDate: () => '2026-12-24' }
  };
  const boot = () => load('utils/courierLocation', bridges);
  const location = boot();
  location.subscribeToSharing(state => { data.ui = state; });
  const start = () => location.startSharing(route, 'QA');
  const fix = (timestamp = Date.now()) => data.callback({ data: { locations: [
    { coords: { latitude: 16.77, longitude: 78.14, accuracy: 6 }, timestamp }
  ] } });
  return { boot, location, data, trace, saved, start, fix };
}

test('disabled services, denied, coarse and reduced permissions prevent sharing and allow retry', async () => {
  const d = driver();
  for (const permission of [{ granted: false }, { granted: true, android: { accuracy: 'coarse' } },
    { granted: true, ios: { accuracy: 'reduced' } }]) {
    d.data.foreground = permission;
    await assert.rejects(d.start(), { settings: true });
  }
  d.data.foreground = { granted: true };
  d.data.enabled = false;
  await assert.rejects(d.start(), { settings: true });
  assert.equal(d.trace.length, 0);
  d.data.enabled = true;
  await d.start();
  assert.equal(d.data.task, true);
  await d.location.stopSharing();
});

test('Android service registers, persists, restores headless, expires stale fixes and stops', async () => {
  const d = driver();
  await d.start();
  assert.ok(d.data.locked && d.data.task);
  assert.ok(d.data.options.foregroundService.notificationTitle);
  assert.equal(d.saved.size, 1);
  const restarted = d.boot();
  await d.fix(Date.now() - 40000);
  assert.equal(d.trace.length, 1);
  await d.fix();
  assert.equal(d.trace[1].action, 'locations');
  assert.equal(d.trace[1].body.sessionId, 'fixture');
  await restarted.stopSharing();
  await d.fix();
  assert.deepEqual(d.trace.map(x => x.action), ['start', 'locations', 'stop']);
  assert.equal(d.saved.size, 0);
  assert.equal(d.data.locked, false);
  assert.equal(d.data.task, false);
});

test('iOS when-in-use access and Android service failure report foreground-only tracking', async () => {
  for (const platform of ['android','ios']) {
    const d = driver(platform);
    if (platform === 'ios') d.data.background = { granted: true, ios: { scope: 'whenInUse' } };
    else d.data.failStart = true;
    await d.start();
    assert.equal(d.data.ui.session.background, false);
    assert.equal(typeof d.data.watch, 'function');
    assert.equal(d.saved.size, 0);
    assert.ok(!d.data.locked);
    await d.location.stopSharing();
    assert.equal(d.data.watch, null);
  }
});

test('permission revocation, lost service and last completed stop end tracking', async () => {
  for (const cause of ['background', 'task', 'ended']) {
    const d = driver();
    await d.start();
    if (cause === 'ended') { d.data.ended = true; await d.fix(); }
    else {
      if (cause === 'background') d.data.background = { granted: false };
      else d.data.task = false;
      await d.location.checkSharing();
    }
    assert.equal(d.data.task, false);
    assert.equal(d.data.ui.session, null);
    assert.equal(d.saved.size, 0);
    assert.equal(d.data.locked, false);
  }
});

test('offline stop ends device capture immediately and retries server stop after restart', async () => {
  const d = driver();
  await d.start();
  d.data.connected = false;
  await assert.rejects(d.location.stopSharing(), /offline/);
  await d.fix();
  assert.equal(d.data.task, false);
  d.data.connected = true;
  const restarted = d.boot();
  await restarted.retryStop();
  await restarted.retryStop();
  assert.equal(d.saved.size, 0);
  assert.deepEqual(d.trace.map(x => x.action), ['start','stop','stop']);
});

test('locked access is scoped to sharing, survives renewal and is deleted on logout', async () => {
  const writes = [];
  const client = load('api/client', {
    'react-native': { Platform: { OS: 'ios', select: values => values.default } },
    '@react-native-async-storage/async-storage': { removeItem: async () => {} },
    'expo-secure-store': {
      WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'unlocked', AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 'background',
      setItemAsync: async (_,raw,options) => { writes.push(options.keychainAccessible); },
      deleteItemAsync: async () => { writes.push('deleted'); }
    }
  });
  await client.setSession({ access_token: 'fixture' });
  await client.setLockedScreenSession(true);
  await client.setSession({ access_token: 'renewed' }, { renewal: true });
  await client.setLockedScreenSession(false);
  await client.setSession(null);
  await assert.rejects(client.setLockedScreenSession(true));
  assert.deepEqual(writes, ['unlocked','background','background','unlocked','deleted']);
});

test('cancelling while start is in flight cannot leave a live task, even if the network drops', async () => {
  const d = driver();
  d.data.onStart = async () => {
    await d.location.stopSharing();
    d.data.connected = false;
  };
  await d.start();
  assert.ok(!d.data.task && !d.data.watch && !d.data.ui.session);
  d.data.connected = true;
  await d.boot().retryStop();
  assert.deepEqual(d.trace.map(x => x.action), ['start', 'stop', 'stop']);
  assert.equal(d.saved.size, 0);
});

test('unconfirmed direct payment is eligible for retry, explicit rejection is not', async () => {
  const { sendCourierUpdate } = load('utils/courierQueue', {});
  const action = { id: 'QA', codCollected: true };
  for (const item of [undefined, { id: 'OTHER', codCollected: true }, { id: 'QA' }]) {
    await assert.rejects(sendCourierUpdate(action, async () => ({ success: true, item })), canQueue);
  }
  await sendCourierUpdate(action, async () => ({ success: true, item: action }));
  await assert.rejects(sendCourierUpdate(action, async () => {
    throw Object.assign(new Error('reassigned'), { status: 409 });
  }), error => !canQueue(error));
});

test('a native stop failure blocks further uploads and cleanup is retried after restart', async () => {
  const d = driver();
  await d.start();
  d.data.failStop = true;
  await assert.rejects(d.location.stopSharing(), /retry stopping/);
  assert.ok(d.data.task);
  const restarted = d.boot();
  await d.fix();
  assert.equal(d.trace.some(entry => entry.action === 'locations'), false);
  d.data.failStop = false;
  await restarted.retryStop();
  assert.equal(d.data.task, false);
  assert.equal(d.saved.size, 0);
});

test('transient GPS outage retries recent points in order, a stale session rejection stops uploads', async () => {
  const d = driver();
  await d.start();
  d.data.connected = false;
  await d.fix(Date.now() - 5000);
  assert.match(d.data.ui.message, /Retrying/);
  d.data.connected = true;
  await d.fix();
  const fixes = d.trace.at(-1).body.fixes;
  assert.equal(fixes.length, 2);
  assert.ok(fixes[0].recordedAt < fixes[1].recordedAt);
  d.data.refused = true;
  await d.fix(Date.now() + 10);
  assert.equal(d.data.task, false);
  assert.equal(d.data.ui.session, null);
});

test('neutral age entry keeps minors offline and only accepts known groceries from storage', () => {
  const { shoppingMode, readList } = load('utils/family', {});
  for (const v of ['9','12','13','17']) assert.equal(shoppingMode(v), 'family');
  for (const v of ['18','40','100']) assert.equal(shoppingMode(v), 'adult');
  for (const v of ['','0','121','19.5','18a']) assert.equal(shoppingMode(v), null);
  assert.deepEqual(readList('["cow","cow","unknown"]', [['cow'], ['curd']]), ['cow']);
  assert.deepEqual(readList('{', [['cow']]), []);
});
