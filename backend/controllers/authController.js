const { randomUUID } = require('node:crypto');
const { supabase, pool, createAuthClient } = require('../config/supabase');
const { getPrivacySettings } = require('../config/privacy');
const { asUser, inTraining } = require('../config/workspaces');
const { prepareRoute } = require('../data/training');
const { getMemberProfile } = require('../data/repository');
const db = require('../data/storage');
const { error, balanceOf, isPincode } = require('../data/rules');
const { accessCookie, refreshCookie, cookie, cookieOptions, setSession, token } = require('../middleware/auth');
const { activeSlots, readFarmstead } = require('../data/storeSettings');

const sessionPayload = (req, res, session) => ({ session: setSession(req, res, session) });

function demoMember() {
  const data = db.get();
  return {
    user: { id: data.customer.id, email: data.customer.email },
    profile: { ...data.customer, referralCode: data.referralCode },
    coins: balanceOf(data)
  };
}

async function member(user) {
  return { user: { id: user.id, email: user.email }, ...await getMemberProfile(user.id) };
}

function validateCredentials(req, res) {
  const { email, password } = req.body;
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
      || typeof password !== 'string' || password.length < 6 || password.length > 128) {
    error(res, 400, 'Enter a valid email and a password between 6 and 128 characters.');
    return null;
  }
  return { email: email.trim().toLowerCase(), password };
}

function demoSession(req, res, status = 200) {
  return res.status(status).json({
    success: true,
    ...demoMember(),
    session: req.get('X-Daily-Milk-Client') === 'web' ? { active: true } : { access_token: 'demo-' + randomUUID() }
  });
}

async function register(req, res) {
  const credentials = validateCredentials(req, res);
  if (!credentials) return;
  if (!pool) return demoSession(req, res, 201);

  const mapping = { fullName: 'full_name', phone: 'phone', address: 'address', landmark: 'landmark',
    city: 'city', pincode: 'pincode', deliverySlot: 'delivery_slot', bottlePref: 'bottle_pref', referralCode: 'referral_code' };
  const metadata = {};
  for (const [input, target] of Object.entries(mapping)) {
    const value = req.body[input];
    if (value === undefined) continue;
    if (typeof value !== 'string' || value.length > 300) return error(res, 400, 'Check your account details.');
    metadata[target] = value.trim();
  }
  if (metadata.phone && !/^[6-9][0-9]{9}$/.test(metadata.phone)) return error(res, 400, 'Enter a valid mobile number.');
  if (metadata.pincode && !isPincode(metadata.pincode)) return error(res, 400, 'Enter a valid PIN code.');
  if (metadata.delivery_slot && !activeSlots({ farmstead: await readFarmstead() }).some(slot => slot.id === metadata.delivery_slot)) {
    return error(res, 400, 'Choose an available delivery window.');
  }
  if (metadata.referral_code) {
    const result = await pool.query('SELECT 1 FROM public.profiles WHERE referral_code = upper($1)', [metadata.referral_code]);
    if (!result.rowCount) return error(res, 400, 'That referral code could not be found.');
  }

  const result = await createAuthClient().auth.signUp({ ...credentials, options: { data: metadata } });
  if (result.error) return error(res, result.error.status >= 500 ? 503 : 400, result.error.message);
  const { session, user } = result.data;
  if (!session) return res.status(201).json({ success: true, session: null, confirmationRequired: true,
    message: 'Check your email to confirm your account, then sign in.' });
  return res.status(201).json({ success: true, ...await member(user), ...sessionPayload(req, res, session) });
}

async function login(req, res) {
  const credentials = validateCredentials(req, res);
  if (!credentials) return;
  if (!pool) return demoSession(req, res);
  const { data, error: authError } = await createAuthClient().auth.signInWithPassword(credentials);
  if (authError) return error(res, authError.status >= 500 ? 503 : 401, authError.message);
  return asUser(data.user, async () => {
    if (inTraining()) await prepareRoute();
    return res.json({ success: true, ...await member(data.user), ...sessionPayload(req, res, data.session) });
  });
}

async function refresh(req, res) {
  if (!pool) return demoSession(req, res);
  const refreshToken = cookie(req, refreshCookie) || req.body.refreshToken;
  if (typeof refreshToken !== 'string' || !refreshToken) return error(res, 401, 'Sign in to continue.');
  const { data, error: authError } = await createAuthClient().auth.refreshSession({ refresh_token: refreshToken });
  if (authError || !data.session) return error(res, authError?.status >= 500 ? 503 : 401, 'Your session could not be renewed.');
  return res.json({ success: true, ...sessionPayload(req, res, data.session) });
}

async function getMe(req, res) {
  res.json({ success: true, ...(pool ? await member(req.user) : demoMember()) });
}

async function logout(req, res) {
  const access = token(req);
  res.clearCookie(accessCookie, { ...cookieOptions, path: '/api' });
  res.clearCookie(refreshCookie, { ...cookieOptions, path: '/api/auth' });
  if (pool && access) {
    const { error: authError } = await supabase.auth.admin.signOut(access, 'local');
    if (authError && authError.status >= 500) return error(res, 503, 'The sign-in service is temporarily unavailable.');
  }
  return res.json({ success: true });
}

function getAuthStatus(req, res) {
  const policy = getPrivacySettings();
  res.json({ success: true, mode: pool ? 'supabase' : 'demo',
    privacyAvailable: Boolean(pool || policy.privacy),
    privacyComplete: policy.complete,
    provider: pool ? 'Supabase Auth & PostgreSQL' : 'Local demo',
    supabaseConnected: Boolean(pool) });
}

module.exports = { register, login, refresh, getMe, logout, getAuthStatus };
