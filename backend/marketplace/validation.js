const { isDate } = require('../data/rules');
const publicationStates = ['draft', 'coming_soon', 'published', 'archived'];
const stockStates = ['available', 'limited_stock', 'sold_out'];

class MarketError extends Error {
  constructor(message, status = 400, field) {
    super(message);
    this.status = status;
    this.field = field;
  }
}

function object(value, field) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new MarketError('Enter valid details.', 400, field);
  return value;
}
function string(value, field, max, required = false) {
  if (value == null) value = '';
  if (typeof value !== 'string' || value.length > max || (required && !value.trim())) {
    throw new MarketError(`Enter ${field} ${required ? 'between 1 and' : 'with at most'} ${max} characters.`, 400, field);
  }
  return value.trim();
}
function number(value, field, { min = 0, max = 100000000, decimals = 0 } = {}) {
  if (!['number', 'string'].includes(typeof value) || String(value).trim() === ''
      || !/^[-+]?\d+(?:\.\d+)?$/.test(String(value))) {
    throw new MarketError(`Enter a valid ${field}.`, 400, field);
  }
  const result = Number(value);
  if (!Number.isFinite(result) || result < min || result > max || (String(value).split('.')[1]?.length || 0) > decimals) {
    throw new MarketError(`Enter ${field} between ${min} and ${max}${decimals ? ` with up to ${decimals} decimal places` : ' as a whole number'}.`, 400, field);
  }
  return result;
}
const optionalNumber = (value, field, options) => value == null || value === '' ? null : number(value, field, options);
function choice(value, options, field) {
  if (!options.includes(value)) throw new MarketError(`Choose a valid ${field}.`, 400, field);
  return value;
}
function flag(value, field, defaultValue = false) {
  if (value === undefined) return defaultValue;
  if (typeof value !== 'boolean') throw new MarketError(`Choose a valid ${field} setting.`, 400, field);
  return value;
}
function id(value, field = 'identifier') {
  const raw = string(value, field, 100, true);
  if (!/^[a-z0-9][a-z0-9_-]*$/i.test(raw)) throw new MarketError(`Choose a valid ${field}.`, 400, field);
  return raw;
}
function photo(value, field = 'image') {
  const url = string(value, field, 1200);
  if (!url) return null;
  if (/^\/assets\/[a-zA-Z0-9/_.-]+$/.test(url) && !url.includes('..')) return url;
  try {
    const parsed = new URL(url);
    if (parsed.username || parsed.password) throw new Error();
    if (parsed.protocol === 'https:') return parsed.href;
    // Local Supabase serves uploads over HTTP. Keep the exception scoped to our generated asset URLs.
    if (process.env.NODE_ENV !== 'production' && parsed.protocol === 'http:'
        && ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname)
        && parsed.origin === new URL(process.env.SUPABASE_URL).origin) {
      const bucket = process.env.SUPABASE_STORAGE_BUCKET || 'estate-assets';
      const prefix = '/storage/v1/object/public/' + bucket + '/marketplace/';
      if (parsed.pathname.startsWith(prefix) && !parsed.search && !parsed.hash
          && /^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(parsed.pathname.slice(prefix.length))) return parsed.href;
    }
  } catch {}
  throw new MarketError('Use an HTTPS image URL or upload an image.', 400, field);
}
function moment(value, field) {
  if (!value) return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.test(value)
      || !isDate(value.slice(0, 10)) || !Number.isFinite(Date.parse(value))) {
    throw new MarketError(`Enter a valid ${field} with a time zone.`, 400, field);
  }
  return new Date(value).toISOString();
}
function date(value, field) {
  if (!value) return null;
  if (!isDate(value)) throw new MarketError(`Enter a valid ${field}.`, 400, field);
  return value;
}
function list(value, field, max) {
  if (!Array.isArray(value) || value.length > max) throw new MarketError(`Add up to ${max} ${field}.`, 400, field);
  return value;
}
function pagination(query) {
  return {
    page: number(query.page ?? 1, 'page', { min: 1, max: 10000 }),
    limit: number(query.limit ?? 24, 'page size', { min: 1, max: 96 })
  };
}

module.exports = { MarketError, publicationStates, stockStates, object, string, number, optionalNumber, choice, flag, id,
  photo, moment, date, list, pagination };
