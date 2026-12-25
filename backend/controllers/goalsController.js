const { plusDays, todayISO } = require('../data/initialData');
const { weekday } = require('../data/subscriptionPlans');
const { customerItems, covers, stopStatus, isDate, error } = require('../data/rules');

const goals = [
  { id: 'delivery', name: 'Morning routine', description: 'Complete milk subscription deliveries.',
    unit: 'deliveries', milestones: [[7, 5], [30, 15], [90, 30]] },
  { id: 'glass', name: 'Choose reusable glass', description: 'Receive subscription deliveries in returnable glass bottles.',
    unit: 'glass deliveries', milestones: [[10, 5], [30, 10], [60, 20]] },
  { id: 'weeks', name: 'Weekly regular', description: 'Receive at least one subscription delivery in different weeks.',
    unit: 'weeks', milestones: [[4, 5], [8, 10], [16, 25]] }
];

function progressFor(req) {
  const today = todayISO();
  const counts = { delivery: 0, glass: 0 };
  const weeks = new Set();
  for (const sub of customerItems(req.data.subscriptions)) {
    for (const date of Object.keys(sub.deliveryStates || {})) {
      if (!isDate(date) || date > today || !covers(sub, date) || stopStatus(sub, date) !== 'delivered') continue;
      counts.delivery++;
      if (sub.bottlePref === 'glass') counts.glass++;
      weeks.add(plusDays(date, -((weekday(date) + 6) % 7)));
    }
  }
  counts.weeks = weeks.size;
  const ledger = new Set(req.data.coinLedger.map(entry => entry.id));
  const account = req.user?.id || 'demo';
  return goals.map(({ milestones, ...goal }) => {
    const progress = counts[goal.id];
    return {
      ...goal, progress, milestones: milestones.map(([target, coins]) => {
        const id = goal.id + '-' + target;
        const claimed = ledger.has(rewardId(account, id));
        return { id, target, coins, claimed, claimable: progress >= target && !claimed };
      })
    };
  });
}

const rewardId = (account, id) => 'GOAL-' + account + '-' + id;

const getGoals = (req, res) => res.json({ success: true, goals: progressFor(req) });

function claimGoal(req, res) {
  const goals = progressFor(req);
  const goal = goals.find(item => item.milestones.some(milestone => milestone.id === req.params.id));
  if (!goal) return error(res, 404, 'This goal milestone was not found.');
  const milestone = goal.milestones.find(item => item.id === req.params.id);
  if (milestone.claimed) return res.json({ success: true, message: 'You already claimed these Gold Coins.', goals });
  if (!milestone.claimable) return error(res, 409, 'Complete this milestone to claim your Gold Coins.');

  const { coins, target, id } = milestone;
  req.data.coinLedger.push({
    id: rewardId(req.user?.id || 'demo', id), date: todayISO(), amount: coins,
    reason: `${goal.name} · ${target} ${goal.unit}`
  });
  milestone.claimed = true;
  milestone.claimable = false;
  return res.json({ success: true, message: `${coins} Gold Coins added to your account.`, goals });
}

module.exports = { getGoals, claimGoal };
