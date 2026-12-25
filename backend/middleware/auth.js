const { pool, createAuthClient } = require('../config/supabase');
const { asUser, inTraining } = require('../config/workspaces');
const { prepareRoute } = require('../data/training');
const { getProfile } = require('../data/repository');
const { error } = require('../data/rules');

const accessCookie = 'dm_access';
const refreshCookie = 'dm_refresh';

function cookie(req, name) {
  const value = (req.headers.cookie || '').split(';').map(part => part.trim())
    .find(part => part.startsWith(name + '='));
  return value ? value.slice(name.length + 1) : undefined;
}

function token(req) {
  return req.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1] || cookie(req, accessCookie);
}

const cookieOptions = { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production' };

function setSession(req, res, session) {
  if (req.get('X-Daily-Milk-Client') !== 'web') return session;
  if (session) {
    res.cookie(accessCookie, session.access_token, { ...cookieOptions, path: '/api', maxAge: session.expires_in * 1000 });
    res.cookie(refreshCookie, session.refresh_token, { ...cookieOptions, path: '/api/auth', maxAge: 30 * 86400000 });
  }
  return session ? { active: true } : null;
}

async function requireAuth(req, res, next) {
  if (!pool) return next();
  const access = token(req);
  if (!access) return error(res, 401, 'Sign in to continue.');
  try {
    const { data, error: authError } = await createAuthClient().auth.getUser(access);
    if (authError?.status >= 500) return error(res, 503, 'Sign-in service is temporarily unavailable.');
    if (authError || !data?.user) return error(res, 401, 'Your session has expired. Sign in again.');
    return await asUser(data.user, async () => {
      req.user = data.user;
      req.userProfile = await getProfile(data.user.id);
      if (!req.userProfile) return error(res, 409, 'Your account profile is unavailable.');
      if (inTraining() && req.method === 'GET' && ['/route', '/me'].includes(req.path)) {
        await prepareRoute();
      }
      next();
    });
  } catch (err) {
    next(err);
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!pool || roles.includes(req.userProfile?.role)) return next();
    return error(res, 403, 'This workspace requires a staff account.');
  };
}

module.exports = { accessCookie, refreshCookie, cookie, token, cookieOptions, setSession, requireAuth, requireRole };
