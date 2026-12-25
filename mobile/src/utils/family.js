export const listKey = '@milkbee/family-list/v1';
export const modeKey = '@milkbee/shopping-mode/v1';

export function shoppingMode(age) {
  if (!/^[1-9][0-9]{0,2}$/.test(age) || Number(age) > 120) return null;
  return Number(age) < 18 ? 'family' : 'adult';
}

export function readList(raw, products) {
  try {
    const saved = JSON.parse(raw);
    return products.filter(([id]) => Array.isArray(saved) && saved.includes(id)).map(([id]) => id);
  } catch {
    return [];
  }
}
