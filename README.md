# MilkBee storefront

MilkBee is a storefront for milk delivery, subscriptions, and pantry orders. The site and images are in `public/`. A Cloudflare Worker forwards same-origin `/api` requests to the MilkBee backend on Zoho Catalyst and preserves the web session cookies.

## Local development

Use Node.js 24.22 or later in the Node 24 release line and run:

```sh
npm ci
npm run dev
```

The development server uses the Catalyst origin configured in `cloudflare.config.ts`.

## Build and deploy

```sh
npm run build
npx cf auth login
npm run deploy
```
