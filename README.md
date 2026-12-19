# MilkBee frontend

The Expo app in `mobile/` serves web, Android and iOS. Cloudflare Workers Builds deploys from main. The Worker forwards same-origin `/api` requests to Zoho Catalyst and preserves session cookies.

Use Node.js 24.22 or later in the Node 24 release line. Run `npm ci` at the repository root, then `npm run build` to export Expo and build the Worker. Run `npm run dev` to preview the exported site with the API proxy. For live Expo development use `npm run web --prefix mobile` with the local API on port 5001.

Both Wrangler and the Cloudflare Vite build use `mobile/dist`. Wrangler runs `npm run build:web` before packaging assets. Keep generated files out of Git. Place images that require stable URLs in `mobile/public/assets`.

Expo Router handles screen paths via the generated index.html. The Worker redirects legacy HTML links to the corresponding screens.
