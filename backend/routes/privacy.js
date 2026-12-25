const express = require('express');
const { pool } = require('../config/supabase');
const { helpPage, labels, forms } = require('../data/helpPages');
const { receive } = require('../data/supportRequests');
const router = express.Router();

const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;').replaceAll("'", '&#39;');

const css = `
*{box-sizing:border-box}
:root{color-scheme:light;--ink:#173427;--forest:#103c2b;--muted:#435d51;--line:#d8e1d6;--cream:#faf9f2}
body{margin:0;background:var(--cream);color:var(--ink);font:16px/1.63 system-ui,sans-serif}
header{border-bottom:1px solid var(--line);background:#fff}
.bar,main,footer{width:min(94%,1020px);margin:auto}
.bar{display:flex;align-items:center;justify-content:space-between;min-height:80px;gap:18px;padding:0 12px}
.brand{display:inline-flex;align-items:center;gap:10px;color:var(--ink);font-size:24px;letter-spacing:-1px;font-weight:800;text-decoration:none}
.brand img{width:40px;height:40px;object-fit:contain}
.bar span,.tag{font-size:12px;font-weight:750;letter-spacing:1.6px;text-transform:uppercase}
main{padding:38px 12px;display:grid;grid-template-columns:minmax(0,1fr) 240px;gap:36px}
article{min-width:0}aside{align-self:start;position:sticky;top:22px}
.hero{background:var(--forest);color:white;padding:32px;border-radius:23px}
.hero p{color:#ecf4e8;margin:12px 0 0;font-size:17px}
.tag{color:#f6ce77}
h1{font:700 clamp(32px,4.4vw,48px)/1.08 Georgia,serif;letter-spacing:-1.2px;margin:10px 0}
h2{font-size:21px;line-height:1.3;letter-spacing:-.4px;margin:0 0 10px}
p{color:var(--muted);margin:10px 0 0}
section{padding:26px 5px;border-bottom:1px solid var(--line)}
a{color:var(--forest);text-underline-offset:3px;overflow-wrap:anywhere}
nav a{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:14px 4px;font-weight:650;text-decoration:none;border-bottom:1px solid var(--line)}
nav a:hover{text-decoration:underline}
aside h2{font-size:16px;margin:8px 4px}
aside p{font-size:15px;margin:20px 4px 6px}
form,.receipt{background:white;border:1px solid var(--line);border-radius:20px;padding:24px;margin:24px 0}
label{font-weight:650;display:block;margin:16px 0 6px}
input,textarea,button{font:inherit}
input[type=email],textarea{width:100%;background:#fcfcf9;padding:10px 12px;border:1px solid #8c9e93;color:var(--ink);border-radius:9px}
textarea{min-height:104px;resize:vertical}
.confirm{display:flex;align-items:flex-start;gap:9px;font-weight:500}
input[type=checkbox]{width:20px;height:20px;flex:none;accent-color:var(--forest)}
button,.action{display:inline-flex;justify-content:center;border:none;background:var(--forest);color:#fff;padding:13px 19px;border-radius:12px;text-decoration:none;margin-top:20px;font-weight:700;cursor:pointer}
:focus-visible{outline:3px solid #c78216;outline-offset:4px}
.error{color:#8c2630;font-weight:bold}
code{overflow-wrap:anywhere;font-size:15px}
footer{padding:18px 12px 35px;font-size:14px;color:var(--muted)}
@media(max-width:760px){main{display:block;padding-top:18px}aside{position:static;margin-top:30px}.bar{min-height:66px}.hero{padding:24px 20px}form,.receipt{padding:19px}button{width:100%}.bar span{font-size:10px}section{padding:20px 4px}}
@media print{aside,form,button{display:none}main{display:block}.hero,.hero p,.tag{color:#111;background:#fff}}
`;

function requestPanel(page, result) {
  if (!page.form) return '';
  if (result?.reference) {
    return `<div class="receipt" role="status"><h2>Request received</h2>
      <p>Save your reference <code>${escape(result.reference)}</code>.</p>
      <p>Your message is in the MilkBee administrator inbox. This receipt does not confirm deletion or a change to your orders.</p></div>`;
  }
  if (!pool) return page.email ? '' : '<p class="error">Requests are unavailable on this server.</p>';
  const { action, confirm, field } = page.form;
  return `<form method="post" action="/${page.slug}" id="request">
    <h2>${action}</h2>
    <p>Use a reachable email for verification. Never include passwords, codes or card details.</p>
    ${result?.error ? '<p class="error" role="alert">' + escape(result.error) + '</p>' : ''}
    <label for="email">Reply email</label>
    <input type="email" id="email" name="email" required maxlength="254" autocomplete="email">
    <label for="message">${field}</label>
    <textarea id="message" name="message" maxlength="1000" ${page.slug === 'delete-account' ? '' : 'required'}></textarea>
    <input type="text" hidden tabindex="-1" name="website" autocomplete="off" aria-hidden="true">
    ${confirm ? '<label class="confirm"><input type="checkbox" name="confirm" value="yes" required>'+confirm+'</label>' : ''}
    <p>MilkBee administrators can read this request. <a href="/privacy">Privacy policy</a></p>
    <button type="submit">${action}</button></form>`;
}

function render(page, result) {
  const email = page.email && escape(page.email);
  const contact = !email ? '' : `<p>Contact by email<br><a href="mailto:${email}?subject=${encodeURIComponent(
    page.slug === 'delete-account' ? 'Delete my MilkBee account and associated data' : page.title)}">${email}</a></p>`;
  const paragraph = text => text === page.phone
    ? '<p><a href="tel:' + escape(page.phone.replaceAll(' ', '')) + '">' + escape(text) + '</a></p>'
    : '<p>' + escape(text) + '</p>';
  const sections = page.sections.map(([heading, ...paragraphs]) =>
    `<section><h2>${escape(heading)}</h2>${paragraphs.map(paragraph).join('')}</section>`);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <meta name="milkbee-policy" content="${page.complete ? 'configured' : 'pending'}">
    <title>${escape(page.title)} · MilkBee</title><style>${css}</style></head>
    <body><header><div class="bar"><a href="/" class="brand"><img src="/assets/milkbee-logo.png" alt="">MilkBee</a>
      <span>Help &amp; privacy</span></div></header>
    <main><article><div class="hero"><div class="tag">${escape(page.operator)}</div>
      <h1>${escape(page.title)}</h1><p>${escape(page.intro)}</p></div>
      ${result ? requestPanel(page, result) : ''}${sections[0]}${result ? '' : requestPanel(page)}
      ${sections.slice(1).join('')}</article>
      <aside><h2>More from MilkBee</h2><nav aria-label="Help and privacy">
      ${page.links.map(link => `<a href="/${link.slug}">${escape(link.label)} <span aria-hidden="true">→</span></a>`).join('')}
      </nav>${contact}</aside></main><footer>${escape(page.operator)} &nbsp; <a href="/">Back to the shop</a></footer>
    </body></html>`;
}

const pages = Object.keys(labels).map(key => '/' + key);
const writable = Object.keys(forms).map(key => '/' + key);
const slug = req => req.path.split('/').filter(Boolean).pop().toLowerCase();
function secure(_req, res, next) {
  res.set({
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
    'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff'
  });
  next();
}

router.get(pages, secure, (req, res) => res.type('html').send(render(helpPage(slug(req)))));
router.post(writable, secure, express.urlencoded({ extended: false, limit: '16kb', parameterLimit: 6 }), async (req, res) => {
  const page = helpPage(slug(req));
  let result;
  try { result = await receive(page.slug, req.body); }
  catch { result = { status: 503, error: 'We could not save your request. Please try again.' }; }
  res.status(result.status).type('html').send(render(page, result));
});
router.get('/api/help/:slug', secure, (req, res) => {
  const page = helpPage(req.params.slug);
  if (!page) return res.status(404).json({ error: 'Page not found.' });
  res.json({ ...page, acceptsRequests: Boolean(pool) });
});
router.post('/api/help/:slug', secure, async (req, res, next) => {
  if (!req.is('application/json')) return res.status(415).json({ error: 'Use JSON.' });
  try {
    const result = await receive(req.params.slug, req.body);
    res.status(result.status).json(result);
  } catch (error) { next(error); }
});
module.exports = router;
