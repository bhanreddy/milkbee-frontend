const { pool } = require('../config/supabase');
const { transaction, audit } = require('../marketplace/transaction');
const v = require('../marketplace/validation');
const { defaults, readFarmstead, settingsFrom } = require('./storeSettings');
const { deliveryDays } = require('./subscriptionPlans');

function section(farmstead, key) {
  if (!Object.hasOwn(defaults, key)) throw new v.MarketError('Settings section not found.', 404);
  return { value: settingsFrom(farmstead)[key], revision: farmstead.storefrontRevisions?.[key] || 0 };
}

const homeFields = {
  heroTitle: 85, heroDetail: 240, heroAction: 36, searchPlaceholder: 60, coinsLabel: 22,
  referralTitle: 75, referralAction: 32,
  milkTitle: 60, milkDetail: 180, milkAction: 36, milkNote: 160,
  plansTitle: 30, plansDetail: 65, trialTitle: 30, trialDetail: 65,
  reportTitle: 40, reportDetail: 85, deliveryTitle: 40
};

function home(body) {
  v.object(body, 'homepage');
  return {
    ...Object.fromEntries(Object.entries(homeFields).map(([key, max]) =>
      [key, v.string(body[key], key, max, !['milkNote', 'milkDetail', 'milkAction', 'reportDetail', 'heroDetail'].includes(key))])),
    heroImage: v.photo(body.heroImage, 'hero image') || defaults.home.heroImage,
    heroDestination: v.choice(body.heroDestination ?? defaults.home.heroDestination,
      ['home-milk', 'milk', 'shop', 'plans', 'trial'], 'hero button destination'),
    ...Object.fromEntries(['referralVisible', 'plansVisible', 'trialVisible', 'reportVisible', 'promotionsVisible'].map(key =>
      [key, v.flag(body[key], key, defaults.home[key])]))
  };
}

function clock(value, label) {
  if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) {
    throw new v.MarketError(`Enter ${label} in 24-hour HH:MM format.`);
  }
  return value;
}

function collection(input, key, previous, details, maximum = 24) {
  const items = v.list(input, key, maximum).map(item => {
    v.object(item, key);
    return {
      id: v.id(item.id, 'ID').toLowerCase(),
      name: v.string(item.name, 'name', 60, true),
      active: v.flag(item.active, 'availability', true),
      ...details(item)
    };
  });
  const ids = new Set(items.map(item => item.id));
  if (ids.size !== items.length) throw new v.MarketError('Each ID must be unique.');
  if (previous.some(item => !ids.has(item.id))) throw new v.MarketError('Turn off availability to retire an existing entry.');
  return items;
}

const validators = {
  home,
  slots: (input, previous) => {
    const slots = collection(input, 'delivery windows', previous, item => {
      const start = clock(item.start, 'opening time');
      const end = clock(item.end, 'closing time');
      if (start >= end) throw new v.MarketError('The closing time must be after the opening time.');
      return { start, end };
    });
    if (!slots.some(slot => slot.active)) throw new v.MarketError('Keep a delivery window available for checkout.');
    return slots;
  },
  plans: (input, previous) => collection(input, 'milk plans', previous, item => {
    const saved = previous.find(plan => plan.id === String(item.id).toLowerCase());
    const frequency = v.choice(item.frequency ?? saved?.frequency ?? 'daily', Object.keys(deliveryDays), 'delivery frequency');
    const days = v.number(item.days, 'duration in days', { min: 1, max: 366 });
    if (frequency !== 'daily' && days % 7 !== 0) {
      throw new v.MarketError('Use a whole number of weeks for a weekday or weekend plan.');
    }
    return {
      days, frequency, schedule: v.string(item.schedule, 'schedule description', 90),
      listed: v.flag(item.listed, 'visibility in Plans', saved?.listed ?? true),
      pricePerLitre: item.pricePerLitre === undefined ? saved?.pricePerLitre ?? null
        : v.optionalNumber(item.pricePerLitre, 'plan price per litre', { max: 1000000, decimals: 2 })
    };
  }, 26),
  pricing: body => {
    v.object(body, 'checkout discounts');
    return {
      subscriptionCoins: v.number(body.subscriptionCoins, 'subscription coin limit', { max: 1000000 }),
      trialCoins: v.number(body.trialCoins, 'trial coin limit', { max: 1000000 }),
      shopCoins: v.number(body.shopCoins, 'shop coin limit', { max: 1000000 })
    };
  },
  referral: body => {
    v.object(body, 'referral settings');
    return {
      amount: v.number(body.amount, 'coins per qualifying delivery', { min: 0, max: 1000 }),
      days: v.number(body.days, 'referral reward window', { min: 1, max: 90 })
    };
  }
};

const getSection = async key => section(await readFarmstead(pool), key);

function saveSection(actor, key, body) {
  return transaction(async client => {
    const current = section(await readFarmstead(client), key);
    if (body.revision !== current.revision) {
      throw new v.MarketError('Another staff member saved this section. Reload it before editing again.', 409);
    }
    const value = validators[key](body.value, current.value);
    const revision = current.revision + 1;
    await client.query(`UPDATE public.farmstead SET settings = settings || jsonb_build_object(
      'storefront', coalesce(settings->'storefront', '{}'::jsonb) || jsonb_build_object($1::text,$2::jsonb),
      'storefrontRevisions', coalesce(settings->'storefrontRevisions', '{}'::jsonb) || jsonb_build_object($1::text,$3::integer))
      WHERE id='main'`, [key, JSON.stringify(value), revision]);
    await audit(client, actor, 'store settings', key, 'updated', { revision });
    return { value, revision };
  });
}

module.exports = { getSection, saveSection };
