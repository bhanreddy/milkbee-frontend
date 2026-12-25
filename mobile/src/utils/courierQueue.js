export const canQueue = error => !error.status || error.status >= 500 || [408, 429].includes(error.status);

export async function sendCourierUpdate(payload, update) {
  const receipt = await update(payload);
  if (receipt?.success !== true || receipt.item?.id !== payload.id
      || (payload.codCollected && receipt.item.codCollected !== true)) {
    throw new Error('Dispatch could not confirm this stop. Retry sync.');
  }
}

// Never discard a saved action based on an incomplete or mismatched batch response.
export async function syncCourierQueue(queue, sync, persist) {
  const batch = queue.filter(entry => !entry.rejected).slice(0, 100);
  if (!batch.length) return queue;
  const report = await sync(batch);
  const errors = report?.errors;
  const invalid = () => new Error('Dispatch could not confirm the saved updates. Retry sync.');
  if (report?.success !== true || !Array.isArray(errors) || report.failedCount !== errors.length
      || report.processedCount !== batch.length - errors.length) throw invalid();
  const results = new Map(batch.map(entry => [entry, null]));
  for (const problem of errors) {
    const entry = batch[problem?.index];
    if (!Number.isInteger(problem?.index) || !entry || entry.id !== problem.id || results.get(entry)
        || typeof problem.error !== 'string' || !problem.error.trim()) throw invalid();
    results.set(entry, problem.error);
  }
  const remaining = queue.flatMap(entry => {
    if (!results.has(entry)) return [entry];
    const rejected = results.get(entry);
    return rejected ? [{ ...entry, rejected }] : [];
  });
  await persist(remaining);
  return remaining;
}
