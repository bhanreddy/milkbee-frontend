# MilkBee

MilkBee is a Hyderabad dairy and pantry shop with product pages, customer reviews, cash-on-delivery checkout, milk subscriptions, and delivery tracking. The Expo app runs on iOS, Android, and the web. It uses the Express API on all three platforms.

## One repository for MilkBee

Use one checkout for web, Android, iOS and the Express API. The local directory is **daily-milk**. Its Git remote is [bhanreddy/milkbee-frontend](https://github.com/bhanreddy/milkbee-frontend). The historical GitHub name also identifies the Cloudflare Worker.

- Edit all Expo screens and client logic in `mobile/src/`. Put shared catalog images in `mobile/public/assets/` and app icons in `mobile/assets/`.
- Edit Express in `backend/` and database migrations in `supabase/migrations/`.
- Edit the web proxy in `cloudflare/worker.mjs`. Both Cloudflare build configurations use this entry point.
- Rebuild `mobile/dist/` and `.cloudflare/output/` from source. Git ignores both directories.

Keep `backend/.env`, `mobile/google-services.json`, signing keys, local databases and QA records out of the public repository. On a new machine, clone once with `git clone https://github.com/bhanreddy/milkbee-frontend.git daily-milk`.

## Run locally

Start the API at [localhost:5001/api](http://localhost:5001/api).

```sh
npm ci --prefix backend
npm run dev:backend
```

Use `npm run dev:demo` for a shared sample workspace on your machine. The sample catalog supports checkout and reviews and saves changes to an ignored local JSON file. The demo starts on loopback by default. Its reset endpoint restores sample deliveries and can be used to start over with fresh dates.

In a second terminal, start the Expo web development server.

```sh
npm ci --prefix mobile
npm run mobile:web
```

## Connect Supabase

1. Copy `backend/.env.example` to `backend/.env` if you are setting up a new workspace. Set `DATA_MODE=supabase`.
2. Set the project URL, publishable and secret keys, and PostgreSQL connection string. All database and Storage credentials belong in the backend environment.
3. Run `npm run db:migrate --prefix backend`. The script bootstraps an empty Supabase project or upgrades an existing MilkBee schema. It preserves existing orders, subscriptions, and ledger entries.
4. Start Express and check [API health](http://localhost:5001/api/system/health). Supabase mode reports database outages instead of writing to demo storage.

PostgreSQL connections verify TLS. The backend includes the public Supabase Root 2021 CA for Supabase database hosts. Use `DATABASE_CA_FILE` for a custom certificate.

Supabase Auth creates a profile and a single 50-coin welcome entry in the database. When email confirmation is enabled, customers confirm their address before signing in. Staff sign in with accounts that have the appropriate database profile role. Assign an active driver to each courier account.

```sql
update public.profiles
set role = 'admin'
where email = 'your-admin@example.com';

update public.profiles
set role = 'courier', driver_id = 'DRV-01'
where email = 'your-courier@example.com';
```

## Customer and staff flows

- Browse milk, pantry listings, and the batch report. The installed lab record is marked as sample data.
- Book a milk trial with cash due on arrival, or pick an available milk plan. The first delivery date and plan total appear before booking. Plans end after their final scheduled drop, and payment is arranged separately.
- View the delivery calendar, pause individual subscription drops, set a vacation pause, rebook a finished plan, and cancel eligible one-time orders.
- Open Delivery goals to track completed milk deliveries, deliveries in returnable glass, and weeks with at least one delivery. Each milestone earns a one-time Gold Coin reward you can claim in Deliveries.
- Save doorstep details, delivery windows, packaging, and silent-drop preferences. Checkout stores the chosen details with the booking.
- View the coin ledger and share a personal referral code from Home or Account. A qualifying cash payment credits the referrer at most once per day during the configured reward window.
- From the admin workspace menu, use **Milk plans** to edit schedules, rates, and availability. Use **Inventory → Edit product → Prices, packs and stock** for milk prices, optional trial rates, and shop pack prices. Use **Checkout discounts** to set Gold Coin redemption limits. Pricing changes apply to new bookings. Run the database migration before using the admin workspace on a connected store.
- Filter and print the dispatch manifest, view stops with saved coordinates on a map, and assign deliveries to routes. Couriers can record cash, report a delivery issue, and complete a stop.

## Expo app

```sh
npm ci --prefix mobile
npm run dev:mobile
```

During development, the default API address is `http://localhost:5001` for Expo web and iOS Simulator and `http://10.0.2.2:5001` for the Android emulator. If the Android emulator cannot reach the API through `10.0.2.2`, use `adb reverse tcp:5001 tcp:5001` and set `EXPO_PUBLIC_API_URL=http://127.0.0.1:5001` for development. On a physical device, set `EXPO_PUBLIC_API_URL` in `mobile/.env.local` to the API's reachable URL. For a demo on a trusted local network, start the server with `HOST=0.0.0.0 npm run dev:demo`.

### Deploy Expo web to Cloudflare Workers

Run these commands from this repository's root with Node.js 24 and npm. The target is the existing [milkbee-frontend Worker](https://milkbee-frontend.nexsyrus.workers.dev/). Express stays on Zoho Catalyst AppSail. The production `CATALYST_ORIGIN` in `cloudflare.config.ts` matches the deployed Worker, including the `.development.catalystappsail.in` hostname. Check that origin before releasing to a different API environment.

Build and verify the exact files to upload. The dry run leaves production unchanged.

```sh
npm ci --include=dev
npm ci --include=dev --prefix mobile
npm run build:cloudflare
npm run test:cloudflare
npm run deploy:cloudflare -- --prebuilt --dry-run
```

To publish that tested build, sign in once if needed, check the account, then deploy from the same directory.

```sh
npx cf auth login
npx cf auth whoami
npm run deploy:cloudflare -- --prebuilt
```

**Workers Builds** follows `main` at the repository root. A push can publish the storefront and Worker. Express releases on AppSail and database migrations are separate steps. To reproduce the Worker build, install root dev dependencies, run `npm run build && npm run test:cloudflare` and deploy the tested output with `npm run deploy:cloudflare -- --prebuilt`.

- `npm run build` runs the Cloudflare build. For an Expo web export alone, `npm run build:web` produces `mobile/dist` including the images from `mobile/public/assets/`. A clean build installs Expo from the mobile lockfile if needed.
- [Cloudflare's build command](https://developers.cloudflare.com/cf/projects/) invokes Vite directly. `vite.config.mts` runs the export and uses only `mobile/dist` as the public directory. The deployable Worker and assets go into `.cloudflare/output/v1/`. Keep both generated directories out of Git. Deploying the directory alone would omit the API proxy.
- The browser uses same-origin `/api` requests. The Worker forwards `/api`, `/api/*`, `/privacy`, `/delete-account`, `/delete-data`, `/support` and `/terms` to Express. Keep backend credentials on AppSail. The Cloudflare web build clears `EXPO_PUBLIC_API_URL` so a native build setting cannot bypass the proxy.
- On direct visits and refreshes, `cloudflare/worker.mjs` serves Expo's `index.html` for known screens and redirects old storefront links. Add new screen paths to `screens` and the route test. Missing bundles, images and unknown paths stay 404s.

For a local preview, start Express with `npm run dev:demo` after installing the backend dependencies. In another terminal run `npm run dev:cloudflare`. It exports the web app and proxies to port 5001.

After deployment, refresh `/shop`, `/cart` and `/inventory` on the Worker URL. Check that `/api` returns JSON, `/api/missing` returns a JSON 404 and `/_expo/missing.js` returns a 404. The five help pages and their Android screens share [one source](backend/data/helpPages.js). Deploy Express with [migration 010](supabase/migrations/010_support_requests.sql) after 009. Public HTML is readable without authentication. Connected forms issue references to the administrator inbox under **Support requests**. The operator verifies and handles requests manually. Removing a completed message only removes the ticket.

Set the public contact and retention fields in [the backend environment](backend/.env.example) after owner review. `/api/auth/status` distinguishes a working contact path (`privacyAvailable`) from a configured policy (`privacyComplete`). See the [Play Console upload sheet and operator instructions](play-store/play-console.md).

### Deploy the web app with Express

Use the repository root as the deployment directory. Install both sets of dependencies and export the web bundle during the host's build step. Set the start command to `npm start`.

```sh
npm ci --prefix backend
npm ci --include=dev --prefix mobile
npm run build:web
npm start
```

Include `mobile/dist` in the running service. Express serves Expo's generated entry page at `/`, serves the bundle and images, and supports direct visits to app routes such as `/shop`, `/deliveries`, and `/inventory`. The production web bundle uses the same origin for `/api` by default. The Expo export generates the React Native storefront entry. Express serves the public help pages as standalone HTML. Express redirects older storefront URLs to their Expo screens. [Expo web publishing guide](https://docs.expo.dev/guides/publishing-websites/)

For API-only hosting with Express, include `mobile/public/assets/` alongside `backend/` if the API must serve catalog images. For separate static web hosting, publish `mobile/dist` and configure app routes to fall back to its `index.html`. Set `EXPO_PUBLIC_API_URL` to the public Express URL at build time, add the web origin to the API's `CLIENT_ORIGINS`, and set `SERVE_STOREFRONT=false` on the API. For native builds, set `EXPO_PUBLIC_API_URL` to the public HTTPS API. Set `EXPO_PUBLIC_WEB_URL` on native builds if referral links should use a different public origin.

### Dispatch and live delivery location

- **Admin** opens the dispatch overview at `/admin`. The overview links delivery counts, unassigned stops, and the manifest preview to the selected day’s records. **Live fleet** shows active vans and current route progress. **Manifest** supports search, status filters, van assignments, and links to the assigned courier route. **Delivery zones** includes zone assignments and the printable blueprint. The workspace menu also opens inventory, customers, showcase cards, lab reports, and store settings.
- **Courier** opens their assigned **Courier route** after sign-in. Use **Today** to record cash, complete stops, or report delivery issues. **Tomorrow** previews the next route. **All stops** opens the itinerary, and **Cash** shows collected and due amounts. Unsent updates queue on the device. If dispatch changes an assignment or cancels a stop while the device is offline, the conflicting update appears for review on reconnection.
- **Customer** opens **Orders** to see today's progress, including deliveries waiting for a van. When an assigned courier shares location, the map updates inside the app. It stops showing the location once the customer no longer has a pending stop on that van.

Couriers start and stop sharing from today's route. Allow precise location when the app requests it. Keep the courier tab open over HTTPS on web. Native background sharing requires a rebuilt app and background location permission. [Expo background location setup](https://docs.expo.dev/versions/v58.0.0/sdk/location/#background-location-methods)

The server rejects low-accuracy fixes and implausible jumps and confirms three consistent fixes after signal loss. Active tracking refreshes about every three seconds and labels fixes older than 30 seconds as delayed. The map removes fixes after five minutes. Dispatch can see the recent van trail. Viewers see only the location data their role permits.

Web and Android use the same React Native street map with OpenStreetMap attribution. For a hosted OpenStreetMap tile provider, set `EXPO_PUBLIC_TRACKING_TILES_URL` at build time to its HTTPS tile template with `{z}`, `{x}`, and `{y}` and include any additional attribution the provider requires. The map also links to the last available position in Maps. [OpenStreetMap tile usage policy](https://operations.osmfoundation.org/policies/tiles/)

### Android submission

The Android package is `com.nexsyrusclient.milkbee`. The [Expo project](https://expo.dev/accounts/nexsyrus1/projects/milkbee) belongs to `nexsyrus1`. Confirm access with `npx eas-cli@latest whoami` from `mobile/`. See the [launch checklist](play-store/launch.md) and [listing draft](play-store/listing.md).

On the Mac used for this project, the MilkBee Expo sign-in is separate from the default CLI session. Use a subshell to run Expo commands under the MilkBee account without changing the default login.

```sh
(
  cd mobile || exit 1
  export npm_config_cache="$HOME/.npm"
  export HOME="$HOME/Library/Application Support/MilkBee/expo"
  npx eas-cli@latest whoami
  npx eas-cli@latest project:info
)
```

| Build profile | Output | Backend settings |
| --- | --- | --- |
| `play-internal` | Signed Android App Bundle for Play internal testing | Existing Cloudflare storefront and API. Submission defaults to a draft. |
| `preview` | Direct-install Android APK | Same Cloudflare origin. Requires configured policy pages. |
| `production` | Android App Bundle | Set `EXPO_PUBLIC_API_URL` and, for a separate web origin, `EXPO_PUBLIC_WEB_URL` in the production Expo environment. |

Every build verifies the Firebase package, the connected API and the sign-in route. Only the `play-internal` install hook permits a server explicitly reporting that policy setup is incomplete. Use test accounts only. The standalone release check requires all five pages with configured public details and the three forms. Complete the public contact settings, test account deletion and run `node scripts/check-release.js` with the approved environment before sharing a release.

Restore the Android client file from Firebase project `nexsyrus-05` to `mobile/google-services.json` on a fresh checkout before running an Android build. The local file is ignored by Git and explicitly included in the EAS archive. Expo prebuild puts it in the generated Android project. This file configures Android resources and is separate from Play Console publishing credentials. Accounts and application data continue to use the Express and Supabase backend.

```sh
cd mobile
npx eas-cli@latest build --platform android --profile play-internal
npx eas-cli@latest build --platform android --profile preview
npx eas-cli@latest build --platform android --profile production
```

Before a release, apply the database migrations, confirm `/api/system/health` reports a reachable Supabase database, and use a production-configured Android preview to check location sharing with the screen locked. Google Play reviews background location use. The Play listing needs a permissions declaration, demonstration video and privacy policy. [Expo Android build profiles](https://docs.expo.dev/build-reference/apk/) · [Google Play background location review](https://support.google.com/googleplay/android-developer/answer/9799150)

## Main API routes

- `/api/auth` handles registration, login, session refresh, and logout.
- `/api/products`, `/api/products/pantry`, and `/api/lab/report` return catalog and batch records.
- `/api/customer`, `/api/orders`, `/api/subscriptions`, `/api/deliveries`, and `/api/coins` scope data to the signed-in customer.
- `GET /api/subscriptions/plans` lists plans publicly. Signed-in customers use `GET /api/subscriptions/goals` to track progress and `POST /api/subscriptions/goals/:id/claim` to claim eligible rewards.
- `/api/admin` covers dispatch metrics, manifests, mapping, and assignment. `/api/courier` covers assigned routes, cash, delivery status, and offline updates.
- `/api/storage` lists and links public assets. Uploads require an admin account.

Order and subscription creation accept an `Idempotency-Key` header. A retry with the same account, endpoint, key, and request body returns the original booking.

## Farm shop

The Expo Shop tab uses the marketplace catalog. Dispatch opens the inventory workspace in the app. Inventory requires an account with `profiles.role = 'admin'`. Customers can browse without signing in. Checkout, writing reviews, availability alerts, and the inbox require a customer session in the connected store. Anyone can read published reviews.

### Migrations and operational setup

Run `npm run db:migrate --prefix backend` to apply all migrations in order. `002_marketplace.sql` adds the category tree, sellable pack variants, images, independently scheduled promotions, availability interest, an in-app inbox, order lines, and audit records. `003_marketplace_photography.sql` gives unchanged migrated pantry listings local photos and short teasers. `006_product_reviews.sql` adds product ratings and reviews. Apply it before serving the updated catalog against a connected database.

The migration seeds Fresh Dairy, Natural Honey, Flours & Atta, Traditional & Specialty Rice, Millets & Healthy Grains, Fresh Fruits, and Fresh Vegetables. It carries over the old pantry as Coming Soon with zero stock. Existing milk subscriptions and one-time milk bookings keep their existing fulfillment and litre pricing. Marketplace pack inventory applies when customers use the farm shop basket. A legacy milk product can be hidden for new bookings without removing existing scheduled deliveries.

Use the existing environment variables from `backend/.env.example`. There is no new required provider or database secret. `SUPABASE_STORAGE_BUCKET` defaults to `estate-assets` and must be a public bucket for storefront photography. Marketplace image uploads are admin-only and accept JPG, PNG, and WebP files up to 4 MB. `EXPO_PUBLIC_API_URL` points the Expo app at the same Express server.

### Availability and ordering rules

1. Draft and archived products are excluded from the public shop. Hidden categories also remove their products and any product or category banner from the storefront.
2. Coming Soon applies until the configured launch time. Without a launch time it stays Coming Soon until an admin changes it. At launch the system evaluates actual inventory and displays Sold Out when stock is zero.
3. An active variant with positive stock is Available above the threshold and Limited Stock at or below it. A manual override can restrict sales or change the displayed scarcity state. Zero stock always blocks sales. A mixed product shows Available if any pack is Available, otherwise Limited Stock if at least one pack has limited stock.
4. Adding an item to a basket does not reserve stock. COD checkout verifies current publication, prices, stock, purchase limits, supported PIN code, and the reviewed coin discount. Confirming a booking atomically creates the order and pack lines, deducts stock, and debits any redeemed coins. Safe retries reuse the original booking.
5. Eligible customer cancellations and staff cancellations of unpaid marketplace orders restore stock once and refund redeemed coins. Failed or skipped deliveries retain their stock deduction until staff cancels or reconciles the physical return. Paid returns and refunds require manual handling.
6. Packed orders share the existing order history, calendar, dispatch manifest, and courier workflow. Staff see pack counts and picking details alongside the existing milk quantities.

Availability alerts create real MilkBee inbox entries for opted-in customers. Customers can opt out and mark alerts read. An admin can trigger a launch or restock alert once the relevant pack is orderable. Outbound email, SMS, WhatsApp, and push are pending integration. The same existing Gold Coin referral rules apply when a qualifying COD payment is recorded.

Marketplace checkout is cash on delivery. Non-milk variant subscription eligibility can be stored, but recurring fulfillment remains limited to the existing milk plans. Auth confirmation and messaging depend on the existing Supabase project configuration. The local JSON demo uses sample inventory and a shared customer profile. The connected store provides individual accounts, stock alerts and marketplace management. Category labels can include Telugu alongside English.

Each signed-in customer can post one review per product and can edit or delete it. A review shows the customer's first name and carries the Verified purchase label when MilkBee has delivered that product on an order or milk subscription.

### Marketplace endpoints

- Public catalog and merchandising use `GET /api/shop/catalog`, `/api/shop/categories`, `/api/shop/products/:id`, and `/api/shop/banners`.
- Reviews use `GET /api/shop/products/:id/reviews` for the public rating breakdown and paginated list. Signed-in customers use `GET`, `PUT`, and `DELETE` on `/api/shop/products/:id/reviews/mine` for their own review.
- `GET /api/shop/delivery/:pin` checks delivery serviceability using the same zones as marketplace checkout.
- Orders use `POST /api/shop/cart/quote` and `POST /api/shop/orders` with an idempotency key. Customer cancellation stays on `PUT /api/orders/:id/cancel`.
- Availability alerts use `GET /api/shop/interest`, `PUT /api/shop/interest/:id`, `GET /api/shop/notifications`, and `PUT /api/shop/notifications/:id/read`.
- Admin routes are under `/api/shop/manage`. They cover products, duplicate drafts, publication, stock adjustments, category management, image uploads, banners, interest, inbox alert creation, history, and unpaid marketplace order cancellation.

### Automated verification

Run `npm test --prefix backend` for validation tests. Set `TEST_DATABASE_URL` to a disposable **local** PostgreSQL database with the MilkBee migrations to include transaction and catalog integration tests. The integration test uses temporary fixtures and exercises draft visibility, scheduled launch without stock, per-variant availability, a stale stock edit, waitlist opt-in and opt-out, in-app alerts, concurrent checkout, idempotency, and cancellation restoration.

```sh
TEST_DATABASE_URL=postgresql://localhost/daily_milk_test npm test --prefix backend
npm run lint --prefix mobile
npm run test:native --prefix mobile
```
