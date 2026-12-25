# MilkBee · Google Play launch

**Preparing the first internal test.** The current Android package is `com.nexsyrusclient.milkbee`, version 1.0.0. This matches the supplied Firebase Android client in project `nexsyrus-05`. Use the `daily-milk/mobile` checkout for Play builds. Keep the local `mobile/google-services.json` available to EAS. Earlier QA artifacts may show the placeholder package.

## Deployment on 25 December 2026

- The [Cloudflare storefront](https://milkbee-frontend.nexsyrus.workers.dev/) and [AppSail API](https://milkbee-api-50048226963.development.catalystappsail.in/api/system/health) use the same Supabase project. The AppSail environment is named Development and serves the live storefront. The owner selected this host for internal testing.
- Applied [migration 009](../supabase/migrations/009_review_safety.sql) after backing up the public schema and data. Verified separate reviewer IDs, access restrictions and unchanged counts for profiles, reviews, orders and subscriptions. Deployed Express and checked the health, catalog, reviews and image endpoints.
- Linked [@nexsyrus1/milkbee](https://expo.dev/accounts/nexsyrus1/projects/milkbee) with an Expo-managed Android upload key. Use `play-internal` for a Play internal testing bundle. Keep the production environment separate.
- Before distribution, confirm public support and retention details and test [privacy](https://milkbee-frontend.nexsyrus.workers.dev/privacy) and [account deletion](https://milkbee-frontend.nexsyrus.workers.dev/delete-account). Both returned HTTP 503 during deployment while these details were missing. Never use these links in the store until both show the reviewed content.
- Confirm that Jadcherla PIN 509301 is the intended service area. Review both “Test launch” banners before inviting testers.

## Owner checks before distribution

Keep passwords, private keys, service-account JSON and database URLs out of chat.

1. **Hosting** — The current origin is approved for internal testing. Confirm the production origins before a wider rollout.
2. **Google Play** — Confirm personal or organization account, verification status, account creation date if personal, and production access status.
3. **Identity and signing** — Register the package above and enroll in Play App Signing. Keep the existing Expo upload key for updates.
4. **Expo** — Use an authorized account for `@nexsyrus1/milkbee`. Give the release operator access to the existing project.
5. **Roles** — Customers, administrators and couriers are included. Demonstrate background location on a dedicated courier test route with the screen locked.
6. **Operator** — Public business and developer names, support inbox, privacy inbox and optional website or phone. Who monitors account requests and review reports?
7. **Privacy** — Existing policy and deletion URLs if any. Confirm identity verification, response time, deletion time, data retained by category, purpose, duration and backups. Include any other providers for hosting, maps, analytics, payments, advertising or messaging.
8. **Listing** — Confirm free download, no ads, India, English, intended ages, Food & Drink category, [draft copy and artwork](listing.md), rights to photos and product claims.
9. **Operations** — Confirm PIN codes and cities, pricing, stock, delivery slots, cash handling, cancellation and refund terms, reward rules, support process, production Supabase project, email confirmations and storage.
10. **Testing** — Provide a way to set up non-expiring reviewer access for each restricted role with isolated data. Confirm access to a physical Android phone and printer, plus closed testers if required. Use Play Console's App access area for reviewer credentials.
11. **Release** — Confirm the initial testing track, tester group, rollout countries, timing and who authorizes production. The proposed first submission is an internal draft.

## Deployment and release procedure

For future deployments, keep Express on AppSail with `SERVE_STOREFRONT=false` and follow the [Cloudflare instructions](../README.md#deploy-expo-web-to-cloudflare-workers) for the web export and proxy. Confirm the Worker routes for both policy pages. Internal testing uses the Worker origin for the API, catalog, policy pages and web referrals. The combined Express deployment in step 2 is an alternative.

1. Check the selected production database and take a backup. On an existing installation already through 008, apply [009_review_safety.sql](../supabase/migrations/009_review_safety.sql) before deploying this backend. For an empty Supabase project use `npm run db:migrate --prefix backend` with the server environment. Never run integration fixtures on this project.
2. Use Node 24 at the repository root. Build with `npm ci --prefix backend && npm ci --include=dev --prefix mobile && npm run build:web`. Start with `npm start`. Include `mobile/public/assets/`, `backend/config/supabase-root-ca.pem` and `mobile/dist/`. Supply secrets only to the server through the hosting dashboard. Set NODE_ENV=production, DATA_MODE=supabase, the Supabase and database variables in [backend/.env.example](../backend/.env.example), and CLIENT_ORIGINS to the web origin. Configure TLS, Supabase Auth redirects and a tested mail sender.
3. Set BUSINESS_NAME, SUPPORT_EMAIL, PRIVACY_EMAIL, DELETION_TIMEFRAME and DATA_RETENTION_POLICY. Review the [policy and deletion copy](../backend/routes/privacy.js) against actual practices. Both pages return 503 until required contact and retention details are set. Test /privacy and /delete-account without login. Account deletion opens an email draft. An operator must receive the sent request, verify ownership, resolve active commitments, delete account and related data across Auth, database, logs and processors under the approved policy, and confirm completion. Test a complete request using a disposable account. No automatic deletion is performed.
4. Verify /api/system/health reports supabase and reachable. Confirm /auth, /shop, /api/shop/storefront, images, confirmation links and sign-in work. Check the actual service zone and catalog. Remove unverified sample claims and avoid real orders during testing.
5. From `mobile/`, confirm the project with `npx eas-cli@latest project:info`. The internal build already has its URLs. For production set EXPO_PUBLIC_API_URL to the HTTPS origin without /api, EXPO_PUBLIC_WEB_URL if separate, and optionally EXPO_PUBLIC_TRACKING_TILES_URL with {z}, {x} and {y}. Public variables are bundled. Keep secrets out. Run `node scripts/check-release.js` with those variables exported. For a Play internal bundle run `npx eas-cli@latest build -p android --profile play-internal`. Only that profile can build when the connected API explicitly reports incomplete privacy setup. The standalone check remains strict. Confirm a fresh EAS archive includes mobile source, configuration and assets only.
6. For an update, match the upload certificate and synchronize the remote version with `npx eas-cli@latest build:version:set -p android` before the first build. Preview via `npx eas-cli@latest build -p android --profile preview`. Check real-device scenarios below. Build the signed AAB via `npx eas-cli@latest build -p android --profile production`. Verify its package, version, target SDK, permissions and native library compatibility in Play Console.
7. Create or open the correct app in Play Console. Complete developer verification, Play App Signing, App access, content rating, audience, ads, privacy, Data safety, applicable permissions, store assets, country and pricing forms. Upload the signed AAB manually or configure the Google service account securely in EAS and use `npx eas-cli@latest submit -p android --profile play-internal --id BUILD_ID` for the specific build. The configured track is internal and the release status is draft. Review all warnings before distribution.
8. Check pre-launch reports, crashes and ANRs. For personal accounts created after 13 November 2023, Google requires at least 12 testers continuously opted into closed testing for 14 days before applying for production access. Internal testing alone does not count. Follow the account dashboard and request production approval only after the applicable requirements are met.

## Play Console declarations to verify

These are prompts for the operator and do not attest to external service practices.

| Area | What the current implementation uses |
| --- | --- |
| Account management | Email and password sign-in, user ID, first and full name, phone, saved address and preferences. SecureStore on Android. Public email-based deletion request and in-app link. |
| Purchases | Order and subscription history, cash status, delivery dates, quantities, rewards, referrals and waitlist. Physical goods. Confirm any external payments and refunds. |
| Public contributions | First name, opaque reviewer identifier, rating, date, text, verified-purchase status, reports. Reviewers can be blocked locally. Staff must check reported reviews under Inventory, investigate and remove violations. |
| Location | Precise courier location, speed, heading, accuracy, route times and map tile requests. Dispatch and assigned waiting customers can see active tracking. Confirm actual retention of database rows, logs and backups independently of the eight-hour session limit. |
| Other recipients | Supabase, host, email delivery, map and image hosts, delivery staff, public review readers, dialer and external map apps. Confirm providers, sharing exceptions, encryption, SDK telemetry, retention, user choice and admin image uploads. |

## Device and reviewer checks

Use the [review instructions and location video plan](review.md) with isolated accounts. Keep account details in Play Console.

- Provide reusable test credentials and instructions for customer, courier and admin paths. Keep reviewers away from live data and enable a pending stop every day for the test courier. Check guest browsing, registration, confirmation, session refresh, logout, deletion, review reports and blocking.
- Verify system permission allow, deny and revocation, screen lock, stop sharing, offline recovery after reassignment, cash handling, dialer and Maps handoff without making calls, and physical blueprint printing. Compare with the local QA report in `qa/MilkBee-QA-report.md`.
- If retaining background location, demonstrate why foreground access cannot meet the core use case. Record Android video showing Share location, the prominent disclosure, runtime prompts, an active background route, what the viewer sees and Stop sharing. Use test data and provide an accessible video link. Complete applicable foreground service declarations too. Google decides eligibility.

[Target SDK](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en) · [Testing](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en) · [Account deletion](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en) · [Location](https://support.google.com/googleplay/android-developer/answer/9799150?hl=en) · [Reviews](https://support.google.com/googleplay/android-developer/answer/9876937/) · [User data](https://support.google.com/googleplay/android-developer/answer/10144311) · [Expo submission](https://docs.expo.dev/submit/android/)

## Local verification on 24 December 2026

- Expo Doctor passed 20 of 20 checks. Lint, TypeScript no-emit and the Android production JavaScript export passed. A clean install of the inspected EAS archive succeeded. The archive excluded the server, local environment, generated native projects and QA data.
- All 23 backend tests passed using disposable local PostgreSQL where applicable. All 14 mobile tests with simulated native services and all 3 Cloudflare routing tests passed. The web tests used freshly built matching assets after a stale bundle mismatch.
- The ARM64 debug APK compiled with target API 36. An Android 17 emulator displayed Home, Shop, product details, Plans, Trial, and the signed-out Account links. The images and trial button were retested after layout fixes.
- The public release check correctly stopped at the missing privacy content. No hosted migrations, signing changes, production bundle, Play upload or rollout were performed. See the local device checklist in `qa/native/Native-release-audit.md` for remaining checks.
