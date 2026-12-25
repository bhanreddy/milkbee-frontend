const path = require('node:path');
const fs = require('node:fs');
const { createClient } = require('@supabase/supabase-js');
const { Pool } = require('pg');

require('dotenv').config({ path: path.join(__dirname, '../.env') });

const SUPABASE_URL = process.env.SUPABASE_URL || '';
const publicKey = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const databaseUrl = process.env.DATABASE_URL;
const valid = value => Boolean(value && !/your-|placeholder/i.test(value));
const configured = [SUPABASE_URL, publicKey, serviceKey, databaseUrl].every(valid);
const wantsLive = process.env.DATA_MODE === 'supabase'
  || Boolean(!process.env.DATA_MODE && (process.env.NODE_ENV === 'production' || valid(SUPABASE_URL) || valid(databaseUrl)));

if (process.env.DATA_MODE && !['demo', 'supabase'].includes(process.env.DATA_MODE)) {
  throw new Error('DATA_MODE must be demo or supabase.');
}
if (process.env.NODE_ENV === 'production' && process.env.DATA_MODE === 'demo') {
  throw new Error('Demo data mode is only available in development.');
}
if (wantsLive && !configured) {
  throw new Error('Supabase mode requires the project URL, publishable key, secret key, and DATABASE_URL.');
}

const auth = { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false };
const supabase = wantsLive ? createClient(SUPABASE_URL, serviceKey, { auth }) : null;
const createAuthClient = () => createClient(SUPABASE_URL, publicKey, { auth });
const databaseHost = wantsLive ? new URL(databaseUrl).hostname : '';
const caFile = process.env.DATABASE_CA_FILE || (/\.(supabase\.co|pooler\.supabase\.com)$/.test(databaseHost)
  ? path.join(__dirname, 'supabase-root-ca.pem') : null);
const pool = wantsLive ? new Pool({
  connectionString: databaseUrl,
  ssl: process.env.DATABASE_SSL === 'disable' ? false : {
    rejectUnauthorized: true,
    ...(caFile && { ca: fs.readFileSync(caFile, 'utf8') })
  },
  max: 10,
  connectionTimeoutMillis: 12000,
  idleTimeoutMillis: 60000
}) : null;

pool?.on('error', error => console.error('PostgreSQL pool error:', error.code || error.name));

module.exports = {
  supabase,
  pool: require('./workspaces').scopedPool(pool),
  createAuthClient,
  isConfigured: () => Boolean(pool),
  SUPABASE_URL
};
