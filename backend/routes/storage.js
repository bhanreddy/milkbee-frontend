// backend/routes/storage.js
const express = require('express');
const { inTraining } = require('../config/workspaces');
const router = express.Router();
const { requireAuth, requireRole } = require('../middleware/auth');
const {
  listFiles,
  getPublicUrl,
  uploadFile
} = require('../controllers/storageController');

router.get('/files', listFiles);
router.get('/url/:path(*)', getPublicUrl);
router.post('/upload', requireAuth, requireRole('admin'), (req, res, next) => {
  if (inTraining()) return res.status(403).json({ error: 'Public uploads are unavailable in the training workspace.' });
  next();
}, uploadFile);

module.exports = router;
