const { plusDays, todayISO } = require('../data/initialData');
const { catalog, matchesDay, describeSubscription } = require('../data/subscriptionPlans');
const { readFarmstead, bookablePlans } = require('../data/storeSettings');
const { makeId, tomorrow, isDate, eligibleDate, customerItems, covers, allowedQuantities, roundMoney,
  checkoutDetails, validPreferences, checkoutDiscount, error } = require('../data/rules');

async function getPlans(_req, res, next) {
  try { res.json({ success: true, plans: bookablePlans(await readFarmstead()) }); }
  catch (error) { next(error); }
}
const getSubscriptions = (req, res) => {
  const today = todayISO();
  const subscriptions = customerItems(req.data.subscriptions).map(sub => {
    const product = req.data.products[sub.product];
    const available = product && (!product.publicationStatus || product.publicationStatus === 'published');
    return { ...describeSubscription(sub, today), productName: product?.name,
      canRebook: Boolean(available && bookablePlans(req.data.farmstead).some(plan => plan.id === sub.plan)) };
  });
  res.json({ success: true, subscriptions });
};

function createSubscription(req, res) {
  const data = req.data;
  const { product = 'a2-cow', plan = 'monthly', quantity = 1, startDate = tomorrow(), redeemCoins } = req.body;
  const prod = typeof product === 'string' && Object.hasOwn(data.products, product) && data.products[product];
  const model = bookablePlans(data.farmstead).find(item => item.id === plan)
    || catalog.find(item => item.id === plan && item.frequency !== 'daily');
  if (prod?.publicationStatus && prod.publicationStatus !== 'published') {
    return error(res, 409, 'This milk is unavailable for new bookings.');
  }
  const details = checkoutDetails(data, req.body);

  if (!prod || !model || !allowedQuantities(quantity, 5)) return error(res, 400, 'Choose an available milk, plan, and 0.5–5 litres.');
  const { days, frequency, deliveryCount } = model;
  if (req.body.days !== undefined && Number(req.body.days) !== days) return error(res, 400, 'The selected plan determines its duration.');
  if (req.body.frequency !== undefined && req.body.frequency !== frequency) return error(res, 400, 'The selected plan determines its delivery days.');
  if (!eligibleDate(startDate)) return error(res, 400, 'Choose a start date from tomorrow onwards.');
  if (!details || !validPreferences(details, data)) return error(res, 400, 'Enter a valid delivery address, mobile number, and preferences.');
  if (!details.zone) return error(res, 400, 'Delivery is unavailable for this PIN code.');

  const firstDelivery = Array.from({ length: 7 }, (_, offset) => plusDays(startDate, offset))
    .find(date => matchesDay(frequency, date));
  if (!firstDelivery || !isDate(plusDays(firstDelivery, days - 1))) return error(res, 400, 'Choose an earlier start date.');
  const id = makeId('SUB');
  const subtotal = roundMoney(prod.price * Number(quantity) * deliveryCount);
  const discount = checkoutDiscount(data, redeemCoins, 50, subtotal, id, 'Subscription discount');
  const subscription = {
    ...details, id, owner: 'customer', product, plan, days, quantity: Number(quantity),
    frequency, startDate: firstDelivery, discount, total: roundMoney(subtotal - discount),
    planName: model.name, planSchedule: model.schedule,
    status: 'active', deliveryStates: {}, createdAt: new Date().toISOString()
  };
  data.subscriptions.push(subscription);
  return res.status(201).json({ success: true, message: 'Subscription scheduled.',
    subscription: describeSubscription(subscription, todayISO()) });
}

function toggleSubscription(req, res) {
  const sub = customerItems(req.data.subscriptions).find(item => item.id === req.params.id);
  if (!sub) return error(res, 404, 'Subscription not found.');
  const today = todayISO();
  if (!describeSubscription(sub, today).canPause) {
    return error(res, 409, 'This subscription has no remaining deliveries.');
  }
  const status = req.body.status ?? (sub.status === 'active' ? 'paused' : 'active');
  if (!['paused', 'active'].includes(status)) return error(res, 400, 'Choose an active or paused status.');
  const message = status === 'active' ? 'Subscription resumed.' : 'Subscription paused.';
  if (sub.status !== status) {
    if (status === 'paused' && covers(sub, today)) {
      sub.deliveryStates ||= {};
      const state = sub.deliveryStates[today];
      sub.deliveryStates[today] = typeof state === 'object' && state
        ? { ...state, locked: true } : { status: state || 'scheduled', locked: true };
    }
    sub.status = status;
  }
  return res.json({ success: true, message, status, subscription: describeSubscription(sub, today) });
}

module.exports = { getPlans, getSubscriptions, createSubscription, toggleSubscription };
