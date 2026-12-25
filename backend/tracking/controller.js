const { randomUUID } = require('node:crypto');
const { todayISO } = require('../data/initialData');
const { covers, stopStatus, customerItems, error } = require('../data/rules');
const { filterFix, STALE_AFTER, distanceMeters } = require('./gpsFilter');

const SESSION_LIMIT = 8 * 60 * 60 * 1000;
const HIDE_AFTER = 5 * 60 * 1000;
const TRAIL_LIMIT = 24;
const pending = status => ['scheduled', 'confirmed', 'pending'].includes(status);

function stopsForDate(data, date, ownOnly) {
  const orders = ownOnly ? customerItems(data.orders) : data.orders;
  const subscriptions = ownOnly ? customerItems(data.subscriptions) : data.subscriptions;
  return [
    ...orders.filter(order => order.date === date).map(({ driverId, status }) => ({ driverId, status })),
    ...subscriptions.filter(sub => covers(sub, date)).map(sub => ({ driverId: sub.driverId, status: stopStatus(sub, date) }))
  ];
}

const hasPendingStops = (data, date, driverId) => stopsForDate(data, date, false)
  .some(stop => stop.driverId === driverId && pending(stop.status));

function countStops(stops) {
  const counts = { pending: 0, delivered: 0, issues: 0, paused: 0 };
  for (const { status } of stops) {
    if (pending(status)) counts.pending++;
    else if (status === 'delivered') counts.delivered++;
    else if (status === 'paused') counts.paused++;
    else if (['skipped', 'failed', 'unavailable'].includes(status)) counts.issues++;
  }
  return counts;
}

function current(session, date, now) {
  return session?.date === date && now - session.startedAt < SESSION_LIMIT;
}

function findDriver(req) {
  const { driverId } = req.body;
  if (typeof driverId !== 'string' || (req.userProfile?.role === 'courier' && req.userProfile.driverId !== driverId)) return null;
  return req.data.drivers.find(driver => driver.active && driver.id === driverId);
}

const actor = req => req.user?.id || 'demo';

function start(req, res) {
  if (req.userProfile?.role === 'admin') return error(res, 403, 'The assigned courier starts live location sharing.');
  const date = todayISO();
  const driver = findDriver(req);
  if (!driver) return error(res, 404, 'No matching courier route.');
  if (req.body.date !== date || !hasPendingStops(req.data, date, driver.id)) {
    return error(res, 409, 'Location sharing is available for today’s route with pending stops.');
  }
  const session = { id: randomUUID(), date, driverId: driver.id, startedBy: actor(req), startedAt: Date.now(), filter: null };
  req.data.trackingChange = { driverId: driver.id, session };
  return res.json({ success: true, sessionId: session.id, expiresAt: session.startedAt + SESSION_LIMIT });
}

function findSession(req, driver) {
  return req.data.trackingSessions?.find(row => row.driverId === driver.id
    && row.id === req.body.sessionId && row.startedBy === actor(req));
}

function locations(req, res) {
  const driver = findDriver(req);
  if (!driver) return error(res, 404, 'No matching courier route.');
  const date = todayISO();
  const now = Date.now();
  const session = findSession(req, driver);
  if (!current(session, date, now)) return error(res, 409, 'Start a new location sharing session.');
  if (!hasPendingStops(req.data, date, driver.id)) {
    req.data.trackingChange = { driverId: driver.id, session: null };
    return res.json({ success: true, ended: true });
  }

  const { fixes } = req.body;
  if (!Array.isArray(fixes) || !fixes.length || fixes.length > 100) {
    return error(res, 400, 'Send between 1 and 100 GPS fixes.');
  }
  let state = session.filter;
  let trail = state?.trail || [];
  let accepted = 0;
  let reason = 'expired_fix';
  const ordered = fixes.filter(fix => Number.isSafeInteger(fix?.recordedAt))
    .sort((a, b) => a.recordedAt - b.recordedAt);
  for (const { latitude, longitude, accuracy, speed, heading, mocked, recordedAt } of ordered) {
    if (recordedAt < Math.max(now - STALE_AFTER, session.startedAt - 5_000) || recordedAt > now + 5_000) continue;
    const result = filterFix(state, {
      latitude, longitude, accuracy,
      speed: Number.isFinite(speed) ? speed : null,
      heading: Number.isFinite(heading) ? heading : null,
      mocked: mocked === true,
      recordedAt
    });
    state = result.state;
    reason = result.reason;
    if (result.accepted) {
      accepted++;
      const point = state.position;
      const previous = trail.at(-1);
      if (!previous || point.recordedAt - previous.recordedAt >= STALE_AFTER) trail = [point];
      else if (distanceMeters(previous, point) >= 10) trail = [...trail.slice(-(TRAIL_LIMIT - 1)), point];
    }
  }
  if (state !== session.filter) req.data.trackingChange = { driverId: driver.id, session: { ...session, filter: { ...state, trail } } };
  return res.json({ success: true, accepted, reason, lastFixAt: state?.position.recordedAt ?? null });
}

function stop(req, res) {
  const driver = findDriver(req);
  if (!driver) return error(res, 404, 'No matching courier route.');
  if (findSession(req, driver)) req.data.trackingChange = { driverId: driver.id, session: null };
  return res.json({ success: true });
}

function tracking(req, res, ownOnly) {
  const date = todayISO();
  const now = Date.now();
  const stops = stopsForDate(req.data, date, ownOnly);
  const groups = new Map();
  for (const stop of stops) {
    if (!groups.has(stop.driverId)) groups.set(stop.driverId, []);
    groups.get(stop.driverId).push(stop);
  }
  const drivers = req.data.drivers.filter(driver => driver.active);
  const activeIds = new Set(drivers.map(driver => driver.id));
  const unassigned = stops.filter(stop => pending(stop.status) && !activeIds.has(stop.driverId)).length;
  const sessions = new Map(req.data.trackingSessions?.map(session => [session.driverId, session]));
  const routes = drivers.flatMap(driver => {
    const counts = countStops(groups.get(driver.id) || []);
    if (ownOnly && !counts.pending) return [];
    const session = sessions.get(driver.id);
    const active = counts.pending > 0 && current(session, date, now);
    const last = active ? session.filter?.position : null;
    const age = last ? now - last.recordedAt : Infinity;
    const inactive = counts.pending ? 'waiting' : counts.delivered || counts.issues ? 'complete' : 'idle';
    const status = !active ? inactive : !last ? 'acquiring' : age >= STALE_AFTER ? 'delayed' : 'live';
    const position = age < HIDE_AFTER ? last : null;
    const dispatch = ownOnly ? {} : {
      driverName: driver.name,
      trail: position ? (session.filter?.trail || []).filter(point => now - point.recordedAt < HIDE_AFTER) : []
    };
    return [{ driverId: driver.id, van: driver.van, status, position, counts, ...dispatch }];
  });
  return res.json({ success: true, date, serverTime: now, counts: countStops(stops), unassigned, routes });
}

module.exports = { start, locations, stop,
  customer: (req, res) => tracking(req, res, true),
  admin: (req, res) => tracking(req, res, false) };
