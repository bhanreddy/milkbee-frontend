const router = require('express').Router();
const auth = require('../controllers/authController');
const { requireAuth } = require('../middleware/auth');

const handle = route => (req, res, next) => Promise.resolve(route(req, res)).catch(next);
router.post('/register', handle(auth.register));
router.post('/login', handle(auth.login));
router.post('/refresh', handle(auth.refresh));
router.get('/me', requireAuth, handle(auth.getMe));
router.post('/logout', handle(auth.logout));
router.get('/status', auth.getAuthStatus);

module.exports = router;
