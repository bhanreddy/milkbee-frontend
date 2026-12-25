const router = require('express').Router();
const { getPrivacySettings } = require('../config/privacy');

const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;').replaceAll("'", '&#39;');

router.get(['/privacy', '/delete-account'], (req, res) => {
  const settings = getPrivacySettings();
  res.set({
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer'
  });
  if (!settings) {
    return res.status(503).type('text').send('MilkBee privacy and account support information is currently unavailable.');
  }
  const { support, privacy, timeframe, retention } = settings;
  const operator = escape(process.env.BUSINESS_NAME?.trim() || 'MilkBee');
  const deletion = req.path === '/delete-account';
  const title = deletion ? 'Delete your MilkBee account' : 'MilkBee privacy policy';
  const contact = '<a href="mailto:' + privacy + '">' + privacy + '</a>';
  const subject = 'Delete my MilkBee account and associated data';
  const request = '<a class="action" href="mailto:' + privacy + '?subject=' + encodeURIComponent(subject) + '">Request account deletion</a>';
  const details = `<h2>What happens to your data</h2>
    <p>Once we verify your request, we delete your login, profile, addresses, saved preferences, reviews, notification subscriptions and associated personal data, subject to the retention rules below.</p>
    <p><strong>Deletion timeframe</strong> · ${escape(timeframe)}</p>
    <p><strong>Retention and exceptions</strong> · ${escape(retention)}</p>`;
  const body = deletion ? `
    <p>You can request deletion without signing in or reinstalling the app.</p>
    <ol><li>Send an email from your registered address to ${contact} with the subject “${subject}”. The button below opens a draft. Send it to start the request.</li>
    <li>If you cannot access that inbox, contact us for another way to verify ownership. Never send passwords, verification codes or payment details.</li>
    <li>We will verify ownership and follow up about any pending deliveries or balances. A deletion request alone does not cancel a scheduled delivery.</li></ol>
    ${request}${details}<p><a href="/privacy">Read the privacy policy</a></p>` : `
    <p>${operator} operates MilkBee. Contact ${contact} about your information or <a href="mailto:${support}">${support}</a> for help with a delivery.</p>
    <h2>Accounts and deliveries</h2>
    <p>We use your name, email, phone, user ID, delivery address, PIN code and preferences to manage your account and deliver orders. We process sign-in credentials through Supabase Auth. We use orders, subscriptions, cash collection records, referrals and reward history for fulfilment, support and accounting.</p>
    <h2>Reviews and alerts</h2>
    <p>When you post a review, your first name, text, rating, date, reviewer identifier and purchase verification can be public. You can edit or remove your review on the product page. We store reports with your account ID and reason for moderation. Blocked reviewer preferences stay on your device. We use your product interests to show availability alerts.</p>
    <h2>Location and staff tools</h2>
    <p>Customers do not need to share device GPS to shop. When a courier starts sharing, MilkBee collects precise location, speed, heading, accuracy and timestamps to show the route to dispatch and customers awaiting that delivery. With background permission, sharing can continue while the screen is locked or the app is closed or not in use. Tap Stop sharing on the route to end it. Access can also be revoked in device settings.</p>
    <p>Assigned delivery staff can see the contact and address information needed for a stop. Admins can manage accounts, orders and uploaded product images. Map providers receive tile requests for the area being viewed. Opening directions or calling a customer passes the destination or number to the selected app.</p>
    <h2>Storage and access</h2>
    <p>We use hosting providers and Supabase for authentication, database and file storage. Network requests can include IP addresses and device information. The Android app uses HTTPS to reach our service and secure device storage for sign-in sessions. Your basket and offline courier work can be stored on the device. Sign out on shared devices.</p>
    <h2>Privacy choices</h2>
    <p>Use Account to update delivery details. Contact ${contact} for access, corrections or removal of specific data.</p>
    <a class="action" href="/delete-account">Delete your MilkBee account</a>${details}`;
  res.type('html').send(`<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
    <style>body{background:#fcfbf5;color:#1d2d23;font:17px/1.6 system-ui;margin:0}main{max-width:680px;margin:auto;padding:40px 6vw 72px}
    header{font-weight:700;color:#40604f;border-bottom:1px solid #cdd7c8;padding-bottom:14px}h1,h2{line-height:1.16;letter-spacing:-.03em}
    h2{margin-top:32px;font-size:23px}a{color:#235438;overflow-wrap:anywhere}li{padding-bottom:12px}
    .action{display:inline-block;border-radius:12px;padding:12px 20px;background:#234433;color:#fff9eb;font-weight:600}</style></head>
    <body><main><header>MilkBee · ${operator}</header><h1>${title}</h1>${body}</main></body></html>`);
});
module.exports = router;
