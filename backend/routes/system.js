// backend/routes/system.js
const express = require('express');
const router = express.Router();
const { resetData, healthCheck, getStoreSettings } = require('../controllers/systemController');

router.post('/reset', resetData);
router.get('/health', healthCheck);
router.get('/store-settings', getStoreSettings);

module.exports = router;
