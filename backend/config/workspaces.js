const { AsyncLocalStorage } = require('node:async_hooks');

// Only call with users verified by Supabase Auth. app_metadata is set by the
// service administrator. Never select a workspace from a client header or profile.
const context = new AsyncLocalStorage();
const inTraining = () => context.getStore() === 'training';
const asUser = (user, work) => context.run(user.app_metadata?.milkbee_workspace, work);

// Keep the production connection pool. SET LOCAL limits the separate, unprivileged
// training role to this transaction, including with a transaction-mode pooler.
async function trainingClient(db) {
  const client = await db.connect();
  let finished = false;
  try {
    await client.query('BEGIN');
    await client.query('SET LOCAL ROLE milkbee_training');
    await client.query('SET LOCAL search_path = milkbee_training, pg_catalog');
  } catch (e) {
    client.release(e);
    throw e;
  }
  return {
    async query(sql, values) {
      if (finished) throw new Error('Training transaction already closed');
      if (sql === 'BEGIN') return;
      // All data remains in query parameters. Change only the schema in our SQL.
      const result = await client.query(sql.replace(/\bpublic\./g, 'milkbee_training.'), values);
      if (sql === 'COMMIT' || sql === 'ROLLBACK') finished = true;
      return result;
    },
    release() {
      if (finished) return client.release();
      finished = true;
      return client.query('ROLLBACK').then(() => client.release(), e => client.release(e));
    }
  };
}

function scopedPool(db) {
  if (!db) return null;
  return {
    end: () => db.end(),
    connect: () => inTraining() ? trainingClient(db) : db.connect(),
    async query(sql, params) {
      if (!inTraining()) return db.query(sql, params);
      const connection = await trainingClient(db);
      try {
        const result = await connection.query(sql, params);
        await connection.query('COMMIT');
        return result;
      } finally {
        await connection.release();
      }
    }
  };
}

module.exports = { asUser, inTraining, scopedPool };
