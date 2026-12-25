// backend/controllers/courierController.js
const { pool } = require('../config/supabase');
const { covers, stopStatus, isDate, slotName, bottleName, error, orderQuantity, orderPickingList, isMarketplaceOrder } = require('../data/rules');

const defaultDriver = (req, data) => req.userProfile?.role === 'courier'
  ? req.userProfile.driverId
  : req.query.driverId || data.drivers.find(driver => driver.active)?.id;
const canManage = (req, item) => !pool || req.userProfile?.role === 'admin'
  || (req.userProfile?.driverId === item.driverId && req.data.drivers.some(driver => driver.active && driver.id === item.driverId));
const { todayISO } = require('../data/initialData');

// Distance calculation between two GPS coordinates (Haversine formula in km)
function calcDistance(lat1, lon1, lat2, lon2) {
  const R = 6371; // Earth radius in km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function directions(item, coordinates) {
  const destination = coordinates ? coordinates.lat + ',' + coordinates.lng : item.address;
  return 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(destination || '');
}

const getCourierRoute = (req, res) => {
  const data = req.data;
  const date = req.query.date || todayISO();
  const driverId = defaultDriver(req, data);

  const activeDriver = data.drivers.find(driver => driver.id === driverId && driver.active);
  if (!activeDriver) return error(res, 404, 'No route is assigned to this account.');
  if (req.userProfile?.role === 'courier' && req.query.driverId && req.query.driverId !== driverId) {
    return error(res, 403, 'This route is assigned to another driver.');
  }
  const depotCoord = data.farmstead.hubCoordinates || { lat: 17.4475, lng: 78.3880 };

  const rawStops = [];

  // 1. Collect Subscriptions for this date
  for (const sub of data.subscriptions) {
    if (!covers(sub, date)) continue;

    // Filter by driver if specified, or if driver's assigned zones match
    if (sub.driverId !== driverId && (pool || sub.driverId)) continue;

    const deliveryState = (sub.deliveryStates && sub.deliveryStates[date]) || {};
    const isPaused = stopStatus(sub, date) === 'paused';
    const prod = data.products[sub.product] || { name: sub.product };
    const coords = sub.coordinates || null;

    let status = 'pending';
    let skipReason = '';
    let completedAt = null;

    if (isPaused) {
      status = 'paused';
    } else if (typeof deliveryState === 'string') {
      status = deliveryState === 'scheduled' ? 'pending' : deliveryState;
    } else if (deliveryState && deliveryState.status) {
      status = deliveryState.status === 'scheduled' ? 'pending' : deliveryState.status;
      skipReason = deliveryState.reason || '';
      completedAt = deliveryState.timestamp || null;
    }

    rawStops.push({
      type: 'subscription',
      id: sub.id,
      customerName: sub.name,
      phone: sub.phone || '',
      address: sub.address,
      landmark: sub.landmark || '',
      coordinates: coords,
      zone: sub.zone || 'zone-jubilee',
      driverId: sub.driverId || driverId,
      product: prod.name,
      productId: sub.product,
      quantity: `${sub.quantity} L`,
      quantityVal: sub.quantity,
      slot: sub.deliveryWindow || slotName(sub.deliverySlot, data.farmstead),
      bottleType: bottleName(sub.bottlePref),
      silentDrop: Boolean(sub.silentDrop),
      isCOD: false,
      amountToCollect: 0,
      codCollected: false,
      status: status,
      skipReason: skipReason,
      completedAt: completedAt,
      notes: sub.instructions || '',
      googleMapsUrl: directions(sub, coords)
    });
  }

  // 2. Collect One-Time Orders for this date
  const orders = data.orders.filter(o => o.date === date && o.status !== 'cancelled');
  for (const ord of orders) {
    if (ord.driverId !== driverId && (pool || ord.driverId)) continue;

    const prod = data.products[ord.product] || { name: ord.productName || ord.product };
    const coords = ord.coordinates || null;

    let status = ord.status || 'pending';
    if (status === 'confirmed') status = 'pending';

    rawStops.push({
      type: 'cod_order',
      id: ord.id,
      customerName: ord.name,
      phone: ord.phone || '',
      address: ord.address,
      landmark: ord.landmark || '',
      coordinates: coords,
      zone: ord.zone || 'zone-gachibowli',
      driverId: ord.driverId || driverId,
      product: prod.name,
      productId: ord.product,
      quantity: orderQuantity(ord),
      quantityVal: ord.quantity,
      slot: ord.deliveryWindow || slotName(ord.deliverySlot, data.farmstead),
      bottleType: isMarketplaceOrder(ord) ? 'Packed marketplace order' : bottleName(ord.bottlePref),
      silentDrop: Boolean(ord.silentDrop),
      isCOD: true,
      amountToCollect: ord.total,
      codCollected: !!ord.codCollected,
      status: status,
      skipReason: ord.skipReason || '',
      completedAt: ord.deliveredAt || null,
      // The payment panel derives instructions from the current (possibly queued) status.
      notes: orderPickingList(ord) || ord.notes || '',
      googleMapsUrl: directions(ord, coords)
    });
  }

  // 3. Intelligent Geographical Sequencing: Sort stops using Nearest-Neighbor starting from Central Depot
  const sequencedStops = [];
  const unrouted = rawStops.filter(stop => stop.coordinates);
  let currentLat = depotCoord.lat;
  let currentLng = depotCoord.lng;

  while (unrouted.length > 0) {
    let nearestIdx = 0;
    let minDist = Infinity;
    for (let i = 0; i < unrouted.length; i++) {
      const dist = calcDistance(currentLat, currentLng, unrouted[i].coordinates.lat, unrouted[i].coordinates.lng);
      if (dist < minDist) {
        minDist = dist;
        nearestIdx = i;
      }
    }
    const [chosen] = unrouted.splice(nearestIdx, 1);
    chosen.distanceFromPrevKm = Number(minDist.toFixed(1));
    currentLat = chosen.coordinates.lat;
    currentLng = chosen.coordinates.lng;
    sequencedStops.push(chosen);
  }

  sequencedStops.push(...rawStops.filter(stop => !stop.coordinates));

  // Assign sequential sequence numbers and IDs
  sequencedStops.forEach((stop, idx) => {
    stop.sequence = idx + 1;
    stop.stopId = `STOP-${idx + 1}`;
  });

  // Calculate route metrics
  const completedCount = sequencedStops.filter(s => s.status === 'delivered').length;
  const skippedCount = sequencedStops.filter(s => ['skipped', 'failed', 'unavailable'].includes(s.status)).length;
  const pendingCount = sequencedStops.filter(s => ['scheduled', 'pending'].includes(s.status)).length;
  const codCollectedTotal = sequencedStops.filter(s => s.isCOD && s.codCollected).reduce((acc, s) => acc + s.amountToCollect, 0);
  const codPendingTotal = sequencedStops.filter(s => s.isCOD && !s.codCollected && ['scheduled', 'pending'].includes(s.status))
    .reduce((acc, s) => acc + s.amountToCollect, 0);

  // Find the current active stop index (first pending stop)
  const firstPendingIdx = sequencedStops.findIndex(s => ['scheduled', 'pending'].includes(s.status));
  const activeStopIndex = firstPendingIdx !== -1 ? firstPendingIdx : 0;

  res.json({
    success: true,
    driverId,
    vanId: activeDriver.van,
    driverName: activeDriver.name,
    driverPhone: activeDriver.phone,
    route: data.zones.filter(zone => zone.assignedDriverId === driverId).map(zone => zone.name).join(' · ') || activeDriver.van,
    targetDate: date,
    vanTempC: activeDriver.tempC,
    stopsCount: sequencedStops.length,
    completedCount,
    skippedCount,
    pendingCount,
    codCollectedTotal,
    codPendingTotal,
    activeStopIndex,
    stops: sequencedStops
  });
};

const statuses = ['delivered', 'unavailable', 'failed', 'skipped', 'pending'];

function applyUpdate(req, update) {
  if (!update || typeof update !== 'object') return { code: 400, message: 'Invalid delivery update.' };
  const { type, id, status, reason = '', codCollected, date, timestamp } = update;
  if (!['cod_order', 'subscription'].includes(type) || typeof id !== 'string'
      || (status !== undefined && !statuses.includes(status))
      || (status === undefined && !(type === 'cod_order' && codCollected === true))
      || (codCollected !== undefined && (type !== 'cod_order' || codCollected !== true))
      || typeof reason !== 'string' || reason.length > 300) {
    return { code: 400, message: 'Choose a valid delivery update.' };
  }
  const now = Date.now();
  const eventTime = timestamp ? Date.parse(timestamp) : now;
  if (!Number.isFinite(eventTime) || eventTime > now + 300000) {
    return { code: 400, message: 'The update timestamp is invalid.' };
  }
  const at = new Date(Math.min(eventTime, now)).toISOString();
  const isOrder = type === 'cod_order';
  const item = (isOrder ? req.data.orders : req.data.subscriptions).find(row => row.id === id);
  if (!item || !canManage(req, item)) return { code: 404, message: 'Delivery not found for this route.' };
  if (update.driverId !== undefined && update.driverId !== item.driverId) {
    return { code: 409, message: 'This stop was reassigned. Check the updated route.' };
  }
  const targetDate = date || (isOrder ? item.date : todayISO());
  if (!isDate(targetDate) || (isOrder ? item.date !== targetDate : !covers(item, targetDate))) {
    return { code: 400, message: 'This delivery does not fall on the selected date.' };
  }
  if (targetDate > todayISO()) return { code: 409, message: 'Delivery updates open on the scheduled service date.' };
  const current = isOrder ? item.status : stopStatus(item, targetDate);
  const previousUpdate = isOrder ? item.statusUpdatedAt : item.deliveryStates?.[targetDate]?.timestamp;
  if (['paused', 'cancelled'].includes(current)) return { code: 409, message: 'This delivery is paused or cancelled.' };
  if (codCollected && ((current === 'delivered' && !item.codCollected)
      || (status !== undefined && status !== 'delivered'))) {
    return { code: 409, message: 'Review the payment and delivery status with dispatch.' };
  }
  if (previousUpdate && timestamp && eventTime <= Date.parse(previousUpdate)) {
    // A retry of an accepted update is safe. Conflicts must stay visible in the courier review queue.
    if ((!status || status === current) && (!codCollected || item.codCollected)) return { item };
    return { code: 409, message: 'A newer delivery update exists. Review this stop with dispatch.' };
  }
  if (codCollected && ['skipped', 'unavailable', 'failed'].includes(current)) {
    return { code: 409, message: 'This delivery has an issue. Review the payment with dispatch.' };
  }
  if (current === 'delivered') {
    if (status === 'delivered' || status === undefined) return { item };
    return { code: 409, message: 'This delivery is already complete.' };
  }
  if (isOrder) {
    if (status === 'delivered' && !item.codCollected && codCollected !== true && item.total > 0) {
      return { code: 409, message: 'Record the cash payment first.' };
    }
    if (codCollected === true) item.codCollected = true;
    if (status) {
      item.status = status;
      item.skipReason = reason;
      item.statusUpdatedAt = at;
      if (status === 'delivered') item.deliveredAt = at;
    }
  } else {
    item.deliveryStates ||= {};
    item.deliveryStates[targetDate] = { status, reason, timestamp: at };
  }
  return { item };
}

function updateDeliveryStatus(req, res) {
  const result = applyUpdate(req, req.body);
  if (result.code) return error(res, result.code, result.message);
  return res.json({ success: true, message: 'Delivery updated.', item: result.item });
}

function syncOfflineQueue(req, res) {
  const { updates } = req.body;
  if (!Array.isArray(updates) || updates.length > 100) return error(res, 400, 'Send up to 100 delivery updates.');
  const errors = [];
  updates.forEach((update, index) => {
    const result = applyUpdate(req, update);
    if (result.code) errors.push({ index, id: update?.id, error: result.message });
  });
  return res.json({ success: true, processedCount: updates.length - errors.length, failedCount: errors.length, errors });
}

function collectCOD(req, res) {
  const result = applyUpdate(req, { type: 'cod_order', id: req.body.orderId, codCollected: true });
  if (result.code) return error(res, result.code, result.message);
  return res.json({ success: true, message: 'Cash payment recorded.', order: result.item });
}

function markDelivered(req, res) {
  req.body = { ...req.body, status: 'delivered' };
  return updateDeliveryStatus(req, res);
}

module.exports = { getCourierRoute, updateDeliveryStatus, syncOfflineQueue, collectCOD, markDelivered };
