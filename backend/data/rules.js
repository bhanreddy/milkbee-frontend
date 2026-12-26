const { randomUUID } = require('node:crypto');
const { todayISO, plusDays } = require('./initialData');
const { matchesDay } = require('./subscriptionPlans');
const { activeSlots, slotName } = require('./storeSettings');

const makeId = prefix => prefix + '-' + randomUUID();
const isDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const isPincode = value => typeof value === 'string' && /^[1-9]\d{5}$/.test(value);
const tomorrow = () => plusDays(todayISO(), 1);
const eligibleDate = date => isDate(date) && date >= tomorrow();
const balanceOf = data => data.coinLedger.reduce((sum, item) => sum + Number(item.amount || 0), 0);
const roundMoney = amount => Math.round(amount * 100) / 100;
const error = (res, status, message) => res.status(status).json({ success: false, error: message });
const isMarketplaceOrder = item => Boolean(item.marketplaceLines?.length);
const orderQuantity = item => isMarketplaceOrder(item) ? `${item.quantity} ${item.quantity === 1 ? 'pack' : 'packs'}` : `${item.quantity} L`;
const orderPickingList = item => item.marketplaceLines?.map(line => `${line.quantity} × ${line.name} · ${line.label}`).join('; ');
const customerItems = items => items.filter(item => item.owner === 'customer');
const stopStatus = (sub, date) => {
  const state = sub.deliveryStates?.[date];
  const status = typeof state === 'string' ? state : state?.status;
  if (['delivered', 'failed', 'skipped', 'unavailable'].includes(status)) return status;
  return sub.status === 'paused' && !state?.locked ? 'paused' : status || 'scheduled';
};
const covers = (sub, date) => ['active', 'paused', 'completed'].includes(sub.status)
  && date >= sub.startDate && date <= plusDays(sub.startDate, sub.days - 1) && matchesDay(sub.frequency, date);
const mutableDate = (sub, date) => covers(sub, date) && sub.status === 'active'
  && ['scheduled', 'pending', 'paused'].includes(stopStatus(sub, date));
const allowedQuantities = (value, max) => ['number', 'string'].includes(typeof value)
  && Number(value) >= 0.5 && Number(value) <= max && Number.isInteger(Number(value) * 2);
const bottleName = bottle => bottle === 'pouch' ? 'Pouch' : 'Returnable glass bottle';
const milkForBooking = (products, id) => id === undefined
  ? Object.values(products).find(product => !product.publicationStatus || product.publicationStatus === 'published')
  : typeof id === 'string' && Object.hasOwn(products, id) ? products[id] : undefined;

function deliveryRange(query) {
  const from = query.from || todayISO();
  const days = Number(query.days ?? 14);
  if (!isDate(from) || !Number.isInteger(days) || days < 1 || days > 60) return null;
  const through = plusDays(from, days - 1);
  return isDate(through) ? { from, days, through } : null;
}

function checkoutDetails(data, input) {
  const fields = ['name', 'phone', 'address', 'landmark', 'city', 'pincode'];
  const point = Object.fromEntries(fields.map(key => {
    const value = input[key] ?? data.customer[key];
    return [key, typeof value === 'string' ? value.trim() : ''];
  }));
  const legacyPin = input.pincode === undefined && typeof input.address === 'string'
    ? input.address.match(/\b(\d{6})$/)?.[1]
    : null;
  if (legacyPin) point.pincode = legacyPin;
  if (!point.name || !point.address || point.address.length > 300
      || !/^[6-9][0-9]{9}$/.test(point.phone) || !point.city || !isPincode(point.pincode)) return null;

  const zone = data.zones?.find(item => item.pincodes?.includes(point.pincode));
  const slots = activeSlots(data);
  const deliverySlot = input.deliverySlot ?? (slots.some(slot => slot.id === data.customer.deliverySlot)
    ? data.customer.deliverySlot : slots[0]?.id);
  return {
    name: point.name,
    phone: point.phone,
    address: legacyPin ? point.address : [point.address, [point.city, point.pincode].join(' ')].join(', '),
    landmark: point.landmark,
    zone: zone?.id,
    driverId: zone?.assignedDriverId,
    deliverySlot,
    deliveryWindow: slotName(deliverySlot, data.farmstead),
    bottlePref: input.bottlePref ?? data.customer.bottlePref ?? 'glass',
    silentDrop: input.silentDrop ?? data.customer.silentDrop ?? false
  };
}

function validPreferences(item, data) {
  return activeSlots(data).some(slot => slot.id === item.deliverySlot) && ['glass', 'pouch'].includes(item.bottlePref)
    && typeof item.silentDrop === 'boolean';
}

function coinDiscount(data, redeem, max, subtotal) {
  return redeem === true ? roundMoney(Math.max(0, Math.min(balanceOf(data), max, subtotal))) : 0;
}

function checkoutDiscount(data, discount, reference, reason) {
  if (discount) data.coinLedger.push({ id: 'USE-' + reference, date: todayISO(), amount: -discount, reason });
}

module.exports = {
  makeId, isDate, isPincode, tomorrow, eligibleDate, balanceOf, roundMoney, error, customerItems, isMarketplaceOrder, orderQuantity, orderPickingList, stopStatus, covers,
  mutableDate, allowedQuantities, milkForBooking, checkoutDetails, validPreferences, coinDiscount, checkoutDiscount, slotName, bottleName, deliveryRange
};
