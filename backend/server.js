const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const path = require('node:path');

const { pool } = require('./config/supabase');
const { requireAuth, requireRole } = require('./middleware/auth');
const app = express();
const appSailPort = process.env.X_ZOHO_CATALYST_LISTEN_PORT;
const port = Number(appSailPort || process.env.PORT || 5001);
const root = path.join(__dirname, '..');
const serveStorefront = process.env.SERVE_STOREFRONT !== 'false';
const webRoot = path.join(root, 'mobile', 'dist');
const webEntry = path.join(webRoot, 'index.html');
const oldPages = {
  'index.html': '/',
  'subscriptions.html': '/plans',
  'daily-order.html': '/one-time',
  'orders.html': '/deliveries',
  'account.html': '/account',
  'admin.html': '/admin',
  'delivery.html': '/courier',
  'market.html': '/shop',
  'product.html': '/shop',
  'basket.html': '/shop',
  'inventory.html': '/inventory'
};
const clientOrigins = new Set((process.env.CLIENT_ORIGINS || 'http://localhost:8081,http://localhost:19006,http://127.0.0.1:8081')
  .split(',').map(value => value.trim()).filter(Boolean));

app.disable('x-powered-by');
app.use(cors({ origin: (origin, callback) => callback(null, !origin || clientOrigins.has(origin)) }));
app.use(express.json({ limit: '10mb' }));
app.use(morgan('dev'));
app.use(require('./routes/privacy'));

app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  req.body ||= {};
  next();
});

app.get('/api', (req, res) => res.json({ name: 'MilkBee API', status: 'online' }));
app.get('/api/subscriptions/plans', require('./controllers/subscriptionsController').getPlans);
for (const name of ['auth', 'products', 'lab', 'system']) {
  app.use('/api/' + name, require('./routes/' + name));
}
for (const name of ['customer', 'coins', 'subscriptions', 'orders', 'deliveries']) {
  app.use('/api/' + name, requireAuth, require('./routes/' + name));
}
app.use('/api/admin', requireAuth, requireRole('admin'), require('./routes/admin'));
app.use('/api/courier', requireAuth, requireRole('admin', 'courier'), require('./routes/courier'));
app.use('/api/storage', require('./routes/storage'));
app.use('/api/shop', require('./routes/shop'));

const notFound = (req, res) => res.status(404).json({ success: false, error: 'Page or endpoint not found.' });
app.use('/api', notFound);

if (serveStorefront) {
  for (const [file, destination] of Object.entries(oldPages)) {
    app.get('/' + file, (req, res) => {
      const params = new URL(req.originalUrl, 'http://localhost').searchParams;
      if (file === 'market.html' || file === 'product.html') {
        const product = params.get(file === 'product.html' ? 'id' : 'product');
        if (product) params.set('productId', product);
        params.delete('id');
        params.delete('product');
      }
      if (file === 'basket.html') params.set('view', 'cart');
      if (file === 'account.html' && params.has('ref')) params.set('register', 'true');
      if (file === 'orders.html') {
        const date = params.get('booked') || params.get('date');
        if (date) params.set('deliveryDate', date);
      }
      const route = file === 'account.html' && params.has('ref') ? '/auth' : destination;
      const query = params.toString();
      res.redirect(302, route + (query ? '?' + query : ''));
    });
  }
  app.use(express.static(webRoot, { index: false, redirect: false }));
} else {
  app.get('/', (req, res) => res.redirect('/api'));
}
app.use('/assets', express.static(path.join(root, 'mobile', 'public', 'assets'), { index: false, dotfiles: 'deny' }));

if (serveStorefront) {
  const webRoutes = [...new Set(Object.values(oldPages)), '/auth', '/management', '/cart'];
  app.get(webRoutes,
    (req, res, next) => res.sendFile(webEntry, { headers: { 'Cache-Control': 'no-cache' } }, error => {
      if (!error) return;
      if (error.code === 'ENOENT') return res.status(503).type('text').send('MilkBee web build is missing. Run npm run build:web before starting the storefront.');
      next(error);
    }));
}

app.use(notFound);
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  console.error('API error:', err.code || err.name);
  const status = err.status || 503;
  return res.status(status).json({ success: false,
    error: status >= 500 ? 'Service temporarily unavailable. Please try again.' : 'Invalid request.' });
});

if (require.main === module) {
  const host = process.env.HOST || (appSailPort || pool ? '0.0.0.0' : '127.0.0.1');
  app.listen(port, host, () => console.log(`MilkBee listening on http://${host}:${port} (${pool ? 'Supabase' : 'local demo'})`));
}

module.exports = app;
