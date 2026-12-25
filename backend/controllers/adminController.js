// backend/controllers/adminController.js
const { makeId, covers, stopStatus, slotName, error, orderQuantity, orderPickingList, isMarketplaceOrder, isPincode } = require('../data/rules');
const { todayISO, plusDays } = require('../data/initialData');

const getAdminMetrics = (req, res) => {
  const data = req.data;
  const today = todayISO();
  const tomorrow = plusDays(today, 1);
  const targetDate = req.query.date || tomorrow;

  const activeSubs = data.subscriptions.filter(sub => sub.status === 'active' && plusDays(sub.startDate, sub.days - 1) >= targetDate);

  let scheduledBottles = 0;
  let volumeLitres = 0;
  let pendingCODAmount = 0;
  let collectedCODAmount = 0;

  for (const sub of activeSubs) {
    if (!covers(sub, targetDate) || stopStatus(sub, targetDate) === 'paused') continue;
    scheduledBottles += Math.ceil(sub.quantity);
    volumeLitres += sub.quantity;
  }

  const orders = data.orders.filter(o => o.date === targetDate && o.status !== 'cancelled');
  for (const ord of orders) {
    if (!isMarketplaceOrder(ord)) {
      scheduledBottles += Math.ceil(ord.quantity);
      volumeLitres += ord.quantity;
    }
    if (ord.codCollected || ord.status === 'delivered') {
      collectedCODAmount += (ord.total || 0);
    } else if (ord.status === 'pending' || ord.status === 'confirmed') {
      pendingCODAmount += (ord.total || 0);
    }
  }

  // Zone statistics
  const zoneStats = {};
  for (const z of (data.zones || [])) {
    zoneStats[z.id] = {
      id: z.id,
      name: z.name,
      van: z.van,
      customersCount: 0,
      litres: 0
    };
  }

  for (const sub of activeSubs) {
    if (!covers(sub, targetDate) || stopStatus(sub, targetDate) === 'paused') continue;
    const zid = sub.zone;
    if (zoneStats[zid]) {
      zoneStats[zid].customersCount++;
      zoneStats[zid].litres += sub.quantity;
    }
  }
  for (const ord of orders) {
    const zid = ord.zone;
    if (zoneStats[zid]) {
      zoneStats[zid].customersCount++;
      if (!isMarketplaceOrder(ord)) zoneStats[zid].litres += ord.quantity;
    }
  }

  const totalCoins = data.totalCoins ?? data.coinLedger.reduce((sum, c) => sum + Math.max(c.amount, 0), 0);

  res.json({
    success: true,
    targetDate,
    metrics: {
      activeSubscriptions: activeSubs.length,
      tomorrowScheduledBottles: scheduledBottles,
      tomorrowVolumeLitres: Number(volumeLitres.toFixed(1)),
      coldChainTempC: data.farmstead.chillerTempC ?? null,
      transitTempC: data.drivers.find(driver => driver.tempC != null)?.tempC ?? null,
      qualityPurityScore: 'See batch report',
      pendingCODAmount,
      collectedCODAmount,
      totalCoinsCirculating: totalCoins,
      activeDriversCount: (data.drivers || []).filter(driver => driver.active).length,
      zoneBreakdown: Object.values(zoneStats)
    }
  });
};

const getAdminManifest = (req, res) => {
  const data = req.data;
  const targetDate = req.query.date || plusDays(todayISO(), 1);

  const manifest = [];

  // Subscriptions drops
  for (const sub of data.subscriptions) {
    if (!covers(sub, targetDate)) continue;
    const subStart = sub.startDate;
    const subEnd = plusDays(sub.startDate, sub.days - 1);

    if (targetDate >= subStart && targetDate <= subEnd) {
      const deliveryState = (sub.deliveryStates && sub.deliveryStates[targetDate]) || {};
      const isPaused = stopStatus(sub, targetDate) === 'paused';
      const isDelivered = stopStatus(sub, targetDate) === 'delivered';
      const isIssue = ['failed', 'unavailable', 'skipped'].includes(stopStatus(sub, targetDate));
      const prod = data.products[sub.product] || { name: sub.product };
      const driver = data.drivers.find(d => d.id === sub.driverId && d.active) || { name: 'Unassigned', van: '—' };

      let statusLabel = 'Scheduled for Dawn Dispatch';
      if (isPaused) statusLabel = 'Paused by Customer';
      else if (isDelivered) statusLabel = 'Delivered to Porch';
      else if (isIssue) statusLabel = `Issue: ${deliveryState.reason || stopStatus(sub, targetDate)}`;

      manifest.push({
        id: `MAN-SUB-${sub.id}`,
        type: 'subscription',
        sourceId: sub.id,
        recipient: sub.name,
        phone: sub.phone,
        address: sub.address,
        landmark: sub.landmark,
        coordinates: sub.coordinates,
        zone: sub.zone,
        assignedDriver: driver.name,
        driverId: driver.id || null,
        van: driver.van,
        product: prod.name,
        quantity: `${sub.quantity} L`,
        quantityVal: sub.quantity,
        isCOD: false,
        amountDue: 0,
        status: statusLabel,
        statusCode: isDelivered ? 'delivered' : isPaused ? 'paused' : isIssue ? 'issue' : 'pending',
        slot: sub.deliveryWindow || slotName(sub.deliverySlot, data.farmstead),
        dispatchStage: isDelivered ? 'Delivered' : isPaused ? 'Paused' : 'Pre-bottling Stage'
      });
    }
  }

  // COD orders
  const orders = data.orders.filter(o => o.date === targetDate && o.status !== 'cancelled');
  for (const ord of orders) {
    const prod = data.products[ord.product] || { name: ord.productName || ord.product };
    const driver = data.drivers.find(d => d.id === ord.driverId && d.active) || { name: 'Unassigned', van: '—' };
    const isDelivered = ord.status === 'delivered';
    const isIssue = ['failed', 'unavailable', 'skipped'].includes(ord.status);

    let statusLabel = isDelivered ? 'Delivered' : isIssue ? `Issue: ${ord.skipReason || ord.status}` : 'Confirmed for Delivery';

    manifest.push({
      id: `MAN-ORD-${ord.id}`,
      type: 'cod_order',
      sourceId: ord.id,
      recipient: ord.name,
      phone: ord.phone,
      address: ord.address,
      landmark: ord.landmark,
      coordinates: ord.coordinates,
      zone: ord.zone,
      assignedDriver: driver.name,
      driverId: driver.id || null,
      van: driver.van,
      product: prod.name,
      quantity: orderQuantity(ord),
      items: ord.marketplaceLines,
      quantityVal: ord.quantity,
      isCOD: true,
      amountDue: ord.total,
      codCollected: ord.codCollected,
      status: statusLabel,
      statusCode: isDelivered ? 'delivered' : isIssue ? 'issue' : 'pending',
      slot: ord.deliveryWindow || slotName(ord.deliverySlot, data.farmstead),
      dispatchStage: isDelivered ? 'Delivered' : `Loaded on ${driver.van}`
    });
  }

  res.json({
    success: true,
    date: targetDate,
    totalStops: manifest.length,
    drivers: data.drivers.filter(driver => driver.active).map(({ id, name, van }) => ({ id, name, van })),
    manifest
  });
};

const getCustomerMap = (req, res) => {
  const data = req.data;
  const targetDate = req.query.date || plusDays(todayISO(), 1);
  const zoneFilter = req.query.zone;
  const driverFilter = req.query.driverId;
  const statusFilter = req.query.status;

  const markers = [];

  // 1. Depot / Farm Marker
  markers.push({
    id: 'DEPOT-01',
    isDepot: true,
    name: data.farmstead.hubName,
    address: 'Madhapur Cold-Storage & Dispatch Depot, Hyderabad',
    coordinates: data.farmstead.hubCoordinates,
    type: 'depot',
    symbol: '🏭',
    status: 'active',
    temperature: `${data.farmstead.chillerTempC}°C`
  });

  // 2. Customer Subscriptions
  for (const sub of data.subscriptions) {
    if (!covers(sub, targetDate)) continue;
    if (zoneFilter && zoneFilter !== 'all' && sub.zone !== zoneFilter) continue;
    if (driverFilter && driverFilter !== 'all' && sub.driverId !== driverFilter) continue;

    const deliveryState = (sub.deliveryStates && sub.deliveryStates[targetDate]) || {};
    const isPaused = stopStatus(sub, targetDate) === 'paused';
    const isDelivered = stopStatus(sub, targetDate) === 'delivered';
    const isIssue = ['failed', 'unavailable', 'skipped'].includes(stopStatus(sub, targetDate));

    let markerStatus = 'pending';
    if (isDelivered) markerStatus = 'delivered';
    else if (isPaused) markerStatus = 'paused';
    else if (isIssue) markerStatus = 'failed';

    if (statusFilter && statusFilter !== 'all' && markerStatus !== statusFilter) continue;

    const prod = data.products[sub.product] || { name: sub.product };
    const driver = data.drivers.find(d => d.id === sub.driverId) || { name: 'Unassigned', van: '—' };
    const coords = sub.coordinates || null;

    markers.push({
      id: sub.id,
      type: 'subscription',
      name: sub.name,
      phone: sub.phone,
      address: sub.address,
      landmark: sub.landmark,
      coordinates: coords,
      zone: sub.zone,
      product: prod.name,
      quantity: `${sub.quantity} L`,
      quantityVal: sub.quantity,
      plan: sub.plan,
      symbol: sub.product === 'buffalo' ? '🥛' : '🍼',
      markerStatus,
      assignedDriver: driver.name,
      van: driver.van,
      isCOD: false,
      amountToCollect: 0,
      instructions: sub.instructions || (sub.silentDrop ? 'Silent drop requested.' : ''),
      updatedAt: deliveryState.timestamp || sub.createdAt
    });
  }

  // 3. One-Time COD Orders
  const orders = data.orders.filter(o => o.date === targetDate && o.status !== 'cancelled');
  for (const ord of orders) {
    if (zoneFilter && zoneFilter !== 'all' && ord.zone !== zoneFilter) continue;
    if (driverFilter && driverFilter !== 'all' && ord.driverId !== driverFilter) continue;

    const isDelivered = ord.status === 'delivered';
    const isIssue = ['failed', 'unavailable', 'skipped'].includes(ord.status);

    let markerStatus = 'pending';
    if (isDelivered) markerStatus = 'delivered';
    else if (isIssue) markerStatus = 'failed';

    if (statusFilter && statusFilter !== 'all' && markerStatus !== statusFilter) continue;

    const prod = data.products[ord.product] || { name: ord.productName || ord.product };
    const driver = data.drivers.find(d => d.id === ord.driverId) || { name: 'Unassigned', van: '—' };
    const coords = ord.coordinates || null;

    markers.push({
      id: ord.id,
      type: 'cod_order',
      name: ord.name,
      phone: ord.phone,
      address: ord.address,
      landmark: ord.landmark,
      coordinates: coords,
      zone: ord.zone,
      product: prod.name,
      quantity: orderQuantity(ord),
      items: ord.marketplaceLines,
      quantityVal: ord.quantity,
      plan: '1-Day COD',
      symbol: ord.product === 'buffalo' ? '🥛' : '🍼',
      markerStatus,
      assignedDriver: driver.name,
      van: driver.van,
      isCOD: true,
      amountToCollect: ord.total,
      codCollected: ord.codCollected,
      instructions: orderPickingList(ord) || ord.notes || (isIssue || isDelivered || ord.codCollected ? '' : `Collect ₹${ord.total} COD.`),
      updatedAt: ord.deliveredAt || ord.createdAt
    });
  }

  // Summary counts
  const deliveredCount = markers.filter(m => !m.isDepot && m.markerStatus === 'delivered').length;
  const pendingCount = markers.filter(m => !m.isDepot && m.markerStatus === 'pending').length;
  const failedCount = markers.filter(m => !m.isDepot && m.markerStatus === 'failed').length;
  const pausedCount = markers.filter(m => !m.isDepot && m.markerStatus === 'paused').length;

  res.json({
    success: true,
    date: targetDate,
    center: { lat: 17.4420, lng: 78.3850 },
    zoom: 12,
    zones: data.zones || [],
    drivers: data.drivers || [],
    totalCustomers: markers.filter(m => !m.isDepot).length,
    counts: {
      delivered: deliveredCount,
      pending: pendingCount,
      failed: failedCount,
      paused: pausedCount
    },
    markers
  });
};

const getBlueprintData = (req, res) => {
  const data = req.data;
  const targetDate = req.query.date || plusDays(todayISO(), 1);
  const zoneFilter = req.query.zone;
  const driverFilter = req.query.driverId;

  // Fetch full customer map markers
  const subReq = { data, query: { date: targetDate, zone: zoneFilter, driverId: driverFilter } };
  let mapData;
  getCustomerMap(subReq, {
    json: (result) => { mapData = result; }
  });

  const customerList = (mapData?.markers || []).filter(m => !m.isDepot).map((m, idx) => ({
    sequence: idx + 1,
    id: m.id,
    type: m.type,
    name: m.name,
    phone: m.phone,
    address: m.address,
    landmark: m.landmark,
    zone: m.zone,
    point: m.coordinates || null,
    coordinates: m.coordinates ? `${m.coordinates.lat.toFixed(4)}°N, ${m.coordinates.lng.toFixed(4)}°E` : '—',
    product: m.product,
    quantity: m.quantity,
    paymentStatus: !m.isCOD ? 'Subscription'
      : m.codCollected || m.markerStatus === 'delivered' ? `COD Paid (₹${m.amountToCollect})`
        : m.markerStatus === 'failed' ? 'Uncollected' : `COD Due (₹${m.amountToCollect})`,
    markerStatus: m.markerStatus,
    symbol: m.symbol,
    assignedDriver: m.assignedDriver,
    van: m.van,
    notes: m.instructions
  }));

  res.json({
    success: true,
    blueprintMeta: {
      title: 'TOWN-WIDE MILK DISTRIBUTION MASTER BLUEPRINT',
      region: 'Hyderabad Western Metropolitan Cluster',
      targetDate,
      drawnBy: 'MilkBee Logistics Engineering Desk',
      scale: '1:25,000 Architectural Dispatch Grid',
      depot: data.farmstead.hubName,
      chillerTempC: data.farmstead.chillerTempC ?? null,
      paperFormatsSupported: ['A4 Portrait', 'A4 Landscape', 'A3 Architectural Landscape', 'PDF High-Res Vector']
    },
    legend: [
      { symbol: '🍼', label: 'A2 Gir Cow Milk Drop', desc: 'Raw single-herd cow milk in sterilized amber glass' },
      { symbol: '🥛', label: 'Murrah Buffalo Milk Drop', desc: '7.5% natural fat whole milk in sterilized amber glass' },
      { state: 'delivered', color: '#16a34a', label: 'Delivered (Verified Drop)', desc: 'Successful doorstep delivery with timestamp' },
      { state: 'pending', color: '#f59e0b', label: 'Pending / En Route', desc: 'Loaded on refrigerated reefer van for dawn dispatch' },
      { state: 'failed', color: '#dc2626', label: 'Issue / Unavailable', desc: 'Gate locked, access restricted or skipped with reason' },
      { state: 'paused', color: '#6b7280', label: 'Customer Paused', desc: 'Delivery paused by customer on vacation schedule' }
    ],
    zones: data.zones || [],
    drivers: data.drivers || [],
    customerList,
    stats: mapData?.counts || {}
  });
};

const assignZoneOrDriver = (req, res) => {
  const data = req.data;
  const { type, id, driverId, zoneId } = req.body;

  if (!id || !driverId) {
    return res.status(400).json({ success: false, error: 'id and driverId are required' });
  }

  if (zoneId && !data.zones.some(zone => zone.id === zoneId)) return error(res, 400, 'Zone not found.');
  const driver = data.drivers.find(d => d.id === driverId && d.active);
  if (!driver) {
    return res.status(404).json({ success: false, error: 'Driver not found' });
  }

  if (type === 'zone') {
    const zone = data.zones.find(z => z.id === id);
    if (!zone) return res.status(404).json({ success: false, error: 'Zone not found' });
    zone.assignedDriverId = driverId;
    zone.van = driver.van;

    // Update all customers in this zone
    data.subscriptions.forEach(s => {
      if (s.zone === id) s.driverId = driverId;
    });
    const today = todayISO();
    data.orders.forEach(o => {
      if (o.zone === id && o.date >= today && ['scheduled', 'confirmed', 'pending'].includes(o.status)) o.driverId = driverId;
    });
    return res.json({ success: true, message: `Zone ${zone.name} assigned to ${driver.name} (${driver.van}).` });
  } else if (['customer', 'subscription', 'cod_order'].includes(type)) {
    const sub = type !== 'cod_order' && data.subscriptions.find(s => s.id === id);
    if (sub) {
      sub.driverId = driverId;
      if (zoneId) sub.zone = zoneId;
      return res.json({ success: true, message: `Customer ${sub.name} assigned to ${driver.name}.` });
    }
    const ord = type !== 'subscription' && data.orders.find(o => o.id === id);
    if (ord) {
      if (ord.date < todayISO() || !['scheduled', 'confirmed', 'pending'].includes(ord.status)) {
        return error(res, 409, 'Only pending deliveries can be reassigned.');
      }
      ord.driverId = driverId;
      if (zoneId) ord.zone = zoneId;
      return res.json({ success: true, message: `Order ${ord.id} assigned to ${driver.name}.` });
    }
    return res.status(404).json({ success: false, error: 'Customer order or subscription not found' });
  }

  return error(res, 400, 'Choose a zone, order or subscription to assign.');
};

const { localHeroCards } = require('../data/heroCards');
const v = require('../marketplace/validation');

function addHeroCard(req, res) {
  const current = localHeroCards(req.data);
  const original = req.params.id ? current.find(card => card.id === req.params.id) : null;
  if (req.params.id && !original) return error(res, 404, 'Hero card not found.');
  const raw = { ...original, ...req.body };
  try {
    const title = v.string(raw.title, 'card title', 120, true);
    const card = {
      id: original?.id || makeId('hero'), title,
      tag: v.string(raw.tag, 'badge text', 60).toUpperCase() || 'FEATURED',
      tagIcon: v.string(raw.tagIcon, 'badge icon', 50) || 'sparkles',
      detail: v.string(raw.detail, 'subtitle', 180) || 'Fresh farm specialty',
      badgeBg: v.string(raw.badgeBg, 'badge background', 50) || 'rgba(255, 255, 255, 0.2)',
      badgeColor: v.string(raw.badgeColor, 'badge colour', 50) || '#FFFFFF',
      bg: v.string(raw.bg, 'background colour', 50) || '#24304A',
      accent: v.string(raw.accent, 'accent colour', 50) || '#EBC78A',
      photoBg: v.string(raw.photoBg, 'photo background', 50) || '#24304A',
      image: v.photo(raw.image) || '/assets/morning-milk.jpg',
      productId: raw.productId ? v.id(raw.productId, 'product') : 'a2-cow',
      productType: v.choice(raw.productType || 'milk', ['milk', 'pantry'], 'product type'),
      productName: v.string(raw.productName, 'product name', 120) || title,
      price: v.optionalNumber(raw.price, 'price', { min: 0, max: 1000000, decimals: 2 }),
      unit: v.string(raw.unit, 'pack size', 80),
      description: v.string(raw.description, 'description', 3000)
    };
    const cards = original ? current.map(item => item.id === card.id ? card : item) : [card, ...current];
    req.data.heroCards = cards;
    return res.status(original ? 200 : 201).json({ success: true, card, cards });
  } catch (failure) {
    if (failure instanceof v.MarketError) return error(res, failure.status, failure.message);
    throw failure;
  }
}

function deleteHeroCard(req, res) {
  const current = localHeroCards(req.data);
  const cardId = req.params.id;
  const cards = current.filter(card => card.id !== cardId);
  if (cards.length === current.length) return error(res, 404, 'Hero card not found.');
  req.data.heroCards = cards;
  return res.json({ success: true, deletedId: cardId, cards });
}

function updatePincode(req, res) {
  const { zoneId, pin } = req.params;
  if (!isPincode(pin)) return error(res, 400, 'Enter a valid six-digit PIN code.');
  const { zones } = req.data;
  const zone = zones.find(item => item.id === zoneId);
  if (!zone) return error(res, 404, 'Zone not found.');
  if (req.method === 'DELETE') {
    if (!zone.pincodes.includes(pin)) return error(res, 404, 'PIN code not found in this zone.');
    zone.pincodes = zone.pincodes.filter(value => value !== pin);
  } else {
    const existing = zones.find(item => item.pincodes.includes(pin));
    if (existing) return error(res, 409, `${pin} is already available in ${existing.name}.`);
    zone.pincodes.push(pin);
    zone.pincodes.sort();
  }
  return res.json({ success: true, zones });
}

module.exports = {
  updatePincode,
  getAdminMetrics,
  getAdminManifest,
  getCustomerMap,
  getBlueprintData,
  assignZoneOrDriver,
  addHeroCard,
  deleteHeroCard
};
