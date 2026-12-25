const { pool } = require('../config/supabase');
const { forms } = require('./helpPages');

async function receive(kind, input) {
  if (!Object.hasOwn(forms, kind)) return { status: 404, error: 'Unknown request type.' };
  const email = typeof input?.email === 'string' ? input.email.trim() : '';
  const message = typeof input?.message === 'string' ? input.message.trim() : '';
  if (email.length > 254 || !/^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email)) {
    return { status: 400, error: 'Enter an email address where MilkBee can reach you.' };
  }
  if (input.website || message.includes('\0') || message.length > 1000 || (!message && kind !== 'delete-account')) {
    return { status: 400, error: 'Check your message and use up to 1,000 characters.' };
  }
  if (forms[kind].confirm && input.confirm !== 'yes') {
    return { status: 400, error: 'Confirm what you want removed before submitting.' };
  }
  if (!pool) return { status: 503, error: 'This server is not accepting requests.' };
  // Keep submissions independent of accounts. Never look up or disclose whether the email is registered.
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(410985122)');
    const { rows } = await client.query(`INSERT INTO public.support_requests(kind,email,message)
      SELECT $1::text,$2::text,$3::text
      WHERE (SELECT count(*) FROM public.support_requests WHERE created_at > now()-interval '15 minutes') < 100
        AND (SELECT count(*) FROM public.support_requests WHERE lower(email)=lower($2) AND created_at > now()-interval '1 hour') < 4
      RETURNING id`, [kind, email, message]);
    await client.query('COMMIT');
    return rows.length ? { status: 201, reference: rows[0].id }
      : { status: 429, error: 'Too many requests. Please try again later.' };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally { client.release(); }
}

module.exports = { receive };
