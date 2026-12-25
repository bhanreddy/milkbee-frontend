// backend/controllers/coinsController.js
const { pool } = require('../config/supabase');
const { makeId, isDate, balanceOf, error } = require('../data/rules');
const { todayISO } = require('../data/initialData');

const getCoins = (req, res) => {
  const data = req.data;
  const balance = balanceOf(data);
  res.json({
    success: true,
    balance,
    ledger: data.coinLedger.slice().reverse(),
    referralCode: data.referralCode,
    referrals: data.referrals
  });
};

const redeemCoins = (req, res) => {
  const data = req.data;
  if (pool) return error(res, 403, 'Apply coins during checkout.');
  const { amount, reason } = req.body;
  const numAmount = Number(amount);

  if (!Number.isFinite(numAmount) || numAmount <= 0) {
    return res.status(400).json({ success: false, error: 'Invalid redemption amount' });
  }

  const currentBalance = balanceOf(data);
  if (currentBalance < numAmount) {
    return res.status(400).json({ success: false, error: 'Insufficient coin balance' });
  }

  const entry = {
    id: makeId('REDEEM'),
    date: todayISO(),
    amount: -numAmount,
    reason: reason || 'Redeemed at checkout discount'
  };

  data.coinLedger.push(entry);

  const newBalance = balanceOf(data);
  res.json({
    success: true,
    message: `${numAmount} Gold Coins redeemed successfully`,
    balance: newBalance,
    entry
  });
};

const simulateReferral = (req, res) => {
  const data = req.data;
  if (pool) return error(res, 403, 'Referral rewards follow completed cash payments.');
  const { date, quantity = 1, paid = true } = req.body;
  const purchaseDate = date || todayISO();
  const numQty = Number(quantity || 1);

  if (!paid) {
    return res.status(400).json({ success: false, error: 'Referral reward requires a completed paid purchase.' });
  }
  if (!isDate(purchaseDate) || !Number.isFinite(numQty) || numQty < 0.5 || numQty > 5) {
    return res.status(400).json({ success: false, error: 'Quantity must be between 0.5 and 5 L.' });
  }

  const ref = data.referrals[0];
  if (!ref) {
    return res.status(404).json({ success: false, error: 'No referral account found.' });
  }

  if (purchaseDate < ref.joined) {
    return res.status(400).json({ success: false, error: 'Purchase date must be after friend joined date.' });
  }

  if (!ref.firstQualifiedDate) {
    ref.firstQualifiedDate = purchaseDate;
  }

  const diffTime = Date.parse(purchaseDate + 'T00:00:00Z') - Date.parse(ref.firstQualifiedDate + 'T00:00:00Z');
  const daysDiff = Math.round(diffTime / 86400000);

  if (daysDiff < 0) {
    return res.status(400).json({ success: false, error: 'Purchase cannot precede initial qualifying date.' });
  }
  if (daysDiff >= 10) {
    return res.status(400).json({ success: false, error: 'The 10-day referral reward window has ended.' });
  }
  if (ref.rewardDates.includes(purchaseDate)) {
    return res.status(400).json({ success: false, error: 'Reward already credited for this date (max 5 coins/day).' });
  }

  ref.rewardDates.push(purchaseDate);
  ref.rewardDates.sort();

  const entry = {
    id: makeId('REF'),
    date: purchaseDate,
    amount: 5,
    reason: `Referral reward · ${ref.name} (first 1 L)`
  };

  data.coinLedger.push(entry);

  const newBalance = balanceOf(data);
  res.json({
    success: true,
    message: '5 Gold Coins credited for qualifying referral purchase!',
    balance: newBalance,
    entry,
    creditedDays: ref.rewardDates.length
  });
};

module.exports = { getCoins, redeemCoins, simulateReferral };
