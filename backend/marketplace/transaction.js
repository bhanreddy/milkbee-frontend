const { pool } = require('../config/supabase');

async function transaction(work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Share the ordering lock with milk checkout, coin mutations, and legacy cancellation.
    await client.query('SELECT pg_advisory_xact_lock(410985121)');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

function audit(client, actor, entity, id, action, details = {}) {
  return client.query(`INSERT INTO public.market_audit_log (actor_id,entity,entity_id,action,details)
    VALUES ($1,$2,$3,$4,$5)`, [actor, entity, id, action, details]);
}

module.exports = { transaction, audit };
