// Adapted from SchoolIMS transportGpsFilter. Speed is in m/s and timestamps
// are Unix milliseconds, matching the device readings in this application.
const MAX_ACCURACY = 50;
const MAX_SPEED = 45;
const STALE_AFTER = 30_000;
const RAD = Math.PI / 180;
const accuracy = fix => Math.max(3, fix.accuracy);
const longitudeDelta = (from, to) => ((to - from + 540) % 360) - 180;
const sensorSpeed = fix => Number.isFinite(fix.speed) && fix.speed >= 0 && fix.speed <= MAX_SPEED
  ? fix.speed : null;

function distanceMeters(a, b) {
  const dLat = (b.latitude - a.latitude) * RAD;
  const dLon = longitudeDelta(a.longitude, b.longitude) * RAD;
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(a.latitude * RAD) * Math.cos(b.latitude * RAD) * Math.sin(dLon / 2) ** 2;
  return 6_371_000 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

function reachable(a, b) {
  const seconds = (b.recordedAt - a.recordedAt) / 1000;
  if (seconds <= 0) return false;
  const distance = Math.max(0, distanceMeters(a, b) - accuracy(a) - accuracy(b));
  const reported = Math.max(sensorSpeed(a) ?? 0, sensorSpeed(b) ?? 0);
  const limit = seconds <= 10 ? Math.min(MAX_SPEED, Math.max(25, reported + 8) + seconds * 1.5) : MAX_SPEED;
  return distance <= limit * seconds;
}

function course(a, b) {
  const longitude = longitudeDelta(a.longitude, b.longitude) * RAD;
  const from = a.latitude * RAD;
  const to = b.latitude * RAD;
  return (Math.atan2(Math.sin(longitude) * Math.cos(to),
    Math.cos(from) * Math.sin(to) - Math.sin(from) * Math.cos(to) * Math.cos(longitude)) / RAD + 360) % 360;
}

function filterFix(previousState, fix) {
  let state = previousState;
  const reject = reason => ({ state, accepted: false, reason });
  if (!Number.isFinite(fix?.latitude) || Math.abs(fix.latitude) > 90
      || !Number.isFinite(fix.longitude) || Math.abs(fix.longitude) > 180
      || !Number.isSafeInteger(fix.recordedAt)) return reject('invalid_fix');
  if (state && fix.recordedAt <= state.lastSeenAt) return reject('out_of_order');
  if (state) state = { ...state, lastSeenAt: fix.recordedAt, pending: null };
  if (fix.mocked) return reject('mocked');
  if (!Number.isFinite(fix.accuracy) || fix.accuracy < 0 || fix.accuracy > MAX_ACCURACY) {
    return reject('poor_accuracy');
  }

  const anchor = state?.anchor;
  const elapsed = anchor ? fix.recordedAt - anchor.recordedAt : 0;
  const reacquired = elapsed >= STALE_AFTER;
  if (reacquired) {
    const previous = previousState.pending;
    const continuous = previous && fix.recordedAt - previous.fix.recordedAt <= 10_000
      && reachable(previous.fix, fix);
    const pending = { fix, hits: continuous ? previous.hits + 1 : 1,
      firstAt: continuous ? previous.firstAt : fix.recordedAt };
    state.pending = pending;
    if (pending.hits < 3 || fix.recordedAt - pending.firstAt < 4_000) return reject('reacquiring');
  } else if (anchor && !reachable(anchor, fix)) {
    return reject('implausible_jump');
  }

  const seconds = elapsed / 1000;
  const distance = anchor ? distanceMeters(anchor, fix) : 0;
  const measurableMotion = seconds >= 1 && seconds < 15 && distance > accuracy(anchor) + accuracy(fix) + 3;
  const measuredSpeed = sensorSpeed(fix);
  const derivedSpeed = measurableMotion ? Math.min(MAX_SPEED, distance / seconds) : null;
  const movingSpeed = Math.max(measuredSpeed ?? 0, derivedSpeed ?? 0);
  const stationary = measuredSpeed != null && movingSpeed <= 2 / 3.6;
  const raw = { latitude: fix.latitude, longitude: fix.longitude };
  let point = raw;
  let variance = accuracy(fix) ** 2;

  if (state && !reacquired) {
    const prior = state.position;
    const predicted = Math.max(9, state.variance) + (Math.max(2, movingSpeed) * seconds) ** 2;
    const jitterRadius = Math.min(12, Math.max(3, (accuracy(anchor) + accuracy(fix)) / 2));
    let gain = predicted / (predicted + variance);
    gain = stationary && distanceMeters(prior, fix) <= jitterRadius
      ? Math.max(0.1, Math.min(0.25, gain)) : Math.max(0.65, gain);
    if (accuracy(fix) * 2 < accuracy(anchor)) gain = Math.max(0.85, gain);
    point = {
      latitude: prior.latitude + (fix.latitude - prior.latitude) * gain,
      longitude: ((prior.longitude + longitudeDelta(prior.longitude, fix.longitude) * gain + 540) % 360) - 180
    };
    if (distanceMeters(point, fix) > Math.min(15, accuracy(fix) * 0.75)) point = raw;
    variance = Math.max(9, (1 - gain) * predicted);
  }

  const heading = movingSpeed < 3 / 3.6 ? null
    : Number.isFinite(fix.heading) && fix.heading >= 0 && fix.heading < 360 ? fix.heading
    : measurableMotion ? course(anchor, fix) : null;
  const position = { ...point, heading, speed: stationary ? 0 : measuredSpeed == null && derivedSpeed == null ? null : movingSpeed,
    accuracy: Math.max(accuracy(fix), fix.accuracy + distanceMeters(point, fix)), recordedAt: fix.recordedAt };
  return {
    state: { anchor: fix, position, variance, lastSeenAt: fix.recordedAt, pending: null },
    accepted: true, reason: reacquired ? 'reacquired' : stationary ? 'stationary' : 'tracking'
  };
}

module.exports = { distanceMeters, filterFix, STALE_AFTER };
