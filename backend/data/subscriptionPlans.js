const { plusDays } = require('./initialData');

const plans = [
  { id: 'daily', name: 'One-day trial', days: 1, frequency: 'daily', schedule: 'One morning' },
  { id: 'weekly', name: 'One-week plan', days: 7, frequency: 'daily', schedule: 'Every day for 7 days' },
  { id: 'monthly', name: '30-day plan', days: 30, frequency: 'daily', schedule: 'Every day for 30 days' },
  { id: 'weekdays', name: 'Weekday mornings', days: 28, frequency: 'weekdays', schedule: 'Mon–Fri for 4 weeks' },
  { id: 'weekends', name: 'Weekend mornings', days: 28, frequency: 'weekends', schedule: 'Sat–Sun for 4 weeks' },
  { id: 'season', name: '90-day plan', days: 90, frequency: 'daily', schedule: 'Every day for 90 days' }
];

const deliveryDays = {
  daily: [0, 1, 2, 3, 4, 5, 6],
  weekdays: [1, 2, 3, 4, 5],
  weekends: [0, 6]
};
const weekday = date => new Date(date + 'T12:00:00Z').getUTCDay();
const matchesDay = (frequency, date) => (Object.hasOwn(deliveryDays, frequency)
  ? deliveryDays[frequency] : deliveryDays.daily).includes(weekday(date));

function deliveryDates(sub) {
  return Array.from({ length: sub.days }, (_, offset) => plusDays(sub.startDate, offset))
    .filter(date => matchesDay(sub.frequency, date));
}

const catalog = plans.map(plan => ({
  ...plan,
  weekdays: deliveryDays[plan.frequency],
  deliveryCount: deliveryDates({ ...plan, startDate: '2026-01-01' }).length
}));

function describeSubscription(sub, today) {
  const dates = deliveryDates(sub);
  const plan = plans.find(item => item.id === sub.plan);
  const lastDeliveryDate = dates.at(-1);
  return {
    ...sub, planName: sub.planName || plan?.name || 'Milk subscription',
    schedule: sub.planSchedule || plan?.schedule || 'Daily delivery',
    firstDeliveryDate: dates[0], lastDeliveryDate, deliveryCount: dates.length,
    canPause: ['active', 'paused'].includes(sub.status) && lastDeliveryDate > today
  };
}

module.exports = { catalog, deliveryDays, weekday, matchesDay, describeSubscription };
