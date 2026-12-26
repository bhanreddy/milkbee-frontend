const { pool } = require('../config/supabase');
const demo = require('./storage');
const { catalog, deliveryDays } = require('./subscriptionPlans');

const defaults = {
  home: {
    heroTitle: 'Fresh milk, every morning.',
    heroDetail: 'From Sangareddy Estate to your doorstep.',
    heroImage: '/assets/milk-classic-cow.jpg',
    heroAction: 'Explore milk',
    heroDestination: 'home-milk',
    searchPlaceholder: 'Search the farm shop',
    coinsLabel: 'Referral coins',
    referralVisible: true,
    referralTitle: 'Invite friends, earn coins',
    referralAction: 'Invite a friend',
    milkTitle: 'Choose your milk',
    milkDetail: '',
    milkAction: '',
    milkNote: 'Keep refrigerated and boil raw milk before drinking.',
    plansVisible: true,
    plansTitle: 'Milk plans',
    plansDetail: 'Set a regular delivery schedule',
    trialVisible: true,
    trialTitle: 'Trial',
    trialDetail: 'Book a single delivery',
    reportVisible: true,
    reportTitle: 'Batch lab report',
    reportDetail: '',
    promotionsVisible: false,
    deliveryTitle: 'Your next delivery'
  },
  slots: [
    { id: 'dawn', name: 'Dawn', start: '05:30', end: '07:00', active: true },
    { id: 'morning', name: 'Morning', start: '07:00', end: '08:30', active: true }
  ],
  plans: catalog.map(({ id, name, days, schedule, frequency }) => ({
    id, name, days, schedule, frequency, active: true, listed: frequency === 'daily', pricePerLitre: null
  })),
  pricing: { subscriptionCoins: 50, trialCoins: 20, shopCoins: 20 },
  referral: { amount: 5, days: 10 }
};

function settingsFrom(farmstead) {
  const saved = farmstead?.storefront;
  const plans = saved?.plans;
  return {
    ...defaults, ...saved,
    home: { ...defaults.home, ...saved?.home },
    plans: plans ? [
      ...plans.map(plan => ({ frequency: 'daily', listed: true, pricePerLitre: null, ...plan })),
      // Earlier saved settings contained only the plans shown on the storefront.
      ...defaults.plans.filter(plan => !plan.listed && !plans.some(savedPlan => savedPlan.id === plan.id))
    ] : defaults.plans,
    pricing: { ...defaults.pricing, ...saved?.pricing },
    referral: { ...defaults.referral, ...saved?.referral }
  };
}

async function readFarmstead(connection = pool) {
  if (!connection) return demo.get().farmstead || {};
  const { rows } = await connection.query("SELECT settings FROM public.farmstead WHERE id = 'main'");
  return rows[0]?.settings || {};
}

async function readSettings() {
  return settingsFrom(await readFarmstead());
}

function activeSlots(data) {
  return settingsFrom(data?.farmstead).slots.filter(slot => slot.active);
}

function timeLabel(time) {
  const [hour, minute] = time.split(':').map(Number);
  return `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}

function slotName(id, farmstead) {
  const slot = settingsFrom(farmstead).slots.find(item => item.id === id);
  if (!slot) return id || slotName('dawn', {});
  const start = timeLabel(slot.start);
  const end = timeLabel(slot.end);
  return `${start.slice(-2) === end.slice(-2) ? start.slice(0, -3) : start}–${end}`;
}

function bookablePlans(farmstead, { includeUnlisted = false } = {}) {
  return settingsFrom(farmstead).plans.filter(plan => plan.active && (includeUnlisted || plan.listed))
    .map(({ active, listed, ...plan }) => {
      const weekdays = deliveryDays[plan.frequency];
      const deliveryCount = plan.days * weekdays.length / 7;
      const frequency = { daily: 'Daily', weekdays: 'Weekdays', weekends: 'Weekends' }[plan.frequency];
      const schedule = plan.schedule || `${frequency} · ${deliveryCount} ${deliveryCount === 1 ? 'delivery' : 'deliveries'}`;
      return { ...plan, weekdays, deliveryCount, schedule };
    });
}

module.exports = { defaults, settingsFrom, readFarmstead, readSettings, activeSlots, slotName, bookablePlans };
