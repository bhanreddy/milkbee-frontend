const { todayISO } = require('../data/initialData');
const { settingsFrom } = require('../data/storeSettings');
const { makeId, tomorrow, eligibleDate, customerItems, allowedQuantities, roundMoney,
  milkForBooking, checkoutDetails, validPreferences, coinDiscount, checkoutDiscount, error } = require('../data/rules');

const getOrders = (req, res) => res.json({ success: true, orders: customerItems(req.data.orders) });

function createOrder(req, res) {
  const data = req.data;
  const { product, quantity = 1, date = tomorrow(), redeemCoins, expectedSubtotal, expectedDiscount } = req.body;
  const prod = milkForBooking(data.products, product);
  if (prod?.publicationStatus && prod.publicationStatus !== 'published') {
    return error(res, 409, 'This milk is unavailable for new bookings.');
  }
  const details = checkoutDetails(data, req.body);

  if (!prod || !allowedQuantities(quantity, 5)) return error(res, 400, 'Choose an available milk and 0.5–5 litres.');
  if (!eligibleDate(date)) return error(res, 400, 'Choose a delivery date from tomorrow onwards.');
  if (!details || !validPreferences(details, data)) return error(res, 400, 'Enter a valid delivery address, mobile number, and preferences.');
  if (!details.zone) return error(res, 400, 'Delivery is unavailable for this PIN code.');

  const subtotal = roundMoney((prod.trialPrice ?? prod.price) * Number(quantity));
  const discount = coinDiscount(data, redeemCoins, settingsFrom(data.farmstead).pricing.trialCoins, subtotal);
  if ((expectedSubtotal !== undefined && expectedSubtotal !== subtotal) || (expectedDiscount !== undefined && expectedDiscount !== discount)) {
    return error(res, 409, 'Your trial price or discount changed. Review the updated total before booking.');
  }
  const id = makeId('COD');
  checkoutDiscount(data, discount, id, 'One-time delivery discount');
  const order = {
    ...details, id, owner: 'customer', product: prod.id, productName: prod.name, date, quantity: Number(quantity),
    subtotal, discount, total: roundMoney(subtotal - discount), paymentMode: 'Cash on Arrival (COD)',
    status: 'confirmed', codCollected: false, createdAt: new Date().toISOString()
  };
  data.orders.push(order);
  return res.status(201).json({ success: true, message: 'One-time delivery booked.', order });
}

function cancelOrder(req, res) {
  const data = req.data;
  const order = customerItems(data.orders).find(item => item.id === req.params.id);
  if (!order) return error(res, 404, 'Order not found.');
  if (order.status === 'cancelled') return res.json({ success: true, message: 'Order cancelled.', order });
  if (!['confirmed', 'pending'].includes(order.status) || order.codCollected || !eligibleDate(order.date)) {
    return error(res, 409, 'This order can no longer be cancelled online.');
  }
  order.status = 'cancelled';
  if (order.discount > 0) {
    data.coinLedger.push({ id: 'REFUND-' + order.id, date: todayISO(), amount: order.discount, reason: 'Cancelled delivery refund' });
  }
  return res.json({ success: true, message: 'Order cancelled.', order });
}

module.exports = { getOrders, createOrder, cancelOrder };
