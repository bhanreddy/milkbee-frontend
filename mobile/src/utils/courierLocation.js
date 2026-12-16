import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';
import { api, enableLockedScreenSession } from '../api/client';
import { deliveryDate } from './dates';

const TASK = 'daily-milk-courier-location';
const STORAGE_KEY = '@daily_milk_tracking_session';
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

function publishState(patch) {
  state = { ...state, ...patch };
  listeners.forEach(listener => listener(state));
}

async function loadContext() {
  if (context !== undefined) return context;
  loading ||= AsyncStorage.getItem(STORAGE_KEY).then(value => value ? JSON.parse(value) : null).catch(() => null);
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

async function clearSession(session) {
  if (context && context !== session) return;
  context = null;
  fixes.clear();
  publishState({ session: null, lastFixAt: null, message: '' });
  await Promise.allSettled([AsyncStorage.removeItem(STORAGE_KEY), stopCapture()]);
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
      if (error.status && error.status < 500 && error.status !== 429) {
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
  if (!session) return;
  if (!isCurrent(session)) {
    await clearSession(session);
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
    const capturing = !session.background || await Location.hasStartedLocationUpdatesAsync(TASK).catch(() => false);
    if (context !== session || changing) return;
    if (!isCurrent(session) || !capturing) {
      await clearSession(session);
      await send('stop', sessionPayload(session)).catch(() => {});
    } else if (!state.session) publishState({ session });
  });
  return () => listeners.delete(listener);
}

export async function startSharing(route, owner) {
  if (changing) return;
  changing = true;
  stopRequested = false;
  let session;
  try {
    if (await loadContext()) return;
    const permission = await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) throw new Error('Allow precise location in device settings to start sharing.');
    let background = false;
    if (Platform.OS !== 'web' && await TaskManager.isAvailableAsync()) {
      const permission = await Location.requestBackgroundPermissionsAsync().catch(() => null);
      if (permission?.granted) {
        background = await enableLockedScreenSession().then(() => true, () => false);
      }
    }
    if (stopRequested) return;
    const { driverId, targetDate: date } = route;
    const result = await send('start', { driverId, date });
    session = { ...result, owner, driverId, date, background };
    context = session;
    if (stopRequested) {
      await clearSession(session);
      await send('stop', sessionPayload(session)).catch(() => {});
      return;
    }
    if (background) {
      try {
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
      } catch {
        await stopCapture().catch(() => {});
        await AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
        session.background = false;
      }
    }
    if (!session.background) {
      watcher = await Location.watchPositionAsync(OPTIONS, location => {
        void receive([location]);
      }, message => publishState({ message }));
    }
    if (stopRequested) {
      await clearSession(session);
      await send('stop', sessionPayload(session)).catch(() => {});
      return;
    }
    publishState({ session, lastFixAt: null, message: '' });
  } catch (error) {
    if (session) {
      await clearSession(session);
      await send('stop', sessionPayload(session)).catch(() => {});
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
  await clearSession(session);
  await send('stop', sessionPayload(session));
}
