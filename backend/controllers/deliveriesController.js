const { todayISO, plusDays } = require('../data/initialData');
const { customerItems, covers, stopStatus, mutableDate, isDate, eligibleDate, error, orderQuantity, isMarketplaceOrder, deliveryRange, slotName } = require('../data/rules');

function getDeliveries(req, res) {
  const range = req.deliveryRange || deliveryRange(req.query);
  if (!range) return error(res, 400, 'Choose a valid start date and a range between 1 and 60 days.');
  const { from, days, through } = range;
  const today = todayISO();
  const tomorrow = plusDays(today, 1);
  const data = req.data;
  const subscriptions = customerItems(data.subscriptions);
  const ordersByDate = new Map();
  for (const order of customerItems(data.orders)) {
    if (order.status === 'cancelled' || order.date < from || order.date > through) continue;
    if (!ordersByDate.has(order.date)) ordersByDate.set(order.date, []);
    ordersByDate.get(order.date).push(order);
  }
  const schedule = Array.from({ length: days }, (_, index) => {
    const date = plusDays(from, index);
    const full = new Date(date + 'T12:00:00+05:30');
    const format = options => full.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', ...options });
    const common = item => ({
      product: item.product, productName: data.products[item.product]?.name || item.productName,
      quantity: item.quantity, slot: item.deliverySlot || data.customer.deliverySlot || 'dawn',
      deliveryWindow: item.deliveryWindow || slotName(item.deliverySlot || data.customer.deliverySlot, data.farmstead),
      bottlePref: item.bottlePref || data.customer.bottlePref || 'glass'
    });
    const items = subscriptions.filter(sub => covers(sub, date)).map(sub => ({
      ...common(sub), type: 'subscription', subId: sub.id, status: stopStatus(sub, date),
      canPause: eligibleDate(date) && mutableDate(sub, date)
    }));
    for (const order of ordersByDate.get(date) || []) {
      items.push({ ...common(order), type: 'order', orderId: order.id, quantityLabel: orderQuantity(order), marketplace: isMarketplaceOrder(order),
        status: order.status, total: order.total, codCollected: order.codCollected });
    }
    return {
      date, dayName: format({ weekday: 'short' }), monthName: format({ month: 'short' }),
      dayNumber: Number(date.slice(-2)), isToday: date === today, isTomorrow: date === tomorrow,
      itemsCount: items.length, isPaused: items.length > 0 && items.every(item => item.status === 'paused'),
      hasScheduledDelivery: items.some(item => ['scheduled', 'confirmed', 'pending'].includes(item.status)), items
    };
  });
  return res.json({ success: true, today, count: schedule.length, schedule });
}

function toggleDeliveryDate(req, res) {
  const { date, subId, state } = req.body;
  if (!eligibleDate(date)) return error(res, 400, 'Choose a delivery date from tomorrow onwards.');
  const sub = customerItems(req.data.subscriptions).find(item => subId ? item.id === subId : mutableDate(item, date));
  if (!sub) return error(res, 404, 'No matching subscription delivery.');
  if (!mutableDate(sub, date)) return error(res, 409, 'This delivery cannot be changed.');
  const next = state ?? (stopStatus(sub, date) === 'paused' ? 'scheduled' : 'paused');
  if (!['paused', 'scheduled'].includes(next)) return error(res, 400, 'Choose a valid delivery status.');
  sub.deliveryStates ||= {};
  sub.deliveryStates[date] = next;
  return res.json({ success: true, message: next === 'paused' ? 'Delivery paused.' : 'Delivery resumed.',
    date, state: next, subId: sub.id });
}

function setVacation(req, res) {
  const { startDate, endDate, subId } = req.body;
  if (!eligibleDate(startDate) || !isDate(endDate) || endDate < startDate || endDate > plusDays(startDate, 59)) {
    return error(res, 400, 'Choose a future date range of up to 60 days.');
  }
  const subscriptions = customerItems(req.data.subscriptions).filter(sub => !subId || sub.id === subId);
  const dates = new Set();
  let deliveriesPaused = 0;
  for (let date = startDate; date <= endDate; date = plusDays(date, 1)) {
    for (const sub of subscriptions.filter(item => mutableDate(item, date))) {
      sub.deliveryStates ||= {};
      if (stopStatus(sub, date) !== 'paused') deliveriesPaused++;
      sub.deliveryStates[date] = 'paused';
      dates.add(date);
    }
  }
  if (!dates.size) return error(res, 409, 'No active deliveries fall within those dates.');
  return res.json({ success: true, message: deliveriesPaused ? 'Vacation pause saved.' : 'These deliveries are already paused.',
    daysPaused: dates.size, deliveriesPaused, startDate, endDate });
}

module.exports = { getDeliveries, toggleDeliveryDate, setVacation };
