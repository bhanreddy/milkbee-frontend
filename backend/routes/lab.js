const router = require('express').Router();
const domain = require('../middleware/domain');
const controller = require('../controllers/labController');

router.get('/report', domain('lab', controller.getLabReport));

module.exports = router;
