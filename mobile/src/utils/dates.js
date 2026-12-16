const serviceDateFormatter = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', year: 'numeric',
  month: '2-digit', day: '2-digit' });

export function deliveryDate(daysAhead = 0) {
  const parts = Object.fromEntries(serviceDateFormatter.formatToParts(new Date()).map(({ type, value }) => [type, value]));
  return addDeliveryDays(`${parts.year}-${parts.month}-${parts.day}`, daysAhead);
}

export function addDeliveryDays(day, daysAhead) {
  const date = new Date(day + 'T12:00:00Z');
  date.setUTCDate(date.getUTCDate() + daysAhead);
  return date.toISOString().slice(0, 10);
}
