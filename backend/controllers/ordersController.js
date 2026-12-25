const { todayISO } = require('../data/initialData');
const { makeId, tomorrow, eligibleDate, customerItems, allowedQuantities, roundMoney,
  checkoutDetails, validPreferences, checkoutDiscount, error } = require('../data/rules');

const getOrders = (req, res) => res.json({ success: true, orders: customerItems(req.data.orders) });

function createOrder(req, res) {
  const data = req.data;
  const { product = 'a2-cow', quantity = 1, date = tomorrow(), redeemCoins } = req.body;
  const prod = typeof product === 'string' && Object.hasOwn(data.products, product) && data.products[product];
  if (prod?.publicationStatus && prod.publicationStatus !== 'published') {
    return error(res, 409, 'This milk is unavailable for new bookings.');
  }
  const details = checkoutDetails(data, req.body);

  if (!prod || !allowedQuantities(quantity, 5)) return error(res, 400, 'Choose an available milk and 0.5–5 litres.');
  if (!eligibleDate(date)) return error(res, 400, 'Choose a delivery date from tomorrow onwards.');
  if (!details || !validPreferences(details, data)) return error(res, 400, 'Enter a valid delivery address, mobile number, and preferences.');
  if (!details.zone) return error(res, 400, 'Delivery is unavailable for this PIN code.');

  const id = makeId('COD');
  const subtotal = roundMoney(prod.price * Number(quantity));
  const discount = checkoutDiscount(data, redeemCoins, 20, subtotal, id, 'One-time delivery discount');
  const order = {
    ...details, id, owner: 'customer', product, productName: prod.name, date, quantity: Number(quantity),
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
