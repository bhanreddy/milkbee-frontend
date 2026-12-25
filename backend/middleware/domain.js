const { createHash } = require('node:crypto');
const { pool } = require('../config/supabase');
const demo = require('../data/storage');
const repository = require('../data/repository');
const { isDate } = require('../data/rules');

function runHandler(handler, req) {
  let status = 200;
  let body;
  handler(req, {
    status(code) { status = code; return this; },
    json(value) { body = value; return this; }
  });
  return { status, body };
}

function domain(scope, handler, { checkout = false } = {}) {
  return async (req, res, next) => {
    let connection;
    try {
      const write = req.method !== 'GET' && req.method !== 'HEAD';
      if (req.query.date !== undefined && !isDate(req.query.date)) {
        return res.status(400).json({ success: false, error: 'Choose a valid delivery date.' });
      }
      const requestKey = checkout && req.get('Idempotency-Key');
      if (requestKey && !/^[a-zA-Z0-9_-]{8,128}$/.test(requestKey)) {
        return res.status(400).json({ success: false, error: 'Invalid checkout request key.' });
      }
      const route = req.baseUrl;
      const hash = requestKey && createHash('sha256').update(JSON.stringify(req.body)).digest('hex');
      const reply = result => res.status(result.status).json(result.body);
      const repeat = record => record.payload_hash === hash
        ? reply(record.response)
        : res.status(409).json({ success: false, error: 'That checkout key was already used with different details.' });

      if (!pool) {
        const data = demo.get();
        const demoKey = requestKey && route + ':' + requestKey;
        if (demoKey && data.checkoutRequests?.[demoKey]) return repeat(data.checkoutRequests[demoKey]);
        req.data = write ? structuredClone(data) : data;
        const result = runHandler(handler, req);
        if (write && result.status < 400) {
          if (scope === 'tracking-courier' && !req.data.trackingChange) return reply(result);
          if (scope === 'tracking-courier') {
            const { driverId, session } = req.data.trackingChange;
            req.data.trackingSessions = (req.data.trackingSessions || []).filter(row => row.driverId !== driverId);
            if (session) req.data.trackingSessions.push(session);
            delete req.data.trackingChange;
          }
          if (demoKey) {
            req.data.checkoutRequests ||= {};
            req.data.checkoutRequests[demoKey] = { payload_hash: hash, response: result };
          }
          demo.save(req.data);
        }
        return reply(result);
      }

      connection = await pool.connect();
      if (write) {
        await connection.query('BEGIN');
        if (scope === 'tracking-courier') {
          const driverId = req.userProfile?.driverId || req.body.driverId;
          await connection.query('SELECT pg_advisory_xact_lock(410985122, hashtext($1))',
            [typeof driverId === 'string' ? driverId : '']);
        } else {
          // Serialize checkout, balance changes, and dispatch updates before their reads.
          await connection.query('SELECT pg_advisory_xact_lock(410985121)');
        }
      }
      if (requestKey) {
        const previous = (await connection.query(`SELECT payload_hash, response FROM public.checkout_requests
          WHERE user_id = $1 AND route = $2 AND request_key = $3`, [req.user.id, route, requestKey])).rows[0];
        if (previous) {
          await connection.query('COMMIT');
          return repeat(previous);
        }
      }

      const original = await repository.load(connection, req, scope);
      if (['profile', 'customer', 'coins'].includes(scope) && !original.customer) {
        if (write) await connection.query('ROLLBACK');
        return res.status(409).json({ success: false, error: 'Your account profile is unavailable.' });
      }
      req.data = write ? structuredClone(original) : original;
      const result = runHandler(handler, req);
      if (write && result.status < 400) {
        if (scope === 'tracking-courier') {
          if (req.data.trackingChange) await repository.saveTracking(connection, req.data.trackingChange);
        } else {
          await repository.save(connection, original, req.data, req.user.id);
        }
        if (requestKey) {
          await connection.query(`INSERT INTO public.checkout_requests (user_id, route, request_key, payload_hash, response)
            VALUES ($1,$2,$3,$4,$5)`, [req.user.id, route, requestKey, hash, result]);
        }
      }
      if (write) await connection.query('COMMIT');
      return reply(result);
    } catch (error) {
      if (connection && !['GET', 'HEAD'].includes(req.method)) await connection.query('ROLLBACK').catch(() => {});
      next(error);
    } finally {
      connection?.release();
    }
  };
}

module.exports = domain;
