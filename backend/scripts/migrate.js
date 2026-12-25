const fs = require('node:fs');
const path = require('node:path');
const { pool } = require('../config/supabase');

async function migrate() {
  if (!pool) throw new Error('Set DATA_MODE=supabase and configure the database in backend/.env.');
  const directory = path.join(__dirname, '../../supabase');
  const exists = await pool.query("SELECT to_regclass('public.profiles') IS NOT NULL AS initialized");
  if (!exists.rows[0].initialized) {
    await pool.query(fs.readFileSync(path.join(directory, 'schema.sql'), 'utf8'));
  }
  const migrations = path.join(directory, 'migrations');
  for (const file of fs.readdirSync(migrations).filter(name => /^\d+_.*\.sql$/.test(name)).sort()) {
    await pool.query(fs.readFileSync(path.join(migrations, file), 'utf8'));
  }
  console.log('MilkBee database schema is up to date.');
}

migrate().catch(error => {
  console.error('Migration failed:', error.message);
  process.exitCode = 1;
}).finally(() => pool?.end());
