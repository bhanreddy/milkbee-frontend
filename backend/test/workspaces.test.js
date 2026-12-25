const testURL = require('./database');
const assert = require('node:assert/strict');
const test = require('node:test');
const { asUser, inTraining, scopedPool } = require('../config/workspaces');

test('only trusted workspace metadata can route a request to training', async () => {
  assert.equal(asUser({ user_metadata: { milkbee_workspace: 'training' } }, inTraining), false);
  const check = (marker, expectTraining) => asUser({ app_metadata: { milkbee_workspace: marker } }, async () => {
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(inTraining(), expectTraining);
  });
  await Promise.all([check('training', true), check('live', false), check(undefined, false)]);
  assert.equal(inTraining(), false);
});

test('training SQL uses a transaction-local role, preserves values and fails closed', async () => {
  const queries = [];
  const db = {
    async query() { assert.fail('Training queries must never run directly'); },
    async connect() {
      return {
        async query(sql, values) {
          queries.push([sql, values]);
          if (sql === 'SELECT bad') throw new Error('failure');
        },
        release() { queries.push(['release']); }
      };
    }
  };
  const pool = scopedPool(db);
  await asUser({ app_metadata: { milkbee_workspace: 'training' } }, async () => {
    await pool.query('SELECT $1 FROM public.profiles', ['public.profiles']);
    await assert.rejects(pool.query('SELECT bad'), /failure/);
    const conn = await pool.connect();
    await conn.query('BEGIN');
    await conn.query('COMMIT');
    await assert.rejects(conn.query('SELECT 1'), /closed/);
    await conn.release();
  });
  assert.deepEqual(queries[3], ['SELECT $1 FROM milkbee_training.profiles', ['public.profiles']]);
  assert.equal(queries[1][0], 'SET LOCAL ROLE milkbee_training');
  assert.equal(queries[4][0], 'COMMIT');
  assert.equal(queries[10][0], 'ROLLBACK');
  assert.equal(queries.filter(([sql]) => sql === 'release').length, 3);
});

test('database role can access training tables but no production orders', { skip: !testURL }, async t => {
  const { pool } = require('../config/supabase');
  t.after(() => pool.end());
  if (!(await pool.query("SELECT to_regnamespace('milkbee_training') AS ns")).rows[0].ns) {
    return t.skip('Optional training workspace is not installed');
  }
  await asUser({ app_metadata: { milkbee_workspace: 'training' } }, async () => {
    const result = await pool.query(`SELECT current_user AS role,
      has_table_privilege('public' || '.orders','INSERT') AS production,
      has_table_privilege('public' || '.profiles','SELECT') AS private,
      count(*) FROM public.products`);
    assert.equal(result.rows[0].role, 'milkbee_training');
    assert.equal(result.rows[0].production, false);
    assert.equal(result.rows[0].private, false);
  });
  assert.notEqual((await pool.query('SELECT current_user AS role')).rows[0].role, 'milkbee_training');
});
