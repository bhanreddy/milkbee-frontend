const assert = require('node:assert/strict');

// Load this before application modules create a pool using the workspace environment.
const testURL = process.env.TEST_DATABASE_URL;
if (testURL) {
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(new URL(testURL).hostname),
    'Use an isolated local PostgreSQL test database.');
  Object.assign(process.env, {
    DATA_MODE: 'supabase',
    DATABASE_URL: testURL,
    DATABASE_SSL: 'disable',
    SUPABASE_URL: 'http://127.0.0.1:1',
    SUPABASE_PUBLISHABLE_KEY: 'test-publishable',
    SUPABASE_SECRET_KEY: 'test-secret'
  });
} else {
  process.env.DATA_MODE = 'demo';
}

module.exports = testURL;
