import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { PermissionsAndroid, Platform } from 'react-native';
import { api, setLockedScreenSession } from '../api/client';
import { deliveryDate } from './dates';

const TASK = 'daily-milk-courier-location';
const STORAGE_KEY = '@daily_milk_tracking_session';
const STOP_KEY = '@daily_milk_pending_tracking_stop';
const OPTIONS = { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 2000, distanceInterval: 0 };
const fixes = new Map();
const listeners = new Set();
let context;
let state = {};
let watcher;
let loading;
let upload;
let changing = false;
let stopRequested = false;
let pendingStop;

function publishState(patch) {
  state = { ...state, ...patch };
  listeners.forEach(listener => listener(state));
}

async function loadContext() {
  if (context !== undefined) return context;
  // A pending stop takes precedence if the app exited during native cleanup.
  loading ||= Promise.all([AsyncStorage.getItem(STORAGE_KEY), AsyncStorage.getItem(STOP_KEY)])
    .then(([raw, stopped]) => {
      const session = raw ? JSON.parse(raw) : null;
      if (session && stopped && JSON.parse(stopped).sessionId === session.sessionId) return null;
      return session;
    }).catch(() => null);
  const stored = await loading;
  if (context === undefined) context = stored;
  return context;
}

async function send(action, payload) {
  const abort = new AbortController();
  const timeout = setTimeout(() => abort.abort(), 8000);
  try {
    return await api.shareCourierLocation(action, payload, abort.signal);
  } finally {
    clearTimeout(timeout);
  }
}

function sessionPayload(session) {
  return { driverId: session.driverId, sessionId: session.sessionId };
}

async function stopCapture() {
  watcher?.remove();
  watcher = null;
  if (Platform.OS !== 'web' && await Location.hasStartedLocationUpdatesAsync(TASK)) {
    await Location.stopLocationUpdatesAsync(TASK);
  }
}

async function cleanDevice(session) {
  const cleanup = [AsyncStorage.removeItem(STORAGE_KEY), stopCapture()];
  if (session.background) cleanup.push(setLockedScreenSession(false));
  const results = await Promise.allSettled(cleanup);
  return results.every(result => result.status === 'fulfilled');
}

async function clearSession(session) {
  if (context && context !== session) return;
  context = null;
  fixes.clear();
  publishState({ session: null, lastFixAt: null, message: '' });
  if (!await cleanDevice(session)) {
    publishState({ message: 'Location uploads stopped. Check device permissions if the location indicator remains on.' });
    return false;
  }
  return true;
}

async function endSession(session) {
  if (context && context !== session) return;
  pendingStop = session;
  const saved = AsyncStorage.setItem(STOP_KEY, JSON.stringify(session)).catch(() => {});
  const cleaned = await clearSession(session);
  await saved;
  await retryStop(cleaned === true);
}

export async function retryStop(cleaned = false) {
  if (pendingStop === undefined) {
    const saved = await AsyncStorage.getItem(STOP_KEY).catch(() => null);
    if (pendingStop === undefined) {
      try { pendingStop = saved ? JSON.parse(saved) : null; } catch { pendingStop = null; }
    }
  }
  const session = pendingStop;
  if (!session) return;
  const done = cleaned || Boolean(context) || await cleanDevice(session);
  try {
    if (isCurrent(session)) await send('stop', sessionPayload(session));
  } catch (error) {
    if (error.status !== 401 && error.status !== 403 && error.status !== 404) throw error;
  }
  if (!done) throw new Error('Check location permissions. MilkBee will retry stopping the location service.');
  if (pendingStop === session) {
    pendingStop = null;
    await AsyncStorage.removeItem(STOP_KEY).catch(() => {});
  }
}

function precise(permission) {
  return permission.granted && permission.ios?.accuracy !== 'reduced'
    && (!permission.android?.accuracy || permission.android.accuracy === 'fine');
}

// Re-check settings changed while the app was away, including an OS-stopped service.
export async function checkSharing() {
  if (Platform.OS === 'web' || changing) return;
  const session = await loadContext();
  if (!session || changing) return;
  const foreground = await Location.getForegroundPermissionsAsync();
  const background = session.background && await Location.getBackgroundPermissionsAsync();
  const allowed = precise(foreground) && await Location.hasServicesEnabledAsync()
    && (!session.background || (background.granted && (!background.ios || background.ios.scope === 'always')
      && await Location.hasStartedLocationUpdatesAsync(TASK)));
  if (context !== session || changing || (allowed && isCurrent(session))) return;
  await endSession(session).catch(() => {});
  publishState({ message: 'Sharing stopped. Check location settings and start sharing again.' });
}

function isCurrent(session) {
  return session.date === deliveryDate() && session.expiresAt > Date.now();
}

async function uploadFixes(session) {
  while (context === session && fixes.size) {
    const cutoff = Date.now() - 30_000;
    for (const time of fixes.keys()) {
      if (time < cutoff) fixes.delete(time);
    }
    const batch = [...fixes.values()].sort((a, b) => a.recordedAt - b.recordedAt).slice(-100);
    if (!batch.length) return;
    try {
      const result = await send('locations', { ...sessionPayload(session), fixes: batch });
      if (context !== session) return;
      if (result.ended) {
        await clearSession(session);
        return;
      }
      batch.forEach(fix => fixes.delete(fix.recordedAt));
      const messages = {
        poor_accuracy: 'GPS accuracy is too low. Enable precise location and move to an open area.',
        reacquiring: 'Confirming the GPS signal.',
        implausible_jump: 'GPS jumped. Waiting for a reliable reading.',
        mocked: 'Simulated GPS readings cannot be shared.'
      };
      publishState({ session, lastFixAt: result.lastFixAt, message: messages[result.reason] || '' });
    } catch (error) {
      if (context !== session) return;
      if (error.status && error.status < 500 && ![408, 429].includes(error.status)) {
        await clearSession(session);
        publishState({ message: error.message });
      } else {
        publishState({ message: 'Connection interrupted. Retrying with recent GPS fixes.' });
      }
      return;
    }
  }
}

async function receive(locations) {
  const session = await loadContext();
  if (!session) {
    if (!changing) await stopCapture().catch(() => {});
    return;
  }
  if (!isCurrent(session)) {
    await endSession(session).catch(() => {});
    return;
  }
  if (stopRequested) return;
  for (const { coords, timestamp, mocked } of locations) {
    const recordedAt = Math.trunc(timestamp);
    if (!Number.isFinite(recordedAt) || recordedAt < Date.now() - 30_000 || fixes.has(recordedAt)) continue;
    const { latitude, longitude, accuracy, speed, heading } = coords;
    fixes.set(recordedAt, { latitude, longitude, accuracy, speed, heading, mocked, recordedAt });
  }
  while (fixes.size > 100) fixes.delete(fixes.keys().next().value);
  if (changing || !fixes.size) return;
  upload ||= uploadFixes(session).finally(() => { upload = null; });
  await upload;
}

if (Platform.OS !== 'web') {
  TaskManager.defineTask(TASK, async ({ data, error }) => {
    if (error) {
      publishState({ message: error.message });
      await checkSharing().catch(() => {});
      return;
    }
    await receive(data?.locations || []);
  });
}

export function subscribeToSharing(listener) {
  listeners.add(listener);
  listener(state);
  loadContext().then(async session => {
    if (!session || context !== session || changing) return;
    await checkSharing().catch(() => {});
    if (context !== session || changing) return;
    if (!isCurrent(session)) {
      await endSession(session).catch(() => {});
    } else if (!state.session) publishState({ session });
  });
  return () => listeners.delete(listener);
}

async function requestLocationAccess() {
  if (Platform.OS !== 'web') return Location.requestForegroundPermissionsAsync();
  // Embedded browsers can leave the permission prompt unresolved indefinitely.
  let timer;
  try {
    return await Promise.race([
      Location.requestForegroundPermissionsAsync(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Location access timed out. Check your browser permissions and try again.')), 15000);
      })
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export async function startSharing(route, owner) {
  if (changing) return;
  changing = true;
  stopRequested = false;
  let session;
  try {
    if (await loadContext()) return;
    await retryStop();
    const permission = await requestLocationAccess();
    if (!precise(permission)) {
      throw Object.assign(new Error('Allow precise location in device settings to start sharing.'), { settings: true });
    }
    if (Platform.OS !== 'web' && !await Location.hasServicesEnabledAsync()) {
      throw Object.assign(new Error('Turn on device location services to start sharing.'), { settings: true });
    }
    if (stopRequested) return;
    // Let the courier see Android's persistent service notification. Refusing
    // notifications doesn't grant location access or prevent a delivery.
    if (Platform.OS === 'android' && Platform.Version >= 33) {
      await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS).catch(() => {});
    }
    if (stopRequested) return;
    let background = false;
    if (Platform.OS !== 'web' && await TaskManager.isAvailableAsync().catch(() => false)) {
      const permission = await Location.requestBackgroundPermissionsAsync().catch(() => null);
      background = Boolean(permission?.granted && (!permission.ios || permission.ios.scope === 'always'));
    }
    if (stopRequested) return;
    const { driverId, targetDate: date } = route;
    const result = await send('start', { driverId, date });
    session = { ...result, owner, driverId, date, background };
    context = session;
    if (stopRequested) {
      await endSession(session).catch(() => {});
      return;
    }
    if (background) {
      try {
        await setLockedScreenSession(true);
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(session));
        await Location.startLocationUpdatesAsync(TASK, {
          ...OPTIONS,
          activityType: Location.ActivityType.AutomotiveNavigation,
          pausesUpdatesAutomatically: false,
          showsBackgroundLocationIndicator: true,
          foregroundService: {
            notificationTitle: 'MilkBee location sharing',
            notificationBody: 'Your van location is shared during this delivery route.',
            killServiceOnDestroy: true
          }
        });
        if (!await Location.hasStartedLocationUpdatesAsync(TASK)) throw new Error('Background tracking did not start.');
      } catch {
        await stopCapture().catch(() => {});
        await setLockedScreenSession(false).catch(() => {});
        await AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
        session.background = false;
      }
    }
    if (Platform.OS === 'web') {
      // Browser watch IDs are opaque and can differ from Expo's internal subscription IDs.
      const id = navigator.geolocation.watchPosition(position => {
        if (context === session) void receive([position]);
      }, error => {
        if (context !== session) return;
        if (error.code === 1) {
          void endSession(session).catch(() => {});
          publishState({ message: 'Location permission was revoked. Allow location to share again.' });
        } else {
          publishState({ message: 'GPS unavailable. Waiting for a reliable reading.' });
        }
      }, { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 });
      watcher = { remove: () => navigator.geolocation.clearWatch(id) };
    } else if (!session.background) {
      watcher = await Location.watchPositionAsync(OPTIONS, location => {
        if (context === session) void receive([location]);
      }, message => {
        if (context !== session) return;
        publishState({ message });
        void checkSharing().catch(() => {});
      });
    }
    if (stopRequested) {
      await endSession(session).catch(() => {});
      return;
    }
    publishState({ session, lastFixAt: null, message: '' });
  } catch (error) {
    if (session) {
      await endSession(session).catch(() => {});
    }
    throw error;
  } finally {
    changing = false;
    if (context === session && fixes.size) void receive([]);
  }
}

export async function stopSharing() {
  if (changing) {
    stopRequested = true;
    return;
  }
  const session = await loadContext();
  if (!session) return;
  await endSession(session);
}
