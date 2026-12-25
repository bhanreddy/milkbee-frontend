// backend/controllers/storageController.js
const { supabase, isConfigured } = require('../config/supabase');

const BUCKET = process.env.SUPABASE_STORAGE_BUCKET || 'estate-assets';

const listFiles = async (req, res) => {
  const { folder = '' } = req.query;

  if (isConfigured()) {
    try {
      const { data, error } = await supabase.storage.from(BUCKET).list(folder, {
        limit: 100,
        offset: 0,
        sortBy: { column: 'name', order: 'asc' }
      });

      if (error) {
        return res.status(400).json({ success: false, error: error.message });
      }

      return res.json({
        success: true,
        bucket: BUCKET,
        files: data || []
      });
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  res.json({ success: true, bucket: BUCKET, files: [] });
};

const getPublicUrl = (req, res) => {
  const { path } = req.params;

  if (isConfigured()) {
    try {
      const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
      return res.json({
        success: true,
        bucket: BUCKET,
        path,
        publicUrl: data?.publicUrl || null
      });
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  res.json({
    success: true,
    bucket: BUCKET,
    path,
    publicUrl: `https://images.unsplash.com/photo-1528750997573-59b89d56f4f7?auto=format&fit=crop&w=800&q=82`
  });
};

const uploadFile = async (req, res) => {
  const { path, fileBase64, contentType = 'image/jpeg' } = req.body;

  if (typeof path !== 'string' || !/^[a-zA-Z0-9_-][a-zA-Z0-9_./-]*$/.test(path) || path.includes('..')
      || typeof fileBase64 !== 'string' || !fileBase64
      || !['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(contentType)) {
    return res.status(400).json({ success: false, error: 'path and fileBase64 are required.' });
  }

  if (isConfigured()) {
    try {
      const buffer = Buffer.from(fileBase64, 'base64');
      const { data, error } = await supabase.storage.from(BUCKET).upload(path, buffer, {
        contentType,
        upsert: false
      });

      if (error) {
        return res.status(400).json({ success: false, error: error.message });
      }

      const { data: urlData } = supabase.storage.from(BUCKET).getPublicUrl(path);

      return res.status(201).json({
        success: true,
        message: 'File uploaded to Supabase Storage bucket.',
        bucket: BUCKET,
        path: data.path,
        publicUrl: urlData.publicUrl
      });
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  res.status(403).json({ success: false, error: 'Storage uploads require Supabase.' });
};

module.exports = {
  listFiles,
  getPublicUrl,
  uploadFile
};
