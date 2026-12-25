const { error, validPreferences, isPincode } = require('../data/rules');
const { activeSlots } = require('../data/storeSettings');

const getCustomer = (req, res) => res.json({ success: true, customer: req.data.customer });

function updateCustomer(req, res) {
  const customer = { ...req.data.customer };
  if (req.body.deliverySlot === undefined && !activeSlots(req.data).some(slot => slot.id === customer.deliverySlot)) {
    customer.deliverySlot = activeSlots(req.data)[0]?.id;
  }
  for (const key of ['name', 'phone', 'address', 'landmark', 'city', 'pincode', 'deliverySlot', 'bottlePref']) {
    if (req.body[key] === undefined) continue;
    if (typeof req.body[key] !== 'string' || req.body[key].length > 300) {
      return error(res, 400, 'Check your delivery details.');
    }
    customer[key] = req.body[key].trim();
  }
  if (req.body.silentDrop !== undefined) customer.silentDrop = req.body.silentDrop;
  if (customer.phone && !/^[6-9][0-9]{9}$/.test(customer.phone)) return error(res, 400, 'Enter a valid 10-digit mobile number.');
  if (customer.pincode && !isPincode(customer.pincode)) return error(res, 400, 'Enter a valid 6-digit PIN code.');
  if (!customer.name || !validPreferences(customer, req.data)) return error(res, 400, 'Check your name and delivery preferences.');
  req.data.customer = customer;
  return res.json({ success: true, message: 'Delivery preferences saved.', customer });
}

module.exports = { getCustomer, updateCustomer };
