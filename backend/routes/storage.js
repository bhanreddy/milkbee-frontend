// backend/routes/storage.js
const express = require('express');
const router = express.Router();
const { requireAuth, requireRole } = require('../middleware/auth');
const {
  listFiles,
  getPublicUrl,
  uploadFile
} = require('../controllers/storageController');

router.get('/files', listFiles);
router.get('/url/:path(*)', getPublicUrl);
router.post('/upload', requireAuth, requireRole('admin'), uploadFile);

module.exports = router;
