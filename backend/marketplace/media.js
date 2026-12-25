const { inTraining } = require('../config/workspaces');
const { randomUUID } = require('node:crypto');
const { supabase } = require('../config/supabase');
const { MarketError } = require('./validation');

const bucket = process.env.SUPABASE_STORAGE_BUCKET || 'estate-assets';
const signatures = {
  'image/jpeg': { extension: 'jpg', matches: bytes => bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 },
  'image/png': { extension: 'png', matches: bytes => bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) },
  'image/webp': { extension: 'webp', matches: bytes => bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP' }
};

async function upload({ contentType, fileBase64 }) {
  const privateUpload = inTraining();
  const format = Object.hasOwn(signatures, contentType) && signatures[contentType];
  if (!format || typeof fileBase64 !== 'string' || fileBase64.length > 5600000
      || !/^[A-Za-z0-9+/]+={0,2}$/.test(fileBase64)) {
    throw new MarketError('Choose a JPG, PNG, or WebP image up to 4 MB.');
  }
  const buffer = Buffer.from(fileBase64, 'base64');
  if (buffer.length < 12 || buffer.length > 4 * 1024 * 1024 || !format.matches(buffer)) {
    throw new MarketError('The image file does not match its format or exceeds 4 MB.');
  }
  const path = 'marketplace/' + randomUUID() + '.' + format.extension;
  const storage = supabase.storage.from(privateUpload ? 'milkbee-training' : bucket);
  const response = await storage.upload(path, buffer, { contentType, upsert: false, cacheControl: privateUpload ? '60' : '31536000' });
  if (response.error) throw new MarketError('The image could not be uploaded. Retry or use an HTTPS image URL.', 502);
  if (privateUpload) {
    const { data, error } = await storage.createSignedUrl(path, 86400);
    if (error) throw new MarketError('Could not preview this training image.', 502);
    return { url: data.signedUrl, path };
  }
  return { url: storage.getPublicUrl(path).data.publicUrl, path };
}

module.exports = { upload };
